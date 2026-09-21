import { redirect, notFound } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getCustomer } from '@/app/actions/customers';
import { formatEGP, formatDate } from '@/lib/utils';
import { Phone, FileText, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { id } = await params;
  const customer = await getCustomer(id);

  if (!customer) notFound();

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <Link href="/customers" className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1">
        <ArrowRight size={14} />
        رجوع للعملاء
      </Link>

      <div className="card">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-2xl font-bold">
            {(customer.name ?? '?').charAt(0)}
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-slate-900">{customer.name ?? '(بدون اسم)'}</h1>
            {customer.phone && (
              <a href={`tel:${customer.phone}`} className="text-slate-600 flex items-center gap-1 mt-1 hover:text-brand-600">
                <Phone size={14} />
                {customer.phone}
              </a>
            )}
            {customer.notes && (
              <p className="text-sm text-slate-500 mt-2">{customer.notes}</p>
            )}
          </div>
          <div className="text-end">
            <div className="text-sm text-slate-600">إجمالي المشتريات</div>
            <div className="text-2xl font-bold text-brand-700">
              {formatEGP(customer.total_purchases)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              عميل منذ {formatDate(customer.created_at)}
            </div>
          </div>
        </div>
      </div>

      <div className="card !p-0 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <FileText size={18} />
          <h2 className="font-bold text-slate-900">فواتير العميل ({(customer.sales ?? []).length})</h2>
        </div>
        {(customer.sales ?? []).length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            لا يوجد فواتير لهذا العميل
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-start px-4 py-3 font-semibold">الفاتورة</th>
                <th className="text-start px-4 py-3 font-semibold">التاريخ</th>
                <th className="text-start px-4 py-3 font-semibold">الدفع</th>
                <th className="text-end px-4 py-3 font-semibold">الإجمالي</th>
                <th className="text-center px-4 py-3 font-semibold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(customer.sales as any[]).map((sale: any) => (
                <tr key={sale.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs">{sale.invoice_number}</td>
                  <td className="px-4 py-3">{formatDate(sale.created_at)}</td>
                  <td className="px-4 py-3">{sale.payment_method === 'cash' ? 'كاش' : sale.payment_method}</td>
                  <td className="px-4 py-3 text-end font-bold">{formatEGP(sale.total)}</td>
                  <td className="px-4 py-3 text-center">
                    {sale.status === 'completed' && <span className="badge-success">مكتمل</span>}
                    {sale.status === 'partially_returned' && <span className="badge-warning">مرتجع جزئي</span>}
                    {sale.status === 'fully_returned' && <span className="badge-danger">مرتجع كلي</span>}
                    {sale.status === 'voided' && <span className="badge-neutral">ملغي</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}