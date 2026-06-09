/**
 * lib/db/queries/sources.ts
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, SourceRow, SourceInsert } from '../schema';
import { DatabaseError } from './verifications';

type DB = SupabaseClient<Database>;

export async function insertSources(
  db: DB,
  sources: SourceInsert[],
): Promise<SourceRow[]> {
  if (sources.length === 0) return [];

  const { data, error } = await db
    .from('sources')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .insert(sources as any)
    .select();

  if (error) throw new DatabaseError('insertSources', error.message, error.code);
  return data as SourceRow[];
}

export async function getSourcesByVerificationId(
  db: DB,
  verificationId: string,
): Promise<SourceRow[]> {
  const { data, error } = await db
    .from('sources')
    .select('*')
    .eq('verification_id', verificationId)
    .order('composite_score', { ascending: false });

  if (error) throw new DatabaseError('getSourcesByVerificationId', error.message, error.code);
  return data ?? [];
}
