/**
 * lib/config/scoring.ts
 *
 * Numbers that decide how sources count toward the verdict and how the
 * verdict percentage is computed. Source RANKING weights: lib/config/ranking.ts.
 */

// ─────────────────────────────────────────────────────────────
// 1. STANCE GUARD  (source ranking itself: lib/config/ranking.ts)
// ─────────────────────────────────────────────────────────────

/**
 * A supports/contradicts stance on a source whose content relevance is
 * below this is downgraded to neutral (see agents/shared/sourceStanceGuards.ts).
 */
export const MIN_DECISIVE_RELEVANCE = 25;

// ─────────────────────────────────────────────────────────────
// 2. SOURCE TIERS  (verdict prompt + consensus)
// ─────────────────────────────────────────────────────────────

export const CREDIBILITY_TIERS = {
  /** Credibility at or above this is Tier 1 (Reuters, AP, NASA…). */
  tier1Min: 85,
  /** Credibility at or above this (and below tier1Min) is Tier 2. */
  tier2Min: 65,
  /** Below this a source counts as low-credibility in consensus overrides. */
  lowCredibilityMax: 50,
} as const;

// ─────────────────────────────────────────────────────────────
// 3. CONSENSUS  (lib/fact-check/crossReference.ts)
// ─────────────────────────────────────────────────────────────

/**
 * Share of credibility-weighted support held by the winning side
 * needed for each consensus level.
 */
export const CONSENSUS = {
  strongRatio:   0.72,
  moderateRatio: 0.58,
  weakRatio:     0.45,
  /** strong/moderate also need at least this many decisive sources. */
  minDecisiveSources: 2,
} as const;

// ─────────────────────────────────────────────────────────────
// 4. FINAL VERDICT — CONFIDENCE  (lib/fact-check/finalVerdict.ts)
// ─────────────────────────────────────────────────────────────

/**
 * The displayed % is CONFIDENCE: how sure TRUTH.AI is of its verdict, in
 * either direction ("False, 94%" = very sure the claim is false).
 * The label is always the band the final % falls in.
 */
export const CONFIDENCE_BANDS = {
  /** TRUE or FALSE */
  definite: { min: 82, max: 100 },
  /** LIKELY_TRUE or LIKELY_FALSE */
  likely:   { min: 62, max: 81 },
  /** MIXED — credible sources conflict, or evidence too weak/uneven to lean either way */
  mixed:    { min: 42, max: 61 },
  /** Below mixed.min there is not enough strong evidence: UNVERIFIABLE, no % shown. */
} as const;

/**
 * Each source that supports or contradicts the claim has a strength:
 *   strength = credibility × relevance            (both 0–1, the two numbers on its card)
 * Strengths on one side combine like independent confirmations:
 *   side strength = 1 − (1 − s₁)(1 − s₂)…          (more and stronger sources → closer to 1)
 * Evidence strength for the verdict:
 *   winning side − opposingPenalty × losing side
 */
export const SOURCE_STRENGTH = {
  opposingPenalty: 0.5,
  /**
   * Below this evidence strength (0–1) the verdict is UNVERIFIABLE whatever the AI
   * says — e.g. one source with credibility 40% and relevance 25% (strength 10%).
   */
  minEvidenceStrength: 0.2,
  /** Credible = credibility at/above this (Tier 1/2). */
  credibleMin: 65,
  /**
   * CONFLICT (→ MIXED): credible sources on both sides, and the weaker side's total
   * strength (sum of its sources' strengths) is at least this fraction of the stronger side's.
   */
  conflictRatio: 0.6,
} as const;

/**
 * Source-based score = evidence score × evidenceWeight + aggregate source usefulness × usefulnessWeight.
 * The usefulness aggregate is the relevance-weighted mean of the linear-regression
 * ranking scores of the sources that supported or contradicted the claim.
 * 80/20 is an initial engineering choice, not a validated optimum — it needs
 * evaluation on independent real-world data.
 */
export const SOURCE_SCORE_BLEND = {
  evidenceWeight:   0.8,
  usefulnessWeight: 0.2,
} as const;

/** Final % = AI's confidence × llmWeight + source-based score × structuralWeight. */
export const CONFIDENCE_BLEND = {
  llmWeight:        0.4,
  structuralWeight: 0.6,
} as const;

/** AI confidence used when the AI calls the evidence MIXED — neither for nor against. */
export const MIXED_AI_CONFIDENCE = 50;

/** No-search path (settled knowledge, no sources): confidence never above this. */
export const DIRECT_DETERMINATION_MAX = 92;
