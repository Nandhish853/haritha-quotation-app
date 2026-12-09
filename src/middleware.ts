import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth/session';

const PUBLIC_PATHS = new Set(['/login', '/super-admin/login']);
const PUBLIC_ASSET_PREFIXES = ['/_next/', '/favicon.ico'];
const PUBLIC_ASSET_EXTENSIONS = ['.png', '.svg', '.jpg', '.jpeg', '.webp', '.ico', '.css', '.js'];

const PUBLIC_AUTH_ROUTES = new Set([
  '/api/auth/login',
  '/api/auth/super-admin/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/admin-recovery/status',
  '/api/auth/admin-recovery/request',
  '/api/auth/admin-recovery/confirm',
]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always allow Next internals & static public image assets
  if (
    PUBLIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    PUBLIC_ASSET_EXTENSIONS.some((ext) => pathname.toLowerCase().endsWith(ext))
  ) {
    return NextResponse.next();
  }

  // Only allow public auth & recovery endpoints; protected endpoints require session
  if (PUBLIC_AUTH_ROUTES.has(pathname)) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (PUBLIC_PATHS.has(pathname)) {
    if (user) {
      return NextResponse.redirect(
        new URL(user.role === 'SUPER_ADMIN' ? '/super-admin' : '/', req.url)
      );
    }
    return NextResponse.next();
  }

  if (!user) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Authentication required. Please log in with your store credentials.' },
        { status: 401 }
      );
    }
    const loginPath = pathname.startsWith('/super-admin') ? '/super-admin/login' : '/login';
    const loginUrl = new URL(loginPath, req.url);
    if (pathname !== '/' && pathname !== '/super-admin') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  // Enforce SUPER_ADMIN-only boundary at Edge layer (backend routes ALSO verify DB role)
  if (pathname.startsWith('/api/super-admin')) {
    if (user.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: Super Admin authority is required for this endpoint.' },
        { status: 403 }
      );
    }
  } else if (pathname.startsWith('/super-admin') && user.role !== 'SUPER_ADMIN') {
    return NextResponse.redirect(new URL('/', req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
