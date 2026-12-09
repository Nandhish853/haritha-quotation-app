import { Brand, OfficialProduct } from '../types';
import { getCachedProduct, saveCachedProduct } from '../db';
import { fetchBoschProduct } from './boschProductService';
import { fetchSiemensProduct } from './siemensProductService';
import { inferBrandFromModel, normalizeModelNumber } from '../utils/modelNormalizer';

export async function searchOfficialProduct(
  rawModel: string,
  preferredBrand?: Brand | 'AUTO',
  forceRefresh: boolean = false
): Promise<{ product: OfficialProduct | null; message?: string; fromCache?: boolean }> {
  const model = normalizeModelNumber(rawModel);
  if (!model) {
    return { product: null, message: 'Please enter a valid model number.' };
  }

  // 1. Check DB Cache unless forceRefresh is requested
  if (!forceRefresh) {
    const cached = await getCachedProduct(model);
    if (cached) {
      return { product: cached, fromCache: true };
    }
  }

  // 2. Determine search order
  let brand = preferredBrand || 'AUTO';
  if (brand === 'AUTO') {
    const inferred = inferBrandFromModel(model);
    if (inferred) brand = inferred;
  }

  let product: OfficialProduct | null = null;

  if (brand === 'BOSCH') {
    product = await fetchBoschProduct(model);
    if (!product) {
      // Fallback: check if it might be Siemens
      product = await fetchSiemensProduct(model);
    }
  } else if (brand === 'SIEMENS') {
    product = await fetchSiemensProduct(model);
    if (!product) {
      // Fallback: check if it might be Bosch
      product = await fetchBoschProduct(model);
    }
  } else {
    // Auto: Search Bosch first, then Siemens in parallel
    const [boschRes, siemensRes] = await Promise.allSettled([
      fetchBoschProduct(model),
      fetchSiemensProduct(model)
    ]);

    if (boschRes.status === 'fulfilled' && boschRes.value) {
      product = boschRes.value;
    } else if (siemensRes.status === 'fulfilled' && siemensRes.value) {
      product = siemensRes.value;
    }
  }

  if (product) {
    // Save to persistent database cache
    await saveCachedProduct(product);
    return { product, fromCache: false };
  }

  return {
    product: null,
    message: 'Product not found on the official Bosch or Siemens website.'
  };
}
