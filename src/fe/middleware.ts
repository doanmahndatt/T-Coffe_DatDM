import { NextResponse, type NextRequest } from 'next/server';

/**
 * Internal screens need a session cookie. This only saves a round trip: the cookie is verified by
 * every API call, which is the real check (REQ-ACC-03).
 */
export function middleware(req: NextRequest) {
  if (!req.cookies.has('tc_session')) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/me/:path*', '/owner/:path*', '/menu', '/setup'],
};
