/**
 * lib/agents/shared/verdictResult.ts
 *
 * Turns a final Verdict into the API result. Shared by both text pipelines so
 * "contested" means the same thing everywhere: the verdict is MIXED because
 * credible sources genuinely conflict (lib/fact-check/finalVerdict.ts).
 */

import type { Claim, RankedSource, Verdict, VerificationResult } from '../../types/domain';
import { isConsistent } from '../../fact-check/finalVerdict';

export function verdictResult(input: {
  readonly requestId: string;
  readonly claim: Claim;
  /** Sources that supported or contradicted the claim. */
  readonly sources: RankedSource[];
  readonly processingMs: number;
  readonly verdict: Verdict;
  readonly conflictDescription: string | null;
}): VerificationResult {
  const { requestId, claim, sources, processingMs, verdict } = input;

  if (!isConsistent(verdict.label, verdict.confidence)) {
    // Every path goes through finalVerdict.ts, so this should be unreachable.
    console.error(`[verdict ${requestId}] label ${verdict.label} does not match ${verdict.confidence}%`, verdict.scoring);
  }

  if (process.env['NODE_ENV'] === 'development' && verdict.scoring) {
    const s = verdict.scoring;
    console.log(`[verdict] ${verdict.label} ${verdict.confidence ?? '—'}% · evidence ${s.evidenceScore ?? '—'} · usefulness ${s.aggregateUsefulness ?? '—'} (${s.usefulnessMethod ?? '—'})` +
      ` → source-based ${s.sourceBasedScore ?? '—'} · AI ${s.llmLabel} ${s.llmConfidence ?? '—'} · checks ${s.checks.join(', ') || 'none'}`);
  }

  const contested = verdict.label === 'MIXED' && verdict.scoring?.evidenceState === 'conflicting' && sources.length >= 2;
  if (contested) {
    return {
      status: 'contested',
      requestId, claim, sources, processingMs, verdict,
      conflictingSources: sources as [RankedSource, RankedSource, ...RankedSource[]],
      conflictDescription: input.conflictDescription ?? 'Credible sources disagree on this claim.',
    };
  }
  return { status: 'verified', requestId, claim, sources, processingMs, verdict };
}
