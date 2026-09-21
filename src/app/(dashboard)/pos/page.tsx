import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth';
import { getActiveShift } from '@/app/actions/shifts';
import { PosTerminal } from '@/components/pos/PosTerminal';

export default async function PosPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const activeShift = await getActiveShift();

  return (
    <div className="h-[calc(100vh-57px)]">
      {!activeShift || activeShift.user_id !== user.id ? (
        <NoActiveShift />
      ) : (
        <PosTerminal user={user} shift={activeShift} />
      )}
    </div>
  );
}

function NoActiveShift() {
  return (
    <div className="h-full flex items-center justify-center p-6">
      <div className="text-center max-w-md">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-amber-100 text-amber-600 mb-4 text-2xl">
          ⚠️
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">
          لا يوجد شفت مفتوح
        </h2>
        <p className="text-slate-600 mb-6">
          لازم تفتح شفت جديد قبل ما تبدأ البيع. روح لصفحة الشيفتات.
        </p>
        <Link href="/shifts" className="btn-primary">
          افتح شفت جديد
        </Link>
      </div>
    </div>
  );
}