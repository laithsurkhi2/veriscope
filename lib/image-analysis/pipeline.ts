/**
 * lib/image-analysis/pipeline.ts
 *
 * Orchestrates AI detection, manipulation detection, reverse image
 * search, and metadata extraction into a single result.
 */

import type { ImageInput } from '../types/domain';
import type {
  ImageAnalysisConfig,
  ImageAnalysisPipelineResult,
} from './types';
import { validateImageInput, synthesiseAssessment } from './analysis';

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

    // Extract metadata (synchronous, no network call)
    const metadata = await this.config.metadataExtractor.extract(image);

    // Check minimum dimensions
    if (
      metadata.width < this.config.minDimensionPx ||
      metadata.height < this.config.minDimensionPx
    ) {
      throw new ImageAnalysisError(
        `Image dimensions ${metadata.width}×${metadata.height} are below the minimum ${this.config.minDimensionPx}px`,
        'image_too_small',
      );
    }

    // Run all three provider analyses in parallel
    const [aiResult, manipResult, reverseResult] = await Promise.all([
      this.config.aiDetectionProvider.detect(image),
      this.config.manipulationProvider.detect(image),
      this.config.reverseImageProvider.search(image),
    ]);

    // Unwrap results, collecting warnings for any provider failure
    const aiAnalysis = aiResult.ok
      ? aiResult.analysis
      : (() => {
          warnings.push(`AI detection provider failed: ${aiResult.message}`);
          return defaultAIAnalysis();
        })();

    const manipAnalysis = manipResult.ok
      ? manipResult.analysis
      : (() => {
          warnings.push(`Manipulation detection failed: ${manipResult.message}`);
          return defaultManipulationAnalysis();
        })();

    const reverseSearch = reverseResult.ok
      ? reverseResult.result
      : (() => {
          warnings.push(`Reverse image search failed: ${reverseResult.message}`);
          return defaultReverseSearchResult();
        })();

    // Synthesise final assessment
    const assessment = synthesiseAssessment(aiAnalysis, manipAnalysis, reverseSearch);

    return {
      metadata,
      aiGeneration: aiAnalysis,
      manipulation: manipAnalysis,
      reverseSearch,
      assessment,
      processingMs: Date.now() - startedAt,
      warnings,
    };
  }
}

// ─── Fallback values when a provider fails ────────────────────
function defaultAIAnalysis() {
  return {
    isLikelyAIGenerated: false,
    confidence: 0,
    detectedGenerators: [],
    artifacts: [],
  };
}

function defaultManipulationAnalysis() {
  return {
    isLikelyManipulated: false,
    confidence: 0,
    signals: [],
  };
}

function defaultReverseSearchResult() {
  return {
    earliestKnownDate: null,
    matchedUrls: [],
    contextualClaims: [],
  };
}
