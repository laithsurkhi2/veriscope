/**
 * lib/services/ai/openai.ts
 *
 * Concrete ILLMClient implementation backed by the OpenAI API.
 * Used by FactCheckEngine for verdict generation.
 *
 * Environment variable required:
 *   OPENAI_API_KEY — never hardcoded, always read from process.env
 *
 * Model used: gpt-4o-mini for cost efficiency on most calls;
 * callers can override by passing modelId in FactCheckInput.
 */

import type { ILLMClient, LLMCompletionParams, LLMCompletionResult } from '../../fact-check/engine';

// ─────────────────────────────────────────────────────────────
// OPENAI WIRE TYPES
// ─────────────────────────────────────────────────────────────

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIChatRequest {
  model: string;
  messages: OpenAIMessage[];
  max_tokens: number;
  temperature: number;
  response_format?: { type: 'json_object' };
}

interface OpenAIChatResponse {
  choices: Array<{
    message: { role: string; content: string | null };
    finish_reason: 'stop' | 'length' | 'content_filter' | null;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIErrorResponse {
  error: { message: string; type: string; code: string | null };
}

// ─────────────────────────────────────────────────────────────
// CLIENT
// ─────────────────────────────────────────────────────────────

export class OpenAIClient implements ILLMClient {
  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.openai.com/v1/chat/completions';

  /** Default model — override per-call via LLMCompletionParams.model */
  static readonly DEFAULT_MODEL = 'gpt-4o-mini';
  static readonly POWERFUL_MODEL = 'gpt-4o';

  constructor() {
    const key = process.env['OPENAI_API_KEY'];
    if (!key) {
      throw new Error(
        'OPENAI_API_KEY is not set. Add it to .env.local.\n' +
        'Get your key at: https://platform.openai.com/api-keys',
      );
    }
    this.apiKey = key;
  }

  async complete(params: LLMCompletionParams): Promise<LLMCompletionResult> {
    const startedAt = Date.now();

    const requestBody: OpenAIChatRequest = {
      model: params.model,
      messages: [
        { role: 'system', content: params.system },
        { role: 'user',   content: params.userPrompt },
      ],
      max_tokens:  params.maxTokens,
      temperature: 0.1, // Low temperature for deterministic fact-checking
      // OpenAI JSON mode — ensures response is valid JSON
      ...(params.responseFormat === 'json'
        ? { response_format: { type: 'json_object' } }
        : {}),
    };

    let response: Response;
    try {
      response = await fetch(this.baseUrl, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body:   JSON.stringify(requestBody),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      return {
        ok:    false,
        code:  isTimeout ? 'timeout' : 'model_error',
        message: isTimeout
          ? 'OpenAI request timed out after 30s'
          : `Network error: ${String(err)}`,
      };
    }

    if (response.status === 429) {
      return {
        ok:      false,
        code:    'rate_limited',
        message: 'OpenAI rate limit reached. Retry after a moment.',
      };
    }

    if (response.status === 400) {
      const errBody = await response.json().catch(() => null) as OpenAIErrorResponse | null;
      const msg = errBody?.error?.message ?? 'Bad request';
      const isContextLength = msg.toLowerCase().includes('context') ||
                              msg.toLowerCase().includes('token');
      return {
        ok:      false,
        code:    isContextLength ? 'context_too_long' : 'model_error',
        message: msg,
      };
    }

    if (!response.ok) {
      return {
        ok:      false,
        code:    'model_error',
        message: `OpenAI API returned HTTP ${response.status}`,
      };
    }

    let body: OpenAIChatResponse;
    try {
      body = await response.json() as OpenAIChatResponse;
    } catch {
      return { ok: false, code: 'model_error', message: 'OpenAI returned unparseable JSON' };
    }

    const choice = body.choices[0];
    if (!choice) {
      return { ok: false, code: 'model_error', message: 'OpenAI returned no choices' };
    }

    if (choice.finish_reason === 'content_filter') {
      return { ok: false, code: 'model_error', message: 'OpenAI content filter triggered' };
    }

    const text = choice.message.content;
    if (!text) {
      return { ok: false, code: 'model_error', message: 'OpenAI returned empty content' };
    }

    return {
      ok:         true,
      text,
      durationMs: Date.now() - startedAt,
    };
  }
}
