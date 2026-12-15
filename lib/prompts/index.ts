/**
 * lib/prompts/index.ts
 *
 * Every prompt sent to an AI model, in one place.
 *
 *   claimExtraction.ts — raw input → clean claim             (both pipelines)
 *   research.ts        — search-or-not, queries, follow-ups  (LangGraph only)
 *   sourceAnalysis.ts  — what each source concludes          (both pipelines)
 *   verdict.ts         — final label + confidence            (both pipelines)
 *   image.ts           — Gemini image forensics + description
 */

export * from './claimExtraction';
export * from './research';
export * from './sourceAnalysis';
export * from './verdict';
export * from './image';
export { todayISO } from './shared';
