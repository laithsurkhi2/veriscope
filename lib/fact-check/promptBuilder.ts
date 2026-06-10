/**
 * lib/fact-check/promptBuilder.ts
 *
 * Constructs the structured LLM prompt for verdict generation.
 *
 * Design principles:
 *  - Prompts are built from typed inputs — no string concatenation of
 *    raw source objects. This prevents prompt injection from source content.
 *  - The model is given a structured output schema (JSON) to fill in,
 *    not asked to produce free-form text.
 *  - Source count is capped at MAX_SOURCES_IN_CONTEXT to control
 *    token usage. Only the top-ranked sources by compositeScore are included.
 *  - The claim type informs the instruction set — statistical claims
 *    get different guidance than quote claims.
 */

import type { CrossReferenceResult } from '../types/agent';
import type { VerdictBuilderInput, VerdictSourceContext } from './types';
import { VERDICT_LABEL_CANDIDATES } from './types';

const MAX_SOURCES_IN_CONTEXT = 8;
const MAX_SNIPPET_CHARS      = 280;

// ─────────────────────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────

export const VERDICT_SYSTEM_PROMPT = `You are a strict fact verification engine.

## Step 1 — Filter sources
Before reasoning, discard any source that does NOT directly help verify the claim.
KEEP a source only if it explicitly confirms or contradicts the specific claim.
REMOVE sources that merely mention related keywords, cover unrelated events involving the same subject, or discuss background topics (history, tourism, general news).
Use ONLY the remaining sources in your reasoning.

## Step 2 — Choose a verdict
Use ONLY these six labels:
- TRUE: strong, consistent confirmation from high-quality sources (confidence 86–100)
- LIKELY_TRUE: mostly supported, minor uncertainty (confidence 66–85)
- MIXED: strong conflicting evidence exists (confidence 46–65)
- LIKELY_FALSE: most credible evidence contradicts the claim (confidence 26–45)
- FALSE: clear, consistent evidence disproves the claim (confidence 86–100)
- UNVERIFIABLE: no relevant credible evidence remains after filtering (confidence 0–25)

Critical rules:
- UNVERIFIABLE means ZERO credible sources remain after filtering. If even ONE source explicitly supports or contradicts the claim, you MUST pick TRUE/LIKELY_TRUE/MIXED/LIKELY_FALSE/FALSE. Never confuse "I want more sources" with "no sources exist".
- NEVER use UNVERIFIABLE if any decisive source passed Step 1 filtering — decide.
- NEVER average opinions or hedge.
- Be decisive. Pick the label that best reflects the filtered evidence.
- A single credible news report that directly covers the claim is sufficient to return LIKELY_TRUE or LIKELY_FALSE, not UNVERIFIABLE.

## Confidence calibration
Set the confidence integer based on how strongly the filtered sources support the verdict:
- Major outlet (Reuters, BBC, AP, CNBC, NYT, FT, Bloomberg, Sky) directly confirms → 65–80
- 3+ independent credible sources agree → 80–95
- 1–2 solid news sources confirm, nothing contradicts → 55–70
- Sources only indirectly support → 35–55
- One source contradicts a claim otherwise unsupported → 30–45
- Strong credible contradiction → 20–40
Do NOT default to near-0 or near-100. Use the full range.

## Step 3 — Write the summary
shortSummary: ≤160 chars, one direct sentence, plain text, no markdown.
longSummary: exactly 1–3 sentences explaining WHY the claim is true/false/mixed. Focus on the actual evidence. No background history. No encyclopedic context. No geopolitics unless it IS the verdict.

## Output
Return ONLY valid JSON. No preamble.`;

// ─────────────────────────────────────────────────────────────
// OUTPUT SCHEMA (injected into the prompt)
// ─────────────────────────────────────────────────────────────

const OUTPUT_SCHEMA = `{
  "label": "<one of: TRUE | LIKELY_TRUE | MIXED | LIKELY_FALSE | FALSE | UNVERIFIABLE>",
  "confidence": <integer 0–100>,
  "shortSummary": "<≤160 chars, plain text, one decisive sentence explaining the verdict>",
  "longSummary": "<string: 1–3 sentences of direct evidence only, no background history>",
  "nuances": ["<one brief caveat if genuinely needed, else empty array>"]
}`;

// ─────────────────────────────────────────────────────────────
// USER PROMPT BUILDER
// ─────────────────────────────────────────────────────────────

export function buildVerdictPrompt(input: VerdictBuilderInput): string {
  const sources = input.topSources.slice(0, MAX_SOURCES_IN_CONTEXT);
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
    `## Evidence sources (ranked by credibility)`,
    sourceBlock,
    ``,
    `## Valid verdict labels`,
    validLabels,
    ``,
    `## Required output format`,
    OUTPUT_SCHEMA,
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
      return 'Focus on whether the image content matches the claim context.';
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
      const snippet = s.snippet.slice(0, MAX_SNIPPET_CHARS);
      const date    = s.publishedAt ? ` | ${s.publishedAt}` : '';
      return [
        `[${i + 1}] ${s.domain} (credibility: ${s.credibilityScore}/100${date})`,
        `Title: ${s.title}`,
        `Stance: ${s.stance}`,
        `Snippet: ${snippet}`,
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
