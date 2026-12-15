/**
 * lib/agents/legacy/pipeline.ts
 *
 * ⚠️  LEGACY — NOT CURRENTLY USED. The active text/URL/social-post pipeline
 * is the LangGraph one in lib/agents/langgraph/. This file is kept so we can
 * roll back by swapping one import in app/api/verify/route.ts.
 *
 * The original single-pass verification pipeline that wires:
 *   1. OpenAI claim extraction
 *   2. Tavily real-time search (parallel queries)
 *   3. Source ranking (five-factor scorer)
 *   4. OpenAI deep source analysis
 *   5. Cross-reference (structural consensus)
 *   6. OpenAI verdict generation (confidence-anchored)
 *
 * Imported lazily so service constructors (which validate env vars) only
 * run during actual request handling, not at cold-start.
 */

import { randomUUID } from 'crypto';
import type { VerificationResult, Claim } from '../../types/domain';
import { SourceRanker } from '../../source-ranking/ranker';
import { crossReferenceSources } from '../../fact-check/crossReference';
import { createSearchOrchestrator } from '../../services/search/index';
import {
  createFactCheckEngine,
  createClaimExtractor,
  createSourceAnalyser,
} from '../../services/ai/index';
import { InMemoryDomainAuthorityRegistry } from '../shared/domainAuthorityRegistry';
import { downgradeLowRelevanceStance } from '../shared/sourceStanceGuards';
import { looksLikeUrl, resolveUrlToText, SOCIAL_DOMAINS } from '../shared/urlResolver';
import { fallbackClaim } from '../shared/fallbackClaim';
import { verdictResult as toVerdictResult } from '../shared/verdictResult';
import { OPENAI } from '../../config/ai';
import { LEGACY } from '../../config/pipeline';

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
        claim:       fallbackClaim(input.rawInput),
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
      claim:       fallbackClaim(input.rawInput),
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
  let searchResult = await searchOrch.searchForClaim(primaryClaim);

  // Retry with broader query when the primary search finds nothing.
  // Strips time-relative words ("today", "yesterday") so a claim like
  // "Belgium drew with Iran today" searches without the date anchor.
  if (searchResult.results.length === 0) {
    const broadClaim = stripTimeRelativeKeywords(primaryClaim);
    const retried = await searchOrch.searchForClaim(broadClaim, { recencyBias: 'none' });
    if (retried.results.length > 0) searchResult = retried;
  }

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
  const { toISODateString } = await import('../../types/domain');
  const now = toISODateString(new Date().toISOString());

  const rawSources = searchResult.results.map((r) => ({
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
    claimType:      primaryClaim.type,
    claimEntities:  primaryClaim.entities.map((e) => e.text),
  });

  // ── Step 5: Deep source analysis ─────────────────────────────
  // Domain authority still carries real weight in ranking, so a high-authority
  // outlet with an irrelevant/boilerplate snippet can rank above a lower-authority
  // source that is actually decisive. Sending more than just the top few candidates
  // for deep analysis gives the pipeline a real chance to find that decisive source.
  const analysedSources = await sourceAnalyser.analyse({
    claimText:  primaryClaim.normalizedText,
    sources:    rankedSources,
    maxSources: LEGACY.maxSourcesAnalysed,
  });

  // Merge deep stance back into the ranked source array
  let mergedSources = downgradeLowRelevanceStance(rankedSources.map((s) => {
    const analysed = analysedSources.find((a) => a.id === s.id);
    return analysed ? { ...s, stance: analysed.deepStance } : s;
  }));

  // ── Step 6: Cross-reference ──────────────────────────────────
  let crossRef = crossReferenceSources(primaryClaim, mergedSources);

  // ── Step 7: Verdict via OpenAI ───────────────────────────────
  let verdictResult = await factCheckEngine.verify({
    claim:   primaryClaim,
    sources: mergedSources,
    modelId: OPENAI.model,
  });

  // If all sources were unrelated, try one more search with broadened keywords
  // and no recency filter. This handles specific-but-unindexed claims like
  // "Belgium drew with Iran today" — we try removing the date anchor and
  // searching for the event without the time constraint.
  if (verdictResult.ok === 'insufficient' && verdictResult.reason === 'all_unrelated') {
    const broadClaim = stripTimeRelativeKeywords(primaryClaim);
    const retrySearch = await searchOrch.searchForClaim(broadClaim, { recencyBias: 'none' });

    const knownUrls = new Set(mergedSources.map((s) => s.url));
    const newResultsRaw = retrySearch.results.filter((r) => !knownUrls.has(r.url));

    if (newResultsRaw.length > 0) {
      const newRawSources = newResultsRaw.map((r) => ({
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

      const newRanked = await ranker.rank(newRawSources, {
        claimText:      primaryClaim.normalizedText,
        claimKeywords:  primaryClaim.keywords,
        claimType:      primaryClaim.type,
        claimEntities:  primaryClaim.entities.map((e) => e.text),
      });

      const newAnalysed = await sourceAnalyser.analyse({
        claimText:  primaryClaim.normalizedText,
        sources:    newRanked,
        maxSources: LEGACY.maxRetrySourcesAnalysed,
      });

      const newMerged = downgradeLowRelevanceStance(newRanked.map((s) => {
        const analysed = newAnalysed.find((a) => a.id === s.id);
        return analysed ? { ...s, stance: analysed.deepStance } : s;
      }));

      const allSources = [...mergedSources, ...newMerged];
      const retryVerdict = await factCheckEngine.verify({
        claim:   primaryClaim,
        sources: allSources,
        modelId: OPENAI.model,
      });

      if (retryVerdict.ok !== 'insufficient') {
        mergedSources = allSources;
        crossRef = crossReferenceSources(primaryClaim, allSources);
        verdictResult = retryVerdict;
      }
    }
  }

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

  // ── Step 8: Build the result (contested = MIXED from a genuine credible conflict) ──
  crossRef = crossReferenceSources(primaryClaim, mergedSources);
  return toVerdictResult({
    requestId,
    claim:        primaryClaim,
    sources:      relevantSources,
    processingMs: Date.now() - startedAt,
    verdict:      verdictResult.verdict,
    conflictDescription: crossRef.conflictDescription,
  });
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

// Words that make search queries time-specific in ways search engines can't resolve.
// Removing them broadens the search to find any evidence of the event ever occurring.
const TIME_RELATIVE_WORDS = new Set([
  'today', 'yesterday', 'tomorrow', 'tonight', 'now', 'currently',
  'just', 'recently', 'latest', 'breaking', 'live',
]);

/**
 * Returns a copy of the claim with time-relative keywords removed.
 * Used for retry searches when the primary search found nothing —
 * "Belgium drew with Iran today" → search "Belgium drew Iran" to
 * find historical evidence even if today's result isn't yet indexed.
 */
function stripTimeRelativeKeywords(claim: Claim): Claim {
  const cleaned = claim.keywords.filter(
    (k) => !TIME_RELATIVE_WORDS.has(k.toLowerCase()),
  );
  return {
    ...claim,
    keywords: cleaned.length >= 2 ? cleaned : claim.keywords,
  };
}
