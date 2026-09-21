'use client';

import { useState, useTransition } from 'react';
import { LogOut, Calculator } from 'lucide-react';
import { closeShift } from '@/app/actions/shifts';
import type { ActiveShift } from '@/app/actions/shifts';
import { formatEGP, formatTime } from '@/lib/utils';

export function ShiftCloseCard({
  shift,
  action,
}: {
  shift: ActiveShift;
  action: (formData: FormData) => Promise<{ error?: string; success?: boolean } | void>;
}) {
  const [closingCash, setClosingCash] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setError(null);
    formData.set('closing_cash', closingCash);
    formData.set('notes', notes);

    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) setError(result.error);
    });
  }

  const openedTime = formatTime(shift.opened_at);

  return (
    <div className="card border-2 border-blue-200 bg-blue-50/50">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <LogOut size={24} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">تقفيل الشفت</h2>
            <p className="text-sm text-slate-600">
              مفتوح منذ <strong>{openedTime}</strong>
            </p>
          </div>
        </div>
        <div className="text-end">
          <div className="text-xs text-slate-500">النقدية الافتتاحية</div>
          <div className="text-lg font-bold text-slate-900">
            {formatEGP(shift.opening_cash)}
          </div>
        </div>
      </div>

      <form action={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            <Calculator size={14} className="inline-block ml-1" />
            عدّ الفلوس الموجودة في الدرج (ج.م)
          </label>
          <input
            type="number"
            value={closingCash}
            onChange={e => setClosingCash(e.target.value)}
            className="input !text-2xl !py-3 text-center font-bold"
            min="0"
            step="1"
            autoFocus
            required
            placeholder="0.00"
          />
          <p className="text-xs text-slate-500 mt-1">
            عدّ كل الفلوس (فئات + فكة) واكتب الإجمالي
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            ملاحظات (اختياري)
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            className="input min-h-[60px]"
            placeholder="أي ملاحظة على الشفت..."
          />
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
          ⚠️ عند التأكيد سيتم تقفيل الشفت وإرسال تقرير للأدمنز عبر التليجرام
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="btn-primary w-full !py-3 !text-base"
        >
          {isPending ? 'جاري التقفيل...' : 'تأكيد التقفيل'}
        </button>
      </form>
    </div>
  );
}