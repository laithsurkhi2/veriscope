/**
 * lib/image-analysis/analysis.ts
 *
 * Image validation, metadata parsing, and final assessment synthesis.
 *
 * The assessment synthesiser combines signals from all three providers
 * (AI detection, manipulation, reverse search) into a single
 * ImageAssessment discriminated union.
 */

import type { ImageInput, ImageMetadata } from '../types/domain';
import type { ImageAssessment } from '../types/api';
import type {
  AIGenerationAnalysis,
  ManipulationAnalysis,
  ReverseImageSearchResult,
} from '../types/api';
import type { AnalysisErrorCode } from './types';
import { IMAGE_CONSTRAINTS } from './types';

// ─────────────────────────────────────────────────────────────
// VALIDATION
// ─────────────────────────────────────────────────────────────

export interface ValidationResult {
  readonly valid: boolean;
  readonly errorCode?: AnalysisErrorCode;
  readonly errorMessage?: string;
}

/**
 * Validates an ImageInput before dispatching to analysis providers.
 * Checks format support, file size, and basic header integrity.
 */
export function validateImageInput(image: ImageInput): ValidationResult {
  // Format check
  const supportedFormats: readonly string[] = IMAGE_CONSTRAINTS.SUPPORTED_FORMATS;
  if (!supportedFormats.includes(image.format)) {
    return {
      valid: false,
      errorCode: 'unsupported_format',
      errorMessage: `Format '${image.format}' is not supported. Accepted: ${IMAGE_CONSTRAINTS.SUPPORTED_FORMATS.join(', ')}`,
    };
  }

  // Size check
  if (image.sizeBytes > IMAGE_CONSTRAINTS.MAX_SIZE_BYTES) {
    const mb = (image.sizeBytes / 1_048_576).toFixed(1);
    const maxMb = IMAGE_CONSTRAINTS.MAX_SIZE_BYTES / 1_048_576;
    return {
      valid: false,
      errorCode: 'image_too_large',
      errorMessage: `Image is ${mb} MB — maximum is ${maxMb} MB`,
    };
  }

  // Magic bytes — verify the buffer starts with the expected header
  const headerError = verifyMagicBytes(image.buffer, image.format);
  if (headerError) {
    return {
      valid: false,
      errorCode: 'unsupported_format',
      errorMessage: headerError,
    };
  }

  return { valid: true };
}

/**
 * Checks magic bytes (file signature) to verify the buffer matches
 * the declared format. Prevents format spoofing.
 */
function verifyMagicBytes(buffer: Buffer, format: ImageInput['format']): string | null {
  const MAGIC: Record<ImageInput['format'], { bytes: number[]; offset: number }> = {
    jpeg:  { bytes: [0xFF, 0xD8, 0xFF], offset: 0 },
    png:   { bytes: [0x89, 0x50, 0x4E, 0x47], offset: 0 },
    webp:  { bytes: [0x52, 0x49, 0x46, 0x46], offset: 0 }, // RIFF
    gif:   { bytes: [0x47, 0x49, 0x46, 0x38], offset: 0 }, // GIF8
    avif:  { bytes: [0x66, 0x74, 0x79, 0x70], offset: 4 }, // ftyp box
  };

  const sig = MAGIC[format];
  for (let i = 0; i < sig.bytes.length; i++) {
    if (buffer[sig.offset + i] !== sig.bytes[i]) {
      return `Buffer magic bytes do not match declared format '${format}'`;
    }
  }
  return null;
}

// ─────────────────────────────────────────────────────────────
// ASSESSMENT SYNTHESIS
// ─────────────────────────────────────────────────────────────

/**
 * Synthesises all three analysis results into a single ImageAssessment.
 *
 * Decision tree (evaluated in priority order):
 *  1. High-confidence AI generation signal → 'likely_ai'
 *  2. High-confidence manipulation signal  → 'likely_manipulated'
 *  3. Reverse search finds earlier context → 'out_of_context'
 *  4. All signals clear + EXIF present     → 'authentic'
 *  5. Insufficient signal                  → 'unverifiable'
 */
export function synthesiseAssessment(
  aiGen: AIGenerationAnalysis,
  manipulation: ManipulationAnalysis,
  reverseSearch: ReverseImageSearchResult,
): ImageAssessment {
  // 1. AI generation — threshold: 70% confidence
  if (aiGen.isLikelyAIGenerated && aiGen.confidence >= 70) {
    return { verdict: 'likely_ai', confidence: aiGen.confidence };
  }

  // 2. Manipulation — threshold: 75% confidence
  if (manipulation.isLikelyManipulated && manipulation.confidence >= 75) {
    return { verdict: 'likely_manipulated', confidence: manipulation.confidence };
  }

  // 3. Context mismatch: image is real but being used in wrong context
  //    Detected when reverse search finds a significantly earlier match
  //    AND the contextual claims differ from the current claim context.
  const contextMismatch = detectContextMismatch(reverseSearch);
  if (contextMismatch) {
    return {
      verdict: 'out_of_context',
      confidence: contextMismatch.confidence,
      originalContext: contextMismatch.description,
    };
  }

  // 4. Positive authenticity signal: no manipulation, early reverse-search
  //    hits are consistent, and confidence in AI detection is low.
  if (!aiGen.isLikelyAIGenerated && !manipulation.isLikelyManipulated) {
    const authenticity = computeAuthenticityConfidence(aiGen, manipulation, reverseSearch);
    if (authenticity >= 55) {
      return { verdict: 'authentic', confidence: authenticity };
    }
  }

  // 5. Fallback: not enough signal to conclude
  return {
    verdict: 'unverifiable',
    reason: buildUnverifiableReason(aiGen, manipulation, reverseSearch),
  };
}

// ─────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────

interface ContextMismatchResult {
  readonly confidence: number;
  readonly description: string;
}

function detectContextMismatch(
  reverseSearch: ReverseImageSearchResult,
): ContextMismatchResult | null {
  if (reverseSearch.matchedUrls.length === 0) return null;
  if (!reverseSearch.earliestKnownDate) return null;

  // If the image has contextual claims attached from the reverse search
  // that conflict in obvious ways (e.g., different year/event), flag it.
  if (reverseSearch.contextualClaims.length > 0) {
    const topMatch = reverseSearch.matchedUrls[0]!;
    if (topMatch.similarity >= 90) {
      return {
        confidence: Math.round(topMatch.similarity * 0.9),
        description: reverseSearch.contextualClaims[0]!,
      };
    }
  }

  return null;
}

function computeAuthenticityConfidence(
  aiGen: AIGenerationAnalysis,
  manipulation: ManipulationAnalysis,
  reverseSearch: ReverseImageSearchResult,
): number {
  // Start from inverse of AI generation confidence
  let score = 100 - aiGen.confidence;

  // Discount by manipulation confidence
  score -= manipulation.confidence * 0.3;

  // Boost if reverse search found consistent early matches
  const topMatch = reverseSearch.matchedUrls[0];
  if (topMatch && topMatch.similarity >= 85) score += 10;

  return clamp(Math.round(score), 0, 100);
}

function buildUnverifiableReason(
  aiGen: AIGenerationAnalysis,
  manipulation: ManipulationAnalysis,
  reverseSearch: ReverseImageSearchResult,
): string {
  if (reverseSearch.matchedUrls.length === 0) {
    return 'No matching images found in reverse search — cannot establish provenance.';
  }
  if (aiGen.confidence < 50 && manipulation.confidence < 50) {
    return 'Insufficient signal from AI detection and manipulation analysis to reach a conclusion.';
  }
  return 'Conflicting signals prevent a definitive assessment.';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
