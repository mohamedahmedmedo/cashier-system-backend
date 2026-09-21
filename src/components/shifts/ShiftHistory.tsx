import { formatDate, formatEGP } from '@/lib/utils';

interface Shift {
  id: string;
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  closing_cash_actual: number | null;
  closing_cash_difference: number | null;
  total_sales: number;
  status: 'open' | 'closed' | 'audited';
  user: { full_name: string } | null;
}

export function ShiftHistory({ shifts }: { shifts: Shift[] }) {
  if (shifts.length === 0) {
    return (
      <div className="card text-center text-slate-400 py-12">
        لا يوجد شيفتات سابقة
      </div>
    );
  }

  return (
    <div className="card !p-0 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200">
        <h2 className="text-lg font-bold text-slate-900">سجل الشيفتات</h2>
      </div>

      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">الموظف</th>
              <th className="text-start px-4 py-3 font-semibold">فُتح</th>
              <th className="text-start px-4 py-3 font-semibold">أُغلق</th>
              <th className="text-end px-4 py-3 font-semibold">افتتاحية</th>
              <th className="text-end px-4 py-3 font-semibold">مبيعات</th>
              <th className="text-end px-4 py-3 font-semibold">الفرق</th>
              <th className="text-center px-4 py-3 font-semibold">الحالة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {shifts.map(shift => {
              const variance = shift.closing_cash_difference;
              return (
                <tr key={shift.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">{shift.user?.full_name ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(shift.opened_at)}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {shift.closed_at ? formatDate(shift.closed_at) : '-'}
                  </td>
                  <td className="px-4 py-3 text-end">{formatEGP(shift.opening_cash)}</td>
                  <td className="px-4 py-3 text-end font-bold">{formatEGP(shift.total_sales)}</td>
                  <td className="px-4 py-3 text-end">
                    {variance === null ? (
                      <span className="text-slate-400">-</span>
                    ) : variance === 0 ? (
                      <span className="text-green-600 font-bold">✅ مطابق</span>
                    ) : variance > 0 ? (
                      <span className="text-blue-600">📈 +{formatEGP(variance)}</span>
                    ) : (
                      <span className="text-red-600 font-bold">📉 {formatEGP(variance)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {shift.status === 'open' ? (
                      <span className="badge-success">مفتوح</span>
                    ) : shift.status === 'closed' ? (
                      <span className="badge-neutral">مقفول</span>
                    ) : (
                      <span className="badge-info">مراجع</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}