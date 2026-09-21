'use client';

import { useEffect, useState, useCallback } from 'react';
import { processQueue, pullProducts, shouldPullProducts, type SyncResult } from '@/lib/sync';
import { getOpCount, lookupProductInCache } from '@/lib/db';
import { useOnlineStatus } from './useOnlineStatus';

interface QueueState {
  pending: number;
  failed: number;
  synced: number;
  total: number;
}

interface SyncState {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncAt: number | null;
  queue: QueueState;
  lastResult: SyncResult | null;
  autoSyncEnabled: boolean;
}

/**
 * Central sync orchestrator hook.
 *
 * Responsibilities:
 *  - Track online/offline status
 *  - Track pending queue count
 *  - Auto-sync when coming online (with debounce)
 *  - Periodic background sync (every 30s when online)
 *  - Manual sync trigger
 */
export function useSync() {
  const isOnline = useOnlineStatus();
  const [state, setState] = useState<SyncState>({
    isOnline,
    isSyncing: false,
    lastSyncAt: null,
    queue: { pending: 0, failed: 0, synced: 0, total: 0 },
    lastResult: null,
    autoSyncEnabled: true,
  });

  const refreshQueueCount = useCallback(async () => {
    const queue = await getOpCount();
    setState(s => ({ ...s, queue }));
  }, []);

  const sync = useCallback(async (): Promise<SyncResult | null> => {
    if (state.isSyncing || !navigator.onLine) return null;

    setState(s => ({ ...s, isSyncing: true }));

    try {
      const result = await processQueue();
      const now = Date.now();
      setState(s => ({ ...s, lastSyncAt: now, lastResult: result }));
      await refreshQueueCount();
      return result;
    } catch (err) {
      console.error('[sync] failed', err);
      return null;
    } finally {
      setState(s => ({ ...s, isSyncing: false }));
    }
  }, [state.isSyncing, refreshQueueCount]);

  // Refresh queue count periodically
  useEffect(() => {
    refreshQueueCount();
    const interval = setInterval(refreshQueueCount, 3000);
    return () => clearInterval(interval);
  }, [refreshQueueCount]);

  // Track online status
  useEffect(() => {
    setState(s => ({ ...s, isOnline }));
  }, [isOnline]);

  // Auto-sync when coming online
  useEffect(() => {
    if (state.isOnline && state.autoSyncEnabled && state.queue.pending > 0) {
      // Small delay to let connection stabilize
      const t = setTimeout(() => {
        sync();
      }, 2000);
      return () => clearTimeout(t);
    }
  }, [state.isOnline, state.autoSyncEnabled, state.queue.pending, sync]);

  // Periodic sync when online with pending ops
  useEffect(() => {
    if (!state.isOnline) return;
    const interval = setInterval(() => {
      if (state.queue.pending > 0) sync();
    }, 30_000);
    return () => clearInterval(interval);
  }, [state.isOnline, state.queue.pending, sync]);

  // Pull products on mount and every 5 minutes
  useEffect(() => {
    if (!state.isOnline) return;

    const pullIfNeeded = async () => {
      if (await shouldPullProducts()) {
        try {
          const res = await fetch('/api/sync/products');
          if (res.ok) {
            const products = await res.json();
            await pullProducts(async () => products);
          }
        } catch (err) {
          console.warn('[sync] pull products failed', err);
        }
      }
    };

    pullIfNeeded();
    const interval = setInterval(pullIfNeeded, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [state.isOnline]);

  return {
    ...state,
    sync,
    refreshQueueCount,
  };
}

/**
 * Offline-aware barcode lookup: tries the server first, falls back to cache.
 */
export async function offlineAwareBarcodeLookup(barcode: string): Promise<{
  source: 'server' | 'cache';
  product: any | null;
}> {
  // Try server first if online
  if (navigator.onLine) {
    try {
      const res = await fetch(`/api/products/barcode/${encodeURIComponent(barcode)}`);
      if (res.ok) {
        const product = await res.json();
        if (product) return { source: 'server', product };
      }
    } catch {
      // Fall through to cache
    }
  }

  // Fallback to cache
  const cached = await lookupProductInCache(barcode);
  return { source: 'cache', product: cached };
}