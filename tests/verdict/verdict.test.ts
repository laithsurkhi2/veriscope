/**
 * Verdict / confidence tests. Run: npm test
 *
 * Each case runs the real FactCheckEngine with a fake AI reply, so the whole
 * decision path (source strength → AI confidence → safety checks → label + %) is exercised.
 * Confidence = how sure the verdict is, in either direction.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import type { Claim, RankedSource, SourceStance, Verdict, VerdictLabel, VerificationResult } from '../../lib/types/domain';
import { toISODateString, toURLString } from '../../lib/types/domain';
import { FactCheckEngine } from '../../lib/fact-check/engine';
import {
  assessEvidence, bandFor, finalizeDirectVerdict, finalizeEvidenceVerdict, isConsistent, labelFor, sourceStrength,
} from '../../lib/fact-check/finalVerdict';
import { verdictResult } from '../../lib/agents/shared/verdictResult';
import { verdictDisplay, sourceWeightLabel } from '../../lib/fact-check/verdictDisplay';

// ─────────────────────────────────────────────────────────────
// FIXTURES
// ─────────────────────────────────────────────────────────────

const claim: Claim = {
  id: 'c1', rawText: 'The Bank of Canada cut its interest rate this week',
  normalizedText: 'The Bank of Canada cut its interest rate this week', type: 'factual',
  extractedAt: toISODateString('2026-10-15T00:00:00.000Z'), language: 'en', entities: [], keywords: ['bank', 'rate', 'cut'],
};

let n = 0;
function src(domain: string, credibilityScore: number, stance: SourceStance, relevanceScore = 80): RankedSource {
  n++;
  return {
    id: `s${n}`, url: toURLString(`https://${domain}/a${n}`), domain, title: `${domain} report`,
    snippet: 'The central bank changed its policy rate on Wednesday, according to an official statement.',
    publishedAt: toISODateString('2026-10-14T12:00:00.000Z'), fetchedAt: toISODateString('2026-10-15T00:00:00.000Z'),
    type: 'news_outlet', language: 'en', authors: [], stance, relevanceScore, credibilityScore,
    compositeScore: 80, rankPosition: n,
    rankingFactors: { relevanceRecency: relevanceScore, authority: credibilityScore, evidenceQuality: 60, editorialTransparency: 70,
      finalScore: 70, regressionScore: 70, rankingScore: 70, rankingMethod: 'linear-regression', modelVersion: 'test',
      primarySource: false, sameReportAs: [], keywordRelevance: null, semanticSimilarity: null },
  };
}

/** Runs the real engine with a fake AI reply; returns the verdict. */
async function verdictFor(sources: RankedSource[], ai: { label: string; confidence: number | null }): Promise<Verdict> {
  const llm = { complete: async () => ({
    ok: true as const, durationMs: 0,
    text: JSON.stringify({ shortSummary: `AI says ${ai.label}`, longSummary: 'AI long summary.', nuances: [], ...ai }),
  }) };
  const result = await new FactCheckEngine(llm).verify({ claim, sources, modelId: 'test' });
  assert.equal(result.ok, true, `engine returned ${JSON.stringify(result)}`);
  return (result as { verdict: Verdict }).verdict;
}

function assertConsistent(v: Verdict) {
  assert.ok(isConsistent(v.label, v.confidence), `${v.label} with ${v.confidence}% is outside its band`);
}

const reuters = (stance: SourceStance) => src('reuters.com', 93, stance);
const ap = (stance: SourceStance) => src('apnews.com', 93, stance);
const bbc = (stance: SourceStance) => src('bbc.com', 91, stance);

// ─────────────────────────────────────────────────────────────
// BANDS AND SOURCE STRENGTH
// ─────────────────────────────────────────────────────────────

