/**
 * lib/fact-check/types.ts
 */

import type {
  Claim,
  RankedSource,
  Verdict,
  VerdictLabel,
  ConfidenceScore,
} from '../types/domain';
import type { CrossReferenceResult } from '../types/agent';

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
}

export interface VerdictSourceContext {
  readonly domain: string;
  readonly title: string;
  readonly snippet: string;
  readonly stance: RankedSource['stance'];
  readonly credibilityScore: ConfidenceScore;
  readonly publishedAt: string | null;
}

// ─────────────────────────────────────────────────────────────
// CONFIDENCE MODEL
// ─────────────────────────────────────────────────────────────

/**
 * ConfidenceInputs are the signals fed into the confidence
 * calculation before the LLM assigns a verdict label.
 * Having these as explicit inputs makes the scoring auditable.
 */
export interface ConfidenceInputs {
  readonly consensusStrength: CrossReferenceResult['consensusStrength'];
  readonly supportingSourceCount: number;
  readonly contradictingSourceCount: number;
  readonly topSourceCredibility: ConfidenceScore;
  readonly claimType: Claim['type'];
}

/**
 * Computes a base confidence score from structural signals.
 * The LLM may adjust this up or down during verdict generation,
 * but this value anchors the range and prevents hallucinated scores.
 */
export function computeBaseConfidence(inputs: ConfidenceInputs): ConfidenceScore {
  const {
    consensusStrength,
    supportingSourceCount,
    contradictingSourceCount,
    topSourceCredibility,
    claimType,
  } = inputs;

  // Consensus base
  const consensusBase: Record<CrossReferenceResult['consensusStrength'], number> = {
    strong:   85,
    moderate: 68,
    weak:     55,  // raised: even 1-2 sources pointing same direction is meaningful
    none:     30,
  };

  let score = consensusBase[consensusStrength];

  // Source count adjustment
  const total = supportingSourceCount + contradictingSourceCount;
  if (total >= 5) score += 10;
  else if (total >= 3) score += 6;
  else if (total >= 1) score += 3;   // single decisive source still earns a small bonus
  else if (total === 0) score -= 15;

  // Credibility of top source — stronger weight than before
  // A high-authority source (Reuters, BBC, CNBC) meaningfully raises confidence
  const credBonus = Math.round((topSourceCredibility - 50) * 0.35);
  score += credBonus;

  // No penalty for predictive claims — confidence is determined by source evidence alone

  return clamp(Math.round(score), 0, 100) as ConfidenceScore;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

// ─────────────────────────────────────────────────────────────
// VERDICT LABEL HEURISTICS
// ─────────────────────────────────────────────────────────────

/**
 * Maps cross-reference consensus + confidence to a VerdictLabel.
 * This is used as the structured output schema for the LLM —
 * the model is asked to select from this mapping, not invent labels.
 */
export interface VerdictLabelCandidate {
  readonly label: VerdictLabel;
  readonly minConfidence: number;
  readonly maxConfidence: number;
  readonly requiredConsensus: CrossReferenceResult['consensusStrength'][];
}

export const VERDICT_LABEL_CANDIDATES: VerdictLabelCandidate[] = [
  {
    label: 'TRUE',
    minConfidence: 86, maxConfidence: 100,
    requiredConsensus: ['strong', 'moderate'],
  },
  {
    label: 'LIKELY_TRUE',
    minConfidence: 66, maxConfidence: 85,
    requiredConsensus: ['moderate', 'strong'],
  },
  {
    label: 'MIXED',
    minConfidence: 46, maxConfidence: 65,
    requiredConsensus: ['weak', 'moderate'],
  },
  {
    label: 'LIKELY_FALSE',
    minConfidence: 26, maxConfidence: 45,
    requiredConsensus: ['weak', 'moderate'],
  },
  {
    label: 'FALSE',
    minConfidence: 86, maxConfidence: 100,
    requiredConsensus: ['strong', 'moderate'],
  },
  {
    label: 'UNVERIFIABLE',
    minConfidence: 0,  maxConfidence: 25,
    requiredConsensus: ['none', 'weak'],
  },
];
