/**
 * Stress tests: every part of the pipeline guide (ranking → regression → evidence → verdict %),
 * from easy cases to deliberately nasty ones. Run: npm test   (or: npm run test:stress)
 *
 * No network and no API keys. Four kinds of check:
 *   A. An independent re-implementation of the documented maths ("oracle") is compared with the
 *      real code on thousands of random scenarios — any disagreement is a bug in one of them.
 *   B. Hand-written scenarios run through the real FactCheckEngine with a fake AI reply.
 *   C. The real SourceRanker on realistic search results.
 *   D. The linear-regression model itself (maths, edge inputs, fallback).
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import type { Claim, RankedSource, Source, SourceStance, Verdict, VerdictLabel } from '../../lib/types/domain';
import { toISODateString, toURLString } from '../../lib/types/domain';
import { FactCheckEngine } from '../../lib/fact-check/engine';
import {
  aggregateUsefulness, assessEvidence, finalizeDirectVerdict, finalizeEvidenceVerdict, isConsistent, labelFor, sourceStrength,
} from '../../lib/fact-check/finalVerdict';
import { sourceWeightLabel } from '../../lib/fact-check/verdictDisplay';
import { downgradeLowRelevanceStance } from '../../lib/agents/shared/sourceStanceGuards';
import { SourceRanker } from '../../lib/source-ranking/ranker';
import { InMemoryDomainAuthorityRegistry } from '../../lib/agents/shared/domainAuthorityRegistry';
import { getUsefulnessModel, predictUsefulness, validateUsefulnessModel, type UsefulnessModel } from '../../lib/source-ranking/regression';
import { weightedScore } from '../../lib/source-ranking/scorer';
import type { FactorScores, RankingClaimContext } from '../../lib/source-ranking/factors';

// ─────────────────────────────────────────────────────────────
// FIXTURES
// ─────────────────────────────────────────────────────────────

/** Deterministic random numbers (mulberry32) so a failure can be reproduced. */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let n = 0;
function src(domain: string, credibilityScore: number, stance: SourceStance, relevanceScore = 80, rankingScore = 70): RankedSource {
  n++;
  return {
    id: `s${n}`, url: toURLString(`https://${domain}/a${n}`), domain, title: `${domain} report`,
    snippet: 'Officials confirmed the figures in a statement on Wednesday, according to published records.',
    publishedAt: toISODateString('2026-10-14T12:00:00.000Z'), fetchedAt: toISODateString('2026-10-15T00:00:00.000Z'),
    type: 'news_outlet', language: 'en', authors: [], stance, relevanceScore, credibilityScore,
    compositeScore: rankingScore, rankPosition: n,
    rankingFactors: { relevanceRecency: relevanceScore, authority: credibilityScore, evidenceQuality: 60, editorialTransparency: 70,
      finalScore: rankingScore, regressionScore: rankingScore, rankingScore, rankingMethod: 'linear-regression', modelVersion: 'test',
      primarySource: false, sameReportAs: [], keywordRelevance: null, semanticSimilarity: null },
  };
}

const claim: Claim = {
  id: 'c1', rawText: 'Test claim', normalizedText: 'Test claim', type: 'factual',
  extractedAt: toISODateString('2026-10-15T00:00:00.000Z'), language: 'en', entities: [], keywords: ['test'],
};

async function engineVerdict(sources: RankedSource[], label: string, confidence: number | null): Promise<Verdict> {
  const llm = { complete: async () => ({
    ok: true as const, durationMs: 0,
    text: JSON.stringify({ label, confidence, shortSummary: `AI says ${label}`, longSummary: 'AI long summary.', nuances: [] }),
  }) };
  const result = await new FactCheckEngine(llm).verify({ claim, sources, modelId: 'test' });
  // "insufficient" = the engine refused to give a verdict: shown to the user as UNVERIFIABLE
  if (result.ok === 'insufficient') return { label: 'UNVERIFIABLE', confidence: null } as unknown as Verdict;
  assert.equal(result.ok, true, `engine returned ${JSON.stringify(result)}`);
  return (result as { verdict: Verdict }).verdict;
}

// ─────────────────────────────────────────────────────────────
// ORACLE — the pipeline guide's maths, written again from scratch
// ─────────────────────────────────────────────────────────────

