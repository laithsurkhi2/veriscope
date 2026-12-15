/**
 * lib/source-ranking/types.ts
 */

import type { Source, RankedSource, SourceType, ClaimType, ConfidenceScore } from '../types/domain';
import type { VerificationCategory } from './factors';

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
  /** The normalised claim text */
  readonly claimText: string;
  /** Keywords extracted from the claim — used for relevance */
  readonly claimKeywords: readonly string[];
  /** Claim type from claim analysis — used for topic expertise in authority */
  readonly claimType?: ClaimType;
  /** LangGraph "needs a web search?" category — decides how much recency matters */
  readonly verificationType?: VerificationCategory | null;
  /** Named organisations/people/places in the claim — first-party detection */
  readonly claimEntities?: readonly string[];
  /** YYYY-MM-DD the scores are computed for. Defaults to today (UTC). */
  readonly referenceDate?: string;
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
  /** Where the score came from, shown in ranking explanations. */
  readonly ratingSource?: string;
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
