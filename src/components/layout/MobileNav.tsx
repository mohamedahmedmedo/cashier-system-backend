'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/auth';
import { NAV_ITEMS } from './nav-items';

/**
 * Mobile navigation: hamburger button (lg:hidden) + slide-over drawer
 * with the same nav items as the desktop sidebar.
 */
export function MobileNav({ role, userName }: { role: UserRole; userName: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const items = NAV_ITEMS.filter(item => item.roles.includes(role));

  // Close drawer on route change
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Lock body scroll while drawer is open
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      {/* Hamburger button — mobile only */}
      <button
        onClick={() => setOpen(true)}
        className="lg:hidden btn-ghost p-2"
        aria-label="فتح القائمة"
      >
        <Menu size={20} />
      </button>

      {/* Drawer */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />

          {/* Panel */}
          <aside className="absolute inset-y-0 start-0 w-72 max-w-[85vw] bg-slate-900 dark:bg-slate-950 text-slate-100 flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center text-base font-bold">
                  ك
                </div>
                <div>
                  <h1 className="font-bold text-sm">الكاشير</h1>
                  <p className="text-xs text-slate-400">{userName}</p>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="إغلاق القائمة"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {items.map(item => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-3 py-3 rounded-lg text-sm transition-colors',
                      active
                        ? 'bg-brand-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    )}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-3 border-t border-slate-800">
              <form action="/api/auth/logout" method="post">
                <button
                  type="submit"
                  className="flex items-center gap-3 w-full px-3 py-3 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                >
                  <LogOut size={18} />
                  <span>تسجيل خروج</span>
                </button>
              </form>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}