/**
 * lib/fact-check/finalVerdict.ts
 *
 * The ONE place the final label and percentage are decided, for every path
 * (evidence-based verdicts and the LangGraph no-search answer).
 *
 * The percentage is CONFIDENCE — how sure TRUTH.AI is of its verdict, in
 * either direction. It is driven by the strength of the sources:
 *
 *   source strength   = credibility × relevance                (the two numbers on each source card)
 *   side strength     = 1 − (1 − s₁)(1 − s₂)…                  (more / stronger sources → higher)
 *   evidence score    = 100 × (winning side − 0.5 × opposing side)
 *   usefulness        = relevance-weighted mean regression score of the sources that took a side
 *   source-based      = 0.8 × evidence score + 0.2 × usefulness
 *   confidence        = 0.6 × source-based + 0.4 × AI confidence
 *
 * The usefulness term only scales HOW SURE the result is; the direction (true vs
 * false) comes from the sources' stances, and the minimum-evidence rule runs on
 * the evidence alone — so usefulness can never by itself make a claim TRUE or FALSE.
 * The % is the project's verification confidence score, not a calibrated probability.
 *
 * The label is the band the confidence falls in (CONFIDENCE_BANDS), pointed
 * in the direction the evidence points:
 *   82–100 TRUE / FALSE · 62–81 LIKELY TRUE / LIKELY FALSE · 42–61 MIXED · below 42 UNVERIFIABLE (no %)
 *
 * Safety checks (each recorded in scoring.checks):
 *   1. AI says UNVERIFIABLE, or points the opposite way to the evidence → sources alone decide
 *   2. Credible sources genuinely conflict                              → MIXED (42–61)
 *   3. Evidence has no clear direction                                  → at most MIXED
 *   4. Evidence strength under 20%, or final confidence under 42        → UNVERIFIABLE
 * So a confident AI can never produce a verdict without real source evidence.
 */

import type { ClaimPartVerdict, EvidenceState, RankedSource, VerdictLabel, VerdictScoring } from '../types/domain';
import {
  CONFIDENCE_BANDS, CONFIDENCE_BLEND, DIRECT_DETERMINATION_MAX, MIXED_AI_CONFIDENCE, SOURCE_SCORE_BLEND, SOURCE_STRENGTH,
} from '../config/scoring';

export type Direction = 'supports' | 'contradicts';

// ─────────────────────────────────────────────────────────────
// BANDS
// ─────────────────────────────────────────────────────────────

/** Label for a confidence (0–100) and direction. null direction can be at most MIXED. */
export function labelFor(direction: Direction | null, confidence: number): VerdictLabel {
  const c = Math.round(clamp(confidence, 0, 100));
  if (c < CONFIDENCE_BANDS.mixed.min) return 'UNVERIFIABLE';
  if (direction === null || c < CONFIDENCE_BANDS.likely.min) return 'MIXED';
  if (c < CONFIDENCE_BANDS.definite.min) return direction === 'supports' ? 'LIKELY_TRUE' : 'LIKELY_FALSE';
  return direction === 'supports' ? 'TRUE' : 'FALSE';
}

export function bandFor(label: Exclude<VerdictLabel, 'UNVERIFIABLE'>): { min: number; max: number } {
  if (label === 'TRUE' || label === 'FALSE') return CONFIDENCE_BANDS.definite;
  if (label === 'LIKELY_TRUE' || label === 'LIKELY_FALSE') return CONFIDENCE_BANDS.likely;
  return CONFIDENCE_BANDS.mixed;
}

/** True when a label and percentage agree under CONFIDENCE_BANDS (UNVERIFIABLE ⇔ no %). */
export function isConsistent(label: VerdictLabel, confidence: number | null): boolean {
  if (label === 'UNVERIFIABLE') return confidence === null;
  if (confidence === null || !Number.isInteger(confidence)) return false;
  const band = bandFor(label);
  return confidence >= band.min && confidence <= band.max;
}

function directionOfLabel(label: VerdictLabel): Direction | 'mixed' | null {
  if (label === 'TRUE' || label === 'LIKELY_TRUE') return 'supports';
  if (label === 'FALSE' || label === 'LIKELY_FALSE') return 'contradicts';
  if (label === 'MIXED') return 'mixed';
  return null;
}

