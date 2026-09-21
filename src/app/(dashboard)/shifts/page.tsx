import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { getActiveShift, openShift, closeShift } from '@/app/actions/shifts';
import { createClient } from '@/lib/supabase/server';
import { normalizeJoinedFields } from '@/lib/supabase/normalize';
import { ShiftOpenCard } from '@/components/shifts/ShiftOpenCard';
import { ShiftCloseCard } from '@/components/shifts/ShiftCloseCard';
import { ShiftHistory } from '@/components/shifts/ShiftHistory';
import { formatDate } from '@/lib/utils';

export default async function ShiftsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const activeShift = await getActiveShift();
  const supabase = await createClient();

  // Get recent shifts history
  const { data: recentShifts } = await supabase
    .from('shifts')
    .select('id, opened_at, closed_at, opening_cash, closing_cash_actual, closing_cash_difference, total_sales, status, user:users(full_name)')
    .order('opened_at', { ascending: false })
    .limit(20);

  const normalizedShifts = normalizeJoinedFields(recentShifts);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">إدارة الشيفتات</h1>
        <p className="text-slate-600 mt-1">
          افتح شفت جديد لبدء البيع، أو قفل شفتك الحالي
        </p>
      </div>

      {!activeShift ? (
        <ShiftOpenCard action={openShift} />
      ) : activeShift.user_id === user.id ? (
        <ShiftCloseCard shift={activeShift} action={closeShift} />
      ) : (
        <div className="card border-amber-200 bg-amber-50">
          <div className="flex items-start gap-3">
            <span className="text-2xl">⚠️</span>
            <div>
              <h3 className="font-bold text-amber-900">شفت مفتوح لموظف آخر</h3>
              <p className="text-sm text-amber-800 mt-1">
                الموظف <strong>{user.full_name}</strong> مش هيقدر يفتح شفت جديد
                لأن كل مستخدم مسموح له شفت واحد فقط.
              </p>
            </div>
          </div>
        </div>
      )}

      <ShiftHistory shifts={normalizedShifts} />
    </div>
  );
}