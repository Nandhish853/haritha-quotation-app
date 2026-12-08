import { NextRequest, NextResponse } from 'next/server';
import { deleteSalesPerson } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.errorResponse) return auth.errorResponse;

    const deleted = deleteSalesPerson(params.id);
    if (!deleted) {
      return NextResponse.json({ error: 'Sales person not found.' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
