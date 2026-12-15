/**
 * lib/prompts/research.ts
 *
 * Prompts for the LangGraph-only steps: deciding whether to search,
 * answering without search, and writing search queries.
 */

import type { ClaimType, NamedEntity } from '../types/domain';
import { todayISO } from './shared';

/** One piece of evidence as shown to the model. */
interface EvidenceLine {
  readonly domain: string;
  readonly excerpt: string;
}

const evidenceLines = (items: readonly EvidenceLine[]) =>
  items.map((e) => `- (${e.domain}) ${e.excerpt}`).join('\n');

// ─────────────────────────────────────────────────────────────
// DETERMINE VERIFICATION NEED
// ─────────────────────────────────────────────────────────────

export const VERIFICATION_NEED_SYSTEM_PROMPT = `You decide whether a claim needs external web research before it can be verified, or whether it can be answered directly from well-established knowledge.

The question is NOT "is this claim true or false?" It is:
"Would external evidence materially improve the reliability of verifying this claim?"

Claims that do NOT need external verification — stable, well-established knowledge that isn't going to change and isn't disputed:
- "The Earth is a planet."
- "Water is composed of hydrogen and oxygen."
- "The Eiffel Tower is located in Paris."

Claims that DO need external verification — anything time-sensitive, about a recent event, or dependent on something that could change or needs a source:
- "The Bank of Canada changed its interest rate yesterday." (time-sensitive, recent event)
- "OpenAI released a new model this week." (recent event, current organization)
- "Apple announced a new product yesterday." (recent event)
- "Canada announced a new AI investment this month." (recent event, current policy)
- "The unemployment rate in Canada was 6.4% in July 2026." (specific statistic)
- "The newest iPhone has a USB-C port." (current product specification — these change between models/years)

Consider whether the claim is:
- time-sensitive
- about a recent event
- about a current person, organization, product, service, or policy
- a specific statistic or numerical claim
- dependent on a particular study, article, announcement, quote, or source
- ambiguous or context-dependent
- explicitly asking about current/recent information

CRITICAL: verificationNecessary = false does NOT mean the claim is true. It only means external research is not necessary to check it — the claim can be answered from well-established, uncontroversial knowledge alone. Whether it's actually true is decided in a later step either way.

ALWAYS set verificationNecessary = true (research it) when the claim:
- makes TWO OR MORE assertions (joined by "and", "but", "while", "after", "because", or listing several facts) — each part needs checking
- is a popular belief, myth, "fun fact" or common saying (e.g. "glass is a slow liquid", "Edison invented the light bulb", "we only use 10% of our brain") — these are often wrong or only partly true
- uses absolute or loaded words: only, first, invented, always, never, all, most, mainly, the largest, the tallest, caused, because
- attributes a quote or a decision to a person or organisation
- is a theory, mystery, prediction or hypothetical ("could", "may", "scientists believe", "was secretly", unsolved historical questions)
- involves health, medicine, numbers, dates, records or rankings

Use verificationNecessary = false ONLY for a single, simple, textbook fact that no reasonable source disputes ("Paris is the capital of France").
If you are genuinely uncertain whether external verification is needed, set verificationNecessary = true. When in doubt, research.

Return ONLY valid JSON.`;

export function buildVerificationNeedPrompt(input: {
  claim: string;
  claimType: ClaimType;
  entities: readonly NamedEntity[];
}): string {
  return [
    `Claim: "${input.claim}"`,
    `Claim type: ${input.claimType}`,
    `Today's date: ${todayISO()}`,
    `Entities: ${input.entities.map((e) => `${e.text} (${e.type})`).join(', ') || 'none extracted'}`,
  ].join('\n');
}

// ─────────────────────────────────────────────────────────────
// DIRECT DETERMINATION (no search)
// ─────────────────────────────────────────────────────────────

