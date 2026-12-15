/**
 * lib/agents/shared/sourceStanceGuards.ts
 *
 * Shared safety guards applied to source stance after deep LLM analysis.
 * Used by both the legacy hand-written pipeline (legacy/pipeline.ts) and the
 * LangGraph-orchestrated pipeline (langgraph/), so the fix lives in one
 * place instead of being duplicated across orchestration layers.
 */

import { MIN_DECISIVE_RELEVANCE } from '../../config/scoring';

// A low contentRelevance score (see source-ranking/scorer.ts) means the source
// barely shares any vocabulary with the claim at all (e.g. a raw stats table
// scraped from a Wikipedia infobox). The deep LLM stance analyser can still
// confidently mislabel such a source as "supports"/"contradicts" (e.g. mistaking
// an earlier tournament round for the final). Since that stance directly drives
// cross-reference consensus and confidence anchoring, a stray low-relevance
// source shouldn't be allowed to single-handedly decide a verdict — downgrade it
// to neutral instead of trusting the stance call.
export function downgradeLowRelevanceStance<T extends { relevanceScore: number; stance: string }>(
  sources: T[],
): T[] {
  return sources.map((s) =>
    s.relevanceScore < MIN_DECISIVE_RELEVANCE && (s.stance === 'supports' || s.stance === 'contradicts')
      ? { ...s, stance: 'neutral' }
      : s,
  );
}
