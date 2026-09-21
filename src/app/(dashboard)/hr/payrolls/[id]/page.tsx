import { redirect, notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getPayrollDetails } from '@/app/actions/hr';
import { formatEGP, formatDate } from '@/lib/utils';
import { ArrowRight, FileText, CheckCircle2, Clock, DollarSign } from 'lucide-react';
import Link from 'next/link';

const STATUS_LABELS: Record<string, { label: string; class: string }> = {
  draft: { label: 'مسودة', class: 'badge-neutral' },
  approved: { label: 'معتمد', class: 'badge-info' },
  paid: { label: 'مدفوع', class: 'badge-success' },
  cancelled: { label: 'ملغي', class: 'badge-danger' },
};

const ITEM_TYPE_LABELS: Record<string, string> = {
  base_salary: 'الراتب الأساسي',
  commission: 'العمولة',
  overtime: 'ساعات إضافية',
  bonus: 'مكافأة',
  late_deduction: 'خصم تأخير',
  absent_deduction: 'خصم غياب',
  loan_payment: 'سلف',
  other_deduction: 'خصم آخر',
  other_addition: 'إضافة أخرى',
};

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export default async function PayrollDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { id } = await params;
  const payroll = await getPayrollDetails(id);

  if (!payroll) notFound();

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-4">
      <Link href="/hr/payrolls" className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1">
        <ArrowRight size={14} />
        رجوع للمرتبات
      </Link>

      <div className="card print:shadow-none">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <FileText size={16} />
              كشف راتب
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              {payroll.user?.full_name}
            </h1>
            <div className="text-sm text-slate-500 mt-1">
              {MONTHS_AR[payroll.month - 1]} {payroll.year}
            </div>
          </div>
          <div className="text-end">
            <span className={STATUS_LABELS[payroll.status]?.class ?? 'badge-neutral'}>
              {STATUS_LABELS[payroll.status]?.label ?? payroll.status}
            </span>
            <div className="text-xs text-slate-500 mt-2">
              أُنشئ: {formatDate(payroll.generated_at)}
            </div>
            {payroll.paid_at && (
              <div className="text-xs text-green-600 mt-1">
                دُفع: {formatDate(payroll.paid_at)}
              </div>
            )}
          </div>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
          <StatBox icon={<Clock size={14} />} label="أيام العمل" value={`${payroll.present_days}/${payroll.working_days}`} />
          <StatBox icon={<Clock size={14} />} label="تأخير" value={payroll.late_count} color="amber" />
          <StatBox icon={<Clock size={14} />} label="غياب" value={payroll.absent_count} color="red" />
          <StatBox icon={<DollarSign size={14} />} label="مبيعات الشهر" value={formatEGP(payroll.total_sales)} color="green" />
        </div>

        {/* Detailed items */}
        <h2 className="font-bold text-slate-900 mb-2">تفاصيل الاستحقاقات والخصومات</h2>
        <table className="w-full text-sm mb-4">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-start px-3 py-2 font-semibold">البند</th>
              <th className="text-start px-3 py-2 font-semibold">الوصف</th>
              <th className="text-end px-3 py-2 font-semibold">المبلغ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(payroll.items as any[]).map((item: any) => (
              <tr key={item.id}>
                <td className="px-3 py-2">
                  <span className={`badge ${item.amount >= 0 ? 'badge-success' : 'badge-danger'}`}>
                    {ITEM_TYPE_LABELS[item.type] ?? item.type}
                  </span>
                </td>
                <td className="px-3 py-2 text-slate-600">{item.description}</td>
                <td className={`px-3 py-2 text-end font-bold ${
                  item.amount >= 0 ? 'text-green-700' : 'text-red-600'
                }`}>
                  {item.amount >= 0 ? '+' : ''}{formatEGP(item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={2} className="px-3 py-2 text-start">الإجمالي قبل الخصومات</td>
              <td className="px-3 py-2 text-end">{formatEGP(payroll.gross_salary)}</td>
            </tr>
            <tr className="bg-slate-50 text-red-700">
              <td colSpan={2} className="px-3 py-2 text-start">إجمالي الخصومات والسلف</td>
              <td className="px-3 py-2 text-end">
                -{formatEGP(Number(payroll.total_deductions) + Number(payroll.total_loan_payments))}
              </td>
            </tr>
            <tr className="bg-green-50 text-green-700 text-lg">
              <td colSpan={2} className="px-3 py-3 text-start font-bold">صافي الراتب</td>
              <td className="px-3 py-3 text-end font-bold">{formatEGP(payroll.net_salary)}</td>
            </tr>
          </tfoot>
        </table>

        {payroll.notes && (
          <div className="border-t border-slate-200 pt-3 text-sm text-slate-600">
            <strong>ملاحظات:</strong> {payroll.notes}
          </div>
        )}
      </div>

      <div className="flex gap-2 print:hidden">
        <button onClick={() => window.print()} className="btn-secondary">
          طباعة
        </button>
      </div>
    </div>
  );
}

function StatBox({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color?: 'green' | 'amber' | 'red' }) {
  const colors = {
    green: 'bg-green-50 text-green-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
  };
  return (
    <div className={`p-3 rounded-lg ${color ? colors[color] : 'bg-slate-50 text-slate-700'}`}>
      <div className="flex items-center gap-1 text-xs">{icon} {label}</div>
      <div className="text-lg font-bold mt-1">{value}</div>
    </div>
  );
}