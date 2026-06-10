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

// ─────────────────────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────

const EXTRACTION_SYSTEM_PROMPT = `You are a claim extraction engine for a real-time fact-checking platform.

Given any input — a statement, question, headline, social post, or content fetched from a URL — extract all verifiable claims.

Rules:
- If the input is a QUESTION (e.g. "Is there a war between Iran and Israel?"), convert it into the implicit factual claim it is asking about (e.g. "There is currently a war between Iran and Israel"). Always do this — never return empty for a question.
- If the input is a statement, extract it as-is and normalise it.
- Each normalizedText must be a clear, present-tense, searchable assertion suitable for fact-checking.
- Classify each claim: factual | statistical | quote | predictive | image | unclassified
- Extract named entities (people, organisations, locations, dates, quantities).
- Extract 3–8 search keywords per claim.
- Always return at least one claim unless the input is completely unintelligible.
- Return ONLY valid JSON. No preamble, no markdown.

CRITICAL — URL and social media inputs:
- NEVER extract meta-claims like "there is a tweet by X", "there is a post on X platform", or "X has a social media account". These are not verifiable claims.
- When the input contains news coverage or context about a social media post or web page, extract the SUBSTANTIVE factual assertion the post/page is making — not the fact that the post exists.
- Example: if context says 'HormuzLetter tweeted: BREAKING: The US informed Israel it will attack Iran', extract "The US has informed Israel it will attack Iran", NOT "HormuzLetter posted a tweet".
- Focus on the most important, newsworthy, falsifiable claim in the content.

Schema:
{
  "claims": [
    {
      "rawText": "the input text or question as provided",
      "normalizedText": "clear declarative claim suitable for fact-checking",
      "type": "factual | statistical | quote | predictive | image | unclassified",
      "language": "en",
      "entities": [
        { "text": "entity text", "type": "person | organization | location | date | quantity | other", "confidence": 85 }
      ],
      "keywords": ["keyword1", "keyword2"]
    }
  ]
}`;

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
      model:          OpenAIClient.DEFAULT_MODEL,
      system:         EXTRACTION_SYSTEM_PROMPT,
      userPrompt,
      maxTokens:      1000,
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
// PROMPT BUILDER
// ─────────────────────────────────────────────────────────────

function buildExtractionPrompt(input: ClaimExtractionInput): string {
  const contextNote = input.inputType === 'url'
    ? 'The input is context fetched from a web page URL. Extract the main factual claim being made — not meta-claims about the URL or page existing.'
    : input.inputType === 'social_post'
    ? 'The input is a social media post or context about one. Extract the main substantive factual assertion — NEVER extract "there is a tweet/post by X" as the claim.'
    : 'The input is a text claim or news headline.';

  return [
    contextNote,
    `Language hint: ${input.language ?? 'auto-detect'}`,
    '',
    'Text to analyse:',
    '---',
    input.rawText.slice(0, 3000), // hard cap to avoid context overflow
    '---',
  ].join('\n');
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
      ? item.entities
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
