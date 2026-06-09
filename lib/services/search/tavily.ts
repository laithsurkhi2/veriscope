/**
 * lib/services/search/tavily.ts
 *
 * Concrete implementation of ISearchProvider backed by Tavily Search API.
 *
 * Tavily is purpose-built for AI applications — it returns AI-extracted
 * content rather than raw HTML, which means our normaliser receives
 * clean snippets rather than boilerplate navigation text.
 *
 * API docs: https://docs.tavily.com/docs/tavily-api/rest_api
 *
 * Environment variable required:
 *   TAVILY_API_KEY — never hardcoded, always read from process.env
 */

import type {
  ISearchProvider,
  SearchQuery,
  SearchQueryType,
  SearchProviderResult,
  RawSearchResult,
  PageContent,
} from '../../search/types';
import type { URLString, ISODateString } from '../../types/domain';
import { toURLString, toISODateString } from '../../types/domain';

// ─────────────────────────────────────────────────────────────
// TAVILY API TYPES
// ─────────────────────────────────────────────────────────────

interface TavilySearchRequest {
  api_key: string;
  query: string;
  search_depth: 'basic' | 'advanced';
  topic: 'general' | 'news';
  max_results: number;
  include_answer: boolean;
  include_raw_content: boolean;
  include_domains?: string[];
  exclude_domains?: string[];
  days?: number; // news recency window in days
}

interface TavilySearchResponse {
  query: string;
  answer?: string;
  results: TavilyResult[];
  response_time: number;
}

interface TavilyResult {
  title: string;
  url: string;
  content: string;           // AI-extracted snippet
  raw_content?: string;      // full page text (when requested)
  score: number;             // 0–1 relevance score from Tavily
  published_date?: string;   // ISO-8601 or null
}

// ─────────────────────────────────────────────────────────────
// PROVIDER
// ─────────────────────────────────────────────────────────────

export class TavilySearchProvider implements ISearchProvider {
  readonly name = 'tavily';
  readonly supportedQueryTypes: SearchQueryType[] = [
    'factual', 'news', 'scientific', 'social',
  ];

  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.tavily.com/search';

  constructor() {
    const key = process.env['TAVILY_API_KEY'];
    if (!key) {
      throw new Error(
        'TAVILY_API_KEY is not set. Add it to .env.local.\n' +
        'Get your key at: https://app.tavily.com',
      );
    }
    this.apiKey = key;
  }

  async search(query: SearchQuery): Promise<SearchProviderResult> {
    const startedAt = Date.now();

    const requestBody: TavilySearchRequest = {
      api_key:              this.apiKey,
      query:                query.text,
      search_depth:         this.selectDepth(query.type),
      topic:                query.type === 'news' ? 'news' : 'general',
      max_results:          Math.min(query.options.maxResults, 20),
      include_answer:       false,
      include_raw_content:  false,
      exclude_domains:      query.options.blockedDomains ?? [],
      ...(query.options.allowedDomains?.length
        ? { include_domains: query.options.allowedDomains }
        : {}),
      ...(query.type === 'news'
        ? { days: this.recencyToDays(query.options.recencyBias) }
        : {}),
    };

    let response: Response;
    try {
      response = await fetch(this.baseUrl, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(requestBody),
        signal:  AbortSignal.timeout(15_000),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      return {
        ok: false,
        provider:  this.name,
        queryId:   query.id,
        code:      isTimeout ? 'timeout' : 'provider_down',
        message:   isTimeout ? 'Tavily request timed out after 15s' : String(err),
      };
    }

    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('Retry-After') ?? 60) * 1000;
      return {
        ok: false,
        provider:    this.name,
        queryId:     query.id,
        code:        'rate_limited',
        message:     'Tavily rate limit reached',
        retryAfterMs: retryAfter,
      };
    }

    if (!response.ok) {
      return {
        ok:       false,
        provider: this.name,
        queryId:  query.id,
        code:     'provider_down',
        message:  `Tavily API returned HTTP ${response.status}`,
      };
    }

    let body: TavilySearchResponse;
    try {
      body = await response.json() as TavilySearchResponse;
    } catch {
      return {
        ok:       false,
        provider: this.name,
        queryId:  query.id,
        code:     'provider_down',
        message:  'Tavily returned unparseable JSON',
      };
    }

    const results: RawSearchResult[] = body.results
      .map((r) => this.normaliseResult(r))
      .filter((r): r is RawSearchResult => r !== null);

    return {
      ok:             true,
      provider:       this.name,
      queryId:        query.id,
      results,
      totalEstimated: body.results.length,
      durationMs:     Date.now() - startedAt,
    };
  }

  async fetchContent(url: URLString): Promise<PageContent | null> {
    const startedAt = Date.now();

    const requestBody = {
      api_key:             this.apiKey,
      query:               `site:${url}`,
      search_depth:        'advanced' as const,
      topic:               'general' as const,
      max_results:         1,
      include_answer:      false,
      include_raw_content: true,
    };

    try {
      const response = await fetch(this.baseUrl, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(requestBody),
        signal:  AbortSignal.timeout(20_000),
      });

      if (!response.ok) return null;

      const body = await response.json() as TavilySearchResponse;
      const first = body.results[0];
      if (!first) return null;

      const bodyText = first.raw_content ?? first.content;

      return {
        url,
        title:       first.title,
        bodyText,
        publishedAt: this.parseDate(first.published_date),
        fetchedAt:   toISODateString(new Date().toISOString()),
        wordCount:   bodyText.split(/\s+/).length,
      };
    } catch {
      return null;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────

  private normaliseResult(r: TavilyResult): RawSearchResult | null {
    let url: URLString;
    try {
      url = toURLString(r.url);
    } catch {
      return null;
    }

    if (!r.title.trim() || !r.content.trim()) return null;

    const domain = this.extractDomain(r.url);
    if (!domain) return null;

    return {
      url,
      title:         r.title.trim(),
      snippet:       r.content.trim().slice(0, 500),
      publishedAt:   this.parseDate(r.published_date),
      domain,
      providerScore: r.score,
    };
  }

  /** Tavily advanced depth fetches full page content — more tokens, higher cost */
  private selectDepth(type: SearchQueryType): 'basic' | 'advanced' {
    return type === 'scientific' ? 'advanced' : 'basic';
  }

  private recencyToDays(bias: SearchQuery['options']['recencyBias']): number {
    switch (bias) {
      case 'week':  return 7;
      case 'month': return 30;
      case 'year':  return 365;
      case 'none':  return 3650; // ~10 years
    }
  }

  private parseDate(raw: string | null | undefined): ISODateString | null {
    if (!raw) return null;
    try {
      return toISODateString(new Date(raw).toISOString());
    } catch {
      return null;
    }
  }

  private extractDomain(url: string): string | null {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return null;
    }
  }
}
