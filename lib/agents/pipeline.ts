/**
 * lib/agents/pipeline.ts
 *
 * The top-level verification pipeline that wires:
 *   1. OpenAI claim extraction
 *   2. Tavily real-time search (parallel queries)
 *   3. Source ranking (five-factor scorer)
 *   4. OpenAI deep source analysis
 *   5. Cross-reference (structural consensus)
 *   6. OpenAI verdict generation (confidence-anchored)
 *
 * Also exports runImageAnalysisPipeline() for the image route.
 *
 * Both functions are imported lazily by the API routes so
 * service constructors (which validate env vars) only run
 * during actual request handling, not at cold-start.
 */

import { randomUUID } from 'crypto';
import type { VerificationResult } from '../types/domain';
import type { ImageInput } from '../types/domain';
import type { ImageAnalysisPipelineResult } from '../image-analysis/types';
import { SearchOrchestrator } from '../search/orchestrator';
import { SourceRanker } from '../source-ranking/ranker';
import { crossReferenceSources } from '../fact-check/crossReference';
import { createSearchOrchestrator } from '../services/search/index';
import {
  createFactCheckEngine,
  createClaimExtractor,
  createSourceAnalyser,
} from '../services/ai/index';
import { InMemoryDomainAuthorityRegistry } from './domainAuthorityRegistry';

// ─────────────────────────────────────────────────────────────
// TEXT / URL VERIFICATION
// ─────────────────────────────────────────────────────────────

export interface VerificationPipelineInput {
  requestId: string;
  rawInput:  string;
  inputType: 'text' | 'url' | 'social_post';
}

