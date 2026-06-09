/**
 * lib/services/ai/sourceAnalyser.ts
 *
 * Uses OpenAI to perform deep stance analysis on a source snippet
 * against a specific claim. This runs after the lightweight
 * keyword-based stance inference in lib/source-ranking/ranker.ts,
 * upgrading the stance for the top-N sources that matter most.
 *
 * Called selectively — only on sources with composite_score > 50
 * to avoid burning tokens on low-quality results.
 */

import type { RankedSource, SourceStance } from '../../types/domain';
import { OpenAIClient } from './openai';

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────

export interface SourceAnalysisInput {
  claimText: string;
  sources: RankedSource[];
  /** Max sources to analyse — cost control */
  maxSources?: number;
}

export interface AnalysedSource extends RankedSource {
  readonly deepStance:       SourceStance;
  readonly stanceExplanation: string;
  readonly credibilityNotes:  string;
}

// ─────────────────────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────

const ANALYSIS_SYSTEM_PROMPT = `You are a source analysis engine for a fact-checking platform.

For each source provided, determine:
1. Its stance toward the claim: supports | contradicts | neutral | unrelated
2. A one-sentence explanation of why
3. Any credibility concerns (paywalled, opinion piece, outdated, etc.)

Rules:
- Be conservative — only mark "supports" or "contradicts" if the evidence is explicit.
- Paraphrased or speculative content should be "neutral".
- Content from a completely different topic should be "unrelated".
- Return ONLY valid JSON. No preamble. No markdown fences.

Schema:
{
  "analyses": [
    {
      "sourceIndex": 0,
      "stance": "supports | contradicts | neutral | unrelated",
      "explanation": "one sentence",
      "credibilityNotes": "any concerns, or empty string"
    }
  ]
}`;

// ─────────────────────────────────────────────────────────────
// ANALYSER
// ─────────────────────────────────────────────────────────────

export class OpenAISourceAnalyser {
  private readonly llm: OpenAIClient;

  constructor() {
    this.llm = new OpenAIClient();
  }

  /**
   * Upgrades stance for the top-N ranked sources using LLM analysis.
   * Returns a new array with deepStance replacing the heuristic stance.
   */
  async analyse(input: SourceAnalysisInput): Promise<AnalysedSource[]> {
    const max = input.maxSources ?? 6;
    const candidates = input.sources.slice(0, max);

    if (candidates.length === 0) return [];

    const userPrompt = buildAnalysisPrompt(input.claimText, candidates);

    const result = await this.llm.complete({
      model:          OpenAIClient.DEFAULT_MODEL,
      system:         ANALYSIS_SYSTEM_PROMPT,
      userPrompt,
      maxTokens:      800,
      responseFormat: 'json',
    });

    // On failure, return sources with their original heuristic stance
    if (!result.ok) {
      return candidates.map((s) => ({
        ...s,
        deepStance:         s.stance,
        stanceExplanation:  'Analysis unavailable.',
        credibilityNotes:   '',
      }));
    }

    const analyses = parseAnalysisResponse(result.text, candidates.length);

    return candidates.map((source, index) => {
      const analysis = analyses.get(index);
      return {
        ...source,
        deepStance:         analysis?.stance ?? source.stance,
        stanceExplanation:  analysis?.explanation ?? '',
        credibilityNotes:   analysis?.credibilityNotes ?? '',
      };
    });
  }
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

function buildAnalysisPrompt(claimText: string, sources: RankedSource[]): string {
  const sourceBlock = sources.map((s, i) => [
    `[${i}] ${s.domain}`,
    `Title: ${s.title}`,
    `Snippet: ${s.snippet.slice(0, 300)}`,
    `Published: ${s.publishedAt ?? 'unknown'}`,
  ].join('\n')).join('\n\n');

  return [
    `Claim: "${claimText}"`,
    '',
    'Sources to analyse:',
    sourceBlock,
  ].join('\n');
}

const VALID_STANCES = new Set<SourceStance>([
  'supports', 'contradicts', 'neutral', 'unrelated',
]);

function parseAnalysisResponse(
  raw: string,
  expectedCount: number,
): Map<number, { stance: SourceStance; explanation: string; credibilityNotes: string }> {
  const result = new Map<number, { stance: SourceStance; explanation: string; credibilityNotes: string }>();

  let parsed: { analyses?: unknown };
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return result;
  }

  if (!Array.isArray(parsed?.analyses)) return result;

  for (const item of parsed.analyses) {
    if (typeof item !== 'object' || item === null) continue;
    const idx = Number(item['sourceIndex']);
    if (!Number.isInteger(idx) || idx < 0 || idx >= expectedCount) continue;

    const stance = String(item['stance'] ?? '');
    if (!VALID_STANCES.has(stance as SourceStance)) continue;

    result.set(idx, {
      stance:           stance as SourceStance,
      explanation:      String(item['explanation'] ?? '').trim(),
      credibilityNotes: String(item['credibilityNotes'] ?? '').trim(),
    });
  }

  return result;
}
