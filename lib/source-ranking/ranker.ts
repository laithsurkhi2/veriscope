/**
 * lib/source-ranking/ranker.ts
 *
 * Assembles ScoredSource objects into the final RankedSource[]
 * that the rest of the system consumes.
 *
 * Also determines SourceStance by comparing source snippet
 * sentiment against the claim — a lightweight signal before
 * the full cross-reference engine runs.
 */

import { randomUUID } from 'crypto';
import { toConfidenceScore } from '../types/domain';
import type { Source, RankedSource, SourceStance } from '../types/domain';
import type {
  ISourceRanker,
  IDomainAuthorityRegistry,
  RankingContext,
  RankingWeights,
} from './types';
import { DEFAULT_RANKING_WEIGHTS } from './types';
import { scoreSource } from './scorer';

// ─────────────────────────────────────────────────────────────
// RANKER IMPLEMENTATION
// ─────────────────────────────────────────────────────────────

export class SourceRanker implements ISourceRanker {
  constructor(
    private readonly registry: IDomainAuthorityRegistry,
    private readonly weights: RankingWeights = DEFAULT_RANKING_WEIGHTS,
  ) {}

  async rank(sources: Source[], context: RankingContext): Promise<RankedSource[]> {
    if (sources.length === 0) return [];

    // Batch-fetch authority records for all domains
    const domains = [...new Set(sources.map((s) => s.domain))];
    const authorityMap = await this.registry.getMany(domains);
    const defaultAuthority = this.registry.getDefault();

    // Score every source
    const scored = sources.map((source) => {
      const authority = authorityMap.get(source.domain) ?? defaultAuthority;
      return scoreSource(source, authority, context, this.weights);
    });

    // Sort descending by composite score
    scored.sort((a, b) => b.compositeScore - a.compositeScore);

    // Assemble final RankedSource objects with rank positions and stance
    return scored.map((s, index) => ({
      ...s.source,
      stance: inferStance(s.source, context.claimText),
      relevanceScore:  s.factors.contentRelevance,
      credibilityScore: s.factors.domainAuthority,
      compositeScore:  s.compositeScore,
      rankPosition:    index + 1,
      rankingFactors:  s.factors,
    }));
  }
}

// ─────────────────────────────────────────────────────────────
// STANCE INFERENCE
// ─────────────────────────────────────────────────────────────

/**
 * Lightweight stance inference from snippet text.
 *
 * Strategy: look for negation markers or contradiction signals
 * near claim keywords. This is intentionally simple — the
 * cross-reference engine in lib/fact-check does the authoritative
 * stance analysis using LLM reasoning.
 */
function inferStance(source: Source, claimText: string): SourceStance {
  const snippetLower  = source.snippet.toLowerCase();
  const claimKeywords = extractKeywords(claimText);

  const keywordsPresent = claimKeywords.some((kw) => snippetLower.includes(kw));
  if (!keywordsPresent) return 'unrelated';

  const hasContradiction = CONTRADICTION_SIGNALS.some((signal) =>
    snippetLower.includes(signal),
  );
  const hasSupport = SUPPORT_SIGNALS.some((signal) =>
    snippetLower.includes(signal),
  );

  if (hasContradiction && !hasSupport) return 'contradicts';
  if (hasSupport && !hasContradiction) return 'supports';
  return 'neutral';
}

const CONTRADICTION_SIGNALS = [
  'false', 'untrue', 'incorrect', 'wrong', 'misleading', 'debunked',
  'no evidence', 'disproved', 'not true', 'contradicts', 'disputed',
  'claim is false', 'fact check', 'misinformation',
];

const SUPPORT_SIGNALS = [
  'confirmed', 'verified', 'true', 'correct', 'evidence shows',
  'research confirms', 'study finds', 'scientists confirm',
  'data supports', 'according to', 'as reported',
];

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3);
}
