import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { searchCustomers } from '@/app/actions/customers';
import { CustomersView } from '@/components/customers/CustomersView';

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const params = await searchParams;
  const customers = await searchCustomers(params.search ?? '', 50);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <CustomersView
        customers={customers}
        initialSearch={params.search ?? ''}
      />
    </div>
  );
}