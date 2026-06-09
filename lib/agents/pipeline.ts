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

  // ── Step 1: Extract claims ───────────────────────────────────
  const extractionResult = await claimExtractor.extract({
    rawText:   input.rawInput,
    inputType: input.inputType,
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