export async function runVerificationPipeline(
  input: VerificationPipelineInput,
): Promise<VerificationResult> {
  const startedAt = Date.now();
  const requestId = input.requestId;

  // Instantiate services (validates env vars at call time)
  const claimExtractor  = createClaimExtractor();
  const searchOrch      = createSearchOrchestrator();
  const factCheckEngine = createFactCheckEngine();
  const sourceAnalyser  = createSourceAnalyser();
  const ranker          = new SourceRanker(new InMemoryDomainAuthorityRegistry());

  // ── Step 0: Resolve URL/social content ──────────────────────
  let textForExtraction = input.rawInput;
  let resolvedInputType = input.inputType;

  if (looksLikeUrl(input.rawInput)) {
    let isSocialUrl = false;
    try {
      const urlHostname = new URL(input.rawInput).hostname.replace(/^www\./, '');
      isSocialUrl = SOCIAL_DOMAINS.has(urlHostname);
      if (isSocialUrl) resolvedInputType = 'social_post';
    } catch { /* invalid URL */ }

    const resolved = await resolveUrlToText(input.rawInput, isSocialUrl);

    if (resolved) {
      textForExtraction = resolved;
    } else if (isSocialUrl) {
      // We couldn't fetch the social post content — don't guess.
      // Return a clear message so the user knows to paste the text.
      return {
        status:      'error',
        requestId,
        claim:       makeFallbackClaim(input.rawInput),
        sources:     [],
        processingMs: Date.now() - startedAt,
        error: {
          code:      'CLAIM_EXTRACTION_FAILED',
          message:   "We couldn't access this post's content. Please paste the tweet or post text directly to fact-check it.",
          retryable: false,
        },
      };
    }
  }

  // ── Step 1: Extract claims ───────────────────────────────────
  const extractionResult = await claimExtractor.extract({
    rawText:   textForExtraction,
    inputType: resolvedInputType,
    language:  'en',
  });

  if (!extractionResult.ok) {
    return {
      status:      'error',
      requestId,
      claim:       makeFallbackClaim(input.rawInput),
      sources:     [],
      processingMs: Date.now() - startedAt,
      error: {
        code:      'CLAIM_EXTRACTION_FAILED',
        message:   extractionResult.message,
        retryable: extractionResult.code !== 'empty_input',
      },
    };
  }

  // Take the first (most salient) claim for verification
  const primaryClaim = extractionResult.claims[0]!;

  // ── Step 2: Live search with Tavily ─────────────────────────
  const searchResult = await searchOrch.searchForClaim(primaryClaim);

  if (searchResult.results.length === 0) {
    return {
      status:      'unverifiable',
      requestId,
      claim:       primaryClaim,
      sources:     [],
      processingMs: Date.now() - startedAt,
      reason:      'insufficient_sources',
    };
  }

  // ── Step 3: Convert raw results to Source objects ────────────
  const { toISODateString, toURLString } = await import('../types/domain');
  const now = toISODateString(new Date().toISOString());

  const rawSources = searchResult.results.map((r, i) => ({
    id:          randomUUID(),
    url:         r.url,
    domain:      r.domain,
    title:       r.title,
    snippet:     r.snippet,
    publishedAt: r.publishedAt,
    fetchedAt:   now,
    type:        r.inferredSourceType,
    language:    r.language,
    authors:     [] as string[],
  }));

  // ── Step 4: Rank sources ─────────────────────────────────────
  const rankedSources = await ranker.rank(rawSources, {
    claimText:      primaryClaim.normalizedText,
    claimKeywords:  primaryClaim.keywords,
    preferredTypes: ['scientific_journal', 'government', 'news_outlet', 'ngo'],
  });

  // ── Step 5: Deep source analysis (top 6 only) ───────────────
  const analysedSources = await sourceAnalyser.analyse({
    claimText:  primaryClaim.normalizedText,
    sources:    rankedSources,
    maxSources: 6,
  });

  // Merge deep stance back into the ranked source array
  const mergedSources = rankedSources.map((s) => {
    const analysed = analysedSources.find((a) => a.id === s.id);
    return analysed ? { ...s, stance: analysed.deepStance } : s;
  });

  // ── Step 6: Cross-reference ──────────────────────────────────
  const crossRef = crossReferenceSources(primaryClaim, mergedSources);

  // ── Step 7: Verdict via OpenAI ───────────────────────────────
  const verdictResult = await factCheckEngine.verify({
    claim:   primaryClaim,
    sources: mergedSources,
    modelId: 'gpt-4o-mini',
  });

  // Only show sources that took a clear stance — neutral/unrelated are noise
  const relevantSources = mergedSources.filter(
    (s) => s.stance === 'supports' || s.stance === 'contradicts',
  );

  if (verdictResult.ok === 'insufficient') {
    return {
      status:      'unverifiable',
      requestId,
      claim:       primaryClaim,
      sources:     relevantSources,
      processingMs: Date.now() - startedAt,
      reason:      verdictResult.reason === 'no_sources'
        ? 'insufficient_sources'
        : 'claim_too_vague',
    };
  }

  if (!verdictResult.ok) {
    return {
      status:      'error',
      requestId,
      claim:       primaryClaim,
      sources:     relevantSources,
      processingMs: Date.now() - startedAt,
      error: {
        code:      verdictResult.code === 'rate_limited' ? 'RATE_LIMITED' : 'INTERNAL',
        message:   verdictResult.message,
        retryable: verdictResult.code === 'rate_limited' || verdictResult.code === 'timeout',
      },
    };
  }

  // ── Step 8: Determine if contested ──────────────────────────
  const isContested =
    crossRef.supportingCount > 0 &&
    crossRef.contradictingCount > 0 &&
    crossRef.consensusStrength === 'weak';

  if (isContested) {
    const conflictingSources = relevantSources.filter(
      (s) => s.stance === 'supports' || s.stance === 'contradicts',
    ) as [typeof relevantSources[0], typeof relevantSources[0], ...typeof relevantSources];

    return {
      status:              'contested',
      requestId,
      claim:               primaryClaim,
      sources:             relevantSources,
      processingMs:        Date.now() - startedAt,
      verdict:             verdictResult.verdict,
      conflictingSources,
      conflictDescription: crossRef.conflictDescription ?? 'Sources disagree on this claim.',
    };
  }

  return {
    status:      'verified',
    requestId,
    claim:       primaryClaim,
    sources:     relevantSources,
    processingMs: Date.now() - startedAt,
    verdict:     verdictResult.verdict,
  };
}

