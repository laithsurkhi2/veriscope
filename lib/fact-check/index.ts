/**
 * lib/fact-check/index.ts
 */
export * from './types';
export { FactCheckEngine } from './engine';
export type { ILLMClient, LLMCompletionParams, LLMCompletionResult } from './engine';
export { crossReferenceSources } from './crossReference';
export { buildVerdictPrompt, VERDICT_SYSTEM_PROMPT } from '../prompts/verdict';
