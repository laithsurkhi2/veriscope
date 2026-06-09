import { createServerClient } from './client';

const UNLIMITED_EMAILS = new Set(['surkhilaith@gmail.com']);

export const PLAN_LIMITS = { free: 5, pro: 100, team: 500, enterprise: 999999 } as const;

export interface UsageStats {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  isUnlimited: boolean;
  plan: string;
}

export function isUnlimitedEmail(email?: string | null): boolean {
  return !!email && UNLIMITED_EMAILS.has(email.toLowerCase());
}

export async function getOrCreateProfile(clerkUserId: string, email?: string | null) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createServerClient() as any;

  const { data: existing } = await db
    .from('user_profiles')
    .select('id, clerk_user_id, plan, verifications_used_this_month, verifications_limit')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle();

  if (existing) return existing;

  const unlimited = isUnlimitedEmail(email);
  const { data: created, error } = await db
    .from('user_profiles')
    .insert({
      clerk_user_id: clerkUserId,
      plan: unlimited ? 'enterprise' : 'free',
      verifications_limit: unlimited ? 999999 : PLAN_LIMITS.free,
      verifications_used_this_month: 0,
    })
    .select('id, clerk_user_id, plan, verifications_used_this_month, verifications_limit')
    .single();

  if (error) {
    // Race condition: another request created it first
    if (error.code === '23505') {
      const { data: retried } = await db
        .from('user_profiles')
        .select('id, clerk_user_id, plan, verifications_used_this_month, verifications_limit')
        .eq('clerk_user_id', clerkUserId)
        .single();
      return retried;
    }
    throw new Error(`[usage] create profile failed: ${error.message}`);
  }

  return created;
}

export async function checkUsage(clerkUserId: string, email?: string | null): Promise<UsageStats> {
  if (isUnlimitedEmail(email)) {
    return { allowed: true, used: 0, limit: 999999, remaining: 999999, isUnlimited: true, plan: 'enterprise' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createServerClient() as any;
  const { data: profile } = await db
    .from('user_profiles')
    .select('verifications_used_this_month, verifications_limit, plan')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle();

  if (!profile) {
    return { allowed: true, used: 0, limit: PLAN_LIMITS.free, remaining: PLAN_LIMITS.free, isUnlimited: false, plan: 'free' };
  }

  const used = profile.verifications_used_this_month as number;
  const limit = profile.verifications_limit as number;
  const isUnlimited = limit >= 999999;
  const remaining = isUnlimited ? 999999 : Math.max(0, limit - used);

  return {
    allowed: isUnlimited || remaining > 0,
    used,
    limit,
    remaining,
    isUnlimited,
    plan: profile.plan as string,
  };
}

export async function incrementUsage(clerkUserId: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createServerClient() as any;
  const { data: profile } = await db
    .from('user_profiles')
    .select('id')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle();

  if (!profile?.id) return;

  // Uses the atomic DB function (handles locking)
  await db.rpc('increment_usage', { p_user_id: profile.id });
}
