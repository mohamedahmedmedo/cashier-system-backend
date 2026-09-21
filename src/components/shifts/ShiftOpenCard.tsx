'use client';

import { useState, useTransition } from 'react';
import { LogIn, Wallet } from 'lucide-react';
import { openShift } from '@/app/actions/shifts';

export function ShiftOpenCard({
  action,
}: {
  action: (formData: FormData) => Promise<{ error?: string; success?: boolean } | void>;
}) {
  const [openingCash, setOpeningCash] = useState('500');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setError(null);
    formData.set('opening_cash', openingCash);
    formData.set('device_id', getDeviceId());

    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="card border-2 border-green-200 bg-green-50/50">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-12 h-12 rounded-lg bg-green-600 text-white flex items-center justify-center">
          <LogIn size={24} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">فتح شفت جديد</h2>
          <p className="text-sm text-slate-600">
            حدد الفلوس الموجودة في الدرج (النقدية الافتتاحية)
          </p>
        </div>
      </div>

      <form action={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            <Wallet size={14} className="inline-block ml-1" />
            النقدية الافتتاحية (ج.م)
          </label>
          <input
            type="number"
            value={openingCash}
            onChange={e => setOpeningCash(e.target.value)}
            className="input !text-2xl !py-3 text-center font-bold"
            min="0"
            step="1"
            autoFocus
            required
          />
          <div className="flex flex-wrap gap-2 mt-2">
            {[100, 200, 500, 1000, 2000].map(amt => (
              <button
                key={amt}
                type="button"
                onClick={() => setOpeningCash(String(amt))}
                className="btn-secondary !py-1 !px-3 !text-sm"
              >
                {amt} ج.م
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="btn-primary w-full !py-3 !text-base"
        >
          {isPending ? 'جاري الفتح...' : 'فتح الشفت'}
        </button>
      </form>
    </div>
  );
}

function getDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  let id = localStorage.getItem('device_id');
  if (!id) {
    id = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem('device_id', id);
  }
  return id;
}