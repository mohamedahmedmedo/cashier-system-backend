'use client';

import { useState } from 'react';
import { X, Plus } from 'lucide-react';
import { createProduct, updateProduct, adjustStock } from '@/app/actions/products';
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
  category: { name: string } | null;
}

interface Category {
  id: string;
  name: string;
}

export function ProductFormDialog({
  product,
  categories,
  isPending,
  error,
  onClose,
  onSave,
  onAdjustStock,
  onDelete,
  onCreateCategory,
}: {
  product: Product | null;
  categories: Category[];
  isPending: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (data: any) => void;
  onAdjustStock: (newStock: number, reason: string) => void;
  onDelete: () => void;
  onCreateCategory: (name: string) => void;
}) {
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [size, setSize] = useState(product?.size ?? '');
  const [color, setColor] = useState(product?.color ?? '');
  const [price, setPrice] = useState(product?.price?.toString() ?? '');
  const [stock, setStock] = useState(product?.stock?.toString() ?? '0');
  const [minStock, setMinStock] = useState(product?.min_stock?.toString() ?? '3');
  const [newCategory, setNewCategory] = useState('');
  const [adjustment, setAdjustment] = useState({ stock: '', reason: '' });

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave({
      name,
      description: description || null,
      category_id: categoryId || null,
      size: size || null,
      color: color || null,
      price: parseFloat(price) || 0,
      stock: parseInt(stock) || 0,
      min_stock: parseInt(minStock) || 3,
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xl font-bold">
            {product ? `تعديل: ${product.name}` : 'منتج جديد'}
          </h2>
          <button onClick={onClose} className="btn-ghost p-2">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">اسم المنتج *</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              required
              className="input"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">وصف</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="input min-h-[60px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">مقاس</label>
              <input
                value={size}
                onChange={e => setSize(e.target.value)}
                className="input"
                placeholder="S, M, L, XL..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">لون</label>
              <input
                value={color}
                onChange={e => setColor(e.target.value)}
                className="input"
                placeholder="أحمر, أزرق..."
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">الفئة</label>
            <div className="flex gap-2">
              <select
                value={categoryId}
                onChange={e => setCategoryId(e.target.value)}
                className="input flex-1"
              >
                <option value="">بدون فئة</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2 mt-2">
              <input
                value={newCategory}
                onChange={e => setNewCategory(e.target.value)}
                className="input flex-1 !py-1.5 !text-sm"
                placeholder="إضافة فئة جديدة..."
              />
              <button
                type="button"
                disabled={!newCategory || isPending}
                onClick={() => {
                  if (newCategory) {
                    onCreateCategory(newCategory);
                    setNewCategory('');
                  }
                }}
                className="btn-secondary !py-1.5 !px-3 !text-sm"
              >
                <Plus size={14} />
                إضافة
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">سعر البيع *</label>
              <input
                type="number"
                step="0.01"
                value={price}
                onChange={e => setPrice(e.target.value)}
                required
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {product ? 'المخزون الحالي' : 'الكمية *'}
              </label>
              <input
                type="number"
                value={stock}
                onChange={e => setStock(e.target.value)}
                required
                disabled={!!product}
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">حد التنبيه</label>
              <input
                type="number"
                value={minStock}
                onChange={e => setMinStock(e.target.value)}
                className="input"
              />
            </div>
          </div>

          {product && (
            <div className="border-t border-slate-200 pt-4">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                تعديل المخزون (إضافة / خصم)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={adjustment.stock}
                  onChange={e => setAdjustment(a => ({ ...a, stock: e.target.value }))}
                  className="input !py-1.5 !text-sm w-24"
                  placeholder="0"
                />
                <input
                  value={adjustment.reason}
                  onChange={e => setAdjustment(a => ({ ...a, reason: e.target.value }))}
                  className="input flex-1 !py-1.5 !text-sm"
                  placeholder="سبب التعديل (إذن أدمن، تالف، ...)"
                />
                <button
                  type="button"
                  disabled={!adjustment.stock || !adjustment.reason || isPending}
                  onClick={() => {
                    const newStock = parseInt(adjustment.stock);
                    if (!isNaN(newStock)) {
                      onAdjustStock(newStock, adjustment.reason);
                      setAdjustment({ stock: '', reason: '' });
                    }
                  }}
                  className="btn-secondary !py-1.5 !text-sm"
                >
                  تطبيق
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                أدخل المخزون الجديد (مش الفرق). التعديل بيتسجل في audit log
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 flex gap-2 justify-between">
            <div>
              {product && (
                <button
                  type="button"
                  onClick={onDelete}
                  disabled={isPending}
                  className="btn-danger"
                >
                  تعطيل المنتج
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">إلغاء</button>
              <button type="submit" disabled={isPending} className="btn-primary">
                {isPending ? 'جاري الحفظ...' : 'حفظ'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}