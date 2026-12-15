/**
 * lib/source-ranking/factors.ts
 *
 * The four ranking factors, each scored 0–100 from the source's title,
 * snippet, URL and date, the claim, and the domain authority registry.
 * Pure and deterministic: no AI calls, no network, same input → same scores.
 * Rules and constants: lib/config/ranking.ts.
 *
 * Only a title and a ~500-character snippet are available for each source,
 * so evidence quality and transparency describe what that text shows — not
 * the whole article. Things the snippet can't show are scored neutral (50),
 * not treated as missing.
 *
 * None of the factors looks at whether the source supports or contradicts
 * the claim — a source that disproves a claim can rank first.
 */

import type { ClaimType, Source, SourceType } from '../types/domain';
import type { DomainAuthorityRecord } from './types';
import {
  ACADEMIC_LABELS, ACADEMIC_SUFFIXES, AUTHORITY, EVIDENCE, EVIDENCE_PATTERNS, GOVERNMENT_LABELS,
  GOVERNMENT_SUFFIXES, MISSING_DATE_RECENCY, NEUTRAL_SCORE, SEMANTIC_RELEVANCE, TIME_SENSITIVE_WORDS, TIME_SENSITIVITY,
  TRANSPARENCY, USER_GENERATED_PLATFORMS,
} from '../config/ranking';

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────

export type TimeSensitivity = keyof typeof TIME_SENSITIVITY;

/** The verificationType categories produced by the LangGraph "needs a web search?" step. */
export type VerificationCategory =
  | 'stable_knowledge' | 'time_sensitive' | 'recent_event' | 'current_entity'
  | 'statistic' | 'source_dependent' | 'ambiguous' | 'uncertain';

export interface RankingClaimContext {
  readonly claimText: string;
  readonly claimKeywords: readonly string[];
  readonly claimType?: ClaimType;
  readonly verificationType?: VerificationCategory | null;
  /** Names of organisations/people/places in the claim (first-party detection). */
  readonly claimEntities?: readonly string[];
  /** Day the scores are computed for (YYYY-MM-DD) — fixes recency for identical inputs. */
  readonly referenceDate: string;
}

/** Registry record for the domain itself, or its closest listed parent domain. */
export interface AuthorityLookup {
  readonly record: DomainAuthorityRecord;
  readonly match: 'exact' | 'parent';
  readonly matchedDomain: string;
}

export interface FactorScores {
  readonly relevanceRecency: number;
  readonly authority: number;
  readonly evidenceQuality: number;
  readonly editorialTransparency: number;
}

export interface FactorResult {
  readonly scores: FactorScores;
  /** Relevance on its own (0–100): keyword + semantic blend, or null when neither is available. */
  readonly relevance: number | null;
  /** Share of the claim's keywords found (0–100), or null when the claim has no keywords. */
  readonly keywordRelevance: number | null;
  /** Cosine similarity of claim and source embeddings (−1…1), or null when not computed. */
  readonly semanticSimilarity: number | null;
  /** Government, research or first-party source for this claim. */
  readonly primarySource: boolean;
  /** One short line per factor explaining its score. */
  readonly explanation: readonly string[];
}

// ─────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────

/** `semantic` is the claim–source cosine similarity from embeddings.ts, or null/omitted for keyword relevance only. */
export function computeFactors(source: Source, lookup: AuthorityLookup | null, context: RankingClaimContext, semantic: number | null = null): FactorResult {
  const kind = classifySource(source.domain, lookup);
  const firstParty = isFirstParty(source.domain, context.claimEntities);
  const rr = relevanceRecency(source, context, semantic);
  const auth = authority(lookup, kind, firstParty, context);
  const evidence = evidenceQuality(source, context, rr.relevance);
  const transparency = editorialTransparency(source, lookup, kind, firstParty);

  const primarySource = firstParty || kind.kind === 'government' || kind.kind === 'academic' ||
    (kind.kind === 'registry' && ['government', 'scientific_journal', 'official_statement'].includes(kind.type));

  return {
    scores: {
      relevanceRecency:      round2(rr.score),
      authority:             round2(auth.score),
      evidenceQuality:       round2(evidence.score),
      editorialTransparency: round2(transparency.score),
    },
    relevance: rr.relevance === null ? null : round2(rr.relevance),
    keywordRelevance: rr.keyword === null ? null : round2(rr.keyword),
    semanticSimilarity: semantic,
    primarySource,
    explanation: [rr.note, auth.note, evidence.note, transparency.note],
  };
}

