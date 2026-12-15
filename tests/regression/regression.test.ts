/**
 * Linear-regression usefulness model: prediction, ranking, verdict integration
 * and end-to-end pipeline tests. Run: npm test
 *
 * No network and no API keys: search (Tavily) and the AI (OpenRouter /
 * GPT-4o-mini via LangChain) are replaced by deterministic fakes.
 */

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RankedSource, Source, SourceStance, VerdictLabel, VerificationResult } from '../../lib/types/domain';
import { toISODateString, toURLString } from '../../lib/types/domain';
import { getUsefulnessModel, predictUsefulness, validateUsefulnessModel, type ModelLoad, type UsefulnessModel } from '../../lib/source-ranking/regression';
import { SourceRanker } from '../../lib/source-ranking/ranker';
import { InMemoryDomainAuthorityRegistry } from '../../lib/agents/shared/domainAuthorityRegistry';
import type { FactorScores, RankingClaimContext } from '../../lib/source-ranking/factors';
import { aggregateUsefulness, assessEvidence, finalizeEvidenceVerdict, isConsistent } from '../../lib/fact-check/finalVerdict';
import { CONFIDENCE_BLEND, SOURCE_SCORE_BLEND } from '../../lib/config/scoring';

const ROOT = join(__dirname, '..', '..');
const artifact = JSON.parse(readFileSync(join(ROOT, 'lib/source-ranking/model/usefulness-model.json'), 'utf8'));
const registry = new InMemoryDomainAuthorityRegistry();

const scores = (relevanceRecency: number, authority: number, evidenceQuality: number, editorialTransparency: number): FactorScores =>
  ({ relevanceRecency, authority, evidenceQuality, editorialTransparency });
const known = (intercept: number, coefficients: number[], featureNames = ['relevance_recency', 'authority', 'evidence_quality', 'editorial_transparency']): UsefulnessModel =>
  ({ modelVersion: 'test', labelsOrigin: 'test', intercept, coefficients, featureNames: featureNames as UsefulnessModel['featureNames'] });

// ─────────────────────────────────────────────────────────────
// REGRESSION MODEL
// ─────────────────────────────────────────────────────────────

