/**
 * Semantic relevance (embeddings) and typo-tolerant keyword matching. Run: npm test
 *
 * No network: the semantic scorer is replaced by a fake that returns cosine
 * similarities measured on the real model (text-embedding-3-small, 2026-11-05)
 * for the same texts, so the tests show the ranking effect without API calls.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import type { Source } from '../../lib/types/domain';
import { toISODateString, toURLString } from '../../lib/types/domain';
import { SEMANTIC_RELEVANCE } from '../../lib/config/ranking';
import { keywordCoverage, sameWord, semanticRelevance, stem, type RankingClaimContext } from '../../lib/source-ranking/factors';
import { cosineSimilarity, embedTexts, type SemanticScorer } from '../../lib/source-ranking/embeddings';
import { SourceRanker } from '../../lib/source-ranking/ranker';
import { InMemoryDomainAuthorityRegistry } from '../../lib/agents/shared/domainAuthorityRegistry';

const REF = '2026-11-05';

function source(domain: string, title: string, snippet: string, path = '/a'): Source {
  return {
    id: `${domain}${path}`, url: toURLString(`https://${domain}${path}`), domain, title, snippet,
    publishedAt: toISODateString(`${REF}T00:00:00.000Z`),
    fetchedAt: toISODateString(`${REF}T00:00:00.000Z`), type: 'unknown', language: 'en', authors: [],
  };
}

const COFFEE: RankingClaimContext = {
  claimText: 'Coffee increases the risk of heart disease.',
  claimKeywords: ['coffee', 'heart disease', 'risk'],
  claimType: 'factual', verificationType: 'stable_knowledge', claimEntities: [], referenceDate: REF,
};

// Same subject, different words — no claim keyword appears
const CAFFEINE = source('example-health.org', 'Caffeine and the cardiovascular system',
  'Research suggests a possible relationship between caffeine consumption and cardiovascular problems.', '/caffeine');
// Same subject, contradicts the claim
const COHORT = source('example-health.org', 'Cohort study on coffee drinkers',
  'Large cohort study finds moderate coffee drinking is not linked to higher cardiovascular risk.', '/cohort');
// Shares a keyword, different subject
const PRICES = source('example-news.com', 'Coffee prices', 'Coffee prices rose 20% this year due to drought in Brazil.', '/prices');
// Unrelated
const EIFFEL = source('example-news.com', 'Eiffel Tower', "The Eiffel Tower was completed in 1889 for the World's Fair.", '/eiffel');

/** Cosines measured with text-embedding-3-small for these exact sentences. */
const MEASURED = new Map<string, number>([
  [CAFFEINE.url, 0.662], [COHORT.url, 0.594], [PRICES.url, 0.395], [EIFFEL.url, -0.088],
]);
const fakeScorer: SemanticScorer = async () => MEASURED;

const registry = new InMemoryDomainAuthorityRegistry();
const rankWith = (scorer?: SemanticScorer) => new SourceRanker(registry, undefined, scorer).rank([EIFFEL, PRICES, COHORT, CAFFEINE], COFFEE);

describe('cosine similarity', () => {
  test('same direction = 1, opposite = −1, at right angles = 0', () => {
    assert.equal(cosineSimilarity([1, 2, 3], [2, 4, 6]), 1);
    assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  });
  test('length does not matter, only direction', () => {
    assert.ok(Math.abs(cosineSimilarity([3, 4], [30, 40]) - 1) < 1e-12);
  });
  test('bad input gives 0 instead of crashing', () => {
    assert.equal(cosineSimilarity([], []), 0);
    assert.equal(cosineSimilarity([1, 2], [1, 2, 3]), 0);
    assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
  });
});

describe('semantic relevance scale', () => {
  test('floor → 0, ceiling → 100, linear in between, clamped outside', () => {
    assert.equal(semanticRelevance(SEMANTIC_RELEVANCE.cosineFloor), 0);
    assert.equal(semanticRelevance(SEMANTIC_RELEVANCE.cosineCeiling), 100);
    assert.equal(Math.round(semanticRelevance(0.45)), 50);
    assert.equal(semanticRelevance(-0.5), 0);
    assert.equal(semanticRelevance(0.99), 100);
  });
});

