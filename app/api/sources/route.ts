/**
 * app/api/sources/route.ts
 *
 * GET /api/sources?verificationId=<uuid>
 *
 * Returns the ranked sources for a completed verification.
 * RLS ensures users can only fetch sources for their own verifications.
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { randomUUID } from 'crypto';
import { createServerClient } from '@/lib/db/client';
import { getSourcesByVerificationId } from '@/lib/db/queries/sources';
import { getVerificationById } from '@/lib/db/queries/verifications';
import type { ApiResponse, SourcesResponse } from '@/lib/types/api';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const requestId = randomUUID();
  const startedAt = Date.now();

  // 1. Auth
  const { userId } = await auth();
  if (!userId) {
    return errorResponse(requestId, 'UNAUTHORIZED', 'Authentication required.', 401);
  }

  // 2. Parse query params
  const { searchParams } = new URL(req.url);
  const verificationId = searchParams.get('verificationId');

  if (!verificationId) {
    return errorResponse(requestId, 'MISSING_PARAM', 'verificationId query parameter is required.', 400);
  }

  const db = createServerClient();

  // 3. Confirm the verification belongs to this user
  const verification = await getVerificationById(db, verificationId);
  if (!verification) {
    return errorResponse(requestId, 'NOT_FOUND', 'Verification not found.', 404);
  }
  if (verification.user_id !== userId) {
    // Return 404 rather than 403 to avoid leaking existence
    return errorResponse(requestId, 'NOT_FOUND', 'Verification not found.', 404);
  }

  // 4. Fetch sources
  const sources = await getSourcesByVerificationId(db, verificationId);

  const response: ApiResponse<SourcesResponse> = {
    ok: true,
    data: {
      sources: sources as any, // SourceRow maps closely to RankedSource
      total: sources.length,
    },
    requestId,
    durationMs: Date.now() - startedAt,
  };

  return NextResponse.json(response, {
    status: 200,
    headers: { 'X-Request-Id': requestId },
  });
}

function errorResponse(
  requestId: string,
  code: string,
  message: string,
  status: number,
): NextResponse {
  const body: ApiResponse<never> = {
    ok: false,
    error: { code, message, retryable: false },
    requestId,
  };
  return NextResponse.json(body, { status });
}
