/**
 * lib/db/client.ts
 *
 * Two Supabase client factories:
 *
 *  createBrowserClient()  — anon key, safe in the browser and RSC
 *  createServerClient()   — service role key, SERVER ONLY
 *
 * Never import createServerClient() from a component or
 * any file that bundles for the browser.
 *
 * Both are singletons per execution context — calling the
 * factory multiple times returns the same instance.
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from './schema';

// ─────────────────────────────────────────────────────────────
// ENV VALIDATION
// ─────────────────────────────────────────────────────────────

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${key}\n` +
      `Add it to .env.local — see .env.local.example for reference.`,
    );
  }
  return value;
}

// ─────────────────────────────────────────────────────────────
// BROWSER CLIENT  (anon key)
// ─────────────────────────────────────────────────────────────

let browserClientInstance: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Returns the browser-safe Supabase client using the anon key.
 * Row-Level Security enforces access — users can only read/write
 * their own data regardless of what queries they construct.
 *
 * Safe to call in:
 *  - React Client Components
 *  - React Server Components
 *  - Next.js Route Handlers (as a fallback — prefer server client)
 */
export function createBrowserClient() {
  if (browserClientInstance) return browserClientInstance;

  browserClientInstance = createClient<Database>(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    },
  );

  return browserClientInstance;
}

// ─────────────────────────────────────────────────────────────
// SERVER CLIENT  (service role key)
// ─────────────────────────────────────────────────────────────

let serverClientInstance: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Returns the server-only Supabase client using the service role key.
 * This client BYPASSES Row-Level Security — use it only in:
 *  - Next.js Route Handlers (app/api/*)
 *  - Server Actions
 *  - Background jobs / cron
 *
 * NEVER import this in a Client Component or any file that
 * gets bundled for the browser. The service role key would
 * be exposed in the JS bundle.
 *
 * The function name is prefixed with 'create' rather than
 * exported as a singleton so callers are explicit about what
 * they're getting. An ESLint rule (see .eslintrc note below)
 * can enforce that this is never imported from client files.
 */
export function createServerClient() {
  if (serverClientInstance) return serverClientInstance;

  serverClientInstance = createClient<Database>(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    {
      auth: {
        // Service role never needs session management
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );

  return serverClientInstance;
}

/*
 * ESLint note — add this to .eslintrc.json to prevent accidental
 * server client imports in browser code:
 *
 * "no-restricted-imports": ["error", {
 *   "paths": [{
 *     "name": "@/lib/db/client",
 *     "importNames": ["createServerClient"],
 *     "message": "createServerClient uses the service role key — only import in server files."
 *   }]
 * }]
 */
