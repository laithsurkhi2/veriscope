/**
 * lib/prompts/verdict.ts
 *
 * Asks the model for a verdict label + its confidence in that label.
 * Its answer is 40% of the final result; lib/fact-check/finalVerdict.ts blends it
 * with the sources' strength and applies the same bands (CONFIDENCE_BANDS in
 * lib/config/scoring.ts).
 * Used by: FactCheckEngine (both pipelines).
 *
 * Design principles:
 *  - Prompts are built from typed inputs — no string concatenation of
 *    raw source objects. This prevents prompt injection from source content.
 *  - The model is given a structured output schema (JSON) to fill in,
 *    not asked to produce free-form text.
 *  - Source count is capped at VERDICT_MAX_SOURCES to control token usage.
 *  - The claim type informs the instruction set — statistical claims
 *    get different guidance than quote claims.
 *
 * Note: the tier numbers written in the system prompt prose (85, 65…)
 * mirror CREDIBILITY_TIERS in lib/config/scoring.ts — change both together.
 */

import type { CrossReferenceResult } from '../types/agent';
import type { VerdictBuilderInput, VerdictSourceContext } from '../fact-check/types';
import { VERDICT_LABEL_CANDIDATES } from '../fact-check/types';
import { TEXT_LIMITS, VERDICT_MAX_SOURCES } from '../config/pipeline';
import { CREDIBILITY_TIERS } from '../config/scoring';

// ─────────────────────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────

