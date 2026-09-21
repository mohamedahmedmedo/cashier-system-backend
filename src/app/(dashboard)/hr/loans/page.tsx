import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { listMyLoans, listAllLoans } from '@/app/actions/hr';
import { LoansView } from '@/components/hr/LoansView';

export default async function LoansPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';

  const [myLoans, allLoans] = await Promise.all([
    listMyLoans(),
    isAdmin ? listAllLoans() : Promise.resolve([]),
  ]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <LoansView
        myLoans={myLoans as any}
        allLoans={allLoans as any}
        isAdmin={isAdmin}
      />
    </div>
  );
}