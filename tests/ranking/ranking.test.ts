/**
 * Four-factor source ranking tests. Run: npm test
 *
 * Realistic hand-written sources; no network, no API calls. The numbers in the
 * test names refer to the requirements list in lib/source-ranking/README.md.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { Claim, RankedSource, Source, SourceStance, Verdict } from '../../lib/types/domain';
import { toISODateString, toURLString } from '../../lib/types/domain';
import { RANKING_WEIGHTS, MISSING_DATE_RECENCY, TIME_SENSITIVITY, AUTHORITY, NEUTRAL_SCORE } from '../../lib/config/ranking';
import { inferTimeSensitivity, type RankingClaimContext } from '../../lib/source-ranking/factors';
import { weightedScore } from '../../lib/source-ranking/scorer';
import { SourceRanker } from '../../lib/source-ranking/ranker';
import { InMemoryDomainAuthorityRegistry } from '../../lib/agents/shared/domainAuthorityRegistry';
import { assessEvidence } from '../../lib/fact-check/finalVerdict';
import { FactCheckEngine } from '../../lib/fact-check/engine';

const ROOT = join(__dirname, '..', '..');

// ─────────────────────────────────────────────────────────────
// FIXTURES
// ─────────────────────────────────────────────────────────────

const REF = '2026-10-15';
const daysAgo = (n: number) => new Date(Date.parse(`${REF}T12:00:00Z`) - n * 86_400_000).toISOString();

function source(domain: string, title: string, snippet: string, publishedAt: string | null, path = '/a'): Source {
  return {
    id: `${domain}${path}`, url: toURLString(`https://${domain}${path}`), domain, title, snippet,
    publishedAt: publishedAt ? toISODateString(publishedAt) : null,
    fetchedAt: toISODateString(`${REF}T00:00:00.000Z`), type: 'unknown', language: 'en', authors: [],
  };
}

const RATE: RankingClaimContext = {
  claimText: 'The Bank of Canada cut its interest rate this week',
  claimKeywords: ['Bank of Canada', 'interest rate', 'cut'],
  claimType: 'factual', verificationType: 'recent_event', claimEntities: ['Bank of Canada'], referenceDate: REF,
};
const EARTH: RankingClaimContext = {
  claimText: 'Earth is the third planet from the Sun', claimKeywords: ['Earth', 'third planet', 'Sun'],
  claimType: 'factual', verificationType: 'stable_knowledge', claimEntities: ['Earth'], referenceDate: REF,
};
const POLICE: RankingClaimContext = {
  claimText: 'In 2019, US police were 20.8 times more likely to kill than to be killed by a criminal',
  claimKeywords: ['police', 'killed', 'officers', '2019'],
  claimType: 'statistical', verificationType: 'statistic', claimEntities: ['US police'], referenceDate: REF,
};
const RATE_SNIPPET = 'The Bank of Canada cut its key interest rate by 25 basis points to 2.25% on Wednesday, the central bank said in a statement.';

const registry = new InMemoryDomainAuthorityRegistry();
const rank = (sources: Source[], ctx: RankingClaimContext) => new SourceRanker(registry).rank(sources, ctx);
const one = async (s: Source, ctx: RankingClaimContext) => (await rank([s], ctx))[0]!.rankingFactors;

// ─────────────────────────────────────────────────────────────
// 1–5, 15 — FACTORS, WEIGHTS, FORMULA, BOUNDS
// ─────────────────────────────────────────────────────────────

describe('four factors and weights', () => {
  test('1, 15. exactly four factors — no citation or fifth factor', async () => {
    assert.deepEqual(Object.keys(RANKING_WEIGHTS), ['relevanceRecency', 'authority', 'evidenceQuality', 'editorialTransparency']);
    const f = await one(source('reuters.com', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1)), RATE);
    const scored = Object.keys(f).filter((k) => typeof (f as unknown as Record<string, unknown>)[k] === 'number' &&
      !['finalScore', 'regressionScore', 'rankingScore', 'keywordRelevance', 'semanticSimilarity'].includes(k));  // outputs and parts of factor 1, not factors
    assert.deepEqual(scored.sort(), ['authority', 'editorialTransparency', 'evidenceQuality', 'relevanceRecency']);
    assert.ok(!Object.keys(RANKING_WEIGHTS).some((k) => /citation/i.test(k)));
  });

  test('2–3. weights are 35/25/25/15 and add up to 100%', () => {
    assert.deepEqual(RANKING_WEIGHTS, { relevanceRecency: 0.35, authority: 0.25, evidenceQuality: 0.25, editorialTransparency: 0.15 });
    assert.ok(Math.abs(Object.values(RANKING_WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  });

  test('4. final score = rel×0.35 + auth×0.25 + evid×0.25 + transp×0.15', async () => {
    const ranked = await rank([
      source('reuters.com', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1)),
      source('northernledger.ca', 'Rates', 'I think the bank reportedly cut rates, some say it went viral online this week.', null),
    ], RATE);
    for (const r of ranked) {
      const f = r.rankingFactors;
      const expected = Math.round((f.relevanceRecency * 0.35 + f.authority * 0.25 + f.evidenceQuality * 0.25 + f.editorialTransparency * 0.15) * 100) / 100;
      assert.equal(f.finalScore, expected);                       // rule-based score, always computed
      assert.equal(weightedScore(f), f.finalScore);
      assert.equal(r.compositeScore, Math.round(f.rankingScore));   // ranked by regression (or rules as fallback)
    }
  });

  test('5. every factor and the final score stay within 0–100, including edge cases', async () => {
    const edge = [
      source('infowars.com', 'Rumor', 'Reportedly, allegedly, some say, I think it went viral — unconfirmed rumor about the bank and rates.', daysAgo(5000)),
      source('statcan.gc.ca', 'Bank of Canada interest rate cut', `By Jane Smith. According to official statistics, the Bank of Canada interest rate cut was 25 basis points [1]. "The council agreed to cut rates today," the statement said. https://example.org`, daysAgo(0)),
      source('x.com', '', '', null),
      source('pmc.ncbi.nlm.nih.gov', 'Study', 'short', '2099-01-01T00:00:00Z'),
    ];
    for (const r of await rank(edge, { ...RATE, claimKeywords: [] })) {
      for (const v of [r.rankingFactors.relevanceRecency, r.rankingFactors.authority, r.rankingFactors.evidenceQuality,
        r.rankingFactors.editorialTransparency, r.rankingFactors.finalScore]) {
        assert.ok(v >= 0 && v <= 100, `${r.domain}: ${v}`);
      }
    }
  });
});

// ─────────────────────────────────────────────────────────────
// 6–10 — ORDER, RELEVANCE + RECENCY, CONTRADICTING SOURCES
// ─────────────────────────────────────────────────────────────

describe('ranking behaviour', () => {
  test('6. sources are sorted by final score, highest first', async () => {
    const ranked = await rank([
      source('northernledger.ca', 'Rates', 'Some general thoughts about borrowing and housing markets in Canada this autumn.', daysAgo(20)),
      source('reuters.com', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1)),
      source('youtube.com', 'Rates explained', 'Subscribe for more videos about money and rates every week, like and share.', daysAgo(3)),
    ], RATE);
    const scores = ranked.map((r) => r.rankingFactors.finalScore);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.deepEqual(ranked.map((r) => r.rankPosition), [1, 2, 3]);
    assert.equal(ranked[0]!.domain, 'reuters.com');
  });

  test('7. a relevant recent source outranks an irrelevant recent one', async () => {
    const [first] = await rank([
      source('reuters.com', 'Oil prices rise on supply fears', 'Brent crude rose 2% on Wednesday as traders weighed tighter supply from producers in the Middle East.', daysAgo(0)),
      source('cbc.ca', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1)),
    ], RATE);
    assert.equal(first!.domain, 'cbc.ca');
  });

  test('8. an old source still ranks highly for a stable fact', async () => {
    const ranked = await rank([
      source('nasa.gov', 'Earth: our home planet', 'Earth is the third planet from the Sun and the only place known to harbor life, according to NASA data.', daysAgo(10 * 365)),
      source('kidstrivia.example', 'Fun planet quiz', 'Test your knowledge! Which planet do we live on? Play our quiz about the Sun and share your score.', daysAgo(2)),
    ], EARTH);
    assert.equal(ranked[0]!.domain, 'nasa.gov');
    assert.ok(ranked[0]!.rankingFactors.relevanceRecency >= 95, `${ranked[0]!.rankingFactors.relevanceRecency}`);
  });

  test('9. recency matters more for time-sensitive claims than for established facts', async () => {
    const gap = async (ctx: RankingClaimContext, title: string, snippet: string) => {
      const fresh = await one(source('nasa.gov', title, snippet, daysAgo(2)), ctx);
      const old = await one(source('nasa.gov', title, snippet, daysAgo(6 * 365)), ctx);
      return fresh.relevanceRecency - old.relevanceRecency;
    };
    const stable = await gap(EARTH, 'Earth: the third planet from the Sun', 'Earth is the third planet from the Sun, a rocky world with liquid water on its surface.');
    const urgent = await gap(RATE, 'Bank of Canada cuts interest rate', RATE_SNIPPET);
    assert.ok(stable < 5 && urgent > 40, `stable ${stable}, time-sensitive ${urgent}`);
    assert.equal(inferTimeSensitivity({ claimText: 'Apple announced a new phone this week' }).level, 'high');
    assert.equal(inferTimeSensitivity({ claimText: 'New York is in the United States' }).level, 'medium');
  });

  test('10. a reliable primary source that contradicts the claim is not penalised', async () => {
    const contradicting = source('statcan.gc.ca', 'Bank of Canada held its interest rate — no cut',
      'The Bank of Canada did not cut its interest rate this week: according to the official statement, the policy rate was held at 2.5%.', daysAgo(1));
    const supportingBlog = source('northernledger.ca', 'Rates cut!!', 'I think the bank cut the interest rate, some say it went viral, rates going down for sure.', daysAgo(1));
    const ranked = await rank([supportingBlog, contradicting], RATE);
    assert.equal(ranked[0]!.url, contradicting.url);
    assert.equal(ranked[0]!.rankingFactors.primarySource, true);
  });

  test('a source documenting one number of a ratio claim is still useful (police example)', async () => {
    const ranked = await rank([
      source('fbi.gov', 'FBI Releases 2019 Statistics on Law Enforcement Officers Killed in the Line of Duty',
        'According to statistics reported to the FBI, 89 law enforcement officers were killed in line-of-duty incidents in 2019. Of these, 48 officers died as a result of felonious acts.', '2020-05-04T00:00:00Z'),
      source('opinionforum.example', 'Police vs criminals??', 'In my opinion the police kill way more than criminals kill cops, it went viral last year.', '2024-06-01T00:00:00Z'),
    ], POLICE);
    assert.equal(ranked[0]!.domain, 'fbi.gov');
    assert.ok(ranked[0]!.rankingFactors.authority > AUTHORITY.unknownDomain);
  });
});

// ─────────────────────────────────────────────────────────────
// 11–14 — UNKNOWN DOMAINS, MISSING DATES, EVIDENCE, TRANSPARENCY
// ─────────────────────────────────────────────────────────────

describe('authority, dates, evidence and transparency rules', () => {
  const s = (domain: string) => source(domain, 'Bank of Canada interest rate cut', RATE_SNIPPET, daysAgo(1));

  test('11. an unknown website gets a neutral authority, not the lowest score', async () => {
    const unknown = await one(s('northernledger.ca'), { ...RATE, verificationType: 'statistic' });
    assert.equal(unknown.authority, AUTHORITY.unknownDomain);
    assert.ok(unknown.authority > (await one(s('youtube.com'), RATE)).authority);
    assert.ok(unknown.authority > (await one(s('infowars.com'), RATE)).authority);
  });

  test('authority: subdomains, institutional sites, political leaning, topic expertise', async () => {
    const parent = await one(s('pmc.ncbi.nlm.nih.gov'), RATE);
    assert.ok(parent.explanation!.some((e) => e.includes('registry parent nih.gov')));
    // Extension alone gives only a modest start — well below established registry sources
    const gov = await one(s('statcan.gc.ca'), { ...RATE, verificationType: 'statistic' });
    assert.equal(gov.authority, AUTHORITY.institutionalDomain);
    assert.equal((await one(s('official-government-report.com'), RATE)).authority, AUTHORITY.unknownDomain);
    assert.equal((await one(s('sports.go.com'), RATE)).authority, AUTHORITY.unknownDomain);
    // Political leaning is neither penalised nor rewarded: foxnews.com keeps its registry 75
    assert.equal((await one(s('foxnews.com'), { ...RATE, verificationType: 'statistic' })).authority, 75);
    // Relevant expertise: official source for a statistical claim
    const stat = await one(s('statcan.gc.ca'), { ...RATE, claimType: 'statistical', verificationType: 'statistic' });
    assert.equal(stat.authority, AUTHORITY.institutionalDomain + AUTHORITY.expertiseBonus);
  });

  test('12. a missing publication date gets the documented neutral recency', async () => {
    const ctx = { ...RATE, verificationType: 'statistic' as const };   // medium sensitivity
    const f = await one(source('reuters.com', 'Bank of Canada interest rate cut', RATE_SNIPPET, null), ctx);
    const { recencyInfluence } = TIME_SENSITIVITY.medium;
    assert.equal(f.relevanceRecency, Math.round(100 * ((1 - recencyInfluence) + recencyInfluence * MISSING_DATE_RECENCY) * 100) / 100);
    assert.ok(f.explanation!.some((e) => e.includes('no date (neutral recency)')));
  });

  test('13. evidence quality rewards checkable, on-topic evidence — not lots of numbers', async () => {
    const numberSoup = await one(source('northernledger.ca', 'Prices', 'Prices: 12, 45, 78, 3.5%, 99, 1,200, 4,500, 7.25%, 88, 61, 33 and 27 — all the numbers you could want today.', daysAgo(1)), RATE);
    const attributed = await one(source('northernledger.ca', 'Bank of Canada interest rate cut', RATE_SNIPPET, daysAgo(1)), RATE);
    assert.ok(attributed.evidenceQuality > numberSoup.evidenceQuality, `${attributed.evidenceQuality} vs ${numberSoup.evidenceQuality}`);
    // The claim's own figure counts more than unrelated figures
    const figure = await one(source('northernledger.ca', 'Court statistics', 'The judiciary report says Kenyan courts disposed of 300,000 cases during the year, according to official figures.', daysAgo(30)),
      { ...RATE, claimText: 'Kenya disposes of about 300,000 cases', claimKeywords: ['Kenya', 'cases', 'disposes'] });
    assert.ok(figure.explanation!.some((e) => e.includes("claim's figure")));
    // Hearsay pulls it down; a too-short snippet stays neutral rather than "poor"
    const hearsay = await one(source('northernledger.ca', 'Rates', 'The bank reportedly cut rates, some say, though this remains unconfirmed by anyone official at all.', daysAgo(1)), RATE);
    assert.ok(hearsay.evidenceQuality < NEUTRAL_SCORE);
    assert.equal((await one(source('northernledger.ca', 'Rates', 'Rates were cut.', daysAgo(1)), RATE)).evidenceQuality, NEUTRAL_SCORE);
  });

  test('14. transparency treats missing information as unknown, and primary sources need no newsroom', async () => {
    const opaque = await one(source('northernledger.ca', 'Bank of Canada interest rate', RATE_SNIPPET, null), RATE);
    assert.equal(opaque.editorialTransparency, NEUTRAL_SCORE);
    const primary = await one(source('statcan.gc.ca', 'Bank of Canada interest rate', RATE_SNIPPET, daysAgo(1)), RATE);
    assert.ok(primary.editorialTransparency > opaque.editorialTransparency);
    const newsroom = await one(source('reuters.com', 'Bank of Canada interest rate', `By Jane Smith. ${RATE_SNIPPET}`, daysAgo(1)), RATE);
    assert.ok(newsroom.explanation!.some((e) => e.includes('editorial policy') && e.includes('named author')));
  });

  test('sources repeating the same report are flagged, not treated as independent', async () => {
    const wire = 'The Bank of Canada cut its key interest rate by 25 basis points to 2.25 percent on Wednesday, citing easing inflation and a weaker labour market across the country.';
    const ranked = await rank([source('reuters.com', 'Bank of Canada cuts rate', wire, daysAgo(1)),
      source('ctvnews.ca', 'Bank of Canada cuts rate', wire, daysAgo(1)), source('bbc.com', 'Canada rate decision', RATE_SNIPPET, daysAgo(1))], RATE);
    const reuters = ranked.find((r) => r.domain === 'reuters.com')!;
    assert.deepEqual(reuters.rankingFactors.sameReportAs, ['https://ctvnews.ca/a']);
    assert.deepEqual(ranked.find((r) => r.domain === 'bbc.com')!.rankingFactors.sameReportAs, []);
  });
});

// ─────────────────────────────────────────────────────────────
// 16–19 — DETERMINISM, TIES, VERDICT SEPARATION, NO ML
// ─────────────────────────────────────────────────────────────

describe('guarantees', () => {
  const pool = () => [
    source('reuters.com', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1), '/r'),
    source('northernledger.ca', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1), '/x'),
    source('northernledger.ca', 'Bank of Canada cuts interest rate', RATE_SNIPPET, daysAgo(1), '/w'),  // exact tie with /x
    source('youtube.com', 'Rates explained', 'Subscribe for more videos about money and rates every week.', daysAgo(3)),
  ];
  const summary = (r: RankedSource[]) => r.map((s) => [s.url, s.rankingFactors.finalScore, s.rankingFactors.relevanceRecency,
    s.rankingFactors.authority, s.rankingFactors.evidenceQuality, s.rankingFactors.editorialTransparency]);

  test('16. the same inputs give the same scores and ranking', async () => {
    assert.deepEqual(summary(await rank(pool(), RATE)), summary(await rank(pool(), RATE)));
  });

  test('17. reversing the input order does not change the ranking; ties break by domain then URL', async () => {
    const forward = await rank(pool(), RATE);
    const reversed = await rank(pool().reverse(), RATE);
    assert.deepEqual(summary(forward), summary(reversed));
    const tieOrder = forward.filter((r) => r.domain === 'northernledger.ca').map((r) => r.url);
    assert.deepEqual(tieOrder, ['https://northernledger.ca/w', 'https://northernledger.ca/x']);
  });

  test('18. ranking scores and order do not change the verdict calculation', async () => {
    const ranked = await rank(pool(), RATE);
    const withStances = ranked.map((s, i) => ({ ...s, stance: (i < 2 ? 'supports' : 'neutral') as SourceStance }));
    const rescored = [...withStances].reverse().map((s) => ({ ...s, compositeScore: 1, rankPosition: 99,
      rankingFactors: { ...s.rankingFactors, finalScore: 1 } }));
    assert.deepEqual(assessEvidence(withStances), assessEvidence(rescored));

    const claim: Claim = { id: 'c', rawText: RATE.claimText, normalizedText: RATE.claimText, type: 'factual',
      extractedAt: toISODateString(`${REF}T00:00:00.000Z`), language: 'en', entities: [], keywords: [...RATE.claimKeywords] };
    const verdictFor = async (sources: RankedSource[]) => {
      const llm = { complete: async () => ({ ok: true as const, durationMs: 0,
        text: '{"label":"TRUE","confidence":85,"shortSummary":"s","longSummary":"l","nuances":[]}' }) };
      const r = await new FactCheckEngine(llm).verify({ claim, sources, modelId: 'm' });
      const v = (r as { verdict: Verdict }).verdict;
      return [v.label, v.confidence, v.scoring!.evidenceStrength];
    };
    assert.deepEqual(await verdictFor(withStances), await verdictFor(rescored));
  });

  test('19. the app needs no Python at runtime — the trained model is a small JSON file of numbers', () => {
    const model = JSON.parse(readFileSync(join(ROOT, 'lib/source-ranking/model/usefulness-model.json'), 'utf8'));
    assert.equal(model.modelType, 'LinearRegression');
    assert.ok(readFileSync(join(ROOT, 'lib/source-ranking/model/usefulness-model.json')).length < 10_000);
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
    for (const f of [...files(join(ROOT, 'lib')), ...files(join(ROOT, 'app'))]) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /child_process|spawn\(|execSync|\.py['"]/, f);   // no Python process launched
    }
    assert.ok(!existsSync(join(ROOT, 'lib/source-ranking/model.ts')));   // the old logistic-regression code stays removed
  });
});

// ─────────────────────────────────────────────────────────────
// WIKIPEDIA PERENNIAL-SOURCES RATINGS (expanded registry)
// ─────────────────────────────────────────────────────────────

describe('expanded authority list (Wikipedia perennial sources)', () => {
  const s = (domain: string) => source(domain, 'Bank of Canada interest rate cut', RATE_SNIPPET, daysAgo(1));
  const STAT: RankingClaimContext = { ...RATE, verificationType: 'statistic' };   // no topic bonus for news

  test('a site rated by Wikipedia gets the mapped score, and the explanation says so', async () => {
    const reliable = await one(s('theglobeandmail.com'), STAT);
    assert.equal(reliable.authority, 80);
    assert.ok(reliable.explanation!.some((e) => e.includes('Wikipedia: generally reliable')));
    assert.equal((await one(s('dailymail.co.uk'), STAT)).authority, 10);     // deprecated
  });

  test('our own 88-site list keeps priority over Wikipedia', async () => {
    assert.equal((await one(s('theguardian.com'), STAT)).authority, 88);
    assert.equal((await one(s('reuters.com'), STAT)).authority, 93);
  });

  test('sites on neither list stay neutral at 50, and subdomains inherit a rated parent', async () => {
    assert.equal((await one(s('northernledger.ca'), STAT)).authority, AUTHORITY.unknownDomain);
    assert.equal((await one(s('investing.theglobeandmail.com'), STAT)).authority, 80);
  });

  test('the importer picks the outlet\'s main row, then the most cautious', async () => {
    const { parseRows, buildRatings } = await import('../../scripts/update-source-ratings');
    const row = (cls: string, id: string, uses: string) =>
      `\n|- class="s-${cls}" id="${id}"\n| [[${id}]]\n| {{WP:RSPSTATUS|${cls}}}\n| {{WP:RSPUSES|${uses}}}`;
    const wikitext = row('gr', 'The Example Times', 'example-times.com') + row('nc', 'The Example Times blogs', 'example-times.com') +
      row('nc', 'Topic News', 'topic.example') + row('gu', 'Topic News (politics)', 'topic.example') +
      row('gr', 'Split A', 'split.example') + row('d', 'Other B', 'split.example') + row('gu', 'Paths', 'site.example/path');
    const ratings = buildRatings(parseRows(wikitext));
    assert.equal(ratings['example-times.com']!.status, 'generally reliable');           // main row beats its blogs
    assert.equal(ratings['topic.example']!.status, 'no consensus');                      // general beats topic row
    assert.deepEqual(ratings['topic.example']!.topics, { politics: 'generally unreliable' });
    assert.equal(ratings['split.example']!.status, 'deprecated');                        // no main row → most cautious
    assert.equal(ratings['site.example/path'], undefined);                               // paths are skipped
  });
});
