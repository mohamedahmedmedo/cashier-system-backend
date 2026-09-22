'use server';

import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { shortId } from '@/lib/utils';

export interface ProductInput {
  sku?: string;
  barcode?: string;
  name: string;
  description?: string;
  category_id?: string | null;
  size?: string;
  color?: string;
  price: number;
  stock: number;
  min_stock?: number;
}

export async function listProducts(opts: {
  search?: string;
  category_id?: string;
  low_stock_only?: boolean;
  page?: number;
  pageSize?: number;
} = {}) {
  await requireUser();
  const supabase = await createClient();
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(Math.max(1, opts.pageSize ?? 50), 200);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let q = supabase
    .from('products')
    .select('*, category:categories(name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.search) {
    // Strip PostgREST or-filter special chars to prevent filter injection
    const safe = String(opts.search).trim().slice(0, 100).replace(/[,()]/g, '');
    q = q.or(`name.ilike.%${safe}%,barcode.ilike.%${safe}%,sku.ilike.%${safe}%`);
  }
  if (opts.category_id) {
    q = q.eq('category_id', opts.category_id);
  }

  const { data, count, error } = await q;
  if (error) return { products: [], total: 0 };

  let filtered = data ?? [];
  if (opts.low_stock_only) {
    filtered = filtered.filter(p => p.stock > 0 && p.stock <= p.min_stock);
  }

  return { products: filtered, total: count ?? 0 };
}

export async function listCategories() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from('categories')
    .select('*')
    .order('name');
  return data ?? [];
}

export async function createProduct(input: ProductInput) {
  const user = await requireUser();
  const supabase = await createClient();

  const product = {
    sku: input.sku || `SKU-${shortId()}`,
    barcode: input.barcode || shortId('BC'),
    name: input.name,
    description: input.description ?? null,
    category_id: input.category_id ?? null,
    size: input.size ?? null,
    color: input.color ?? null,
    price: input.price,
    stock: input.stock,
    min_stock: input.min_stock ?? 3,
    created_by: user.id,
  };

  const { data, error } = await supabase
    .from('products')
    .insert(product)
    .select()
    .single();

  if (error) {
    if (error.message.includes('duplicate key')) {
      return { error: 'SKU أو الباركود مكرر' };
    }
    return { error: error.message };
  }

  // Initial inventory movement
  if (input.stock > 0) {
    await supabase.from('inventory_movements').insert({
      product_id: data.id,
      type: 'purchase',
      quantity: input.stock,
      user_id: user.id,
      notes: 'رصيد افتتاحي',
    });
  }

  revalidatePath('/products');
  return { success: true, product: data };
}

export async function updateProduct(id: string, input: Partial<ProductInput>) {
  await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('products')
    .update({
      name: input.name,
      description: input.description,
      category_id: input.category_id,
      size: input.size,
      color: input.color,
      price: input.price,
      min_stock: input.min_stock,
      is_active: true,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return { error: error.message };

  revalidatePath('/products');
  return { success: true, product: data };
}

export async function adjustStock(productId: string, newStock: number, reason: string) {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: current } = await supabase
    .from('products')
    .select('stock, name')
    .eq('id', productId)
    .single();

  if (!current) return { error: 'منتج غير موجود' };

  const diff = newStock - current.stock;

  await supabase
    .from('products')
    .update({ stock: newStock })
    .eq('id', productId);

  await supabase.from('inventory_movements').insert({
    product_id: productId,
    type: 'adjustment',
    quantity: diff,
    user_id: user.id,
    notes: reason,
  });

  revalidatePath('/products');
  return { success: true };
}

export async function deleteProduct(id: string) {
  await requireUser();
  const supabase = await createClient();
  // Soft delete (set is_active = false) — keeps history
  const { error } = await supabase
    .from('products')
    .update({ is_active: false })
    .eq('id', id);

  if (error) return { error: error.message };
  revalidatePath('/products');
  return { success: true };
}

export async function createCategory(name: string) {
  await requireUser();
  const supabase = await createClient();
  const safeName = String(name ?? '').trim().slice(0, 100);
  if (!safeName) return { error: 'اسم الفئة مطلوب' };
  const { data, error } = await supabase
    .from('categories')
    .insert({ name: safeName })
    .select()
    .single();
  if (error) return { error: error.message };
  revalidatePath('/products');
  return { success: true, category: data };
}