describe('ranking with embeddings', () => {
  test('a source in different words is recognised as relevant (coffee → caffeine/cardiovascular)', async () => {
    const before = (await rankWith()).find((s) => s.url === CAFFEINE.url)!;
    const after = (await rankWith(fakeScorer)).find((s) => s.url === CAFFEINE.url)!;
    assert.equal(before.rankingFactors.keywordRelevance, 0);
    assert.ok(after.relevanceScore > before.relevanceScore + 40, `${before.relevanceScore} → ${after.relevanceScore}`);
    assert.equal(after.rankingFactors.semanticSimilarity, 0.662);
  });

  test('on-topic sources now outrank one that only shares the word "coffee"', async () => {
    const order = (await rankWith(fakeScorer)).map((s) => s.url);
    assert.ok(order.indexOf(CAFFEINE.url) < order.indexOf(PRICES.url));
    assert.ok(order.indexOf(COHORT.url) < order.indexOf(PRICES.url));
    assert.equal(order.at(-1), EIFFEL.url);
  });

  test('similarity is not agreement: a source contradicting the claim is just as relevant', async () => {
    const ranked = await rankWith(fakeScorer);
    const cohort = ranked.find((s) => s.url === COHORT.url)!;
    assert.ok(cohort.relevanceScore >= 60, `contradicting source relevance ${cohort.relevanceScore}`);
  });

  test('relevance = keyword × 0.4 + semantic × 0.6', async () => {
    const f = (await rankWith(fakeScorer)).find((s) => s.url === PRICES.url)!.rankingFactors;
    const expected = f.keywordRelevance! * 0.4 + semanticRelevance(0.395) * 0.6;
    assert.ok(Math.abs((await rankWith(fakeScorer)).find((s) => s.url === PRICES.url)!.relevanceScore - expected) <= 0.5);
  });

  test('embedding failure (null or throw) falls back to exactly the keyword-only ranking', async () => {
    const keywordOnly = await rankWith();
    const failed = await rankWith(async () => null);
    const threw = await rankWith(async () => { throw new Error('network down'); });
    const strip = (r: typeof keywordOnly) => r.map((s) => [s.url, s.compositeScore, s.relevanceScore]);
    assert.deepEqual(strip(failed), strip(keywordOnly));
    assert.deepEqual(strip(threw), strip(keywordOnly));
    assert.ok(failed.every((s) => s.rankingFactors.semanticSimilarity === null));
  });

  test('the four factors and regression formula are unchanged — only relevance input differs', async () => {
    const r = (await rankWith(fakeScorer)).find((s) => s.url === CAFFEINE.url)!.rankingFactors;
    const k = (await rankWith()).find((s) => s.url === CAFFEINE.url)!.rankingFactors;
    assert.equal(r.authority, k.authority);
    assert.equal(r.editorialTransparency, k.editorialTransparency);
    assert.equal(r.rankingMethod, 'linear-regression');
  });

  test('no API key → embedTexts returns null, never throws', async () => {
    const saved = process.env['OPENROUTER_API_KEY'];
    delete process.env['OPENROUTER_API_KEY'];
    try {
      assert.equal(await embedTexts(['anything']), null);
    } finally {
      if (saved !== undefined) process.env['OPENROUTER_API_KEY'] = saved;
    }
  });
});

describe('typos and word forms in keyword matching', () => {
  test('word endings: vaccines = vaccination = vaccinated, handguns = handgun', () => {
    assert.equal(stem('vaccines'), stem('vaccination'));
    assert.equal(stem('vaccinated'), stem('vaccines'));
    assert.ok(sameWord('handguns', 'handgun'));
  });

  test('common typos match the right word', () => {
    for (const [typo, word] of [['goverment', 'government'], ['vacine', 'vaccine'], ['recieve', 'receive'], ['autsim', 'autism'], ['increses', 'increases']]) {
      assert.ok(sameWord(typo!, word!), `${typo} ≠ ${word}`);
    }
  });

  test('different short or unrelated words do NOT match', () => {
    for (const [a, b] of [['price', 'prize'], ['fine', 'mine'], ['cat', 'car'], ['health', 'wealth'], ['vaccine', 'vacation'], ['canada', 'panama']]) {
      assert.ok(!sameWord(a!, b!), `${a} matched ${b}`);
    }
  });

  test('a relevant source is no longer penalised for a typo in the keywords', () => {
    const src = { title: 'Government of Canada freezes handgun sales', snippet: 'The federal government implemented a national freeze on handgun sales in October 2022.' };
    assert.equal(keywordCoverage(src, ['goverment', 'handguns', 'sales', 'Canada']), 1);
    assert.equal(keywordCoverage({ title: 'MMR vaccination and autism', snippet: '' }, ['vaccines', 'autism']), 1);
  });
});

