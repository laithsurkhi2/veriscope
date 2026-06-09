import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { auth, currentUser } from '@clerk/nextjs/server';
import type { ApiResponse, VerifyResponse } from '@/lib/types/api';
import type { VerificationResult, RankedSource } from '@/lib/types/domain';
import { checkUsage, getOrCreateProfile, incrementUsage, isUnlimitedEmail } from '@/lib/db/usage';

const BodySchema = z.object({
  input:     z.string().min(3).max(5000),
  inputType: z.enum(['text', 'url', 'social_post']).default('text'),
  sessionId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const requestId = randomUUID();
  const startedAt = Date.now();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err(requestId, 'INVALID_JSON', 'Request body must be valid JSON.', 400);
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return err(requestId, 'VALIDATION_ERROR', parsed.error.issues.map((i) => i.message).join('; '), 400);
  }

  const { input, inputType, sessionId } = parsed.data;

  // ── Usage limit check ─────────────────────────────────────
  const { userId } = await auth();
  const userEmail: string | null = userId
    ? ((await currentUser())?.emailAddresses[0]?.emailAddress ?? null)
    : null;

  if (userId && !isUnlimitedEmail(userEmail)) {
    try {
      await getOrCreateProfile(userId, userEmail);
      const stats = await checkUsage(userId, userEmail);
      if (!stats.allowed) {
        return err(requestId, 'USAGE_LIMIT_EXCEEDED', 'Monthly investigation limit reached. Upgrade to Pro for more.', 429);
      }
    } catch (e) {
      console.error('[verify] usage check failed:', e);
    }
  }

  try {
    const { runVerificationPipeline } = await import('@/lib/agents/pipeline');
    const result = await runVerificationPipeline({ requestId, rawInput: input, inputType });

    // Persist to Supabase — fire and forget, never blocks the response
    persistResult({ requestId, rawInput: input, inputType, result, sessionId }).catch((e) =>
      console.error('[DB] persist failed:', e),
    );

    // Increment usage for authenticated non-unlimited users
    if (userId && !isUnlimitedEmail(userEmail)) {
      incrementUsage(userId).catch((e) => console.error('[DB] usage increment failed:', e));
    }

    const response: ApiResponse<VerifyResponse> = {
      ok:        true,
      data:      { requestId, result },
      requestId,
      durationMs: Date.now() - startedAt,
    };

    return NextResponse.json(response, { status: 200 });
  } catch (e) {
    console.error('[POST /api/verify]', e);
    return err(requestId, 'INTERNAL', 'An unexpected error occurred.', 500);
  }
}

// ─── Supabase persistence ─────────────────────────────────────

async function persistResult(opts: {
  requestId:  string;
  rawInput:   string;
  inputType:  string;
  result:     VerificationResult;
  sessionId?: string;
}): Promise<void> {
  const { createServerClient } = await import('@/lib/db/client');
  const db = createServerClient();
  const now = new Date().toISOString();

  // ── Map result → DB fields ────────────────────────────────
  const hasVerdict = opts.result.status === 'verified' || opts.result.status === 'contested';

  const verRow = {
    request_id:       opts.requestId,
    session_id:       opts.sessionId ?? null,
    raw_input:        opts.rawInput,
    input_type:       opts.inputType,
    status:           opts.result.status === 'error' ? 'error' : 'completed',
    verdict_label:    hasVerdict ? opts.result.verdict.label : null,
    confidence_score: hasVerdict ? opts.result.verdict.confidence : null,
    short_summary:    hasVerdict ? opts.result.verdict.shortSummary : null,
    long_summary:     hasVerdict ? opts.result.verdict.longSummary  : null,
    nuances:          hasVerdict ? (opts.result.verdict.nuances ?? []) : null,
    processing_ms:    opts.result.processingMs,
    created_at:       now,
    updated_at:       now,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: vRow, error: vErr } = await (db as any)
    .from('verifications')
    .insert(verRow)
    .select('id')
    .single();

  if (vErr || !vRow) {
    console.error('[DB] verifications insert:', vErr?.message);
    return;
  }

  const verificationId = (vRow as { id: string }).id;

  // ── Persist sources ───────────────────────────────────────
  const sources: RankedSource[] = opts.result.sources ?? [];
  if (sources.length > 0) {
    const sourceRows = sources.map((s, i) => ({
      verification_id:   verificationId,
      url:               s.url,
      domain:            s.domain,
      title:             s.title,
      snippet:           s.snippet,
      full_text:         null,
      published_at:      s.publishedAt ?? null,
      fetched_at:        s.fetchedAt ?? now,
      source_type:       s.type ?? 'unknown',
      language:          s.language ?? 'en',
      authors:           s.authors ?? [],
      stance:            s.stance,
      relevance_score:   Math.round(s.relevanceScore ?? 50),
      credibility_score: Math.round(s.credibilityScore ?? 50),
      composite_score:   Math.round(s.compositeScore ?? 50),
      rank_position:     i,
      ranking_factors:   s.rankingFactors ?? null,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: sErr } = await (db as any).from('sources').insert(sourceRows);
    if (sErr) console.error('[DB] sources insert:', sErr.message);
  }
}

function err(requestId: string, code: string, message: string, status: number): NextResponse {
  const body: ApiResponse<never> = { ok: false, error: { code, message, retryable: status >= 500 }, requestId };
  return NextResponse.json(body, { status });
}
