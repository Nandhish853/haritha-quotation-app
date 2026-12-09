import { NextRequest, NextResponse } from 'next/server';
import { getAllStores } from '@/lib/db';
import { getAuthorizedStoreIds, requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

/**
 * Returns stores visible to the authenticated user.
 * - SUPER_ADMIN & ALL-scope ADMIN: all active (or all if includeInactive=true) stores
 * - ASSIGNED ADMIN: only assigned active stores
 * - STORE user: only their own store
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const includeInactive = searchParams.get('includeInactive') === 'true' && auth.user.role === 'SUPER_ADMIN';

    const allStores = await getAllStores(includeInactive);
    const allowedStoreIds = getAuthorizedStoreIds(auth.user);

    const stores =
      allowedStoreIds === null
        ? allStores
        : allStores.filter((s) => allowedStoreIds.includes(s.id));

    return NextResponse.json({ stores });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
