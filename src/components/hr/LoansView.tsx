'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DollarSign, Plus, Check, X } from 'lucide-react';
import { requestLoan, approveLoan, rejectLoan } from '@/app/actions/hr';
import { formatDate, formatEGP } from '@/lib/utils';

interface Loan {
  id: string;
  user_id: string;
  amount: number;
  monthly_deduction: number;
  remaining: number;
  total_paid: number;
  reason: string | null;
  status: string;
  requested_at: string;
  approved_at: string | null;
  notes: string | null;
  user?: { full_name: string; username: string };
  approved_by_user?: { full_name: string } | null;
}

const STATUS_LABELS: Record<string, { label: string; class: string }> = {
  pending: { label: 'معلقة', class: 'badge-warning' },
  approved: { label: 'معتمدة', class: 'badge-info' },
  active: { label: 'نشطة', class: 'badge-success' },
  paid: { label: 'مسددة', class: 'badge-neutral' },
  rejected: { label: 'مرفوضة', class: 'badge-danger' },
  cancelled: { label: 'ملغية', class: 'badge-neutral' },
};

export function LoansView({
  myLoans,
  allLoans,
  isAdmin,
}: {
  myLoans: Loan[];
  allLoans: Loan[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'mine' | 'all'>(isAdmin ? 'all' : 'mine');
  const [requesting, setRequesting] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <DollarSign size={24} />
            السلف
          </h1>
          <p className="text-slate-600 mt-1">
            {isAdmin ? 'إدارة كل طلبات السلف' : 'طلبات السلف الخاصة بيك'}
          </p>
        </div>
        <button
          onClick={() => setRequesting(true)}
          className="btn-primary"
        >
          <Plus size={16} />
          طلب سلفة
        </button>
      </div>

      {isAdmin && (
        <div className="flex border-b border-slate-200">
          {[
            { key: 'all', label: `كل الطلبات (${allLoans.length})` },
            { key: 'mine', label: `طلباتي (${myLoans.length})` },
          ].map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as any)}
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
      )}

      <div className="card !p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {isAdmin && tab === 'all' && <th className="text-start px-4 py-3 font-semibold">الموظف</th>}
              <th className="text-end px-4 py-3 font-semibold">المبلغ</th>
              <th className="text-end px-4 py-3 font-semibold">القسط</th>
              <th className="text-end px-4 py-3 font-semibold">المتبقي</th>
              <th className="text-start px-4 py-3 font-semibold">السبب</th>
              <th className="text-start px-4 py-3 font-semibold">التاريخ</th>
              <th className="text-center px-4 py-3 font-semibold">الحالة</th>
              {isAdmin && tab === 'all' && <th className="px-4 py-3"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(tab === 'mine' ? myLoans : allLoans).length === 0 ? (
              <tr>
                <td colSpan={isAdmin && tab === 'all' ? 8 : 6} className="px-4 py-12 text-center text-slate-400">
                  لا توجد طلبات
                </td>
              </tr>
            ) : (tab === 'mine' ? myLoans : allLoans).map(l => (
              <tr key={l.id} className="hover:bg-slate-50">
                {isAdmin && tab === 'all' && (
                  <td className="px-4 py-3 font-medium">{l.user?.full_name}</td>
                )}
                <td className="px-4 py-3 text-end font-bold">{formatEGP(l.amount)}</td>
                <td className="px-4 py-3 text-end">{formatEGP(l.monthly_deduction)}</td>
                <td className="px-4 py-3 text-end">
                  {l.status === 'paid' ? <span className="text-green-600">✓ مسدد</span> : formatEGP(l.remaining)}
                </td>
                <td className="px-4 py-3 text-slate-600 text-xs">{l.reason ?? '-'}</td>
                <td className="px-4 py-3 text-slate-600 text-xs">{formatDate(l.requested_at)}</td>
                <td className="px-4 py-3 text-center">
                  <span className={STATUS_LABELS[l.status]?.class ?? 'badge-neutral'}>
                    {STATUS_LABELS[l.status]?.label ?? l.status}
                  </span>
                </td>
                {isAdmin && tab === 'all' && (
                  <td className="px-4 py-3">
                    {l.status === 'pending' && (
                      <div className="flex items-center gap-1 justify-end">
                        <button
                          onClick={() => {
                            if (!confirm('موافقة على السلفة؟')) return;
                            startTransition(async () => {
                              await approveLoan(l.id);
                              router.refresh();
                            });
                          }}
                          className="btn-ghost p-1.5 text-green-600"
                          title="موافقة"
                        >
                          <Check size={16} />
                        </button>
                        <button
                          onClick={() => {
                            if (!confirm('رفض السلفة؟')) return;
                            startTransition(async () => {
                              await rejectLoan(l.id);
                              router.refresh();
                            });
                          }}
                          className="btn-ghost p-1.5 text-red-600"
                          title="رفض"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {requesting && (
        <RequestLoanDialog
          isPending={isPending}
          onClose={() => setRequesting(false)}
          onSubmit={(data) => {
            startTransition(async () => {
              const result = await requestLoan(data);
              if (result.error) {
                alert(result.error);
              } else {
                setRequesting(false);
                router.refresh();
              }
            });
          }}
        />
      )}
    </div>
  );
}

function RequestLoanDialog({
  isPending, onClose, onSubmit,
}: { isPending: boolean; onClose: () => void; onSubmit: (data: { amount: number; monthly_deduction: number; reason?: string }) => void }) {
  const [amount, setAmount] = useState('');
  const [monthlyDeduction, setMonthlyDeduction] = useState('');
  const [reason, setReason] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200 flex items-center gap-2">
          <DollarSign size={20} />
          <h2 className="text-xl font-bold">طلب سلفة جديدة</h2>
        </div>
        <form
          onSubmit={e => {
            e.preventDefault();
            onSubmit({
              amount: parseFloat(amount),
              monthly_deduction: parseFloat(monthlyDeduction),
              reason: reason || undefined,
            });
          }}
          className="p-6 space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">المبلغ المطلوب *</label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
              min="1"
              className="input text-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">القسط الشهري *</label>
            <input
              type="number"
              step="0.01"
              value={monthlyDeduction}
              onChange={e => setMonthlyDeduction(e.target.value)}
              required
              min="1"
              className="input text-lg"
            />
            <p className="text-xs text-slate-500 mt-1">سيتم خصمه تلقائياً من مرتبك كل شهر</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">السبب</label>
            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="input min-h-[60px]"
              placeholder="ليه محتاج السلفة؟"
            />
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
            💡 السلفة بتتسدد من المرتب شهرياً. الحد الأقصى للسلف = 2× مرتبك الأساسي.
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose} className="btn-secondary">إلغاء</button>
            <button type="submit" disabled={isPending} className="btn-primary">
              {isPending ? 'جاري الإرسال...' : 'إرسال الطلب'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}