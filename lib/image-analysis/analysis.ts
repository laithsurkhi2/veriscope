/**
 * lib/image-analysis/analysis.ts
 *
 * Image validation and final verdict derivation.
 *
 * deriveFinalVerdict() is the authoritative function for determining
 * what to show in the main UI header. It combines visual signals
 * (AI detection, manipulation) with event fact-checks. Visual realism
 * alone NEVER produces a "real" verdict — the depicted event must also
 * be verified by credible sources.
 */

import type { ImageInput } from '../types/domain';
import type { AIGenerationAnalysis, ManipulationAnalysis } from '../types/api';
import type { AnalysisErrorCode, ImageClaimExtraction, ImageEventVerification, ImageFinalVerdict } from './types';
import { IMAGE_CONSTRAINTS } from './types';

// ─────────────────────────────────────────────────────────────
// VALIDATION
// ─────────────────────────────────────────────────────────────

export interface ValidationResult {
  readonly valid: boolean;
  readonly errorCode?: AnalysisErrorCode;
  readonly errorMessage?: string;
}

export function validateImageInput(image: ImageInput): ValidationResult {
  const supportedFormats: readonly string[] = IMAGE_CONSTRAINTS.SUPPORTED_FORMATS;
  if (!supportedFormats.includes(image.format)) {
    return {
      valid: false,
      errorCode: 'unsupported_format',
      errorMessage: `Format '${image.format}' is not supported. Accepted: ${IMAGE_CONSTRAINTS.SUPPORTED_FORMATS.join(', ')}`,
    };
  }

  if (image.sizeBytes > IMAGE_CONSTRAINTS.MAX_SIZE_BYTES) {
    const mb = (image.sizeBytes / 1_048_576).toFixed(1);
    const maxMb = IMAGE_CONSTRAINTS.MAX_SIZE_BYTES / 1_048_576;
    return {
      valid: false,
      errorCode: 'image_too_large',
      errorMessage: `Image is ${mb} MB — maximum is ${maxMb} MB`,
    };
  }

  const headerError = verifyMagicBytes(image.buffer, image.format);
  if (headerError) {
    return { valid: false, errorCode: 'unsupported_format', errorMessage: headerError };
  }

  return { valid: true };
}

function verifyMagicBytes(buffer: Buffer, format: ImageInput['format']): string | null {
  const MAGIC: Record<ImageInput['format'], { bytes: number[]; offset: number }> = {
    jpeg:  { bytes: [0xFF, 0xD8, 0xFF], offset: 0 },
    png:   { bytes: [0x89, 0x50, 0x4E, 0x47], offset: 0 },
    webp:  { bytes: [0x52, 0x49, 0x46, 0x46], offset: 0 },
    gif:   { bytes: [0x47, 0x49, 0x46, 0x38], offset: 0 },
    avif:  { bytes: [0x66, 0x74, 0x79, 0x70], offset: 4 },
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
// FINAL VERDICT DERIVATION
//
// Priority order:
//   1. AI-generated  (visual signal, ≥70% confidence)
//   2. Manipulated   (visual signal, ≥75% confidence)
//   3. Misleading    (event fact-checked as FALSE/LIKELY_FALSE)
//   4. Real          (event fact-checked as TRUE/LIKELY_TRUE, no visual flags)
//   5. Uncertain     (insufficient evidence)
//
// Visual realism alone never produces verdict "real".
// ─────────────────────────────────────────────────────────────

export function deriveFinalVerdict(
  aiGen:               AIGenerationAnalysis,
  manipulation:        ManipulationAnalysis,
  eventVerifications:  ImageEventVerification[],
  claimExtraction?:    ImageClaimExtraction,
): { finalVerdict: ImageFinalVerdict; finalSummary: string } {

  // 1. AI-generated
  if (aiGen.isLikelyAIGenerated && aiGen.confidence >= 70) {
    const generators = aiGen.detectedGenerators.length > 0
      ? ` Possible source: ${aiGen.detectedGenerators[0]!.name}.`
      : '';
    return {
      finalVerdict: 'ai_generated',
      finalSummary:
        `This image shows strong signs of AI generation (${aiGen.confidence}% confidence).${generators} ` +
        `AI-generated images cannot serve as evidence of real events.`,
    };
  }

  // 2. Manipulated
  if (manipulation.isLikelyManipulated && manipulation.confidence >= 75) {
    return {
      finalVerdict: 'manipulated',
      finalSummary:
        `This image shows signs of digital manipulation (${manipulation.confidence}% confidence). ` +
        `It may have been edited to misrepresent reality.`,
    };
  }

  // 3 & 4. Event fact-checking drives the verdict
  if (eventVerifications.length > 0) {
    const verdictData = eventVerifications.map((v) => {
      if (v.result.status === 'verified' || v.result.status === 'contested') {
        return { label: v.result.verdict.label, confidence: v.result.verdict.confidence };
      }
      return { label: 'UNVERIFIABLE', confidence: 0 };
    });

    const hasFalse        = verdictData.some((v) => v.label === 'FALSE' || v.label === 'LIKELY_FALSE');
    const hasTrue         = verdictData.some((v) => v.label === 'TRUE'  || v.label === 'LIKELY_TRUE');
    const allUnverifiable = verdictData.every((v) => v.label === 'UNVERIFIABLE');

    // Maximum confidence among the FALSE-side verdicts
    const maxFalseConf = verdictData
      .filter((v) => v.label === 'FALSE' || v.label === 'LIKELY_FALSE')
      .reduce((max, v) => Math.max(max, v.confidence), 0);

    const impliedEvent = claimExtraction?.entities.impliedEvent;

    // Require ≥ 78% confidence to call misleading — below that, the search may be
    // finding current-state articles that make a historical truth look false.
    if (hasFalse && !hasTrue && maxFalseConf >= 78) {
      return {
        finalVerdict: 'misleading',
        finalSummary: impliedEvent
          ? `The image appears visually realistic, but the event it depicts — "${impliedEvent}" — is contradicted by credible sources. The image is misleading.`
          : `The event depicted in this image is contradicted by credible sources. Despite appearing authentic, this image is misleading.`,
      };
    }

    if (hasFalse && hasTrue) {
      return {
        finalVerdict: 'uncertain',
        finalSummary: `Sources conflict about the events depicted. Some claims are supported; others are contradicted. Treat this image with caution.`,
      };
    }

    if (hasTrue && !hasFalse) {
      return {
        finalVerdict: 'real',
        finalSummary: impliedEvent
          ? `The event depicted — "${impliedEvent}" — is supported by credible sources. The image appears authentic and factually accurate.`
          : `The events depicted in this image are supported by credible sources.`,
      };
    }

    if (allUnverifiable) {
      return {
        finalVerdict: 'uncertain',
        finalSummary: `No credible sources could be found to verify the events depicted in this image. Treat it with caution.`,
      };
    }
  }

  // 5. No event data — cannot conclude
  return {
    finalVerdict: 'uncertain',
    finalSummary: `Insufficient information to determine whether the depicted events are genuine. No verifiable claims could be extracted or fact-checked.`,
  };
}