/** Today's date (UTC, YYYY-MM-DD) — the default reference date for a request. */
export function todayReferenceDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Domain itself, then each parent down to two labels: a.b.c.d → [a.b.c.d, b.c.d, c.d]. */
export function domainCandidates(domain: string): string[] {
  const labels = domain.toLowerCase().replace(/^www\./, '').split('.').filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i <= labels.length - 2; i++) out.push(labels.slice(i).join('.'));
  return out;
}

/**
 * Share (0–1) of the claim's keyword tokens found in the source's title + snippet,
 * or null when the claim has no usable keywords. Words are compared by stem
 * ("vaccines" = "vaccination"), and longer words also match with one or two
 * typing errors ("goverment" = "government") — see wordsMatch.
 */
export function keywordCoverage(source: Pick<Source, 'title' | 'snippet'>, claimKeywords: readonly string[]): number | null {
  const claimTokens = new Set(claimKeywords.flatMap((kw) => [...tokenise(kw)]));
  if (claimTokens.size === 0) return null;
  const sourceTokens = tokenise(`${source.title} ${source.snippet}`);
  const found = [...claimTokens].filter((t) => sourceTokens.has(t) || [...sourceTokens].some((s) => sameWord(t, s)));
  return found.length / claimTokens.size;
}

/** Same word ignoring endings ("vaccines"/"vaccination") or with a small typo ("goverment"/"government", "vacine"/"vaccine"). */
export function sameWord(a: string, b: string): boolean {
  const sa = stem(a), sb = stem(b);
  return sa === sb || wordsMatch(a, b) || wordsMatch(sa, sb);
}

/** Semantic relevance (0–100) from cosine similarity, scaled by SEMANTIC_RELEVANCE. */
export function semanticRelevance(cosine: number): number {
  const { cosineFloor, cosineCeiling } = SEMANTIC_RELEVANCE;
  return clamp((cosine - cosineFloor) / (cosineCeiling - cosineFloor), 0, 1) * 100;
}

/**
 * Light stemmer: strips common English endings so word forms compare equal
 * (vaccines / vaccination / vaccinated → "vaccin"). Short words are left alone.
 */
export function stem(word: string): string {
  if (word.length <= 4) return word;
  for (const suffix of ['ations', 'ation', 'ating', 'ated', 'ates', 'ments', 'ment', 'ings', 'ing', 'ies', 'ied', 'es', 'ed', 'ly', 's']) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      const base = word.slice(0, -suffix.length);
      return suffix === 'ies' || suffix === 'ied' ? `${base}y` : base;
    }
  }
  return word;
}

/**
 * Typo-tolerant match: allowed edits grow with word length (≥6 letters: 1,
 * ≥9 letters: 2), and both must share the first letter, so short or unrelated
 * words ("price"/"prize", "fine"/"mine") never match.
 */
export function wordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  const allowed = shorter >= 9 ? 2 : shorter >= 6 ? 1 : 0;
  if (allowed === 0 || a[0] !== b[0] || Math.abs(a.length - b.length) > allowed) return false;
  return editDistance(a, b, allowed) <= allowed;
}

/** Damerau–Levenshtein distance (a swap of neighbours counts as one edit), stopping early above `max`. */
function editDistance(a: string, b: string, max: number): number {
  const rows = a.length + 1, cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i < rows; i++) {
    let rowMin = Infinity;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length]![b.length]!;
}

/**
 * Reuses the LangGraph router's classification when it exists; otherwise
 * looks for time words in the claim ("this week", "today"…).
 */
