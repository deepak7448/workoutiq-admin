/* Route protection (Next 16 "proxy", formerly middleware): an admin page without a usable NextAuth session goes to
   Sign in, which returns to the page afterwards (?next=, checked by safeNext). A session past its end (12 hours, or
   the Remember me days) counts as none, as in the forwarder; Sign in then says why (?ended=) and ends it. The role
   is checked per area by the shell and, for every call, by the backend. */
import { getToken } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import { sessionEndReason } from '@/server/auth';
import { readEnv } from '@/server/env';

export async function proxy(req: NextRequest) {
  const env = readEnv();
  const secure = env.authUrl.startsWith('https://');
  const token = await getToken({ req, secret: env.authSecret, secureCookie: secure });
  const ended = token?.user ? sessionEndReason(token) : null;
  if (token?.user && !ended) return NextResponse.next();
  const to = new URL('/sign-in', req.url);
  to.searchParams.set('next', req.nextUrl.pathname + req.nextUrl.search);
  if (ended) to.searchParams.set('ended', ended);
  return NextResponse.redirect(to);
}

export const config = {
  // every page except Sign in, NextAuth / API routes, Next's files, the icons and the theme script (Sign in needs it)
  matcher: ['/((?!sign-in|api/|_next/|favicon.ico|icon|apple-icon|manifest|theme-init\\.js$|.*\\.(?:png|svg|ico|txt)$).*)'],
};