describe('confidence bands and source strength', () => {
  test('confidence means "how sure", the same for TRUE and FALSE', () => {
    const cases: [ 'supports' | 'contradicts' | null, number, VerdictLabel][] = [
      ['supports', 95, 'TRUE'], ['contradicts', 95, 'FALSE'], ['supports', 82, 'TRUE'], ['contradicts', 81, 'LIKELY_FALSE'],
      ['supports', 62, 'LIKELY_TRUE'], ['contradicts', 61, 'MIXED'], [null, 90, 'MIXED'], ['supports', 42, 'MIXED'],
      ['supports', 41, 'UNVERIFIABLE'], ['contradicts', 5, 'UNVERIFIABLE'],
    ];
    for (const [dir, c, label] of cases) assert.equal(labelFor(dir, c), label, `${dir} ${c}`);
    assert.ok(isConsistent('FALSE', 94) && isConsistent('TRUE', 94));
    assert.ok(!isConsistent('MIXED', 82) && !isConsistent('UNVERIFIABLE', 30) && isConsistent('UNVERIFIABLE', null));
  });

  test('a source\'s strength is credibility × relevance — the two numbers on its card', () => {
    assert.equal(sourceStrength(src('researchsquare.com', 40, 'contradicts', 25)), 0.1);
    assert.ok(Math.abs(sourceStrength(reuters('supports')) - 0.744) < 1e-9);
  });

  test('stronger and more sources give a higher confidence for the same AI answer', async () => {
    const ai = { label: 'TRUE', confidence: 90 };
    const one = await verdictFor([src('theglobeandmail.com', 75, 'supports')], ai);
    const oneTier1 = await verdictFor([reuters('supports')], ai);
    const two = await verdictFor([reuters('supports'), ap('supports')], ai);
    const three = await verdictFor([reuters('supports'), ap('supports'), bbc('supports')], ai);
    assert.ok(one.confidence! < oneTier1.confidence! && oneTier1.confidence! < two.confidence! && two.confidence! < three.confidence!,
      [one, oneTier1, two, three].map((v) => v.confidence).join(' < '));
  });
});

// ─────────────────────────────────────────────────────────────
// REQUIRED CASES
// ─────────────────────────────────────────────────────────────

