import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { listPayrolls } from '@/app/actions/hr';
import { PayrollsView } from '@/components/hr/PayrollsView';

export default async function PayrollsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const params = await searchParams;
  const now = new Date();
  const month = params.month ? parseInt(params.month) : now.getMonth() + 1;
  const year = params.year ? parseInt(params.year) : now.getFullYear();

  const payrolls = await listPayrolls({ month, year });

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <PayrollsView
        payrolls={payrolls as any}
        month={month}
        year={year}
        isAdmin={user.role === 'admin' || user.role === 'super_admin'}
      />
    </div>
  );
}