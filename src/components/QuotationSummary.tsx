'use client';

import React from 'react';
import { Eye, Download, Trash2, CheckCircle2 } from 'lucide-react';
import { QuotationItem } from '@/lib/types';
import { calculateQuotationTotals } from '@/lib/utils/calculations';
import { formatINR, numberToWordsINR } from '@/lib/utils/currency';

interface QuotationSummaryProps {
  items: QuotationItem[];
  onPreview: () => void;
  onGenerate: () => void;
  onClear: () => void;
  isSaving: boolean;
}

export default function QuotationSummary({
  items,
  onPreview,
  onGenerate,
  onClear,
  isSaving,
}: QuotationSummaryProps) {
  const totals = calculateQuotationTotals(items);

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Left: Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-grow">
          <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
            <span className="block text-[11px] font-medium text-slate-500 uppercase">Total Appliances</span>
            <span className="text-lg font-bold text-slate-900">{totals.totalQty} Units</span>
          </div>

          <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
            <span className="block text-[11px] font-medium text-slate-500 uppercase">Total MRP</span>
            <span className="text-lg font-bold text-slate-800">{formatINR(totals.totalMrp)}</span>
          </div>

          <div className="p-3 bg-red-50 rounded-md border border-red-200">
            <span className="block text-[11px] font-medium text-red-600 uppercase">Total Discount</span>
            <span className="text-lg font-bold text-red-600">-{formatINR(totals.totalDiscount)}</span>
          </div>

          <div className="p-3 bg-slate-900 rounded-md text-white shadow-sm">
            <span className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">GRAND TOTAL</span>
            <span className="text-xl font-extrabold text-white">{formatINR(totals.grandTotal)}</span>
          </div>
        </div>
      </div>

      {totals.grandTotal > 0 && (
        <div className="mt-3 text-xs text-slate-500 italic">
          <span className="font-semibold text-slate-700">Amount in Words:</span> {numberToWordsINR(totals.grandTotal)}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClear}
          disabled={items.length === 0 || isSaving}
          className="text-xs text-slate-500 hover:text-red-600 flex items-center space-x-1 font-medium px-3 py-2 rounded hover:bg-red-50 transition-colors disabled:opacity-30"
        >
          <Trash2 className="w-4 h-4" />
          <span>Clear All Items</span>
        </button>

        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onPreview}
            disabled={items.length === 0 || isSaving}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-md flex items-center space-x-1.5 transition-colors disabled:opacity-40 border border-slate-300"
          >
            <Eye className="w-4 h-4" />
            <span>PREVIEW PDF</span>
          </button>

          <button
            type="button"
            onClick={onGenerate}
            disabled={items.length === 0 || isSaving}
            className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold rounded-md flex items-center space-x-2 transition-colors disabled:opacity-40 shadow-sm"
          >
            {isSaving ? (
              <span>Saving Quotation...</span>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>GENERATE & DOWNLOAD QUOTATION</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
