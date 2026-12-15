/**
 * lib/config/ai.ts
 *
 * Which AI models are called, and with what settings.
 */

// ─────────────────────────────────────────────────────────────
// OPENROUTER — LangGraph pipeline (active)
// ─────────────────────────────────────────────────────────────

export const OPENROUTER = {
  baseUrl: 'https://openrouter.ai/api/v1',
  /**
   * Model used by every LangGraph node, including the final verdict.
   * Override with OPENROUTER_MODEL in .env.local, e.g. a free model:
   * OPENROUTER_MODEL=nvidia/nemotron-3.5-super-vl:free
   */
  model: process.env['OPENROUTER_MODEL'] || 'openai/gpt-4o-mini',
  /**
   * Turns off "thinking out loud" on models that do it by default (most free
   * ones): it would spend the token cap before the JSON answer is written.
   * Models without reasoning ignore it.
   */
  reasoning: { enabled: false },
  /**
   * Max output tokens per call. Without a cap the provider reserves the model's
   * full limit (16,384) per request, which drains credits and fails requests
   * once the balance is low. Node replies are short JSON; the verdict uses VERDICT_MAX_TOKENS.
   */
  maxTokens: 1500,
} as const;

/**
 * Embeddings for semantic relevance in source ranking (lib/source-ranking/embeddings.ts).
 * Called through OpenRouter with the same key; one request per search round
 * (claim + all new source snippets in one batch), roughly $0.00002 per claim.
 * Set EMBEDDINGS=off in .env.local to rank with keyword relevance only.
 */
export const EMBEDDINGS = {
  enabled: process.env['EMBEDDINGS'] !== 'off',
  url: 'https://openrouter.ai/api/v1/embeddings',
  model: 'openai/text-embedding-3-small',
  timeoutMs: 8_000,
  /** Texts kept in memory so a repeated claim or source is not embedded twice. */
  cacheSize: 2_000,
} as const;

/** Sampling temperature per LangGraph node. */
export const LANGGRAPH_TEMPERATURES = {
  analyzeClaim:              0,
  determineVerificationNeed: 0,
  directDetermination:       0,
  generateSearchQueries:     0.2,
  extractAndEvaluateEvidence: 0,
  additionalResearch:        0.3,
  investigateConflict:       0.3,
  finalVerification:         0,
} as const;

// ─────────────────────────────────────────────────────────────
// OPENAI (direct) — legacy pipeline
// ─────────────────────────────────────────────────────────────

export const OPENAI = {
  chatCompletionsUrl: 'https://api.openai.com/v1/chat/completions',
  model:       'gpt-4o-mini',
  temperature: 0.1,
  timeoutMs:   30_000,
  maxTokens: {
    claimExtraction: 1000,
    sourceAnalysis:  800,
  },
} as const;

/** Max tokens for the verdict call (FactCheckEngine), whichever provider runs it. */
export const VERDICT_MAX_TOKENS = 2048;

// ─────────────────────────────────────────────────────────────
// GEMINI — image analysis
// ─────────────────────────────────────────────────────────────

export const GEMINI = {
  apiBaseUrl:  'https://generativelanguage.googleapis.com/v1beta/models',
  model:       'gemini-2.5-flash',
  temperature: 0.1,
  /** Full forensic + claim analysis of an uploaded image. */
  analysis: { maxOutputTokens: 4096, timeoutMs: 45_000 },
  /** Short description used as the reverse-image search query. */
  describe: { maxOutputTokens: 150,  timeoutMs: 15_000 },
} as const;
