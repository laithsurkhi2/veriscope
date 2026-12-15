/**
 * lib/config/env.ts
 *
 * Every API key the verification services read, in one place.
 * Keys are never hardcoded — always read from process.env (.env.local).
 *
 * Supabase keys are handled separately in lib/db/client.ts.
 */

const KEY_HELP = {
  OPENROUTER_API_KEY: 'https://openrouter.ai/keys',          // LangGraph pipeline (active)
  OPENAI_API_KEY:     'https://platform.openai.com/api-keys', // legacy pipeline
  TAVILY_API_KEY:     'https://app.tavily.com',               // web search + URL extraction
  GEMINI_API_KEY:     'https://aistudio.google.com/app/apikey', // image analysis
  JINA_API_KEY:       'https://jina.ai/reader',               // optional: higher URL-reader limits
} as const;

export type ApiKeyName = keyof typeof KEY_HELP;

/** Returns the key, or throws a clear setup error if it is missing. */
export function requireEnv(name: ApiKeyName): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .env.local.\n` +
      `Get your key at: ${KEY_HELP[name]}`,
    );
  }
  return value;
}

/** Returns the key, or undefined when it is not configured. */
export function optionalEnv(name: ApiKeyName): string | undefined {
  return process.env[name] || undefined;
}