// ─────────────────────────────────────────────────────────────
// EVIDENCE
// ─────────────────────────────────────────────────────────────

/** 0–1. Credibility × relevance — how much one source counts toward the verdict. */
export function sourceStrength(s: Pick<RankedSource, 'credibilityScore' | 'relevanceScore'>): number {
  return clamp(s.credibilityScore / 100, 0, 1) * clamp(s.relevanceScore / 100, 0, 1);
}

/** Combines independent sources on one side: 1 − Π(1 − strength). */
function combine(strengths: number[]): number {
  return 1 - strengths.reduce((rest, s) => rest * (1 - s), 1);
}

export interface EvidenceAssessment {
  readonly state: EvidenceState;
  /** Which way the evidence points; null when there is none, it conflicts, or it is evenly split. */
  readonly direction: Direction | null;
  readonly supportCount: number;
  readonly contradictCount: number;
  readonly credibleSupport: number;
  readonly credibleContra: number;
  /** Combined strength of each side, 0–1. */
  readonly supportStrength: number;
  readonly contradictStrength: number;
  /** winning side − opposingPenalty × losing side, 0–1. */
  readonly evidenceStrength: number;
}

export function assessEvidence(
  sources: readonly Pick<RankedSource, 'stance' | 'credibilityScore' | 'relevanceScore'>[],
): EvidenceAssessment {
  const supports = sources.filter((s) => s.stance === 'supports');
  const contradicts = sources.filter((s) => s.stance === 'contradicts');
  const credible = (list: typeof supports) => list.filter((s) => s.credibilityScore >= SOURCE_STRENGTH.credibleMin).length;
  const supportStrength = combine(supports.map(sourceStrength));
  const contradictStrength = combine(contradicts.map(sourceStrength));
  const credibleSupport = credible(supports);
  const credibleContra = credible(contradicts);

  const base = {
    supportCount: supports.length, contradictCount: contradicts.length, credibleSupport, credibleContra,
    supportStrength: round4(supportStrength), contradictStrength: round4(contradictStrength),
  };
  if (supports.length + contradicts.length === 0) {
    return { ...base, state: 'none', direction: null, evidenceStrength: 0 };
  }

  // Direction and conflict compare each side's TOTAL strength (4 strong sources vs 1
  // is not a conflict); confidence uses the combined strength, which saturates at 1.
  const supportTotal = supports.reduce((sum, s) => sum + sourceStrength(s), 0);
  const contradictTotal = contradicts.reduce((sum, s) => sum + sourceStrength(s), 0);
  const supportsWins = supportTotal >= contradictTotal;
  const win = supportsWins ? supportStrength : contradictStrength;
  const lose = supportsWins ? contradictStrength : supportStrength;
  const evidenceStrength = round4(Math.max(0, win - SOURCE_STRENGTH.opposingPenalty * lose));

  if (credibleSupport > 0 && credibleContra > 0 &&
      Math.min(supportTotal, contradictTotal) >= SOURCE_STRENGTH.conflictRatio * Math.max(supportTotal, contradictTotal)) {
    return { ...base, state: 'conflicting', direction: null, evidenceStrength };
  }
  if (supportTotal === contradictTotal) {
    return { ...base, state: 'unclear', direction: null, evidenceStrength };
  }
  const direction: Direction = supportTotal > contradictTotal ? 'supports' : 'contradicts';
  return { ...base, state: direction, direction, evidenceStrength };
}

// ─────────────────────────────────────────────────────────────
// SOURCE USEFULNESS (from the ranking — linear regression when available)
// ─────────────────────────────────────────────────────────────

export interface UsefulnessAggregate {
  readonly score: number | null;
  readonly method: 'linear-regression' | 'rule-based' | 'mixed' | null;
}

/**
 * Relevance-weighted mean of the ranking scores of the sources that supported
 * or contradicted the claim — the sources the verdict actually rests on.
 * Weight = the source's relevance (min 1), so loosely related sources count less.
 */
