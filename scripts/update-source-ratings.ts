/**
 * Refresh lib/agents/shared/sourceRatings.wikipedia.json from Wikipedia's
 * "Reliable sources/Perennial sources" list.
 *
 *   npm run ratings:update
 *
 * Source: https://en.wikipedia.org/wiki/Wikipedia:Reliable_sources/Perennial_sources
 * Licence: CC BY-SA 4.0. The ratings are Wikipedia editors' consensus about
 * using each outlet as a source on Wikipedia, not a TRUTH.AI judgement.
 *
 * Each row's status becomes an authority score:
 *   generally reliable → 80 · no consensus → 55 · generally unreliable → 30 · deprecated → 10
 * When a domain has several rows, the outlet's main row wins (e.g. "The Guardian"
 * over "The Guardian blogs", "Fox News" over "Fox News (politics and science)");
 * if there is no clear main row, the most cautious status wins.
 * Topic-specific ratings are kept in the file for transparency.
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://en.wikipedia.org/w/index.php?title=Wikipedia:Reliable_sources/Perennial_sources';
const OUT = join(__dirname, '..', 'lib/agents/shared/sourceRatings.wikipedia.json');

export const STATUS_SCORES = { gr: 80, nc: 55, m: 55, gu: 30, d: 10, b: 0 } as const;
type Status = keyof typeof STATUS_SCORES;
const STATUS_LABEL: Record<Status, string> = {
  gr: 'generally reliable', nc: 'no consensus', m: 'marginally reliable',
  gu: 'generally unreliable', d: 'deprecated', b: 'blacklisted',
};
const CAUTION: Status[] = ['b', 'd', 'gu', 'm', 'nc', 'gr'];   // most cautious first

interface Row { name: string; status: Status; topic: string | null; domains: string[] }

export function parseRows(wikitext: string): Row[] {
  const rows: Row[] = [];
  for (const chunk of wikitext.split(/\n\|- class="s-/).slice(1)) {
    const id = chunk.match(/^[a-z]+" id="([^"]+)"/)?.[1];
    const status = chunk.match(/\{\{WP:RSPSTATUS\|([a-z]+)/)?.[1] as Status | undefined;
    const uses = chunk.match(/\{\{WP:RSPUSES\|([^}]*)\}\}/)?.[1];
    if (!id || !status || !(status in STATUS_SCORES) || !uses) continue;
    const domains = uses.split('|').map((d) => d.trim().toLowerCase().replace(/^www\./, ''))
      .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d));            // plain domains only (skip paths)
    if (domains.length === 0) continue;
    const topic = id.match(/\(([^)]+)\)\s*$/)?.[1] ?? null;
    rows.push({ name: id.replace(/\s*\([^)]*\)\s*$/, ''), status, topic, domains });
  }
  return rows;
}

export function buildRatings(rows: Row[]) {
  const byDomain = new Map<string, Row[]>();
  for (const r of rows) for (const d of r.domains) byDomain.set(d, [...(byDomain.get(d) ?? []), r]);

  const ratings: Record<string, { name: string; status: string; score: number; topics?: Record<string, string> }> = {};
  for (const [domain, list] of [...byDomain].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // The outlet's main row: its name starts every other row's name
    // ("The Guardian" vs "The Guardian blogs", "Bloomberg" vs "Bloomberg profiles")
    const general = list.filter((r) => r.topic === null);
    const main = [...general].sort((a, b) => a.name.length - b.name.length)
      .find((r) => list.every((o) => o.name.toLowerCase().startsWith(r.name.toLowerCase())));
    const pool = general.length > 0 ? general : list;
    const chosen = main ?? [...pool].sort((a, b) => CAUTION.indexOf(a.status) - CAUTION.indexOf(b.status))[0]!;
    const topics = Object.fromEntries(list.filter((r) => r.topic).map((r) => [r.topic!, STATUS_LABEL[r.status]]));
    ratings[domain] = {
      name: chosen.name, status: STATUS_LABEL[chosen.status], score: STATUS_SCORES[chosen.status],
      ...(Object.keys(topics).length ? { topics } : {}),
    };
  }
  return ratings;
}

async function main() {
  let wikitext = '';
  for (let i = 1; i <= 12; i++) {
    const res = await fetch(`${BASE}/${i}&action=raw`, { headers: { 'User-Agent': 'TRUTH.AI ratings import' } });
    if (!res.ok) break;                                       // sub-pages are numbered 1..N
    const text = await res.text();
    if (!text.includes('RSPSTATUS')) break;
    wikitext += '\n' + text;
  }
  const rows = parseRows(wikitext);
  if (rows.length < 100) throw new Error(`Only ${rows.length} rows parsed — the page format may have changed; not overwriting.`);
  const ratings = buildRatings(rows);
  writeFileSync(OUT, JSON.stringify({
    source: 'https://en.wikipedia.org/wiki/Wikipedia:Reliable_sources/Perennial_sources',
    licence: 'CC BY-SA 4.0 — ratings by Wikipedia editors; attribution required',
    meaning: 'Consensus on using each outlet as a source on Wikipedia. Not a TRUTH.AI judgement.',
    scoreMapping: Object.fromEntries(Object.entries(STATUS_SCORES).map(([k, v]) => [STATUS_LABEL[k as Status], v])),
    fetchedAt: new Date().toISOString().slice(0, 10),
    domainCount: Object.keys(ratings).length,
    ratings,
  }, null, 2) + '\n');
  const counts = Object.values(ratings).reduce<Record<string, number>>((c, r) => ({ ...c, [r.status]: (c[r.status] ?? 0) + 1 }), {});
  console.log(`Parsed ${rows.length} rows → ${Object.keys(ratings).length} domains`, counts);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
