import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { createClient } from '@/lib/supabase/server';
import { rateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Export reports as Excel (.xlsx) or PDF.
 *
 * Query params:
 *  - type: 'sales' | 'inventory' | 'returns' | 'employees' | 'products' | 'cashflow'
 *  - format: 'xlsx' | 'pdf' | 'csv'
 *  - from, to: YYYY-MM-DD (defaults: last 30 days)
 */

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;

  // Rate limit: 20 exports per IP per minute (PDF/Excel generation is heavy)
  const ip = getClientIp(req.headers);
  if (!rateLimit(`export:${ip}`, { limit: 20, windowMs: 60_000 })) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const type = params.get('type') ?? 'sales';
  const format = params.get('format') ?? 'xlsx';
  const from = params.get('from') ?? getDefaultFrom();
  const to = params.get('to') ?? getDefaultTo();

  const supabase = await createClient();

  let data: any;
  try {
    switch (type) {
      case 'sales': data = await getSalesData(supabase, from, to); break;
      case 'inventory': data = await getInventoryData(supabase); break;
      case 'returns': data = await getReturnsData(supabase, from, to); break;
      case 'employees': data = await getEmployeesData(supabase, from, to); break;
      case 'products': data = await getProductsData(supabase, from, to); break;
      case 'cashflow': data = await getCashFlowData(supabase, from, to); break;
      default:
        return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }

  const filename = `${type}_${from}_to_${to}`;

  if (format === 'xlsx' || format === 'csv') {
    const wb = XLSX.utils.book_new();
    data.forEach((sheet: { name: string; rows: any[] }) => {
      const ws = XLSX.utils.json_to_sheet(sheet.rows);
      XLSX.utils.book_append_sheet(wb, ws, sheet.name);
    });

    const buffer = XLSX.write(wb, {
      type: 'buffer',
      bookType: format === 'csv' ? 'csv' : 'xlsx',
    });

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': format === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}.${format}"`,
      },
    });
  }

  if (format === 'pdf') {
    const pdf = generatePDF(type, data, from, to);
    const buffer = Buffer.from(pdf.output('arraybuffer'));

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}.pdf"`,
      },
    });
  }

  return NextResponse.json({ error: 'Invalid format' }, { status: 400 });
}

// =====================================================
// Data Fetchers
// =====================================================

function getDefaultFrom(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().split('T')[0];
}

function getDefaultTo(): string {
  return new Date().toISOString().split('T')[0];
}

async function getSalesData(supabase: any, from: string, to: string) {
  const { data: sales } = await supabase
    .from('sales')
    .select(`
      id, invoice_number, total, paid, change_due, discount, payment_method, status, created_at,
      user:users(full_name),
      customer:customers(name, phone),
      items:sale_items(quantity, unit_price, line_total, product:products(name, barcode))
    `)
    .gte('created_at', from)
    .lte('created_at', to + 'T23:59:59')
    .order('created_at', { ascending: false });

  const rows = (sales ?? []).flatMap((s: any) =>
    (s.items ?? []).map((it: any) => ({
      'رقم الفاتورة': s.invoice_number,
      'التاريخ': s.created_at,
      'الكاشير': s.user?.full_name ?? '-',
      'العميل': s.customer?.name ?? '-',
      'المنتج': it.product?.name ?? '-',
      'الباركود': it.product?.barcode ?? '-',
      'الكمية': it.quantity,
      'سعر الوحدة': it.unit_price,
      'الإجمالي': it.line_total,
      'حالة الفاتورة': s.status,
      'طريقة الدفع': s.payment_method,
      'إجمالي الفاتورة': s.total,
    }))
  );

  return [{ name: 'المبيعات', rows }];
}

async function getInventoryData(supabase: any) {
  const { data: products } = await supabase
    .from('products')
    .select(`
      id, sku, barcode, name, price, stock, min_stock, is_active,
      category:categories(name)
    `)
    .order('name');

  const rows = (products ?? []).map((p: any) => ({
    'SKU': p.sku,
    'الباركود': p.barcode,
    'المنتج': p.name,
    'الفئة': p.category?.name ?? '-',
    'السعر': p.price,
    'المخزون': p.stock,
    'الحد الأدنى': p.min_stock,
    'قيمة المخزون': Number(p.price) * p.stock,
    'الحالة': p.is_active ? 'نشط' : 'معطل',
  }));

  const { data: movements } = await supabase
    .from('inventory_movements')
    .select(`
      id, type, quantity, created_at, notes,
      product:products(name, barcode),
      user:users(full_name)
    `)
    .order('created_at', { ascending: false })
    .limit(1000);

  const movementRows = (movements ?? []).map((m: any) => ({
    'التاريخ': m.created_at,
    'المنتج': m.product?.name ?? '-',
    'الباركود': m.product?.barcode ?? '-',
    'النوع': m.type,
    'الكمية': m.quantity,
    'بواسطة': m.user?.full_name ?? '-',
    'ملاحظات': m.notes ?? '',
  }));

  return [
    { name: 'المنتجات', rows },
    { name: 'حركات المخزون', rows: movementRows },
  ];
}

