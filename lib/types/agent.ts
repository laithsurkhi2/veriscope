/**
 * lib/types/agent.ts
 *
 * Types for the verification agent pipeline.
 * Each node in the pipeline receives an AgentContext and
 * returns a (possibly enriched) AgentContext.
 */

import type {
  Claim,
  RankedSource,
  Verdict,
  VerificationErrorDetail,
  ImageInput,
} from './domain';

// ─────────────────────────────────────────────────────────────
// PIPELINE CONTEXT
// ─────────────────────────────────────────────────────────────

/** Mutable context threaded through all pipeline nodes */
export interface AgentContext {
  readonly requestId: string;
  readonly startedAt: number; // Date.now()

  // Input
  readonly rawInput: string;
  readonly inputType: 'text' | 'url' | 'social_post' | 'image';
  readonly imageInput?: ImageInput;

  // Populated incrementally by pipeline nodes
  claims: Claim[];
  fetchedSources: import('./domain').Source[];
  rankedSources: RankedSource[];
  verdict: Verdict | null;
  error: VerificationErrorDetail | null;

  // Execution telemetry
  readonly nodeTimings: NodeTiming[];
  readonly warnings: string[];
}

export interface NodeTiming {
  readonly nodeName: string;
  readonly startedAt: number;
  readonly completedAt: number;
  readonly durationMs: number;
}

// ─────────────────────────────────────────────────────────────
// PIPELINE NODE
// ─────────────────────────────────────────────────────────────

/**
 * A pipeline node is a pure async function:
 *   AgentContext → AgentContext
 *
 * Nodes must never mutate the context in-place.
 * They return a new (spread) context with enriched fields.
 */
export type AgentNode = (ctx: AgentContext) => Promise<AgentContext>;

export interface PipelineOptions {
  /** Hard timeout for the entire pipeline in ms */
  readonly timeoutMs: number;
  /** Whether to continue past a node error (where safe) */
  readonly continueOnNodeError: boolean;
  /** Nodes to skip by name — useful for testing */
  readonly skipNodes?: string[];
}

// ─────────────────────────────────────────────────────────────
// CLAIM EXTRACTION
// ─────────────────────────────────────────────────────────────

export interface ClaimExtractionInput {
  readonly text: string;
  readonly language: string;
  readonly context?: string;
}

export interface ClaimExtractionResult {
  readonly claims: Claim[];
  readonly inputLanguage: string;
  readonly processingMs: number;
}

// ─────────────────────────────────────────────────────────────
// CROSS-REFERENCE
// ─────────────────────────────────────────────────────────────

export interface CrossReferenceInput {
  readonly claim: Claim;
  readonly sources: RankedSource[];
}

export interface CrossReferenceResult {
  readonly supportingCount: number;
  readonly contradictingCount: number;
  readonly neutralCount: number;
  readonly consensusStrength: 'strong' | 'moderate' | 'weak' | 'none';
  readonly conflictDescription: string | null;
}