export function inferTimeSensitivity(
  context: Pick<RankingClaimContext, 'claimText' | 'verificationType'>,
): { level: TimeSensitivity; basis: string } {
  switch (context.verificationType) {
    case 'recent_event':
    case 'time_sensitive':
      return { level: 'high', basis: context.verificationType };
    case 'stable_knowledge':
      return { level: 'low', basis: 'stable_knowledge' };
    case 'current_entity':
    case 'statistic':
    case 'source_dependent':
    case 'ambiguous':
    case 'uncertain':
      return { level: 'medium', basis: context.verificationType };
  }
  const text = ` ${context.claimText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ')} `;
  const word = TIME_SENSITIVE_WORDS.find((w) => text.includes(` ${w} `));
  return word ? { level: 'high', basis: `"${word}" in claim` } : { level: 'medium', basis: 'default' };
}

// ─────────────────────────────────────────────────────────────
// FACTOR 1 — RELEVANCE + RECENCY
// ─────────────────────────────────────────────────────────────

function relevanceRecency(source: Source, context: RankingClaimContext, cosine: number | null) {
  const coverage = keywordCoverage(source, context.claimKeywords);
  const keyword = coverage === null ? null : coverage * 100;
  const semantic = cosine === null ? null : semanticRelevance(cosine);
  // Blend when both exist; otherwise whichever exists; neutral when neither
  const relevance = keyword !== null && semantic !== null
    ? keyword * (1 - SEMANTIC_RELEVANCE.weight) + semantic * SEMANTIC_RELEVANCE.weight
    : keyword ?? semantic ?? NEUTRAL_SCORE;
  const sensitivity = inferTimeSensitivity(context);
  const { halfLifeDays, recencyInfluence } = TIME_SENSITIVITY[sensitivity.level];

  const ageDays = sourceAgeDays(source.publishedAt, context.referenceDate);
  const recency = ageDays === null ? MISSING_DATE_RECENCY : Math.pow(0.5, ageDays / halfLifeDays);
  const adjustment = (1 - recencyInfluence) + recencyInfluence * recency;
  const score = relevance * adjustment;

  const age = ageDays === null ? 'no date (neutral recency)' : `${Math.round(ageDays)} days old`;
  return {
    score,
    relevance: keyword === null && semantic === null ? null : relevance,
    keyword,
    note: `relevance+recency ${round2(score)}: ${relevanceNote(keyword, semantic, cosine)}` +
      ` × ${round2(adjustment)} (${sensitivity.level} time-sensitivity — ${sensitivity.basis}; ${age})`,
  };
}

function relevanceNote(keyword: number | null, semantic: number | null, cosine: number | null): string {
  const kw = keyword === null ? 'no claim keywords' : `${Math.round(keyword)}% of claim keywords`;
  if (semantic === null) return keyword === null ? 'no claim keywords (neutral 50)' : kw;
  return `${kw}, semantic ${Math.round(semantic)} (cosine ${cosine})`;
}

function sourceAgeDays(publishedAt: string | null | undefined, referenceDate: string): number | null {
  if (!publishedAt) return null;
  const published = Date.parse(publishedAt);
  const reference = Date.parse(`${referenceDate}T23:59:59.999Z`);
  if (Number.isNaN(published) || Number.isNaN(reference)) return null;
  const days = (reference - published) / 86_400_000;
  return days < 0 ? null : days;  // future-dated → treat as undated
}

// ─────────────────────────────────────────────────────────────
// FACTOR 2 — SOURCE AUTHORITY
// ─────────────────────────────────────────────────────────────

type SourceKind =
  | { kind: 'registry'; type: SourceType }
  | { kind: 'government' | 'academic' | 'intergovernmental' | 'user-generated' | 'unknown' };

