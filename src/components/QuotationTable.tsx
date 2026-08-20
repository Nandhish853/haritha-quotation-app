'use client';

import React from 'react';
import { Trash2, Image as ImageIcon } from 'lucide-react';
import { QuotationItem } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { calculateFromDiscount, calculateFromBestPrice } from '@/lib/utils/calculations';

interface QuotationTableProps {
  items: QuotationItem[];
  onUpdateItem: (index: number, updated: QuotationItem) => void;
  onRemoveItem: (index: number) => void;
}

export default function QuotationTable({ items, onUpdateItem, onRemoveItem }: QuotationTableProps) {
  if (items.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-slate-200 p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
          <ImageIcon className="w-6 h-6" />
        </div>
        <h3 className="font-semibold text-slate-700 text-sm sm:text-base">No Appliances Added Yet</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
          Search for a Bosch or Siemens model number above (e.g. <span className="font-mono font-bold text-slate-700">PNV9B6G20I</span>) to retrieve official details, images, and prices.
        </p>
      </div>
    );
  }

  const handleQtyChange = (index: number, newQty: number) => {
    const item = items[index];
    const cleanQty = Math.max(1, newQty || 1);
    const totalPrice = (item.bestPrice || 0) * cleanQty;

    onUpdateItem(index, {
      ...item,
      qty: cleanQty,
      totalPrice,
    });
  };

  const handleMrpChange = (index: number, newMrp: number) => {
    const item = items[index];
    const cleanMrp = Math.max(0, newMrp || 0);
    const calc = calculateFromDiscount(cleanMrp, item.discountValue !== undefined ? item.discountValue : 0, item.qty);

    onUpdateItem(index, {
      ...item,
      mrp: cleanMrp,
      discountAmount: calc.discountAmount,
      bestPrice: calc.bestPrice,
      totalPrice: calc.totalPrice,
    });
  };

  const handleDiscountChange = (index: number, newDiscountPct: number) => {
    const item = items[index];
    const cleanPct = Math.max(0, Math.min(100, newDiscountPct || 0));
    const calc = calculateFromDiscount(item.mrp || 0, cleanPct, item.qty);

    onUpdateItem(index, {
      ...item,
      discountType: 'PERCENTAGE',
      discountValue: calc.discountPercent,
      discountAmount: calc.discountAmount,
      bestPrice: calc.bestPrice,
      totalPrice: calc.totalPrice,
    });
  };

  const handleBestPriceChange = (index: number, newBestPrice: number) => {
    const item = items[index];
    const cleanBestPrice = Math.max(0, newBestPrice || 0);
    const calc = calculateFromBestPrice(item.mrp || 0, cleanBestPrice, item.qty);

    onUpdateItem(index, {
      ...item,
      bestPrice: cleanBestPrice,
      discountAmount: calc.discountAmount,
      discountValue: calc.discountPercent,
      totalPrice: calc.totalPrice,
    });
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <h2 className="font-semibold text-slate-800 text-sm sm:text-base">
          3. Quotation Items ({items.length})
        </h2>
        <span className="text-xs text-slate-500">
          Adjust MRP, Discount %, Best Price, or Quantity directly in the table below
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white font-semibold text-[11px] uppercase tracking-wider">
              <th className="py-2.5 px-2 text-center w-10">SL</th>
              <th className="py-2.5 px-2 text-center w-20">Brand</th>
              <th className="py-2.5 px-2 text-center w-20">Category</th>
              <th className="py-2.5 px-2 text-center w-24">Model</th>
              <th className="py-2.5 px-2 text-center w-16">Image</th>
              <th className="py-2.5 px-3 min-w-[180px]">Product &amp; Specifications</th>
              <th className="py-2.5 px-2 text-center w-14">Qty</th>
              <th className="py-2.5 px-2 text-center w-24">MRP (₹)</th>
              <th className="py-2.5 px-2 text-center w-24">Discount</th>
              <th className="py-2.5 px-2 text-center w-28">Best Price (₹)</th>
              <th className="py-2.5 px-3 text-right w-24">Total</th>
              <th className="py-2.5 px-2 text-center w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((item, idx) => (
              <tr key={item.id || idx} className="hover:bg-slate-50/70 transition-colors">
                {/* SL NO */}
                <td className="py-3 px-2 text-center font-bold text-slate-700">
                  {idx + 1}
                </td>

                {/* Brand (Classic Dark & Gray Luxury Look) */}
                <td className="py-3 px-2 text-center">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-extrabold tracking-wider rounded bg-slate-800 text-slate-100 border border-slate-700 shadow-sm uppercase">
                    {item.brand}
                  </span>
                </td>

                {/* Category */}
                <td className="py-3 px-2 text-center font-semibold text-slate-700 uppercase text-[11px]">
                  {item.category}
                </td>

                {/* Model */}
                <td className="py-3 px-2 text-center font-mono font-bold text-slate-900 text-xs">
                  {item.model}
                  {item.isManualEntry && (
                    <div className="text-[9px] font-sans text-amber-700 font-normal">Manual</div>
                  )}
                </td>

                {/* Image */}
                <td className="py-3 px-2 text-center">
                  <div className="w-12 h-12 mx-auto bg-white p-1 rounded border border-slate-200 flex items-center justify-center">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                </td>

                {/* Specifications */}
                <td className="py-3 px-3">
                  <div className="font-semibold text-slate-900 leading-tight">
                    {item.productName}
                  </div>
                  {item.specifications && item.specifications.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                      {item.specifications.slice(0, 3).map((spec, sIdx) => (
                        <li key={sIdx} className="truncate max-w-sm">
                          • {spec}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>

                {/* QTY (Inline Editable) */}
                <td className="py-3 px-2 text-center">
                  <input
                    type="number"
                    min="1"
                    value={item.qty}
                    onChange={(e) => handleQtyChange(idx, parseInt(e.target.value) || 1)}
                    className="w-12 px-1 py-1 text-center font-bold bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
                  />
                </td>

                {/* MRP (Inline Editable) */}
                <td className="py-3 px-2 text-center">
                  <input
                    type="number"
                    min="0"
                    value={item.mrp || ''}
                    onChange={(e) => handleMrpChange(idx, parseFloat(e.target.value) || 0)}
                    className="w-20 px-1 py-1 text-right font-medium text-slate-700 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
                  />
                </td>

                {/* Discount % (Inline Editable with live discount amount ₹) */}
                <td className="py-3 px-2 text-center">
                  <div className="relative inline-block w-20">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={item.discountValue !== undefined ? item.discountValue : ''}
                      onChange={(e) => handleDiscountChange(idx, parseFloat(e.target.value) || 0)}
                      className="w-full pr-5 pl-1 py-1 text-right font-bold text-red-600 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
                    />
                    <span className="absolute right-1.5 top-1 text-[10px] text-slate-400 font-bold">%</span>
                  </div>
                  {item.discountAmount !== undefined && item.discountAmount > 0 && (
                    <div className="text-[10px] text-red-600 mt-0.5 text-right pr-1 font-semibold">
                      -{formatINR(item.discountAmount)}
                    </div>
                  )}
                </td>

                {/* Best Price (Inline Editable) */}
                <td className="py-3 px-2 text-center">
                  <input
                    type="number"
                    min="0"
                    value={item.bestPrice || ''}
                    onChange={(e) => handleBestPriceChange(idx, parseFloat(e.target.value) || 0)}
                    className="w-24 px-1.5 py-1 text-right font-bold text-emerald-800 bg-emerald-50/50 border border-emerald-300 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                  />
                </td>

                {/* Line Total */}
                <td className="py-3 px-3 text-right font-extrabold text-slate-900 bg-slate-50/50 whitespace-nowrap">
                  {formatINR(item.totalPrice)}
                </td>

                {/* Remove */}
                <td className="py-3 px-2 text-center">
                  <button
                    type="button"
                    onClick={() => onRemoveItem(idx)}
                    className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    title="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