describe('regression model', () => {
  test('the shipped model is the scikit-learn LinearRegression and loads', () => {
    const m = getUsefulnessModel();
    assert.ok(m.usable, !m.usable ? m.reason : '');
    assert.equal(artifact.modelType, 'LinearRegression');
    assert.equal(artifact.labelsOrigin, 'synthetic-illustrative');
  });

  test('TypeScript reproduces scikit-learn\'s predictions exactly', () => {
    const m = getUsefulnessModel();
    assert.ok(m.usable);
    for (const row of artifact.parityRows) {
      const [a, b, c, d] = row.features;
      const expected = Math.round(Math.max(0, Math.min(100, row.prediction)) * 100) / 100;
      assert.equal(predictUsefulness(m.model, scores(a, b, c, d)), expected);
    }
  });

  test('prediction from known coefficients: intercept + Σ wᵢ·xᵢ', () => {
    assert.equal(predictUsefulness(known(10, [0.5, 0.2, 0.1, 0.1]), scores(80, 50, 40, 20)), 10 + 40 + 10 + 4 + 2);
  });

  test('uses the feature order recorded in the model, not a hard-coded order', () => {
    // Same weights, features listed in a different order → same prediction
    const a = known(0, [1, 0, 0, 0]);
    const b = known(0, [0, 0, 0, 1], ['authority', 'evidence_quality', 'editorial_transparency', 'relevance_recency']);
    assert.equal(predictUsefulness(a, scores(70, 10, 20, 30)), 70);
    assert.equal(predictUsefulness(b, scores(70, 10, 20, 30)), 70);
  });

  test('predictions are clamped to 0–100', () => {
    assert.equal(predictUsefulness(known(-50, [0, 0, 0, 0]), scores(50, 50, 50, 50)), 0);
    assert.equal(predictUsefulness(known(80, [1, 1, 1, 1]), scores(90, 90, 90, 90)), 100);
  });

  test('invalid inputs return null (the ranker then uses the rule-based score)', () => {
    const m = known(0, [0.25, 0.25, 0.25, 0.25]);
    assert.equal(predictUsefulness(m, scores(NaN, 50, 50, 50)), null);
    assert.equal(predictUsefulness(m, scores(50, 120, 50, 50)), null);
    assert.equal(predictUsefulness(m, scores(50, 50, -1, 50)), null);
    assert.equal(predictUsefulness(m, { relevanceRecency: 50, authority: 50, evidenceQuality: 50 } as unknown as FactorScores), null);
    assert.equal(predictUsefulness(m, scores(50, '60' as unknown as number, 50, 50)), null);
  });

  test('missing, corrupt or incompatible model files are rejected with a reason', () => {
    const cases: [unknown, RegExp][] = [
      [undefined, /missing/], [null, /missing/], ['not json', /missing/],
      [{ ...artifact, schema: 'other' }, /schema/],
      [{ ...artifact, modelType: 'LogisticRegression' }, /model type/],
      [{ ...artifact, featureNames: ['a', 'b', 'c', 'd'] }, /features/],
      [{ ...artifact, coefficients: [1, 2, 3] }, /coefficients/],
      [{ ...artifact, coefficients: [1, 2, 3, Infinity] }, /coefficients/],
      [{ ...artifact, intercept: 'x' }, /intercept/],
    ];
    for (const [raw, reason] of cases) {
      const r = validateUsefulnessModel(raw);
      assert.equal(r.usable, false);
      assert.match(!r.usable ? r.reason : '', reason);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// SOURCE RANKING WITH THE MODEL
// ─────────────────────────────────────────────────────────────

const REF = '2026-10-15';
const daysAgo = (n: number) => new Date(Date.parse(`${REF}T12:00:00Z`) - n * 86_400_000).toISOString();
function source(domain: string, title: string, snippet: string, publishedAt: string | null, path = '/a'): Source {
  return { id: `${domain}${path}`, url: toURLString(`https://${domain}${path}`), domain, title, snippet,
    publishedAt: publishedAt ? toISODateString(publishedAt) : null, fetchedAt: toISODateString(`${REF}T00:00:00.000Z`),
    type: 'unknown', language: 'en', authors: [] };
}
const RATE: RankingClaimContext = {
  claimText: 'The Bank of Canada cut its interest rate this week', claimKeywords: ['Bank of Canada', 'interest rate', 'cut'],
  claimType: 'factual', verificationType: 'recent_event', claimEntities: ['Bank of Canada'], referenceDate: REF,
};
const SNIPPET = 'The Bank of Canada cut its key interest rate by 25 basis points to 2.25% on Wednesday, the central bank said in a statement.';

describe('ranking with the regression model', () => {
  const fallback: ModelLoad = { usable: false, reason: 'test: no model' };

  test('sources are ranked by the regression prediction, and it is recorded', async () => {
    const ranked = await new SourceRanker(registry).rank([source('reuters.com', 'Bank of Canada cuts interest rate', SNIPPET, daysAgo(1))], RATE);
    const f = ranked[0]!.rankingFactors;
    assert.equal(f.rankingMethod, 'linear-regression');
    assert.ok(f.regressionScore !== null);
    assert.equal(f.rankingScore, f.regressionScore);
    assert.equal(f.modelVersion, artifact.modelVersion);
    assert.equal(ranked[0]!.compositeScore, Math.round(f.regressionScore));
  });

  test('the model can change the order compared with the rule-based formula', async () => {
    // Weights the model on evidence quality only → evidence-rich source jumps ahead
    const evidenceOnly: ModelLoad = { usable: true, model: known(0, [0, 0, 1, 0]) };
    const pool = () => [
      source('reuters.com', 'Bank of Canada cuts interest rate', 'The Bank of Canada cut its interest rate this week.', daysAgo(1)),
      source('northernledger.ca', 'Bank of Canada rate data', `According to official statistics, the Bank of Canada cut its interest rate by 25 basis points to 2.25% this week, per the published report [1].`, daysAgo(1)),
    ];
    const rules = await new SourceRanker(registry, fallback).rank(pool(), RATE);
    const model = await new SourceRanker(registry, evidenceOnly).rank(pool(), RATE);
    assert.equal(rules[0]!.domain, 'reuters.com');
    assert.equal(model[0]!.domain, 'northernledger.ca');
  });

  test('an irrelevant but authoritative source does not rank first', async () => {
    const ranked = await new SourceRanker(registry).rank([
      source('nasa.gov', 'Mars rover finds new rocks', 'NASA\'s Perseverance rover collected another rock sample in Jezero Crater, according to mission scientists.', daysAgo(1)),
      source('cbc.ca', 'Bank of Canada cuts interest rate', SNIPPET, daysAgo(1)),
    ], RATE);
    assert.equal(ranked[0]!.domain, 'cbc.ca');
  });

  test('supporting and contradicting sources are scored the same way', async () => {
    const supports = source('statcan.gc.ca', 'Bank of Canada cut its interest rate', 'According to the official statement, the Bank of Canada cut its interest rate this week to 2.25%.', daysAgo(1), '/s');
    const contradicts = source('statcan.gc.ca', 'Bank of Canada did not cut its interest rate', 'According to the official statement, the Bank of Canada did not cut its interest rate this week; it held at 2.25%.', daysAgo(1), '/c');
    const [a, b] = await Promise.all([new SourceRanker(registry).rank([supports], RATE), new SourceRanker(registry).rank([contradicts], RATE)]);
    assert.ok(Math.abs(a[0]!.rankingFactors.rankingScore - b[0]!.rankingFactors.rankingScore) < 1);
  });

  test('ties are broken deterministically (domain, then URL)', async () => {
    const pool = () => [source('b.example', 'Bank of Canada interest rate cut', SNIPPET, daysAgo(1), '/2'),
      source('b.example', 'Bank of Canada interest rate cut', SNIPPET, daysAgo(1), '/1'),
      source('a.example', 'Bank of Canada interest rate cut', SNIPPET, daysAgo(1), '/9')];
    const forward = await new SourceRanker(registry).rank(pool(), RATE);
    const reversed = await new SourceRanker(registry).rank(pool().reverse(), RATE);
    assert.deepEqual(forward.map((r) => r.url), ['https://a.example/9', 'https://b.example/1', 'https://b.example/2']);
    assert.deepEqual(reversed.map((r) => r.url), forward.map((r) => r.url));
  });

  test('with no usable model, ranking falls back to the rule-based score and says so', async () => {
    const ranked = await new SourceRanker(registry, fallback).rank([source('reuters.com', 'Bank of Canada cuts interest rate', SNIPPET, daysAgo(1))], RATE);
    const f = ranked[0]!.rankingFactors;
    assert.equal(f.rankingMethod, 'rule-based');
    assert.equal(f.regressionScore, null);
    assert.equal(f.rankingScore, f.finalScore);
    assert.equal(f.modelVersion, null);
  });
});

// ─────────────────────────────────────────────────────────────
// VERDICT INTEGRATION
// ─────────────────────────────────────────────────────────────

function ranked(domain: string, credibility: number, stance: SourceStance, usefulness: number, relevance = 80): RankedSource {
  return {
    id: domain, url: toURLString(`https://${domain}/x`), domain, title: 't', snippet: 's', fetchedAt: toISODateString('2026-10-15T00:00:00Z'),
    type: 'news_outlet', language: 'en', authors: [], stance, relevanceScore: relevance, credibilityScore: credibility,
    compositeScore: usefulness, rankPosition: 1,
    rankingFactors: { relevanceRecency: relevance, authority: credibility, evidenceQuality: 60, editorialTransparency: 60, finalScore: 60,
      regressionScore: usefulness, rankingScore: usefulness, rankingMethod: 'linear-regression', modelVersion: 'test', primarySource: false, sameReportAs: [], keywordRelevance: null, semanticSimilarity: null },
  };
}
const verdict = (sources: RankedSource[], llmLabel: VerdictLabel, llmConfidence: number | null) =>
  finalizeEvidenceVerdict({ llmLabel, llmConfidence, evidence: assessEvidence(sources), usefulness: aggregateUsefulness(sources) });

describe('regression usefulness in the verdict confidence', () => {
  test('aggregate usefulness = relevance-weighted mean over sources that took a side', () => {
    const a = aggregateUsefulness([ranked('a.com', 90, 'supports', 80, 100), ranked('b.com', 90, 'contradicts', 40, 50), ranked('c.com', 90, 'neutral', 0, 100)]);
    assert.equal(a.score, Math.round(((80 * 100 + 40 * 50) / 150) * 10_000) / 10_000);   // stored to 4 decimals
    assert.equal(a.method, 'linear-regression');
    assert.deepEqual(aggregateUsefulness([ranked('c.com', 90, 'neutral', 70)]), { score: null, method: null });
  });

  test('source-based = 0.8 × evidence + 0.2 × usefulness, and final = 0.6 × source-based + 0.4 × AI', () => {
    const sources = [ranked('reuters.com', 93, 'supports', 70), ranked('apnews.com', 93, 'supports', 70)];
    const v = verdict(sources, 'TRUE', 90);
    const s = v.scoring;
    assert.equal(SOURCE_SCORE_BLEND.evidenceWeight, 0.8);
    assert.equal(CONFIDENCE_BLEND.structuralWeight, 0.6);
    assert.ok(Math.abs(s.sourceBasedScore! - (0.8 * s.evidenceScore! + 0.2 * 70)) < 1e-3);
    assert.ok(Math.abs(s.blendedConfidence! - (0.6 * s.sourceBasedScore! + 0.4 * 90)) < 1e-3);
    assert.equal(v.confidence, Math.round(s.blendedConfidence!));
  });

  test('changing regression scores changes the final confidence', () => {
    const low = verdict([ranked('reuters.com', 93, 'supports', 10), ranked('apnews.com', 93, 'supports', 10)], 'TRUE', 90);
    const high = verdict([ranked('reuters.com', 93, 'supports', 95), ranked('apnews.com', 93, 'supports', 95)], 'TRUE', 90);
    assert.ok(high.confidence! > low.confidence!);
    assert.ok(Math.abs((high.scoring.sourceBasedScore! - low.scoring.sourceBasedScore!) - 0.2 * 85) < 1e-3);
  });

  test('a high usefulness score alone cannot make a claim TRUE', () => {
    const weak = verdict([ranked('someblog.example', 40, 'supports', 100, 30)], 'TRUE', 100);   // strength 12%
    assert.equal(weak.label, 'UNVERIFIABLE');
  });

  test('a low usefulness score alone cannot make a claim FALSE', () => {
    const v = verdict([ranked('reuters.com', 93, 'supports', 0), ranked('apnews.com', 93, 'supports', 0)], 'TRUE', 90);
    assert.ok(v.label === 'TRUE' || v.label === 'LIKELY_TRUE', v.label);
  });

  test('insufficient evidence is UNVERIFIABLE, not FALSE', () => {
    assert.equal(verdict([ranked('reuters.com', 93, 'neutral', 90)], 'FALSE', 90).label, 'UNVERIFIABLE');
  });

  test('contradicting evidence produces FALSE with high confidence; conflict stays MIXED', () => {
    const f = verdict([ranked('reuters.com', 93, 'contradicts', 80), ranked('apnews.com', 93, 'contradicts', 80)], 'FALSE', 95);
    assert.equal(f.label, 'FALSE');
    const m = verdict([ranked('reuters.com', 93, 'supports', 95), ranked('bbc.com', 91, 'contradicts', 95)], 'TRUE', 100);
    assert.equal(m.label, 'MIXED');
    assert.ok(isConsistent(f.label, f.confidence) && isConsistent(m.label, m.confidence));
  });

  test('safety check still applies: the AI contradicting clear evidence is overruled', () => {
    const v = verdict([ranked('reuters.com', 93, 'supports', 70), ranked('apnews.com', 93, 'supports', 70)], 'FALSE', 90);
    assert.ok(v.scoring.checks.includes('llm_direction_contradicts_evidence:use_sources_only'));
    assert.equal(v.label, 'TRUE');
  });
});

// ─────────────────────────────────────────────────────────────
// END TO END — the real LangGraph pipeline with fake search and AI
// ─────────────────────────────────────────────────────────────

interface Scenario {
  readonly results: { domain: string; title: string; content: string; daysAgo: number }[];
  readonly stances: Record<string, SourceStance>;
  readonly verdict: { label: string; confidence: number | null };
}
let scenario: Scenario;
const DOMAIN_LINE = /\[(\d+)\] (\S+)/g;

function fakeStructured(name: string, request: { messages: { content: unknown }[] }): unknown {
  switch (name) {
    case 'analyze_claim':
      return { normalizedText: 'The Bank of Canada cut its interest rate this week', type: 'factual',
        entities: [{ text: 'Bank of Canada', type: 'organization', confidence: 95 }], keywords: ['Bank of Canada', 'interest rate', 'cut'], parts: ['The Bank of Canada cut its interest rate this week'] };
    case 'determine_verification_need':
      return { verificationNecessary: true, verificationType: 'recent_event', reason: 'recent event' };
    case 'generate_queries':
      return { queries: ['Bank of Canada interest rate decision'] };
    case 'additional_research':
    case 'investigate_conflict':
      return { queries: ['Bank of Canada rate announcement'], reason: 'more' };
    case 'evaluate_evidence': {
      const prompt = request.messages.map((m) => String(m.content)).join('\n');
      const analyses = [...prompt.matchAll(DOMAIN_LINE)].map(([, i, domain]) => ({
        sourceIndex: Number(i), stance: scenario.stances[domain!] ?? 'unrelated',
        evidenceExcerpt: 'excerpt', explanation: 'e', credibilityNotes: '' }));
      return { analyses };
    }
  }
  throw new Error(`unexpected structured call ${name}`);
}

describe('end to end: real pipeline, mocked search and AI', () => {
  const realFetch = globalThis.fetch;
  const patched: { proto: { completionWithRetry: unknown }; original: unknown }[] = [];

  before(async () => {
    for (const k of ['OPENROUTER_API_KEY', 'TAVILY_API_KEY', 'OPENAI_API_KEY']) process.env[k] = 'test-key';
    const lc = await import('@langchain/openai');
    for (const C of [lc.ChatOpenAICompletions, lc.ChatOpenAIResponses]) {
      const proto = C.prototype as unknown as { completionWithRetry: unknown };
      patched.push({ proto, original: proto.completionWithRetry });
      proto.completionWithRetry = async (request: { tools?: { function: { name: string } }[]; response_format?: { json_schema?: { name: string } }; model: string; messages: { content: unknown }[] }) => {
        const tool = request.tools?.[0]?.function?.name;
        const schema = request.response_format?.json_schema?.name;
        const name = tool ?? schema;
        const content = name ? JSON.stringify(fakeStructured(name, request)) : JSON.stringify({ ...scenario.verdict, shortSummary: 's', longSummary: 'l', nuances: [] });
        const message: Record<string, unknown> = { role: 'assistant', content: tool ? '' : content, refusal: null };
        if (tool) message['tool_calls'] = [{ id: 'c1', type: 'function', function: { name: tool, arguments: content } }];
        if (schema) message['parsed'] = JSON.parse(content);
        return { id: 'x', object: 'chat.completion', created: 0, model: request.model, choices: [{ index: 0, message, finish_reason: 'stop', logprobs: null }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
      };
    }
    globalThis.fetch = (async (url: string) => {
      if (!String(url).startsWith('https://api.tavily.com/search')) return new Response('not found', { status: 404 });
      const results = scenario.results.map((r, i) => ({ title: r.title, url: `https://www.${r.domain}/story${i}`, content: r.content,
        score: 0.9, published_date: new Date(Date.now() - r.daysAgo * 86_400_000).toISOString() }));
      return new Response(JSON.stringify({ query: 'q', results, response_time: 0.1 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
  });

  after(() => {
    globalThis.fetch = realFetch;
    for (const p of patched) p.proto.completionWithRetry = p.original;
  });

  const run = async (s: Scenario): Promise<VerificationResult> => {
    scenario = s;
    const { runLangGraphVerificationPipeline } = await import('../../lib/agents/langgraph/pipeline');
    return runLangGraphVerificationPipeline({ requestId: 'e2e', rawInput: 'The Bank of Canada cut its interest rate this week', inputType: 'text' });
  };
  const story = (domain: string, title: string, content: string) => ({ domain, title, content, daysAgo: 1 });
  const CUT = 'The Bank of Canada cut its key interest rate by 25 basis points to 2.25% on Wednesday, the central bank said in a statement.';
  const HELD = 'The Bank of Canada did not cut its interest rate this week; according to its statement the policy rate was held at 2.5%.';

  const cases: [string, Scenario, VerdictLabel | 'unverifiable-status'][] = [
    ['TRUE', { results: [story('reuters.com', 'Bank of Canada cuts interest rate', CUT), story('apnews.com', 'Bank of Canada cuts interest rate', CUT), story('bbc.com', 'Bank of Canada cuts interest rate', CUT)],
      stances: { 'reuters.com': 'supports', 'apnews.com': 'supports', 'bbc.com': 'supports' }, verdict: { label: 'TRUE', confidence: 92 } }, 'TRUE'],
    ['LIKELY_TRUE', { results: [story('theglobeandmail.com', 'Bank of Canada cuts interest rate', CUT)],
      stances: { 'theglobeandmail.com': 'supports' }, verdict: { label: 'LIKELY_TRUE', confidence: 72 } }, 'LIKELY_TRUE'],
    ['MIXED', { results: [story('reuters.com', 'Bank of Canada cuts interest rate', CUT), story('bbc.com', 'Bank of Canada holds interest rate', HELD)],
      stances: { 'reuters.com': 'supports', 'bbc.com': 'contradicts' }, verdict: { label: 'MIXED', confidence: 55 } }, 'MIXED'],
    ['LIKELY_FALSE', { results: [story('theglobeandmail.com', 'Bank of Canada holds interest rate', HELD)],
      stances: { 'theglobeandmail.com': 'contradicts' }, verdict: { label: 'LIKELY_FALSE', confidence: 72 } }, 'LIKELY_FALSE'],
    ['FALSE', { results: [story('reuters.com', 'Bank of Canada holds interest rate', HELD), story('apnews.com', 'Bank of Canada holds interest rate', HELD), story('bbc.com', 'Bank of Canada holds interest rate', HELD)],
      stances: { 'reuters.com': 'contradicts', 'apnews.com': 'contradicts', 'bbc.com': 'contradicts' }, verdict: { label: 'FALSE', confidence: 95 } }, 'FALSE'],
    ['UNVERIFIABLE', { results: [story('reuters.com', 'Oil prices rise', 'Brent crude rose 2% on Wednesday as traders weighed tighter supply from producers in the Middle East.')],
      stances: {}, verdict: { label: 'UNVERIFIABLE', confidence: null } }, 'unverifiable-status'],
  ];

  for (const [name, s, expected] of cases) {
    test(`${name}: label and % come out consistent, ranked by regression`, async () => {
      const r = await run(s);
      if (expected === 'unverifiable-status') {
        assert.equal(r.status, 'unverifiable');
        return;
      }
      assert.ok(r.status === 'verified' || r.status === 'contested', r.status);
      const v = (r as { verdict: { label: VerdictLabel; confidence: number | null; scoring?: { usefulnessMethod: string | null; aggregateUsefulness: number | null } } }).verdict;
      assert.equal(v.label, expected, `${name}: got ${v.label} ${v.confidence}%`);
      assert.ok(isConsistent(v.label, v.confidence));
      assert.equal(v.scoring!.usefulnessMethod, 'linear-regression');
      assert.ok(v.scoring!.aggregateUsefulness !== null);
      assert.ok(r.sources.every((src) => src.rankingFactors.rankingMethod === 'linear-regression'));
    });
  }
});
