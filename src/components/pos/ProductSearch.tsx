'use client';

import { useEffect, useState, useTransition } from 'react';
import { Search, X } from 'lucide-react';
import { searchProducts } from '@/app/actions/sales';
import { formatEGP } from '@/lib/utils';

interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  price: number;
  stock: number;
}

export function ProductSearch({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (product: Product) => void;
}) {
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const t = setTimeout(() => {
      startTransition(async () => {
        const results = await searchProducts(query);
        setProducts(results as Product[]);
      });
    }, 150);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[80vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <Search size={20} className="text-slate-400" />
          <input
            autoFocus
            type="text"
            placeholder="ابحث بالاسم، الباركود، أو SKU..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="flex-1 text-lg outline-none"
          />
          <button onClick={onClose} className="btn-ghost p-2" aria-label="إغلاق">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {isPending ? (
            <div className="text-center text-slate-400 py-12">جاري البحث...</div>
          ) : products.length === 0 ? (
            <div className="text-center text-slate-400 py-12">
              {query ? 'لا توجد نتائج' : 'لا توجد منتجات نشطة'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {products.map(p => (
                <button
                  key={p.id}
                  onClick={() => onPick(p)}
                  disabled={p.stock <= 0}
                  className="text-right p-3 rounded-lg border border-slate-200 hover:border-brand-500 hover:bg-brand-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <div className="font-medium text-slate-900 truncate">{p.name}</div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
                    <span className="font-mono">{p.barcode}</span>
                    <span className={p.stock <= 0 ? 'text-red-600' : 'text-slate-600'}>
                      المخزون: {p.stock}
                    </span>
                  </div>
                  <div className="mt-1 font-bold text-brand-600">{formatEGP(p.price)}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}