function classifySource(domain: string, lookup: AuthorityLookup | null): SourceKind {
  if (lookup) return { kind: 'registry', type: lookup.record.sourceType };
  const d = domain.toLowerCase().replace(/^www\./, '');
  const labels = d.split('.');
  const tld = labels[labels.length - 1] ?? '';
  const second = labels[labels.length - 2] ?? '';
  const countryCode = /^[a-z]{2}$/.test(tld);

  if (GOVERNMENT_SUFFIXES.some((s) => d.endsWith(s)) || (countryCode && GOVERNMENT_LABELS.includes(second))) return { kind: 'government' };
  if (ACADEMIC_SUFFIXES.some((s) => d.endsWith(s)) || (countryCode && ACADEMIC_LABELS.includes(second))) return { kind: 'academic' };
  if (tld === 'int') return { kind: 'intergovernmental' };
  if (USER_GENERATED_PLATFORMS.some((p) => d === p || d.endsWith(`.${p}`))) return { kind: 'user-generated' };
  return { kind: 'unknown' };
}

function authority(lookup: AuthorityLookup | null, kind: SourceKind, firstParty: boolean, context: RankingClaimContext) {
  let score: number;
  let basis: string;

  if (lookup) {
    score = lookup.record.authorityScore as number;
    basis = lookup.match === 'exact' ? `registry ${lookup.matchedDomain}` : `registry parent ${lookup.matchedDomain}`;
    if (lookup.record.ratingSource) basis += ` — ${lookup.record.ratingSource}`;
    // Reliability ratings only — political leaning is never penalised or rewarded
    if (lookup.record.biasRating === 'conspiracy' || lookup.record.biasRating === 'satire') {
      score -= AUTHORITY.unreliablePublisherPenalty;
      basis += `, rated ${lookup.record.biasRating}`;
    }
  } else if (kind.kind === 'government' || kind.kind === 'academic' || kind.kind === 'intergovernmental') {
    score = AUTHORITY.institutionalDomain;
    basis = `unlisted ${kind.kind} site`;
  } else if (kind.kind === 'user-generated') {
    score = AUTHORITY.userGeneratedPlatform;
    basis = 'open publishing platform';
  } else {
    score = AUTHORITY.unknownDomain;
    basis = 'unlisted site (neutral)';
  }

  // Relevant expertise for this claim — one bonus at most
  const type = kind.kind === 'registry' ? kind.type : null;
  const official = type === 'government' || type === 'official_statement' || kind.kind === 'government' || kind.kind === 'intergovernmental';
  const research = type === 'scientific_journal' || kind.kind === 'academic';
  const sensitivity = inferTimeSensitivity(context).level;
  const expertise =
    firstParty ? 'first-party source for an organisation in the claim' :
    context.claimType === 'statistical' && (official || research) ? 'official/research source for a statistical claim' :
    sensitivity === 'high' && type === 'news_outlet' ? 'news outlet for a time-sensitive claim' :
    null;
  if (expertise) score += AUTHORITY.expertiseBonus;

  score = clamp(score, 0, 100);
  return { score, note: `authority ${round2(score)}: ${basis}${expertise ? ` + ${AUTHORITY.expertiseBonus} (${expertise})` : ''}` };
}

/** bankofcanada.ca for a claim naming the "Bank of Canada". */
function isFirstParty(domain: string, entities: readonly string[] | undefined): boolean {
  if (!entities || entities.length === 0) return false;
  const labels = domain.toLowerCase().replace(/^www\./, '').split('.');
  const name = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
  if (!name || name.length < 4) return false;
  return entities.some((e) => e.toLowerCase().replace(/[^a-z0-9]/g, '') === name);
}

// ─────────────────────────────────────────────────────────────
// FACTOR 3 — EVIDENCE QUALITY
// ─────────────────────────────────────────────────────────────

