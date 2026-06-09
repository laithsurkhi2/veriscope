/**
 * lib/image-analysis/types.ts
 */

import type {
  ImageInput,
  ImageMetadata,
  ConfidenceScore,
  ISODateString,
  URLString,
} from '../types/domain';
import type {
  AIGenerationAnalysis,
  ManipulationAnalysis,
  ReverseImageSearchResult,
  ImageAssessment,
} from '../types/api';

// ─────────────────────────────────────────────────────────────
// PROVIDER INTERFACES
// ─────────────────────────────────────────────────────────────

/**
 * IAIDetectionProvider detects whether an image was generated
 * by an AI model (Stable Diffusion, Midjourney, DALL-E, etc.).
 */
export interface IAIDetectionProvider {
  readonly name: string;
  detect(image: ImageInput): Promise<AIDetectionProviderResult>;
}

export type AIDetectionProviderResult =
  | { readonly ok: true;  readonly analysis: AIGenerationAnalysis; readonly durationMs: number }
  | { readonly ok: false; readonly code: AnalysisErrorCode; readonly message: string };

/**
 * IManipulationDetectionProvider detects post-processing edits
 * using error level analysis, clone detection, and similar techniques.
 */
export interface IManipulationDetectionProvider {
  readonly name: string;
  detect(image: ImageInput): Promise<ManipulationDetectionProviderResult>;
}

export type ManipulationDetectionProviderResult =
  | { readonly ok: true;  readonly analysis: ManipulationAnalysis; readonly durationMs: number }
  | { readonly ok: false; readonly code: AnalysisErrorCode; readonly message: string };

/**
 * IReverseImageProvider searches for the image's origin URL
 * and earliest known publication date.
 */
export interface IReverseImageProvider {
  readonly name: string;
  search(image: ImageInput): Promise<ReverseImageProviderResult>;
}

export type ReverseImageProviderResult =
  | { readonly ok: true;  readonly result: ReverseImageSearchResult; readonly durationMs: number }
  | { readonly ok: false; readonly code: AnalysisErrorCode; readonly message: string };

/**
 * IMetadataExtractor reads EXIF and image format metadata.
 * This never makes a network call — it operates on the buffer.
 */
export interface IMetadataExtractor {
  extract(image: ImageInput): Promise<ImageMetadata>;
}

// ─────────────────────────────────────────────────────────────
// ERROR CODES
// ─────────────────────────────────────────────────────────────

export type AnalysisErrorCode =
  | 'unsupported_format'
  | 'image_too_large'
  | 'image_too_small'
  | 'provider_error'
  | 'timeout'
  | 'rate_limited';

// ─────────────────────────────────────────────────────────────
// ANALYSIS PIPELINE CONFIG
// ─────────────────────────────────────────────────────────────

export interface ImageAnalysisConfig {
  readonly aiDetectionProvider: IAIDetectionProvider;
  readonly manipulationProvider: IManipulationDetectionProvider;
  readonly reverseImageProvider: IReverseImageProvider;
  readonly metadataExtractor: IMetadataExtractor;
  /** Hard timeout for the full image analysis pipeline */
  readonly timeoutMs: number;
  /** Max image size in bytes — larger images are rejected */
  readonly maxSizeBytes: number;
  /** Min dimension (width or height) in pixels */
  readonly minDimensionPx: number;
}

// ─────────────────────────────────────────────────────────────
// PIPELINE RESULT
// ─────────────────────────────────────────────────────────────

export interface ImageAnalysisPipelineResult {
  readonly metadata: ImageMetadata;
  readonly aiGeneration: AIGenerationAnalysis;
  readonly manipulation: ManipulationAnalysis;
  readonly reverseSearch: ReverseImageSearchResult;
  readonly assessment: ImageAssessment;
  readonly processingMs: number;
  readonly warnings: string[];
}

// ─────────────────────────────────────────────────────────────
// CONSTRAINTS
// ─────────────────────────────────────────────────────────────

export const IMAGE_CONSTRAINTS = {
  MAX_SIZE_BYTES:   20 * 1024 * 1024, // 20 MB
  MIN_DIMENSION_PX: 50,
  SUPPORTED_FORMATS: ['jpeg', 'png', 'webp', 'gif', 'avif'] as const,
} as const;