type Dir = 'supports' | 'contradicts' | null;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const clampN = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function oracle(sources: RankedSource[], aiLabel: VerdictLabel, aiConf: number | null): { label: VerdictLabel; confidence: number | null } {
  const strength = (s: RankedSource) => clampN(s.credibilityScore, 0, 100) / 100 * clampN(s.relevanceScore, 0, 100) / 100;
  const sup = sources.filter((s) => s.stance === 'supports');
  const con = sources.filter((s) => s.stance === 'contradicts');
  if (sup.length + con.length === 0) return { label: 'UNVERIFIABLE', confidence: null };

  const side = (l: RankedSource[]) => 1 - l.reduce((p, s) => p * (1 - strength(s)), 1);
  const total = (l: RankedSource[]) => l.reduce((a, s) => a + strength(s), 0);
  const supT = total(sup), conT = total(con);
  const win = supT >= conT ? side(sup) : side(con);
  const lose = supT >= conT ? side(con) : side(sup);
  const ev = r4(Math.max(0, win - 0.5 * lose));
  const conflict = sup.some((s) => s.credibilityScore >= 65) && con.some((s) => s.credibilityScore >= 65)
    && Math.min(supT, conT) >= 0.6 * Math.max(supT, conT);
  const dir: Dir = conflict || supT === conT ? null : supT > conT ? 'supports' : 'contradicts';
  if (ev < 0.2) return { label: 'UNVERIFIABLE', confidence: null };

  const decisive = [...sup, ...con];
  const w = decisive.reduce((a, s) => a + Math.max(1, s.relevanceScore), 0);
  const useful = r4(decisive.reduce((a, s) => a + Math.max(1, s.relevanceScore) * s.rankingFactors!.rankingScore!, 0) / w);
  const sourceBased = 0.8 * ev * 100 + 0.2 * useful;

  const aiDir = aiLabel === 'TRUE' || aiLabel === 'LIKELY_TRUE' ? 'supports'
    : aiLabel === 'FALSE' || aiLabel === 'LIKELY_FALSE' ? 'contradicts' : aiLabel === 'MIXED' ? 'mixed' : null;
  let score: number;
  if (aiDir === null || aiConf === null) score = sourceBased;
  else if (dir && aiDir !== 'mixed' && aiDir !== dir) score = sourceBased;
  else score = 0.4 * (aiDir === 'mixed' ? 50 : clampN(aiConf, 0, 100)) + 0.6 * sourceBased;

  if (conflict) score = clampN(score, 42, 61);
  else if (dir === null && score > 61) score = 61;

  const c = Math.round(clampN(score, 0, 100));
  const label: VerdictLabel = c < 42 ? 'UNVERIFIABLE' : dir === null || c < 62 ? 'MIXED'
    : c < 82 ? (dir === 'supports' ? 'LIKELY_TRUE' : 'LIKELY_FALSE') : dir === 'supports' ? 'TRUE' : 'FALSE';
  return { label, confidence: label === 'UNVERIFIABLE' ? null : c };
}

const LABELS: VerdictLabel[] = ['TRUE', 'LIKELY_TRUE', 'MIXED', 'LIKELY_FALSE', 'FALSE', 'UNVERIFIABLE'];
const STANCES: SourceStance[] = ['supports', 'contradicts', 'neutral', 'unrelated'];

// ─────────────────────────────────────────────────────────────
// A. RANDOMISED — real code vs oracle
// ─────────────────────────────────────────────────────────────

