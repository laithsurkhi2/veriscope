/**
 * lib/services/ai/claimExtractor.ts
 *
 * Extracts structured Claim objects from raw text using OpenAI.
 *
 * This implements the IClaimExtractor interface from lib/fact-check/types.ts.
 * It uses a structured JSON output schema so the model returns
 * typed data rather than free-form prose.
 */

import { randomUUID } from 'crypto';
import { toISODateString } from '../../types/domain';
import type {
  IClaimExtractor,
  ClaimExtractionInput,
  ClaimExtractionEngineResult,
} from '../../fact-check/types';
import type { Claim, NamedEntity, ClaimType } from '../../types/domain';
import { OpenAIClient } from './openai';
import { OPENAI } from '../../config/ai';
import { EXTRACTION_SYSTEM_PROMPT, buildExtractionPrompt } from '../../prompts/claimExtraction';

// ─────────────────────────────────────────────────────────────
// CLAIM EXTRACTOR
// ─────────────────────────────────────────────────────────────

export class OpenAIClaimExtractor implements IClaimExtractor {
  private readonly llm: OpenAIClient;

  constructor() {
    this.llm = new OpenAIClient();
  }

  async extract(input: ClaimExtractionInput): Promise<ClaimExtractionEngineResult> {
    const startedAt = Date.now();

    if (!input.rawText.trim()) {
      return {
        ok:    false,
        code:  'empty_input',
        message: 'Input text is empty.',
      };
    }

    const userPrompt = buildExtractionPrompt(input);

    const llmResult = await this.llm.complete({
      model:          OPENAI.model,
      system:         EXTRACTION_SYSTEM_PROMPT,
      userPrompt,
      maxTokens:      OPENAI.maxTokens.claimExtraction,
      responseFormat: 'json',
    });

    if (!llmResult.ok) {
      return {
        ok:      false,
        code:    'model_error',
        message: llmResult.message,
      };
    }

    const claims = parseExtractionResponse(llmResult.text);
    if (claims === null) {
      return {
        ok:      false,
        code:    'model_error',
        message: 'Claim extraction response could not be parsed.',
      };
    }

    if (claims.length === 0) {
      return {
        ok:      false,
        code:    'no_claims_found',
        message: 'No verifiable claims found in the input.',
      };
    }

    return {
      ok:          true,
      claims,
      durationMs:  Date.now() - startedAt,
    };
  }
}

// ─────────────────────────────────────────────────────────────
// RESPONSE PARSER
// ─────────────────────────────────────────────────────────────

const VALID_CLAIM_TYPES = new Set<ClaimType>([
  'factual', 'statistical', 'quote', 'predictive', 'image', 'unclassified',
]);

const VALID_ENTITY_TYPES = new Set([
  'person', 'organization', 'location', 'date', 'quantity', 'other',
]);

function parseExtractionResponse(raw: string): Claim[] | null {
  let parsed: { claims?: unknown };
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }

  if (!Array.isArray(parsed?.claims)) return null;

  const now = toISODateString(new Date().toISOString());
  const claims: Claim[] = [];

  for (const item of parsed.claims) {
    if (typeof item !== 'object' || item === null) continue;

    const rawText       = typeof item.rawText === 'string' ? item.rawText.trim() : null;
    const normalizedText = typeof item.normalizedText === 'string' ? item.normalizedText.trim() : null;
    const type          = typeof item.type === 'string' && VALID_CLAIM_TYPES.has(item.type as ClaimType)
      ? item.type as ClaimType
      : 'unclassified';
    const language      = typeof item.language === 'string' ? item.language : 'en';
    const keywords      = Array.isArray(item.keywords)
      ? item.keywords.filter((k: unknown): k is string => typeof k === 'string')
      : [];

    if (!rawText || !normalizedText) continue;

    const entities: NamedEntity[] = Array.isArray(item.entities)
      ? (item.entities as unknown[])
          .filter((e: unknown): e is Record<string, unknown> =>
            typeof e === 'object' && e !== null,
          )
          .map((e) => ({
            text:       String(e['text'] ?? '').trim(),
            type:       VALID_ENTITY_TYPES.has(String(e['type']))
              ? (e['type'] as NamedEntity['type'])
              : 'other',
            confidence: clamp(Number(e['confidence'] ?? 70), 0, 100) as import('../../types/domain').ConfidenceScore,
          }))
          .filter((e) => e.text.length > 0)
      : [];

    claims.push({
      id:              randomUUID(),
      rawText,
      normalizedText,
      type,
      extractedAt:     now,
      language,
      entities,
      keywords,
    });
  }

  return claims;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}
