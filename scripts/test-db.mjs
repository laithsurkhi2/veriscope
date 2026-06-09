/**
 * Quick Supabase connectivity test.
 * Run: node scripts/test-db.mjs
 */

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Load .env.local manually (no dotenv dependency needed)
const envPath = resolve(process.cwd(), '.env.local');
const envVars = Object.fromEntries(
  readFileSync(envPath, 'utf8')
    .split('\n')
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
    })
);

const url     = envVars['NEXT_PUBLIC_SUPABASE_URL'];
const srvKey  = envVars['SUPABASE_SERVICE_ROLE_KEY'];

if (!url || !srvKey) {
  console.error('❌  Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const db = createClient(url, srvKey, { auth: { persistSession: false } });

async function run() {
  console.log('🔌  Connecting to', url, '\n');

  // ── 1. Check tables exist ──────────────────────────────────
  const tables = ['verifications', 'sources', 'claims', 'image_analyses', 'user_profiles', 'usage_events'];
  console.log('── Table check ──────────────────────────────────────');
  for (const t of tables) {
    const { error } = await db.from(t).select('id').limit(1);
    if (error) {
      console.log(`  ❌  ${t.padEnd(20)} ${error.message}`);
    } else {
      console.log(`  ✅  ${t}`);
    }
  }

  // ── 2. Insert a test verification ─────────────────────────
  console.log('\n── Insert test ──────────────────────────────────────');
  const requestId = randomUUID();
  const { data: inserted, error: insertErr } = await db
    .from('verifications')
    .insert({
      request_id:    requestId,
      session_id:    'test-session',
      raw_input:     'DB connectivity test',
      input_type:    'text',
      status:        'completed',
      verdict_label: 'TRUE',
      confidence_score: 99,
      short_summary: 'Test row',
    })
    .select('id, request_id')
    .single();

  if (insertErr) {
    console.log('  ❌  Insert failed:', insertErr.message);
    process.exit(1);
  }
  console.log('  ✅  Inserted row:', inserted.id);

  // ── 3. Read it back ────────────────────────────────────────
  const { data: fetched, error: fetchErr } = await db
    .from('verifications')
    .select('id, verdict_label, short_summary')
    .eq('id', inserted.id)
    .single();

  if (fetchErr) {
    console.log('  ❌  Read failed:', fetchErr.message);
  } else {
    console.log('  ✅  Read back:', fetched);
  }

  // ── 4. Clean up ────────────────────────────────────────────
  const { error: delErr } = await db.from('verifications').delete().eq('id', inserted.id);
  if (delErr) {
    console.log('  ⚠️   Cleanup failed (row left in DB):', delErr.message);
  } else {
    console.log('  🧹  Test row deleted');
  }

  console.log('\n✅  Supabase is working correctly.\n');
}

run().catch(e => {
  console.error('\n❌  Unexpected error:', e.message);
  process.exit(1);
});