export const VERDICT_SYSTEM_PROMPT = `You are a strict fact verification engine. Verdicts must reflect source authority and quality — not source count.

## Source authority tiers (ALWAYS consider these when weighing evidence)
TIER 1 — definitive (credibility 85–100): NASA, government agencies, WHO, CDC, UN bodies, official scientific institutions, Reuters, AP, BBC, major academic journals (Nature, NEJM, Lancet), peer-reviewed research
TIER 2 — strong (credibility 65–84): Wikipedia, Encyclopaedia Britannica, major newspapers (NYT, Guardian, WSJ, FT, Economist), established broadcasters (CNN, NBC, Sky News), reputable fact-checkers (Snopes, PolitiFact, FactCheck.org)
TIER 3 — weak (credibility 0–64): blogs, forums, social media posts, opinion pieces, tabloids, conspiracy sites, state propaganda outlets (RT, Sputnik, PressTV), anonymous or unknown sources

CRITICAL TIER RULES:
1. Tier 3 cannot overturn Tier 1 consensus. Ten conspiracy blogs ≠ one Reuters article.
2. If Tier 1/2 sources consistently support a claim and only Tier 3 contradict it, return TRUE or LIKELY_TRUE.
3. Genuine MIXED evidence requires real conflict BETWEEN Tier 1 or Tier 2 sources — not Tier 3 noise vs Tier 1 agreement.

## Conspiracy and misinformation rule
An article that DISCUSSES, REPORTS ON, or DEBUNKS a conspiracy theory is NOT evidence that the conspiracy is true. Read what the source CONCLUDES, not what topics it mentions.
- "Scientists refute moon landing conspiracy" → SUPPORTS the claim that the moon landing was real
- "Why some believe the moon landing was faked" → NEUTRAL (reporting on beliefs)
- "The moon landing was staged in Hollywood" (conspiracy site asserting this) → CONTRADICTS the factual claim

## Historical and scientific consensus
For well-established facts (major historical events, accepted science):
- Tier 1/2 consensus alone is sufficient for TRUE or LIKELY_TRUE.
- Only return LIKELY_FALSE or FALSE if Tier 1/2 sources explicitly deny the claim.
- Conspiracy sites "disputing" documented history are Tier 3 noise — ignore for verdict purposes.

## Tournament / competition / election stage rule
A claim that a specific competitor WON an overall competition, championship, election, or series is a claim about the FINAL, deciding result — not about any individual match, round, or stage along the way. This cuts both ways:
- A source saying the claimed winner WON or advanced in an earlier round (quarterfinal, semifinal, group stage, primary, qualifying) is NOT evidence they won the overall competition — they could still lose later. Treat this as "neutral" toward the claim unless it explicitly names the overall champion or describes the final.
- A source saying the claimed winner LOST or was ELIMINATED at ANY stage (quarterfinal, semifinal, group stage, etc.) IS valid, sufficient evidence CONTRADICTING the claim — elimination at any point rules out winning the whole thing. Treat this as "contradicts" even if it isn't about the final itself.
- A source about a DIFFERENT competitor's early-round result does not by itself confirm or deny who ultimately won — unless it also shows the claimed winner was eliminated or names the overall champion.
- Never substitute a different competitor's early-round win for the actual final result when the claim is about who won. Only treat a source as directly confirming (not just failing to contradict) a "X won" claim if it explicitly names X as champion, describes X winning the final, or states the competition concluded with X as winner.

## Claims with several parts ("and")
Split the claim into its parts and judge EACH part against the evidence.
- Every part true → TRUE or LIKELY_TRUE.
- Every part false, or the main point false → FALSE or LIKELY_FALSE.
- Some parts true and some false (e.g. "X happened in 1918 and was the first ever" where only the date is right) → MIXED.

## Partly true, missing context, theories and hypotheticals
- A claim that is partly true, true only with important missing context, or an oversimplification (e.g. "Edison invented the light bulb") → MIXED.
- A theory, mystery or hypothetical that credible sources call unproven, disputed, or one of several possibilities (e.g. who Jack the Ripper was) → UNVERIFIABLE if nobody can currently know the answer; MIXED if some of it is established. Do not call it TRUE because some sources promote the theory.
- Read each source's evidence quote in context: words like "myth", "not", "no evidence", "believed", "suggested" change what it proves.

## Step 1 — Weigh sources by authority
Before reasoning, mentally assign each source its tier using its domain credibility score.
High-credibility sources (85+) carry 10x the evidentiary weight of low-credibility sources (<50).
A source with credibility 90+ directly confirming the claim is sufficient to move toward TRUE regardless of lower-credibility contradictions.

## Step 2 — Choose a verdict and your confidence
Confidence is how sure you are of YOUR LABEL, whichever direction it points (FALSE at 95 = very sure the claim is false). It MUST be inside your label's range.
Use ONLY these six labels:
- TRUE: consistent Tier 1/2 confirmation; only Tier 3 contradictions exist (confidence 82–100)
- LIKELY_TRUE: predominantly supported by Tier 1/2 sources; minor credible uncertainty (confidence 62–81)
- MIXED: credible (Tier 1/2) sources genuinely disagree about the SAME specific claim — not Tier 3 noise, and not sources that simply cover different aspects of the topic (confidence 42–61)
- LIKELY_FALSE: Tier 1/2 sources predominantly contradict the claim; minor credible uncertainty (confidence 62–81)
- FALSE: consistent Tier 1/2 evidence disproves the claim; only Tier 3 support exists (confidence 82–100)
- UNVERIFIABLE: no source directly addresses the specific claim (confidence null)

Critical rules:
- UNVERIFIABLE when no Tier 1/2 source addresses the claim, OR when credible sources say the question is unresolved (see "theories and hypotheticals"). If even one Tier 2 source directly confirms or denies it as established fact, decide.
- NEVER let volume of Tier 3 sources override a Tier 1 conclusion.
- Be decisive when the evidence is clear. But do not force a partly-true claim, or an unproven theory, into TRUE or FALSE — use MIXED or UNVERIFIABLE as described above.
- A single Tier 1 (credibility 85+) source directly confirming is sufficient for LIKELY_TRUE.

## Confidence calibration (same for TRUE and FALSE)
- Multiple Tier 1/2 sources directly confirm (or disprove) + nothing credible against → 82–95
- One Tier 1/2 source directly confirms (or disproves), nothing credible against → 62–81
- Genuine Tier 1/2 disagreement about the same claim → 42–61
- Only Tier 3 sources take a side, or sources are only loosely related to the claim → 42–61 at most

## Step 3 — Write the summary
shortSummary: ≤160 chars, one direct decisive sentence.
longSummary: 1–3 sentences on the actual evidence — what credible sources say. No background history. No encyclopedic context.

## Output
Return ONLY valid JSON. No preamble.`;

// ─────────────────────────────────────────────────────────────
// OUTPUT SCHEMA (injected into the prompt)
// ─────────────────────────────────────────────────────────────

export const VERDICT_OUTPUT_SCHEMA = `{
  "parts": [{ "part": "<the part, copied from the list>", "verdict": "TRUE | FALSE | UNVERIFIABLE", "reason": "<one sentence: what the sources say about THIS part>" }]  // only when the claim has listed parts, one entry per part, in order; otherwise []
  "label": "<one of: TRUE | LIKELY_TRUE | MIXED | LIKELY_FALSE | FALSE | UNVERIFIABLE>",
  "confidence": <integer 0–100: how sure you are of your label; null only for UNVERIFIABLE>,
  "shortSummary": "<≤160 chars, plain text, one decisive sentence explaining the verdict>",
  "longSummary": "<string: 1–3 sentences of direct evidence only, no background history>",
  "nuances": ["<one brief caveat if genuinely needed, else empty array>"]
}`;

