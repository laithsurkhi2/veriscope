/**
 * lib/image-analysis/pipeline.ts
 *
 * Orchestrates:
 *   Stage 1 — Single Gemini call: visual forensics + claim extraction
 *   Stage 2 — Text fact-check pipeline for each extracted claim
 *   Final    — Combine signals into a definitive verdict
 *
 * One Gemini call per image. Visual realism never determines "real" —
 * the depicted event must be fact-checked before a verdict is reached.
 */

import { randomUUID } from 'crypto';
import type { ImageInput } from '../types/domain';
import type {
  ImageAnalysisConfig,
  ImageAnalysisPipelineResult,
  ImageClaimExtraction,
  ImageEventVerification,
} from './types';
import { validateImageInput, deriveFinalVerdict } from './analysis';
import type { AIGenerationAnalysis, ManipulationAnalysis, ReverseImageSearchResult } from '../types/api';

export class ImageAnalysisError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'ImageAnalysisError';
  }
}

export class ImageAnalysisPipeline {
  constructor(private readonly config: ImageAnalysisConfig) {}

  async analyse(image: ImageInput): Promise<ImageAnalysisPipelineResult> {
    const startedAt = Date.now();
    const warnings: string[] = [];

    // Validate
    const validation = validateImageInput(image);
    if (!validation.valid) {
      throw new ImageAnalysisError(
        validation.errorMessage ?? 'Invalid image input',
        validation.errorCode ?? 'unsupported_format',
      );
    }

    // ── Step 0: Metadata (no network, fast) ──────────────────
    const metadata = await this.config.metadataExtractor.extract(image);

    if (
      metadata.width < this.config.minDimensionPx ||
      metadata.height < this.config.minDimensionPx
    ) {
      throw new ImageAnalysisError(
        `Image dimensions ${metadata.width}×${metadata.height} are below the minimum ${this.config.minDimensionPx}px`,
        'image_too_small',
      );
    }

    // ── Step 1: Gemini unified call + reverse search in parallel ─
    const [geminiResult, reverseResult] = await Promise.all([
      this.config.imageAnalyzer.analyze(image),
      this.config.reverseImageProvider.search(image),
    ]);

    // Unwrap visual signals
    let aiGeneration: AIGenerationAnalysis;
    let manipulation: ManipulationAnalysis;
    let claimExtraction: ImageClaimExtraction | undefined;

    if (geminiResult.ok) {
      aiGeneration   = geminiResult.visual.aiGeneration;
      manipulation   = geminiResult.visual.manipulation;

      if (geminiResult.content.claims.length > 0) {
        claimExtraction = geminiResult.content;
      } else {
        // Gemini returned no explicit claims — synthesize one from impliedEvent or description
        const syntheticClaim =
          geminiResult.content.entities.impliedEvent ??
          (geminiResult.content.description.length > 10 ? geminiResult.content.description : undefined);
        claimExtraction = syntheticClaim
          ? { ...geminiResult.content, claims: [syntheticClaim] }
          : undefined;
      }
    } else {
      warnings.push(`Vision analysis failed: ${geminiResult.message}`);
      console.error('[ImageAnalysisPipeline] Gemini failed:', geminiResult.message);
      aiGeneration   = defaultAIAnalysis();
      manipulation   = defaultManipulationAnalysis();
    }

    // Unwrap reverse search
    const reverseSearch: ReverseImageSearchResult = reverseResult.ok
      ? reverseResult.result
      : (() => {
          warnings.push(`Reverse image search failed: ${reverseResult.message}`);
          return defaultReverseSearchResult();
        })();

    // ── Step 2: Fact-check extracted claims ──────────────────
    let eventVerifications: ImageEventVerification[] | undefined;

    if (claimExtraction) {
      // Lazy import breaks the circular dependency with agents/pipeline
      const { runVerificationPipeline } = await import('../agents/pipeline');

      // Only fact-check the primary (first) claim — supporting details are noise.
      // Prefix with historical framing so the search looks for "has this ever occurred"
      // rather than current-state articles (e.g. "Ronaldo left Real Madrid in 2018"
      // shouldn't make the fact-checker say El Clásico matches "never happened").
      const primaryClaim = claimExtraction.claims[0]!;
      const verificationQuery = `Verify whether this has ever historically been true: ${primaryClaim}`;

      const settled = await Promise.allSettled([
        runVerificationPipeline({
          requestId: randomUUID(),
          rawInput:  verificationQuery,
          inputType: 'text',
        }).then((result) => ({ claim: primaryClaim, result } satisfies ImageEventVerification)),
      ]);

      eventVerifications = settled
        .filter((s): s is PromiseFulfilledResult<ImageEventVerification> => s.status === 'fulfilled')
        .map((s) => s.value);

      const failedCount = settled.filter((s) => s.status === 'rejected').length;
      if (failedCount > 0) {
        warnings.push(`${failedCount} event verification(s) failed.`);
      }
    }

    // ── Step 3: Derive final verdict ─────────────────────────
    const { finalVerdict, finalSummary } = deriveFinalVerdict(
      aiGeneration,
      manipulation,
      eventVerifications ?? [],
      claimExtraction,
    );

    return {
      metadata,
      aiGeneration,
      manipulation,
      reverseSearch,
      claimExtraction,
      eventVerifications,
      finalVerdict,
      finalSummary,
      processingMs: Date.now() - startedAt,
      warnings,
    };
  }
}

// ─── Fallback values when a provider fails ────────────────────
function defaultAIAnalysis(): AIGenerationAnalysis {
  return { isLikelyAIGenerated: false, confidence: 0, detectedGenerators: [], artifacts: [] };
}

function defaultManipulationAnalysis(): ManipulationAnalysis {
  return { isLikelyManipulated: false, confidence: 0, signals: [] };
}

function defaultReverseSearchResult(): ReverseImageSearchResult {
  return { earliestKnownDate: null, matchedUrls: [], contextualClaims: [] };
}
