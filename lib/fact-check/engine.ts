/**
 * lib/fact-check/engine.ts
 *
 * FactCheckEngine wires together:
 *   1. Cross-reference (structural consensus from sources)
 *   2. Prompt construction
 *   3. LLM call (via ILLMClient interface)
 *   4. Response parsing and Verdict assembly
 *
 * The LLM client is injected — OpenAIClient (legacy) or
 * OpenRouterLLMClient (LangGraph). Prompts live in lib/prompts/verdict.ts;
 * all thresholds live in lib/config/scoring.ts.
 */

import { toConfidenceScore, toISODateString } from '../types/domain';
import type { ClaimPartVerdict, Verdict, VerdictLabel } from '../types/domain';
import type {
  IFactCheckEngine,
  FactCheckInput,
  FactCheckEngineResult,
  VerdictBuilderInput,
  VerdictSourceContext,
} from './types';
import { crossReferenceSources } from './crossReference';
import { buildVerdictPrompt, VERDICT_SYSTEM_PROMPT } from '../prompts/verdict';
import { VERDICT_MAX_TOKENS } from '../config/ai';
import { VERDICT_MAX_SOURCES } from '../config/pipeline';
import { aggregateUsefulness, applyPartRule, assessEvidence, explainParts, explainVerdict, finalizeEvidenceVerdict } from './finalVerdict';

// ─────────────────────────────────────────────────────────────
// LLM CLIENT INTERFACE
// ─────────────────────────────────────────────────────────────

/**
 * ILLMClient abstracts the AI model call.
 * Implementations: OpenAIClient (lib/services/ai/openai.ts) and
 * OpenRouterLLMClient (lib/agents/langgraph/openRouterLLMClient.ts).
 */
export interface ILLMClient {
  complete(params: LLMCompletionParams): Promise<LLMCompletionResult>;
}

export interface LLMCompletionParams {
  readonly model: string;
  readonly system: string;
  readonly userPrompt: string;
  readonly maxTokens: number;
  readonly responseFormat: 'json';
}

export type LLMCompletionResult =
  | { readonly ok: true;  readonly text: string; readonly durationMs: number }
  | { readonly ok: false; readonly code: 'rate_limited' | 'context_too_long' | 'model_error' | 'timeout'; readonly message: string };

// ─────────────────────────────────────────────────────────────
// ENGINE
// ─────────────────────────────────────────────────────────────

export class FactCheckEngine implements IFactCheckEngine {
  constructor(private readonly llm: ILLMClient) {}

  async verify(input: FactCheckInput): Promise<FactCheckEngineResult> {
    const startedAt = Date.now();

    // Step 1: Cross-reference
    const crossReference = crossReferenceSources(input.claim, input.sources);

    // Step 2: Short-circuit if there is genuinely nothing to work with
    if (input.sources.length === 0) {
      return {
        ok: 'insufficient',
        reason: 'no_sources',
        crossReference,
        durationMs: Date.now() - startedAt,
      };
    }

    const decisiveSources = input.sources.filter(
      (s) => s.stance === 'supports' || s.stance === 'contradicts',
    );
    if (decisiveSources.length === 0) {
      return {
        ok: 'insufficient',
        reason: 'all_unrelated',
        crossReference,
        durationMs: Date.now() - startedAt,
      };
    }

    // Step 3: Build verdict prompt — only decisive sources
    const topSources: VerdictSourceContext[] = decisiveSources
      .slice(0, VERDICT_MAX_SOURCES)
      .map((s) => ({
        domain:          s.domain,
        title:           s.title,
        snippet:         s.snippet,
        stance:          s.stance,
        credibilityScore: s.credibilityScore,
        publishedAt:     s.publishedAt,
        evidenceExcerpt: s.evidenceExcerpt,
      }));

    const verdictInput: VerdictBuilderInput = {
      claimText:      input.claim.normalizedText,
      claimType:      input.claim.type,
      crossReference,
      topSources,
      claimParts: input.claim.parts,
    };

    const prompt = buildVerdictPrompt(verdictInput);

    // Step 4: Call LLM
    const llmResult = await this.llm.complete({
      model:          input.modelId,
      system:         VERDICT_SYSTEM_PROMPT,
      userPrompt:     prompt,
      maxTokens:      VERDICT_MAX_TOKENS,
      responseFormat: 'json',
    });

    if (!llmResult.ok) {
      return {
        ok: false,
        code:     llmResult.code,
        message:  llmResult.message,
        durationMs: Date.now() - startedAt,
      };
    }

    // Step 5: Parse response into Verdict
    const verdict = parseVerdictResponse(llmResult.text, input);
    if (!verdict) {
      console.error('[FactCheckEngine] Failed to parse verdict. Raw LLM response:\n', llmResult.text);
      return {
        ok: false,
        code:     'model_error',
        message:  'LLM response could not be parsed into a valid Verdict',
        durationMs: Date.now() - startedAt,
      };
    }

    return {
      ok: true,
      verdict,
      crossReference,
      durationMs: Date.now() - startedAt,
    };
  }
}

