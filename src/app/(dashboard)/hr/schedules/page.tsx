import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { listUsers } from '@/app/actions/users';
import { WorkSchedulesView } from '@/components/hr/WorkSchedulesView';

export default async function WorkSchedulesPage({
  searchParams,
}: {
  searchParams: Promise<{ user_id?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    redirect('/hr');
  }

  const params = await searchParams;
  const supabase = await createClient();
  const users = await listUsers();

  const selectedUserId = params.user_id ?? users[0]?.id;

  // Get schedule for selected user
  let schedule: any[] = [];
  if (selectedUserId) {
    const { data } = await supabase
      .from('work_schedules')
      .select('*')
      .eq('user_id', selectedUserId)
      .order('day_of_week');
    schedule = data ?? [];
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <WorkSchedulesView
        users={users}
        selectedUserId={selectedUserId}
        schedule={schedule}
      />
    </div>
  );
}