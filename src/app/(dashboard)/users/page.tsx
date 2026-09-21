import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { listUsers } from '@/app/actions/users';
import { UsersView } from '@/components/users/UsersView';

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    redirect('/pos');
  }

  const users = await listUsers();

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <UsersView users={users} currentUserId={user.id} />
    </div>
  );
}