/**
 * lib/image-analysis/types.ts
 */

import type {
  ImageInput,
  ImageMetadata,
  VerificationResult,
} from '../types/domain';
import type {
  AIGenerationAnalysis,
  ManipulationAnalysis,
  ReverseImageSearchResult,
} from '../types/api';

// ─────────────────────────────────────────────────────────────
// UNIFIED IMAGE ANALYZER — single API call per image
// Extracts visual forensics + factual claims in one pass.
// ─────────────────────────────────────────────────────────────

export interface IImageAnalyzer {
  readonly name: string;
  analyze(image: ImageInput, userQuestion?: string): Promise<UnifiedImageAnalysisResult>;
}

export interface CombinedVisualAnalysis {
  readonly aiGeneration: AIGenerationAnalysis;
  readonly manipulation: ManipulationAnalysis;
}

export type UnifiedImageAnalysisResult =
  | { readonly ok: true; readonly visual: CombinedVisualAnalysis; readonly content: ImageClaimExtraction; readonly durationMs: number }
  | { readonly ok: false; readonly code: AnalysisErrorCode; readonly message: string };

// ─────────────────────────────────────────────────────────────
// REVERSE IMAGE SEARCH PROVIDER
// ─────────────────────────────────────────────────────────────

export interface IReverseImageProvider {
  readonly name: string;
  search(image: ImageInput): Promise<ReverseImageProviderResult>;
}

export type ReverseImageProviderResult =
  | { readonly ok: true;  readonly result: ReverseImageSearchResult; readonly durationMs: number }
  | { readonly ok: false; readonly code: AnalysisErrorCode; readonly message: string };

// ─────────────────────────────────────────────────────────────
// METADATA EXTRACTOR
// ─────────────────────────────────────────────────────────────

export interface IMetadataExtractor {
  extract(image: ImageInput): Promise<ImageMetadata>;
}

// ─────────────────────────────────────────────────────────────
// CLAIM EXTRACTION + EVENT VERIFICATION
// ─────────────────────────────────────────────────────────────

export interface ImageClaimExtraction {
  readonly description: string;
  readonly entities: {
    readonly people: string[];
    readonly objects: string[];
    readonly text: string[];
    readonly location?: string;
    readonly impliedEvent?: string;
  };
  readonly claims: string[];
  readonly questionAnswer?: string;
}

export interface ImageEventVerification {
  readonly claim: string;
  readonly result: VerificationResult;
}

// ─────────────────────────────────────────────────────────────
// FINAL VERDICT
//
// Derived from BOTH visual signals and event fact-checks.
// This drives the main UI header — never visual-only.
//
//   real         — image looks authentic AND event is verified true
//   misleading   — image looks real but depicted event is false
//   ai_generated — image was created by an AI model
//   manipulated  — image has been digitally edited
//   uncertain    — not enough signal to conclude
// ─────────────────────────────────────────────────────────────

export type ImageFinalVerdict =
  | 'real'
  | 'misleading'
  | 'ai_generated'
  | 'manipulated'
  | 'uncertain';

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
// PIPELINE CONFIG
// ─────────────────────────────────────────────────────────────

export interface ImageAnalysisConfig {
  readonly imageAnalyzer: IImageAnalyzer;
  readonly reverseImageProvider: IReverseImageProvider;
  readonly metadataExtractor: IMetadataExtractor;
  readonly timeoutMs: number;
  readonly maxSizeBytes: number;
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
  readonly claimExtraction?: ImageClaimExtraction;
  readonly eventVerifications?: ImageEventVerification[];
  /** Combined verdict: visual + factual. Drives the main UI header. */
  readonly finalVerdict: ImageFinalVerdict;
  readonly finalSummary: string;
  readonly processingMs: number;
  readonly warnings: string[];
}

// ─────────────────────────────────────────────────────────────
// CONSTRAINTS
// ─────────────────────────────────────────────────────────────

export const IMAGE_CONSTRAINTS = {
  MAX_SIZE_BYTES:    20 * 1024 * 1024,
  MIN_DIMENSION_PX:  50,
  SUPPORTED_FORMATS: ['jpeg', 'png', 'webp', 'gif', 'avif'] as const,
} as const;
