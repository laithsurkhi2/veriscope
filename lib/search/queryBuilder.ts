/**
 * lib/search/queryBuilder.ts
 *
 * Builds targeted SearchQuery objects from a Claim.
 *
 * Strategy:
 *  - Factual claims → general + news queries
 *  - Statistical claims → scientific + general queries
 *  - Quote claims → exact-phrase news + general queries
 *  - Predictive claims → general only (no news bias)
 *
 * The builder never calls a provider — it only constructs
 * typed query objects for SearchOrchestrator to dispatch.
 */

import { randomUUID } from 'crypto';
import type { Claim } from '../types/domain';
import type { SearchQuery, SearchQueryOptions, SearchQueryType } from './types';
import { LOW_CREDIBILITY_DOMAINS, SEARCH } from '../config/pipeline';

// ─────────────────────────────────────────────────────────────
// CONFIGURATION
// ─────────────────────────────────────────────────────────────

const DEFAULT_OPTIONS: SearchQueryOptions = {
  maxResults: SEARCH.maxResultsPerQuery,
  language: 'en',
  allowedDomains: [],
  blockedDomains: LOW_CREDIBILITY_DOMAINS,
  recencyBias: 'year',
};

// ─────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────

/**
 * Returns one or more SearchQuery objects for a given claim.
 * Multiple queries target different result types (news, scientific, general).
 */
export function buildQueriesForClaim(
  claim: Claim,
  overrides?: Partial<SearchQueryOptions>,
): SearchQuery[] {
  const base: SearchQueryOptions = { ...DEFAULT_OPTIONS, ...overrides };

  switch (claim.type) {
    case 'factual':
      return [
        buildQuery(claim, 'factual', base),
        buildQuery(claim, 'news', { ...base, recencyBias: 'month' }),
      ];

    case 'statistical':
      return [
        buildQuery(claim, 'scientific', base),
        buildQuery(claim, 'factual', base),
      ];

    case 'quote':
      return [
        buildQuery(claim, 'news', { ...base, recencyBias: 'week' }),
        buildQuery(claim, 'factual', base),
      ];

    case 'predictive':
      // Also fire a news query — if this "predictive" claim actually already
      // happened (misclassified relative to today's date), news search is far
      // more likely to surface the result than a general-web-only query.
      return [
        buildQuery(claim, 'factual', { ...base, recencyBias: 'none' }),
        buildQuery(claim, 'news', { ...base, recencyBias: 'year' }),
      ];

    case 'image':
      // Image claims are often historical events — no recency bias so we find
      // articles from any year, not just the last month.
      return [
        buildQuery(claim, 'factual', { ...base, recencyBias: 'none' }),
        buildQuery(claim, 'news',    { ...base, recencyBias: 'none' }),
      ];

    case 'unclassified':
      return [
        buildQuery(claim, 'factual', base),
        buildQuery(claim, 'news', { ...base, recencyBias: 'month' }),
      ];
  }
}

// ─────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────

function buildQuery(
  claim: Claim,
  type: SearchQueryType,
  options: SearchQueryOptions,
): SearchQuery {
  return {
    id: randomUUID(),
    text: buildQueryText(claim, type),
    type,
    options,
  };
}

/**
 * Constructs the text string sent to the search provider.
 *
 * Rules:
 *  - Quote claims: wrap the attributed text in double-quotes
 *    so providers treat it as a phrase match.
 *  - Scientific queries: append "study" or "research" to
 *    bias toward academic results without requiring a specific journal.
 *  - All queries: strip filler words that reduce precision
 *    ("a", "an", "the", "is", "are", "was", "were").
 */
function buildQueryText(claim: Claim, type: SearchQueryType): string {
  const normalised = claim.normalizedText;

  switch (type) {
    case 'image_reverse':
      // For reverse image, pass the claim text as context for captioning
      return normalised;

    case 'scientific':
      return `${stripFillerWords(normalised)} research evidence study`;

    case 'news':
      // For quotes: wrap verbatim text in quotes for phrase search
      if (claim.type === 'quote') {
        const match = extractQuotedText(normalised);
        return match ? `"${match}"` : stripFillerWords(normalised);
      }
      return stripFillerWords(normalised);

    case 'factual':
    case 'social':
    default:
      return stripFillerWords(normalised);
  }
}

const FILLER_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'could', 'should', 'may', 'might', 'shall', 'can',
  'that', 'this', 'these', 'those',
]);

function stripFillerWords(text: string): string {
  return text
    .split(/\s+/)
    .filter((w) => !FILLER_WORDS.has(w.toLowerCase()))
    .join(' ')
    .trim();
}

/**
 * Extracts the first double-quoted substring from a claim.
 * Returns null if no quoted text is found.
 */
function extractQuotedText(text: string): string | null {
  const match = text.match(/"([^"]+)"/);
  return match?.[1] ?? null;
}
