/**
 * lib/agents/langgraph/graph.ts
 *
 * Builds the compiled LangGraph state machine for text/URL/social-post
 * claim verification. Conceptual flow (see nodes.ts for what each node
 * actually does):
 *
 *   START
 *     -> analyzeClaim
 *     -> determineVerificationNeed
 *          |- verification NOT necessary -> directDetermination -> generateResult -> END
 *          |- verification necessary (default when uncertain) ->
 *               generateSearchQueries
 *               -> searchSources
 *               -> extractAndEvaluateEvidence
 *               -> checkEvidenceSufficiency
 *                    |- insufficient -> additionalResearch -> searchSources (loop)
 *                    |- conflicting  -> investigateConflict -> searchSources (loop)
 *                    |- sufficient   -> finalVerification -> generateResult -> END
 *
 * The research loop is bounded by LANGGRAPH.maxResearchIterations (lib/config) —
 * checkEvidenceSufficiency forces 'sufficient' once that cap is hit, so the
 * graph always terminates.
 */

import { StateGraph, START, END } from '@langchain/langgraph';
import { GraphState } from './state';
import {
  analyzeClaim,
  determineVerificationNeed,
  routeAfterVerificationNeed,
  directDetermination,
  generateSearchQueries,
  searchSources,
  extractAndEvaluateEvidence,
  checkEvidenceSufficiency,
  routeAfterSufficiencyCheck,
  additionalResearch,
  investigateConflict,
  finalVerification,
  generateResult,
} from './nodes';

export function buildVerificationGraph() {
  const graph = new StateGraph(GraphState)
    .addNode('analyzeClaim', analyzeClaim)
    .addNode('determineVerificationNeed', determineVerificationNeed)
    .addNode('directDetermination', directDetermination)
    .addNode('generateSearchQueries', generateSearchQueries)
    .addNode('searchSources', searchSources)
    .addNode('extractAndEvaluateEvidence', extractAndEvaluateEvidence)
    .addNode('checkEvidenceSufficiency', checkEvidenceSufficiency)
    .addNode('additionalResearch', additionalResearch)
    .addNode('investigateConflict', investigateConflict)
    .addNode('finalVerification', finalVerification)
    .addNode('generateResult', generateResult)

    .addEdge(START, 'analyzeClaim')
    .addEdge('analyzeClaim', 'determineVerificationNeed')

    .addConditionalEdges('determineVerificationNeed', routeAfterVerificationNeed, {
      directDetermination: 'directDetermination',
      generateSearchQueries: 'generateSearchQueries',
    })

    .addEdge('directDetermination', 'generateResult')

    .addEdge('generateSearchQueries', 'searchSources')
    .addEdge('searchSources', 'extractAndEvaluateEvidence')
    .addEdge('extractAndEvaluateEvidence', 'checkEvidenceSufficiency')

    .addConditionalEdges('checkEvidenceSufficiency', routeAfterSufficiencyCheck, {
      additionalResearch: 'additionalResearch',
      investigateConflict: 'investigateConflict',
      finalVerification: 'finalVerification',
    })

    .addEdge('additionalResearch', 'searchSources')
    .addEdge('investigateConflict', 'searchSources')
    .addEdge('finalVerification', 'generateResult')
    .addEdge('generateResult', END);

  return graph.compile();
}

export type VerificationGraph = ReturnType<typeof buildVerificationGraph>;