export function aggregateUsefulness(
  sources: readonly Pick<RankedSource, 'stance' | 'relevanceScore' | 'compositeScore' | 'rankingFactors'>[],
): UsefulnessAggregate {
  const decisive = sources.filter((s) => s.stance === 'supports' || s.stance === 'contradicts');
  if (decisive.length === 0) return { score: null, method: null };
  let weighted = 0;
  let weights = 0;
  const methods = new Set<string>();
  for (const s of decisive) {
    const w = Math.max(1, s.relevanceScore);
    weighted += w * (s.rankingFactors?.rankingScore ?? s.compositeScore);
    weights += w;
    methods.add(s.rankingFactors?.rankingMethod ?? 'rule-based');
  }
  return {
    score: round4(weighted / weights),
    method: methods.size > 1 ? 'mixed' : ([...methods][0] as 'linear-regression' | 'rule-based'),
  };
}

// ─────────────────────────────────────────────────────────────
// FINAL VERDICT — EVIDENCE PATH
// ─────────────────────────────────────────────────────────────

export interface FinalVerdict {
  readonly label: VerdictLabel;
  readonly confidence: number | null;
  readonly scoring: VerdictScoring;
}

export function finalizeEvidenceVerdict(input: {
  readonly llmLabel: VerdictLabel;
  /** How sure the AI is of its own label, 0–100 (null if it gave none). */
  readonly llmConfidence: number | null;
  readonly evidence: EvidenceAssessment;
  /** Aggregate source usefulness from the ranking (omit to use the evidence score alone). */
  readonly usefulness?: UsefulnessAggregate;
}): FinalVerdict {
  const { llmLabel, evidence } = input;
  const usefulness = input.usefulness ?? { score: null, method: null };
  const evidenceScore = evidence.evidenceStrength * 100;
  const sourceBased = usefulness.score === null
    ? evidenceScore
    : SOURCE_SCORE_BLEND.evidenceWeight * evidenceScore + SOURCE_SCORE_BLEND.usefulnessWeight * usefulness.score;
  const llmConfidence = input.llmConfidence == null ? null : clamp(input.llmConfidence, 0, 100);
  const checks: string[] = [];
  const scoring = (blended: number | null): VerdictScoring => ({
    method: 'evidence-blend', llmLabel, llmConfidence,
    supportStrength: evidence.supportStrength, contradictStrength: evidence.contradictStrength,
    evidenceStrength: evidence.evidenceStrength, evidenceState: evidence.state,
    evidenceScore: round4(evidenceScore), aggregateUsefulness: usefulness.score, usefulnessMethod: usefulness.method,
    sourceBasedScore: round4(sourceBased),
    blendedConfidence: blended === null ? null : round4(blended), checks,
  });

  if (evidence.state === 'none') {
    checks.push('no_decisive_sources');
    return { label: 'UNVERIFIABLE', confidence: null, scoring: scoring(null) };
  }
  // The sources must carry the verdict — a confident AI cannot make up for weak evidence
  if (evidence.evidenceStrength < SOURCE_STRENGTH.minEvidenceStrength) {
    checks.push('evidence_too_weak:unverifiable');
    return { label: 'UNVERIFIABLE', confidence: null, scoring: scoring(null) };
  }

  const fromSources = sourceBased;
  const aiDirection = directionOfLabel(llmLabel);

  // 1. Decide whether the AI's confidence can be blended in
  let blended: number;
  if (aiDirection === null || llmConfidence === null) {
    blended = fromSources;
    checks.push('llm_unverifiable_with_evidence:use_sources_only');
  } else if (evidence.direction && aiDirection !== 'mixed' && aiDirection !== evidence.direction) {
    blended = fromSources;
    checks.push('llm_direction_contradicts_evidence:use_sources_only');
  } else {
    const ai = aiDirection === 'mixed' ? MIXED_AI_CONFIDENCE : llmConfidence;
    blended = CONFIDENCE_BLEND.llmWeight * ai + CONFIDENCE_BLEND.structuralWeight * fromSources;
  }
  let score = blended;

  // 2–3. Conflicting or directionless evidence can be at most MIXED
  if (evidence.state === 'conflicting') {
    const { min, max } = CONFIDENCE_BANDS.mixed;
    const limited = clamp(score, min, max);
    if (Math.round(limited) !== Math.round(score)) checks.push('credible_sources_conflict:limited_to_mixed');
    score = limited;
  } else if (evidence.direction === null && score > CONFIDENCE_BANDS.mixed.max) {
    score = CONFIDENCE_BANDS.mixed.max;
    checks.push('no_clear_direction:at_most_mixed');
  }

  const confidence = Math.round(clamp(score, 0, 100));
  const label = labelFor(evidence.direction, confidence);

  if (llmLabel === 'MIXED' && label !== 'MIXED' && label !== 'UNVERIFIABLE') {
    checks.push('llm_mixed_without_credible_conflict:label_from_sources');
  }
  // 4. Not enough strong evidence for any verdict
  if (label === 'UNVERIFIABLE') {
    checks.push('evidence_too_weak:unverifiable');
    return { label, confidence: null, scoring: scoring(blended) };
  }
  return { label, confidence, scoring: scoring(blended) };
}

