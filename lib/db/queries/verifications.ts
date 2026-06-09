/**
 * lib/db/queries/verifications.ts
 *
 * All database operations for the verifications table.
 * Every function takes a typed Supabase client so it works
 * with both the browser client (RLS-enforced) and the server
 * client (service-role, used in Route Handlers).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, VerificationRow, VerificationInsert, VerificationUpdate } from '../schema';

type DB = SupabaseClient<Database>;

// ─────────────────────────────────────────────────────────────
// CREATE
// ─────────────────────────────────────────────────────────────

export async function createVerification(
  db: DB,
  data: VerificationInsert,
): Promise<VerificationRow> {
  const { data: row, error } = await db
    .from('verifications')
    .insert(data)
    .select()
    .single();

  if (error) throw new DatabaseError('createVerification', error.message, error.code);
  return row;
}

// ─────────────────────────────────────────────────────────────
// READ
// ─────────────────────────────────────────────────────────────

export async function getVerificationById(
  db: DB,
  id: string,
): Promise<VerificationRow | null> {
  const { data, error } = await db
    .from('verifications')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new DatabaseError('getVerificationById', error.message, error.code);
  return data;
}

export async function getVerificationByRequestId(
  db: DB,
  requestId: string,
): Promise<VerificationRow | null> {
  const { data, error } = await db
    .from('verifications')
    .select('*')
    .eq('request_id', requestId)
    .maybeSingle();

  if (error) throw new DatabaseError('getVerificationByRequestId', error.message, error.code);
  return data;
}

export interface GetUserVerificationsOptions {
  limit?: number;
  offset?: number;
  status?: VerificationRow['status'];
}

export async function getUserVerifications(
  db: DB,
  userId: string,
  options: GetUserVerificationsOptions = {},
): Promise<{ rows: VerificationRow[]; total: number }> {
  const { limit = 20, offset = 0, status } = options;

  let query = db
    .from('verifications')
    .select('*', { count: 'exact' })
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) query = query.eq('status', status);

  const { data, error, count } = await query;

  if (error) throw new DatabaseError('getUserVerifications', error.message, error.code);
  return { rows: data ?? [], total: count ?? 0 };
}

// ─────────────────────────────────────────────────────────────
// UPDATE
// ─────────────────────────────────────────────────────────────

export async function updateVerification(
  db: DB,
  id: string,
  update: VerificationUpdate,
): Promise<VerificationRow> {
  const { data, error } = await db
    .from('verifications')
    .update({ ...update, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error) throw new DatabaseError('updateVerification', error.message, error.code);
  return data;
}

export async function markVerificationCompleted(
  db: DB,
  id: string,
  result: {
    verdictLabel: VerificationRow['verdict_label'];
    confidenceScore: number;
    shortSummary: string;
    longSummary: string;
    nuances: string[];
    processingMs: number;
  },
): Promise<VerificationRow> {
  return updateVerification(db, id, {
    status: 'completed',
    verdict_label: result.verdictLabel,
    confidence_score: result.confidenceScore,
    short_summary: result.shortSummary,
    long_summary: result.longSummary,
    nuances: result.nuances,
    processing_ms: result.processingMs,
  });
}

export async function markVerificationError(
  db: DB,
  id: string,
): Promise<VerificationRow> {
  return updateVerification(db, id, { status: 'error' });
}

// ─────────────────────────────────────────────────────────────
// DELETE
// ─────────────────────────────────────────────────────────────

export async function deleteVerification(
  db: DB,
  id: string,
): Promise<void> {
  const { error } = await db
    .from('verifications')
    .delete()
    .eq('id', id);

  if (error) throw new DatabaseError('deleteVerification', error.message, error.code);
}

// ─────────────────────────────────────────────────────────────
// ERROR CLASS
// ─────────────────────────────────────────────────────────────

export class DatabaseError extends Error {
  constructor(
    public readonly operation: string,
    message: string,
    public readonly code?: string,
  ) {
    super(`[DB:${operation}] ${message}${code ? ` (${code})` : ''}`);
    this.name = 'DatabaseError';
  }
}
