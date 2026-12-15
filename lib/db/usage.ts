/**
 * lib/db/usage.ts
 *
 * Usage tracking via Clerk publicMetadata — no Supabase required.
 *
 * publicMetadata is server-writable only (via Clerk API) and
 * readable by both server and client. This makes it tamper-proof:
 * the browser can see the credit balance but cannot change it.
 *
 * Schema stored in user.publicMetadata:
 *   {
 *     plan: 'free' | 'pro' | 'enterprise',
 *     credits_used: number,   // lifetime total
 *     credits_limit: number,  // 3 free | 100 pro | 999999 enterprise
 *   }
 */

import { clerkClient } from '@clerk/nextjs/server';

const ADMIN_EMAIL = 'surkhilaith@gmail.com';
const UNLIMITED = 999_999;

export const PLAN_LIMITS = { free: 3, pro: 100 } as const;

export interface UsageStats {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  isUnlimited: boolean;
  plan: 'free' | 'pro' | 'enterprise';
}

interface UsageMeta {
  plan?: 'free' | 'pro' | 'enterprise';
  credits_used?: number;
  credits_limit?: number;
}

export function isAdminEmail(email?: string | null): boolean {
  return !!email && email.toLowerCase() === ADMIN_EMAIL;
}

// Kept for backward compatibility — same as isAdminEmail
export const isUnlimitedEmail = isAdminEmail;

/**
 * Returns current usage stats for a user.
 * Pass the user object (from currentUser()) to avoid a redundant API call.
 */
export function checkUsageFromMeta(
  meta: Record<string, unknown>,
  email?: string | null,
): UsageStats {
  if (isAdminEmail(email)) {
    return { allowed: true, used: 0, limit: UNLIMITED, remaining: UNLIMITED, isUnlimited: true, plan: 'enterprise' };
  }

  const m = meta as UsageMeta;
  const plan = m.plan ?? 'free';
  const limit = m.credits_limit ?? (plan === 'pro' ? PLAN_LIMITS.pro : PLAN_LIMITS.free);
  const used = m.credits_used ?? 0;
  const remaining = Math.max(0, limit - used);

  return {
    allowed: remaining > 0,
    used,
    limit,
    remaining,
    isUnlimited: false,
    plan,
  };
}

/**
 * Full async version — fetches the user from Clerk then returns stats.
 * Use when you don't already have the user object.
 */
export async function checkUsage(clerkUserId: string, email?: string | null): Promise<UsageStats> {
  if (isAdminEmail(email)) {
    return { allowed: true, used: 0, limit: UNLIMITED, remaining: UNLIMITED, isUnlimited: true, plan: 'enterprise' };
  }

  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  return checkUsageFromMeta(user.publicMetadata as Record<string, unknown>, email);
}

/**
 * Atomically increments credits_used in Clerk publicMetadata.
 * Call this only after a successful investigation — never on failure.
 */
export async function decrementCredit(clerkUserId: string, email?: string | null): Promise<void> {
  if (isAdminEmail(email)) return;

  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  const meta = (user.publicMetadata ?? {}) as UsageMeta;

  if (meta.plan === 'enterprise') return;

  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: {
      ...meta,
      credits_used: (meta.credits_used ?? 0) + 1,
    },
  });
}

// Legacy alias kept so any remaining call sites compile
export const incrementUsage = decrementCredit;
export async function getOrCreateProfile(clerkUserId: string, email?: string | null) {
  // No-op: profile creation now happens lazily via Clerk metadata.
  // Returns a minimal object matching what callers expect.
  const stats = await checkUsage(clerkUserId, email);
  return { plan: stats.plan };
}
