/**
 * lib/source-ranking/scorer.ts
 *
 * Five-factor scoring model for ranking sources.
 *
 * Factors:
 *  1. Domain authority    — pre-computed trust score from registry
 *  2. Content relevance   — keyword overlap between source and claim
 *  3. Recency             — decay function over publication age
 *  4. Citation depth      — proxy for how "linked-to" a result is
 *  5. Editorial standards — peer review, corrections policy flags
 *
 * Each factor produces a 0–100 integer.
 * The composite score is a weighted sum, also 0–100.
 */

import { toConfidenceScore } from '../types/domain';
import type { ConfidenceScore, Source } from '../types/domain';
import type {
  DomainAuthorityRecord,
  RankingContext,
  RankingWeights,
  ScoredSource,
} from './types';
import { DEFAULT_RANKING_WEIGHTS } from './types';

// ─────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────

export function scoreSource(
  source: Source,
  authority: DomainAuthorityRecord,
  context: RankingContext,
  weights: RankingWeights = DEFAULT_RANKING_WEIGHTS,
): ScoredSource {
  const domainAuthority   = scoreDomainAuthority(authority);
  const contentRelevance  = scoreContentRelevance(source, context);
  const recency           = scoreRecency(source.publishedAt);
  const citationDepth     = scoreCitationDepth(authority);
  const editorialStandards = scoreEditorialStandards(authority);

  const composite = weightedSum(
    [domainAuthority, contentRelevance, recency, citationDepth, editorialStandards],
    [weights.domainAuthority, weights.contentRelevance, weights.recency,
     weights.citationDepth, weights.editorialStandards],
  );

  return {
    source,
    factors: {
      domainAuthority,
      contentRelevance,
      recency,
      citationDepth,
      editorialStandards,
    },
    compositeScore: toConfidenceScore(composite),
  };
}

// ─────────────────────────────────────────────────────────────
// FACTOR SCORERS
// ─────────────────────────────────────────────────────────────

/**
 * Factor 1: Domain authority
 * Directly maps the registry's pre-computed score.
 * Penalises known-bias domains by 20 points.
 */
function scoreDomainAuthority(authority: DomainAuthorityRecord): ConfidenceScore {
  let score = authority.authorityScore as number;

  if (authority.biasRating === 'conspiracy') score = Math.max(0, score - 40);
  else if (authority.biasRating === 'left' || authority.biasRating === 'right') {
    score = Math.max(0, score - 10);
  }

  return toConfidenceScore(clamp(score, 0, 100));
}

/**
 * Factor 2: Content relevance
 * Token-level Jaccard similarity between claim keywords
 * and the source title + snippet.
 */
function scoreContentRelevance(source: Source, context: RankingContext): ConfidenceScore {
  if (context.claimKeywords.length === 0) return toConfidenceScore(50);

  const sourceTokens = tokenise(`${source.title} ${source.snippet}`);
  const claimTokens  = new Set(context.claimKeywords.map(normaliseToken));

  const intersection = [...sourceTokens].filter((t) => claimTokens.has(t)).length;
  const union        = new Set([...sourceTokens, ...claimTokens]).size;

  if (union === 0) return toConfidenceScore(0);

  const jaccard = intersection / union;
  // Scale to 0–100, apply a floor of 20 for any non-empty result
  const raw = Math.round(jaccard * 100);
  return toConfidenceScore(clamp(raw === 0 ? 0 : Math.max(20, raw), 0, 100));
}

/**
 * Factor 3: Recency
 * Exponential decay: score = 100 × e^(−λ × age_days)
 * λ = 0.002 gives ~50% score at 1 year, ~13% at 5 years.
 * Null publishedAt gets a neutral score of 40.
 */
function scoreRecency(publishedAt: string | null): ConfidenceScore {
  if (!publishedAt) return toConfidenceScore(40);

  const ageDays = (Date.now() - new Date(publishedAt).getTime()) / MS_PER_DAY;
  if (ageDays < 0) return toConfidenceScore(40); // future-dated articles

  const LAMBDA = 0.002;
  const raw = Math.round(100 * Math.exp(-LAMBDA * ageDays));
  return toConfidenceScore(clamp(raw, 1, 100));
}

/**
 * Factor 4: Citation depth
 * Uses traffic tier and source type as a proxy for inbound links.
 * Real implementation would use an external citation API.
 */
function scoreCitationDepth(authority: DomainAuthorityRecord): ConfidenceScore {
  const trafficBase: Record<DomainAuthorityRecord['trafficTier'], number> = {
    high: 85, medium: 60, low: 35, unknown: 40,
  };

  let score = trafficBase[authority.trafficTier];
  if (authority.isPeerReviewed) score = Math.min(100, score + 10);

  return toConfidenceScore(clamp(score, 0, 100));
}
/**
 * Factor 5: Editorial standards
 * Binary flags from the authority registry.
 */
function scoreEditorialStandards(authority: DomainAuthorityRecord): ConfidenceScore {
  let score = 40; // baseline for unknown

  if (authority.hasEditorialPolicy) score += 30;
  if (authority.isPeerReviewed) score += 30;
  if (authority.biasRating === 'center') score += 10;
  if (authority.biasRating === 'conspiracy') score = Math.max(0, score - 50);

  return toConfidenceScore(clamp(score, 0, 100));
}

// ─────────────────────────────────────────────────────────────
// MATH HELPERS
// ─────────────────────────────────────────────────────────────

function weightedSum(scores: number[], weights: number[]): number {
  const raw = scores.reduce((sum, score, i) => sum + score * weights[i]!, 0);
  return clamp(Math.round(raw), 0, 100);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function tokenise(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((t) => t.length > 2),
  );
}

function normaliseToken(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const MS_PER_DAY = 86_400_000;
