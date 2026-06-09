/**
 * lib/search/index.ts
 */
export * from './types';
export { SearchOrchestrator } from './orchestrator';
export { buildQueriesForClaim } from './queryBuilder';
export { normaliseResult, deduplicateResults, inferSourceType } from './normaliser';
