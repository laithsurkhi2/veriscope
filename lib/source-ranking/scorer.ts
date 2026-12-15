/**
 * lib/source-ranking/scorer.ts
 *
 * Combines the four factor scores (factors.ts) into one ranking score:
 *
 *   final = relevanceRecency × 0.35 + authority × 0.25
 *         + evidenceQuality × 0.25 + editorialTransparency × 0.15
 *
 * Factor scores are rounded to 2 decimals first, so the final score is
 * exactly the sum of the four weighted terms shown in rankingFactors.
 * Weights live in lib/config/ranking.ts.
 */

import type { Source } from '../types/domain';
import { RANKING_WEIGHTS, type RankingFactorName } from '../config/ranking';
import { computeFactors, type AuthorityLookup, type FactorResult, type FactorScores, type RankingClaimContext } from './factors';

export interface ScoredSource {
  readonly source: Source;
  readonly factors: FactorResult;
  /** 0–100, two decimals. */
  readonly finalScore: number;
}

export function weightedScore(scores: FactorScores): number {
  const total = (Object.keys(RANKING_WEIGHTS) as RankingFactorName[])
    .reduce((sum, name) => sum + scores[name] * RANKING_WEIGHTS[name], 0);
  return Math.round(Math.max(0, Math.min(100, total)) * 100) / 100;
}

export function scoreSource(source: Source, lookup: AuthorityLookup | null, context: RankingClaimContext, semantic: number | null = null): ScoredSource {
  const factors = computeFactors(source, lookup, context, semantic);
  return { source, factors, finalScore: weightedScore(factors.scores) };
}
