/**
 * lib/config/index.ts
 *
 * All tunable settings for the app, grouped by concern:
 *   env.ts       — API keys
 *   ai.ts        — models, temperatures, token limits, AI timeouts
 *   pipeline.ts  — pipeline limits, search and image settings
 *   ranking.ts   — the four source-ranking factors and their weights
 *   scoring.ts   — credibility tiers, consensus and verdict confidence
 */

export * from './env';
export * from './ai';
export * from './pipeline';
export * from './scoring';
export * from './ranking';
