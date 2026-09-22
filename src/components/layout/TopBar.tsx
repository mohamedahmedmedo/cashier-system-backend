import { LogOut, Bell, User } from 'lucide-react';
import { logoutAction } from '@/app/actions/auth';
import { getActiveShift } from '@/app/actions/shifts';
import type { CurrentUser } from '@/lib/auth';
import { formatTime } from '@/lib/utils';
import { SyncStatus } from '@/components/layout/SyncStatus';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import type { ReactNode } from 'react';

export async function TopBar({
  user,
  hamburger,
}: {
  user: CurrentUser;
  hamburger?: ReactNode;
}) {
  const activeShift = await getActiveShift();

  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 flex items-center justify-between gap-2 sm:gap-4">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {hamburger}

        {activeShift ? (
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-50 border border-green-200">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-sm font-medium text-green-800">
              شفت مفتوح · منذ {formatTime(activeShift.opened_at)}
            </span>
          </div>
        ) : (
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200">
            <span className="w-2 h-2 rounded-full bg-slate-400" />
            <span className="text-sm font-medium text-slate-700">
              لا يوجد شفت مفتوح
            </span>
          </div>
        )}

        {/* Mobile: compact shift indicator */}
        <div className="sm:hidden">
          {activeShift ? (
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-green-50 border border-green-200">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-xs font-medium text-green-800">شفت</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-slate-100 border border-slate-200">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span className="text-xs font-medium text-slate-700">بلا شفت</span>
            </div>
          )}
        </div>

        <div className="hidden md:block">
          <SyncStatus />
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-3 shrink-0">
        <ThemeToggle />

        <button className="btn-ghost p-2 relative hidden sm:block" aria-label="إشعارات">
          <Bell size={18} />
        </button>

        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
          <User size={16} className="text-slate-500 dark:text-slate-400" />
          <div className="text-sm">
            <div className="font-medium text-slate-900 dark:text-slate-100">{user.full_name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{roleLabel(user.role)}</div>
          </div>
        </div>

        <form action={logoutAction}>
          <button type="submit" className="btn-ghost p-2" aria-label="خروج">
            <LogOut size={18} />
          </button>
        </form>
      </div>
    </header>
  );
}

function roleLabel(role: CurrentUser['role']) {
  switch (role) {
    case 'super_admin': return 'مدير عام';
    case 'admin': return 'مدير';
    case 'cashier': return 'كاشير';
    case 'viewer': return 'مراقب';
  }
}