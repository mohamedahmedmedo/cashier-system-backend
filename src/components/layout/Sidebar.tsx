'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ShoppingCart,
  Package,
  Users,
  BarChart3,
  Settings,
  LogOut,
  Shirt,
  ScrollText,
  RotateCcw,
  Tag,
  UserCircle,
  Briefcase,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/auth';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'نقطة البيع',
    href: '/pos',
    icon: ShoppingCart,
    roles: ['cashier', 'admin', 'super_admin'],
  },
  {
    label: 'الشيفتات',
    href: '/shifts',
    icon: Shirt,
    roles: ['cashier', 'admin', 'super_admin'],
  },
  {
    label: 'الاسترجاع',
    href: '/returns',
    icon: RotateCcw,
    roles: ['cashier', 'admin', 'super_admin'],
  },
  {
    label: 'العملاء',
    href: '/customers',
    icon: UserCircle,
    roles: ['cashier', 'admin', 'super_admin'],
  },
  {
    label: 'المنتجات',
    href: '/products',
    icon: Package,
    roles: ['cashier', 'admin', 'super_admin', 'viewer'],
  },
  {
    label: 'العروض',
    href: '/offers',
    icon: Tag,
    roles: ['admin', 'super_admin'],
  },
  {
    label: 'الموظفون',
    href: '/users',
    icon: Users,
    roles: ['admin', 'super_admin'],
  },
  {
    label: 'الموارد البشرية',
    href: '/hr',
    icon: Briefcase,
    roles: ['cashier', 'admin', 'super_admin'],
  },
  {
    label: 'جداول العمل',
    href: '/hr/schedules',
    icon: Clock,
    roles: ['admin', 'super_admin'],
  },
  {
    label: 'التقارير',
    href: '/reports',
    icon: BarChart3,
    roles: ['admin', 'super_admin'],
  },
  {
    label: 'سجل المراجعة',
    href: '/audit',
    icon: ScrollText,
    roles: ['admin', 'super_admin'],
  },
  {
    label: 'الإعدادات',
    href: '/settings',
    icon: Settings,
    roles: ['super_admin'],
  },
];

export function Sidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const items = NAV_ITEMS.filter(item => item.roles.includes(role));

  return (
    <aside className="w-60 bg-slate-900 dark:bg-slate-950 text-slate-100 flex flex-col">
      <div className="p-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-brand-600 flex items-center justify-center text-lg font-bold">
            ك
          </div>
          <div>
            <h1 className="font-bold">الكاشير</h1>
            <p className="text-xs text-slate-400">نظام البيع</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {items.map(item => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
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
        <form action="/api/logout" method="post">
          <button
            type="submit"
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut size={18} />
            <span>تسجيل خروج</span>
          </button>
        </form>
      </div>
    </aside>
  );
}