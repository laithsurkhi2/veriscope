/**
 * lib/types/domain.ts
 *
 * Core domain types for Veriscope.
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
  /** Each separate assertion in the claim ("A and B" → [A, B]); one item for a simple claim. */
  readonly parts?: readonly string[];
}

/** The verdict on one part of a multi-part claim. */
export interface ClaimPartVerdict {
  readonly part: string;
  readonly verdict: 'TRUE' | 'FALSE' | 'UNVERIFIABLE';
  /** One sentence: what the sources say about this part. */
  readonly reason: string;
}

// ─────────────────────────────────────────────────────────────
// VERDICT
// ─────────────────────────────────────────────────────────────

export interface Verdict {
  readonly label: VerdictLabel;
  /**
   * Confidence 0–100: how sure the verdict is, in either direction. Always inside
   * the label's band (lib/config/scoring.ts CONFIDENCE_BANDS). null for UNVERIFIABLE.
   */
  readonly confidence: ConfidenceScore | null;
  readonly shortSummary: string;
  readonly longSummary: string;
  readonly nuances: string[];
  readonly determinedAt: ISODateString;
  /** Verdict per part, for claims with several parts ("A and B"). */
  readonly parts?: readonly ClaimPartVerdict[];
  /** How the final label and % were reached — for debugging, not for display. */
  readonly scoring?: VerdictScoring;
}

export type EvidenceState = 'none' | 'conflicting' | 'supports' | 'contradicts' | 'unclear';

export interface VerdictScoring {
  readonly method: 'evidence-blend' | 'direct-knowledge';
  /** The AI's own label and confidence, before any checks. */
  readonly llmLabel: VerdictLabel | null;
  readonly llmConfidence: number | null;
  /** Combined strength (credibility × relevance) of each side, 0–1. */
  readonly supportStrength: number | null;
  readonly contradictStrength: number | null;
  /** Winning side − 0.5 × opposing side, 0–1. */
  readonly evidenceStrength: number | null;
  /** evidenceStrength × 100. */
  readonly evidenceScore: number | null;
  /** Relevance-weighted mean ranking score (0–100) of the sources that took a side. */
  readonly aggregateUsefulness: number | null;
  /** Where those ranking scores came from. */
  readonly usefulnessMethod: 'linear-regression' | 'rule-based' | 'mixed' | null;
  /** 0.8 × evidenceScore + 0.2 × aggregateUsefulness — the source half of the final blend. */
  readonly sourceBasedScore: number | null;
  readonly evidenceState: EvidenceState;
  /** Confidence before band limits were applied. */
  readonly blendedConfidence: number | null;
  /** Safety checks that changed the result, in the order applied. */
  readonly checks: readonly string[];
  /** The AI's own summary, kept here when the final label differs from the AI's label. */
  readonly llmSummary?: { readonly short: string; readonly long: string };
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
  readonly publishedAt?: ISODateString | null;
  readonly fetchedAt: ISODateString;
  readonly type: SourceType;
  readonly language: string;
  readonly authors: string[];
}

/**
 * Why a source ranked where it did (lib/source-ranking). Each factor is 0–100.
 *   finalScore      = rule-based: relevanceRecency×0.35 + authority×0.25 + evidenceQuality×0.25 + editorialTransparency×0.15
 *   regressionScore = linear-regression prediction of usefulness (null if the model wasn't used)
 *   rankingScore    = the score the sources were sorted by (regressionScore, or finalScore as fallback)
 */
export interface RankingFactorBreakdown {
  readonly relevanceRecency: number;
  readonly authority: number;
  readonly evidenceQuality: number;
  readonly editorialTransparency: number;
  readonly finalScore: number;
  readonly regressionScore: number | null;
  readonly rankingScore: number;
  readonly rankingMethod: 'linear-regression' | 'rule-based';
  readonly modelVersion: string | null;
  /** Share of the claim's keywords in the title + snippet (0–100), or null when the claim had none. */
  readonly keywordRelevance: number | null;
  /** Cosine similarity of claim and source embeddings (−1…1), or null when embeddings were unavailable. */
  readonly semanticSimilarity: number | null;
  /** Government, research or first-party source for this claim. */
  readonly primarySource: boolean;
  /** Other source URLs whose snippets appear to repeat the same underlying report. */
  readonly sameReportAs: readonly string[];
  /** One line per factor explaining its score. Development only — omitted in production. */
  readonly explanation?: readonly string[];
}

export interface RankedSource extends Source {
  readonly stance: SourceStance;
  /** The sentence(s) of the source relevant to the claim, quoted by the evidence step. */
  readonly evidenceExcerpt?: string;
  /** Shown as "Relevance" (0–100): keyword coverage blended with semantic similarity when available. */
  readonly relevanceScore: number;
  /** Shown as "Credibility": the source-authority factor (0–100). */
  readonly credibilityScore: number;
  /** The ranking score, rounded (0–100): regression prediction, or the rule-based score as fallback. Not a verdict. */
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