// ─────────────────────────────────────────────────────────────
// RESPONSE PARSER
// ─────────────────────────────────────────────────────────────

const VALID_LABELS = new Set([
  'TRUE', 'LIKELY_TRUE', 'MIXED', 'LIKELY_FALSE', 'FALSE', 'UNVERIFIABLE',
]);

function parseVerdictResponse(
  raw: string,
  input: FactCheckInput,
): Verdict | null {
  let parsed: Record<string, unknown>;
  try {
    // Strip markdown fences if the model wraps the JSON
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }

  const label = parsed['label'];
  if (typeof label !== 'string' || !VALID_LABELS.has(label.toUpperCase())) return null;
  const normalizedLabel = label.toUpperCase();

  // How sure the AI is of its own label (0–100)
  const rawConfidence = parsed['confidence'];
  const parsedConfidence = typeof rawConfidence === 'number'
    ? rawConfidence
    : typeof rawConfidence === 'string' ? parseFloat(rawConfidence) : null;
  const llmConfidence = parsedConfidence === null || !Number.isFinite(parsedConfidence) ? null : parsedConfidence;
  if (llmConfidence === null && normalizedLabel !== 'UNVERIFIABLE') return null;

  const shortSummary = typeof parsed['shortSummary'] === 'string'
    ? parsed['shortSummary']
    : typeof parsed['short_summary'] === 'string' ? parsed['short_summary'] : null;
  const rawLong = parsed['longSummary'] ?? parsed['long_summary'] ?? parsed['reason'];
  const longSummary = typeof rawLong === 'string'
    ? rawLong
    : Array.isArray(rawLong)
    ? (rawLong as unknown[]).filter((s): s is string => typeof s === 'string').join('\n')
    : null;
  if (!shortSummary || !longSummary) return null;

  const rawNuances = parsed['nuances'];
  const nuances = Array.isArray(rawNuances)
    ? rawNuances.filter((n): n is string => typeof n === 'string')
    : [];

  // One calculation decides both the label and the % from the sources' strength
  // (credibility × relevance) and the AI's confidence — lib/fact-check/finalVerdict.ts
  const evidence = assessEvidence(input.sources);
  const parts = parseParts(parsed['parts'], input.claim.parts);
  // Multi-part claims: one FALSE part makes the claim false (applyPartRule)
  const final = applyPartRule(finalizeEvidenceVerdict({
    llmLabel: normalizedLabel as VerdictLabel,
    llmConfidence,
    evidence,
    usefulness: aggregateUsefulness(input.sources),   // regression-derived source usefulness
  }), parts, evidence);

  // Keep the explanation consistent with the final label; a claim with a false
  // part always explains which part is true and which is false
  const labelChanged = final.label !== normalizedLabel;
  const partRule = final.scoring.checks.some((c) => c.startsWith('part_false'));
  const explanation = partRule && parts
    ? explainParts(final.label, parts)
    : labelChanged
    ? explainVerdict(final.label, evidence, { label: normalizedLabel as VerdictLabel, short: shortSummary, long: longSummary })
    : null;

  return {
    label:        final.label,
    confidence:   final.confidence === null ? null : toConfidenceScore(final.confidence),
    shortSummary: (explanation?.short ?? shortSummary).slice(0, 160),
    longSummary:  explanation?.long ?? longSummary,
    nuances,
    determinedAt: toISODateString(new Date().toISOString()),
    ...(parts ? { parts } : {}),
    scoring: labelChanged || partRule
      ? { ...final.scoring, llmSummary: { short: shortSummary, long: longSummary } }
      : final.scoring,
  };
}

/** The AI's per-part verdicts, only for claims with 2+ parts; undefined if missing or malformed. */
function parseParts(raw: unknown, claimParts: readonly string[] | undefined): ClaimPartVerdict[] | undefined {
  if (!claimParts || claimParts.length < 2 || !Array.isArray(raw)) return undefined;
  const parts = raw.flatMap((p): ClaimPartVerdict[] => {
    if (!p || typeof p !== 'object') return [];
    const o = p as Record<string, unknown>;
    const verdict = String(o['verdict'] ?? '').toUpperCase();
    if (verdict !== 'TRUE' && verdict !== 'FALSE' && verdict !== 'UNVERIFIABLE') return [];
    return [{ part: String(o['part'] ?? ''), verdict, reason: String(o['reason'] ?? '') }];
  });
  return parts.length >= 2 ? parts : undefined;
}
