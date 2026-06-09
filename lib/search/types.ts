/**
 * lib/search/types.ts
 *
 * All types owned by the search module.
 * Consumers import from 'lib/search', not this file directly.
 */

import type { URLString, ISODateString, Source, SourceType } from '../types/domain';

// ─────────────────────────────────────────────────────────────
// PROVIDER INTERFACE
// ─────────────────────────────────────────────────────────────

/**
 * ISearchProvider is the contract every search backend must satisfy.
 *
 * Implementations (Perplexity, Brave, Google PSE, etc.) live in
 * lib/services/ and are injected into SearchOrchestrator at runtime.
 * This module never imports a concrete implementation.
 */
export interface ISearchProvider {
  readonly name: string;
  readonly supportedQueryTypes: SearchQueryType[];

  /**
   * Execute a search and return raw provider results.
   * Must not throw — return a SearchProviderError result instead.
   */
  search(query: SearchQuery): Promise<SearchProviderResult>;

  /** Optional: fetch full page content for a given URL */
  fetchContent?(url: URLString): Promise<PageContent | null>;
}

// ─────────────────────────────────────────────────────────────
// QUERY
// ─────────────────────────────────────────────────────────────

export type SearchQueryType =
  | 'factual'        // general fact search
  | 'news'           // recent news results
  | 'scientific'     // academic / journal results
  | 'image_reverse'  // reverse image search
  | 'social';        // social media posts

export interface SearchQuery {
  readonly id: string;
  readonly text: string;
  readonly type: SearchQueryType;
  readonly options: SearchQueryOptions;
}

export interface SearchQueryOptions {
  /** Maximum results to return */
  readonly maxResults: number;
  /** Only return results published after this date */
  readonly publishedAfter?: ISODateString;
  /** BCP-47 language filter */
  readonly language?: string;
  /** Domain allowlist — empty means no restriction */
  readonly allowedDomains?: string[];
  /** Domain blocklist */
  readonly blockedDomains?: string[];
  /** Freshness preference */
  readonly recencyBias: 'none' | 'week' | 'month' | 'year';
}

// ─────────────────────────────────────────────────────────────
// PROVIDER RESULTS
// ─────────────────────────────────────────────────────────────

export type SearchProviderResult = SearchProviderSuccess | SearchProviderError;

export interface SearchProviderSuccess {
  readonly ok: true;
  readonly provider: string;
  readonly queryId: string;
  readonly results: RawSearchResult[];
  readonly totalEstimated: number;
  readonly durationMs: number;
}

export interface SearchProviderError {
  readonly ok: false;
  readonly provider: string;
  readonly queryId: string;
  readonly code: 'rate_limited' | 'invalid_query' | 'provider_down' | 'timeout';
  readonly message: string;
  readonly retryAfterMs?: number;
}

export interface RawSearchResult {
  readonly url: URLString;
  readonly title: string;
  readonly snippet: string;
  readonly publishedAt: ISODateString | null;
  readonly domain: string;
  /** Provider-specific relevance score — not normalised */
  readonly providerScore?: number;
}

export interface PageContent {
  readonly url: URLString;
  readonly title: string;
  readonly bodyText: string;
  readonly publishedAt: ISODateString | null;
  readonly fetchedAt: ISODateString;
  readonly wordCount: number;
}

// ─────────────────────────────────────────────────────────────
// NORMALISED RESULT
// ─────────────────────────────────────────────────────────────

/**
 * NormalisedSearchResult is what the rest of the system consumes.
 * It is provider-agnostic and maps directly to Source.
 */
export interface NormalisedSearchResult
  extends Omit<Source, 'id' | 'fetchedAt' | 'type' | 'authors'> {
  readonly sourceProvider: string;
  readonly queryId: string;
  readonly inferredSourceType: SourceType;
}

// ─────────────────────────────────────────────────────────────
// ORCHESTRATOR
// ─────────────────────────────────────────────────────────────

export interface SearchOrchestratorConfig {
  /** Providers tried in priority order */
  readonly providers: ISearchProvider[];
  /** Max total results across all providers */
  readonly maxTotalResults: number;
  /** Deduplicate results by URL */
  readonly deduplicate: boolean;
  /** Provider-level timeout */
  readonly providerTimeoutMs: number;
}

export interface OrchestratedSearchResult {
  readonly queryId: string;
  readonly results: NormalisedSearchResult[];
  readonly providerResults: SearchProviderResult[];
  readonly deduplicatedCount: number;
  readonly durationMs: number;
}
