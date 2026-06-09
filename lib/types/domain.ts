/**
 * lib/types/domain.ts
 *
 * Core domain types for TRUTH.AI.
 * All other modules import from here — never redeclare these.
 */

// ─────────────────────────────────────────────────────────────
// BRANDED PRIMITIVES
// ─────────────────────────────────────────────────────────────

export type ISODateString    = string & { readonly __brand: 'ISODateString' };
export type URLString        = string & { readonly __brand: 'URLString' };
export type ConfidenceScore  = number & { readonly __brand: 'ConfidenceScore' };

export function toISODateString(s: string): ISODateString {
  return s as ISODateString;
}
export function toURLString(s: string): URLString {
  return s as URLString;
}
export function toConfidenceScore(n: number): ConfidenceScore {
  return Math.max(0, Math.min(100, Math.round(n))) as ConfidenceScore;
}

// ─────────────────────────────────────────────────────────────
// ENUMS / UNION TYPES
// ─────────────────────────────────────────────────────────────

export type VerdictLabel =
  | 'TRUE'
  | 'LIKELY_TRUE'
  | 'MIXED'
  | 'LIKELY_FALSE'
  | 'FALSE'
  | 'UNVERIFIABLE';

export type ClaimType =
  | 'factual'
  | 'statistical'
  | 'quote'
  | 'predictive'
  | 'image'
  | 'unclassified';

export type SourceType =
  | 'news_outlet'
  | 'scientific_journal'
  | 'government'
  | 'ngo'
  | 'social_media'
  | 'blog'
  | 'wiki'
  | 'official_statement'
  | 'unknown';

export type SourceStance = 'supports' | 'contradicts' | 'neutral' | 'unrelated';

// ─────────────────────────────────────────────────────────────
// CLAIM
// ─────────────────────────────────────────────────────────────

export interface NamedEntity {
  readonly text: string;
  readonly type: 'person' | 'organization' | 'location' | 'date' | 'quantity' | 'number' | 'other';
  readonly confidence: number;
}

export interface Claim {
  readonly id: string;
  readonly rawText: string;
  readonly normalizedText: string;
  readonly type: ClaimType;
  readonly extractedAt: ISODateString;
  readonly language: string;
  readonly entities: NamedEntity[];
  readonly keywords: string[];
}

// ─────────────────────────────────────────────────────────────
// VERDICT
// ─────────────────────────────────────────────────────────────

export interface Verdict {
  readonly label: VerdictLabel;
  readonly confidence: ConfidenceScore;
  readonly shortSummary: string;
  readonly longSummary: string;
  readonly nuances: string[];
  readonly determinedAt: ISODateString;
}

// ─────────────────────────────────────────────────────────────
// SOURCES
// ─────────────────────────────────────────────────────────────

export interface Source {
  readonly id: string;
  readonly url: URLString;
  readonly domain: string;
  readonly title: string;
  readonly snippet: string;
  readonly fullText?: string;
  readonly publishedAt?: ISODateString;
  readonly fetchedAt: ISODateString;
  readonly type: SourceType;
  readonly language: string;
  readonly authors: string[];
}

export interface RankingFactorBreakdown {
  readonly relevance: number;
  readonly credibility: number;
  readonly freshness: number;
  readonly authority: number;
  readonly diversity: number;
}

export interface RankedSource extends Source {
  readonly stance: SourceStance;
  readonly relevanceScore: number;
  readonly credibilityScore: number;
  readonly compositeScore: number;
  readonly rankPosition: number;
  readonly rankingFactors: RankingFactorBreakdown;
}

// ─────────────────────────────────────────────────────────────
// VERIFICATION RESULT
// ─────────────────────────────────────────────────────────────

export interface VerificationErrorDetail {
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
}

export type VerificationResult =
  | {
      readonly status: 'verified';
      readonly requestId: string;
      readonly claim: Claim;
      readonly sources: RankedSource[];
      readonly processingMs: number;
      readonly verdict: Verdict;
    }
  | {
      readonly status: 'unverifiable';
      readonly requestId: string;
      readonly claim: Claim;
      readonly sources: RankedSource[];
      readonly processingMs: number;
      readonly reason: 'insufficient_sources' | 'claim_too_vague';
    }
  | {
      readonly status: 'contested';
      readonly requestId: string;
      readonly claim: Claim;
      readonly sources: RankedSource[];
      readonly processingMs: number;
      readonly verdict: Verdict;
      readonly conflictingSources: [RankedSource, RankedSource, ...RankedSource[]];
      readonly conflictDescription: string;
    }
  | {
      readonly status: 'error';
      readonly requestId: string;
      readonly claim: Claim;
      readonly sources: RankedSource[];
      readonly processingMs: number;
      readonly error: VerificationErrorDetail;
    };

// ─────────────────────────────────────────────────────────────
// IMAGE
// ─────────────────────────────────────────────────────────────

export interface ImageInput {
  readonly buffer: Buffer;
  readonly format: 'jpeg' | 'png' | 'webp' | 'gif' | 'avif';
  readonly sizeBytes: number;
  readonly filename?: string;
}

export interface ExifData {
  readonly make?: string;
  readonly model?: string;
  readonly dateTaken?: ISODateString;
  readonly gpsLatitude?: number;
  readonly gpsLongitude?: number;
  readonly software?: string;
  readonly [key: string]: unknown;
}

export interface ImageMetadata {
  readonly width: number;
  readonly height: number;
  readonly format: 'jpeg' | 'png' | 'webp' | 'gif' | 'avif';
  readonly sizeBytes: number;
  readonly hasExif: boolean;
  readonly exifData?: ExifData;
  readonly colorSpace?: string;
  readonly hasAlpha?: boolean;
}
