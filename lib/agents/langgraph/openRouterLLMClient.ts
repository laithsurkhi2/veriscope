/**
 * lib/agents/langgraph/openRouterLLMClient.ts
 *
 * Adapts the OpenRouter-backed LangChain LLM to the ILLMClient interface
 * that FactCheckEngine (lib/fact-check/engine.ts) already expects.
 *
 * FactCheckEngine's verdict logic — confidence anchoring, the safety
 * override that stops UNVERIFIABLE from being returned when decisive
 * sources exist, the bidirectional-consistency guard — is exactly the
 * "application's defined methodology" the final verification step must
 * use. Rather than reimplementing that in the graph, this adapter lets
 * the LangGraph pipeline hand the existing engine an OpenRouter-backed
 * model and reuse it unchanged.
 */

import type { ILLMClient, LLMCompletionParams, LLMCompletionResult } from '../../fact-check/engine';
import { LANGGRAPH_TEMPERATURES } from '../../config/ai';
import { createReasoningLLM } from './llm';

export class OpenRouterLLMClient implements ILLMClient {
  async complete(params: LLMCompletionParams): Promise<LLMCompletionResult> {
    const startedAt = Date.now();
    try {
      const llm = createReasoningLLM(LANGGRAPH_TEMPERATURES.finalVerification, params.maxTokens);
      const response = await llm.invoke([
        ['system', params.system],
        ['human', params.userPrompt],
      ]);

      const text = typeof response.content === 'string'
        ? response.content
        : JSON.stringify(response.content);

      return { ok: true, text, durationMs: Date.now() - startedAt };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code = /rate.?limit/i.test(message)
        ? 'rate_limited'
        : /timeout/i.test(message)
        ? 'timeout'
        : /context|too long|maximum context/i.test(message)
        ? 'context_too_long'
        : 'model_error';
      return { ok: false, code, message };
    }
  }
}
