/**
 * lib/config/ranking.ts
 *
 * Source ranking: four rule-based factors, each scored 0–100, combined as
 *
 *   final score = relevanceRecency × 0.35 + authority × 0.25
 *               + evidenceQuality × 0.25 + editorialTransparency × 0.15
 *
 * The ranking only decides which sources the evidence step reads first.
 * It is not a verdict and not a probability that the claim is true.
 * How each factor is scored: lib/source-ranking/factors.ts.
 */

/** The four weights. Must sum to 1 (checked at load time and in tests). */
export const RANKING_WEIGHTS = {
  relevanceRecency:      0.35,
  authority:             0.25,
  evidenceQuality:       0.25,
  editorialTransparency: 0.15,
} as const;

export type RankingFactorName = keyof typeof RANKING_WEIGHTS;

const weightTotal = Object.values(RANKING_WEIGHTS).reduce((a, b) => a + b, 0);
if (Math.abs(weightTotal - 1) > 1e-9) {
  throw new Error(`RANKING_WEIGHTS must sum to 1 (100%), got ${weightTotal}`);
}

/** Score used when a factor cannot be judged from the available information. */
export const NEUTRAL_SCORE = 50;

// ─────────────────────────────────────────────────────────────
// FACTOR 1 — RELEVANCE + RECENCY
// ─────────────────────────────────────────────────────────────

/**
 * keyword    = % of the claim's keywords found in the title + snippet (0–100)
 * semantic   = embedding similarity of claim and title + snippet, scaled 0–100 (SEMANTIC_RELEVANCE)
 * relevance  = keyword × 0.4 + semantic × 0.6, or keyword alone when no embedding is available
 * recency    = 0.5 ^ (age in days / half-life)                       (0–1)
 * combined   = relevance × ((1 − influence) + influence × recency)
 *
 * Recency is a multiplier, so a new but irrelevant source still scores low.
 * How much it matters depends on how time-sensitive the claim is.
 */

/**
 * Turns cosine similarity (text-embedding-3-small) into a 0–100 relevance score.
 * Measured on this model: unrelated text ≈ 0.0–0.1, same subject in different
 * words ≈ 0.5–0.7, a rewording of the claim ≈ 0.8. So similarity ≤ floor → 0,
 * ≥ ceiling → 100, linear in between.
 *
 * Similarity means "about the same thing", not "agrees": a source that
 * contradicts the claim is just as similar as one that supports it.
 */
export const SEMANTIC_RELEVANCE = {
  cosineFloor:   0.20,
  cosineCeiling: 0.70,
  /** Share of relevance taken from the semantic score; the rest is keyword coverage. */
  weight: 0.6,
} as const;
export const TIME_SENSITIVITY = {
  high:   { halfLifeDays: 14,   recencyInfluence: 0.6 },  // breaking news, "this week", current rates
  medium: { halfLifeDays: 365,  recencyInfluence: 0.3 },  // current entities, statistics, default
  low:    { halfLifeDays: 3650, recencyInfluence: 0.05 }, // stable, established facts
} as const;

/** Recency (0–1) used when a source has no publication date: neutral, not lowest. */
export const MISSING_DATE_RECENCY = 0.5;

/** Words that mark a claim as time-sensitive when the LangGraph router gave no category. */
export const TIME_SENSITIVE_WORDS = [
  'today', 'yesterday', 'tonight', 'this week', 'this month', 'this year',
  'last week', 'last night', 'now', 'currently', 'current', 'latest',
  'breaking', 'recently', 'newest',
];

// ─────────────────────────────────────────────────────────────
// FACTOR 2 — SOURCE AUTHORITY
// ─────────────────────────────────────────────────────────────

export const AUTHORITY = {
  /** Unlisted website with nothing else known: neither trusted nor distrusted. */
  unknownDomain: 50,
  /**
   * Unlisted government / university / intergovernmental site. A restricted
   * registry is a real ownership signal, so it starts a little above unknown —
   * but well below the registry's established sources, since the extension
   * alone says nothing about this page's reliability.
   */
  institutionalDomain: 60,
  /** Open platforms where anyone can publish (social media, blog hosts). */
  userGeneratedPlatform: 30,
  /** Registry sites rated as conspiracy or satire publishers (a reliability rating, not a political one). */
  unreliablePublisherPenalty: 40,

  /** Relevant expertise for the claim (each applies at most once). */
  expertiseBonus: 10,
} as const;

