/**
 * lib/fact-check/engine.ts
 *
 * FactCheckEngine wires together:
 *   1. Cross-reference (structural consensus from sources)
 *   2. Prompt construction
 *   3. LLM call (via ILLMClient interface)
 *   4. Response parsing and Verdict assembly
 *
 * The LLM client is injected — this module never imports
 * the Anthropic SDK directly. That lives in lib/services/anthropic.ts.
 */

import { randomUUID } from 'crypto';
import { toConfidenceScore, toISODateString } from '../types/domain';
import type { Verdict } from '../types/domain';
import type {
  IFactCheckEngine,
  FactCheckInput,
  FactCheckEngineResult,
  VerdictBuilderInput,
  VerdictSourceContext,
} from './types';
import { computeBaseConfidence } from './types';
import { crossReferenceSources } from './crossReference';
import { buildVerdictPrompt, VERDICT_SYSTEM_PROMPT } from './promptBuilder';

// ─────────────────────────────────────────────────────────────
// LLM CLIENT INTERFACE
// ─────────────────────────────────────────────────────────────

/**
 * ILLMClient abstracts the AI model call.
 * The concrete implementation (AnthropicClient) lives in lib/services/
 * and is injected at startup.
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
      .slice(0, 8)
      .map((s) => ({
        domain:          s.domain,
        title:           s.title,
        snippet:         s.snippet,
        stance:          s.stance,
        credibilityScore: s.credibilityScore,
        publishedAt:     s.publishedAt,
      }));

    const verdictInput: VerdictBuilderInput = {
      claimText:      input.claim.normalizedText,
      claimType:      input.claim.type,
      crossReference,
      topSources,
    };

    const prompt = buildVerdictPrompt(verdictInput);

    // Step 4: Call LLM
    const llmResult = await this.llm.complete({
      model:          input.modelId,
      system:         VERDICT_SYSTEM_PROMPT,
      userPrompt:     prompt,
      maxTokens:      2048,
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
    const verdict = parseVerdictResponse(llmResult.text, input, crossReference);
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
  crossReference: import('../types/agent').CrossReferenceResult,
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

  const rawConfidence = parsed['confidence'];
  const confidence = typeof rawConfidence === 'number'
    ? rawConfidence
    : typeof rawConfidence === 'string' ? parseInt(rawConfidence, 10) : null;
  if (confidence === null || isNaN(confidence)) return null;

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

  // Anchor the LLM's confidence with our computed base to prevent
  // the model from returning implausible scores (e.g. 99% on weak consensus)
  const baseConfidence = computeBaseConfidence({
    consensusStrength:       crossReference.consensusStrength,
    supportingSourceCount:   crossReference.supportingCount,
    contradictingSourceCount: crossReference.contradictingCount,
    topSourceCredibility:    input.sources[0]?.credibilityScore ?? toConfidenceScore(50),
    claimType:               input.claim.type,
  });

  // LLM weight 0.4 / structural base weight 0.6:
  // The base is derived from source count + credibility, which are more reliable
  // than the LLM's tendency to be overly conservative when sources are few.
  const anchoredConfidence = Math.round(
    rawConfidence * 0.4 + baseConfidence * 0.6,
  );

  // Safety override: UNVERIFIABLE must not be used when decisive sources exist.
  // If the LLM still returned UNVERIFIABLE despite having supporting/contradicting sources,
  // derive the correct label from anchored confidence and source direction.
  let finalLabel = normalizedLabel as Verdict['label'];
  const hasDecisiveSources = input.sources.some(
    (s) => s.stance === 'supports' || s.stance === 'contradicts',
  );
  if (finalLabel === 'UNVERIFIABLE' && hasDecisiveSources) {
    const onlySupporting = crossReference.supportingCount > 0 && crossReference.contradictingCount === 0;
    const onlyContradicting = crossReference.contradictingCount > 0 && crossReference.supportingCount === 0;
    if (anchoredConfidence >= 66) {
      finalLabel = onlyContradicting ? 'LIKELY_FALSE' : 'LIKELY_TRUE';
    } else {
      finalLabel = onlySupporting ? 'LIKELY_TRUE' : onlyContradicting ? 'LIKELY_FALSE' : 'MIXED';
    }
  }

  try {
    return {
      label:        finalLabel,
      confidence:   toConfidenceScore(clamp(anchoredConfidence, 0, 100)),
      shortSummary: shortSummary.slice(0, 160),
      longSummary,
      nuances,
      determinedAt: toISODateString(new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
