/**
 * lib/agents/langgraph/pipeline.ts
 *
 * ✅ ACTIVE — this is the pipeline app/api/verify/route.ts uses.
 *
 * Input is treated as a typed claim. Links are not fetched — the text goes
 * straight into the graph. (URL fetching still exists in shared/urlResolver.ts,
 * used only by the legacy pipeline, if it's needed again later.)
 *
 * Top-level entry point for the LangGraph-orchestrated claim verification
 * flow. Same input/output contract as the legacy
 * runVerificationPipeline() (lib/agents/legacy/pipeline.ts), so the API route
 * can swap between them without touching the frontend.
 */

import { randomUUID } from 'crypto';
import type { Claim, VerificationResult } from '../../types/domain';
import { toConfidenceScore, toISODateString } from '../../types/domain';
import { fallbackClaim } from '../shared/fallbackClaim';
import { verdictResult } from '../shared/verdictResult';
import { crossReferenceSources } from '../../fact-check/crossReference';
import { buildVerificationGraph } from './graph';
import type { GraphStateType } from './state';

export interface VerificationPipelineInput {
  requestId: string;
  rawInput:  string;
  inputType: 'text' | 'url' | 'social_post';
}

const graph = buildVerificationGraph();

export async function runLangGraphVerificationPipeline(
  input: VerificationPipelineInput,
): Promise<VerificationResult> {
  const startedAt = Date.now();
  const requestId = input.requestId;

  // ── Run the graph ─────────────────────────────────────────────
  let finalState: GraphStateType;
  try {
    finalState = await graph.invoke({
      requestId,
      startedAt,
      originalInput: input.rawInput,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      status: 'error',
      requestId,
      claim: fallbackClaim(input.rawInput),
      sources: [],
      processingMs: Date.now() - startedAt,
      error: { code: 'INTERNAL', message, retryable: true },
    };
  }

  console.log(`[LangGraph ${requestId}] trace:\n${finalState.trace.join('\n')}`);
  if (finalState.errors.length > 0) {
    console.warn(`[LangGraph ${requestId}] node errors:\n${finalState.errors.join('\n')}`);
  }

  // The AI service failed (out of credits, outage, bad key): report an error,
  // not "Unverifiable" — that would tell the user the claim can't be checked
  // when really the app couldn't check it.
  const aiFailure = searchServiceFailure(finalState.errors) ?? aiServiceFailure(finalState.errors);
  if (aiFailure && (!finalState.finalVerdictLabel || finalState.finalVerdictLabel === 'UNVERIFIABLE')) {
    return {
      status: 'error',
      requestId,
      claim: fallbackClaim(input.rawInput),
      sources: [],
      processingMs: Date.now() - startedAt,
      error: aiFailure,
    };
  }

  const claim = finalStateToClaim(finalState, input.rawInput);
  const relevantSources = finalState.sources.filter(
    (s) => s.stance === 'supports' || s.stance === 'contradicts',
  );

  // No verdict was produced at all. This covers two distinct cases the graph can
  // land in: the research path ran but never found decisive evidence (finalVerification
  // returned 'insufficient'), or nothing was searched because directDetermination itself
  // failed (see its catch block, which returns UNVERIFIABLE rather than leaving the
  // label unset — so reaching here with 0 sources almost always means the research
  // path was taken and genuinely came up empty, not that verification was skipped).
  if (!finalState.finalVerdictLabel) {
    return {
      status: 'unverifiable',
      requestId,
      claim,
      sources: relevantSources,
      processingMs: Date.now() - startedAt,
      reason: finalState.sources.length === 0 ? 'insufficient_sources' : 'claim_too_vague',
    };
  }

  const verdict = {
    label: finalState.finalVerdictLabel,
    confidence: finalState.finalConfidence === null ? null : toConfidenceScore(finalState.finalConfidence),
    shortSummary: finalState.finalShortSummary,
    longSummary: finalState.finalLongSummary,
    nuances: finalState.finalNuances,
    ...(finalState.finalParts ? { parts: finalState.finalParts } : {}),
    determinedAt: toISODateString(new Date().toISOString()),
    ...(finalState.finalScoring ? { scoring: finalState.finalScoring } : {}),
  };

  return verdictResult({
    requestId,
    claim,
    sources: relevantSources,
    processingMs: Date.now() - startedAt,
    verdict,
    conflictDescription: crossReferenceSources(claim, finalState.sources).conflictDescription,
  });
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

/** The first node error that came from the AI provider itself, as a user-facing error. */
export function aiServiceFailure(errors: readonly string[]): { code: string; message: string; retryable: boolean } | null {
  const providerError = errors.find((e) => /\b(401|402|403|429|5\d\d)\b|credits|rate.?limit|timed? ?out|ECONN|fetch failed|api key/i.test(e));
  if (!providerError) return null;
  if (/\b402\b|credits/i.test(providerError)) {
    return { code: 'AI_OUT_OF_CREDITS', message: 'The AI service is out of credits, so this claim could not be checked. Please try again later.', retryable: true };
  }
  if (/\b401\b|\b403\b|api key/i.test(providerError)) {
    return { code: 'AI_AUTH', message: 'The AI service rejected our credentials, so this claim could not be checked.', retryable: false };
  }
  return { code: 'AI_UNAVAILABLE', message: 'The AI service is temporarily unavailable, so this claim could not be checked. Please try again.', retryable: true };
}

/** The web search failed on every query of a round, so the claim was never really checked. */
export function searchServiceFailure(errors: readonly string[]): { code: string; message: string; retryable: boolean } | null {
  return errors.some((e) => e.startsWith('search service failed'))
    ? { code: 'SEARCH_UNAVAILABLE', message: 'The web search service is unavailable (it may be out of credits), so this claim could not be checked. Please try again later.', retryable: true }
    : null;
}

function finalStateToClaim(state: GraphStateType, rawInput: string): Claim {
  return {
    id: randomUUID(),
    rawText: rawInput,
    normalizedText: state.normalizedClaim || rawInput,
    type: state.claimType,
    extractedAt: toISODateString(new Date().toISOString()),
    language: 'en',
    entities: state.entities,
    keywords: state.keywords,
    parts: state.claimParts,
  };
}