export const GOVERNMENT_SUFFIXES = ['.gov', '.mil', '.gc.ca', '.gouv.fr', '.bund.de', '.gov.uk', '.go.jp'];
/** Second-level labels under a 2-letter country code: gov.au, gob.mx, go.jp (abcnews.go.com does NOT match). */
export const GOVERNMENT_LABELS = ['gov', 'gob', 'gouv', 'govt', 'go'];
export const ACADEMIC_SUFFIXES = ['.edu'];
/** Second-level academic labels under a country code: ac.uk, edu.au, ac.jp. */
export const ACADEMIC_LABELS = ['ac', 'edu'];
export const USER_GENERATED_PLATFORMS = [
  'twitter.com', 'x.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'reddit.com',
  'threads.net', 'linkedin.com', 'youtube.com', 'quora.com',
  'medium.com', 'substack.com', 'wordpress.com', 'blogspot.com', 'tumblr.com',
];

// ─────────────────────────────────────────────────────────────
// FACTOR 3 — EVIDENCE QUALITY  (title + snippet only)
// ─────────────────────────────────────────────────────────────

/**
 * Starts neutral (a short snippet can't show everything on the page), then
 * moves for each KIND of evidence found — each counted once, so a snippet
 * full of numbers is not rewarded for quantity.
 */
export const EVIDENCE = {
  base: NEUTRAL_SCORE,
  /** Snippets shorter than this are too short to judge: stays neutral. */
  minChars: 80,
  /** The claim's own figure (e.g. "300,000") appears in the source. */
  matchingFigure: 20,
  /** Specific figures/dates in a snippet that is about the claim (≥ half its keywords). */
  specificFacts: 10,
  /** Clearly attributed: "according to", "data from", "said in a statement". */
  attribution: 10,
  /** Primary or checkable material: study, report, dataset, records, official statement. */
  checkableMaterial: 10,
  /** Reference to where it can be checked: [1], "source:", a link. */
  reference: 5,
  /** Direct quotation of 20+ characters. */
  directQuote: 5,
  /** Hearsay: "reportedly", "rumor", "unconfirmed", "went viral". */
  hearsay: -20,
  /** Opinion: "I think", "in my opinion". */
  opinion: -20,
} as const;

export const EVIDENCE_PATTERNS = {
  attribution:  ['according to', 'data from', 'figures from', 'reported by', 'said in a statement', 'statement from', 'announced'],
  checkable:    ['study', 'studies', 'report', 'survey', 'census', 'dataset', 'records', 'peer-reviewed', 'peer reviewed', 'journal', 'et al', 'doi', 'statistics', 'official'],
  reference:    ['[1]', '[2]', 'source:', 'sources:', 'http://', 'https://', 'see table', 'see figure'],
  hearsay:      ['reportedly', 'allegedly', 'rumor', 'rumour', 'unconfirmed', 'some say', 'people are saying', 'went viral'],
  opinion:      ['i think', 'i believe', 'in my opinion', 'opinion:', 'op-ed'],
} as const;

// ─────────────────────────────────────────────────────────────
// FACTOR 4 — EDITORIAL TRANSPARENCY
// ─────────────────────────────────────────────────────────────

/**
 * Starts neutral: a missing byline or policy in a snippet is "unknown", not "absent".
 * Only what can actually be observed moves the score.
 */
export const TRANSPARENCY = {
  base: NEUTRAL_SCORE,
  /** Registry: the publisher has a published editorial / corrections policy. */
  editorialPolicy: 15,
  /** Registry: peer-reviewed publisher (states its methods and review). */
  peerReviewed: 10,
  /** Responsible organisation identified: registry entry or institutional domain (primary sources count here). */
  identifiedOrganisation: 10,
  /** A named author or "By Name" byline. */
  namedAuthor: 10,
  /** Publication date given. */
  publicationDate: 5,
  /** Registry rates the publisher as conspiracy or satire. */
  unreliablePublisher: -30,
} as const;

// ─────────────────────────────────────────────────────────────
// RELATED REPORTS
// ─────────────────────────────────────────────────────────────

/** Two sources whose title + snippet words overlap at least this much (shared ÷ all distinct words) are flagged as the same underlying report. */
export const SAME_REPORT_SIMILARITY = 0.6;
