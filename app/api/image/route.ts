/**
 * app/api/image/route.ts
 *
 * POST /api/image
 * Accepts multipart/form-data with a single image file,
 * runs the Gemini image analysis pipeline, and returns the result.
 * Consumes one credit on success.
 */

import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { auth, currentUser } from '@clerk/nextjs/server';
import { checkUsageFromMeta, decrementCredit, isAdminEmail } from '@/lib/db/usage';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
]);
const MAX_SIZE_BYTES = 20 * 1024 * 1024;

const MIME_TO_FORMAT: Record<string, 'jpeg' | 'png' | 'webp' | 'gif' | 'avif'> = {
  'image/jpeg': 'jpeg',
  'image/png':  'png',
  'image/webp': 'webp',
  'image/gif':  'gif',
  'image/avif': 'avif',
};

export async function POST(req: NextRequest): Promise<NextResponse> {
  const requestId = randomUUID();
  const startedAt = Date.now();

  // ── Auth + credit check ───────────────────────────────────
  const { userId } = await auth();
  let userEmail: string | null = null;

  if (userId) {
    const user = await currentUser();
    userEmail = user?.emailAddresses[0]?.emailAddress ?? null;

    if (!isAdminEmail(userEmail)) {
      const stats = checkUsageFromMeta(
        (user?.publicMetadata ?? {}) as Record<string, unknown>,
        userEmail,
      );
      if (!stats.allowed) {
        return NextResponse.json(
          { ok: false, error: { code: 'USAGE_LIMIT_EXCEEDED', message: 'Free plan limit reached. Upgrade to Pro to continue.' } },
          { status: 429 },
        );
      }
    }
  }

  // ── Parse form data ───────────────────────────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return err(400, 'INVALID_FORM', 'Expected multipart/form-data.');
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return err(400, 'MISSING_FILE', 'FormData must include a field named "file".');
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return err(415, 'UNSUPPORTED_FORMAT', `Unsupported type: ${file.type}. Accepted: jpeg, png, webp.`);
  }

  if (file.size > MAX_SIZE_BYTES) {
    return err(413, 'FILE_TOO_LARGE', `File exceeds 20 MB (received ${(file.size / 1_048_576).toFixed(1)} MB).`);
  }

  const question = formData.get('question');
  const userQuestion = typeof question === 'string' ? question.trim() : undefined;

  try {
    const { runImageAnalysisPipeline } = await import('@/lib/agents/image/pipeline');
    const fileBuffer = await file.arrayBuffer();

    const result = await runImageAnalysisPipeline({
      buffer:    Buffer.from(fileBuffer),
      format:    MIME_TO_FORMAT[file.type] ?? 'jpeg',
      sizeBytes: file.size,
      filename:  file.name,
    }, userQuestion || undefined);

    // Decrement one credit on success
    if (userId && !isAdminEmail(userEmail)) {
      decrementCredit(userId, userEmail).catch((e) =>
        console.error('[image] credit decrement failed:', e),
      );
    }

    return NextResponse.json({
      ok: true,
      data: { requestId, filename: file.name, question: userQuestion, result },
      requestId,
      durationMs: Date.now() - startedAt,
    });
  } catch (e) {
    console.error('[POST /api/image]', e);
    return err(500, 'INTERNAL', e instanceof Error ? e.message : 'Image analysis failed.');
  }
}

function err(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}
