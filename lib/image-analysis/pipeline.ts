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
      claimExtraction = geminiResult.content.claims.length > 0
        ? geminiResult.content
        : undefined;
    } else {
      warnings.push(`Vision analysis failed: ${geminiResult.message}`);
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

      const settled = await Promise.allSettled(
        claimExtraction.claims.map((claim) =>
          runVerificationPipeline({
            requestId: randomUUID(),
            rawInput:  claim,
            inputType: 'text',
          }).then((result) => ({ claim, result } satisfies ImageEventVerification)),
        ),
      );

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
