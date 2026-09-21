'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Download, FileSpreadsheet, FileText, FileCode, BarChart3, Package, Users as UsersIcon, Banknote, Calendar } from 'lucide-react';
import { formatEGP } from '@/lib/utils';

type ReportType = 'cashflow' | 'products' | 'employees' | 'inventory';

interface Props {
  type: ReportType;
  from: string;
  to: string;
  cashflow: any;
  products: any;
  employees: any;
  inventory: any;
}

const TABS: { key: ReportType; label: string; icon: React.ReactNode }[] = [
  { key: 'cashflow', label: 'حركة النقدية', icon: <Banknote size={16} /> },
  { key: 'products', label: 'أداء المنتجات', icon: <Package size={16} /> },
  { key: 'employees', label: 'أداء الموظفين', icon: <UsersIcon size={16} /> },
  { key: 'inventory', label: 'المخزون', icon: <BarChart3 size={16} /> },
];

export function AdvancedReportsView({ type, from, to, cashflow, products, employees, inventory }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [dateFrom, setDateFrom] = useState(from);
  const [dateTo, setDateTo] = useState(to);

  function applyFilters() {
    router.push(`/reports?type=${type}&from=${dateFrom}&to=${dateTo}`);
  }

  function downloadFile(format: 'xlsx' | 'pdf' | 'csv') {
    const url = `/api/reports/export?type=${type}&format=${format}&from=${from}&to=${to}`;
    window.location.href = url;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">التقارير المتقدمة</h1>
          <p className="text-slate-600 mt-1">تحليلات، تصدير Excel/PDF، رؤى تجارية</p>
        </div>
      </div>

      {/* Filters + Export */}
      <div className="card flex flex-col lg:flex-row gap-4">
        <div className="flex-1 flex flex-wrap items-center gap-2">
          <Calendar size={16} className="text-slate-500" />
          <span className="text-sm text-slate-600">من:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={e => setDateFrom(e.target.value)}
            className="input !py-1.5 !text-sm"
          />
          <span className="text-sm text-slate-600">إلى:</span>
          <input
            type="date"
            value={dateTo}
            onChange={e => setDateTo(e.target.value)}
            className="input !py-1.5 !text-sm"
          />
          <button onClick={applyFilters} className="btn-primary !py-1.5 !text-sm">
            تطبيق
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600">تصدير:</span>
          <button onClick={() => downloadFile('xlsx')} className="btn-secondary !py-1.5 !text-sm">
            <FileSpreadsheet size={14} />
            Excel
          </button>
          <button onClick={() => downloadFile('pdf')} className="btn-secondary !py-1.5 !text-sm">
            <FileText size={14} />
            PDF
          </button>
          <button onClick={() => downloadFile('csv')} className="btn-secondary !py-1.5 !text-sm">
            <FileCode size={14} />
            CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => router.push(`/reports?type=${t.key}&from=${from}&to=${to}`)}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              type === t.key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {type === 'cashflow' && cashflow && <CashFlowView data={cashflow} />}
      {type === 'products' && products && <ProductsView data={products} />}
      {type === 'employees' && employees && <EmployeesView data={employees} />}
      {type === 'inventory' && inventory && <InventoryView data={inventory} />}
    </div>
  );
}

