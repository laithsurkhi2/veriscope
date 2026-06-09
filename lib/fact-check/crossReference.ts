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

// ─────────────────────────────────────────────────────────────
// CROSS-REFERENCE
// ─────────────────────────────────────────────────────────────

/**
 * Analyses stance distribution across ranked sources and
 * produces a CrossReferenceResult.
 *
 * Consensus strength rules:
 *  - strong:   ≥ 70% of non-neutral sources agree (min 3 sources)
 *  - moderate: ≥ 55% agree (min 2 sources)
 *  - weak:     some agreement but not dominant
 *  - none:     roughly equal split or all neutral/unrelated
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

  const nonNeutral = supporting.length + contradicting.length;
  const total      = relevant.length;

  const consensusStrength = determineConsensus(
    supporting.length,
    contradicting.length,
    nonNeutral,
  );

  const conflictDescription =
    consensusStrength === 'weak' || nonNeutral > 0 && contradicting.length > 0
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
// CONSENSUS DETERMINATION
// ─────────────────────────────────────────────────────────────

function determineConsensus(
  supportingCount: number,
  contradictingCount: number,
  nonNeutralTotal: number,
): CrossReferenceResult['consensusStrength'] {
  if (nonNeutralTotal === 0) return 'none';

  const dominantCount = Math.max(supportingCount, contradictingCount);
  const dominanceRatio = dominantCount / nonNeutralTotal;

  if (dominanceRatio >= 0.70 && nonNeutralTotal >= 3) return 'strong';
  if (dominanceRatio >= 0.55 && nonNeutralTotal >= 2) return 'moderate';
  if (dominanceRatio >= 0.45) return 'weak';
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
  claim: Claim,
  supporting: RankedSource[],
  contradicting: RankedSource[],
): string {
  const parts: string[] = [];

  if (supporting.length > 0 && contradicting.length > 0) {
    const supportDomains = supporting
      .slice(0, 2)
      .map((s) => s.domain)
      .join(', ');
    const contradictDomains = contradicting
      .slice(0, 2)
      .map((s) => s.domain)
      .join(', ');

    parts.push(
      `${supporting.length} source(s) support the claim (including ${supportDomains}).`,
      `${contradicting.length} source(s) contradict it (including ${contradictDomains}).`,
    );
  } else if (contradicting.length > 0) {
    parts.push(
      `No sources support the claim; ${contradicting.length} source(s) contradict it.`,
    );
  } else if (supporting.length > 0) {
    parts.push(
      `${supporting.length} source(s) support the claim; none directly contradict it.`,
    );
  }

  return parts.join(' ');
}
