import { QuotationItem } from '../types';

export interface ItemCalculationResult {
  discountPercent: number;
  discountAmount: number;
  bestPrice: number;
  totalPrice: number;
}

/**
 * Calculates pricing when Discount % is entered by the user
 */
export function calculateFromDiscount(
  mrp: number,
  discountPercent: number,
  qty: number = 1
): ItemCalculationResult {
  const cleanMrp = Math.max(0, mrp || 0);
  const cleanQty = Math.max(1, qty || 1);
  const cleanPct = Math.max(0, Math.min(100, Number(discountPercent) || 0));

  const discountAmount = Math.round((cleanMrp * cleanPct) / 100);
  const bestPrice = Math.max(0, cleanMrp - discountAmount);
  const totalPrice = bestPrice * cleanQty;

  return {
    discountPercent: Number(cleanPct.toFixed(2)),
    discountAmount,
    bestPrice,
    totalPrice,
  };
}

/**
 * Calculates pricing when Best Price is entered by the user
 */
export function calculateFromBestPrice(
  mrp: number,
  bestPrice: number,
  qty: number = 1
): ItemCalculationResult {
  const cleanMrp = Math.max(0, mrp || 0);
  const cleanQty = Math.max(1, qty || 1);
  const cleanBestPrice = Math.max(0, Math.round(Number(bestPrice) || 0));

  const discountAmount = Math.max(0, cleanMrp - cleanBestPrice);
  const discountPercent = cleanMrp > 0
    ? Number((((cleanMrp - cleanBestPrice) / cleanMrp) * 100).toFixed(2))
    : 0;

  const totalPrice = cleanBestPrice * cleanQty;

  return {
    discountPercent,
    discountAmount,
    bestPrice: cleanBestPrice,
    totalPrice,
  };
}

/**
 * Universal item pricing calculator supporting both workflows
 */
export function calculateItemPricing(
  mrp: number,
  discountType: 'PERCENTAGE' | 'FIXED' = 'PERCENTAGE',
  discountValue: number = 0,
  qty: number = 1,
  isManualOverride: boolean = false,
  manualBestPrice?: number
): ItemCalculationResult {
  const cleanMrp = Math.max(0, mrp || 0);
  const cleanQty = Math.max(1, qty || 1);

  if (isManualOverride && manualBestPrice !== undefined && manualBestPrice >= 0) {
    return calculateFromBestPrice(cleanMrp, manualBestPrice, cleanQty);
  }

  if (discountType === 'PERCENTAGE') {
    return calculateFromDiscount(cleanMrp, discountValue, cleanQty);
  } else {
    // Fixed amount discount
    const discountAmount = Math.max(0, Math.min(cleanMrp, Math.round(discountValue || 0)));
    const bestPrice = Math.max(0, cleanMrp - discountAmount);
    const discountPercent = cleanMrp > 0
      ? Number(((discountAmount / cleanMrp) * 100).toFixed(2))
      : 0;
    const totalPrice = bestPrice * cleanQty;

    return {
      discountPercent,
      discountAmount,
      bestPrice,
      totalPrice,
    };
  }
}

export interface QuotationTotals {
  totalQty: number;
  totalMrp: number;
  totalDiscount: number;
  grandTotal: number;
}

/**
 * Aggregates summary grand totals across all quotation items using the FINAL USER-EDITED values
 */
export function calculateQuotationTotals(items: QuotationItem[]): QuotationTotals {
  return items.reduce(
    (acc, item) => {
      const qty = item.qty || 1;
      const mrp = item.mrp || 0;
      const bestPrice = item.bestPrice !== undefined ? item.bestPrice : mrp;
      const itemTotalPrice = item.totalPrice !== undefined ? item.totalPrice : bestPrice * qty;
      const itemTotalMrp = mrp * qty;
      const itemTotalDiscount = Math.max(0, (mrp - bestPrice) * qty);

      return {
        totalQty: acc.totalQty + qty,
        totalMrp: acc.totalMrp + itemTotalMrp,
        totalDiscount: acc.totalDiscount + itemTotalDiscount,
        grandTotal: acc.grandTotal + itemTotalPrice,
      };
    },
    { totalQty: 0, totalMrp: 0, totalDiscount: 0, grandTotal: 0 }
  );
}