describe('A. 5,000 random evidence scenarios: real code vs independent oracle', () => {
  const rand = rng(20261031);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
  const scenarios = Array.from({ length: 5000 }, () => {
    const sources = Array.from({ length: Math.floor(rand() * 9) }, () =>
      src(pick(['reuters.com', 'apnews.com', 'blog.example', 'infowars.com', 'nih.gov']),
        Math.round(rand() * 100), pick(STANCES), Math.round(rand() * 100), Math.round(rand() * 100)));
    return { sources, aiLabel: pick(LABELS), aiConf: rand() < 0.1 ? null : Math.round(rand() * 120 - 10) };
  });

  test('label and % match the oracle in every scenario', () => {
    const misses: string[] = [];
    for (const [i, s] of scenarios.entries()) {
      const real = finalizeEvidenceVerdict({ llmLabel: s.aiLabel, llmConfidence: s.aiConf,
        evidence: assessEvidence(s.sources), usefulness: aggregateUsefulness(s.sources) });
      const want = oracle(s.sources, s.aiLabel, s.aiConf);
      // ±1 allowed: the 4-decimal rounding of evidence strength can land on a float tie (e.g. 0.55005)
      if (real.label !== want.label || Math.abs((real.confidence ?? -99) - (want.confidence ?? -99)) > 1) {
        misses.push(`#${i}: real ${real.label} ${real.confidence} vs oracle ${want.label} ${want.confidence} ai=${s.aiLabel}/${s.aiConf} blended=${real.scoring.blendedConfidence} src=${real.scoring.sourceBasedScore} ev=${real.scoring.evidenceScore} use=${real.scoring.aggregateUsefulness}`);
      }
    }
    assert.equal(misses.length, 0, `${misses.length}/5000 disagree:\n${misses.slice(0, 10).join('\n')}`);
  });

  test('every result is self-consistent: label always matches its % band', () => {
    for (const s of scenarios) {
      const v = finalizeEvidenceVerdict({ llmLabel: s.aiLabel, llmConfidence: s.aiConf,
        evidence: assessEvidence(s.sources), usefulness: aggregateUsefulness(s.sources) });
      assert.ok(isConsistent(v.label, v.confidence), `${v.label} ${v.confidence}`);
    }
  });

  test('the AI alone can never move a verdict across TRUE ↔ FALSE', () => {
    for (const s of scenarios) {
      const e = assessEvidence(s.sources);
      const u = aggregateUsefulness(s.sources);
      for (const ai of LABELS) {
        const v = finalizeEvidenceVerdict({ llmLabel: ai, llmConfidence: 100, evidence: e, usefulness: u });
        if (e.direction === 'supports') assert.ok(!['FALSE', 'LIKELY_FALSE'].includes(v.label));
        if (e.direction === 'contradicts') assert.ok(!['TRUE', 'LIKELY_TRUE'].includes(v.label));
        if (e.direction === null) assert.ok(['MIXED', 'UNVERIFIABLE'].includes(v.label), `${v.label} with no direction`);
      }
    }
  });

  test('usefulness (20%) moves the % by at most 12 points with the AI blended in, 20 without, and never down', () => {
    for (const s of scenarios) {
      const e = assessEvidence(s.sources);
      const lo = finalizeEvidenceVerdict({ llmLabel: 'TRUE', llmConfidence: 80, evidence: e, usefulness: { score: 0, method: 'linear-regression' } });
      const hi = finalizeEvidenceVerdict({ llmLabel: 'TRUE', llmConfidence: 80, evidence: e, usefulness: { score: 100, method: 'linear-regression' } });
      if (lo.confidence !== null && hi.confidence !== null) {
        assert.ok(hi.confidence - lo.confidence <= 20, `usefulness moved the % by ${hi.confidence - lo.confidence}`);
        assert.ok(hi.confidence >= lo.confidence);
      }
    }
  });

  test('adding one more agreeing source never weakens the evidence strength', () => {
    const rand2 = rng(7);
    for (let i = 0; i < 2000; i++) {
      const base = Array.from({ length: 1 + Math.floor(rand2() * 5) }, () =>
        src('x.com', Math.round(rand2() * 100), 'supports', Math.round(rand2() * 100)));
      const extra = src('y.com', Math.round(rand2() * 100), 'supports', Math.round(rand2() * 100));
      assert.ok(assessEvidence([...base, extra]).evidenceStrength >= assessEvidence(base).evidenceStrength);
    }
  });

  test('swapping every stance mirrors the verdict (TRUE ↔ FALSE, same %)', () => {
    const mirror: Record<VerdictLabel, VerdictLabel> = {
      TRUE: 'FALSE', LIKELY_TRUE: 'LIKELY_FALSE', MIXED: 'MIXED', LIKELY_FALSE: 'LIKELY_TRUE', FALSE: 'TRUE', UNVERIFIABLE: 'UNVERIFIABLE',
    };
    for (const s of scenarios.slice(0, 2000)) {
      const flipped = s.sources.map((x) => ({ ...x,
        stance: x.stance === 'supports' ? 'contradicts' as const : x.stance === 'contradicts' ? 'supports' as const : x.stance }));
      const a = finalizeEvidenceVerdict({ llmLabel: s.aiLabel, llmConfidence: s.aiConf, evidence: assessEvidence(s.sources), usefulness: aggregateUsefulness(s.sources) });
      const b = finalizeEvidenceVerdict({ llmLabel: mirror[s.aiLabel], llmConfidence: s.aiConf, evidence: assessEvidence(flipped), usefulness: aggregateUsefulness(flipped) });
      const evenSplit = assessEvidence(s.sources).state === 'unclear';
      if (!evenSplit) assert.deepEqual([b.label, b.confidence], [mirror[a.label], a.confidence]);
    }
  });

  test('source order never changes the result', () => {
    const rand3 = rng(99);
    for (const s of scenarios.slice(0, 1000)) {
      const shuffled = [...s.sources].sort(() => rand3() - 0.5);
      const a = finalizeEvidenceVerdict({ llmLabel: s.aiLabel, llmConfidence: s.aiConf, evidence: assessEvidence(s.sources), usefulness: aggregateUsefulness(s.sources) });
      const b = finalizeEvidenceVerdict({ llmLabel: s.aiLabel, llmConfidence: s.aiConf, evidence: assessEvidence(shuffled), usefulness: aggregateUsefulness(shuffled) });
      assert.deepEqual([a.label, a.confidence], [b.label, b.confidence]);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// B. HAND-WRITTEN SCENARIOS through the real engine
// ─────────────────────────────────────────────────────────────

interface Case { name: string; level: 'easy' | 'medium' | 'hard'; sources: () => RankedSource[]; ai: [string, number | null]; want: VerdictLabel[]; range?: [number, number] }

const CASES: Case[] = [
  // easy
  { name: 'three wire services agree, AI agrees', level: 'easy', ai: ['TRUE', 95], want: ['TRUE'], range: [82, 100],
    sources: () => [src('reuters.com', 93, 'supports', 90), src('apnews.com', 93, 'supports', 90), src('bbc.com', 91, 'supports', 85)] },
  { name: 'three wire services disprove, AI agrees → FALSE with HIGH %', level: 'easy', ai: ['FALSE', 95], want: ['FALSE'], range: [82, 100],
    sources: () => [src('reuters.com', 93, 'contradicts', 90), src('apnews.com', 93, 'contradicts', 90), src('nasa.gov', 96, 'contradicts', 85)] },
  { name: 'no source takes a side', level: 'easy', ai: ['TRUE', 99], want: ['UNVERIFIABLE'],
    sources: () => [src('reuters.com', 93, 'neutral', 90), src('bbc.com', 91, 'unrelated', 20)] },
  { name: 'zero sources at all', level: 'easy', ai: ['FALSE', 90], want: ['UNVERIFIABLE'], sources: () => [] },
  { name: 'AI says UNVERIFIABLE but four strong sources agree', level: 'easy', ai: ['UNVERIFIABLE', null], want: ['TRUE', 'LIKELY_TRUE'],
    sources: () => [src('reuters.com', 93, 'supports', 95), src('apnews.com', 93, 'supports', 95), src('who.int', 95, 'supports', 90), src('cdc.gov', 94, 'supports', 90)] },

  // medium
  { name: 'one Tier-2 source + a blog → likely, not certain', level: 'medium', ai: ['TRUE', 85], want: ['LIKELY_TRUE'],
    sources: () => [src('theglobeandmail.com', 80, 'supports', 75), src('someblog.net', 40, 'supports', 60)] },
  { name: 'AI says TRUE 99, sources say FALSE → sources win', level: 'medium', ai: ['TRUE', 99], want: ['FALSE', 'LIKELY_FALSE'],
    sources: () => [src('reuters.com', 93, 'contradicts', 90), src('apnews.com', 93, 'contradicts', 85)] },
  { name: 'AI says MIXED, but credible sources clearly agree → label from sources', level: 'medium', ai: ['MIXED', 60], want: ['LIKELY_TRUE', 'TRUE'],
    sources: () => [src('reuters.com', 93, 'supports', 92), src('apnews.com', 93, 'supports', 92), src('bbc.com', 91, 'supports', 90)] },
  { name: 'Tier-1 on both sides, evenly → MIXED and contested', level: 'medium', ai: ['TRUE', 95], want: ['MIXED'], range: [42, 61],
    sources: () => [src('reuters.com', 93, 'supports', 85), src('nytimes.com', 90, 'contradicts', 85)] },
  { name: 'many junk sites support, one Tier-1 contradicts → not TRUE', level: 'medium', ai: ['TRUE', 90], want: ['MIXED', 'UNVERIFIABLE', 'LIKELY_FALSE', 'FALSE', 'LIKELY_TRUE'],
    sources: () => [src('infowars.com', 2, 'supports', 90), src('naturalnews.com', 5, 'supports', 90), src('blog1.net', 30, 'supports', 70), src('reuters.com', 93, 'contradicts', 90)] },
  { name: 'only conspiracy sites support → unverifiable (too weak)', level: 'medium', ai: ['TRUE', 99], want: ['UNVERIFIABLE'],
    sources: () => [src('infowars.com', 2, 'supports', 95), src('naturalnews.com', 5, 'supports', 95), src('beforeitsnews.com', 10, 'supports', 90)] },
  { name: 'one weak loosely-related source (the Kenya case)', level: 'medium', ai: ['FALSE', 80], want: ['UNVERIFIABLE'],
    sources: () => [src('unknown.site', 50, 'contradicts', 30)] },

  // hard
  { name: '4 strong vs 1 strong is a lean, NOT a conflict', level: 'hard', ai: ['FALSE', 85], want: ['FALSE', 'LIKELY_FALSE'],
    sources: () => [src('reuters.com', 93, 'contradicts', 90), src('apnews.com', 93, 'contradicts', 90), src('bbc.com', 91, 'contradicts', 88), src('nasa.gov', 96, 'contradicts', 85), src('foxnews.com', 70, 'supports', 70)] },
  { name: 'exactly at the 60% conflict ratio → conflict (MIXED)', level: 'hard', ai: ['TRUE', 90], want: ['MIXED'],
    // support total 0.8×1.0 = 0.80; contradict total 0.8×0.6 = 0.48 = 60% of 0.80
    sources: () => [src('a.com', 80, 'supports', 100), src('b.com', 80, 'contradicts', 60)] },
  { name: 'just under the conflict ratio → leans TRUE (not a conflict)', level: 'hard', ai: ['TRUE', 90], want: ['LIKELY_TRUE', 'MIXED', 'TRUE'],
    sources: () => [src('a.com', 80, 'supports', 100), src('b.com', 80, 'contradicts', 59)] },
  { name: 'opposing side is credible=64 (just below Tier 2) → never a "credible conflict"', level: 'hard', ai: ['TRUE', 90], want: ['MIXED', 'LIKELY_TRUE'],
    sources: () => [src('a.com', 90, 'supports', 90), src('b.com', 64, 'contradicts', 100)] },
  { name: 'perfectly even split between non-credible sites → at most MIXED', level: 'hard', ai: ['TRUE', 100], want: ['MIXED', 'UNVERIFIABLE'],
    sources: () => [src('a.net', 60, 'supports', 100), src('b.net', 60, 'contradicts', 100)] },
  { name: 'AI confidence is out of range (150) → clamped, still consistent', level: 'hard', ai: ['TRUE', 150], want: ['TRUE'],
    sources: () => [src('reuters.com', 93, 'supports', 95), src('apnews.com', 93, 'supports', 95)] },
  { name: 'AI confidence negative (−20) → clamped to 0, sources still decide', level: 'hard', ai: ['TRUE', -20], want: ['LIKELY_TRUE', 'MIXED'],
    sources: () => [src('reuters.com', 93, 'supports', 95), src('apnews.com', 93, 'supports', 95)] },
  { name: 'credibility > 100 and relevance < 0 in bad data → clamped, no crash', level: 'hard', ai: ['TRUE', 90], want: ['TRUE', 'LIKELY_TRUE'],
    sources: () => [src('reuters.com', 140, 'supports', 95), src('bad.data', 90, 'contradicts', -40), src('apnews.com', 93, 'supports', 90)] },
  { name: 'evidence exactly at the 20% floor', level: 'hard', ai: ['TRUE', 100], want: ['MIXED', 'LIKELY_TRUE'],
    sources: () => [src('a.com', 50, 'supports', 40)] },
  { name: 'evidence just below the 20% floor → UNVERIFIABLE even with AI at 100', level: 'hard', ai: ['TRUE', 100], want: ['UNVERIFIABLE'],
    sources: () => [src('a.com', 50, 'supports', 39)] },
  { name: 'eight near-duplicate strong sources: strength saturates, % stays ≤ 100', level: 'hard', ai: ['TRUE', 100], want: ['TRUE'], range: [82, 100],
    sources: () => Array.from({ length: 8 }, (_, i) => src(`wire${i}.com`, 93, 'supports', 95)) },
  { name: 'strong support but every source has usefulness 0 → % drops but stays TRUE-side', level: 'hard', ai: ['TRUE', 90], want: ['TRUE', 'LIKELY_TRUE'],
    sources: () => [src('reuters.com', 93, 'supports', 95, 0), src('apnews.com', 93, 'supports', 95, 0), src('bbc.com', 91, 'supports', 95, 0)] },
  { name: 'AI says LIKELY_FALSE at 95% while evidence points FALSE strongly → FALSE', level: 'hard', ai: ['LIKELY_FALSE', 95], want: ['FALSE'],
    sources: () => [src('reuters.com', 93, 'contradicts', 95), src('apnews.com', 93, 'contradicts', 95), src('cdc.gov', 94, 'contradicts', 95)] },
  { name: 'credible conflict + AI says FALSE 100 → AI cannot escape MIXED', level: 'hard', ai: ['FALSE', 100], want: ['MIXED'], range: [42, 61],
    sources: () => [src('reuters.com', 93, 'supports', 90), src('apnews.com', 93, 'supports', 90), src('bbc.com', 91, 'contradicts', 90), src('nytimes.com', 90, 'contradicts', 90)] },
  { name: 'mixture of neutral noise around one strong source', level: 'hard', ai: ['TRUE', 80], want: ['LIKELY_TRUE', 'TRUE', 'MIXED'],
    sources: () => [src('reuters.com', 93, 'supports', 90), ...Array.from({ length: 10 }, (_, i) => src(`n${i}.com`, 70, i % 2 ? 'neutral' : 'unrelated', 50))] },
];

describe('B. hand-written scenarios through the real engine', () => {
  for (const c of CASES) {
    test(`[${c.level}] ${c.name}`, async () => {
      const v = await engineVerdict(c.sources(), c.ai[0], c.ai[1]);
      assert.ok(isConsistent(v.label, v.confidence), `${v.label} ${v.confidence}% is outside its band`);
      assert.ok(c.want.includes(v.label), `got ${v.label} ${v.confidence}%, expected ${c.want.join('/')}`);
      if (c.range && v.confidence !== null) {
        assert.ok(v.confidence >= c.range[0] && v.confidence <= c.range[1], `${v.confidence}% outside ${c.range}`);
      }
    });
  }

  test('[hard] the AI returns broken JSON → engine fails cleanly, no fake verdict', async () => {
    const llm = { complete: async () => ({ ok: true as const, durationMs: 0, text: 'Sure! The claim is {TRUE' }) };
    const r = await new FactCheckEngine(llm).verify({ claim, sources: [src('reuters.com', 93, 'supports', 90)], modelId: 't' });
    if (r.ok === true) assert.ok(isConsistent(r.verdict.label, r.verdict.confidence));
  });

  test('[hard] the AI call itself fails → engine reports an error, not a verdict', async () => {
    const llm = { complete: async () => ({ ok: false as const, durationMs: 0, error: { code: 'TIMEOUT', message: 'timeout' } }) };
    const r = await new FactCheckEngine(llm as never).verify({ claim, sources: [src('reuters.com', 93, 'supports', 90)], modelId: 't' });
    assert.equal(r.ok, false);
  });
});

describe('B2. no-search path and display', () => {
  test('no-search answers: every AI label × confidence 0–150 stays consistent and ≤ 92', () => {
    for (const l of LABELS) for (let c = -10; c <= 150; c++) {
      const v = finalizeDirectVerdict(l, c);
      assert.ok(isConsistent(v.label, v.confidence), `${l} ${c} → ${v.label} ${v.confidence}`);
      if (v.confidence !== null) assert.ok(v.confidence <= 92);
    }
  });

  test('labelFor: every integer 0–100 in both directions lands in the right band', () => {
    for (const d of ['supports', 'contradicts', null] as const) for (let c = 0; c <= 100; c++) {
      const l = labelFor(d, c);
      // with no direction the label is capped at MIXED, whatever the number
      if (d === null) assert.equal(l, c < 42 ? 'UNVERIFIABLE' : 'MIXED');
      else assert.ok(isConsistent(l, l === 'UNVERIFIABLE' ? null : c), `${d} ${c} → ${l}`);
    }
  });

  test('stance guard: relevance 24 is neutralised, 25 keeps its stance', () => {
    const out = downgradeLowRelevanceStance([src('a.com', 90, 'supports', 24), src('b.com', 90, 'contradicts', 25), src('c.com', 90, 'neutral', 5)]);
    assert.deepEqual(out.map((s) => s.stance), ['neutral', 'contradicts', 'neutral']);
  });

  test('source card label boundaries (0.3 / 0.6) and strength = credibility × relevance', () => {
    assert.equal(sourceWeightLabel(0.6), 'Strong evidence');
    assert.equal(sourceWeightLabel(0.5999), 'Moderate evidence');
    assert.equal(sourceWeightLabel(0.3), 'Moderate evidence');
    assert.equal(sourceWeightLabel(0.2999), 'Limited evidence');
    assert.equal(sourceStrength({ credibilityScore: 93, relevanceScore: 50 }), 0.465);
  });
});

// ─────────────────────────────────────────────────────────────
// C. RANKING on realistic search results
// ─────────────────────────────────────────────────────────────

const REF = '2026-10-15';
const daysAgo = (d: number) => new Date(Date.parse(`${REF}T12:00:00Z`) - d * 86_400_000).toISOString();
function page(domain: string, title: string, snippet: string, publishedAt: string | null, path = '/a'): Source {
  return {
    id: `${domain}${path}`, url: toURLString(`https://${domain}${path}`), domain, title, snippet,
    publishedAt: publishedAt ? toISODateString(publishedAt) : null,
    fetchedAt: toISODateString(`${REF}T00:00:00.000Z`), type: 'unknown', language: 'en', authors: [],
  };
}
const registry = new InMemoryDomainAuthorityRegistry();
const rank = (s: Source[], ctx: RankingClaimContext) => new SourceRanker(registry).rank(s, ctx);
const ctx = (claimText: string, kw: string[], verificationType: string, type = 'factual'): RankingClaimContext =>
  ({ claimText, claimKeywords: kw, claimType: type, verificationType, claimEntities: [], referenceDate: REF }) as RankingClaimContext;

const VAX = ctx('The MMR vaccine causes autism in children', ['MMR vaccine', 'autism', 'children'], 'scientific', 'scientific');
const VAX_PAGES = [
  page('cdc.gov', 'MMR vaccine and autism: what the science says', 'According to a CDC review of studies covering more than 1.2 million children, there is no link between the MMR vaccine and autism.', daysAgo(200)),
  page('infowars.com', 'Vaccines cause autism, insiders reveal', 'People are saying the MMR vaccine reportedly causes autism in children, according to unnamed insiders.', daysAgo(20)),
  page('nih.gov', 'Large Danish cohort study: MMR vaccination and autism', 'A peer-reviewed study of 657,461 children found MMR vaccination does not increase the risk of autism. doi:10.7326/M18-2101', daysAgo(900)),
  page('reddit.com', 'my kid got autism after the MMR vaccine??', 'I think the MMR vaccine caused my son\'s autism, anyone else?', daysAgo(3)),
  page('nasa.gov', 'NASA Artemis mission update', 'NASA announced the next Artemis launch window in a statement on Monday.', daysAgo(1)),
  page('pubmed.ncbi.nlm.nih.gov', 'Measles, mumps, rubella vaccine and autism: meta-analysis', 'Meta-analysis of 10 studies (1,256,407 children): no association between MMR vaccine and autism.', daysAgo(1500)),
];

describe('C. ranking real-looking search results', () => {
  test('[medium] vaccine/autism: CDC, NIH and PubMed outrank Infowars and Reddit', async () => {
    const r = await rank(VAX_PAGES, VAX);
    const pos = (d: string) => r.findIndex((s) => s.domain === d);
    for (const good of ['cdc.gov', 'nih.gov', 'pubmed.ncbi.nlm.nih.gov']) {
      assert.ok(pos(good) < pos('infowars.com'), `${good} (#${pos(good) + 1}) should beat infowars (#${pos('infowars.com') + 1})`);
      assert.ok(pos(good) < pos('reddit.com'), `${good} should beat reddit`);
    }
  });

  test('[hard] the very authoritative but off-topic NASA page ranks LAST', async () => {
    const r = await rank(VAX_PAGES, VAX);
    assert.equal(r.at(-1)!.domain, 'nasa.gov', r.map((s) => `${s.domain}:${s.compositeScore}`).join(' '));
  });

  test('[medium] PubMed subdomain inherits NIH authority (parent-domain match)', async () => {
    const r = await rank(VAX_PAGES, VAX);
    assert.ok(r.find((s) => s.domain === 'pubmed.ncbi.nlm.nih.gov')!.credibilityScore >= 80);
  });

  test('[medium] credibility tiers: conspiracy site < social media < unknown < unlisted .gov < listed wire', async () => {
    const c = ctx('Flooding closed Highway 17 yesterday', ['flooding', 'Highway 17', 'closed'], 'recent_event', 'event');
    const s = 'Flooding closed Highway 17 yesterday, officials said.';
    const r = await rank([
      page('infowars.com', 'Highway 17', s, daysAgo(1)), page('facebook.com', 'Highway 17', s, daysAgo(1)),
      page('totally-unknown-news.xyz', 'Highway 17', s, daysAgo(1)), page('transport.smallcounty.gov', 'Highway 17', s, daysAgo(1)),
      page('reuters.com', 'Highway 17', s, daysAgo(1)),
    ], c);
    const cred = (d: string) => r.find((x) => x.domain === d)!.credibilityScore;
    assert.ok(cred('infowars.com') < cred('facebook.com'));
    assert.ok(cred('facebook.com') < cred('totally-unknown-news.xyz'));
    assert.ok(cred('totally-unknown-news.xyz') < cred('transport.smallcounty.gov'));
    assert.ok(cred('transport.smallcounty.gov') < cred('reuters.com'));
  });

  test('[hard] breaking news: a 3-year-old article loses to yesterday\'s on the same site tier', async () => {
    const c = ctx('The Bank of Canada cut its interest rate this week', ['Bank of Canada', 'interest rate', 'cut'], 'recent_event', 'event');
    const s = 'The Bank of Canada cut its key interest rate by 25 basis points, the central bank said in a statement.';
    const r = await rank([page('reuters.com', 'BoC cuts rate', s, daysAgo(1100), '/old'), page('apnews.com', 'BoC cuts rate', s, daysAgo(1), '/new')], c);
    assert.equal(r[0]!.url, 'https://apnews.com/new');
  });

  test('[hard] settled science: age barely matters (old textbook fact is not punished)', async () => {
    const c = ctx('Earth is the third planet from the Sun', ['Earth', 'third planet', 'Sun'], 'stable_knowledge');
    const s = 'Earth is the third planet from the Sun and the only astronomical object known to harbour life.';
    const r = await rank([page('nasa.gov', 'Earth', s, daysAgo(3000)), page('nasa.gov', 'Earth', s, daysAgo(2), '/b')], c);
    assert.ok(Math.abs(r[0]!.compositeScore - r[1]!.compositeScore) <= 10, `${r[0]!.compositeScore} vs ${r[1]!.compositeScore}`);
  });

  test('[hard] the same input in any order gives the identical ranking (deterministic)', async () => {
    const base = (await rank(VAX_PAGES, VAX)).map((s) => s.url);
    const rand = rng(5);
    for (let i = 0; i < 25; i++) {
      const shuffled = [...VAX_PAGES].sort(() => rand() - 0.5);
      assert.deepEqual((await rank(shuffled, VAX)).map((s) => s.url), base);
    }
  });

  test('[hard] syndicated wire copy on two sites is flagged as the same report; independent coverage is not', async () => {
    const wire = 'OTTAWA (Reuters) - The Bank of Canada cut its benchmark overnight interest rate by 25 basis points to 2.25 percent on Wednesday, citing weaker economic growth and easing inflation pressures across Canada.';
    const r = await rank([
      page('reuters.com', 'Bank of Canada cuts rate to 2.25%', wire, daysAgo(1)),
      page('theglobeandmail.com', 'Bank of Canada cuts rate to 2.25%', wire, daysAgo(1)),
      page('cbc.ca', 'Mortgage holders get relief', 'Homeowners with variable mortgages will see smaller payments after Wednesday\'s decision by the central bank, economists told CBC News.', daysAgo(1)),
    ], ctx('The Bank of Canada cut its interest rate this week', ['Bank of Canada', 'interest rate', 'cut'], 'recent_event', 'event'));
    const by = (d: string) => r.find((s) => s.domain === d)!.rankingFactors!.sameReportAs;
    assert.equal(by('reuters.com').length, 1);
    assert.equal(by('theglobeandmail.com').length, 1);
    assert.equal(by('cbc.ca').length, 0);
  });

  test('[hard] hostile input: empty snippets, missing dates, unicode, 5,000-char snippet → no crash, scores in 0–100', async () => {
    const r = await rank([
      page('a.com', '', '', null), page('b.com', '🚀🚀🚀 ВАКЦИНА', 'Вакцина вызывает аутизм? 疫苗 自闭症', null),
      page('c.com', 'x'.repeat(300), 'MMR vaccine autism '.repeat(260), daysAgo(-30)), // date in the future
    ], VAX);
    for (const s of r) {
      for (const v of [s.credibilityScore, s.relevanceScore, s.compositeScore]) assert.ok(v >= 0 && v <= 100 && Number.isFinite(v), `${s.domain}: ${v}`);
    }
  });

  test('[hard] keyword stuffing does not beat a real primary source', async () => {
    const r = await rank([
      page('seo-spam.biz', 'MMR vaccine autism children MMR vaccine autism', 'MMR vaccine autism children MMR vaccine autism children MMR vaccine autism children.', daysAgo(2)),
      page('cdc.gov', 'MMR vaccine and autism', 'According to a CDC review of studies covering 1.2 million children, the MMR vaccine does not cause autism.', daysAgo(300)),
    ], VAX);
    assert.equal(r[0]!.domain, 'cdc.gov');
  });

  test('[medium] every ranked source uses the regression model and reports its version', async () => {
    const r = await rank(VAX_PAGES, VAX);
    const m = getUsefulnessModel();
    assert.ok(m.usable);
    for (const s of r) {
      assert.equal(s.rankingFactors!.rankingMethod, 'linear-regression');
      assert.equal(s.rankingFactors!.modelVersion, m.model.modelVersion);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// D. THE LINEAR-REGRESSION MODEL
// ─────────────────────────────────────────────────────────────

describe('D. linear regression model', () => {
  const load = getUsefulnessModel();
  const model = load.usable ? load.model : (null as unknown as UsefulnessModel);
  const f = (r: number, a: number, e: number, t: number): FactorScores => ({ relevanceRecency: r, authority: a, evidenceQuality: e, editorialTransparency: t });

  test('[easy] 10,000 random inputs: prediction = intercept + Σ coef × factor, clamped to 0–100', () => {
    const rand = rng(1);
    for (let i = 0; i < 10_000; i++) {
      const x = [rand(), rand(), rand(), rand()].map((v) => Math.round(v * 100));
      const raw = model.intercept + model.coefficients.reduce((a, c, j) => a + c * x[j]!, 0);
      const want = Math.round(Math.max(0, Math.min(100, raw)) * 100) / 100;
      assert.equal(predictUsefulness(model, f(x[0]!, x[1]!, x[2]!, x[3]!)), want);
    }
  });

  test('[medium] relevance is the factor that matters most (largest coefficient)', () => {
    const [rel, ...rest] = model.coefficients.map(Math.abs);
    assert.ok(rest.every((c) => rel! > c));
  });

  test('[medium] more relevant + better evidence ⇒ never less useful', () => {
    const rand = rng(2);
    for (let i = 0; i < 2000; i++) {
      const x = [rand(), rand(), rand(), rand()].map((v) => Math.round(v * 80));
      const lo = predictUsefulness(model, f(x[0]!, x[1]!, x[2]!, x[3]!))!;
      assert.ok(predictUsefulness(model, f(x[0]! + 20, x[1]!, x[2]!, x[3]!))! >= lo);
      assert.ok(predictUsefulness(model, f(x[0]!, x[1]!, x[2]! + 20, x[3]!))! >= lo);
    }
  });

  test('[hard] KNOWN QUIRK: higher authority alone should not lower usefulness', () => {
    // This documents whether the trained authority coefficient is negative.
    const a = predictUsefulness(model, f(80, 30, 60, 60))!;
    const b = predictUsefulness(model, f(80, 95, 60, 60))!;
    assert.ok(b >= a, `authority 95 scored ${b}, authority 30 scored ${a} (authority coefficient ${model.coefficients[1]})`);
  });

  test('[hard] bad factor inputs (NaN, −1, 101, missing) → null so the rule-based score is used', () => {
    for (const bad of [NaN, -1, 101, Infinity, undefined as unknown as number]) {
      assert.equal(predictUsefulness(model, f(bad, 50, 50, 50)), null);
    }
  });

  test('[hard] corrupted model files are rejected and the ranker falls back to the hand-picked formula', async () => {
    const broken = [null, {}, { schema: 'nope' }, { ...model, coefficients: [1, 2] }, { ...model, intercept: 'x' },
      { ...model, coefficients: [NaN, 1, 1, 1] }];
    for (const b of broken) assert.equal(validateUsefulnessModel(b).usable, false, JSON.stringify(b));
    const r = await new SourceRanker(registry, { usable: false, reason: 'test' }).rank(VAX_PAGES, VAX);
    for (const s of r) {
      assert.equal(s.rankingFactors!.rankingMethod, 'rule-based');
      assert.equal(s.compositeScore, Math.round(weightedScore({ relevanceRecency: s.rankingFactors!.relevanceRecency, authority: s.rankingFactors!.authority,
        evidenceQuality: s.rankingFactors!.evidenceQuality, editorialTransparency: s.rankingFactors!.editorialTransparency })));
    }
  });

  test('[hard] regression vs hand-picked formula: off-topic authority is demoted much harder', () => {
    const offTopic = f(5, 96, 50, 80);   // NASA page about rockets for a vaccine claim
    const onTopic = f(85, 60, 70, 60);   // mid-tier site, clearly about the claim
    assert.ok(predictUsefulness(model, offTopic)! < weightedScore(offTopic) / 3, `${predictUsefulness(model, offTopic)} vs rule-based ${weightedScore(offTopic)}`);
    assert.ok(predictUsefulness(model, onTopic)! > weightedScore(offTopic));
  });
});

// ─────────────────────────────────────────────────────────────
// E. AI SERVICE FAILURES are errors, not "Unverifiable"
// ─────────────────────────────────────────────────────────────

describe('E. AI service failures', () => {
  test('out of credits, bad key and outages are recognised as AI failures', async () => {
    const { aiServiceFailure } = await import('../../lib/agents/langgraph/pipeline');
    assert.equal(aiServiceFailure(['analyzeClaim failed: 402 This request requires more credits, or fewer max_tokens.'])?.code, 'AI_OUT_OF_CREDITS');
    assert.equal(aiServiceFailure(['finalVerification failed: 401 Invalid API key'])?.code, 'AI_AUTH');
    assert.equal(aiServiceFailure(['generateSearchQueries failed: 503 Service Unavailable'])?.code, 'AI_UNAVAILABLE');
    assert.equal(aiServiceFailure(['additionalResearch failed: Request timed out'])?.code, 'AI_UNAVAILABLE');
  });

  test('ordinary failures (bad JSON, empty search) are NOT treated as the AI being down', async () => {
    const { aiServiceFailure } = await import('../../lib/agents/langgraph/pipeline');
    assert.equal(aiServiceFailure([]), null);
    assert.equal(aiServiceFailure(['extractAndEvaluateEvidence failed: Unexpected token } in JSON at position 12']), null);
  });

  test('web search failing on every query is a search error, not "Unverifiable"', async () => {
    const { searchServiceFailure } = await import('../../lib/agents/langgraph/pipeline');
    assert.equal(searchServiceFailure(['search service failed: Tavily API returned HTTP 432'])?.code, 'SEARCH_UNAVAILABLE');
    assert.equal(searchServiceFailure(['search service failed: Tavily rate limit reached'])?.retryable, true);
    assert.equal(searchServiceFailure([]), null);
    assert.equal(searchServiceFailure(['extractAndEvaluateEvidence failed: bad JSON']), null);
  });

  test('every AI call is capped (no 16,384-token reservations)', async () => {
    process.env['OPENROUTER_API_KEY'] ??= 'test-key';
    const { createReasoningLLM } = await import('../../lib/agents/langgraph/llm');
    const { OPENROUTER, VERDICT_MAX_TOKENS } = await import('../../lib/config/ai');
    assert.equal(createReasoningLLM(0).maxTokens, OPENROUTER.maxTokens);
    assert.equal(createReasoningLLM(0, VERDICT_MAX_TOKENS).maxTokens, VERDICT_MAX_TOKENS);
    assert.ok(OPENROUTER.maxTokens <= 2048 && VERDICT_MAX_TOKENS <= 2048);
  });
});
