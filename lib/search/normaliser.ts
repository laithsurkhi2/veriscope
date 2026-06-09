/**
 * lib/search/normaliser.ts
 *
 * Maps raw provider results → NormalisedSearchResult.
 *
 * Responsibilities:
 *  - Assign a SourceType from the domain
 *  - Sanitise URLs and detect malformed results
 *  - Deduplicate by canonical URL
 *  - Apply blocklist filtering
 */

import { randomUUID } from 'crypto';
import type { SourceType, URLString } from '../types/domain';
import { toURLString, toISODateString } from '../types/domain';
import type { RawSearchResult, NormalisedSearchResult } from './types';

// ─────────────────────────────────────────────────────────────
// NORMALISE SINGLE RESULT
// ─────────────────────────────────────────────────────────────

/**
 * Converts a raw provider result into a NormalisedSearchResult.
 * Returns null if the result is invalid (unparseable URL, empty title).
 */
export function normaliseResult(
  raw: RawSearchResult,
  provider: string,
  queryId: string,
): NormalisedSearchResult | null {
  // Validate URL
  let validUrl: URLString;
  try {
    validUrl = toURLString(raw.url);
  } catch {
    return null;
  }

  // Require a non-empty title
  if (!raw.title.trim()) return null;

  const domain = extractDomain(raw.url);
  if (!domain) return null;

  return {
    url: validUrl,
    domain,
    title: raw.title.trim(),
    snippet: raw.snippet.trim(),
    publishedAt: parsePublishedAt(raw.publishedAt),
    language: 'en', // providers will surface language later; default to en
    inferredSourceType: inferSourceType(domain),
    sourceProvider: provider,
    queryId,
  };
}

// ─────────────────────────────────────────────────────────────
// DEDUPLICATE
// ─────────────────────────────────────────────────────────────

/**
 * Removes duplicate results by canonical URL.
 * When two results share a URL, the one with the longer snippet
 * is kept (more informative).
 */
export function deduplicateResults(
  results: NormalisedSearchResult[],
): { deduplicated: NormalisedSearchResult[]; removedCount: number } {
  const seen = new Map<string, NormalisedSearchResult>();

  for (const result of results) {
    const canonical = canonicaliseUrl(result.url);
    const existing = seen.get(canonical);

    if (!existing || result.snippet.length > existing.snippet.length) {
      seen.set(canonical, result);
    }
  }

  const deduplicated = Array.from(seen.values());
  return {
    deduplicated,
    removedCount: results.length - deduplicated.length,
  };
}

// ─────────────────────────────────────────────────────────────
// SOURCE TYPE INFERENCE
// ─────────────────────────────────────────────────────────────

/**
 * Infers SourceType from the domain string.
 *
 * Uses a tiered matching strategy:
 *  1. Exact domain matches (highest precision)
 *  2. TLD patterns (.gov, .edu, .int)
 *  3. Known domain fragments (nature., pubmed., etc.)
 *  4. Social media domains
 *  5. Fallback: 'unknown'
 */
export function inferSourceType(domain: string): SourceType {
  const d = domain.toLowerCase();

  // Government
  if (d.endsWith('.gov') || d.endsWith('.gov.uk') || d.endsWith('.gc.ca')) {
    return 'government';
  }

  // International orgs
  if (d.endsWith('.int') || d.endsWith('.un.org') || INTERGOVERNMENTAL_DOMAINS.has(d)) {
    return 'government';
  }

  // Scientific journals and databases
  if (SCIENTIFIC_DOMAINS.has(d) || d.startsWith('journals.') || d.startsWith('pubmed.')) {
    return 'scientific_journal';
  }

  // Major news outlets
  if (NEWS_DOMAINS.has(d)) return 'news_outlet';

  // NGOs
  if (d.endsWith('.org') && NGO_DOMAINS.has(d)) return 'ngo';

  // Social media
  if (SOCIAL_DOMAINS.has(d)) return 'social_media';

  // Wikipedia family
  if (d.endsWith('wikipedia.org') || d.endsWith('wikimedia.org')) return 'wiki';

  // Official statements (press releases, official blogs)
  if (d.includes('press.') || d.includes('newsroom.') || d.includes('official.')) {
    return 'official_statement';
  }

  return 'unknown';
}

// ─────────────────────────────────────────────────────────────
// DOMAIN SETS
// ─────────────────────────────────────────────────────────────

const SCIENTIFIC_DOMAINS = new Set([
  'nature.com', 'science.org', 'cell.com', 'thelancet.com',
  'nejm.org', 'bmj.com', 'jama.jamanetwork.com', 'pubmed.ncbi.nlm.nih.gov',
  'scholar.google.com', 'arxiv.org', 'biorxiv.org', 'medrxiv.org',
  'pnas.org', 'journals.plos.org', 'frontiersin.org', 'mdpi.com',
]);

const NEWS_DOMAINS = new Set([
  'reuters.com', 'apnews.com', 'bbc.co.uk', 'bbc.com',
  'nytimes.com', 'theguardian.com', 'washingtonpost.com',
  'economist.com', 'ft.com', 'bloomberg.com', 'wsj.com',
  'npr.org', 'pbs.org', 'abc.net.au', 'cbc.ca',
  'dw.com', 'france24.com', 'aljazeera.com',
]);

const NGO_DOMAINS = new Set([
  'who.int', 'unicef.org', 'icrc.org', 'amnesty.org',
  'hrw.org', 'msf.org', 'oxfam.org', 'transparency.org',
]);

const INTERGOVERNMENTAL_DOMAINS = new Set([
  'who.int', 'un.org', 'worldbank.org', 'imf.org',
  'nato.int', 'europarl.europa.eu', 'ec.europa.eu',
]);

const SOCIAL_DOMAINS = new Set([
  'twitter.com', 'x.com', 'facebook.com', 'instagram.com',
  'tiktok.com', 'youtube.com', 'reddit.com', 'linkedin.com',
  'threads.net', 'mastodon.social',
]);

// ─────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────

function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function canonicaliseUrl(url: string): string {
  try {
    const parsed = new URL(url);
    // Strip tracking params, trailing slashes, fragments
    parsed.hash = '';
    ['utm_source', 'utm_medium', 'utm_campaign', 'ref', 'source'].forEach((p) =>
      parsed.searchParams.delete(p),
    );
    return parsed.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

function parsePublishedAt(
  raw: import('../types/domain').ISODateString | null,
): import('../types/domain').ISODateString | null {
  if (!raw) return null;
  try {
    return toISODateString(raw);
  } catch {
    return null;
  }
}
