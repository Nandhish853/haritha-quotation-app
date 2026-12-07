'use client';

import React from 'react';
import { Brand } from '@/lib/types';
import { BOSCH_LOGO_SVG_B64, SIEMENS_LOGO_SVG_B64 } from '@/lib/assets/brandLogosBase64';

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
        className={`inline-flex items-center justify-center max-w-full rounded bg-white border border-red-200 shadow-sm ${
          isSmall ? 'px-1.5 py-0.5' : 'px-2.5 py-1'
        }`}
        title="BOSCH"
      >
        <img
          src={BOSCH_LOGO_SVG_B64}
          alt="BOSCH"
          className={`block w-auto h-auto max-w-full object-contain ${
            isSmall ? 'max-h-[13px]' : 'max-h-[18px]'
          }`}
        />
      </span>
    );
  }

  if (upper === 'SIEMENS') {
    return (
      <span
        className={`inline-flex items-center justify-center max-w-full rounded bg-white border border-teal-200 shadow-sm ${
          isSmall ? 'px-1.5 py-1' : 'px-2.5 py-1.5'
        }`}
        title="SIEMENS"
      >
        <img
          src={SIEMENS_LOGO_SVG_B64}
          alt="SIEMENS"
          className={`block w-auto h-auto max-w-full object-contain ${
            isSmall ? 'max-h-[9px]' : 'max-h-[13px]'
          }`}
        />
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
