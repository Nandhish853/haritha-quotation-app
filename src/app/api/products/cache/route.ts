import { NextRequest, NextResponse } from 'next/server';
import { getAllCachedProducts } from '@/lib/db';
import { searchOfficialProduct } from '@/lib/services/productSearchService';
import { requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const products = await getAllCachedProducts();
    return NextResponse.json({ products });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json();
    const { model, brand } = body;

    if (!model) {
      return NextResponse.json({ error: 'Model number is required' }, { status: 400 });
    }

    const result = await searchOfficialProduct(model, brand || 'AUTO', true);

    if (!result.product) {
      return NextResponse.json({
        success: false,
        message: 'Could not refresh product from official website'
      }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      product: result.product
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