// ─────────────────────────────────────────────────────────────
// FINAL VERDICT — NO-SEARCH PATH (settled knowledge)
// ─────────────────────────────────────────────────────────────

export function finalizeDirectVerdict(llmLabel: VerdictLabel, llmConfidence: number | null | undefined): FinalVerdict {
  const checks: string[] = [];
  const scoring = (blended: number | null): VerdictScoring => ({
    method: 'direct-knowledge', llmLabel, llmConfidence: llmConfidence ?? null,
    supportStrength: null, contradictStrength: null, evidenceStrength: null, evidenceState: 'none',
    evidenceScore: null, aggregateUsefulness: null, usefulnessMethod: null, sourceBasedScore: null,
    blendedConfidence: blended, checks,
  });
  const aiDirection = directionOfLabel(llmLabel);
  if (aiDirection === null || llmConfidence == null) {
    return { label: 'UNVERIFIABLE', confidence: null, scoring: scoring(null) };
  }

  let score = clamp(llmConfidence, 0, DIRECT_DETERMINATION_MAX);
  if (Math.round(score) !== Math.round(llmConfidence)) checks.push(`no_sources:max_${DIRECT_DETERMINATION_MAX}`);
  if (aiDirection === 'mixed') score = clamp(score, CONFIDENCE_BANDS.mixed.min, CONFIDENCE_BANDS.mixed.max);

  const confidence = Math.round(score);
  const label = labelFor(aiDirection === 'mixed' ? null : aiDirection, confidence);
  if (label !== llmLabel) checks.push(`llm_label_${llmLabel}_did_not_match_confidence:label_from_confidence`);
  return { label, confidence: label === 'UNVERIFIABLE' ? null : confidence, scoring: scoring(llmConfidence) };
}

// ─────────────────────────────────────────────────────────────
// MULTI-PART CLAIMS ("A and B")
// ─────────────────────────────────────────────────────────────

/**
 * A claim with several parts is only true if EVERY part is true. When the AI
 * judged at least one part FALSE:
 *   - and at least one source contradicts the claim → the claim is false: the
 *     same confidence, pointed the "contradicts" way (FALSE / LIKELY FALSE, or
 *     MIXED if the confidence is only 42–61);
 *   - but no source contradicts it → at most MIXED, since the "false" part is
 *     the AI's reading alone, not backed by a source.
 * Too-weak evidence stays UNVERIFIABLE. The confidence number is never changed.
 */
export function applyPartRule(
  final: FinalVerdict,
  parts: readonly ClaimPartVerdict[] | undefined,
  evidence: EvidenceAssessment,
): FinalVerdict {
  if (!parts || parts.length < 2 || final.confidence === null) return final;
  if (!parts.some((p) => p.verdict === 'FALSE')) return final;
  const checks = [...final.scoring.checks];
  let label: VerdictLabel;
  if (evidence.contradictCount > 0) {
    label = labelFor('contradicts', final.confidence);
    checks.push('part_false:claim_false');
  } else {
    label = labelFor(null, Math.min(final.confidence, CONFIDENCE_BANDS.mixed.max));
    checks.push('part_false_without_contradicting_source:at_most_mixed');
  }
  const confidence = label === 'MIXED' ? Math.min(final.confidence, CONFIDENCE_BANDS.mixed.max) : final.confidence;
  return { label, confidence, scoring: { ...final.scoring, checks } };
}

