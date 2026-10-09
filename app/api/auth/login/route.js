import { NextResponse } from 'next/server';
import { SESSION_COOKIE, checkPassword, createSessionToken, passwordConfigured, sessionCookieOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Lets the login page say whether a password has been set up yet.
export async function GET() {
  return NextResponse.json({ configured: passwordConfigured() });
}

export async function POST(request) {
  if (!passwordConfigured()) {
    return NextResponse.json(
      { error: 'No password is set up yet. Add ADMIN_PASSWORD in Vercel → Settings → Environment Variables, then redeploy.' },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  if (!(await checkPassword(body && body.password))) {
    // A short pause makes guessing passwords slow.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return NextResponse.json({ error: 'That password is not right.' }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await createSessionToken(), sessionCookieOptions());
  return response;
}
