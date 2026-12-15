/**
 * Evaluate the REAL claim-verification pipeline against the claim dataset.
 *
 *   npm run eval:claims                         # dry run: validate the cases, no API calls
 *   npm run eval:claims -- --live               # run every case through the live pipeline (uses API credits)
 *   npm run eval:claims -- --live --case CV-012 # one case
 *   npm run eval:claims -- --live --file ml/data/external/my_claims.jsonl
 *   EMBEDDINGS=off npm run eval:claims -- --live --tag no-embeddings   # keyword-only ranking, for comparison
 *
 * Live runs use Tavily + OpenRouter (OPENROUTER_MODEL, default GPT-4o-mini) with the keys in .env.local,
 * so results depend on what the web returns that day. Expected verdicts are
 * only used to SCORE the output — never as model inputs.
 * Results are written to ml/reports/claim-eval-<timestamp>.{json,md}.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

type Label = 'TRUE' | 'LIKELY_TRUE' | 'MIXED' | 'LIKELY_FALSE' | 'FALSE' | 'UNVERIFIABLE';
interface ClaimCase {
  case_id: string; claim: string; expected_verdict: Label; also_acceptable?: Label[];
  expected_confidence_range_min: number | null; expected_confidence_range_max: number | null;
  category: string; topic?: string; data_origin: string; time_sensitive?: boolean; last_verified_at: string;
  difficulty?: string; features?: string[];
}

const ROOT = join(__dirname, '..');
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

function loadEnv(): void {
  const file = join(ROOT, '.env.local');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, '');
  }
}

async function main(): Promise<number> {
  const file = value('--file') ?? join(ROOT, 'ml/data/claims/claim_verification_cases.jsonl');
  let cases: ClaimCase[] = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const only = value('--case');
  if (only) cases = cases.filter((c) => c.case_id === only);
  console.log(`${cases.length} case(s) from ${file}`);

  if (!flag('--live')) {
    console.log('Dry run — no API calls. Add --live to run the cases through the real pipeline (uses Tavily + OpenRouter credits).');
    console.log('Validate the file itself with: npm run ml:validate -- claims ' + file);
    return 0;
  }

  loadEnv();
  for (const k of ['OPENROUTER_API_KEY', 'TAVILY_API_KEY']) {
    if (!process.env[k]) { console.error(`${k} is not set (.env.local) — cannot run live.`); return 2; }
  }
  const { runLangGraphVerificationPipeline } = await import('../lib/agents/langgraph/pipeline');
  const { OPENROUTER, EMBEDDINGS } = await import('../lib/config/ai');
  const setup = { model: OPENROUTER.model, embeddings: EMBEDDINGS.enabled ? EMBEDDINGS.model : 'off' };
  console.log(`Model ${setup.model} · embeddings ${setup.embeddings}`);

  const results: Record<string, unknown>[] = [];
  const concurrency = Number(value('--concurrency') ?? 3);
  let next = 0;
  const worker = async () => {
    while (next < cases.length) {
      const c = cases[next++]!;
      const started = Date.now();
      let row: Record<string, unknown>;
      try {
        const r = await runLangGraphVerificationPipeline({ requestId: randomUUID(), rawInput: c.claim, inputType: 'text' });
        const label: Label = r.status === 'unverifiable' || r.status === 'error' ? 'UNVERIFIABLE' : r.verdict.label;
        const confidence = r.status === 'verified' || r.status === 'contested' ? r.verdict.confidence : null;
        const accepted = [c.expected_verdict, ...(c.also_acceptable ?? [])];
        const labelOk = accepted.includes(label);
        const rangeOk = label === 'UNVERIFIABLE' ? confidence === null
          : confidence !== null && c.expected_confidence_range_min !== null && c.expected_confidence_range_max !== null &&
            confidence >= c.expected_confidence_range_min && confidence <= c.expected_confidence_range_max;
        const scoring = r.status === 'verified' || r.status === 'contested' ? r.verdict.scoring : undefined;
        row = {
          case_id: c.case_id, category: c.category, topic: c.topic, claim: c.claim, expected: accepted.join('/'),
          expected_verdict: c.expected_verdict, difficulty: c.difficulty, features: c.features ?? [],
          got: label, confidence, status: r.status, labelOk, rangeOk, pass: labelOk && rangeOk,
          sources: r.sources.length,
          aggregateUsefulness: scoring?.aggregateUsefulness ?? null, evidenceScore: scoring?.evidenceScore ?? null,
          sourceBasedScore: scoring?.sourceBasedScore ?? null, llmConfidence: scoring?.llmConfidence ?? null,
          checks: scoring?.checks ?? [], error: r.status === 'error' ? r.error.message : undefined,
          summary: 'verdict' in r ? r.verdict.shortSummary : undefined,
          longSummary: 'verdict' in r ? r.verdict.longSummary : undefined,
          parts: 'verdict' in r ? r.verdict.parts : undefined,
          claimParts: r.claim.parts,
          keySources: r.sources.filter((s) => s.stance === 'supports' || s.stance === 'contradicts').slice(0, 4)
            .map((s) => ({ domain: s.domain, stance: s.stance, credibility: s.credibilityScore, relevance: s.relevanceScore, excerpt: s.evidenceExcerpt })),
          seconds: Math.round((Date.now() - started) / 100) / 10,
        };
      } catch (e) {
        row = { case_id: c.case_id, category: c.category, claim: c.claim, expected: c.expected_verdict, expected_verdict: c.expected_verdict,
          difficulty: c.difficulty, features: c.features ?? [], status: 'error', pass: false, error: String(e) };
      }
      results.push(row);
      console.log(`${row['pass'] ? 'PASS' : 'MISS'} ${c.case_id} [${c.category}] expected ${row['expected']} → got ${row['got']} ${row['confidence'] ?? ''}${row['confidence'] != null ? '%' : ''}${row['error'] ? ` (${row['error']})` : ''}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, cases.length) }, worker));
  results.sort((a, b) => String(a['case_id']).localeCompare(String(b['case_id'])));

  const passed = results.filter((r) => r['pass']).length;
  const labelOnly = results.filter((r) => r['labelOk']).length;
  const byCategory = new Map<string, { n: number; pass: number }>();
  for (const r of results) {
    const k = String(r['category']);
    const e = byCategory.get(k) ?? { n: 0, pass: 0 };
    e.n++; if (r['pass']) e.pass++;
    byCategory.set(k, e);
  }

  const tag = value('--tag');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + (tag ? `-${tag.replace(/[^a-z0-9-]/gi, '')}` : '');
  const dir = join(ROOT, 'ml/reports');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `claim-eval-${stamp}.json`), JSON.stringify({ ranAt: new Date().toISOString(), file, ...setup, results }, null, 2));
  const md = [
    `# Live claim-verification evaluation — ${new Date().toISOString()}`,
    '', `Dataset: \`${file.replace(ROOT + '/', '')}\` · ${results.length} cases · live Tavily search + ${setup.model} · embeddings: ${setup.embeddings}.`,
    `Results depend on what the web returned at run time; expected answers for time-sensitive cases are only valid as of their last_verified_at date.`,
    '', `**Label and confidence range correct: ${passed}/${results.length}** · label correct (ignoring range): ${labelOnly}/${results.length}`,
    '', '| Category | Pass |', '|---|---|',
    ...[...byCategory].map(([k, v]) => `| ${k} | ${v.pass}/${v.n} |`),
    '', '| Case | Category | Expected | Got | Conf. | Usefulness agg. | Evidence | Source-based | AI | Pass |', '|---|---|---|---|---|---|---|---|---|---|',
    ...results.map((r) => `| ${r['case_id']} | ${r['category']} | ${r['expected']} | ${r['got'] ?? 'error'} | ${r['confidence'] ?? '—'} | ${fmt(r['aggregateUsefulness'])} | ${fmt(r['evidenceScore'])} | ${fmt(r['sourceBasedScore'])} | ${r['llmConfidence'] ?? '—'} | ${r['pass'] ? '✓' : '✗'} |`),
    '',
  ].join('\n');
  writeFileSync(join(dir, `claim-eval-${stamp}.md`), md);
  console.log(`\n${passed}/${results.length} passed (label + range); ${labelOnly}/${results.length} with the right label. Report: ml/reports/claim-eval-${stamp}.md`);
  return 0;
}

function fmt(v: unknown): string {
  return typeof v === 'number' ? String(Math.round(v * 10) / 10) : '—';
}

main().then((code) => process.exit(code), (e) => { console.error(e); process.exit(1); });
