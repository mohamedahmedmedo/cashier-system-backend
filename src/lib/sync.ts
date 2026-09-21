/**
 * Sync engine — processes the pending operations queue.
 *
 * Strategy:
 *  - When the user comes online (or manually clicks sync):
 *    1. Pull pending ops from IndexedDB (status = 'pending' or 'failed')
 *    2. POST them as a batch to /api/sync
 *    3. Server replays each op idempotently using the op's `id` as idempotency_key
 *    4. Update op status based on server response
 *  - Server-wins on conflicts: the server response replaces the local op
 */

import {
  enqueueOp,
  getPendingOps,
  markOpStatus,
  incrementRetry,
  getDb,
  setMeta,
  getMeta,
  type PendingOp,
  type CachedProduct,
} from './db';
import { cacheProducts } from './db';

const SYNC_BATCH_SIZE = 20;

export interface SyncResult {
  total: number;
  synced: number;
  failed: number;
  conflicts: number;
  errors: string[];
}

export async function processQueue(): Promise<SyncResult> {
  const result: SyncResult = {
    total: 0,
    synced: 0,
    failed: 0,
    conflicts: 0,
    errors: [],
  };

  if (!navigator.onLine) {
    return result;
  }

  const ops = await getPendingOps();
  result.total = ops.length;

  if (ops.length === 0) return result;

  // Process in batches
  for (let i = 0; i < ops.length; i += SYNC_BATCH_SIZE) {
    const batch = ops.slice(i, i + SYNC_BATCH_SIZE);
    await processBatch(batch, result);
  }

  // Clear synced
  await getDb().pendingOps.where('status').equals('synced').delete();

  // Update last sync time
  await setMeta('last_sync_at', Date.now());

  return result;
}

async function processBatch(batch: PendingOp[], result: SyncResult) {
  // Mark all as in_flight
  await Promise.all(batch.map(op => markOpStatus(op.id, 'in_flight')));

  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operations: batch.map(op => ({
          id: op.id,
          type: op.type,
          payload: op.payload,
          created_at: op.created_at,
        })),
      }),
    });

    if (!res.ok) {
      throw new Error(`Sync endpoint returned ${res.status}`);
    }

    const data = await res.json();
    const opResults: Array<{ id: string; status: 'synced' | 'failed' | 'conflict'; error?: string; server_response?: any }> =
      data.results ?? [];

    await Promise.all(opResults.map(async (r) => {
      const op = batch.find(o => o.id === r.id);
      if (!op) return;

      if (r.status === 'synced') {
        await markOpStatus(r.id, 'synced', null, r.server_response ?? null);
        result.synced++;
      } else if (r.status === 'conflict') {
        await markOpStatus(r.id, 'conflict', r.error ?? 'Conflict', r.server_response ?? null);
        result.conflicts++;
        result.errors.push(`${op.type}: ${r.error}`);
      } else {
        await markOpStatus(r.id, 'failed', r.error ?? 'Unknown error');
        result.failed++;
        result.errors.push(`${op.type}: ${r.error}`);
      }
    }));

    // Pull product cache updates
    if (data.product_updates?.length > 0) {
      await cacheProducts(data.product_updates);
    }
  } catch (err: any) {
    // Mark whole batch as failed (with retry)
    await Promise.all(batch.map(op =>
      incrementRetry(op.id, err.message ?? 'Network error')
    ));
    result.failed += batch.length;
    result.errors.push(err.message ?? 'Network error');
  }
}

export async function pullProducts(fetchProducts: () => Promise<CachedProduct[]>) {
  if (!navigator.onLine) return;
  try {
    const products = await fetchProducts();
    await cacheProducts(products);
    await setMeta('products_cached_at', Date.now());
  } catch (err) {
    console.error('[sync] pullProducts failed', err);
  }
}

export async function shouldPullProducts(maxAgeMs = 5 * 60 * 1000): Promise<boolean> {
  const last = await getMeta('products_cached_at');
  if (!last) return true;
  return Date.now() - Number(last) > maxAgeMs;
}

export type { PendingOp };