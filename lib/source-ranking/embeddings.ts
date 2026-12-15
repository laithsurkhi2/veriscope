/**
 * lib/source-ranking/embeddings.ts
 *
 * Semantic relevance: how close in MEANING each source's title + snippet is
 * to the claim, even when the words differ ("coffee … heart disease" vs
 * "caffeine … cardiovascular problems").
 *
 *   1. The claim and every source text are turned into embeddings — lists of
 *      1,536 numbers that place each text in a "meaning space" — in ONE API call.
 *   2. Cosine similarity compares the claim's vector with each source's vector:
 *      1 = same direction (same meaning), 0 = unrelated.
 *
 * The result only feeds the relevance part of the relevance + recency factor
 * (factors.ts). It says whether a source is ABOUT the claim, never whether it
 * agrees with it — stance is decided later by the AI evidence step.
 *
 * Never throws: if the key is missing, the request fails or times out, it
 * returns null and ranking falls back to keyword relevance alone.
 */

import { EMBEDDINGS } from '../config/ai';
import { optionalEnv } from '../config/env';
import type { Source } from '../types/domain';

export type SemanticScorer = (claimText: string, sources: readonly Source[]) => Promise<Map<string, number> | null>;

/** Embedding text for a source: the same title + snippet the keyword factor reads. */
export function sourceText(source: Pick<Source, 'title' | 'snippet'>): string {
  return `${source.title}\n${source.snippet}`.trim();
}

/** Cosine similarity of two vectors: dot product ÷ (length × length). Range −1…1. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  return normA === 0 || normB === 0 ? 0 : dot / Math.sqrt(normA * normB);
}

/**
 * Cosine similarity of the claim with each source, keyed by source URL,
 * or null when embeddings are unavailable.
 */
export const semanticSimilarities: SemanticScorer = async (claimText, sources) => {
  if (!EMBEDDINGS.enabled || sources.length === 0 || !claimText.trim()) return null;
  const vectors = await embedTexts([claimText, ...sources.map(sourceText)]);
  if (!vectors) return null;
  const [claim, ...rest] = vectors;
  return new Map(sources.map((s, i) => [s.url, round4(cosineSimilarity(claim!, rest[i]!))]));
};

// ─────────────────────────────────────────────────────────────
// API + CACHE
// ─────────────────────────────────────────────────────────────

const cache = new Map<string, number[]>();

/** Embeds texts not already cached in one request; null on any failure. */
export async function embedTexts(texts: readonly string[]): Promise<number[][] | null> {
  const apiKey = optionalEnv('OPENROUTER_API_KEY');
  if (!apiKey) return null;

  const missing = [...new Set(texts.filter((t) => !cache.has(t)))];
  if (missing.length > 0) {
    try {
      const res = await fetch(EMBEDDINGS.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: EMBEDDINGS.model, input: missing }),
        signal: AbortSignal.timeout(EMBEDDINGS.timeoutMs),
      });
      if (!res.ok) return null;
      const json = await res.json() as { data?: { index: number; embedding: number[] }[] };
      if (!json.data || json.data.length !== missing.length) return null;
      for (const item of json.data) remember(missing[item.index]!, item.embedding);
    } catch {
      return null;
    }
  }
  const out = texts.map((t) => cache.get(t));
  return out.every((v): v is number[] => Array.isArray(v)) ? out : null;
}

function remember(text: string, vector: number[]): void {
  if (cache.size >= EMBEDDINGS.cacheSize) cache.delete(cache.keys().next().value!);
  cache.set(text, vector);
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
