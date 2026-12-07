'use client';

import React from 'react';
import { Brand } from '@/lib/types';

interface BrandBadgeProps {
  brand: Brand | string;
  size?: 'sm' | 'md';
}

export default function BrandBadge({ brand, size = 'sm' }: BrandBadgeProps) {
  const upper = String(brand || '').toUpperCase().trim();
  const isSmall = size === 'sm';

  if (upper === 'BOSCH') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded bg-white border border-red-200 shadow-sm ${
          isSmall ? 'px-1.5 py-0.5' : 'px-2.5 py-1'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className={isSmall ? 'w-3 h-3 flex-shrink-0' : 'w-3.5 h-3.5 flex-shrink-0'}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10.2" fill="none" stroke="#E20015" strokeWidth="1.9" />
          <path
            d="M8.5 7.2v9.6M15.5 7.2v9.6M8.5 12h7"
            stroke="#E20015"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
        <span
          className={`font-black uppercase tracking-[0.06em] leading-none ${
            isSmall ? 'text-[8.5px]' : 'text-[11px]'
          }`}
          style={{ color: '#E20015' }}
        >
          BOSCH
        </span>
      </span>
    );
  }

  if (upper === 'SIEMENS') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded bg-white border border-teal-200 shadow-sm ${
          isSmall ? 'px-1.5 py-0.5' : 'px-2.5 py-1'
        }`}
      >
        <span
          className={`font-black uppercase tracking-[0.11em] leading-none ${
            isSmall ? 'text-[8px]' : 'text-[10.5px]'
          }`}
          style={{ color: '#009999' }}
        >
          SIEMENS
        </span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded bg-slate-800 text-slate-100 border border-slate-700 font-extrabold uppercase tracking-wider leading-none ${
        isSmall ? 'px-1.5 py-0.5 text-[8px]' : 'px-2.5 py-1 text-[10.5px]'
      }`}
    >
      {upper || 'OTHER'}
    </span>
  );
}
