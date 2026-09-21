'use client';

import { useState } from 'react';
import { X, Banknote } from 'lucide-react';
import { formatEGP } from '@/lib/utils';

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000];

export function CheckoutDialog({
  total,
  isPending,
  onConfirm,
  onClose,
}: {
  total: number;
  isPending: boolean;
  onConfirm: (paid: number) => void;
  onClose: () => void;
}) {
  const [paid, setPaid] = useState<number>(total);
  const change = Math.max(0, paid - total);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xl font-bold">إتمام الدفع</h2>
          <button onClick={onClose} className="btn-ghost p-2">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-center p-4 rounded-xl bg-brand-50 border border-brand-100">
            <div className="text-sm text-slate-600">الإجمالي</div>
            <div className="text-3xl font-bold text-brand-700">
              {formatEGP(total)}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              المبلغ المدفوع
            </label>
            <input
              type="number"
              value={paid}
              onChange={e => setPaid(parseFloat(e.target.value) || 0)}
              autoFocus
              className="input text-2xl !py-3 text-center font-bold"
              min={0}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_AMOUNTS.map(amt => (
              <button
                key={amt}
                type="button"
                onClick={() => setPaid(amt)}
                className="btn-secondary !py-1.5 !px-3 !text-sm"
              >
                +{amt}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPaid(total)}
              className="btn-secondary !py-1.5 !px-3 !text-sm"
            >
              المبلغ بالظبط
            </button>
          </div>

          <div className={`p-4 rounded-xl text-center ${
            change >= 0
              ? 'bg-green-50 border border-green-200'
              : 'bg-red-50 border border-red-200'
          }`}>
            <div className="text-sm text-slate-600">الباقي للعميل</div>
            <div className={`text-2xl font-bold ${
              change >= 0 ? 'text-green-700' : 'text-red-700'
            }`}>
              {formatEGP(change)}
            </div>
            {change < 0 && (
              <div className="text-xs text-red-600 mt-1">
                ناقص {formatEGP(-change)}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 flex gap-2">
          <button onClick={onClose} className="btn-secondary flex-1" disabled={isPending}>
            إلغاء
          </button>
          <button
            onClick={() => onConfirm(paid)}
            disabled={paid < total || isPending}
            className="btn-primary flex-1 !py-3"
          >
            <Banknote size={18} />
            {isPending ? 'جاري...' : 'تأكيد الدفع'}
          </button>
        </div>
      </div>
    </div>
  );
}