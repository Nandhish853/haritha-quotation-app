'use client';

import { useEffect, useState } from 'react';
import { HARITHA_STORES, StoreInfo } from '@/lib/types';

export function useStores(enabled: boolean = true) {
  const [stores, setStores] = useState<StoreInfo[]>(HARITHA_STORES);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch('/api/stores', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.stores) && data.stores.length > 0) {
          setStores(data.stores);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);

  return stores;
}
