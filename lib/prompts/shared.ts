/**
 * lib/prompts/shared.ts
 */

/** Today's date as YYYY-MM-DD, given to the model so it doesn't rely on its training cutoff. */
export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
