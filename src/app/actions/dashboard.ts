'use server';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';

export async function getDashboardData() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const twoWeeksAgo = new Date(now);
  twoWeeksAgo.setDate(now.getDate() - 14);

  const [
    { data: todaySales },
    { data: dailySales },
    { data: hourlyHeatmap },
    { data: topProducts },
    { data: paymentBreakdown },
    { data: lowStock },
    { count: openShifts },
    { count: pendingReturns },
  ] = await Promise.all([
    supabase
      .from('sales')
      .select('total, change_due, status')
      .gte('created_at', todayStart.toISOString())
      .in('status', ['completed', 'partially_returned']),

    supabase
      .from('sales')
      .select('total, change_due, status, created_at')
      .gte('created_at', twoWeeksAgo.toISOString())
      .in('status', ['completed', 'partially_returned']),

    supabase
      .from('sales')
      .select('created_at, total, change_due, status')
      .gte('created_at', twoWeeksAgo.toISOString())
      .in('status', ['completed', 'partially_returned']),

    supabase
      .from('sale_items')
      .select(`
        quantity, line_total,
        sale:sales!inner(status, created_at),
        product:products!inner(id, name, barcode)
      `)
      .gte('sale.created_at', twoWeeksAgo.toISOString())
      .eq('sale.status', 'completed')
      .limit(500),

    supabase
      .from('sales')
      .select('payment_method, total, change_due, status')
      .gte('created_at', todayStart.toISOString())
      .in('status', ['completed', 'partially_returned']),

    supabase
      .from('products')
      .select('id, name, stock, min_stock')
      .eq('is_active', true)
      .gt('stock', 0)
      .order('stock', { ascending: true })
      .limit(10),

    supabase.from('shifts').select('*', { count: 'exact', head: true }).eq('status', 'open'),
    supabase.from('returns').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);

  // Daily chart data (last 14 days)
  const dailyMap = new Map<string, { date: string; sales: number; count: number }>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    dailyMap.set(d.toISOString().split('T')[0], { date: d.toISOString().split('T')[0], sales: 0, count: 0 });
  }
  (dailySales ?? []).forEach((s: any) => {
    const date = s.created_at.split('T')[0];
    const entry = dailyMap.get(date);
    if (entry) {
      entry.sales += Number(s.total) - Number(s.change_due);
      entry.count++;
    }
  });
  const dailyChart = Array.from(dailyMap.values());

  // Hourly heatmap (last 14 days)
  const hourMap = new Array(24).fill(0).map((_, h) => ({ hour: h, sales: 0, count: 0 }));
  (hourlyHeatmap ?? []).forEach((s: any) => {
    const h = new Date(s.created_at).getHours();
    hourMap[h].sales += Number(s.total) - Number(s.change_due);
    hourMap[h].count++;
  });

  // Top products
  const productMap = new Map<string, { id: string; name: string; quantity: number; revenue: number }>();
  (topProducts ?? []).forEach((it: any) => {
    const pid = it.product.id;
    const existing = productMap.get(pid);
    if (existing) {
      existing.quantity += it.quantity;
      existing.revenue += Number(it.line_total);
    } else {
      productMap.set(pid, {
        id: pid,
        name: it.product.name,
        quantity: it.quantity,
        revenue: Number(it.line_total),
      });
    }
  });
  const topProductsChart = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 7);

  // Payment breakdown (today)
  const payMap = new Map<string, number>();
  (paymentBreakdown ?? []).forEach((s: any) => {
    const m = s.payment_method;
    payMap.set(m, (payMap.get(m) ?? 0) + Number(s.total) - Number(s.change_due));
  });
  const paymentChart = Array.from(payMap.entries()).map(([method, value]) => ({ method, value }));

  // Today totals
  const todayTotal = (todaySales ?? []).reduce((sum, s: any) => sum + Number(s.total) - Number(s.change_due), 0);
  const todayCount = (todaySales ?? []).length;

  return {
    daily_chart: dailyChart,
    hourly_chart: hourMap,
    top_products: topProductsChart,
    payment_breakdown: paymentChart,
    today_total: todayTotal,
    today_count: todayCount,
    open_shifts: openShifts ?? 0,
    pending_returns: pendingReturns ?? 0,
    low_stock: (lowStock ?? []).filter((p: any) => p.stock <= p.min_stock),
  };
}