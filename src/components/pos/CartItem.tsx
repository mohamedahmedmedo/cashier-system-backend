'use client';

import { useState } from 'react';
import { Plus, Minus, Trash2 } from 'lucide-react';
import { useCartStore, type CartLine } from '@/stores/cart';
import { formatEGP } from '@/lib/utils';

export function CartItem({ item }: { item: CartLine }) {
  const cart = useCartStore();

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 bg-white">
      <div className="flex-1 min-w-0">
        <div className="font-medium text-slate-900 truncate">{item.name}</div>
        <div className="text-xs text-slate-500">
          <span className="font-mono">{item.barcode}</span>
          <span className="mx-2">·</span>
          <span>{formatEGP(item.unit_price)}</span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={() => cart.updateQuantity(item.product_id, item.quantity - 1)}
          className="p-1.5 rounded bg-slate-100 hover:bg-slate-200"
          aria-label="إنقاص"
        >
          <Minus size={14} />
        </button>
        <span className="w-10 text-center font-bold">{item.quantity}</span>
        <button
          onClick={() => cart.updateQuantity(item.product_id, item.quantity + 1)}
          className="p-1.5 rounded bg-slate-100 hover:bg-slate-200"
          aria-label="زيادة"
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="text-end min-w-[80px]">
        <div className="font-bold text-slate-900">
          {formatEGP(item.unit_price * item.quantity - item.discount)}
        </div>
      </div>

      <button
        onClick={() => cart.removeItem(item.product_id)}
        className="p-1.5 rounded text-red-600 hover:bg-red-50"
        aria-label="حذف"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}