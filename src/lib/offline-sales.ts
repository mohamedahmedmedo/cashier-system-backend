/**
 * Offline-aware sales lookup.
 * 
 * This runs in the browser and tries:
 *  1. Server lookup (if online)
 *  2. Fallback to IndexedDB cache
 * 
 * Returns the source so the UI can show appropriate indicators.
 */

'use client';

import { lookupProductInCache } from '@/lib/db';

export async function lookupProductOffline(barcode: string): Promise<{
  product: any | null;
  source: 'server' | 'cache';
}> {
  const cleanBarcode = barcode.trim();

  // Try server first
  if (navigator.onLine) {
    try {
      const res = await fetch(`/api/products/barcode/${encodeURIComponent(cleanBarcode)}`);
      if (res.ok) {
        const product = await res.json();
        if (product) return { product, source: 'server' };
      }
    } catch {
      // Fall through to cache
    }
  }

  // Fallback to cache
  const cached = await lookupProductInCache(cleanBarcode);
  return { product: cached, source: 'cache' };
}