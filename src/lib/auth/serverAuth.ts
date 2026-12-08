import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { AuthUser, Quotation } from '../types';
import { SESSION_COOKIE_NAME, verifySessionToken } from './session';
import { getStoreAccountById } from '../db';

/**
 * Extracts and verifies the authenticated store/admin user from the HTTP-only session cookie.
 */
export async function getSessionUser(req?: NextRequest): Promise<AuthUser | null> {
  const token = req
    ? req.cookies.get(SESSION_COOKIE_NAME)?.value
    : cookies().get(SESSION_COOKIE_NAME)?.value;

  const verified = await verifySessionToken(token);
  if (!verified) return null;

  const account = getStoreAccountById(verified.id);
  if (!account || !account.isActive) {
    return null;
  }

  const dbTokenVersion = typeof account.tokenVersion === 'number' ? account.tokenVersion : 1;
  const sessionTokenVersion = typeof verified.tokenVersion === 'number' ? verified.tokenVersion : 1;
  if (dbTokenVersion !== sessionTokenVersion) {
    return null;
  }

  return {
    id: account.id,
    username: account.username,
    role: account.role,
    storeId: account.storeId,
    storeName: account.storeName,
    tokenVersion: dbTokenVersion,
  };
}

export async function requireAuth(
  req?: NextRequest
): Promise<{ user: AuthUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Authentication required. Please log in with your store credentials.' },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireAdmin(
  req?: NextRequest
): Promise<{ user: AuthUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth;
  if (auth.user.role !== 'ADMIN') {
    return {
      errorResponse: NextResponse.json(
        { error: 'Forbidden: Administrator access is required for this action.' },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}

/**
 * Enforces strict store-level ownership:
 * - Admin can access any quotation across stores.
 * - A store user can access ONLY quotations whose storeId matches their authenticated storeId
 *   and are not flagged for admin review.
 */
export function canAccessQuotation(user: AuthUser, quotation: Quotation): boolean {
  if (user.role === 'ADMIN') return true;
  if (!user.storeId) return false;
  if (quotation.needsStoreReview) return false;
  return quotation.storeId === user.storeId;
}