async function getReturnsData(supabase: any, from: string, to: string) {
  const { data: returns } = await supabase
    .from('returns')
    .select(`
      id, return_number, return_type, refund_amount, status, reason, created_at, completed_at,
      user:users!returns_user_id_fkey(full_name),
      approved:users!returns_approved_by_fkey(full_name),
      original:sales!returns_original_sale_id_fkey(invoice_number, total)
    `)
    .gte('created_at', from)
    .lte('created_at', to + 'T23:59:59')
    .order('created_at', { ascending: false });

  const rows = (returns ?? []).map((r: any) => ({
    'رقم الطلب': r.return_number,
    'الفاتورة الأصلية': r.original?.invoice_number,
    'النوع': r.return_type === 'refund' ? 'استرجاع نقدي' : 'استبدال',
    'المبلغ': r.refund_amount,
    'الحالة': r.status,
    'الكاشير': r.user?.full_name,
    'اعتمد بواسطة': r.approved?.full_name,
    'التاريخ': r.created_at,
    'السبب': r.reason ?? '',
  }));

  return [{ name: 'الاسترجاعات', rows }];
}

async function getEmployeesData(supabase: any, from: string, to: string) {
  const { data: users } = await supabase
    .from('users')
    .select('id, full_name, username, role, base_salary, commission_rate')
    .eq('is_active', true)
    .in('role', ['cashier', 'admin', 'super_admin']);

  const { data: sales } = await supabase
    .from('sales')
    .select('user_id, total, change_due, status')
    .gte('created_at', from)
    .lte('created_at', to + 'T23:59:59');

  const { data: shifts } = await supabase
    .from('shifts')
    .select('user_id, closing_cash_difference, total_sales')
    .gte('opened_at', from)
    .lte('opened_at', to + 'T23:59:59');

  const rows = (users ?? []).map((u: any) => {
    const userSales = (sales ?? []).filter((s: any) => s.user_id === u.id && s.status !== 'voided');
    const userShifts = (shifts ?? []).filter((s: any) => s.user_id === u.id);
    const totalSales = userSales.reduce((sum: number, s: any) => sum + Number(s.total) - Number(s.change_due), 0);
    const variance = userShifts.reduce((sum: number, s: any) => sum + Number(s.closing_cash_difference ?? 0), 0);
    const commission = totalSales * (Number(u.commission_rate) / 100);

    return {
      'الموظف': u.full_name,
      'اسم المستخدم': u.username,
      'الصلاحية': u.role,
      'المرتب': Number(u.base_salary),
      'نسبة العمولة': u.commission_rate + '%',
      'عدد المبيعات': userSales.length,
      'إجمالي المبيعات': totalSales,
      'متوسط قيمة البيعة': userSales.length > 0 ? totalSales / userSales.length : 0,
      'العمولة': commission,
      'عدد الشيفتات': userShifts.length,
      'عجز/زيادة النقدية': variance,
    };
  });

  return [{ name: 'أداء الموظفين', rows: rows.sort((a: any, b: any) => b['إجمالي المبيعات'] - a['إجمالي المبيعات']) }];
}

async function getProductsData(supabase: any, from: string, to: string) {
  const { data: items } = await supabase
    .from('sale_items')
    .select(`
      quantity, unit_price, line_total,
      sale:sales!inner(status, created_at),
      product:products!inner(id, name, barcode, sku, stock, price, min_stock)
    `)
    .gte('sale.created_at', from)
    .lte('sale.created_at', to + 'T23:59:59')
    .eq('sale.status', 'completed');

  const map = new Map();
  (items ?? []).forEach((it: any) => {
    const pid = it.product.id;
    const existing = map.get(pid) ?? {
      'المنتج': it.product.name,
      'الباركود': it.product.barcode,
      'SKU': it.product.sku,
      'السعر الحالي': Number(it.product.price),
      'المخزون الحالي': it.product.stock,
      'الحد الأدنى': it.product.min_stock,
      'الكمية المباعة': 0,
      'إجمالي المبيعات': 0,
      'عدد الفواتير': 0,
    };
    existing['الكمية المباعة'] += it.quantity;
    existing['إجمالي المبيعات'] += Number(it.line_total);
    existing['عدد الفواتير']++;
    map.set(pid, existing);
  });

  const rows = Array.from(map.values()).sort((a: any, b: any) => b['إجمالي المبيعات'] - a['إجمالي المبيعات']);
  return [{ name: 'أداء المنتجات', rows }];
}

