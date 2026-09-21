'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Calculator, ChevronLeft, ChevronRight, Play, Check, DollarSign, FileText } from 'lucide-react';
import {
  generatePayrolls,
  approvePayroll,
  markPayrollPaid,
} from '@/app/actions/hr';
import { formatEGP, formatDate } from '@/lib/utils';

interface Payroll {
  id: string;
  user_id: string;
  month: number;
  year: number;
  base_salary: number;
  total_commission: number;
  total_overtime: number;
  total_bonuses: number;
  total_deductions: number;
  total_loan_payments: number;
  gross_salary: number;
  net_salary: number;
  working_days: number;
  present_days: number;
  late_count: number;
  absent_count: number;
  leave_days: number;
  total_sales: number;
  status: 'draft' | 'approved' | 'paid' | 'cancelled';
  generated_at: string;
  user: { full_name: string; username: string };
}

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const STATUS_LABELS: Record<string, { label: string; class: string }> = {
  draft: { label: 'مسودة', class: 'badge-neutral' },
  approved: { label: 'معتمد', class: 'badge-info' },
  paid: { label: 'مدفوع', class: 'badge-success' },
  cancelled: { label: 'ملغي', class: 'badge-danger' },
};

export function PayrollsView({
  payrolls,
  month,
  year,
  isAdmin,
}: {
  payrolls: Payroll[];
  month: number;
  year: number;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navigateMonth(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    router.push(`/hr/payrolls?month=${m}&year=${y}`);
  }

  const totalNet = payrolls.reduce((sum, p) => sum + Number(p.net_salary), 0);
  const totalGross = payrolls.reduce((sum, p) => sum + Number(p.gross_salary), 0);
  const totalDeductions = payrolls.reduce((sum, p) => sum + Number(p.total_deductions) + Number(p.total_loan_payments), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Calculator size={24} />
            المرتبات
          </h1>
          <p className="text-slate-600 mt-1">
            {isAdmin ? 'كشف حساب كل الموظفين' : 'كشف حسابك الشهري'}
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => {
              if (!confirm(`حساب/إعادة حساب كل المرتبات لـ ${MONTHS_AR[month - 1]} ${year}؟`)) return;
              startTransition(async () => {
                const result = await generatePayrolls(month, year);
                alert(`تم توليد ${result.generated} كشف حساب`);
                router.refresh();
              });
            }}
            disabled={isPending}
            className="btn-primary"
          >
            <Play size={16} />
            حساب المرتبات
          </button>
        )}
      </div>

      <div className="card flex items-center justify-between">
        <button onClick={() => navigateMonth(-1)} className="btn-ghost p-2">
          <ChevronRight size={18} />
        </button>
        <h2 className="text-lg font-bold text-slate-900">
          {MONTHS_AR[month - 1]} {year}
        </h2>
        <button onClick={() => navigateMonth(1)} className="btn-ghost p-2">
          <ChevronLeft size={18} />
        </button>
      </div>

      {payrolls.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="card !p-3">
            <div className="text-xs text-slate-600">إجمالي الرواتب</div>
            <div className="text-xl font-bold text-slate-900">{formatEGP(totalGross)}</div>
          </div>
          <div className="card !p-3 bg-red-50 border-red-200">
            <div className="text-xs text-red-700">إجمالي الخصومات</div>
            <div className="text-xl font-bold text-red-700">{formatEGP(totalDeductions)}</div>
          </div>
          <div className="card !p-3 bg-green-50 border-green-200">
            <div className="text-xs text-green-700">الصافي</div>
            <div className="text-xl font-bold text-green-700">{formatEGP(totalNet)}</div>
          </div>
        </div>
      )}

      <div className="card !p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">الموظف</th>
              <th className="text-end px-4 py-3 font-semibold">أساسي</th>
              <th className="text-end px-4 py-3 font-semibold">عمولة</th>
              <th className="text-end px-4 py-3 font-semibold">إضافي</th>
              <th className="text-end px-4 py-3 font-semibold">خصومات</th>
              <th className="text-end px-4 py-3 font-semibold">سلف</th>
              <th className="text-end px-4 py-3 font-semibold">الصافي</th>
              <th className="text-center px-4 py-3 font-semibold">حضور</th>
              <th className="text-center px-4 py-3 font-semibold">الحالة</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {payrolls.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                  <FileText size={32} className="mx-auto mb-2" />
                  لا توجد مرتبات محسوبة لهذا الشهر
                  {isAdmin && <p className="mt-2 text-xs">اضغط &#34;حساب المرتبات&#34; لتوليد الكشف</p>}
                </td>
              </tr>
            ) : payrolls.map(p => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-medium">{p.user?.full_name}</div>
                  <div className="text-xs text-slate-500">@{p.user?.username}</div>
                </td>
                <td className="px-4 py-3 text-end">{formatEGP(p.base_salary)}</td>
                <td className="px-4 py-3 text-end text-green-700">{formatEGP(p.total_commission)}</td>
                <td className="px-4 py-3 text-end">{formatEGP(p.total_overtime)}</td>
                <td className="px-4 py-3 text-end text-red-600">
                  {p.total_deductions > 0 ? `-${formatEGP(p.total_deductions)}` : '-'}
                </td>
                <td className="px-4 py-3 text-end text-red-600">
                  {p.total_loan_payments > 0 ? `-${formatEGP(p.total_loan_payments)}` : '-'}
                </td>
                <td className="px-4 py-3 text-end font-bold text-base">{formatEGP(p.net_salary)}</td>
                <td className="px-4 py-3 text-center text-xs">
                  <div>{p.present_days}/{p.working_days}</div>
                  {p.late_count > 0 && <div className="text-amber-600">{p.late_count} تأخير</div>}
                  {p.absent_count > 0 && <div className="text-red-600">{p.absent_count} غياب</div>}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={STATUS_LABELS[p.status]?.class ?? 'badge-neutral'}>
                    {STATUS_LABELS[p.status]?.label ?? p.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1 justify-end">
                    <Link href={`/hr/payrolls/${p.id}`} className="btn-ghost p-1.5" title="كشف مفصل">
                      <FileText size={14} />
                    </Link>
                    {isAdmin && p.status === 'draft' && (
                      <button
                        onClick={() => {
                          if (!confirm('اعتماد هذا الكشف؟')) return;
                          startTransition(async () => {
                            const r = await approvePayroll(p.id);
                            if (r.error) alert(r.error);
                            else router.refresh();
                          });
                        }}
                        className="btn-ghost p-1.5 text-blue-600"
                        title="اعتماد"
                      >
                        <Check size={14} />
                      </button>
                    )}
                    {isAdmin && p.status === 'approved' && (
                      <button
                        onClick={() => {
                          if (!confirm('تأكيد دفع المرتب؟ السلف هتخصم تلقائياً')) return;
                          startTransition(async () => {
                            const r = await markPayrollPaid(p.id);
                            if (r.error) alert(r.error);
                            else router.refresh();
                          });
                        }}
                        className="btn-ghost p-1.5 text-green-600"
                        title="تأكيد الدفع"
                      >
                        <DollarSign size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}