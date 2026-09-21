'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { normalizeJoinedFields } from '@/lib/supabase/normalize';

/**
 * Aggregated analytics for reports.
 */

export interface DateRange {
  from: string; // YYYY-MM-DD
  to: string;
}

function getDefaultRange(): DateRange {
  const today = new Date();
  const monthAgo = new Date(today);
  monthAgo.setDate(today.getDate() - 30);
  return {
    from: monthAgo.toISOString().split('T')[0],
    to: today.toISOString().split('T')[0],
  };
}

export async function getCashFlowReport(range: DateRange = getDefaultRange()) {
  const supabase = await createClient();

  const { data: sales } = await supabase
    .from('sales')
    .select('total, change_due, payment_method, status, created_at, user:users!sales_user_id_fkey(full_name)')
    .gte('created_at', range.from)
    .lte('created_at', range.to + 'T23:59:59')
    .order('created_at');

  const { data: returns } = await supabase
    .from('returns')
    .select('refund_amount, status, created_at, user:users!returns_user_id_fkey(full_name)')
    .gte('created_at', range.from)
    .lte('created_at', range.to + 'T23:59:59')
    .in('status', ['completed'])
    .order('created_at');

  const { data: shifts } = await supabase
    .from('shifts')
    .select('opening_cash, closing_cash_actual, closing_cash_expected, closing_cash_difference, total_sales, total_returns, status, opened_at, closed_at, user:users!shifts_user_id_fkey(full_name)')
    .gte('opened_at', range.from)
    .lte('opened_at', range.to + 'T23:59:59')
    .order('opened_at');

  const normalizedSales = normalizeJoinedFields(sales);
  const normalizedReturns = normalizeJoinedFields(returns);
  const normalizedShifts = normalizeJoinedFields(shifts);

  // Group by date
  const dailyMap = new Map<string, {
    date: string;
    sales: number;
    returns: number;
    net: number;
    opening_cash: number;
    closing_cash: number;
    variance: number;
    transactions: number;
  }>();

  (normalizedSales).forEach((s: any) => {
    if (s.status === 'voided') return;
    const date = s.created_at.split('T')[0];
    const amount = Number(s.total) - Number(s.change_due);
    const entry = dailyMap.get(date) ?? { date, sales: 0, returns: 0, net: 0, opening_cash: 0, closing_cash: 0, variance: 0, transactions: 0 };
    entry.sales += amount;
    entry.net += amount;
    entry.transactions++;
    dailyMap.set(date, entry);
  });

  (normalizedReturns).forEach((r: any) => {
    const date = r.created_at.split('T')[0];
    const entry = dailyMap.get(date) ?? { date, sales: 0, returns: 0, net: 0, opening_cash: 0, closing_cash: 0, variance: 0, transactions: 0 };
    entry.returns += Number(r.refund_amount);
    entry.net -= Number(r.refund_amount);
    dailyMap.set(date, entry);
  });

  (normalizedShifts).forEach((sh: any) => {
    const date = sh.opened_at.split('T')[0];
    const entry = dailyMap.get(date) ?? { date, sales: 0, returns: 0, net: 0, opening_cash: 0, closing_cash: 0, variance: 0, transactions: 0 };
    entry.opening_cash += Number(sh.opening_cash);
    if (sh.closing_cash_actual) entry.closing_cash += Number(sh.closing_cash_actual);
    entry.variance += Number(sh.closing_cash_difference ?? 0);
    dailyMap.set(date, entry);
  });

  const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const totals = daily.reduce(
    (acc, d) => ({
      sales: acc.sales + d.sales,
      returns: acc.returns + d.returns,
      net: acc.net + d.net,
      variance: acc.variance + d.variance,
      transactions: acc.transactions + d.transactions,
    }),
    { sales: 0, returns: 0, net: 0, variance: 0, transactions: 0 }
  );

  return { daily, totals, sales_count: (sales ?? []).length, returns_count: (returns ?? []).length };
}

export async function getProductPerformance(range: DateRange = getDefaultRange()) {
  const supabase = await createClient();

  const { data: items } = await supabase
    .from('sale_items')
    .select(`
      quantity, unit_price, line_total,
      sale:sales!inner(status, created_at),
      product:products!inner(id, name, barcode, sku, stock, price)
    `)
    .gte('sale.created_at', range.from)
    .lte('sale.created_at', range.to + 'T23:59:59')
    .eq('sale.status', 'completed');

  const productMap = new Map<string, {
    product_id: string;
    name: string;
    barcode: string;
    sku: string;
    current_stock: number;
    price: number;
    total_quantity: number;
    total_revenue: number;
    transactions: number;
  }>();

  (items ?? []).forEach((it: any) => {
    const pid = it.product.id;
    const existing = productMap.get(pid);
    if (existing) {
      existing.total_quantity += it.quantity;
      existing.total_revenue += Number(it.line_total);
      existing.transactions++;
    } else {
      productMap.set(pid, {
        product_id: pid,
        name: it.product.name,
        barcode: it.product.barcode,
        sku: it.product.sku,
        current_stock: it.product.stock,
        price: Number(it.product.price),
        total_quantity: it.quantity,
        total_revenue: Number(it.line_total),
        transactions: 1,
      });
    }
  });

  const products = Array.from(productMap.values())
    .sort((a, b) => b.total_revenue - a.total_revenue);

  // Also get low stock / dead stock
  const { data: allProducts } = await supabase
    .from('products')
    .select('id, name, barcode, stock, min_stock, price, is_active')
    .eq('is_active', true);

  const lowStock = (allProducts ?? []).filter(p => p.stock > 0 && p.stock <= p.min_stock);
  const outOfStock = (allProducts ?? []).filter(p => p.stock === 0);

  // Dead stock: not sold in range
  const soldProductIds = new Set(products.map(p => p.product_id));
  const deadStock = (allProducts ?? []).filter(p =>
    p.stock > 0 && !soldProductIds.has(p.id)
  );

  return { products, low_stock: lowStock, out_of_stock: outOfStock, dead_stock: deadStock };
}

