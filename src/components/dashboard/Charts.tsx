'use client';

import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend,
} from 'recharts';

const COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#8b5cf6', '#ec4899', '#06b6d4'];

const arabicFmt = (n: number) =>
  new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(n);

export function DailySalesChart({ data }: { data: Array<{ date: string; sales: number; count: number }> }) {
  const formatted = data.map(d => ({
    ...d,
    label: new Date(d.date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }),
    sales: Math.round(d.sales),
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={formatted}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
        <YAxis stroke="#64748b" fontSize={11} tickFormatter={arabicFmt} />
        <Tooltip
          contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}
          formatter={(v: any) => [arabicFmt(v) + ' ج.م', 'مبيعات']}
        />
        <Line type="monotone" dataKey="sales" stroke="#2563eb" strokeWidth={2} dot={{ fill: '#2563eb', r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function HourlyHeatmap({ data }: { data: Array<{ hour: number; sales: number; count: number }> }) {
  const formatted = data.map(d => ({
    ...d,
    label: `${d.hour}:00`,
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={formatted}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="label" stroke="#64748b" fontSize={10} interval={1} />
        <YAxis stroke="#64748b" fontSize={11} tickFormatter={arabicFmt} />
        <Tooltip
          contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}
          formatter={(v: any) => [arabicFmt(v) + ' ج.م', 'مبيعات']}
        />
        <Bar dataKey="sales" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TopProductsChart({ data }: { data: Array<{ id: string; name: string; quantity: number; revenue: number }> }) {
  const formatted = data.map(d => ({
    name: d.name.length > 20 ? d.name.slice(0, 20) + '…' : d.name,
    revenue: Math.round(d.revenue),
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={formatted} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis type="number" stroke="#64748b" fontSize={11} tickFormatter={arabicFmt} />
        <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={11} width={120} />
        <Tooltip
          contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}
          formatter={(v: any) => [arabicFmt(v) + ' ج.م', 'إيرادات']}
        />
        <Bar dataKey="revenue" fill="#16a34a" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function PaymentBreakdown({ data }: { data: Array<{ method: string; value: number }> }) {
  const labels: Record<string, string> = {
    cash: 'نقدي',
    card: 'كارت',
    instapay: 'إنستا باي',
    credit: 'آجل',
  };

  const formatted = data.map(d => ({
    ...d,
    label: labels[d.method] ?? d.method,
    value: Math.round(d.value),
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie
          data={formatted}
          dataKey="value"
          nameKey="label"
          cx="50%"
          cy="50%"
          outerRadius={90}
          label={(e: any) => `${e.label}: ${arabicFmt(e.value)}`}
          labelLine={false}
          fontSize={11}
        >
          {formatted.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}
          formatter={(v: any) => arabicFmt(v) + ' ج.م'}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}