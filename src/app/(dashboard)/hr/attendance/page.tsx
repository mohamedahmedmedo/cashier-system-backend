import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getMyAttendance, getAllAttendance, getDefaultPolicy } from '@/app/actions/hr';
import { AttendanceView } from '@/components/hr/AttendanceView';

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';

  const now = new Date();
  const params = await searchParams;
  const month = params.month ? parseInt(params.month) : now.getMonth() + 1;
  const year = params.year ? parseInt(params.year) : now.getFullYear();

  const [myAttendance, allAttendance, policy] = await Promise.all([
    getMyAttendance(month, year),
    isAdmin ? getAllAttendance({ month, year }) : Promise.resolve([]),
    getDefaultPolicy(),
  ]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <AttendanceView
        myAttendance={myAttendance}
        allAttendance={allAttendance}
        isAdmin={isAdmin}
        policy={policy}
        month={month}
        year={year}
      />
    </div>
  );
}