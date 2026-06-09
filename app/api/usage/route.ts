import { NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { getOrCreateProfile, checkUsage } from '@/lib/db/usage';

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ authenticated: false, usage: null });
  }

  try {
    const user = await currentUser();
    const email = user?.emailAddresses[0]?.emailAddress ?? null;

    const profile = await getOrCreateProfile(userId, email);
    const usage = await checkUsage(userId, email);

    return NextResponse.json({
      authenticated: true,
      plan: profile?.plan ?? 'free',
      usage,
    });
  } catch (e) {
    console.error('[GET /api/usage]', e);
    return NextResponse.json({ authenticated: true, plan: 'free', usage: null }, { status: 500 });
  }
}
