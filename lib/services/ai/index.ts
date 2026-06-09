/**
 * lib/services/ai/index.ts
 *
 * Exports all AI service implementations and a factory
 * that wires them into the fact-check engine.
 */

export { OpenAIClient } from './openai';
export { OpenAIClaimExtractor } from './claimExtractor';
export { OpenAISourceAnalyser } from './sourceAnalyser';

import { OpenAIClient } from './openai';
import { OpenAIClaimExtractor } from './claimExtractor';
import { OpenAISourceAnalyser } from './sourceAnalyser';
import { FactCheckEngine } from '../../fact-check/engine';

/**
 * Creates a fully wired FactCheckEngine using OpenAI.
 * Throws if OPENAI_API_KEY is missing.
 */
export function createFactCheckEngine(): FactCheckEngine {
  return new FactCheckEngine(new OpenAIClient());
}

export function createClaimExtractor(): OpenAIClaimExtractor {
  return new OpenAIClaimExtractor();
}

export function createSourceAnalyser(): OpenAISourceAnalyser {
  return new OpenAISourceAnalyser();
}
