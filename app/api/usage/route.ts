import { NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { checkUsageFromMeta, isAdminEmail } from '@/lib/db/usage';

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ authenticated: false, usage: null });
  }

  try {
    const user = await currentUser();
    const email = user?.emailAddresses[0]?.emailAddress ?? null;

    const usage = checkUsageFromMeta(
      (user?.publicMetadata ?? {}) as Record<string, unknown>,
      email,
    );

    return NextResponse.json({
      authenticated: true,
      plan: usage.plan,
      usage,
    });
  } catch (e) {
    console.error('[GET /api/usage]', e);
    return NextResponse.json({ authenticated: true, plan: 'free', usage: null }, { status: 500 });
  }
}
