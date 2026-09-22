import { requireUser } from '@/lib/auth';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { MobileNav } from '@/components/layout/MobileNav';
import { SessionTimeout } from '@/components/auth/SessionTimeout';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar role={user.role} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar user={user} hamburger={<MobileNav role={user.role} userName={user.full_name} />} />
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
      <SessionTimeout />
    </div>
  );
}