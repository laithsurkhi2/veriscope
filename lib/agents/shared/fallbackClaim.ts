/**
 * lib/agents/shared/fallbackClaim.ts
 *
 * Placeholder Claim returned in error/unverifiable results when no real
 * claim could be extracted. Shared by both text pipelines.
 */

import { randomUUID } from 'crypto';
import type { Claim } from '../../types/domain';
import { toISODateString } from '../../types/domain';

export function fallbackClaim(rawText: string): Claim {
  return {
    id: randomUUID(),
    rawText,
    normalizedText: rawText,
    type: 'unclassified',
    extractedAt: toISODateString(new Date().toISOString()),
    language: 'en',
    entities: [],
    keywords: [],
  };
}
