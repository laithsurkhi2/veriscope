/**
 * lib/agents/langgraph/state.ts
 *
 * Shared graph state for the LangGraph-orchestrated text/URL/social-post
 * verification flow. LangGraph threads this object through every node —
 * each node returns a partial update, and the Annotation reducer below
 * decides how that update merges into the running state.
 */

import { Annotation } from '@langchain/langgraph';
import type { ClaimPartVerdict, ClaimType, NamedEntity, RankedSource, VerdictLabel, VerdictScoring } from '../../types/domain';

// ─────────────────────────────────────────────────────────────
// SUPPORTING TYPES
// ─────────────────────────────────────────────────────────────

/** A specific excerpt pulled from one source, tied back to that source. */
export interface EvidenceItem {
  readonly sourceId: string;
  readonly domain: string;
  readonly excerpt: string;
  readonly relatesTo: string;
}

/** Per-source stance judgement — mirrors AnalysedSource from sourceAnalyser.ts. */
export interface SourceEvaluation {
  readonly sourceId: string;
  readonly domain: string;
  readonly stance: 'supports' | 'contradicts' | 'neutral' | 'unrelated';
  readonly explanation: string;
  readonly credibilityNotes: string;
}

export type EvidenceSufficiency = 'unknown' | 'sufficient' | 'insufficient' | 'conflicting';

/** Why determineVerificationNeed decided external research is/isn't needed. */
export type VerificationNeedCategory =
  | 'stable_knowledge'   // well-established, uncontroversial — no research needed
  | 'time_sensitive'
  | 'recent_event'
  | 'current_entity'     // current person, organization, product, service, policy
  | 'statistic'
  | 'source_dependent'   // depends on a specific study, article, announcement, quote
  | 'ambiguous'
  | 'uncertain';          // the router itself wasn't sure — defaults to researching

// ─────────────────────────────────────────────────────────────
// REDUCERS
// ─────────────────────────────────────────────────────────────

/** Last write wins — used for scalar/object fields a node fully replaces. */
function replace<T>(_current: T, update: T): T {
  return update;
}

/** Sources accumulate across research iterations, deduplicated by URL. */
function mergeSources(current: RankedSource[], update: RankedSource[]): RankedSource[] {
  const byUrl = new Map(current.map((s) => [s.url, s]));
  for (const s of update) byUrl.set(s.url, s);
  return [...byUrl.values()];
}

/** Append-only lists (evidence, evaluations, conflicts, trace) grow across iterations. */
function append<T>(current: T[], update: T[]): T[] {
  return [...current, ...update];
}

// ─────────────────────────────────────────────────────────────
// GRAPH STATE
// ─────────────────────────────────────────────────────────────

export const GraphState = Annotation.Root({
  // Request bookkeeping
  requestId:  Annotation<string>({ reducer: replace, default: () => '' }),
  startedAt:  Annotation<number>({ reducer: replace, default: () => Date.now() }),

  // Input
  originalInput: Annotation<string>({ reducer: replace, default: () => '' }),

  // Claim analysis
  normalizedClaim: Annotation<string>({ reducer: replace, default: () => '' }),
  claimType:        Annotation<ClaimType>({ reducer: replace, default: () => 'unclassified' }),
  entities:         Annotation<NamedEntity[]>({ reducer: replace, default: () => [] }),
  keywords:         Annotation<string[]>({ reducer: replace, default: () => [] }),
  /** Each separate assertion in the claim ("A and B" → [A, B]); one item for a simple claim. */
  claimParts:       Annotation<string[]>({ reducer: replace, default: () => [] }),

  // Verification-need gate — decides whether this claim goes through external
  // research at all, or gets answered directly from well-established knowledge.
  verificationNecessary: Annotation<boolean | null>({ reducer: replace, default: () => null }),
  verificationType:      Annotation<VerificationNeedCategory | null>({ reducer: replace, default: () => null }),
  verificationReason:    Annotation<string>({ reducer: replace, default: () => '' }),

  // Research loop
  searchQueries:      Annotation<string[]>({ reducer: replace, default: () => [] }),
  sources:            Annotation<RankedSource[]>({ reducer: mergeSources, default: () => [] }),
  sourceEvaluations:  Annotation<SourceEvaluation[]>({ reducer: append, default: () => [] }),
  evidence:           Annotation<EvidenceItem[]>({ reducer: append, default: () => [] }),
  supportingEvidence: Annotation<EvidenceItem[]>({ reducer: replace, default: () => [] }),
  contradictingEvidence: Annotation<EvidenceItem[]>({ reducer: replace, default: () => [] }),
  conflicts:          Annotation<string[]>({ reducer: replace, default: () => [] }),

  researchIteration:  Annotation<number>({ reducer: replace, default: () => 0 }),
  evidenceSufficient: Annotation<EvidenceSufficiency>({ reducer: replace, default: () => 'unknown' }),

  // Final verdict
  finalVerdictLabel:   Annotation<VerdictLabel | null>({ reducer: replace, default: () => null }),
  finalConfidence:     Annotation<number | null>({ reducer: replace, default: () => null }),
  finalShortSummary:   Annotation<string>({ reducer: replace, default: () => '' }),
  finalLongSummary:    Annotation<string>({ reducer: replace, default: () => '' }),
  finalNuances:        Annotation<string[]>({ reducer: replace, default: () => [] }),
  finalParts:          Annotation<ClaimPartVerdict[] | null>({ reducer: replace, default: () => null }),
  /** How the final label and % were reached (debugging). */
  finalScoring:        Annotation<VerdictScoring | null>({ reducer: replace, default: () => null }),
  citations:           Annotation<RankedSource[]>({ reducer: replace, default: () => [] }),

  // Diagnostics — never shown to the user, used for logs/debugging only
  errors: Annotation<string[]>({ reducer: append, default: () => [] }),
  trace:  Annotation<string[]>({ reducer: append, default: () => [] }),
});

export type GraphStateType = typeof GraphState.State;
export type GraphStateUpdate = typeof GraphState.Update;
