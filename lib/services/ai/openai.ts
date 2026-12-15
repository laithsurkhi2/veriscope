/**
 * lib/services/ai/openai.ts
 *
 * Concrete ILLMClient implementation backed by the OpenAI API.
 * Used by FactCheckEngine for verdict generation.
 *
 * Environment variable required:
 *   OPENAI_API_KEY — never hardcoded, always read from process.env
 *
 * Model, temperature and timeout come from lib/config/ai.ts (OPENAI).
 */

import type { ILLMClient, LLMCompletionParams, LLMCompletionResult } from '../../fact-check/engine';
import { OPENAI } from '../../config/ai';
import { requireEnv } from '../../config/env';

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
  private readonly apiKey = requireEnv('OPENAI_API_KEY');

  async complete(params: LLMCompletionParams): Promise<LLMCompletionResult> {
    const startedAt = Date.now();

    const requestBody: OpenAIChatRequest = {
      model: params.model,
      messages: [
        { role: 'system', content: params.system },
        { role: 'user',   content: params.userPrompt },
      ],
      max_tokens:  params.maxTokens,
      temperature: OPENAI.temperature,
      // OpenAI JSON mode — ensures response is valid JSON
      ...(params.responseFormat === 'json'
        ? { response_format: { type: 'json_object' } }
        : {}),
    };

    let response: Response;
    try {
      response = await fetch(OPENAI.chatCompletionsUrl, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body:   JSON.stringify(requestBody),
        signal: AbortSignal.timeout(OPENAI.timeoutMs),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      return {
        ok:    false,
        code:  isTimeout ? 'timeout' : 'model_error',
        message: isTimeout
          ? `OpenAI request timed out after ${OPENAI.timeoutMs / 1000}s`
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