describe('multi-part claims ("A and B")', async () => {
  const { applyPartRule, explainParts, assessEvidence, finalizeEvidenceVerdict } = await import('../../lib/fact-check/finalVerdict');
  const src = (stance: 'supports' | 'contradicts', cred: number, rel: number) =>
    ({ stance, credibilityScore: cred, relevanceScore: rel, compositeScore: 70, rankingFactors: { rankingScore: 70, rankingMethod: 'linear-regression' } }) as never;
  const parts = [
    { part: 'Reagan was a registered Democrat', verdict: 'TRUE' as const, reason: 'Time says he started as a Democrat.' },
    { part: 'He served three terms as governor', verdict: 'FALSE' as const, reason: 'Britannica: two terms, 1967–75.' },
  ];

  test('one false part + a contradicting source → the claim is FALSE side, same confidence', () => {
    const ev = assessEvidence([src('supports', 80, 80), src('contradicts', 92, 90), src('contradicts', 90, 85)]);
    const base = finalizeEvidenceVerdict({ llmLabel: 'FALSE', llmConfidence: 85, evidence: ev });
    const out = applyPartRule(base, parts, ev);
    assert.ok(out.label === 'FALSE' || out.label === 'LIKELY_FALSE', out.label);
    assert.equal(out.confidence, base.confidence);
    assert.ok(out.scoring.checks.includes('part_false:claim_false'));
  });

  test('a true-looking verdict is turned around when a part is false', () => {
    const ev = assessEvidence([src('supports', 92, 90), src('supports', 85, 80), src('contradicts', 70, 60)]);
    const base = finalizeEvidenceVerdict({ llmLabel: 'TRUE', llmConfidence: 85, evidence: ev });
    assert.ok(base.label === 'TRUE' || base.label === 'LIKELY_TRUE');
    const out = applyPartRule(base, parts, ev);
    assert.ok(out.label === 'FALSE' || out.label === 'LIKELY_FALSE', out.label);
  });

  test('a false part with NO contradicting source → at most MIXED', () => {
    const ev = assessEvidence([src('supports', 92, 90)]);
    const out = applyPartRule(finalizeEvidenceVerdict({ llmLabel: 'TRUE', llmConfidence: 85, evidence: ev }), parts, ev);
    assert.equal(out.label, 'MIXED');
    assert.ok(out.confidence! <= 61);
  });

  test('all parts true, or a single-part claim → unchanged', () => {
    const ev = assessEvidence([src('supports', 92, 90)]);
    const base = finalizeEvidenceVerdict({ llmLabel: 'TRUE', llmConfidence: 85, evidence: ev });
    assert.deepEqual(applyPartRule(base, parts.map((p) => ({ ...p, verdict: 'TRUE' as const })), ev), base);
    assert.deepEqual(applyPartRule(base, [parts[1]!], ev), base);
    assert.deepEqual(applyPartRule(base, undefined, ev), base);
  });

  test('the explanation says which part is true, which is false, and why the whole claim is false', () => {
    const e = explainParts('FALSE', parts);
    assert.match(e.short, /Democrat" is true, but "He served three terms as governor" is false/);
    assert.match(e.long, /Part 1 .* is true.*Part 2 .* is false.*not every part is correct, the claim as a whole is false/);
    assert.ok(e.short.length <= 160);
  });

  test('long parts: the short summary names the parts by number instead of cutting mid-sentence', () => {
    const long = [
      { part: 'Ronald Reagan was a registered Democrat before switching parties to the Republicans in 1962', verdict: 'TRUE' as const, reason: 'r' },
      { part: 'Ronald Reagan served three full terms as Governor of the State of California', verdict: 'FALSE' as const, reason: 'r' },
    ];
    const e = explainParts('FALSE', long);
    assert.ok(e.short.length <= 160, String(e.short.length));
    assert.match(e.short, /^Part 1 is true, but part 2 \("Ronald Reagan served three/);
    assert.match(e.short, /false overall\.$/);
  });
});
