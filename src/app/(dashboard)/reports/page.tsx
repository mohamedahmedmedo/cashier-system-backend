import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import {
  getCashFlowReport,
  getProductPerformance,
  getEmployeePerformance,
  getInventoryReport,
} from '@/app/actions/reports';
import { AdvancedReportsView } from '@/components/reports/AdvancedReportsView';

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; from?: string; to?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    redirect('/pos');
  }

  const params = await searchParams;
  const today = new Date();
  const monthAgo = new Date(today);
  monthAgo.setDate(today.getDate() - 30);

  const from = params.from ?? monthAgo.toISOString().split('T')[0];
  const to = params.to ?? today.toISOString().split('T')[0];
  const type = (params.type as any) ?? 'cashflow';

  // Fetch only what we need based on active tab
  const [cashflow, products, employees, inventory] = await Promise.all([
    type === 'cashflow' ? getCashFlowReport({ from, to }) : Promise.resolve(null),
    type === 'products' ? getProductPerformance({ from, to }) : Promise.resolve(null),
    type === 'employees' ? getEmployeePerformance({ from, to }) : Promise.resolve(null),
    type === 'inventory' ? getInventoryReport() : Promise.resolve(null),
  ]);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <AdvancedReportsView
        type={type}
        from={from}
        to={to}
        cashflow={cashflow}
        products={products}
        employees={employees}
        inventory={inventory}
      />
    </div>
  );
}