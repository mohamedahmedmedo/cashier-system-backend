/**
 * IndexedDB schema for offline support.
 *
 * Tables:
 *  - products: cached product data (for barcode lookup offline)
 *  - pending_ops: queue of operations to replay when online
 *  - cached_shifts: open shift data (offline)
 *  - meta: sync timestamps + version
 */

import Dexie, { Table } from 'dexie';

export interface CachedProduct {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  description: string | null;
  category_id: string | null;
  size: string | null;
  color: string | null;
  price: number;
  stock: number;
  min_stock: number;
  is_active: boolean;
  cached_at: number;
}

export type OpType =
  | 'sale.create'
  | 'shift.open'
  | 'shift.close'
  | 'customer.create';

export type OpStatus = 'pending' | 'in_flight' | 'synced' | 'failed' | 'conflict';

export interface PendingOp {
  id: string;            // idempotency_key
  type: OpType;
  payload: any;
  status: OpStatus;
  retry_count: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
  // For conflict tracking
  server_response: any | null;
}

export interface CachedShift {
  id: string;
  user_id: string;
  opened_at: string;
  opening_cash: number;
  device_id: string;
  cached_at: number;
}

export interface Meta {
  key: string;
  value: any;
}

class CashierDB extends Dexie {
  products!: Table<CachedProduct, string>;
  pendingOps!: Table<PendingOp, string>;
  cachedShifts!: Table<CachedShift, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('cashier-system');

    this.version(1).stores({
      products: 'id, barcode, sku, name, category_id, is_active',
      pendingOps: 'id, status, created_at, type',
      cachedShifts: 'id, user_id',
      meta: 'key',
    });
  }
}

let dbInstance: CashierDB | null = null;

export function getDb(): CashierDB {
  if (typeof window === 'undefined') {
    throw new Error('Dexie can only be used in the browser');
  }
  if (!dbInstance) {
    dbInstance = new CashierDB();
  }
  return dbInstance;
}

// ============================================================
// Product cache helpers
// ============================================================

export async function cacheProducts(products: CachedProduct[]) {
  const db = getDb();
  const now = Date.now();
  await db.products.bulkPut(products.map(p => ({ ...p, cached_at: now })));
}

export async function getCachedProducts(): Promise<CachedProduct[]> {
  const db = getDb();
  return db.products.where('is_active').equals(1).toArray()
    .then(arr => arr.filter(p => p.is_active));
}

export async function lookupProductInCache(barcode: string): Promise<CachedProduct | null> {
  const db = getDb();
  const result = await db.products.where('barcode').equalsIgnoreCase(barcode.trim()).first();
  return result ?? null;
}

// ============================================================
// Pending ops queue helpers
// ============================================================

export async function enqueueOp(type: OpType, payload: any): Promise<string> {
  const db = getDb();
  const id = crypto.randomUUID();
  await db.pendingOps.add({
    id,
    type,
    payload,
    status: 'pending',
    retry_count: 0,
    last_error: null,
    created_at: Date.now(),
    updated_at: Date.now(),
    server_response: null,
  });
  return id;
}

export async function getPendingOps(): Promise<PendingOp[]> {
  const db = getDb();
  return db.pendingOps
    .where('status').anyOf(['pending', 'failed'])
    .sortBy('created_at');
}

export async function markOpStatus(
  id: string,
  status: OpStatus,
  error: string | null = null,
  serverResponse: any = null
) {
  const db = getDb();
  await db.pendingOps.update(id, {
    status,
    last_error: error,
    server_response: serverResponse,
    updated_at: Date.now(),
  });
}

export async function incrementRetry(id: string, error: string) {
  const db = getDb();
  const op = await db.pendingOps.get(id);
  if (!op) return;
  await db.pendingOps.update(id, {
    retry_count: op.retry_count + 1,
    last_error: error,
    updated_at: Date.now(),
  });
}

export async function clearSyncedOps() {
  const db = getDb();
  await db.pendingOps.where('status').equals('synced').delete();
}

export async function getOpCount(): Promise<{
  pending: number;
  failed: number;
  synced: number;
  total: number;
}> {
  const db = getDb();
  const [pending, failed, synced, total] = await Promise.all([
    db.pendingOps.where('status').equals('pending').count(),
    db.pendingOps.where('status').equals('failed').count(),
    db.pendingOps.where('status').equals('synced').count(),
    db.pendingOps.count(),
  ]);
  return { pending, failed, synced, total };
}

// ============================================================
// Meta helpers
// ============================================================

export async function setMeta(key: string, value: any) {
  const db = getDb();
  await db.meta.put({ key, value });
}

export async function getMeta(key: string): Promise<any> {
  const db = getDb();
  const row = await db.meta.get(key);
  return row?.value;
}