/** "Part 1 … is true. Part 2 … is false: … Because not every part is correct, the claim as a whole is false." */
export function explainParts(label: VerdictLabel, parts: readonly ClaimPartVerdict[]): { short: string; long: string } {
  const word = { TRUE: 'true', FALSE: 'false', UNVERIFIABLE: 'could not be confirmed' } as const;
  const lines = parts.map((p, i) => `Part ${i + 1} — "${p.part}" — is ${word[p.verdict]}: ${p.reason}`);
  const truePart = parts.find((p) => p.verdict === 'TRUE');
  const falsePart = parts.find((p) => p.verdict === 'FALSE');
  const overall = label === 'MIXED'
    ? 'Because one part is true and another is not supported, the claim is only partly true.'
    : 'Because not every part is correct, the claim as a whole is false.';
  const ending = label === 'MIXED' ? 'only partly true' : 'false overall';
  const fit = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
  const full = truePart && falsePart
    ? `"${truePart.part}" is true, but "${falsePart.part}" is false, so the claim is ${ending}.`
    : falsePart ? `"${falsePart.part}" is false, so the claim is ${ending}.` : overall;
  // Too long for the headline: name the parts by number and quote only the false one
  const short = full.length <= 160 || !falsePart
    ? fit(full, 160)
    : `Part ${parts.indexOf(truePart ?? falsePart) + 1} is true, but part ${parts.indexOf(falsePart) + 1} ("${fit(falsePart.part, 80)}") is false, so the claim is ${ending}.`;
  return { short: fit(short, 160), long: `${lines.join(' ')} ${overall}` };
}

// ─────────────────────────────────────────────────────────────
// EXPLANATION — used when the checks changed the AI's label
// ─────────────────────────────────────────────────────────────

const SIDE: Record<VerdictLabel, 'true' | 'false' | null> = {
  TRUE: 'true', LIKELY_TRUE: 'true', FALSE: 'false', LIKELY_FALSE: 'false', MIXED: null, UNVERIFIABLE: null,
};

/**
 * The summary shown when the final label differs from the AI's. If the label
 * only moved within the same side (e.g. FALSE → LIKELY_FALSE), the AI's own
 * explanation still holds, so it is kept and a note on the confidence is added.
 * Otherwise it would contradict the label, so a summary is written from the
 * final result and the sources.
 */
export function explainVerdict(
  label: VerdictLabel,
  evidence: EvidenceAssessment | null,
  ai?: { label: VerdictLabel; short: string; long: string },
): { short: string; long: string } {
  if (ai && SIDE[label] !== null && SIDE[label] === SIDE[ai.label]) {
    const note = label === 'LIKELY_TRUE' || label === 'LIKELY_FALSE'
      ? 'Confidence is below the "certain" level because the sources found are not strong or numerous enough to rule it out completely.'
      : 'The sources found are strong and consistent enough to be confident.';
    return { short: ai.short, long: `${ai.long} ${note}` };
  }
  const short: Record<VerdictLabel, string> = {
    TRUE: 'Strong, credible sources consistently support this claim.',
    LIKELY_TRUE: 'The evidence supports this claim, but it is not strong enough to be certain.',
    MIXED: evidence?.state === 'conflicting'
      ? 'Credible sources disagree about this claim.'
      : 'The evidence is too weak or uneven to lean clearly either way.',
    LIKELY_FALSE: 'The evidence contradicts this claim, but it is not strong enough to be certain.',
    FALSE: 'Strong, credible sources consistently contradict this claim.',
    UNVERIFIABLE: 'The sources found are too weak or too loosely related to verify this claim.',
  };
  if (!evidence || evidence.state === 'none') {
    return { short: short[label], long: `${short[label]} This assessment is based on established knowledge, not live sources.` };
  }
  const n = (count: number) => (count === 0 ? 'no sources' : count === 1 ? '1 source' : `${count} sources`);
  const verb = (count: number, one: string, many: string) => (count === 1 ? one : many);
  const long =
    `${short[label]} Of the sources checked, ${n(evidence.supportCount)} ${verb(evidence.supportCount, 'backs', 'back')} the claim ` +
    `and ${n(evidence.contradictCount)} ${verb(evidence.contradictCount, 'contradicts', 'contradict')} it.`;
  return { short: short[label], long };
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
