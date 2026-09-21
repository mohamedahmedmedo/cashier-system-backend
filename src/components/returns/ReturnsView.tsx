'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Search, RotateCcw, X, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  getSaleForReturn,
  createReturnRequest,
  confirmReturn,
} from '@/app/actions/returns';
import { formatEGP, formatDate } from '@/lib/utils';
import type { UserRole } from '@/lib/auth';

interface Sale {
  id: string;
  invoice_number: string;
  total: number;
  paid: number;
  change_due: number;
  status: string;
  created_at: string;
  customer: { id: string; name: string; phone: string } | null;
  user: { full_name: string } | null;
  items: SaleItem[];
}

interface SaleItem {
  id: string;
  quantity: number;
  unit_price: number;
  discount: number;
  line_total: number;
  returned_quantity?: number;
  available_quantity?: number;
  product: { id: string; name: string; barcode: string; sku: string; price: number };
}

interface ReturnRecord {
  id: string;
  return_number: string;
  return_type: 'refund' | 'exchange';
  refund_amount: number;
  status: string;
  reason: string | null;
  created_at: string;
  approved_at: string | null;
  user: { full_name: string } | null;
  original: { invoice_number: string; total: number } | null;
}

type Tab = 'new' | 'pending' | 'history';

export function ReturnsView({
  userRole,
  initialPending,
  initialHistory,
}: {
  userRole: UserRole;
  initialPending: ReturnRecord[];
  initialHistory: ReturnRecord[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('new');
  const [searchQuery, setSearchQuery] = useState('');
  const [sale, setSale] = useState<Sale | null>(null);
  const [selectedItems, setSelectedItems] = useState<Map<string, number>>(new Map());
  const [returnType, setReturnType] = useState<'refund' | 'exchange'>('refund');
  const [reason, setReason] = useState('');
  const [pendingReturn, setPendingReturn] = useState<ReturnRecord | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setError(null);
    setSale(null);
    setSelectedItems(new Map());
    setPendingReturn(null);

    startTransition(async () => {
      const result = await getSaleForReturn(searchQuery);
      if (!result) {
        setError(`لم يتم العثور على فاتورة برقم: ${searchQuery}`);
        return;
      }
      setSale(result as Sale);
    });
  }

  function toggleItem(itemId: string, maxQty: number) {
    const newMap = new Map(selectedItems);
    if (newMap.has(itemId)) {
      newMap.delete(itemId);
    } else {
      newMap.set(itemId, maxQty);
    }
    setSelectedItems(newMap);
  }

  function updateItemQty(itemId: string, qty: number, maxQty: number) {
    if (qty <= 0) {
      const newMap = new Map(selectedItems);
      newMap.delete(itemId);
      setSelectedItems(newMap);
    } else {
      const newMap = new Map(selectedItems);
      newMap.set(itemId, Math.min(qty, maxQty));
      setSelectedItems(newMap);
    }
  }

  function computeRefundTotal(): number {
    if (!sale) return 0;
    let total = 0;
    sale.items.forEach(item => {
      const qty = selectedItems.get(item.id);
      if (qty && qty > 0) {
        const itemDiscountPerUnit = item.discount / item.quantity;
        total += item.unit_price * qty - itemDiscountPerUnit * qty;
      }
    });
    return Math.max(0, total);
  }

  function handleSubmitReturn() {
    if (!sale || selectedItems.size === 0) {
      setError('اختار منتج واحد على الأقل');
      return;
    }

    setError(null);
    const items = Array.from(selectedItems.entries()).map(([sale_item_id, quantity]) => ({
      sale_item_id,
      quantity,
    }));

    startTransition(async () => {
      const result = await createReturnRequest({
        sale_id: sale.id,
        return_type: returnType,
        items,
        reason: reason || undefined,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      setSuccess('تم إرسال الطلب. في انتظار موافقة الأدمن والـ OTP...');
      setSale(null);
      setSelectedItems(new Map());
      setReason('');
      setSearchQuery('');
      router.refresh();
    });
  }

  function handleConfirmOtp() {
    if (!pendingReturn || !otpCode) return;

    setError(null);
    startTransition(async () => {
      const result = await confirmReturn(pendingReturn.id, otpCode);
      if (result.error) {
        setError(result.error);
        return;
      }

      setSuccess(`✅ تم تنفيذ الاسترجاع ${pendingReturn.return_number} بنجاح`);
      setPendingReturn(null);
      setOtpCode('');
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <RotateCcw size={24} />
          الاسترجاع
        </h1>
        <p className="text-slate-600 mt-1">ابحث عن الفاتورة واختار المنتجات المراد استرجاعها</p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-start gap-2">
          <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700 flex items-start gap-2">
          <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" />
          {success}
          <button onClick={() => setSuccess(null)} className="ms-auto"><X size={14} /></button>
        </div>
      )}

      <div className="flex border-b border-slate-200">
        {[
          { key: 'new', label: 'استرجاع جديد' },
          { key: 'pending', label: `معلقة (${initialPending.length})` },
          { key: 'history', label: 'السجل' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as Tab)}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
              tab === t.key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'new' && (
        <div className="space-y-4">
          <form onSubmit={handleSearch} className="card flex gap-2">
            <div className="relative flex-1">
              <Search size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="رقم الفاتورة (INV-000123)"
                className="input ps-9"
              />
            </div>
            <button type="submit" disabled={isPending} className="btn-primary">
              بحث
            </button>
          </form>

          {sale && (
            <div className="card space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-sm text-slate-600">فاتورة</div>
                  <div className="font-bold text-lg">{sale.invoice_number}</div>
                  <div className="text-xs text-slate-500">
                    {formatDate(sale.created_at)} · {sale.user?.full_name}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-sm text-slate-600">الإجمالي</div>
                  <div className="font-bold text-lg">{formatEGP(sale.total)}</div>
                </div>
              </div>

              <div className="space-y-2">
                {sale.items.map(item => {
                  const maxQty = item.available_quantity ?? item.quantity;
                  const isSelected = selectedItems.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-lg border transition-colors ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50'
                          : 'border-slate-200 hover:border-slate-300'
                      } ${maxQty <= 0 ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={maxQty <= 0}
                          onChange={() => toggleItem(item.id, maxQty)}
                          className="mt-1"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium">{item.product.name}</div>
                          <div className="text-xs text-slate-500">
                            <span className="font-mono">{item.product.barcode}</span>
                            <span className="mx-2">·</span>
                            <span>{formatEGP(item.unit_price)} × {item.quantity}</span>
                          </div>
                          {item.returned_quantity && item.returned_quantity > 0 && (
                            <div className="text-xs text-amber-600 mt-1">
                              اترجع منه {item.returned_quantity} من قبل
                            </div>
                          )}
                        </div>
                        {isSelected && maxQty > 0 && (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="1"
                              max={maxQty}
                              value={selectedItems.get(item.id) ?? 1}
                              onChange={e =>
                                updateItemQty(item.id, parseInt(e.target.value) || 0, maxQty)
                              }
                              className="w-16 input text-center !py-1 !text-sm"
                            />
                            <span className="text-xs text-slate-500">/{maxQty}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">نوع العملية</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['refund', 'exchange'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setReturnType(t)}
                      className={`p-3 rounded-lg border text-sm font-medium transition-colors ${
                        returnType === t
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {t === 'refund' ? '💸 استرجاع نقدي' : '🔄 استبدال'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">السبب (اختياري)</label>
                <textarea
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  className="input min-h-[60px]"
                  placeholder="ليه العميل بيرجع المنتج؟"
                />
              </div>

              <div className="bg-slate-50 rounded-lg p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm text-slate-600">إجمالي الاسترجاع</div>
                  <div className="text-2xl font-bold text-brand-700">
                    {formatEGP(computeRefundTotal())}
                  </div>
                </div>
                <button
                  onClick={handleSubmitReturn}
                  disabled={isPending || selectedItems.size === 0}
                  className="btn-primary"
                >
                  {isPending ? 'جاري الإرسال...' : 'إرسال الطلب'}
                </button>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
                ⚠️ الطلب هيتبعت للأدمنز على التليجرام. لازم الأدمن يوافق ويبعت OTP قبل ما التنفيذ يحصل.
              </div>
            </div>
          )}

          {pendingReturn && (
            <OtpDialog
              pendingReturn={pendingReturn}
              otpCode={otpCode}
              setOtpCode={setOtpCode}
              isPending={isPending}
              error={error}
              onConfirm={handleConfirmOtp}
              onClose={() => { setPendingReturn(null); setOtpCode(''); setError(null); }}
            />
          )}
        </div>
      )}

      {tab === 'pending' && (
        <ReturnsList records={initialPending} emptyMessage="لا توجد طلبات معلقة" />
      )}

      {tab === 'history' && (
        <ReturnsList records={initialHistory} emptyMessage="لا يوجد سجل" />
      )}
    </div>
  );
}

function ReturnsList({ records, emptyMessage }: { records: ReturnRecord[]; emptyMessage: string }) {
  if (records.length === 0) {
    return (
      <div className="card text-center text-slate-400 py-12">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="card !p-0 overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th className="text-start px-4 py-3 font-semibold">رقم الطلب</th>
            <th className="text-start px-4 py-3 font-semibold">الفاتورة</th>
            <th className="text-start px-4 py-3 font-semibold">الكاشير</th>
            <th className="text-start px-4 py-3 font-semibold">النوع</th>
            <th className="text-end px-4 py-3 font-semibold">المبلغ</th>
            <th className="text-start px-4 py-3 font-semibold">التاريخ</th>
            <th className="text-center px-4 py-3 font-semibold">الحالة</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {records.map(r => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-mono text-xs">{r.return_number}</td>
              <td className="px-4 py-3 font-mono text-xs">{r.original?.invoice_number}</td>
              <td className="px-4 py-3">{r.user?.full_name ?? '-'}</td>
              <td className="px-4 py-3">
                {r.return_type === 'refund' ? '💸 نقدي' : '🔄 استبدال'}
              </td>
              <td className="px-4 py-3 text-end font-bold">{formatEGP(r.refund_amount)}</td>
              <td className="px-4 py-3 text-slate-600">{formatDate(r.created_at)}</td>
              <td className="px-4 py-3 text-center">
                {r.status === 'pending' && <span className="badge-warning">معلق</span>}
                {r.status === 'completed' && <span className="badge-success">مكتمل</span>}
                {r.status === 'rejected' && <span className="badge-danger">مرفوض</span>}
                {r.status === 'approved' && <span className="badge-info">معتمد</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OtpDialog({
  pendingReturn,
  otpCode,
  setOtpCode,
  isPending,
  error,
  onConfirm,
  onClose,
}: {
  pendingReturn: ReturnRecord;
  otpCode: string;
  setOtpCode: (v: string) => void;
  isPending: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xl font-bold">أدخل كود OTP</h2>
          <button onClick={onClose} className="btn-ghost p-2"><X size={20} /></button>
        </div>
        <div className="p-6 space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-900">
            <p>الكود اتبعت من الأدمن للتليجرام.</p>
            <p className="mt-1">لو مش وصلك، استنى دقيقة أو اطلب من الأدمن يبعت كود جديد.</p>
          </div>
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            value={otpCode}
            onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
            className="input text-center text-3xl font-bold tracking-widest"
            placeholder="000000"
            autoFocus
          />
          <div className="text-xs text-slate-500 text-center">
            المبلغ: <strong>{formatEGP(pendingReturn.refund_amount)}</strong>
          </div>
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              {error}
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-secondary flex-1">إلغاء</button>
            <button
              onClick={onConfirm}
              disabled={otpCode.length !== 6 || isPending}
              className="btn-primary flex-1"
            >
              {isPending ? 'جاري التحقق...' : 'تأكيد'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}