// ─────────────────────────────────────────────────────────────
// IMAGE ANALYSIS PIPELINE
// ─────────────────────────────────────────────────────────────

export async function runImageAnalysisPipeline(
  image: ImageInput,
): Promise<ImageAnalysisPipelineResult> {
  const { createImageAnalysisPipeline } = await import('../services/image/index');
  const pipeline = createImageAnalysisPipeline();
  return pipeline.analyse(image);
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// URL RESOLUTION
// ─────────────────────────────────────────────────────────────

const SOCIAL_DOMAINS = new Set([
  'twitter.com', 'x.com', 'instagram.com', 'facebook.com',
  'tiktok.com', 'reddit.com', 'threads.net',
]);

function looksLikeUrl(text: string): boolean {
  const t = text.trim();
  return t.startsWith('http://') || t.startsWith('https://');
}

/**
 * For URL inputs, resolve the actual content so the claim extractor sees what
 * the page/tweet says rather than the bare URL string.
 *
 * Strategy:
 *   1. Tavily /extract — directly fetches the page (works for most sites)
 *   2. Tavily /search  — news-search fallback for non-social URLs only
 *
 * Social media URLs (Twitter, Instagram, etc.) use extract-only.
 * Search fallback is skipped for social because it reliably returns
 * unrelated recent content from the same account, not the specific post.
 */
async function resolveUrlToText(url: string, isSocial: boolean): Promise<string | null> {
  const apiKey = process.env['TAVILY_API_KEY'];
  if (!apiKey) return null;

  // ── Strategy 1: Tavily extract (direct page fetch) ──────────
  try {
    const extractRes = await fetch('https://api.tavily.com/extract', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ api_key: apiKey, urls: [url] }),
      signal:  AbortSignal.timeout(10_000),
    });
    if (extractRes.ok) {
      const extractData = await extractRes.json() as {
        results?: Array<{ url: string; raw_content?: string }>;
      };
      const content = extractData.results?.[0]?.raw_content?.trim();
      if (content && content.length > 50) {
        return isSocial
          ? `Post from ${url} — extract the claim THIS post makes:\n\n${content}`
          : content;
      }
    }
  } catch { /* fall through */ }

  // ── Strategy 2: News search fallback (non-social URLs only) ─
  // Skipped for social media: account-level search returns random recent
  // posts/news from that account, not the specific post we care about.
  if (isSocial) return null;

  try {
    const response = await fetch('https://api.tavily.com/search', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        api_key:        apiKey,
        query:          url,
        topic:          'news',
        search_depth:   'basic',
        max_results:    5,
        include_answer: true,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) return null;

    const data = await response.json() as {
      answer?: string;
      results?: Array<{ title: string; content: string }>;
    };

    const parts: string[] = [];
    if (data.answer && data.answer.length > 20) parts.push(`Summary: ${data.answer}`);
    for (const r of (data.results ?? []).slice(0, 4)) {
      if (r.title && r.content) parts.push(`${r.title}: ${r.content}`);
    }

    return parts.length ? parts.join('\n\n') : null;
  } catch {
    return null;
  }
}

function makeFallbackClaim(rawText: string) {
  const { toISODateString } = require('../types/domain');
  return {
    id:              randomUUID(),
    rawText,
    normalizedText:  rawText,
    type:            'unclassified' as const,
    extractedAt:     toISODateString(new Date().toISOString()),
    language:        'en',
    entities:        [],
    keywords:        [],
  };
}
