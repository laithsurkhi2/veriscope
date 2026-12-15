/**
 * Ranks the SAME live search results twice — keyword relevance only, then with
 * embedding (semantic) relevance — to show what embeddings change.
 *
 *   npm run compare:ranking -- "Coffee increases the risk of heart disease."
 *
 * Uses the real claim-analysis step (OpenRouter) for keywords, one Tavily search,
 * and one embeddings request. Writes ml/reports/ranking-comparison-<slug>.json.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const ROOT = join(__dirname, '..');

function loadEnv(): void {
  const file = join(ROOT, '.env.local');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, '');
  }
}

async function main(): Promise<number> {
  const claim = process.argv.slice(2).join(' ').trim();
  if (!claim) { console.error('Usage: npm run compare:ranking -- "<claim>"'); return 2; }
  loadEnv();

  const { analyzeClaim } = await import('../lib/agents/langgraph/nodes');
  const { TavilySearchProvider } = await import('../lib/services/search/tavily');
  const { SourceRanker } = await import('../lib/source-ranking/ranker');
  const { semanticSimilarities } = await import('../lib/source-ranking/embeddings');
  const { InMemoryDomainAuthorityRegistry } = await import('../lib/agents/shared/domainAuthorityRegistry');
  const { LOW_CREDIBILITY_DOMAINS } = await import('../lib/config/pipeline');
  const { toISODateString } = await import('../lib/types/domain');

  const analysis = await analyzeClaim({ originalInput: claim } as Parameters<typeof analyzeClaim>[0]);
  const normalized = analysis.normalizedClaim ?? claim;
  const keywords = analysis.keywords ?? [];
  console.log(`Claim: ${claim}\nChecked as: ${normalized}\nKeywords: ${keywords.join(', ')}\n`);

  const search = await new TavilySearchProvider().search({
    id: randomUUID(), text: normalized, type: 'factual',
    options: { maxResults: 10, language: 'en', allowedDomains: [], blockedDomains: LOW_CREDIBILITY_DOMAINS, recencyBias: 'none' },
  });
  if (!search.ok) { console.error('Search failed'); return 1; }
  const now = toISODateString(new Date().toISOString());
  const sources = search.results.map((r) => ({
    id: randomUUID(), url: r.url, domain: r.domain, title: r.title, snippet: r.snippet,
    publishedAt: r.publishedAt ?? undefined, fetchedAt: now, type: 'unknown' as const, language: 'en', authors: [],
  }));

  const context = { claimText: normalized, claimKeywords: keywords, claimType: analysis.claimType, claimEntities: (analysis.entities ?? []).map((e) => e.text) };
  const registry = new InMemoryDomainAuthorityRegistry();
  const keywordOnly = await new SourceRanker(registry).rank(sources, context);
  const semantic = await new SourceRanker(registry, undefined, semanticSimilarities).rank(sources, context);

  const rows = semantic.map((s) => {
    const k = keywordOnly.find((x) => x.url === s.url)!;
    return {
      domain: s.domain, title: s.title.slice(0, 80), url: s.url,
      keywordRelevance: s.rankingFactors.keywordRelevance, cosine: s.rankingFactors.semanticSimilarity,
      relevanceBefore: k.relevanceScore, relevanceAfter: s.relevanceScore,
      rankBefore: k.rankPosition, rankAfter: s.rankPosition,
      scoreBefore: k.compositeScore, scoreAfter: s.compositeScore,
    };
  });
  console.table(rows.map(({ url: _url, ...r }) => r));

  const dir = join(ROOT, 'ml/reports');
  mkdirSync(dir, { recursive: true });
  const slug = normalized.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/-$/, '');
  const out = join(dir, `ranking-comparison-${slug}.json`);
  writeFileSync(out, JSON.stringify({ claim, normalized, keywords, ranAt: new Date().toISOString(), rows }, null, 2));
  console.log(`\nSaved ${out}`);
  return 0;
}

main().then((code) => process.exit(code), (e) => { console.error(e); process.exit(1); });