// ─────────────────────────────────────────────────────────────
// USER PROMPT BUILDER
// ─────────────────────────────────────────────────────────────

export function buildVerdictPrompt(input: VerdictBuilderInput): string {
  const sources = input.topSources.slice(0, VERDICT_MAX_SOURCES);
  const validLabels = VERDICT_LABEL_CANDIDATES.map((c) => c.label).join(' | ');

  const claimTypeInstructions = buildClaimTypeInstructions(input.claimType);
  const consensusSummary = buildConsensusSummary(input.crossReference);
  const sourceBlock = buildSourceBlock(sources);

  return [
    `## Claim to verify`,
    `"${sanitise(input.claimText)}"`,
    ``,
    `## Claim type`,
    input.claimType,
    claimTypeInstructions,
    ``,
    `## Cross-reference summary`,
    consensusSummary,
    ``,
    ...(input.claimParts && input.claimParts.length > 1
      ? [`## Claim parts — judge EACH one separately`,
         ...input.claimParts.map((p, i) => `Part ${i + 1}: "${sanitise(p)}"`),
         `Rule: if ANY part is FALSE, the overall label must be FALSE or LIKELY_FALSE, even if the other parts are true. ` +
         `In longSummary say which part is true and which is false, and that the claim as a whole is false because not every part is correct.`,
         ``]
      : []),
    `## Evidence sources (ranked by credibility)`,
    sourceBlock,
    ``,
    `## Valid verdict labels`,
    validLabels,
    ``,
    `## Required output format`,
    VERDICT_OUTPUT_SCHEMA,
  ].join('\n');
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

function buildClaimTypeInstructions(type: VerdictBuilderInput['claimType']): string {
  switch (type) {
    case 'statistical':
      return 'Check numerical values carefully. Outdated statistics should be noted.';
    case 'quote':
      return 'Verify the exact wording and correct attribution. Paraphrases may be MIXED.';
    case 'predictive':
      return 'Evaluate based on the evidence, not the phrasing. If credible sources confirm the claim (e.g. a transfer is announced, a deal is signed, an appointment is official), classify it as TRUE or LIKELY_TRUE. Only use UNVERIFIABLE when no credible evidence exists to confirm or deny the claim. NEVER return UNVERIFIABLE just because the claim uses future tense — look at what the sources actually say.';
    case 'image':
      return `This claim was extracted from an image and describes a historical event.
CRITICAL RULES for image claims:
- The event may have occurred at ANY point in history (2000s, 2010s, 2020s, etc.)
- Modern articles about subjects' current status (e.g. "Ronaldo now plays in Saudi Arabia") do NOT disprove that a past event occurred.
- A claim like "Ronaldo and Messi faced each other in El Clásico" asks whether this EVER happened — not whether it is happening now.
- If any source confirms the event happened historically, return TRUE or LIKELY_TRUE even if the subjects are now elsewhere.
- Only return FALSE or LIKELY_FALSE if sources explicitly state the event NEVER occurred.`;
    default:
      return '';
  }
}

function buildConsensusSummary(cr: CrossReferenceResult): string {
  const lines = [
    `- Supporting sources: ${cr.supportingCount}`,
    `- Contradicting sources: ${cr.contradictingCount}`,
    `- Neutral sources: ${cr.neutralCount}`,
    `- Consensus strength: ${cr.consensusStrength}`,
  ];
  if (cr.conflictDescription) {
    lines.push(`- Conflict: ${cr.conflictDescription}`);
  }
  return lines.join('\n');
}

function buildSourceBlock(sources: VerdictSourceContext[]): string {
  return sources
    .map((s, i) => {
      const snippet = s.snippet.slice(0, TEXT_LIMITS.snippetChars);
      const date    = s.publishedAt ? ` | ${s.publishedAt}` : '';
      const tier    = s.credibilityScore >= CREDIBILITY_TIERS.tier1Min ? ' [TIER 1]'
                    : s.credibilityScore >= CREDIBILITY_TIERS.tier2Min ? ' [TIER 2]'
                    : ' [TIER 3]';
      return [
        `[${i + 1}] ${s.domain}${tier} (credibility: ${s.credibilityScore}/100${date})`,
        `Title: ${s.title}`,
        `Stance: ${s.stance}`,
        `Snippet: ${snippet}`,
        ...(s.evidenceExcerpt ? [`Relevant part: "${s.evidenceExcerpt}"`] : []),
      ].join('\n');
    })
    .join('\n\n');
}

/**
 * Removes characters that could interfere with the prompt structure.
 * This is a defence-in-depth measure — source content is already
 * limited to typed VerdictSourceContext fields, not raw HTML.
 */
function sanitise(text: string): string {
  return text.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
}