function evidenceQuality(source: Source, context: RankingClaimContext, relevance: number | null) {
  if (source.snippet.trim().length < EVIDENCE.minChars) {
    return { score: NEUTRAL_SCORE, note: 'evidence 50: snippet too short to judge (neutral)' };
  }
  const original = `${source.title} ${source.snippet}`;
  const text = original.toLowerCase();
  const found: string[] = [];
  let score: number = EVIDENCE.base;
  const has = (list: readonly string[]) => list.some((p) => phraseRegex(p).test(text));

  // Numbers only count when they connect to the claim — not for their quantity
  const claimFigures = figures(context.claimText);
  const sourceFigures = figures(original);
  if (claimFigures.some((f) => sourceFigures.includes(f))) {
    score += EVIDENCE.matchingFigure; found.push("claim's figure");
  } else if (sourceFigures.length > 0 && (relevance ?? 0) >= 50) {
    score += EVIDENCE.specificFacts; found.push('specific figures on-topic');
  }
  if (has(EVIDENCE_PATTERNS.attribution)) { score += EVIDENCE.attribution; found.push('attribution'); }
  if (has(EVIDENCE_PATTERNS.checkable)) { score += EVIDENCE.checkableMaterial; found.push('checkable material'); }
  if (has(EVIDENCE_PATTERNS.reference)) { score += EVIDENCE.reference; found.push('reference'); }
  if (/["“][^"”]{20,}["”]/.test(original)) { score += EVIDENCE.directQuote; found.push('direct quote'); }
  if (has(EVIDENCE_PATTERNS.hearsay)) { score += EVIDENCE.hearsay; found.push('hearsay (−)'); }
  if (has(EVIDENCE_PATTERNS.opinion)) { score += EVIDENCE.opinion; found.push('opinion (−)'); }

  score = clamp(score, 0, 100);
  return { score, note: `evidence ${round2(score)}: ${found.length ? found.join(', ') : 'no evidence signals in snippet (neutral)'}` };
}

/** Normalised figures in a text: "300,000" → "300000", "20.8" stays. Years and 1-digit numbers skipped. */
function figures(text: string): string[] {
  return [...new Set((text.match(/\d[\d,]*(\.\d+)?/g) ?? [])
    .map((f) => f.replace(/,/g, ''))
    .filter((f) => f.length >= 2 && !/^(19|20)\d{2}$/.test(f)))];
}

// ─────────────────────────────────────────────────────────────
// FACTOR 4 — EDITORIAL TRANSPARENCY
// ─────────────────────────────────────────────────────────────

function editorialTransparency(source: Source, lookup: AuthorityLookup | null, kind: SourceKind, firstParty: boolean) {
  let score: number = TRANSPARENCY.base;
  const found: string[] = [];

  if (lookup?.record.hasEditorialPolicy) { score += TRANSPARENCY.editorialPolicy; found.push('editorial policy'); }
  if (lookup?.record.isPeerReviewed) { score += TRANSPARENCY.peerReviewed; found.push('peer review'); }
  // Primary sources (government, universities, the organisation itself) don't need a newsroom policy
  if (lookup || firstParty || ['government', 'academic', 'intergovernmental'].includes(kind.kind)) {
    score += TRANSPARENCY.identifiedOrganisation; found.push('identified organisation');
  }
  if (source.authors.length > 0 || /\b[Bb]y [A-Z][a-z]+ [A-Z][a-z]+/.test(`${source.title} ${source.snippet}`)) {
    score += TRANSPARENCY.namedAuthor; found.push('named author');
  }
  if (source.publishedAt) { score += TRANSPARENCY.publicationDate; found.push('dated'); }
  const rating = lookup?.record.biasRating;
  if (rating === 'conspiracy' || rating === 'satire') { score += TRANSPARENCY.unreliablePublisher; found.push(`rated ${rating} (−)`); }

  score = clamp(score, 0, 100);
  return { score, note: `transparency ${round2(score)}: ${found.length ? found.join(', ') : 'nothing observable in snippet (neutral)'}` };
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

const phraseCache = new Map<string, RegExp>();

/** Whole-word match (plural "s" allowed): "report" matches "reports", not "reportedly". */
function phraseRegex(phrase: string): RegExp {
  let re = phraseCache.get(phrase);
  if (!re) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const start = /^[a-z0-9]/.test(phrase) ? '(?:^|[^a-z0-9])' : '';
    const end = /[a-z0-9]$/.test(phrase) ? 's?(?:[^a-z0-9]|$)' : '';
    re = new RegExp(start + escaped + end);
    phraseCache.set(phrase, re);
  }
  return re;
}

function tokenise(text: string): Set<string> {
  return new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((t) => t.length > 2));
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
