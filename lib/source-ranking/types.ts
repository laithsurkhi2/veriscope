/**
 * lib/source-ranking/types.ts
 */

import type {
  Source,
  RankedSource,
  SourceType,
  ConfidenceScore,
  RankingFactorBreakdown,
} from '../types/domain';

// ─────────────────────────────────────────────────────────────
// RANKER INTERFACE
// ─────────────────────────────────────────────────────────────

/**
 * ISourceRanker scores and orders a list of Sources for a
 * given claim context. Implementations may use static heuristics,
 * an ML model, or a combination.
 */
export interface ISourceRanker {
  rank(sources: Source[], context: RankingContext): Promise<RankedSource[]>;
}

export interface RankingContext {
  /** The normalised claim text — used for relevance scoring */
  readonly claimText: string;
  /** Keywords extracted from the claim */
  readonly claimKeywords: string[];
  /** Preferred source types for this claim (ordered by preference) */
  readonly preferredTypes: SourceType[];
}

// ─────────────────────────────────────────────────────────────
// DOMAIN AUTHORITY REGISTRY
// ─────────────────────────────────────────────────────────────

/**
 * DomainAuthorityRecord stores pre-computed trust signals for a domain.
 * In production this is backed by a Supabase table and refreshed weekly.
 */
export interface DomainAuthorityRecord {
  readonly domain: string;
  readonly sourceType: SourceType;
  /** Overall trust score 0–100 */
  readonly authorityScore: ConfidenceScore;
  /** Whether this domain has a formal editorial corrections policy */
  readonly hasEditorialPolicy: boolean;
  /** Whether content is peer-reviewed */
  readonly isPeerReviewed: boolean;
  /** Known bias rating from independent assessors */
  readonly biasRating: BiasRating;
  /** Alexa/SimilarWeb-derived traffic tier */
  readonly trafficTier: 'high' | 'medium' | 'low' | 'unknown';
  readonly lastUpdated: import('../types/domain').ISODateString;
}

export type BiasRating =
  | 'center'
  | 'center_left'
  | 'center_right'
  | 'left'
  | 'right'
  | 'satire'
  | 'conspiracy'
  | 'unknown';

/**
 * IDomainAuthorityRegistry is the persistence abstraction.
 * The concrete implementation queries Supabase.
 */
export interface IDomainAuthorityRegistry {
  get(domain: string): Promise<DomainAuthorityRecord | null>;
  getMany(domains: string[]): Promise<Map<string, DomainAuthorityRecord>>;
  /** Returns a safe default for unrecognised domains */
  getDefault(): DomainAuthorityRecord;
}

// ─────────────────────────────────────────────────────────────
// SCORING BREAKDOWN
// ─────────────────────────────────────────────────────────────

/**
 * Intermediate scoring object produced before final RankedSource
 * is assembled. Allows inspection of individual factor weights.
 */
export interface ScoredSource {
  readonly source: Source;
  readonly factors: RankingFactorBreakdown;
  readonly compositeScore: ConfidenceScore;
}

export interface RankingWeights {
  readonly domainAuthority: number;  // 0–1, must sum to 1 across all
  readonly contentRelevance: number;
  readonly recency: number;
  readonly citationDepth: number;
  readonly editorialStandards: number;
}

/** Default production weights — can be overridden per claim type */
export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  domainAuthority:    0.30,
  contentRelevance:   0.35,
  recency:            0.15,
  citationDepth:      0.10,
  editorialStandards: 0.10,
};

/** Weights for scientific/medical claims — emphasise peer-review signals */
export const SCIENTIFIC_RANKING_WEIGHTS: RankingWeights = {
  domainAuthority:    0.25,
  contentRelevance:   0.30,
  recency:            0.10,
  citationDepth:      0.20,
  editorialStandards: 0.15,
};

/** Weights for breaking news — emphasise recency */
export const BREAKING_NEWS_RANKING_WEIGHTS: RankingWeights = {
  domainAuthority:    0.30,
  contentRelevance:   0.30,
  recency:            0.30,
  citationDepth:      0.05,
  editorialStandards: 0.05,
};
