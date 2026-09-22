'use client';

import { X, Printer, CheckCircle2 } from 'lucide-react';
import { formatEGP, formatDate } from '@/lib/utils';
import { PrinterButton } from '@/components/pos/PrinterButton';
import { useEffect, useState } from 'react';
import { getShopSettings, type ShopSettings } from '@/app/actions/shop-settings';

interface Sale {
  id: string;
  invoice_number: string;
  total: number;
  paid: number;
  change_due: number;
  payment_method: string;
  created_at: string;
  cashier_name?: string;
}

export function ReceiptDialog({
  sale,
  onClose,
}: {
  sale: Sale;
  onClose: () => void;
}) {
  const [shop, setShop] = useState<ShopSettings | null>(null);

  // Load shop settings once (name + phone) — saved in Settings page
  useEffect(() => {
    getShopSettings().then(setShop).catch(() => setShop({ shop_name: 'المحل', shop_phone: '' }));
  }, []);

  const receipt = {
    invoice_number: sale.invoice_number,
    created_at: sale.created_at,
    cashier_name: sale.cashier_name ?? 'الكاشير',
    items: [{
      name: 'إجمالي الفاتورة',
      quantity: 1,
      unit_price: sale.total,
      line_total: sale.total,
    }],
    subtotal: sale.total,
    discount: 0,
    total: sale.total,
    paid: sale.paid,
    change_due: sale.change_due,
    payment_method: sale.payment_method,
    shop: shop
      ? { shop_name: shop.shop_name, shop_phone: shop.shop_phone }
      : undefined,
    footer_text: shop?.receipt_footer || undefined,
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-6 text-center bg-green-50 border-b border-green-200">
          <CheckCircle2 size={48} className="mx-auto text-green-600 mb-2" />
          <h2 className="text-xl font-bold text-green-800">تمت العملية بنجاح</h2>
          <p className="text-sm text-green-700 mt-1">فاتورة رقم {sale.invoice_number}</p>
        </div>

        <div className="p-6 font-mono text-sm space-y-3" id="receipt-print">
          <div className="text-center border-b border-dashed border-slate-300 pb-3">
            <h3 className="font-bold text-base">{shop?.shop_name ?? 'المحل'}</h3>
            {shop?.shop_phone && (
              <p className="text-xs text-slate-600" dir="ltr">📞 {shop.shop_phone}</p>
            )}
            <p className="text-xs text-slate-500">فاتورة بيع</p>
          </div>

          <div className="flex justify-between text-xs text-slate-600">
            <span>التاريخ:</span>
            <span>{formatDate(sale.created_at)}</span>
          </div>

          <div className="flex justify-between text-xs text-slate-600">
            <span>رقم الفاتورة:</span>
            <span>{sale.invoice_number}</span>
          </div>

          <div className="border-t border-dashed border-slate-300 pt-3 space-y-1">
            <div className="flex justify-between">
              <span>طريقة الدفع:</span>
              <span className="font-semibold">
                {sale.payment_method === 'cash' ? 'نقدي' : sale.payment_method}
              </span>
            </div>
            <div className="flex justify-between">
              <span>المدفوع:</span>
              <span>{formatEGP(sale.paid)}</span>
            </div>
            <div className="flex justify-between">
              <span>الباقي:</span>
              <span>{formatEGP(sale.change_due)}</span>
            </div>
          </div>

          <div className="border-t border-dashed border-slate-300 pt-3 flex justify-between text-lg font-bold">
            <span>الإجمالي:</span>
            <span>{formatEGP(sale.total)}</span>
          </div>

          <div className="text-center text-xs text-slate-500 pt-3 border-t border-dashed border-slate-300">
            شكراً لتسوقك معنا 🌟
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="flex gap-2">
            <button onClick={() => window.print()} className="btn-secondary flex-1">
              <Printer size={16} />
              طباعة عادية
            </button>
            <button onClick={onClose} className="btn-primary flex-1">
              بيع جديد
            </button>
          </div>
          <PrinterButton receipt={receipt} />
        </div>
      </div>
    </div>
  );
}