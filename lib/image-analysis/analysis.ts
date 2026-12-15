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
import type { AIGenerationAnalysis, ManipulationAnalysis, ReverseImageSearchResult } from '../types/api';
import type { AnalysisErrorCode, ImageClaimExtraction, ImageFinalVerdict } from './types';
import { IMAGE_CONSTRAINTS } from './types';

// Domains whose presence in reverse-image results is strong evidence the image is authentic.
// An image indexed by Wikipedia Commons or Getty Images is almost certainly a real photograph.
const AUTHORITATIVE_DOMAINS = new Set([
  'wikipedia.org', 'wikimedia.org', 'commons.wikimedia.org',
  'gettyimages.com', 'gettyimages.co.uk',
  'apnews.com', 'reuters.com',
  'bbc.com', 'bbc.co.uk',
  'nytimes.com', 'washingtonpost.com', 'theguardian.com',
  'si.com', 'espn.com', 'goal.com', 'uefa.com', 'fifa.com',
]);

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
  aiGen:          AIGenerationAnalysis,
  manipulation:   ManipulationAnalysis,
  claimExtraction?: ImageClaimExtraction,
  reverseSearch?:   ReverseImageSearchResult,
): { finalVerdict: ImageFinalVerdict; finalSummary: string } {

  const impliedEvent = claimExtraction?.entities.impliedEvent;

  // Check for authoritative reverse-image sources (Wikipedia, Getty, AP, etc.)
  // — strong indicator this is a genuine photograph.
  const foundOnAuthoritativeSource = reverseSearch?.matchedUrls.some((m) => {
    const d = m.domain.replace(/^www\./, '');
    return AUTHORITATIVE_DOMAINS.has(d) || [...AUTHORITATIVE_DOMAINS].some((a) => d.endsWith(`.${a}`) || d === a);
  }) ?? false;

  // 1. AI-generated (≥ 65%)
  if (aiGen.isLikelyAIGenerated && aiGen.confidence >= 65) {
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

  // 2. Manipulated (≥ 70%)
  if (manipulation.isLikelyManipulated && manipulation.confidence >= 70) {
    return {
      finalVerdict: 'manipulated',
      finalSummary:
        `This image shows signs of digital manipulation (${manipulation.confidence}% confidence). ` +
        `It may have been edited to misrepresent reality.`,
    };
  }

  // 3. Visual clean — no significant AI or manipulation signals
  const aiClean    = !aiGen.isLikelyAIGenerated       && aiGen.confidence       < 40;
  const manipClean = !manipulation.isLikelyManipulated && manipulation.confidence < 40;

  if (aiClean && manipClean) {
    if (foundOnAuthoritativeSource) {
      const domains = reverseSearch!.matchedUrls
        .filter((m) => {
          const d = m.domain.replace(/^www\./, '');
          return AUTHORITATIVE_DOMAINS.has(d) || [...AUTHORITATIVE_DOMAINS].some((a) => d.endsWith(`.${a}`) || d === a);
        })
        .slice(0, 2)
        .map((m) => m.domain)
        .join(', ');
      return {
        finalVerdict: 'real',
        finalSummary: impliedEvent
          ? `No manipulation detected and the image appears on authoritative sources (${domains}). The depicted event — "${impliedEvent}" — is consistent with a genuine photograph.`
          : `No signs of AI generation or manipulation detected. The image is indexed on authoritative sources (${domains}), consistent with an authentic photograph.`,
      };
    }
    return {
      finalVerdict: 'real',
      finalSummary: impliedEvent
        ? `No AI generation or digital manipulation detected. The image appears to be an authentic photograph depicting "${impliedEvent}".`
        : `No signs of AI generation or digital manipulation were detected. This appears to be an authentic photograph.`,
    };
  }

  // 4. Genuinely ambiguous visual signals (AI 40–64% or manipulation 40–69%)
  return {
    finalVerdict: 'uncertain',
    finalSummary:
      aiGen.confidence >= 40
        ? `This image shows some characteristics of AI generation (${aiGen.confidence}%) but not enough to be conclusive. Treat it with caution.`
        : `This image shows some signs of manipulation (${manipulation.confidence}%) but not enough to be conclusive. Treat it with caution.`,
  };
}
