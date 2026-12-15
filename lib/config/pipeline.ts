/**
 * lib/config/pipeline.ts
 *
 * Limits and search settings for the verification pipelines.
 */

// ─────────────────────────────────────────────────────────────
// LANGGRAPH PIPELINE (active)
// ─────────────────────────────────────────────────────────────

export const LANGGRAPH = {
  /** Research rounds before the graph is forced to a verdict. */
  maxResearchIterations: 3,
  /** Tavily results requested per search query. */
  maxSourcesPerSearch: 8,
  /** New (not yet evaluated) sources the AI reads per round. */
  maxSourcesPerEvidencePass: 8,
} as const;

// ─────────────────────────────────────────────────────────────
// LEGACY PIPELINE (not used)
// ─────────────────────────────────────────────────────────────

export const LEGACY = {
  /** Top-ranked sources sent for deep stance analysis. */
  maxSourcesAnalysed: 12,
  /** Sources analysed from the broadened retry search. */
  maxRetrySourcesAnalysed: 8,
} as const;

// ─────────────────────────────────────────────────────────────
// SHARED
// ─────────────────────────────────────────────────────────────

export const TEXT_LIMITS = {
  /** Characters of user input sent for claim extraction. */
  claimInputChars: 3000,
  /** Characters of each source snippet shown to the AI. */
  snippetChars: 420,
  /** Characters of each Tavily snippet kept from search results. */
  searchSnippetChars: 500,
} as const;

/** Default number of sources OpenAISourceAnalyser reads when not told otherwise. */
export const DEFAULT_SOURCES_ANALYSED = 6;

/** Max decisive sources included in the verdict prompt. */
export const VERDICT_MAX_SOURCES = 8;

// ─────────────────────────────────────────────────────────────
// SEARCH (Tavily)
// ─────────────────────────────────────────────────────────────

/**
 * Domains excluded from all search results.
 * Intentionally narrow — further filtering happens via domain authority scores.
 */
export const LOW_CREDIBILITY_DOMAINS: string[] = [
  'beforeitsnews.com',
  'naturalnews.com',
  'infowars.com',
  'worldnewsdailyreport.com',
  'empirenews.net',
];

export const SEARCH = {
  /** Results per query for the legacy keyword-built queries. */
  maxResultsPerQuery: 10,
  /** Hard cap Tavily accepts per request. */
  tavilyMaxResults: 20,
  /** Cap on merged results across all queries (legacy orchestrator). */
  maxTotalResults: 20,
  timeoutMs: 15_000,
} as const;

// ─────────────────────────────────────────────────────────────
// IMAGE ANALYSIS
// ─────────────────────────────────────────────────────────────

export const IMAGE = {
  timeoutMs:      90_000,
  maxSizeBytes:   20 * 1024 * 1024,
  minDimensionPx: 50,
  /** Tavily results requested when looking for where an image appeared before. */
  reverseSearchMaxResults: 8,
  /** Tavily relevance (0–1) a reverse-search match must exceed to be kept. */
  reverseSearchMinScore: 0.3,
} as const;

/** Reading a claim's text out of an uploaded image (lib/services/image/textExtraction.ts). */
export const IMAGE_TEXT_EXTRACTION = {
  /** Must accept images; GPT-4o-mini does, through OpenRouter. */
  model: 'openai/gpt-4o-mini',
  maxTokens: 600,
  timeoutMs: 30_000,
  /** Longest claim passed on to the text pipeline (same as typed input). */
  maxClaimChars: 3000,
} as const;
