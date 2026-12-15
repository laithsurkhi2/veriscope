/**
 * lib/agents/langgraph/nodes.ts
 *
 * Node implementations for the LangGraph text-verification graph.
 * Each node is a pure async function: GraphStateType -> partial update.
 *
 * Reuse philosophy: this module does not reimplement claim extraction,
 * source ranking, cross-referencing, or verdict confidence anchoring —
 * it calls the same building blocks the legacy pipeline uses, just
 * orchestrated as graph nodes and routed through OpenRouter.
 *
 * Prompts live in lib/prompts/; limits, models and temperatures in lib/config/.
 * The zod schemas below define the structured output each node expects.
 */

import { randomUUID } from 'crypto';
import { z } from 'zod';
import type { Claim, NamedEntity, RankedSource, Source } from '../../types/domain';
import { toISODateString } from '../../types/domain';
import { TavilySearchProvider } from '../../services/search/tavily';
import { SourceRanker } from '../../source-ranking/ranker';
import { semanticSimilarities } from '../../source-ranking/embeddings';
import { InMemoryDomainAuthorityRegistry } from '../shared/domainAuthorityRegistry';
import { crossReferenceSources } from '../../fact-check/crossReference';
import { FactCheckEngine } from '../../fact-check/engine';
import { explainVerdict, finalizeDirectVerdict } from '../../fact-check/finalVerdict';
import { downgradeLowRelevanceStance } from '../shared/sourceStanceGuards';
import { LANGGRAPH_TEMPERATURES as TEMP, OPENROUTER } from '../../config/ai';
import { LANGGRAPH, LOW_CREDIBILITY_DOMAINS } from '../../config/pipeline';
import {
  EXTRACTION_SYSTEM_PROMPT, buildExtractionPrompt,
  ANALYSIS_SYSTEM_PROMPT, EVIDENCE_EXCERPT_ADDENDUM, buildAnalysisPrompt,
  VERIFICATION_NEED_SYSTEM_PROMPT, buildVerificationNeedPrompt,
  DIRECT_DETERMINATION_SYSTEM_PROMPT, buildDirectDeterminationPrompt,
  SEARCH_QUERIES_SYSTEM_PROMPT, buildSearchQueriesPrompt,
  ADDITIONAL_RESEARCH_SYSTEM_PROMPT, buildAdditionalResearchPrompt,
  INVESTIGATE_CONFLICT_SYSTEM_PROMPT, buildInvestigateConflictPrompt,
} from '../../prompts';
import { createReasoningLLM } from './llm';
import { OpenRouterLLMClient } from './openRouterLLMClient';
import type { EvidenceItem, GraphStateType, SourceEvaluation } from './state';

// ─────────────────────────────────────────────────────────────
// SHARED HELPERS
// ─────────────────────────────────────────────────────────────

/** Builds the minimal Claim object the reused fact-check modules expect. */
function stateToClaim(state: GraphStateType): Claim {
  return {
    id: randomUUID(),
    rawText: state.originalInput,
    normalizedText: state.normalizedClaim || state.originalInput,
    type: state.claimType,
    extractedAt: toISODateString(new Date().toISOString()),
    language: 'en',
    entities: state.entities,
    keywords: state.keywords,
    parts: state.claimParts,
  };
}

function trace(label: string): string[] {
  return [`[${new Date().toISOString()}] ${label}`];
}

// ─────────────────────────────────────────────────────────────
// NODE 1 — analyzeClaim
// ─────────────────────────────────────────────────────────────

const claimAnalysisSchema = z.object({
  normalizedText: z.string().describe('Clear, present-tense, searchable declarative form of the claim'),
  type: z.enum(['factual', 'statistical', 'quote', 'predictive', 'image', 'unclassified']),
  entities: z.array(z.object({
    text: z.string(),
    type: z.enum(['person', 'organization', 'location', 'date', 'quantity', 'number', 'other']),
    confidence: z.number().min(0).max(100),
  })),
  keywords: z.array(z.string()).min(1).max(8),
  parts: z.array(z.string()).min(1).max(4)
    .describe('Each separate factual assertion in the claim, as a full standalone sentence. "A and B" → ["A", "B"]. A simple claim → one item, the claim itself.'),
});

