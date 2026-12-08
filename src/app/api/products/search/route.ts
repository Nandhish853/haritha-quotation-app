import { NextRequest, NextResponse } from 'next/server';
import { searchOfficialProduct } from '@/lib/services/productSearchService';
import { Brand } from '@/lib/types';
import { requireAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    const model = searchParams.get('model');
    const brand = (searchParams.get('brand') as Brand | 'AUTO') || 'AUTO';
    const refresh = searchParams.get('refresh') === 'true';

    if (!model || !model.trim()) {
      return NextResponse.json({ error: 'Model number is required' }, { status: 400 });
    }

    const result = await searchOfficialProduct(model, brand, refresh);

    if (!result.product) {
      return NextResponse.json({
        found: false,
        message: result.message || 'Product not found on the official website.'
      }, { status: 404 });
    }

    return NextResponse.json({
      found: true,
      fromCache: result.fromCache,
      product: result.product
    });
  } catch (error: any) {
    console.error('Error searching product:', error);
    return NextResponse.json({
      found: false,
      error: error.message || 'Failed to search product'
    }, { status: 500 });
  }
}
