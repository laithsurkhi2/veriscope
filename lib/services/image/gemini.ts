/**
 * lib/services/image/gemini.ts
 *
 * Single unified Gemini image analyzer.
 *
 * One API call per image — extracts visual forensics (AI generation +
 * manipulation) AND factual claims in a single pass.
 *
 * This replaces the previous three-call architecture and cuts cost by ~66%.
 *
 * Model and limits: GEMINI in lib/config/ai.ts. Prompts: lib/prompts/image.ts.
 * Environment variable required: GEMINI_API_KEY
 */

import type { IImageAnalyzer, UnifiedImageAnalysisResult, ImageClaimExtraction, AnalysisErrorCode } from '../../image-analysis/types';
import type { ImageInput } from '../../types/domain';
import type { AIGenerationAnalysis, ManipulationAnalysis } from '../../types/api';
import { GEMINI } from '../../config/ai';
import { requireEnv } from '../../config/env';
import { UNIFIED_ANALYSIS_PROMPT, buildQuestionAwarePrompt } from '../../prompts/image';

// ─────────────────────────────────────────────────────────────
// GEMINI WIRE TYPES
// ─────────────────────────────────────────────────────────────

interface GeminiRequest {
  contents: GeminiContent[];
  generationConfig: {
    temperature:     number;
    maxOutputTokens: number;
  };
}

interface GeminiContent {
  parts: GeminiPart[];
}

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } };

interface GeminiResponse {
  candidates: Array<{
    content: { parts: Array<{ text: string }> };
    finishReason: string;
  }>;
}

// ─────────────────────────────────────────────────────────────
// GEMINI UNIFIED ANALYZER
// ─────────────────────────────────────────────────────────────

export class GeminiUnifiedAnalyzer implements IImageAnalyzer {
  readonly name = 'gemini-unified-analyzer';
  private readonly apiKey = requireEnv('GEMINI_API_KEY');
  private readonly model = GEMINI.model;

  async analyze(image: ImageInput, userQuestion?: string): Promise<UnifiedImageAnalysisResult> {
    const startedAt = Date.now();

    const prompt = userQuestion
      ? buildQuestionAwarePrompt(userQuestion)
      : UNIFIED_ANALYSIS_PROMPT;

    const raw = await callGemini(this.apiKey, this.model, image, prompt);
    if (!raw.ok) {
      return { ok: false, code: raw.code, message: raw.message };
    }

    const parsed = parseUnifiedResponse(raw.text);
    if (!parsed) {
      console.error('[GeminiUnifiedAnalyzer] parse failure. Raw text:', raw.text.slice(0, 500));
      return {
        ok:      false,
        code:    'provider_error',
        message: 'Could not parse Gemini unified analysis response.',
      };
    }

    return {
      ok:          true,
      visual:      parsed.visual,
      content:     parsed.content,
      durationMs:  Date.now() - startedAt,
    };
  }
}

// ─────────────────────────────────────────────────────────────
// GEMINI API CALLER
// ─────────────────────────────────────────────────────────────

type GeminiCallResult =
  | { ok: true; text: string }
  | { ok: false; code: AnalysisErrorCode; message: string };