export async function analyzeClaim(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const userPrompt = buildExtractionPrompt({ rawText: state.originalInput, inputType: 'text', language: 'en' });

  try {
    const llm = createReasoningLLM(TEMP.analyzeClaim).withStructuredOutput(claimAnalysisSchema, { name: 'analyze_claim' });
    const result = await llm.invoke([
      ['system', EXTRACTION_SYSTEM_PROMPT],
      ['human', userPrompt],
    ]);

    return {
      normalizedClaim: result.normalizedText,
      claimType: result.type,
      entities: result.entities as NamedEntity[],
      keywords: result.keywords,
      claimParts: result.parts,
      trace: trace(`analyzeClaim: "${result.normalizedText}" (${result.type})` +
        (result.parts.length > 1 ? ` — ${result.parts.length} parts: ${JSON.stringify(result.parts)}` : '')),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      normalizedClaim: state.originalInput,
      claimType: 'unclassified',
      errors: [`analyzeClaim failed: ${message}`],
      trace: trace('analyzeClaim: failed, falling back to raw input'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 2 — determineVerificationNeed (rule-based routing gate, LLM-backed)
// ─────────────────────────────────────────────────────────────

const verificationNeedSchema = z.object({
  verificationNecessary: z.boolean(),
  verificationType: z.enum([
    'stable_knowledge', 'time_sensitive', 'recent_event', 'current_entity',
    'statistic', 'source_dependent', 'ambiguous', 'uncertain',
  ]),
  reason: z.string().describe('One sentence explaining the decision'),
});

export async function determineVerificationNeed(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const userPrompt = buildVerificationNeedPrompt({
    claim: state.normalizedClaim,
    claimType: state.claimType,
    entities: state.entities,
  });

  try {
    const llm = createReasoningLLM(TEMP.determineVerificationNeed).withStructuredOutput(verificationNeedSchema, { name: 'determine_verification_need' });
    const result = await llm.invoke([
      ['system', VERIFICATION_NEED_SYSTEM_PROMPT],
      ['human', userPrompt],
    ]);

    return {
      verificationNecessary: result.verificationNecessary,
      verificationType: result.verificationType,
      verificationReason: result.reason,
      trace: trace(
        `determineVerificationNeed: necessary=${result.verificationNecessary} ` +
        `(${result.verificationType}) — ${result.reason}`,
      ),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Fail safe: genuine uncertainty (including a technical failure here) routes
    // through the research path rather than skipping verification, per spec.
    return {
      verificationNecessary: true,
      verificationType: 'uncertain',
      verificationReason: 'determineVerificationNeed failed; defaulting to the research path.',
      errors: [`determineVerificationNeed failed: ${message}`],
      trace: trace('determineVerificationNeed: failed, defaulting to research path'),
    };
  }
}

/** Conditional-edge routing function — reads state set by determineVerificationNeed. */
export function routeAfterVerificationNeed(state: GraphStateType): 'generateSearchQueries' | 'directDetermination' {
  // A claim with several parts is always researched: each part needs its own evidence
  if (state.claimParts.length > 1) return 'generateSearchQueries';
  return state.verificationNecessary === false ? 'directDetermination' : 'generateSearchQueries';
}

// ─────────────────────────────────────────────────────────────
// NODE 3 — directDetermination (skips research entirely)
// ─────────────────────────────────────────────────────────────

const directDeterminationSchema = z.object({
  label: z.enum(['TRUE', 'LIKELY_TRUE', 'MIXED', 'LIKELY_FALSE', 'FALSE', 'UNVERIFIABLE']),
  confidence: z.number().int().min(0).max(100).nullable()
    .describe('How sure you are of the label, 0–100; null only for UNVERIFIABLE'),
  shortSummary: z.string(),
  longSummary: z.string(),
  nuances: z.array(z.string()).min(1).max(3),
});

export async function directDetermination(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const userPrompt = buildDirectDeterminationPrompt({
    claim: state.normalizedClaim,
    reason: state.verificationReason,
  });

  try {
    const llm = createReasoningLLM(TEMP.directDetermination).withStructuredOutput(directDeterminationSchema, { name: 'direct_determination' });
    const result = await llm.invoke([
      ['system', DIRECT_DETERMINATION_SYSTEM_PROMPT],
      ['human', userPrompt],
    ]);

    // Same final rule as evidence verdicts: the label is the band the score falls in
    const final = finalizeDirectVerdict(result.label, result.confidence);
    const changed = final.label !== result.label;
    const explanation = changed
      ? explainVerdict(final.label, null, { label: result.label, short: result.shortSummary, long: result.longSummary })
      : null;

    return {
      finalVerdictLabel: final.label,
      finalConfidence: final.confidence,
      finalShortSummary: explanation?.short ?? result.shortSummary,
      finalLongSummary: explanation?.long ?? result.longSummary,
      finalNuances: result.nuances,
      finalScoring: changed
        ? { ...final.scoring, llmSummary: { short: result.shortSummary, long: result.longSummary } }
        : final.scoring,
      trace: trace(`directDetermination: ${final.label} (${final.confidence ?? 'no'}%) — no external research performed` +
        (final.scoring.checks.length ? ` [${final.scoring.checks.join(', ')}]` : '')),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // This node has no edge back into the research path, so a failure here can't
    // reroute to search — the safe fallback is UNVERIFIABLE, not a guess.
    return {
      finalVerdictLabel: 'UNVERIFIABLE',
      finalConfidence: null,
      finalShortSummary: 'Could not determine a verdict without research.',
      finalLongSummary: 'The direct-knowledge check failed, and this claim was not routed through external research.',
      finalNuances: [],
      errors: [`directDetermination failed: ${message}`],
      trace: trace('directDetermination: failed'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 4 — generateSearchQueries
// ─────────────────────────────────────────────────────────────

const searchQueriesSchema = z.object({
  queries: z.array(z.string()).min(1).max(4)
    .describe('Search engine query strings likely to surface evidence for or against the claim'),
});

export async function generateSearchQueries(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const userPrompt = buildSearchQueriesPrompt({
    claim: state.normalizedClaim,
    claimType: state.claimType,
    entities: state.entities,
    parts: state.claimParts,
  });

  try {
    const llm = createReasoningLLM(TEMP.generateSearchQueries).withStructuredOutput(searchQueriesSchema, { name: 'generate_queries' });
    const result = await llm.invoke([
      ['system', SEARCH_QUERIES_SYSTEM_PROMPT],
      ['human', userPrompt],
    ]);

    return {
      searchQueries: result.queries,
      trace: trace(`generateSearchQueries: ${JSON.stringify(result.queries)}`),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      searchQueries: [state.normalizedClaim].filter(Boolean),
      errors: [`generateSearchQueries failed: ${message}`],
      trace: trace('generateSearchQueries: failed, falling back to normalized claim as query'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 5 — searchSources
// ─────────────────────────────────────────────────────────────

export async function searchSources(state: GraphStateType): Promise<Partial<GraphStateType>> {
  if (state.searchQueries.length === 0) {
    return { trace: trace('searchSources: no queries to run') };
  }

  try {
    const provider = new TavilySearchProvider();
    const now = toISODateString(new Date().toISOString());

    const perQueryResults = await Promise.all(
      state.searchQueries.map((text) =>
        provider.search({
          id: randomUUID(),
          text,
          type: 'factual',
          options: {
            maxResults: LANGGRAPH.maxSourcesPerSearch,
            language: 'en',
            allowedDomains: [],
            blockedDomains: LOW_CREDIBILITY_DOMAINS,
            recencyBias: 'none',
          },
        }),
      ),
    );

    // Every query failed (quota, outage, bad key): record it, so the result is an
    // error rather than a misleading "Unverifiable" from having no sources
    const failed = perQueryResults.filter((pr) => !pr.ok);
    if (failed.length === perQueryResults.length) {
      const first = failed[0];
      const reason = first && !first.ok ? first.message : 'unknown error';
      return {
        errors: [`search service failed: ${reason}`],
        trace: trace(`searchSources: all ${failed.length} search(es) failed (${reason})`),
      };
    }

    const rawSources: Source[] = [];
    const seenUrls = new Set<string>();
    for (const pr of perQueryResults) {
      if (!pr.ok) continue;
      for (const r of pr.results) {
        if (seenUrls.has(r.url)) continue;
        seenUrls.add(r.url);
        rawSources.push({
          id: randomUUID(),
          url: r.url,
          domain: r.domain,
          title: r.title,
          snippet: r.snippet,
          publishedAt: r.publishedAt ?? undefined,
          fetchedAt: now,
          type: 'unknown',
          language: 'en',
          authors: [],
        });
      }
    }

    if (rawSources.length === 0) {
      return { trace: trace('searchSources: 0 new results') };
    }

    const ranker = new SourceRanker(new InMemoryDomainAuthorityRegistry(), undefined, semanticSimilarities);
    const ranked = await ranker.rank(rawSources, {
      claimText: state.normalizedClaim,
      claimKeywords: state.keywords,
      claimType: state.claimType,
      verificationType: state.verificationType,
      claimEntities: state.entities.map((e) => e.text),
    });

    const semantic = ranked.filter((s) => s.rankingFactors.semanticSimilarity !== null).length;
    return {
      sources: ranked,
      trace: trace(`searchSources: ${ranked.length} new source(s) from ${state.searchQueries.length} quer(y/ies); ` +
        (semantic > 0 ? `semantic relevance for ${semantic}` : 'keyword relevance only (embeddings off or unavailable)')),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      errors: [`searchSources failed: ${message}`],
      trace: trace('searchSources: failed'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 6 — extractAndEvaluateEvidence
// ─────────────────────────────────────────────────────────────

const evidenceEvaluationSchema = z.object({
  analyses: z.array(z.object({
    sourceIndex: z.number().int(),
    stance: z.enum(['supports', 'contradicts', 'neutral', 'unrelated']),
    evidenceExcerpt: z.string().describe('The specific sentence(s) from the source directly relevant to the claim; empty string if unrelated'),
    explanation: z.string(),
    credibilityNotes: z.string(),
  })),
});

export async function extractAndEvaluateEvidence(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const evaluatedIds = new Set(state.sourceEvaluations.map((e) => e.sourceId));
  const candidates = state.sources
    .filter((s) => !evaluatedIds.has(s.id))
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .slice(0, LANGGRAPH.maxSourcesPerEvidencePass);

  if (candidates.length === 0) {
    return { trace: trace('extractAndEvaluateEvidence: no new sources to evaluate') };
  }

  const userPrompt = buildAnalysisPrompt(state.normalizedClaim, candidates);

  try {
    const llm = createReasoningLLM(TEMP.extractAndEvaluateEvidence).withStructuredOutput(evidenceEvaluationSchema, { name: 'evaluate_evidence' });
    const result = await llm.invoke([
      ['system', ANALYSIS_SYSTEM_PROMPT + EVIDENCE_EXCERPT_ADDENDUM],
      ['human', userPrompt],
    ]);

    const evaluations: SourceEvaluation[] = [];
    const evidence: EvidenceItem[] = [];
    const restanced: RankedSource[] = [];

    for (const a of result.analyses) {
      const source = candidates[a.sourceIndex];
      if (!source) continue;

      evaluations.push({
        sourceId: source.id,
        domain: source.domain,
        stance: a.stance,
        explanation: a.explanation,
        credibilityNotes: a.credibilityNotes,
      });
      restanced.push({ ...source, stance: a.stance, ...(a.evidenceExcerpt.trim() ? { evidenceExcerpt: a.evidenceExcerpt.trim() } : {}) });

      if (a.evidenceExcerpt.trim().length > 0) {
        evidence.push({
          sourceId: source.id,
          domain: source.domain,
          excerpt: a.evidenceExcerpt.trim(),
          relatesTo: state.normalizedClaim,
        });
      }
    }

    // Guard: a source with near-zero content relevance shouldn't single-handedly
    // decide a verdict, even if the LLM confidently assigned it a stance.
    const guarded = downgradeLowRelevanceStance(restanced);

    return {
      sources: guarded,
      sourceEvaluations: evaluations,
      evidence,
      supportingEvidence: [...state.evidence, ...evidence].filter((e) =>
        guarded.some((s) => s.id === e.sourceId && s.stance === 'supports'),
      ),
      contradictingEvidence: [...state.evidence, ...evidence].filter((e) =>
        guarded.some((s) => s.id === e.sourceId && s.stance === 'contradicts'),
      ),
      trace: trace(`extractAndEvaluateEvidence: evaluated ${evaluations.length} source(s)`),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      errors: [`extractAndEvaluateEvidence failed: ${message}`],
      trace: trace('extractAndEvaluateEvidence: failed'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 7 — checkEvidenceSufficiency (rule-based, no LLM call)
// ─────────────────────────────────────────────────────────────

export async function checkEvidenceSufficiency(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const iteration = state.researchIteration + 1;
  const claim = stateToClaim(state);
  const crossRef = crossReferenceSources(claim, state.sources);

  const hasDecisive = crossRef.supportingCount > 0 || crossRef.contradictingCount > 0;
  const isConflicting =
    crossRef.supportingCount > 0 &&
    crossRef.contradictingCount > 0 &&
    crossRef.consensusStrength === 'weak';

  let status: GraphStateType['evidenceSufficient'];
  if (iteration >= LANGGRAPH.maxResearchIterations) {
    // Force termination regardless of quality — proceed with whatever evidence exists.
    status = 'sufficient';
  } else if (isConflicting) {
    status = 'conflicting';
  } else if (!hasDecisive) {
    status = 'insufficient';
  } else {
    status = 'sufficient';
  }

  return {
    researchIteration: iteration,
    evidenceSufficient: status,
    conflicts: crossRef.conflictDescription ? [crossRef.conflictDescription] : [],
    trace: trace(
      `checkEvidenceSufficiency: iteration=${iteration} status=${status} ` +
      `(supports=${crossRef.supportingCount}, contradicts=${crossRef.contradictingCount}, consensus=${crossRef.consensusStrength})`,
    ),
  };
}

/** Conditional-edge routing function — reads state set by checkEvidenceSufficiency. */
export function routeAfterSufficiencyCheck(state: GraphStateType): 'additionalResearch' | 'investigateConflict' | 'finalVerification' {
  if (state.evidenceSufficient === 'insufficient') return 'additionalResearch';
  if (state.evidenceSufficient === 'conflicting') return 'investigateConflict';
  return 'finalVerification';
}

// ─────────────────────────────────────────────────────────────
// NODE 8 — additionalResearch
// ─────────────────────────────────────────────────────────────

const revisedQueriesSchema = z.object({
  queries: z.array(z.string()).min(1).max(3),
  reason: z.string(),
});

export async function additionalResearch(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const userPrompt = buildAdditionalResearchPrompt({
    claim: state.normalizedClaim,
    previousQueries: state.searchQueries,
    evidence: state.evidence,
  });

  try {
    const llm = createReasoningLLM(TEMP.additionalResearch).withStructuredOutput(revisedQueriesSchema, { name: 'additional_research' });
    const result = await llm.invoke([
      ['system', ADDITIONAL_RESEARCH_SYSTEM_PROMPT],
      ['human', userPrompt],
    ]);

    return {
      searchQueries: result.queries,
      trace: trace(`additionalResearch: ${JSON.stringify(result.queries)} (${result.reason})`),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      searchQueries: [],
      errors: [`additionalResearch failed: ${message}`],
      trace: trace('additionalResearch: failed'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 9 — investigateConflict
// ─────────────────────────────────────────────────────────────

export async function investigateConflict(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const userPrompt = buildInvestigateConflictPrompt({
    claim: state.normalizedClaim,
    conflicts: state.conflicts,
    supporting: state.supportingEvidence,
    contradicting: state.contradictingEvidence,
  });

  try {
    const llm = createReasoningLLM(TEMP.investigateConflict).withStructuredOutput(revisedQueriesSchema, { name: 'investigate_conflict' });
    const result = await llm.invoke([
      ['system', INVESTIGATE_CONFLICT_SYSTEM_PROMPT],
      ['human', userPrompt],
    ]);

    return {
      searchQueries: result.queries,
      trace: trace(`investigateConflict: ${JSON.stringify(result.queries)} (${result.reason})`),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      searchQueries: [],
      errors: [`investigateConflict failed: ${message}`],
      trace: trace('investigateConflict: failed'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 10 — finalVerification (FactCheckEngine → lib/fact-check/finalVerdict.ts)
// ─────────────────────────────────────────────────────────────

export async function finalVerification(state: GraphStateType): Promise<Partial<GraphStateType>> {
  try {
    const engine = new FactCheckEngine(new OpenRouterLLMClient());
    const claim = stateToClaim(state);

    const result = await engine.verify({
      claim,
      sources: state.sources,
      modelId: OPENROUTER.model,
    });

    if (result.ok === true) {
      return {
        finalVerdictLabel: result.verdict.label,
        finalConfidence: result.verdict.confidence,
        finalShortSummary: result.verdict.shortSummary,
        finalLongSummary: result.verdict.longSummary,
        finalNuances: result.verdict.nuances,
        finalParts: result.verdict.parts ? [...result.verdict.parts] : null,
        finalScoring: result.verdict.scoring ?? null,
        trace: trace(`finalVerification: ${result.verdict.label} (${result.verdict.confidence ?? 'no'}%)` +
          (result.verdict.scoring?.checks.length ? ` [${result.verdict.scoring.checks.join(', ')}]` : '')),
      };
    }

    if (result.ok === 'insufficient') {
      return {
        finalVerdictLabel: null,
        trace: trace(`finalVerification: insufficient evidence (${result.reason})`),
      };
    }

    return {
      finalVerdictLabel: null,
      errors: [`finalVerification failed: ${result.message}`],
      trace: trace(`finalVerification: engine error (${result.code})`),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      finalVerdictLabel: null,
      errors: [`finalVerification threw: ${message}`],
      trace: trace('finalVerification: unexpected failure'),
    };
  }
}

// ─────────────────────────────────────────────────────────────
// NODE 11 — generateResult (bookkeeping only, no LLM call)
// ─────────────────────────────────────────────────────────────

export async function generateResult(state: GraphStateType): Promise<Partial<GraphStateType>> {
  const citations = state.sources.filter((s) => s.stance === 'supports' || s.stance === 'contradicts');
  return {
    citations,
    trace: trace(`generateResult: ${citations.length} citation(s), verdict=${state.finalVerdictLabel ?? 'none'}`),
  };
}
