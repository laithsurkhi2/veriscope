/**
 * lib/image-analysis/pipeline.ts
 *
 * Orchestrates:
 *   Stage 1 — Single Gemini call: visual forensics + claim extraction
 *   Final    — Combine visual signals + reverse search into a verdict
 *
 * Event fact-checking is intentionally removed: it was unreliable
 * (recency bias, garbage search results, LLM misinterpretation of modern
 * news as contradicting historical events). Visual forensics + reverse
 * image search are more reliable signals for the image verdict.
 * Targeted fact-checking is still available via the user question feature.
 */

import type { ImageInput } from '../types/domain';
import type {
  ImageAnalysisConfig,
  ImageAnalysisPipelineResult,
  ImageClaimExtraction,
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

  async analyse(image: ImageInput, userQuestion?: string): Promise<ImageAnalysisPipelineResult> {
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
      this.config.imageAnalyzer.analyze(image, userQuestion),
      this.config.reverseImageProvider.search(image),
    ]);

    // Unwrap visual signals
    let aiGeneration: AIGenerationAnalysis;
    let manipulation: ManipulationAnalysis;
    let claimExtraction: ImageClaimExtraction | undefined;

    if (geminiResult.ok) {
      aiGeneration = geminiResult.visual.aiGeneration;
      manipulation = geminiResult.visual.manipulation;

      if (geminiResult.content.claims.length > 0) {
        claimExtraction = geminiResult.content;
      } else {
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
      aiGeneration = defaultAIAnalysis();
      manipulation = defaultManipulationAnalysis();
    }

    // Unwrap reverse search
    const reverseSearch: ReverseImageSearchResult = reverseResult.ok
      ? reverseResult.result
      : (() => {
          warnings.push(`Reverse image search failed: ${reverseResult.message}`);
          return defaultReverseSearchResult();
        })();

    // ── Step 2: Derive final verdict ─────────────────────────
    const { finalVerdict, finalSummary } = deriveFinalVerdict(
      aiGeneration,
      manipulation,
      claimExtraction,
      reverseSearch,
    );

    return {
      metadata,
      aiGeneration,
      manipulation,
      reverseSearch,
      claimExtraction,
      eventVerifications: undefined,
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
