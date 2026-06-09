/**
 * lib/db/queries/users.ts
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, UserProfileRow } from '../schema';
import { DatabaseError } from './verifications';

type DB = SupabaseClient<Database>;

export async function getUserProfile(
  db: DB,
  userId: string,
): Promise<UserProfileRow | null> {
  const { data, error } = await db
    .from('user_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new DatabaseError('getUserProfile', error.message, error.code);
  return data;
}

export async function upsertUserProfile(
  db: DB,
  userId: string,
  clerkUserId: string,
): Promise<UserProfileRow> {
  const { data, error } = await db
    .from('user_profiles')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .upsert(
      { id: userId, clerk_user_id: clerkUserId } as any,
      { onConflict: 'id', ignoreDuplicates: true },
    )
    .select()
    .single();

  if (error) throw new DatabaseError('upsertUserProfile', error.message, error.code);
  return data;
}

/**
 * Atomically checks and increments the user's monthly usage counter.
 * Uses a Postgres function to avoid race conditions.
 */
export async function checkAndIncrementUsage(
  db: DB,
  userId: string,
): Promise<{ allowed: boolean; remaining: number }> {
  const { data, error } = await db
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .rpc('increment_usage' as any, { p_user_id: userId })
    .single();

  if (error) throw new DatabaseError('checkAndIncrementUsage', error.message, error.code);

  const row = data as { allowed: boolean; remaining: number };
  return { allowed: row.allowed, remaining: row.remaining };
}

export async function getUserStats(
  db: DB,
  userId: string,
): Promise<{ totalVerifications: number; thisMonth: number; plan: string; remaining: number }> {
  const { data, error } = await db
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .rpc('get_user_stats' as any, { p_user_id: userId })
    .single();

  if (error) throw new DatabaseError('getUserStats', error.message, error.code);

  const row = data as {
    total_verifications: number;
    this_month: number;
    plan: string;
    remaining: number;
  };

  return {
    totalVerifications: row.total_verifications,
    thisMonth: row.this_month,
    plan: row.plan,
    remaining: row.remaining,
  };
}

export async function logUsageEvent(
  db: DB,
  event: Database['public']['Tables']['usage_events']['Insert'],
): Promise<void> {
  const { error } = await db.from('usage_events').insert(event);
  if (error) throw new DatabaseError('logUsageEvent', error.message, error.code);
}
