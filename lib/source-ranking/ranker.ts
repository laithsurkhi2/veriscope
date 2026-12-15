/**
 * lib/source-ranking/ranker.ts
 *
 * Orders the sources a search returned, so the evidence step reads the most
 * useful ones first. One rule-based method, used by both pipelines:
 *
 *   final score = relevanceRecency × 0.35 + authority × 0.25
 *               + evidenceQuality × 0.25 + editorialTransparency × 0.15
 *
 * (factors: factors.ts, weights: lib/config/ranking.ts). Highest first; exact
 * ties are broken by domain, then URL (alphabetical), so the same sources always
 * come out in the same order.
 *
 * Each ranked source also carries:
 *   relevanceScore   — relevance: keyword coverage blended with embedding similarity
 *                      when available (shown as "Relevance", used by the stance guard)
 *   credibilityScore — the authority factor (shown as "Credibility", used by the verdict)
 *   rankingFactors   — the four scores, final score, primary-source flag, and
 *                      sources that appear to repeat the same report
 *
 * Ranking never looks at whether a source supports or contradicts the claim,
 * and the score is not a verdict or a probability that the claim is true.
 */

import type { Source, RankedSource, SourceStance } from '../types/domain';
import { toConfidenceScore } from '../types/domain';
import type { ISourceRanker, IDomainAuthorityRegistry, DomainAuthorityRecord, RankingContext } from './types';
import { SAME_REPORT_SIMILARITY } from '../config/ranking';
import { domainCandidates, todayReferenceDate, type AuthorityLookup } from './factors';
import { scoreSource, type ScoredSource } from './scorer';
import { getUsefulnessModel, predictUsefulness, type ModelLoad } from './regression';
import type { SemanticScorer } from './embeddings';

// ─────────────────────────────────────────────────────────────
// RANKER IMPLEMENTATION
// ─────────────────────────────────────────────────────────────

export class SourceRanker implements ISourceRanker {
  constructor(
    private readonly registry: IDomainAuthorityRegistry,
    /** Override the trained model (tests). Defaults to model/usefulness-model.json. */
    private readonly modelOverride?: ModelLoad,
    /** Claim–source embedding similarity (embeddings.ts). Without it, relevance is keyword-only. */
    private readonly semanticScorer?: SemanticScorer,
  ) {}

  async rank(sources: Source[], context: RankingContext): Promise<RankedSource[]> {
    if (sources.length === 0) return [];

    // Authority records for every domain and its parent domains, in one lookup
    const domains = [...new Set(sources.map((s) => s.domain))];
    const authorityMap = await this.registry.getMany([...new Set(domains.flatMap(domainCandidates))]);

    const claimContext = { ...context, referenceDate: context.referenceDate ?? todayReferenceDate() };
    const model = this.modelOverride ?? getUsefulnessModel();
    const similarity = this.semanticScorer
      ? await this.semanticScorer(context.claimText, sources).catch(() => null)
      : null;

    // Four factors → rule-based score; then the regression model's usefulness prediction if available
    const scored = sources.map((source) => {
      const s = scoreSource(source, findAuthority(source.domain, authorityMap), claimContext, similarity?.get(source.url) ?? null);
      const regressionScore = model.usable ? predictUsefulness(model.model, s.factors.scores) : null;
      return { ...s, regressionScore, rankingScore: regressionScore ?? s.finalScore };
    });

    // Highest ranking score first; deterministic tie-break by domain, then URL
    scored.sort((a, b) =>
      (b.rankingScore - a.rankingScore) ||
      compareText(a.source.domain, b.source.domain) ||
      compareText(a.source.url, b.source.url),
    );

    const sameReport = groupSameReports(scored.map((s) => s.source));
    const includeExplanation = process.env['NODE_ENV'] !== 'production';

    const ranked: RankedSource[] = scored.map((s, index) => ({
      ...s.source,
      stance: inferStance(s.source, context.claimText),
      relevanceScore:   Math.round(s.factors.relevance ?? 50),
      credibilityScore: Math.round(s.factors.scores.authority),
      compositeScore:   toConfidenceScore(s.rankingScore),
      rankPosition:     index + 1,
      rankingFactors: {
        ...s.factors.scores,
        finalScore: s.finalScore,
        regressionScore: s.regressionScore,
        rankingScore: s.rankingScore,
        rankingMethod: s.regressionScore !== null ? 'linear-regression' : 'rule-based',
        modelVersion: s.regressionScore !== null && model.usable ? model.model.modelVersion : null,
        keywordRelevance: s.factors.keywordRelevance,
        semanticSimilarity: s.factors.semanticSimilarity,
        primarySource: s.factors.primarySource,
        sameReportAs: sameReport.get(s.source.url) ?? [],
        ...(includeExplanation ? { explanation: s.factors.explanation } : {}),
      },
    }));

    if (process.env['NODE_ENV'] === 'development') {
      logRanking(context.claimText, scored, model.usable ? `linear regression ${model.model.modelVersion}` : `rule-based fallback (${model.reason})`);
    }
    return ranked;
  }
}

/** Registry record for the domain itself, else its closest listed parent (pmc.ncbi.nlm.nih.gov → nih.gov). */
function findAuthority(domain: string, map: Map<string, DomainAuthorityRecord>): AuthorityLookup | null {
  const candidates = domainCandidates(domain);
  for (let i = 0; i < candidates.length; i++) {
    const record = map.get(candidates[i]!);
    if (record) return { record, match: i === 0 ? 'exact' : 'parent', matchedDomain: candidates[i]! };
  }
  return null;
}

