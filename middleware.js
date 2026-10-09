import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';

// Every page and API route needs the login cookie, except the login page itself,
// the login/logout API, and Vercel Cron's daily calendar sync (which sends CRON_SECRET).
export async function middleware(request) {
  const { pathname, search } = request.nextUrl;

  if (pathname === '/login' || pathname.startsWith('/api/auth/')) return NextResponse.next();

  const cron = String(process.env.CRON_SECRET || '').trim();
  if (cron && pathname === '/api/calendar/sync' && request.headers.get('authorization') === 'Bearer ' + cron) {
    return NextResponse.next();
  }

  if (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = pathname === '/' ? '' : '?next=' + encodeURIComponent(pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|txt)$).*)'],
};
