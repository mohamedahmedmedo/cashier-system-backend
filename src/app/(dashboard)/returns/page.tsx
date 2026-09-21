import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ReturnsView } from '@/components/returns/ReturnsView';
import { listReturns } from '@/app/actions/returns';

export default async function ReturnsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [pending, history] = await Promise.all([
    listReturns({ status: 'pending', limit: 20 }),
    listReturns({ limit: 50 }),
  ]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <ReturnsView
        userRole={user.role}
        initialPending={pending}
        initialHistory={history}
      />
    </div>
  );
}