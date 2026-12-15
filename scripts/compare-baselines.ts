/**
 * Puts the same test claims to other systems, so their answers can be scored
 * exactly like TRUTH.AI's (ml/claim_metrics.py).
 *
 *   npm run compare:baselines -- --model openai/gpt-4o-mini --tag gpt4omini-alone
 *   npm run compare:baselines -- --model perplexity/sonar --tag perplexity-sonar
 *
 * Each model gets only the claim and the six labels; the expected answers are
 * used afterwards, for scoring. Writes ml/reports/baseline-<tag>.json.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');
const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const LABELS = ['TRUE', 'LIKELY_TRUE', 'MIXED', 'LIKELY_FALSE', 'FALSE', 'UNVERIFIABLE'];
const PROMPT = `You are a fact-checker. Judge the claim and answer with ONE label:
TRUE, LIKELY_TRUE, MIXED (partly true / true and false parts), LIKELY_FALSE, FALSE, or UNVERIFIABLE (cannot currently be known or proven either way).
Return ONLY JSON: {"label": "<label>", "confidence": <0-100>, "reason": "<one sentence>"}`;

for (const line of existsSync(join(ROOT, '.env.local')) ? readFileSync(join(ROOT, '.env.local'), 'utf8').split('\n') : []) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!;
}

async function ask(model: string, claim: string): Promise<{ label: string; confidence: number | null; reason: string }> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env['OPENROUTER_API_KEY']}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0, max_tokens: 400, messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: `Claim: "${claim}"` }] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = ((await res.json()) as { choices: { message: { content: string } }[] }).choices[0]!.message.content;
  const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { label?: string; confidence?: number; reason?: string };
  const label = String(json.label ?? '').toUpperCase().replace(/\s+/g, '_');
  if (!LABELS.includes(label)) throw new Error(`bad label ${json.label}`);
  return { label, confidence: typeof json.confidence === 'number' ? json.confidence : null, reason: json.reason ?? '' };
}

async function main(): Promise<number> {
  const model = value('--model'), tag = value('--tag');
  if (!model || !tag) { console.error('Usage: --model <openrouter model> --tag <name>'); return 2; }
  const file = value('--file') ?? join(ROOT, 'ml/data/claims/eval_set_ran.jsonl');
  const cases = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const results: Record<string, unknown>[] = [];
  let next = 0;
  const worker = async () => {
    while (next < cases.length) {
      const c = cases[next++];
      const accepted = [c.expected_verdict, ...(c.also_acceptable ?? [])];
      const base = { case_id: c.case_id, claim: c.claim, category: c.category, features: c.features ?? [], expected_verdict: c.expected_verdict, expected: accepted.join('/') };
      try {
        const r = await ask(model, c.claim);
        results.push({ ...base, got: r.label, confidence: r.confidence, summary: r.reason, status: 'verified', labelOk: accepted.includes(r.label) });
      } catch (e) {
        results.push({ ...base, status: 'error', error: String(e) });
      }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  results.sort((a, b) => String(a['case_id']).localeCompare(String(b['case_id'])));
  const out = join(ROOT, `ml/reports/baseline-${tag}.json`);
  writeFileSync(out, JSON.stringify({ ranAt: new Date().toISOString(), model, embeddings: 'n/a', results }, null, 1));
  console.log(`${results.filter((r) => r['labelOk']).length}/${results.length} accepted label · ${results.filter((r) => r['status'] === 'error').length} errors · ${out}`);
  return 0;
}

main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