describe('final verdict cases', () => {
  test('1. clearly supported claim → TRUE with high confidence', async () => {
    const v = await verdictFor([reuters('supports'), ap('supports'), bbc('supports')], { label: 'TRUE', confidence: 92 });
    assert.equal(v.label, 'TRUE');
    assert.ok(v.confidence! >= 90);
    assert.equal(v.shortSummary, 'AI says TRUE');   // AI's own summary kept when the label is unchanged
    assertConsistent(v);
  });

  test('2. likely true: one Tier 2 source plus a blog → LIKELY_TRUE', async () => {
    const v = await verdictFor([src('theglobeandmail.com', 75, 'supports'), src('someblog.example', 40, 'supports')],
      { label: 'LIKELY_TRUE', confidence: 70 });
    assert.equal(v.label, 'LIKELY_TRUE');
    assertConsistent(v);
  });

  test('3. genuinely mixed: Tier 1 sources on both sides → MIXED, contested', async () => {
    const sources = [reuters('supports'), bbc('contradicts')];
    const v = await verdictFor(sources, { label: 'MIXED', confidence: 55 });
    assert.equal(v.label, 'MIXED');
    assert.equal(v.scoring!.evidenceState, 'conflicting');
    assert.equal(verdictResult({ requestId: 'r', claim, sources, processingMs: 0, verdict: v, conflictDescription: null }).status, 'contested');
    assertConsistent(v);
  });

  test('4. likely false: one credible source contradicts → LIKELY_FALSE with a mid-high %', async () => {
    const v = await verdictFor([src('theglobeandmail.com', 75, 'contradicts'), src('someblog.example', 40, 'contradicts')],
      { label: 'LIKELY_FALSE', confidence: 70 });
    assert.equal(v.label, 'LIKELY_FALSE');
    assert.ok(v.confidence! >= 62 && v.confidence! <= 81);
    assertConsistent(v);
  });

  test('4b. clearly false: Tier 1 sources disprove it → FALSE with HIGH confidence', async () => {
    const v = await verdictFor([reuters('contradicts'), ap('contradicts')], { label: 'FALSE', confidence: 95 });
    assert.equal(v.label, 'FALSE');
    assert.ok(v.confidence! >= 90, `FALSE at ${v.confidence}%`);
    assertConsistent(v);
  });

  test('5. unverifiable: no source takes a side → no verdict and no percentage', async () => {
    const llm = { complete: async () => { throw new Error('AI should not be called without decisive sources'); } };
    const r = await new FactCheckEngine(llm).verify({ claim, sources: [reuters('neutral'), bbc('unrelated')], modelId: 'test' });
    assert.equal(r.ok, 'insufficient');
    const unverifiable: VerificationResult = { status: 'unverifiable', requestId: 'r', claim, sources: [], processingMs: 0, reason: 'insufficient_sources' };
    assert.deepEqual(verdictDisplay(unverifiable), { label: 'UNVERIFIABLE', labelText: 'Unverifiable', confidence: null });
  });

  test('5b. the Kenya screenshot: one weak, loosely related source → UNVERIFIABLE, not "Likely False"', async () => {
    // researchsquare.com: credibility 40, relevance 25 → strength 10%
    const v = await verdictFor([src('researchsquare.com', 40, 'contradicts', 25)], { label: 'LIKELY_FALSE', confidence: 70 });
    assert.equal(v.label, 'UNVERIFIABLE');
    assert.equal(v.confidence, null);
    assert.ok(v.scoring!.checks.includes('evidence_too_weak:unverifiable'));
    assert.equal(v.shortSummary, 'The sources found are too weak or too loosely related to verify this claim.');
  });

  test('5c. the AI alone can never produce a verdict', async () => {
    const v = await verdictFor([src('someblog.example', 30, 'supports', 30)], { label: 'TRUE', confidence: 100 });
    assert.equal(v.label, 'UNVERIFIABLE');
  });

  test('6. the old "Mixed 82%" case: AI says MIXED but credible sources clearly agree', async () => {
    // Old engine: base 100, AI MIXED 55 → 0.4·55 + 0.6·100 = 82, label kept as MIXED.
    const sources = [reuters('supports'), ap('supports'), bbc('supports'), src('nytimes.com', 90, 'supports'),
      src('theglobeandmail.com', 75, 'contradicts')];
    const v = await verdictFor(sources, { label: 'MIXED', confidence: 55 });
    assert.notDeepEqual([v.label, v.confidence], ['MIXED', 82]);
    assert.equal(v.label, 'LIKELY_TRUE');
    assert.ok(v.scoring!.checks.includes('llm_mixed_without_credible_conflict:label_from_sources'));
    assert.notEqual(v.shortSummary, 'AI says MIXED');     // "evidence is conflicting" would contradict the label
    assert.equal(v.scoring!.llmSummary!.short, 'AI says MIXED');
    assertConsistent(v);
  });

  test('6b. a genuine conflict cannot be pushed above the MIXED band by the AI', async () => {
    const v = await verdictFor([reuters('supports'), ap('supports'), bbc('contradicts'), src('nytimes.com', 90, 'contradicts')],
      { label: 'TRUE', confidence: 100 });
    assert.equal(v.label, 'MIXED');
    assert.equal(v.confidence, bandFor('MIXED').max);
    assert.ok(v.scoring!.checks.includes('credible_sources_conflict:limited_to_mixed'));
  });

  test('7. AI contradicts clear evidence → sources decide, and the check is recorded', async () => {
    const v = await verdictFor([reuters('supports'), ap('supports')], { label: 'FALSE', confidence: 90 });
    assert.ok(v.scoring!.checks.includes('llm_direction_contradicts_evidence:use_sources_only'));
    assert.equal(v.label, 'TRUE');
    assertConsistent(v);
  });

  test('7b. AI says UNVERIFIABLE although strong sources took sides → sources decide', async () => {
    const v = await verdictFor([reuters('contradicts'), bbc('contradicts')], { label: 'UNVERIFIABLE', confidence: null });
    assert.ok(v.scoring!.checks.includes('llm_unverifiable_with_evidence:use_sources_only'));
    assert.equal(v.label, 'FALSE');
    assertConsistent(v);
  });
});