function CashFlowView({ data }: { data: any }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="إجمالي المبيعات" value={formatEGP(data.totals.sales)} color="green" />
        <KpiCard label="إجمالي المرتجعات" value={formatEGP(data.totals.returns)} color="amber" />
        <KpiCard label="صافي" value={formatEGP(data.totals.net)} color="blue" />
        <KpiCard
          label="عجز/زيادة النقدية"
          value={formatEGP(Math.abs(data.totals.variance))}
          count={data.totals.variance > 0 ? 'زيادة' : data.totals.variance < 0 ? 'عجز' : 'مطابق'}
          color={data.totals.variance === 0 ? 'green' : data.totals.variance > 0 ? 'blue' : 'red'}
        />
      </div>

      <div className="card !p-0 overflow-hidden">
        <div className="px-6 py-3 border-b border-slate-200 font-bold">الحركة اليومية</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">التاريخ</th>
              <th className="text-end px-4 py-3 font-semibold">المبيعات</th>
              <th className="text-end px-4 py-3 font-semibold">المرتجعات</th>
              <th className="text-end px-4 py-3 font-semibold">الصافي</th>
              <th className="text-end px-4 py-3 font-semibold">المعاملات</th>
              <th className="text-end px-4 py-3 font-semibold">عجز/زيادة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.daily.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">لا توجد بيانات</td></tr>
            ) : data.daily.map((d: any) => (
              <tr key={d.date} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{d.date}</td>
                <td className="px-4 py-3 text-end text-green-700">{formatEGP(d.sales)}</td>
                <td className="px-4 py-3 text-end text-amber-700">{d.returns > 0 ? formatEGP(d.returns) : '-'}</td>
                <td className="px-4 py-3 text-end font-bold">{formatEGP(d.net)}</td>
                <td className="px-4 py-3 text-end text-slate-600">{d.transactions}</td>
                <td className="px-4 py-3 text-end">
                  {d.variance === 0 ? <span className="text-slate-400">-</span>
                    : d.variance > 0 ? <span className="text-blue-600">+{formatEGP(d.variance)}</span>
                    : <span className="text-red-600 font-bold">{formatEGP(d.variance)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-100 font-bold">
            <tr>
              <td className="px-4 py-3">الإجمالي</td>
              <td className="px-4 py-3 text-end text-green-700">{formatEGP(data.totals.sales)}</td>
              <td className="px-4 py-3 text-end text-amber-700">{formatEGP(data.totals.returns)}</td>
              <td className="px-4 py-3 text-end">{formatEGP(data.totals.net)}</td>
              <td className="px-4 py-3 text-end">{data.totals.transactions}</td>
              <td className="px-4 py-3 text-end">{formatEGP(data.totals.variance)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function ProductsView({ data }: { data: any }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="منتجات مباعة" value={data.products.length} color="blue" />
        <KpiCard label="منخفض المخزون" value={data.low_stock.length} color="amber" />
        <KpiCard label="نفذ من المخزون" value={data.out_of_stock.length} color="red" />
        <KpiCard label="راكد (بدون مبيعات)" value={data.dead_stock.length} color="slate" />
      </div>

      {data.low_stock.length > 0 && (
        <div className="card !p-0 overflow-hidden border-amber-200">
          <div className="px-6 py-3 border-b border-amber-200 bg-amber-50 font-bold text-amber-900">
            ⚠️ منتجات بمخزون منخفض ({data.low_stock.length})
          </div>
          <table className="w-full text-sm">
            <thead className="bg-amber-50 text-amber-900">
              <tr>
                <th className="text-start px-4 py-2 font-semibold">المنتج</th>
                <th className="text-center px-4 py-2 font-semibold">المخزون</th>
                <th className="text-end px-4 py-2 font-semibold">الحد الأدنى</th>
              </tr>
            </thead>
            <tbody>
              {data.low_stock.map((p: any) => (
                <tr key={p.id} className="border-t border-amber-100">
                  <td className="px-4 py-2">{p.name}</td>
                  <td className="px-4 py-2 text-center"><span className="badge-warning">{p.stock}</span></td>
                  <td className="px-4 py-2 text-end text-slate-600">{p.min_stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card !p-0 overflow-hidden">
        <div className="px-6 py-3 border-b border-slate-200 font-bold">📊 ترتيب المنتجات حسب الإيرادات</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-center px-4 py-3 font-semibold">#</th>
              <th className="text-start px-4 py-3 font-semibold">المنتج</th>
              <th className="text-center px-4 py-3 font-semibold">الكمية المباعة</th>
              <th className="text-end px-4 py-3 font-semibold">الإيرادات</th>
              <th className="text-center px-4 py-3 font-semibold">عدد المعاملات</th>
              <th className="text-center px-4 py-3 font-semibold">المخزون الحالي</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.products.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">لا توجد مبيعات في الفترة</td></tr>
            ) : data.products.slice(0, 50).map((p: any, idx: number) => (
              <tr key={p.product_id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-center">
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{p.barcode}</div>
                </td>
                <td className="px-4 py-3 text-center font-bold">{p.total_quantity}</td>
                <td className="px-4 py-3 text-end font-bold text-green-700">{formatEGP(p.total_revenue)}</td>
                <td className="px-4 py-3 text-center text-slate-600">{p.transactions}</td>
                <td className="px-4 py-3 text-center">
                  {p.current_stock === 0 ? <span className="badge-danger">خلص</span>
                    : p.current_stock <= p.min_stock ? <span className="badge-warning">{p.current_stock}</span>
                    : <span>{p.current_stock}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EmployeesView({ data }: { data: any[] }) {
  if (data.length === 0) {
    return <div className="card text-center py-12 text-slate-400">لا توجد بيانات</div>;
  }

  return (
    <div className="space-y-4">
      <div className="card !p-0 overflow-hidden">
        <div className="px-6 py-3 border-b border-slate-200 font-bold">👥 ترتيب الموظفين حسب المبيعات</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-center px-4 py-3 font-semibold">#</th>
              <th className="text-start px-4 py-3 font-semibold">الموظف</th>
              <th className="text-end px-4 py-3 font-semibold">إجمالي المبيعات</th>
              <th className="text-center px-4 py-3 font-semibold">عدد المعاملات</th>
              <th className="text-end px-4 py-3 font-semibold">متوسط البيعة</th>
              <th className="text-end px-4 py-3 font-semibold">العمولة</th>
              <th className="text-center px-4 py-3 font-semibold">الشيفتات</th>
              <th className="text-end px-4 py-3 font-semibold">عجز/زيادة</th>
              <th className="text-center px-4 py-3 font-semibold">تأخير/غياب</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.map((e, idx) => (
              <tr key={e.user_id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-center">
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{e.full_name}</div>
                  <div className="text-xs text-slate-500">@{e.username}</div>
                </td>
                <td className="px-4 py-3 text-end font-bold text-green-700">{formatEGP(e.total_sales)}</td>
                <td className="px-4 py-3 text-center">{e.sales_count}</td>
                <td className="px-4 py-3 text-end">{formatEGP(e.avg_sale_value)}</td>
                <td className="px-4 py-3 text-end font-semibold">
                  {formatEGP(e.total_sales * e.commission_rate / 100)}
                </td>
                <td className="px-4 py-3 text-center">{e.shifts_count}</td>
                <td className="px-4 py-3 text-end">
                  {e.cash_variance === 0 ? <span className="text-slate-400">-</span>
                    : e.cash_variance > 0 ? <span className="text-blue-600">+{formatEGP(e.cash_variance)}</span>
                    : <span className="text-red-600 font-bold">{formatEGP(e.cash_variance)}</span>}
                </td>
                <td className="px-4 py-3 text-center text-xs">
                  {e.late_count > 0 && <span className="text-amber-600">{e.late_count} تأخير</span>}
                  {e.absent_count > 0 && <span className="text-red-600 ms-2">{e.absent_count} غياب</span>}
                  {e.late_count === 0 && e.absent_count === 0 && <span className="text-green-600">✓</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InventoryView({ data }: { data: any }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="إجمالي المنتجات" value={data.stats.total_products} />
        <KpiCard label="منتجات نشطة" value={data.stats.total_active} color="green" />
        <KpiCard label="قيمة المخزون" value={formatEGP(data.stats.total_stock_value)} color="blue" />
        <KpiCard label="منخفض/منتهي" value={data.stats.low_stock + data.stats.out_of_stock} color="amber" />
      </div>

      <div className="card !p-0 overflow-hidden">
        <div className="px-6 py-3 border-b border-slate-200 font-bold">حالة المخزون</div>
        <div className="overflow-auto max-h-[600px]">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 sticky top-0">
              <tr>
                <th className="text-start px-4 py-2 font-semibold">المنتج</th>
                <th className="text-start px-4 py-2 font-semibold">الفئة</th>
                <th className="text-end px-4 py-2 font-semibold">السعر</th>
                <th className="text-center px-4 py-2 font-semibold">المخزون</th>
                <th className="text-end px-4 py-2 font-semibold">قيمة المخزون</th>
                <th className="text-center px-4 py-2 font-semibold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.products.map((p: any) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-slate-500 font-mono">{p.barcode}</div>
                  </td>
                  <td className="px-4 py-2 text-slate-600">{p.category?.name ?? '-'}</td>
                  <td className="px-4 py-2 text-end">{formatEGP(p.price)}</td>
                  <td className="px-4 py-2 text-center">
                    {p.stock === 0 ? <span className="badge-danger">0</span>
                      : p.stock <= p.min_stock ? <span className="badge-warning">{p.stock}</span>
                      : <span>{p.stock}</span>}
                  </td>
                  <td className="px-4 py-2 text-end font-bold">{formatEGP(Number(p.price) * p.stock)}</td>
                  <td className="px-4 py-2 text-center">
                    {p.is_active ? <span className="badge-success">نشط</span> : <span className="badge-neutral">معطل</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, count, color }: { label: string; value: string | number; count?: string; color?: 'green' | 'amber' | 'red' | 'blue' | 'slate' }) {
  const colors = {
    green: 'bg-green-50 text-green-700 border-green-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    slate: 'bg-slate-50 text-slate-700 border-slate-200',
  };
  return (
    <div className={`rounded-lg border p-4 ${color ? colors[color] : 'bg-white border-slate-200'}`}>
      <div className="text-xs">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
      {count && <div className="text-xs mt-1 opacity-75">{count}</div>}
    </div>
  );
}