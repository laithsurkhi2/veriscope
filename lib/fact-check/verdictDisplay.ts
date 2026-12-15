/**
 * lib/fact-check/verdictDisplay.ts
 *
 * What the results page shows for an API result. It passes the backend's
 * final label and % through unchanged — the page never recomputes or
 * reinterprets them (lib/fact-check/finalVerdict.ts is the only place they're decided).
 */

import type { VerdictLabel, VerificationResult } from '../types/domain';

export const VERDICT_LABEL_TEXT: Record<VerdictLabel, string> = {
  TRUE: 'True',
  LIKELY_TRUE: 'Likely True',
  MIXED: 'Mixed',
  LIKELY_FALSE: 'Likely False',
  FALSE: 'False',
  UNVERIFIABLE: 'Unverifiable',
};

export interface VerdictDisplay {
  readonly label: VerdictLabel;
  readonly labelText: string;
  /** Shown as "N%"; null hides the percentage (UNVERIFIABLE). */
  readonly confidence: number | null;
}

/** null for error results, which show an error message instead of a verdict. */
export function verdictDisplay(result: VerificationResult): VerdictDisplay | null {
  if (result.status === 'error') return null;
  if (result.status === 'unverifiable') {
    return { label: 'UNVERIFIABLE', labelText: VERDICT_LABEL_TEXT.UNVERIFIABLE, confidence: null };
  }
  const { label, confidence } = result.verdict;
  return { label, labelText: VERDICT_LABEL_TEXT[label], confidence };
}

/**
 * Plain-language label for a source's strength (credibility × relevance, 0–1),
 * shown on source cards instead of the raw %, which always reads low because
 * it is two percentages multiplied. Display only — the verdict uses the number.
 */
export function sourceWeightLabel(strength: number): 'Strong evidence' | 'Moderate evidence' | 'Limited evidence' {
  if (strength >= 0.6) return 'Strong evidence';
  if (strength >= 0.3) return 'Moderate evidence';
  return 'Limited evidence';
}