// ─────────────────────────────────────────────────────────────
// NO-SEARCH PATH, EXHAUSTIVE CHECK, API → FRONTEND
// ─────────────────────────────────────────────────────────────

describe('consistency everywhere', () => {
  test('no-search answers use the same bands, capped at 92%', () => {
    assert.deepEqual([finalizeDirectVerdict('FALSE', 99).label, finalizeDirectVerdict('FALSE', 99).confidence], ['FALSE', 92]);
    const mixed = finalizeDirectVerdict('MIXED', 85);
    assert.deepEqual([mixed.label, mixed.confidence], ['MIXED', 61]);
    assert.equal(finalizeDirectVerdict('UNVERIFIABLE', 40).confidence, null);
    assert.equal(finalizeDirectVerdict('TRUE', 30).label, 'UNVERIFIABLE');
  });

  test('label and % agree for every AI answer against every kind of evidence', async () => {
    const evidenceSets: RankedSource[][] = [
      [reuters('supports')],
      [reuters('supports'), bbc('contradicts')],
      [src('someblog.example', 40, 'supports'), src('other.example', 40, 'contradicts')],
      [src('someblog.example', 40, 'contradicts', 25)],
      [src('theglobeandmail.com', 75, 'supports'), reuters('contradicts'), bbc('contradicts')],
      [src('nature.com', 98, 'supports'), src('x.com', 30, 'contradicts'), src('youtube.com', 30, 'contradicts')],
    ];
    const labels: VerdictLabel[] = ['TRUE', 'LIKELY_TRUE', 'MIXED', 'LIKELY_FALSE', 'FALSE', 'UNVERIFIABLE'];
    for (const sources of evidenceSets) {
      for (const label of labels) {
        for (const confidence of [0, 30, 50, 70, 90, 100]) {
          assertConsistent(await verdictFor(sources, { label, confidence: label === 'UNVERIFIABLE' ? null : confidence }));
        }
      }
    }
    for (let c = 0; c <= 100; c++) {
      const e = assessEvidence([reuters('supports')]);
      const f = finalizeEvidenceVerdict({ llmLabel: 'TRUE', llmConfidence: c, evidence: e });
      assert.ok(isConsistent(f.label, f.confidence));
    }
  });

  test('8. the frontend shows exactly the backend\'s final label and %', async () => {
    const sources = [reuters('contradicts'), ap('contradicts')];
    const v = await verdictFor(sources, { label: 'FALSE', confidence: 94 });
    const result = verdictResult({ requestId: 'r', claim, sources, processingMs: 0, verdict: v, conflictDescription: null });
    const fromApi = JSON.parse(JSON.stringify(result)) as VerificationResult;   // as the API response does
    const shown = verdictDisplay(fromApi)!;
    assert.deepEqual([shown.label, shown.confidence], [v.label, v.confidence]);
    assert.equal(shown.labelText, 'False');
    assert.ok(shown.confidence! >= 82);
  });
});

describe('source card labels', () => {
  test('strength is shown as a plain-language label', () => {
    assert.equal(sourceWeightLabel(0.93), 'Strong evidence');      // Reuters, on-topic
    assert.equal(sourceWeightLabel(0.5), 'Moderate evidence');     // unlisted site, on-topic
    assert.equal(sourceWeightLabel(0.215), 'Limited evidence');    // 50% credibility × 43% relevance
  });
});
