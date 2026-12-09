import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { AuthUser, Quotation } from '../types';
import { SESSION_COOKIE_NAME, verifySessionToken } from './session';
import { getStoreAccountById, resolveStoreInput } from '../db';

/**
 * Extracts and verifies the authenticated user from the HTTP-only session cookie,
 * always re-hydrating role, activation status, permissions, and assigned stores from the database.
 */
export async function getSessionUser(req?: NextRequest): Promise<AuthUser | null> {
  const token = req
    ? req.cookies.get(SESSION_COOKIE_NAME)?.value
    : cookies().get(SESSION_COOKIE_NAME)?.value;

  const verified = await verifySessionToken(token);
  if (!verified) return null;

  const account = await getStoreAccountById(verified.id);
  if (!account || !account.isActive) {
    return null;
  }

  // If this is a STORE account whose store was deactivated, invalidate access immediately
  if (account.role === 'STORE' && account.storeId) {
    const store = await resolveStoreInput(account.storeId);
    if (store && store.isActive === false) {
      return null;
    }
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
    fullName: account.fullName || '',
    email: account.email || '',
    storeScope: account.role === 'SUPER_ADMIN' ? 'ALL' : account.storeScope || 'ALL',
    assignedStoreIds: account.assignedStoreIds || [],
    permissions: account.permissions || [],
  };
}

export function hasAdminAccess(user: AuthUser): boolean {
  return user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
}

/**
 * Returns null if the user has global store access, or an explicit list of allowed store IDs.
 */
export function getAuthorizedStoreIds(user: AuthUser): string[] | null {
  if (user.role === 'SUPER_ADMIN') return null;
  if (user.role === 'ADMIN') {
    if (user.storeScope === 'ASSIGNED') {
      return user.assignedStoreIds || [];
    }
    return null;
  }
  return user.storeId ? [user.storeId] : [];
}

export function canAccessStore(user: AuthUser, storeId?: string | null): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (!storeId) return user.role === 'ADMIN' && user.storeScope !== 'ASSIGNED';
  if (user.role === 'ADMIN') {
    if (user.storeScope !== 'ASSIGNED') return true;
    return (user.assignedStoreIds || []).includes(storeId);
  }
  return user.storeId === storeId;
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
  if (!hasAdminAccess(auth.user)) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Forbidden: Administrator access is required for this action.' },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}

export async function requireSuperAdmin(
  req?: NextRequest
): Promise<{ user: AuthUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth;
  if (auth.user.role !== 'SUPER_ADMIN') {
    return {
      errorResponse: NextResponse.json(
        { error: 'Forbidden: Super Admin authority is required for this action.' },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}

/**
 * Enforces strict store-level ownership:
 * - SUPER_ADMIN can access any quotation across all stores.
 * - ADMIN with ALL scope can access any quotation; scoped ADMIN can access ONLY assigned stores.
 * - A STORE user can access ONLY quotations whose storeId matches their authenticated storeId
 *   and are not flagged for admin review.
 */
export function canAccessQuotation(user: AuthUser, quotation: Quotation): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.role === 'ADMIN') {
    if (user.storeScope !== 'ASSIGNED') return true;
    if (quotation.needsStoreReview) return false;
    return !!quotation.storeId && (user.assignedStoreIds || []).includes(quotation.storeId);
  }
  if (!user.storeId) return false;
  if (quotation.needsStoreReview) return false;
  return quotation.storeId === user.storeId;
}
