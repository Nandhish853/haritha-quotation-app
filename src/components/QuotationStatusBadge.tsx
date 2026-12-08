'use client';

import React from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { QUOTATION_STATUS_OPTIONS, QuotationStatus } from '@/lib/types';

export function normalizeStatusLabel(status?: string | null): QuotationStatus {
  const trimmed = (status || '').trim();
  if ((QUOTATION_STATUS_OPTIONS as readonly string[]).includes(trimmed)) {
    return trimmed as QuotationStatus;
  }
  return 'New Quotation Shared';
}

function getStatusStyles(status: QuotationStatus) {
  switch (status) {
    case 'Order Taken':
      return {
        wrapper: 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200/70',
        dot: 'bg-emerald-600',
      };
    case 'Still Follow Up':
      return {
        wrapper: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200/70',
        dot: 'bg-amber-600',
      };
    case 'Cold':
      return {
        wrapper: 'bg-slate-200 text-slate-800 border-slate-300 hover:bg-slate-300/70',
        dot: 'bg-slate-600',
      };
    case 'Lost':
      return {
        wrapper: 'bg-red-100 text-red-800 border-red-300 hover:bg-red-200/70',
        dot: 'bg-red-600',
      };
    case 'New Quotation Shared':
    default:
      return {
        wrapper: 'bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200/70',
        dot: 'bg-blue-600',
      };
  }
}

interface QuotationStatusBadgeProps {
  status?: string | null;
  onChange?: (newStatus: QuotationStatus) => void;
  readOnly?: boolean;
  disabled?: boolean;
  loading?: boolean;
  ariaLabel?: string;
}

export default function QuotationStatusBadge({
  status,
  onChange,
  readOnly = false,
  disabled = false,
  loading = false,
  ariaLabel = 'Quotation Status',
}: QuotationStatusBadgeProps) {
  const normalized = normalizeStatusLabel(status);
  const styles = getStatusStyles(normalized);

  if (readOnly || !onChange) {
    return (
      <span
        aria-label={ariaLabel}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap shadow-xs cursor-default ${styles.wrapper}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${styles.dot}`} />
        <span>{normalized}</span>
      </span>
    );
  }

  return (
    <div className="relative inline-flex items-center">
      <span
        className={`pointer-events-none absolute left-2.5 w-1.5 h-1.5 rounded-full ${styles.dot}`}
      />
      <select
        aria-label={ariaLabel}
        value={normalized}
        disabled={disabled || loading}
        onChange={(e) => onChange(e.target.value as QuotationStatus)}
        className={`appearance-none cursor-pointer pl-5 pr-7 py-1 rounded-full border text-[11px] font-bold shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-800/30 transition-colors ${styles.wrapper} disabled:opacity-60 disabled:cursor-not-allowed`}
      >
        {QUOTATION_STATUS_OPTIONS.map((opt) => (
          <option key={opt} value={opt} className="bg-white text-slate-900 font-semibold">
            {opt}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2 flex items-center">
        {loading ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 opacity-80" />
        )}
      </span>
    </div>
  );
}
