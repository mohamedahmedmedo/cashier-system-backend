import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { verifyAuditChain, getAuditLogDetails } from '@/app/actions/audit';
import { AuditVerifyView } from '@/components/audit/AuditVerifyView';

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; action?: string; table?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    redirect('/pos');
  }

  const params = await searchParams;
  const days = parseInt(params.days ?? '7');

  const [verification, recentLogs] = await Promise.all([
    verifyAuditChain(days),
    getAuditLogDetails({
      action: params.action,
      table_name: params.table,
      limit: 100,
    }),
  ]);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <AuditVerifyView
        verification={verification}
        logs={recentLogs as any}
        days={days}
      />
    </div>
  );
}