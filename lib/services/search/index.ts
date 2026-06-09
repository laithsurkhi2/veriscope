/**
 * lib/services/search/index.ts
 *
 * Factory that wires the TavilySearchProvider into a
 * SearchOrchestrator ready for use by the pipeline.
 *
 * Call createSearchOrchestrator() once per request (or cache
 * it as a module-level singleton if startup cost matters).
 */

import { SearchOrchestrator } from '../../search/orchestrator';
import { TavilySearchProvider } from './tavily';
import type { SearchOrchestratorConfig } from '../../search/types';

export { TavilySearchProvider } from './tavily';

const DEFAULT_CONFIG: Omit<SearchOrchestratorConfig, 'providers'> = {
  maxTotalResults:    20,
  deduplicate:        true,
  providerTimeoutMs:  15_000,
};

/**
 * Creates a SearchOrchestrator backed by Tavily.
 * Throws at construction time if TAVILY_API_KEY is missing.
 */
export function createSearchOrchestrator(): SearchOrchestrator {
  return new SearchOrchestrator({
    ...DEFAULT_CONFIG,
    providers: [new TavilySearchProvider()],
  });
}
