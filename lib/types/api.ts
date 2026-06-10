/**
 * lib/types/api.ts
 *
 * Request and response shapes for the Next.js API routes.
 * Kept separate from domain.ts so route handlers can be typed
 * without importing heavy domain logic.
 */

import type { VerificationResult, ImageInput, VerdictLabel } from './domain';

// ─────────────────────────────────────────────────────────────
// VERIFY ROUTE  POST /api/verify
// ─────────────────────────────────────────────────────────────

export type VerifyInputType = 'text' | 'url' | 'social_post';

export interface VerifyRequest {
  readonly input: string;
  readonly inputType: VerifyInputType;
  /** Optional: caller's preferred response language (BCP-47) */
  readonly language?: string;
  /** Optional: surface context (e.g. "twitter", "news article") */
  readonly context?: string;
}

export interface VerifyResponse {
  readonly requestId: string;
  readonly result: VerificationResult;
}

// ─────────────────────────────────────────────────────────────
// IMAGE ROUTE  POST /api/image
// ─────────────────────────────────────────────────────────────

export interface ImageVerifyResponse {
  readonly requestId: string;
  readonly result: ImageVerificationResult;
}

export interface ImageVerificationResult {
  readonly aiGenerationAnalysis: AIGenerationAnalysis;
  readonly manipulationAnalysis: ManipulationAnalysis;
  readonly reverseSearchResult: ReverseImageSearchResult;
  readonly metadata: import('./domain').ImageMetadata;
  readonly overallAssessment: ImageAssessment;
  readonly processingMs: number;
}

export interface AIGenerationAnalysis {
  readonly isLikelyAIGenerated: boolean;
  readonly confidence: number; // 0–100
  readonly detectedGenerators: DetectedGenerator[];
  readonly artifacts: AIArtifact[];
}

export interface DetectedGenerator {
  readonly name: string; // e.g. 'Stable Diffusion', 'Midjourney', 'DALL-E'
  readonly confidence: number; // 0–100
}

export interface AIArtifact {
  readonly type: 'texture_repetition' | 'finger_anomaly' | 'background_inconsistency' | 'lighting_mismatch' | 'metadata_absent' | 'noise_pattern' | 'unnatural_smoothness';
  readonly description: string;
  readonly severity: 'low' | 'medium' | 'high';
}

export interface ManipulationAnalysis {
  readonly isLikelyManipulated: boolean;
  readonly confidence: number;
  readonly signals: ManipulationSignal[];
}

export interface ManipulationSignal {
  readonly type: 'ela_anomaly' | 'clone_detection' | 'splicing' | 'resampling' | 'compression_artifact';
  readonly description: string;
  readonly severity: 'low' | 'medium' | 'high';
}

export interface ReverseImageSearchResult {
  readonly earliestKnownDate: import('./domain').ISODateString | null;
  readonly matchedUrls: MatchedImageURL[];
  readonly contextualClaims: string[];
}

export interface MatchedImageURL {
  readonly url: import('./domain').URLString;
  readonly domain: string;
  readonly firstSeenAt: import('./domain').ISODateString | null;
  readonly similarity: number; // 0–100
}

export type ImageAssessment =
  | { readonly verdict: 'authentic'; readonly confidence: number }
  | { readonly verdict: 'likely_ai'; readonly confidence: number }
  | { readonly verdict: 'likely_manipulated'; readonly confidence: number }
  | { readonly verdict: 'out_of_context'; readonly confidence: number; readonly originalContext: string }
  | { readonly verdict: 'unverifiable'; readonly reason: string };

// ─────────────────────────────────────────────────────────────
// SOURCES ROUTE  GET /api/sources
// ─────────────────────────────────────────────────────────────

export interface SourcesRequest {
  readonly verificationId: string;
}

export interface SourcesResponse {
  readonly sources: import('./domain').RankedSource[];
  readonly total: number;
}

// ─────────────────────────────────────────────────────────────
// SHARED API ENVELOPE
// ─────────────────────────────────────────────────────────────

export type ApiSuccess<T> = {
  readonly ok: true;
  readonly data: T;
  readonly requestId: string;
  readonly durationMs: number;
};

export type ApiError = {
  readonly ok: false;
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
  };
  readonly requestId: string;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiError;
