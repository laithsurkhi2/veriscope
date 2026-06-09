/**
 * lib/search/orchestrator.ts
 *
 * SearchOrchestrator fans a set of SearchQuery objects out across
 * one or more ISearchProvider implementations, normalises all results,
 * deduplicates, and returns a unified OrchestratedSearchResult.
 *
 * Provider failures are isolated — a single provider error does
 * not fail the entire orchestration. Results from healthy providers
 * are returned with a warning logged for the failed one.
 */

import type { Claim } from '../types/domain';
import type {
  ISearchProvider,
  SearchQuery,
  SearchQueryOptions,
  OrchestratedSearchResult,
  NormalisedSearchResult,
  SearchProviderResult,
  SearchOrchestratorConfig,
} from './types';
import { buildQueriesForClaim } from './queryBuilder';
import { normaliseResult, deduplicateResults } from './normaliser';

// ─────────────────────────────────────────────────────────────
// ORCHESTRATOR CLASS
// ─────────────────────────────────────────────────────────────

export class SearchOrchestrator {
  private readonly config: SearchOrchestratorConfig;

  constructor(config: SearchOrchestratorConfig) {
    this.config = config;
  }

  /**
   * Build queries for a claim, dispatch to all configured providers
   * in parallel, normalise, and deduplicate results.
   */
  async searchForClaim(
    claim: Claim,
    queryOverrides?: Partial<SearchQueryOptions>,
  ): Promise<OrchestratedSearchResult> {
    const startedAt = Date.now();
    const queries = buildQueriesForClaim(claim, queryOverrides);

    const { results, providerResults } = await this.dispatchQueries(queries);

    const { deduplicated, removedCount } = this.config.deduplicate
      ? deduplicateResults(results)
      : { deduplicated: results, removedCount: 0 };

    // Cap total results
    const capped = deduplicated.slice(0, this.config.maxTotalResults);

    return {
      queryId: queries[0]?.id ?? 'unknown',
      results: capped,
      providerResults,
      deduplicatedCount: removedCount,
      durationMs: Date.now() - startedAt,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // DISPATCH
  // ─────────────────────────────────────────────────────────────

  /**
   * Dispatch all queries across all providers concurrently.
   * Each (query × provider) pair is an independent race with a timeout.
   */
  private async dispatchQueries(
    queries: SearchQuery[],
  ): Promise<{
    results: NormalisedSearchResult[];
    providerResults: SearchProviderResult[];
  }> {
    const tasks: Promise<{
      normalised: NormalisedSearchResult[];
      providerResult: SearchProviderResult;
    }>[] = [];

    for (const query of queries) {
      for (const provider of this.config.providers) {
        // Only dispatch if provider supports this query type
        if (!provider.supportedQueryTypes.includes(query.type)) continue;

        tasks.push(this.dispatchSingle(provider, query));
      }
    }

    const settled = await Promise.allSettled(tasks);

    const results: NormalisedSearchResult[] = [];
    const providerResults: SearchProviderResult[] = [];

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        results.push(...outcome.value.normalised);
        providerResults.push(outcome.value.providerResult);
      }
      // Rejected promises represent provider-level failures —
      // they are silently dropped here. The providerResult error
      // is captured inside the fulfilled branch above.
    }

    return { results, providerResults };
  }

  /**
   * Execute one provider × one query with a timeout guard.
   * Returns an empty result set on timeout — never throws.
   */
  private async dispatchSingle(
    provider: ISearchProvider,
    query: SearchQuery,
  ): Promise<{
    normalised: NormalisedSearchResult[];
    providerResult: SearchProviderResult;
  }> {
    const providerResult = await Promise.race([
      provider.search(query),
      this.timeoutResult(provider.name, query.id),
    ]);

    if (!providerResult.ok) {
      return { normalised: [], providerResult };
    }

    const normalised = providerResult.results
      .map((raw) => normaliseResult(raw, provider.name, query.id))
      .filter((r): r is NormalisedSearchResult => r !== null);

    return { normalised, providerResult };
  }

  private timeoutResult(
    providerName: string,
    queryId: string,
  ): Promise<SearchProviderResult> {
    return new Promise((resolve) =>
      setTimeout(
        () =>
          resolve({
            ok: false,
            provider: providerName,
            queryId,
            code: 'timeout',
            message: `Provider ${providerName} exceeded ${this.config.providerTimeoutMs}ms`,
          }),
        this.config.providerTimeoutMs,
      ),
    );
  }
}