/**
 * Sources on different sites whose title + snippet share most of their words
 * are probably the same underlying report (e.g. a syndicated wire story).
 * Flagged in rankingFactors.sameReportAs; with only snippets available this is
 * a hint, not proof of dependence or independence.
 */
function groupSameReports(sources: readonly Source[]): Map<string, string[]> {
  const words = sources.map((s) => new Set(`${s.title} ${s.snippet}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3)));
  const related = new Map<string, string[]>();
  for (let i = 0; i < sources.length; i++) {
    for (let j = i + 1; j < sources.length; j++) {
      if (sources[i]!.domain === sources[j]!.domain) continue;
      const a = words[i]!, b = words[j]!;
      // Jaccard: shared words ÷ all distinct words — near-copies score high, separate coverage of one event doesn't
      const shared = [...a].filter((w) => b.has(w)).length;
      const similarity = shared / Math.max(1, a.size + b.size - shared);
      if (similarity >= SAME_REPORT_SIMILARITY && Math.min(a.size, b.size) >= 8) {
        related.set(sources[i]!.url, [...(related.get(sources[i]!.url) ?? []), sources[j]!.url]);
        related.set(sources[j]!.url, [...(related.get(sources[j]!.url) ?? []), sources[i]!.url]);
      }
    }
  }
  return related;
}

/** Locale-independent string comparison, so ordering never depends on the server's locale. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Development only: a table showing why each source ranked where it did. */
function logRanking(claim: string, scored: readonly (ScoredSource & { regressionScore: number | null; rankingScore: number })[], method: string): void {
  const pad = (v: string | number, n: number) => String(v).slice(0, n).padEnd(n);
  const lines = scored.map((s, i) => {
    const f = s.factors.scores;
    return `${pad(i + 1, 3)}${pad(s.source.domain, 26)}${pad(s.source.publishedAt?.slice(0, 10) ?? '—', 11)}` +
      `${pad(f.relevanceRecency, 7)}${pad(f.authority, 7)}${pad(f.evidenceQuality, 7)}${pad(f.editorialTransparency, 7)}` +
      `${pad(s.finalScore, 8)}${pad(s.regressionScore ?? '—', 8)}→ ${s.rankingScore}\n` +
      `   ${s.source.title.slice(0, 90)}\n` + s.factors.explanation.map((e) => `     · ${e}`).join('\n');
  });
  console.log(`[ranking] "${claim}" — ${method}\n#  domain                    date       rel+rec auth   evid   transp  rules   regress ranked by\n${lines.join('\n')}`);
}

// ─────────────────────────────────────────────────────────────
// STANCE INFERENCE
// ─────────────────────────────────────────────────────────────

/**
 * Lightweight stance inference from snippet text.
 *
 * INTENTIONALLY CONSERVATIVE — only triggers on explicit, unambiguous phrases.
 * The LLM source analyser in lib/services/ai/sourceAnalyser.ts is the
 * authoritative stance engine for top-ranked sources. This heuristic only
 * sets the initial stance for sources that don't receive LLM analysis.
 *
 * Key design rule: words like "debunked", "fact check", "misinformation"
 * are intentionally excluded. They appear in BOTH conspiracy content AND
 * in articles that debunk conspiracy theories. "Moon landing hoax debunked"
 * SUPPORTS the moon landing being real — but naive keyword matching would
 * wrongly mark it as contradicting. So we only use unambiguous explicit phrases.
 */
function inferStance(source: Source, claimText: string): SourceStance {
  const snippetLower  = source.snippet.toLowerCase();
  const titleLower    = source.title.toLowerCase();
  const combined      = `${titleLower} ${snippetLower}`;
  const claimKeywords = extractKeywords(claimText);

  // If no claim keywords appear anywhere, source is unrelated to the claim
  const keywordsPresent = claimKeywords.some((kw) => combined.includes(kw));
  if (!keywordsPresent) return 'unrelated';

  // Only use phrase-level checks — single words are far too ambiguous.
  const hasContradiction = CONTRADICTION_PHRASES.some((p) => combined.includes(p));
  const hasSupport       = SUPPORT_PHRASES.some((p) => combined.includes(p));

  if (hasContradiction && !hasSupport) return 'contradicts';
  if (hasSupport && !hasContradiction) return 'supports';
  return 'neutral';
}

// Only explicit, unambiguous negation phrases that cannot appear in debunking articles.
// EXCLUDED intentionally: 'debunked', 'false', 'fact check', 'misinformation', 'misleading',
// 'disproved', 'disputed' — all appear frequently in articles defending the truth.
const CONTRADICTION_PHRASES = [
  'never happened',
  'did not happen',
  'did not occur',
  'never occurred',
  'never took place',
  'is completely fabricated',
  'is a hoax',
  'staged by',
  'faked by',
];

// Only explicit affirmation phrases that unambiguously support the claim.
const SUPPORT_PHRASES = [
  'officially confirmed',
  'has been confirmed by',
  'evidence confirms that',
  'scientists confirmed that',
  'proven to be true',
  'successfully completed',
  'verified by',
];

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3);
}