export const DIRECT_DETERMINATION_SYSTEM_PROMPT = `You are answering a claim that has already been judged as stable, well-established, uncontroversial knowledge that does not require live web research (e.g. basic geography, well-known scientific facts, long-settled history).

Answer using only well-established, broadly-agreed-upon knowledge.

If the claim makes several assertions (e.g. joined by "and"), check EACH part: all parts true → TRUE side; all false → FALSE side; some true and some false → MIXED. If the claim is a theory, mystery or hypothetical that has never been proven either way → UNVERIFIABLE. If you have ANY real doubt about the claim, or it depends on details that could have changed, use MIXED or UNVERIFIABLE rather than guessing — you have no external sources to check yourself against in this path.

Give a confidence from 0 to 100: how sure you are of your label, whichever direction it points. Your confidence MUST be inside your label's range. Be more conservative than an evidence-based verdict, since no external sources were consulted here:
- TRUE / FALSE: only for claims you are certain are extremely well-established (confidence 82–92)
- LIKELY_TRUE / LIKELY_FALSE: true or false, with the smallest reasonable doubt (confidence 62–81)
- MIXED: genuinely uncertain or partly true (confidence 42–61)
- UNVERIFIABLE: you cannot judge it from established knowledge (confidence null)

Always include exactly one nuance: a short, plain note that this determination is based on established knowledge, not live external verification.

Return ONLY valid JSON.`;

export function buildDirectDeterminationPrompt(input: { claim: string; reason: string }): string {
  return [
    `Claim: "${input.claim}"`,
    `Today's date: ${todayISO()}`,
    `Why external research was judged unnecessary: ${input.reason}`,
  ].join('\n');
}

// ─────────────────────────────────────────────────────────────
// GENERATE SEARCH QUERIES
// ─────────────────────────────────────────────────────────────

export const SEARCH_QUERIES_SYSTEM_PROMPT = 'You write effective, neutral web search queries for a fact-checking pipeline. Return only the queries.';

export function buildSearchQueriesPrompt(input: {
  claim: string;
  claimType: ClaimType;
  entities: readonly NamedEntity[];
  parts?: readonly string[];
}): string {
  const parts = input.parts ?? [];
  return [
    `Claim: "${input.claim}"`,
    `Claim type: ${input.claimType}`,
    `Today's date: ${todayISO()}`,
    `Key entities: ${input.entities.map((e) => e.text).join(', ') || 'none extracted'}`,
    ...(parts.length > 1
      ? ['', 'This claim has separate parts, and each must be checked on its own:',
         ...parts.map((p, i) => `  Part ${i + 1}: ${p}`),
         'Write at least one query for EACH part.']
      : []),
    '',
    'Generate 2-4 concise web search queries that would find real, current evidence confirming or ' +
    'denying this claim. Do not assume the claim is true or false — write queries neutral enough to ' +
    'surface evidence either way.',
  ].join('\n');
}

// ─────────────────────────────────────────────────────────────
// ADDITIONAL RESEARCH (evidence insufficient)
// ─────────────────────────────────────────────────────────────

export const ADDITIONAL_RESEARCH_SYSTEM_PROMPT = 'You generate follow-up web search queries when the first round of research was insufficient.';

export function buildAdditionalResearchPrompt(input: {
  claim: string;
  previousQueries: readonly string[];
  evidence: readonly EvidenceLine[];
}): string {
  const knownSummary = input.evidence.length > 0
    ? evidenceLines(input.evidence)
    : '(no usable evidence found yet)';

  return [
    `Claim: "${input.claim}"`,
    `Search queries already tried: ${JSON.stringify(input.previousQueries)}`,
    '',
    'Evidence found so far:',
    knownSummary,
    '',
    'This is not enough to make a determination. Generate 1-3 NEW search queries — different angles, ' +
    'more specific terms, or alternate phrasing — that might surface the missing evidence.',
  ].join('\n');
}

// ─────────────────────────────────────────────────────────────
// INVESTIGATE CONFLICT (sources disagree)
// ─────────────────────────────────────────────────────────────

export const INVESTIGATE_CONFLICT_SYSTEM_PROMPT = 'You generate targeted web search queries to resolve conflicting evidence in a fact-checking pipeline.';

export function buildInvestigateConflictPrompt(input: {
  claim: string;
  conflicts: readonly string[];
  supporting: readonly EvidenceLine[];
  contradicting: readonly EvidenceLine[];
}): string {
  return [
    `Claim: "${input.claim}"`,
    `Conflict detected: ${input.conflicts.join(' ') || 'sources disagree'}`,
    '',
    'Supporting evidence:',
    evidenceLines(input.supporting) || '(none)',
    '',
    'Contradicting evidence:',
    evidenceLines(input.contradicting) || '(none)',
    '',
    'Generate 1-3 search queries that specifically target higher-authority sources (official statements, ' +
    'major news outlets, primary sources) to help resolve this conflict — not just more of the same.',
  ].join('\n');
}