async function callGemini(
  apiKey: string,
  model: string,
  image: ImageInput,
  prompt: string,
): Promise<GeminiCallResult> {
  const imageBase64 = image.buffer.toString('base64');
  const mimeType = `image/${image.format}`;

  const requestBody: GeminiRequest = {
    contents: [{
      parts: [
        { inline_data: { mime_type: mimeType, data: imageBase64 } },
        { text: prompt },
      ],
    }],
    generationConfig: {
      temperature:     GEMINI.temperature,
      maxOutputTokens: GEMINI.analysis.maxOutputTokens,
    },
  };

  const url =
    `${GEMINI.apiBaseUrl}/${model}` +
    `:generateContent?key=${apiKey}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(requestBody),
      signal:  AbortSignal.timeout(GEMINI.analysis.timeoutMs),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return {
      ok:      false,
      code:    isTimeout ? 'timeout' : 'provider_error',
      message: isTimeout ? `Gemini timed out after ${GEMINI.analysis.timeoutMs / 1000}s` : String(err),
    };
  }

  if (response.status === 429) {
    return { ok: false, code: 'rate_limited', message: 'Gemini rate limit reached.' };
  }

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    console.error(`[Gemini] HTTP ${response.status} — model: ${model}`, errBody.slice(0, 300));
    return {
      ok:      false,
      code:    'provider_error',
      message: `Gemini API returned HTTP ${response.status}: ${errBody.slice(0, 120)}`,
    };
  }

  let body: GeminiResponse;
  try {
    body = await response.json() as GeminiResponse;
  } catch {
    return { ok: false, code: 'provider_error', message: 'Gemini returned unparseable JSON' };
  }

  const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    return { ok: false, code: 'provider_error', message: 'Gemini returned empty content' };
  }

  return { ok: true, text };
}

// ─────────────────────────────────────────────────────────────
// RESPONSE PARSER
// ─────────────────────────────────────────────────────────────

const VALID_ARTIFACT_TYPES = new Set([
  'texture_repetition', 'finger_anomaly', 'background_inconsistency',
  'lighting_mismatch', 'metadata_absent', 'noise_pattern', 'unnatural_smoothness',
]);

const VALID_SIGNAL_TYPES = new Set([
  'ela_anomaly', 'clone_detection', 'splicing', 'resampling', 'compression_artifact',
]);

const VALID_SEVERITIES = new Set(['low', 'medium', 'high']);

function parseUnifiedResponse(
  raw: string,
): { visual: { aiGeneration: AIGenerationAnalysis; manipulation: ManipulationAnalysis }; content: ImageClaimExtraction } | null {
  let parsed: Record<string, unknown>;
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }

  const va = parsed['visualAnalysis'];
  const ic = parsed['imageContent'];

  if (typeof va !== 'object' || va === null) return null;
  if (typeof ic !== 'object' || ic === null) return null;

  const vaRaw = va as Record<string, unknown>;
  const icRaw = ic as Record<string, unknown>;

  // ── Visual: AI generation ──────────────────────────────────
  if (typeof vaRaw['isLikelyAIGenerated'] !== 'boolean') return null;
  if (typeof vaRaw['aiConfidence'] !== 'number') return null;

  const detectedGenerators = Array.isArray(vaRaw['detectedGenerators'])
    ? (vaRaw['detectedGenerators'] as unknown[])
        .filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null)
        .map((g) => ({
          name:       String(g['name'] ?? 'Unknown'),
          confidence: clamp(Number(g['confidence'] ?? 50), 0, 100),
        }))
    : [];

  const artifacts = Array.isArray(vaRaw['artifacts'])
    ? (vaRaw['artifacts'] as unknown[])
        .filter((a): a is Record<string, unknown> => typeof a === 'object' && a !== null)
        .filter((a) => VALID_ARTIFACT_TYPES.has(String(a['type'])))
        .map((a) => ({
          type:        a['type'] as AIGenerationAnalysis['artifacts'][number]['type'],
          description: String(a['description'] ?? '').trim(),
          severity:    VALID_SEVERITIES.has(String(a['severity']))
            ? a['severity'] as 'low' | 'medium' | 'high'
            : 'low',
        }))
    : [];

  // ── Visual: Manipulation ───────────────────────────────────
  if (typeof vaRaw['isLikelyManipulated'] !== 'boolean') return null;
  if (typeof vaRaw['manipConfidence'] !== 'number') return null;

  const signals = Array.isArray(vaRaw['signals'])
    ? (vaRaw['signals'] as unknown[])
        .filter((s): s is Record<string, unknown> => typeof s === 'object' && s !== null)
        .filter((s) => VALID_SIGNAL_TYPES.has(String(s['type'])))
        .map((s) => ({
          type:        s['type'] as ManipulationAnalysis['signals'][number]['type'],
          description: String(s['description'] ?? '').trim(),
          severity:    VALID_SEVERITIES.has(String(s['severity']))
            ? s['severity'] as 'low' | 'medium' | 'high'
            : 'low',
        }))
    : [];

  // ── Image content ──────────────────────────────────────────
  const description = typeof icRaw['description'] === 'string' ? icRaw['description'] : '';
  const entRaw = typeof icRaw['entities'] === 'object' && icRaw['entities'] !== null
    ? icRaw['entities'] as Record<string, unknown>
    : {};

  const strArray = (v: unknown) =>
    Array.isArray(v) ? (v as unknown[]).filter((s): s is string => typeof s === 'string') : [];

  const claims = strArray(icRaw['claims']).filter((s) => s.trim().length > 5);
  const questionAnswer = typeof icRaw['questionAnswer'] === 'string' && icRaw['questionAnswer'].trim()
    ? icRaw['questionAnswer'].trim()
    : undefined;

  return {
    visual: {
      aiGeneration: {
        isLikelyAIGenerated: vaRaw['isLikelyAIGenerated'],
        confidence:          clamp(Math.round(Number(vaRaw['aiConfidence'])), 0, 100),
        detectedGenerators,
        artifacts,
      },
      manipulation: {
        isLikelyManipulated: vaRaw['isLikelyManipulated'],
        confidence:          clamp(Math.round(Number(vaRaw['manipConfidence'])), 0, 100),
        signals,
      },
    },
    content: {
      description,
      entities: {
        people:       strArray(entRaw['people']),
        objects:      strArray(entRaw['objects']),
        text:         strArray(entRaw['text']),
        location:     typeof entRaw['location'] === 'string' ? entRaw['location'] : undefined,
        impliedEvent: typeof entRaw['impliedEvent'] === 'string' ? entRaw['impliedEvent'] : undefined,
      },
      claims,
      questionAnswer,
    },
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
