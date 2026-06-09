import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import type { ApiResponse, VerifyResponse } from '@/lib/types/api';

const BodySchema = z.object({
  input: z.string().min(3).max(5000),
  inputType: z.enum(['text', 'url', 'social_post']).default('text'),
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

  const { input, inputType } = parsed.data;

  try {
    const { runVerificationPipeline } = await import('@/lib/agents/pipeline');
    const result = await runVerificationPipeline({ requestId, rawInput: input, inputType });

    const response: ApiResponse<VerifyResponse> = {
      ok: true,
      data: { requestId, result },
      requestId,
      durationMs: Date.now() - startedAt,
    };

    return NextResponse.json(response, { status: 200 });
  } catch (e) {
    console.error('[POST /api/verify]', e);
    return err(requestId, 'INTERNAL', 'An unexpected error occurred.', 500);
  }
}

function err(requestId: string, code: string, message: string, status: number): NextResponse {
  const body: ApiResponse<never> = { ok: false, error: { code, message, retryable: status >= 500 }, requestId };
  return NextResponse.json(body, { status });
}
