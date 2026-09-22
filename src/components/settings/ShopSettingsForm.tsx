'use client';

import { useState, useTransition } from 'react';
import { Save, Check } from 'lucide-react';
import { saveShopSettings } from '@/app/actions/shop-settings';

export function ShopSettingsForm({
  initialShopName,
  initialShopPhone,
  initialFooter,
}: {
  initialShopName: string;
  initialShopPhone: string;
  initialFooter: string;
}) {
  const [shopName, setShopName] = useState(initialShopName);
  const [shopPhone, setShopPhone] = useState(initialShopPhone);
  const [footer, setFooter] = useState(initialFooter);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    startTransition(async () => {
      const result = await saveShopSettings({
        shop_name: shopName,
        shop_phone: shopPhone,
        receipt_footer: footer,
      });

      if (result?.error) {
        setError(result.error);
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            اسم المحل *
          </label>
          <input
            value={shopName}
            onChange={e => setShopName(e.target.value)}
            required
            className="input"
            placeholder="مثال: محل الأناقة"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            رقم التليفون
          </label>
          <input
            value={shopPhone}
            onChange={e => setShopPhone(e.target.value)}
            className="input"
            placeholder="مثال: 01012345678"
            dir="ltr"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          تذييل الفاتورة (اختياري)
        </label>
        <input
          value={footer}
          onChange={e => setFooter(e.target.value)}
          className="input"
          placeholder="مثال: شكراً لتسوقك معنا — الاستبدال خلال 14 يوم"
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {saved && (
        <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700 flex items-center gap-2">
          <Check size={16} />
          تم الحفظ — الفواتير الجديدة هتستخدم البيانات دي
        </div>
      )}

      <button type="submit" disabled={isPending} className="btn-primary flex items-center gap-2">
        <Save size={16} />
        {isPending ? 'جاري الحفظ...' : 'حفظ بيانات المحل'}
      </button>
    </form>
  );
}