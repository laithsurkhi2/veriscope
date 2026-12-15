/**
 * lib/fact-check/crossReference.ts
 *
 * Cross-reference engine: analyses how a set of ranked sources
 * agree or disagree about a claim and produces a CrossReferenceResult.
 *
 * This runs before the LLM verdict step — it provides the
 * structural consensus data that anchors the confidence score
 * and feeds the verdict prompt.
 */

import type { Claim, RankedSource } from '../types/domain';
import type { CrossReferenceResult } from '../types/agent';
import { CONSENSUS, CREDIBILITY_TIERS } from '../config/scoring';

// ─────────────────────────────────────────────────────────────
// CROSS-REFERENCE
// ─────────────────────────────────────────────────────────────

/**
 * Analyses stance distribution across ranked sources and
 * produces a CrossReferenceResult.
 *
 * Consensus strength rules:
 *  - strong / moderate / weak: the winning side's share of credibility-weighted
 *    support clears CONSENSUS.strongRatio / moderateRatio / weakRatio
 *  - none: roughly equal split or all neutral/unrelated
 */
export function crossReferenceSources(
  claim: Claim,
  sources: RankedSource[],
): CrossReferenceResult {
  // Filter out unrelated sources — they don't contribute to consensus
  const relevant = sources.filter((s) => s.stance !== 'unrelated');

  const supporting    = relevant.filter((s) => s.stance === 'supports');
  const contradicting = relevant.filter((s) => s.stance === 'contradicts');
  const neutral       = relevant.filter((s) => s.stance === 'neutral');

  const consensusStrength = determineWeightedConsensus(supporting, contradicting);

  const nonNeutral = supporting.length + contradicting.length;
  const conflictDescription =
    consensusStrength === 'weak' || (nonNeutral > 0 && contradicting.length > 0)
      ? buildConflictDescription(claim, supporting, contradicting)
      : null;

  return {
    supportingCount:    supporting.length,
    contradictingCount: contradicting.length,
    neutralCount:       neutral.length,
    consensusStrength,
    conflictDescription,
  };
}

// ─────────────────────────────────────────────────────────────
// CONSENSUS DETERMINATION — authority-weighted
// ─────────────────────────────────────────────────────────────

const TIER1_MIN = CREDIBILITY_TIERS.tier1Min;
const LOW_CRED  = CREDIBILITY_TIERS.lowCredibilityMax;

/**
 * Determines consensus strength using credibility-weighted evidence.
 *
 * A single Tier 1 source (credibility ≥ 85) opposing only low-credibility
 * (< 50) sources produces "strong" consensus — matching the investigator
 * principle: one Reuters article outweighs ten conspiracy blogs.
 */
function determineWeightedConsensus(
  supporting: RankedSource[],
  contradicting: RankedSource[],
): CrossReferenceResult['consensusStrength'] {
  const nonNeutralTotal = supporting.length + contradicting.length;
  if (nonNeutralTotal === 0) return 'none';

  // Authority-weighted sums: sum of credibilityScore for each side
  const wSupport = supporting.reduce((sum, s) => sum + s.credibilityScore, 0);
  const wContra  = contradicting.reduce((sum, s) => sum + s.credibilityScore, 0);
  const wTotal   = wSupport + wContra;

  const dominantW      = Math.max(wSupport, wContra);
  const dominanceRatio = wTotal > 0 ? dominantW / wTotal : 0;

  // Tier 1 override: high-authority source(s) vs only low-credibility opposition.
  // This prevents conspiracy blogs from creating "moderate" or "weak" consensus
  // against NASA/Reuters/BBC/AP confirming a claim.
  const hasTier1Support = supporting.some((s) => s.credibilityScore >= TIER1_MIN);
  const hasTier1Contra  = contradicting.some((s) => s.credibilityScore >= TIER1_MIN);
  const allContraLow    = contradicting.length > 0 && contradicting.every((s) => s.credibilityScore < LOW_CRED);
  const allSupportLow   = supporting.length > 0   && supporting.every((s) => s.credibilityScore < LOW_CRED);

  if (hasTier1Support && allContraLow) return 'strong';
  if (hasTier1Contra  && allSupportLow) return 'strong';

  // Standard weighted ratio thresholds
  // (lower count floor than before — quality matters more than quantity)
  if (dominanceRatio >= CONSENSUS.strongRatio && nonNeutralTotal >= CONSENSUS.minDecisiveSources) return 'strong';
  if (dominanceRatio >= CONSENSUS.moderateRatio && nonNeutralTotal >= CONSENSUS.minDecisiveSources) return 'moderate';
  if (dominanceRatio >= CONSENSUS.weakRatio) return 'weak';
  return 'none';
}

// ─────────────────────────────────────────────────────────────
// CONFLICT DESCRIPTION
// ─────────────────────────────────────────────────────────────

/**
 * Builds a human-readable description of the conflict
 * between supporting and contradicting sources.
 *
 * This feeds into the LLM prompt — it gives the model
 * structured context about the disagreement rather than
 * making it infer the conflict from raw snippets.
 */
function buildConflictDescription(
  _claim: Claim,
  supporting: RankedSource[],
  contradicting: RankedSource[],
): string {
  const fmt = (sources: RankedSource[], max = 2): string =>
    sources
      .slice(0, max)
      .map((s) => `${s.domain} (credibility: ${s.credibilityScore})`)
      .join(', ');

  const parts: string[] = [];

  if (supporting.length > 0 && contradicting.length > 0) {
    parts.push(
      `${supporting.length} source(s) support the claim (e.g. ${fmt(supporting)}).`,
      `${contradicting.length} source(s) contradict it (e.g. ${fmt(contradicting)}).`,
    );

    // Flag credibility asymmetry so the LLM can weigh it properly
    const maxSupportCred  = Math.max(...supporting.map((s) => s.credibilityScore));
    const maxContraCred   = Math.max(...contradicting.map((s) => s.credibilityScore));
    if (maxSupportCred >= TIER1_MIN && maxContraCred < LOW_CRED) {
      parts.push(`NOTE: supporting sources are high-authority (Tier 1/2); contradicting sources are low-credibility (Tier 3).`);
    } else if (maxContraCred >= TIER1_MIN && maxSupportCred < LOW_CRED) {
      parts.push(`NOTE: contradicting sources are high-authority (Tier 1/2); supporting sources are low-credibility (Tier 3).`);
    }
  } else if (contradicting.length > 0) {
    parts.push(`No sources support the claim; ${contradicting.length} source(s) contradict it (${fmt(contradicting)}).`);
  } else if (supporting.length > 0) {
    parts.push(`${supporting.length} source(s) support the claim (${fmt(supporting)}); none directly contradict it.`);
  }

  return parts.join(' ');
}
