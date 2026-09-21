'use client';

import { useState, useTransition, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Edit,
  Package,
  Barcode,
  Printer,
  AlertTriangle,
} from 'lucide-react';
import {
  createProduct,
  updateProduct,
  adjustStock,
  deleteProduct,
  createCategory,
} from '@/app/actions/products';
import { ProductFormDialog } from '@/components/products/ProductFormDialog';
import { formatEGP, shortId } from '@/lib/utils';

interface Product {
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
  category: { name: string } | null;
}

interface Category {
  id: string;
  name: string;
}

export function ProductsView({
  products,
  categories,
  canEdit,
  initialSearch,
}: {
  products: Product[];
  categories: Category[];
  canEdit: boolean;
  initialSearch: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = new URL(window.location.href);
    if (search) url.searchParams.set('search', search);
    else url.searchParams.delete('search');
    router.push(url.pathname + url.search);
  }

  const filtered = showLowStockOnly
    ? products.filter(p => p.stock > 0 && p.stock <= p.min_stock)
    : products;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المنتجات</h1>
          <p className="text-slate-600 mt-1">
            {products.length} منتج
          </p>
        </div>
        {canEdit && (
          <button
            onClick={() => { setCreating(true); setEditing(null); setError(null); }}
            className="btn-primary"
          >
            <Plus size={16} />
            منتج جديد
          </button>
        )}
      </div>

      <div className="card !p-4 flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="بحث بالاسم، الباركود، SKU..."
              className="input ps-9"
            />
          </div>
          <button type="submit" className="btn-secondary">بحث</button>
        </form>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showLowStockOnly}
            onChange={e => setShowLowStockOnly(e.target.checked)}
            className="rounded"
          />
          <AlertTriangle size={14} className="text-amber-500" />
          المخزون المنخفض فقط
        </label>
      </div>

      <div className="card !p-0 overflow-hidden">
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-start px-4 py-3 font-semibold">الباركود</th>
                <th className="text-start px-4 py-3 font-semibold">المنتج</th>
                <th className="text-start px-4 py-3 font-semibold">الفئة</th>
                <th className="text-end px-4 py-3 font-semibold">السعر</th>
                <th className="text-center px-4 py-3 font-semibold">المخزون</th>
                <th className="text-center px-4 py-3 font-semibold">الحالة</th>
                {canEdit && <th className="px-4 py-3"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <Package size={32} className="mx-auto mb-2" />
                    لا توجد منتجات
                  </td>
                </tr>
              ) : (
                filtered.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{p.barcode}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.size && <span>مقاس: {p.size}</span>}
                        {p.size && p.color && <span className="mx-1">·</span>}
                        {p.color && <span>لون: {p.color}</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.category?.name ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-end font-bold">{formatEGP(p.price)}</td>
                    <td className="px-4 py-3 text-center">
                      {p.stock === 0 ? (
                        <span className="badge-danger">خلص</span>
                      ) : p.stock <= p.min_stock ? (
                        <span className="badge-warning">{p.stock} ⚠️</span>
                      ) : (
                        <span className="font-semibold">{p.stock}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {p.is_active ? (
                        <span className="badge-success">نشط</span>
                      ) : (
                        <span className="badge-neutral">معطل</span>
                      )}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 justify-end">
                          <button
                            onClick={() => printBarcode(p)}
                            className="btn-ghost p-1.5"
                            title="طباعة باركود"
                          >
                            <Barcode size={16} />
                          </button>
                          <button
                            onClick={() => { setEditing(p); setCreating(false); setError(null); }}
                            className="btn-ghost p-1.5"
                            title="تعديل"
                          >
                            <Edit size={16} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {(creating || editing) && (
        <ProductFormDialog
          product={editing}
          categories={categories}
          isPending={isPending}
          error={error}
          onClose={() => { setEditing(null); setCreating(false); setError(null); }}
          onSave={(data) => {
            startTransition(async () => {
              const fn = editing ? updateProduct(editing.id, data) : createProduct(data);
              const result = await fn;
              if (result.error) {
                setError(result.error);
              } else {
                setEditing(null);
                setCreating(false);
                router.refresh();
              }
            });
          }}
          onAdjustStock={(newStock, reason) => {
            if (!editing) return;
            startTransition(async () => {
              const result = await adjustStock(editing.id, newStock, reason);
              if (result.error) setError(result.error);
              else router.refresh();
            });
          }}
          onDelete={() => {
            if (!editing) return;
            if (!confirm('هل أنت متأكد من تعطيل هذا المنتج؟')) return;
            startTransition(async () => {
              await deleteProduct(editing.id);
              setEditing(null);
              router.refresh();
            });
          }}
          onCreateCategory={(name) => {
            startTransition(async () => {
              const result = await createCategory(name);
              if (result.error) setError(result.error);
              else router.refresh();
            });
          }}
        />
      )}
    </div>
  );
}

function printBarcode(product: Product) {
  const w = window.open('', '_blank', 'width=400,height=300');
  if (!w) return;
  w.document.write(`
    <!DOCTYPE html>
    <html dir="rtl">
    <head>
      <title>باركود - ${product.name}</title>
      <style>
        body { font-family: monospace; padding: 20px; text-align: center; }
        h2 { margin: 8px 0; font-size: 18px; }
        svg { max-width: 100%; height: 80px; }
        .price { font-size: 22px; font-weight: bold; margin: 8px 0; }
        @media print { button { display: none; } }
      </style>
    </head>
    <body>
      <h2>${product.name}</h2>
      ${product.size ? `<div>مقاس: ${product.size}</div>` : ''}
      <svg id="barcode"></svg>
      <div class="price">${Number(product.price).toFixed(2)} ج.م</div>
      <button onclick="window.print()">طباعة</button>
      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>
      <script>
        JsBarcode("#barcode", "${product.barcode}", {
          format: "CODE128",
          width: 2,
          height: 60,
          displayValue: true,
          fontSize: 14
        });
      </script>
    </body>
    </html>
  `);
}