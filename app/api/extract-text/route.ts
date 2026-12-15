/**
 * app/api/extract-text/route.ts
 *
 * POST /api/extract-text
 * Accepts multipart/form-data with one image, reads the claim written in it,
 * and returns { text, claim }. The page then sends the claim to /api/verify,
 * so it is checked exactly like typed text. No credit is used here — the
 * credit is used by /api/verify when the claim is checked.
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { checkUsageFromMeta, isAdminEmail } from '@/lib/db/usage';
import { extractClaimFromImage } from '@/lib/services/image/textExtraction';
import { IMAGE } from '@/lib/config/pipeline';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export async function POST(req: NextRequest): Promise<NextResponse> {
  // Same sign-in / plan check as the other endpoints, so the limit is shown before any work
  const { userId } = await auth();
  if (userId) {
    const user = await currentUser();
    const email = user?.emailAddresses[0]?.emailAddress ?? null;
    if (!isAdminEmail(email)) {
      const stats = checkUsageFromMeta((user?.publicMetadata ?? {}) as Record<string, unknown>, email);
      if (!stats.allowed) return err(429, 'USAGE_LIMIT_EXCEEDED', 'Free plan limit reached. Upgrade to Pro to continue.');
    }
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return err(400, 'INVALID_FORM', 'Expected multipart/form-data.');
  }
  const file = formData.get('file');
  if (!(file instanceof File)) return err(400, 'MISSING_FILE', 'FormData must include a field named "file".');
  if (!ALLOWED_MIME_TYPES.has(file.type)) return err(415, 'UNSUPPORTED_FORMAT', 'Use a JPG, PNG or WEBP image.');
  if (file.size > IMAGE.maxSizeBytes) return err(413, 'FILE_TOO_LARGE', 'The image must be under 20 MB.');

  const result = await extractClaimFromImage(Buffer.from(await file.arrayBuffer()), file.type);
  if (!result.ok) {
    const status = result.code === 'NO_TEXT' ? 422 : 502;
    return err(status, result.code, result.message);
  }
  return NextResponse.json({ ok: true, text: result.text, claim: result.claim });
}

function err(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}