export async function getEmployeePerformance(range: DateRange = getDefaultRange()) {
  await requireAdmin();
  const supabase = await createClient();

  const { data: users } = await supabase
    .from('users')
    .select('id, full_name, username, role, base_salary, commission_rate')
    .eq('is_active', true)
    .in('role', ['cashier', 'admin', 'super_admin']);

  const { data: sales } = await supabase
    .from('sales')
    .select('user_id, total, change_due, status')
    .gte('created_at', range.from)
    .lte('created_at', range.to + 'T23:59:59');

  const { data: shifts } = await supabase
    .from('shifts')
    .select('user_id, opening_cash, closing_cash_actual, closing_cash_difference, total_sales')
    .gte('opened_at', range.from)
    .lte('opened_at', range.to + 'T23:59:59');

  const { data: attendance } = await supabase
    .from('attendance')
    .select('user_id, status, late_minutes, work_minutes')
    .gte('date', range.from)
    .lte('date', range.to);

  const employeeMap = new Map<string, {
    user_id: string;
    full_name: string;
    username: string;
    role: string;
    base_salary: number;
    commission_rate: number;
    total_sales: number;
    sales_count: number;
    avg_sale_value: number;
    shifts_count: number;
    cash_variance: number;
    attendance_days: number;
    late_count: number;
    absent_count: number;
  }>();

  (users ?? []).forEach((u: any) => {
    employeeMap.set(u.id, {
      user_id: u.id,
      full_name: u.full_name,
      username: u.username,
      role: u.role,
      base_salary: Number(u.base_salary),
      commission_rate: Number(u.commission_rate),
      total_sales: 0,
      sales_count: 0,
      avg_sale_value: 0,
      shifts_count: 0,
      cash_variance: 0,
      attendance_days: 0,
      late_count: 0,
      absent_count: 0,
    });
  });

  (sales ?? []).forEach((s: any) => {
    if (s.status === 'voided') return;
    const entry = employeeMap.get(s.user_id);
    if (!entry) return;
    entry.total_sales += Number(s.total) - Number(s.change_due);
    entry.sales_count++;
  });

  (shifts ?? []).forEach((sh: any) => {
    const entry = employeeMap.get(sh.user_id);
    if (!entry) return;
    entry.shifts_count++;
    entry.cash_variance += Number(sh.closing_cash_difference ?? 0);
  });

  (attendance ?? []).forEach((a: any) => {
    const entry = employeeMap.get(a.user_id);
    if (!entry) return;
    entry.attendance_days++;
    if (a.status === 'late') entry.late_count++;
    if (a.status === 'absent' || a.status === 'absent_without_permission') entry.absent_count++;
  });

  // Compute avg
  Array.from(employeeMap.values()).forEach(e => {
    e.avg_sale_value = e.sales_count > 0 ? e.total_sales / e.sales_count : 0;
  });

  return Array.from(employeeMap.values()).sort((a, b) => b.total_sales - a.total_sales);
}

export async function getInventoryReport() {
  const supabase = await createClient();

  const { data: products } = await supabase
    .from('products')
    .select(`
      id, sku, barcode, name, price, stock, min_stock, is_active,
      category:categories(name)
    `)
    .order('name');

  const { data: movements } = await supabase
    .from('inventory_movements')
    .select(`
      id, type, quantity, created_at, notes,
      product:products(name, barcode, sku),
      user:users(full_name)
    `)
    .order('created_at', { ascending: false })
    .limit(500);

  // Aggregations
  const stats = {
    total_products: (products ?? []).length,
    total_active: (products ?? []).filter(p => p.is_active).length,
    total_stock_value: (products ?? []).reduce((sum, p) => sum + Number(p.price) * p.stock, 0),
    low_stock: (products ?? []).filter(p => p.stock > 0 && p.stock <= p.min_stock).length,
    out_of_stock: (products ?? []).filter(p => p.stock === 0).length,
  };

  return {
    products: normalizeJoinedFields(products),
    movements: normalizeJoinedFields(movements),
    stats,
  };
}