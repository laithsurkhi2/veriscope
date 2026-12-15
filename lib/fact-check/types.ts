/**
 * lib/fact-check/types.ts
 */

import type {
  Claim,
  RankedSource,
  Verdict,
  VerdictLabel,
} from '../types/domain';
import type { CrossReferenceResult } from '../types/agent';
import { CONFIDENCE_BANDS } from '../config/scoring';

// ─────────────────────────────────────────────────────────────
// ENGINE INTERFACE
// ─────────────────────────────────────────────────────────────

/**
 * IFactCheckEngine is the top-level interface for the verification
 * logic. Concrete implementations may use different LLMs or
 * rule-based systems.
 */
export interface IFactCheckEngine {
  /**
   * Produce a Verdict for a claim given a set of ranked sources.
   * The engine is responsible for cross-referencing, confidence
   * calculation, and summary generation.
   */
  verify(input: FactCheckInput): Promise<FactCheckEngineResult>;
}

export interface FactCheckInput {
  readonly claim: Claim;
  readonly sources: RankedSource[];
  /** LLM model identifier to use — injected so callers can control cost */
  readonly modelId: string;
}

export type FactCheckEngineResult =
  | FactCheckSuccess
  | FactCheckInsufficientEvidence
  | FactCheckEngineError;

export interface FactCheckSuccess {
  readonly ok: true;
  readonly verdict: Verdict;
  readonly crossReference: CrossReferenceResult;
  readonly durationMs: number;
}

export interface FactCheckInsufficientEvidence {
  readonly ok: 'insufficient';
  readonly reason: 'no_sources' | 'all_unrelated' | 'claim_too_vague';
  readonly crossReference: CrossReferenceResult;
  readonly durationMs: number;
}

export interface FactCheckEngineError {
  readonly ok: false;
  readonly code: 'model_error' | 'timeout' | 'rate_limited' | 'context_too_long';
  readonly message: string;
  readonly durationMs: number;
}

// ─────────────────────────────────────────────────────────────
// CLAIM EXTRACTOR INTERFACE
// ─────────────────────────────────────────────────────────────

/**
 * IClaimExtractor takes raw input text and returns structured Claim objects.
 * The extractor is responsible for:
 *  - Identifying the verifiable assertion(s) in the text
 *  - Normalising phrasing for search-friendliness
 *  - Classifying the claim type
 *  - Extracting named entities and keywords
 */
export interface IClaimExtractor {
  extract(input: ClaimExtractionInput): Promise<ClaimExtractionEngineResult>;
}

export interface ClaimExtractionInput {
  readonly rawText: string;
  readonly inputType: 'text' | 'url' | 'social_post';
  readonly language?: string;
}

export type ClaimExtractionEngineResult =
  | { readonly ok: true;  readonly claims: Claim[]; readonly durationMs: number }
  | { readonly ok: false; readonly code: 'empty_input' | 'no_claims_found' | 'model_error'; readonly message: string };

// ─────────────────────────────────────────────────────────────
// VERDICT BUILDER
// ─────────────────────────────────────────────────────────────

/**
 * VerdictBuilderInput is the structured data the LLM prompt
 * is constructed from. Separating this from raw source objects
 * ensures we never accidentally send too many tokens.
 */
export interface VerdictBuilderInput {
  readonly claimText: string;
  readonly claimType: Claim['type'];
  readonly crossReference: CrossReferenceResult;
  /** Top-N sources to include in the LLM context (ranked order) */
  readonly topSources: VerdictSourceContext[];
  /** The claim's separate assertions when it has more than one ("A and B"). */
  readonly claimParts?: readonly string[];
}

export interface VerdictSourceContext {
  readonly domain: string;
  readonly title: string;
  readonly snippet: string;
  readonly stance: RankedSource['stance'];
  readonly credibilityScore: number;
  readonly publishedAt?: string | null;
  /** The part of the source relevant to the claim, quoted by the evidence step. */
  readonly evidenceExcerpt?: string;
}

// ─────────────────────────────────────────────────────────────
// VERDICT LABEL HEURISTICS
// ─────────────────────────────────────────────────────────────

/**
 * The labels the model may choose, with their truth-score bands.
 * Derived from CONFIDENCE_BANDS so there is only one definition of the ranges.
 */
export interface VerdictLabelCandidate {
  readonly label: VerdictLabel;
  /** null for UNVERIFIABLE, which has no score. */
  readonly minConfidence: number | null;
  readonly maxConfidence: number | null;
}

export const VERDICT_LABEL_CANDIDATES: VerdictLabelCandidate[] = [
  { label: 'TRUE',         minConfidence: CONFIDENCE_BANDS.definite.min, maxConfidence: CONFIDENCE_BANDS.definite.max },
  { label: 'LIKELY_TRUE',  minConfidence: CONFIDENCE_BANDS.likely.min,   maxConfidence: CONFIDENCE_BANDS.likely.max },
  { label: 'MIXED',        minConfidence: CONFIDENCE_BANDS.mixed.min,    maxConfidence: CONFIDENCE_BANDS.mixed.max },
  { label: 'LIKELY_FALSE', minConfidence: CONFIDENCE_BANDS.likely.min,   maxConfidence: CONFIDENCE_BANDS.likely.max },
  { label: 'FALSE',        minConfidence: CONFIDENCE_BANDS.definite.min, maxConfidence: CONFIDENCE_BANDS.definite.max },
  { label: 'UNVERIFIABLE', minConfidence: null, maxConfidence: null },
];
