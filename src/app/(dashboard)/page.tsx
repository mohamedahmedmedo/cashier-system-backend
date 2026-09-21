import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ShoppingCart, Package, Users as UsersIcon, AlertTriangle, TrendingUp, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { getDashboardData } from '@/app/actions/dashboard';
import { formatEGP } from '@/lib/utils';
import { DailySalesChart, HourlyHeatmap, TopProductsChart, PaymentBreakdown } from '@/components/dashboard/Charts';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const data = await getDashboardData();

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">أهلاً، {user.full_name} 👋</h1>
        <p className="text-slate-600 mt-1">
          {new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={<TrendingUp size={20} />}
          label="مبيعات اليوم"
          value={formatEGP(data.today_total)}
          sub={`${data.today_count} فاتورة`}
          accent="bg-green-100 text-green-700"
          trend={getTrend(data.daily_chart)}
        />
        <KpiCard
          icon={<Package size={20} />}
          label="منخفض المخزون"
          value={data.low_stock.length}
          sub="يحتاج إعادة طلب"
          accent="bg-amber-100 text-amber-700"
        />
        <KpiCard
          icon={<UsersIcon size={20} />}
          label="شيفتات مفتوحة"
          value={data.open_shifts}
          sub="حالياً"
          accent="bg-blue-100 text-blue-700"
        />
        <KpiCard
          icon={<AlertTriangle size={20} />}
          label="استرجاعات معلقة"
          value={data.pending_returns}
          sub="في انتظار الموافقة"
          accent="bg-red-100 text-red-700"
        />
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2">
          <h3 className="font-bold text-slate-900 mb-4">📈 المبيعات (آخر 14 يوم)</h3>
          <DailySalesChart data={data.daily_chart} />
        </div>

        <div className="card">
          <h3 className="font-bold text-slate-900 mb-4">💳 طرق الدفع اليوم</h3>
          {data.payment_breakdown.length > 0 ? (
            <PaymentBreakdown data={data.payment_breakdown} />
          ) : (
            <div className="text-center text-slate-400 py-12 text-sm">لا توجد مبيعات</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card">
          <h3 className="font-bold text-slate-900 mb-4">⏰ توزيع المبيعات على ساعات اليوم (14 يوم)</h3>
          <HourlyHeatmap data={data.hourly_chart} />
        </div>

        <div className="card">
          <h3 className="font-bold text-slate-900 mb-4">🏆 أعلى المنتجات مبيعاً</h3>
          {data.top_products.length > 0 ? (
            <TopProductsChart data={data.top_products} />
          ) : (
            <div className="text-center text-slate-400 py-12 text-sm">لا توجد بيانات</div>
          )}
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/pos" className="card hover:border-brand-500 hover:shadow-lg transition-all group">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-brand-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
              <ShoppingCart size={24} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">نقطة البيع</h3>
              <p className="text-xs text-slate-500">ابدأ البيع</p>
            </div>
          </div>
        </Link>

        {isAdmin && (
          <>
            <Link href="/reports" className="card hover:border-brand-500 hover:shadow-lg transition-all group">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-green-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                  <TrendingUp size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">التقارير</h3>
                  <p className="text-xs text-slate-500">تصدير + تحليلات</p>
                </div>
              </div>
            </Link>
            <Link href="/hr/payrolls" className="card hover:border-brand-500 hover:shadow-lg transition-all group">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-purple-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                  <UsersIcon size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">المرتبات</h3>
                  <p className="text-xs text-slate-500">كشف حساب شهري</p>
                </div>
              </div>
            </Link>
            <Link href="/audit" className="card hover:border-brand-500 hover:shadow-lg transition-all group">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-red-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">سجل المراجعة</h3>
                  <p className="text-xs text-slate-500">كل العمليات</p>
                </div>
              </div>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  icon, label, value, sub, accent, trend,
}: { icon: React.ReactNode; label: string; value: string | number; sub?: string; accent: string; trend?: number }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-2">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${accent}`}>
          {icon}
        </div>
        {trend !== undefined && trend !== 0 && (
          <div className={`flex items-center gap-0.5 text-xs font-semibold ${
            trend > 0 ? 'text-green-600' : 'text-red-600'
          }`}>
            {trend > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
            {Math.abs(trend).toFixed(1)}%
          </div>
        )}
      </div>
      <div className="text-xs text-slate-600">{label}</div>
      <div className="text-2xl font-bold text-slate-900">{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </div>
  );
}

function getTrend(dailyChart: Array<{ sales: number }>): number {
  if (dailyChart.length < 2) return 0;
  const recent = dailyChart.slice(-7).reduce((s, d) => s + d.sales, 0) / 7;
  const previous = dailyChart.slice(-14, -7).reduce((s, d) => s + d.sales, 0) / 7;
  if (previous === 0) return 0;
  return ((recent - previous) / previous) * 100;
}