async function getCashFlowData(supabase: any, from: string, to: string) {
  const { data: sales } = await supabase
    .from('sales')
    .select('id, total, change_due, payment_method, created_at')
    .gte('created_at', from)
    .lte('created_at', to + 'T23:59:59')
    .neq('status', 'voided');

  const { data: returns } = await supabase
    .from('returns')
    .select('id, refund_amount, created_at')
    .eq('status', 'completed')
    .gte('created_at', from)
    .lte('created_at', to + 'T23:59:59');

  const { data: shifts } = await supabase
    .from('shifts')
    .select('id, opening_cash, closing_cash_actual, closing_cash_expected, closing_cash_difference, total_sales, total_returns, opened_at, closed_at')
    .gte('opened_at', from)
    .lte('opened_at', to + 'T23:59:59');

  const dailyMap = new Map<string, any>();

  (sales ?? []).forEach((s: any) => {
    const date = s.created_at.split('T')[0];
    const entry = dailyMap.get(date) ?? { 'التاريخ': date, 'إجمالي المبيعات': 0, 'إجمالي المرتجعات': 0, 'صافي': 0, 'عجز/زيادة النقدية': 0, 'عدد المعاملات': 0 };
    const amount = Number(s.total) - Number(s.change_due);
    entry['إجمالي المبيعات'] += amount;
    entry['صافي'] += amount;
    entry['عدد المعاملات']++;
    dailyMap.set(date, entry);
  });

  (returns ?? []).forEach((r: any) => {
    const date = r.created_at.split('T')[0];
    const entry = dailyMap.get(date) ?? { 'التاريخ': date, 'إجمالي المبيعات': 0, 'إجمالي المرتجعات': 0, 'صافي': 0, 'عجز/زيادة النقدية': 0, 'عدد المعاملات': 0 };
    entry['إجمالي المرتجعات'] += Number(r.refund_amount);
    entry['صافي'] -= Number(r.refund_amount);
    dailyMap.set(date, entry);
  });

  (shifts ?? []).forEach((sh: any) => {
    const date = sh.opened_at.split('T')[0];
    const entry = dailyMap.get(date) ?? { 'التاريخ': date, 'إجمالي المبيعات': 0, 'إجمالي المرتجعات': 0, 'صافي': 0, 'عجز/زيادة النقدية': 0, 'عدد المعاملات': 0 };
    entry['عجز/زيادة النقدية'] += Number(sh.closing_cash_difference ?? 0);
    dailyMap.set(date, entry);
  });

  const rows = Array.from(dailyMap.values()).sort((a: any, b: any) => a['التاريخ'].localeCompare(b['التاريخ']));

  // Totals row
  const totals = rows.reduce(
    (acc, r) => ({
      'إجمالي المبيعات': acc['إجمالي المبيعات'] + r['إجمالي المبيعات'],
      'إجمالي المرتجعات': acc['إجمالي المرتجعات'] + r['إجمالي المرتجعات'],
      'صافي': acc['صافي'] + r['صافي'],
      'عجز/زيادة النقدية': acc['عجز/زيادة النقدية'] + r['عجز/زيادة النقدية'],
      'عدد المعاملات': acc['عدد المعاملات'] + r['عدد المعاملات'],
    }),
    { 'إجمالي المبيعات': 0, 'إجمالي المرتجعات': 0, 'صافي': 0, 'عجز/زيادة النقدية': 0, 'عدد المعاملات': 0 }
  );

  rows.push({ 'التاريخ': 'الإجمالي', ...totals });

  return [{ name: 'حركة النقدية', rows }];
}

// =====================================================
// PDF Generation
// =====================================================

function generatePDF(type: string, data: any[], from: string, to: string): jsPDF {
  const pdf = new jsPDF({ orientation: 'landscape' });

  // Arabic font support requires custom font; we'll use basic Latin for now
  // For full Arabic support, register a custom font (e.g., Cairo)
  pdf.setFontSize(16);
  pdf.text(`${type.toUpperCase()} Report`, 14, 15);
  pdf.setFontSize(10);
  pdf.text(`From: ${from} To: ${to}`, 14, 22);

  let yPos = 30;
  data.forEach((sheet: any, idx: number) => {
    if (idx > 0) {
      pdf.addPage();
      yPos = 15;
    }

    pdf.setFontSize(12);
    pdf.text(sheet.name, 14, yPos);
    yPos += 5;

    if (sheet.rows.length === 0) {
      pdf.setFontSize(10);
      pdf.text('No data', 14, yPos);
      yPos += 10;
      return;
    }

    const headers = Object.keys(sheet.rows[0]);
    const rows = sheet.rows.map((r: any) => Object.values(r).map(v => String(v ?? '')));

    autoTable(pdf, {
      startY: yPos,
      head: [headers],
      body: rows,
      theme: 'striped',
      headStyles: { fillColor: [37, 99, 235] },
      styles: { fontSize: 8 },
    });
  });

  return pdf;
}