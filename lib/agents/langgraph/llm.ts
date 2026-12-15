/**
 * lib/agents/langgraph/llm.ts
 *
 * The single LLM client used by every reasoning node in the LangGraph
 * pipeline. Routed through OpenRouter (an OpenAI-compatible API) rather
 * than calling a provider's SDK directly, per the proposal's tech stack:
 * the model is a config value (lib/config/ai.ts), not hard-coded to one provider.
 *
 * Environment variable required: OPENROUTER_API_KEY
 */

import { ChatOpenAI } from '@langchain/openai';
import { OPENROUTER } from '../../config/ai';
import { requireEnv } from '../../config/env';

/**
 * Creates a fresh ChatOpenAI instance pointed at OpenRouter.
 * Cheap to construct — call per-node rather than sharing a singleton,
 * so each node can set its own temperature (LANGGRAPH_TEMPERATURES).
 */
export function createReasoningLLM(temperature: number, maxTokens: number = OPENROUTER.maxTokens): ChatOpenAI {
  return new ChatOpenAI({
    apiKey: requireEnv('OPENROUTER_API_KEY'),
    model: OPENROUTER.model,
    temperature,
    maxTokens,
    modelKwargs: { reasoning: OPENROUTER.reasoning },
    configuration: { baseURL: OPENROUTER.baseUrl },
  });
}
