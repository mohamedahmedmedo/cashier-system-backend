import {
  ShoppingCart,
  Package,
  Users,
  BarChart3,
  Settings,
  Shirt,
  ScrollText,
  RotateCcw,
  Tag,
  UserCircle,
  Briefcase,
  Clock,
} from 'lucide-react';
import type { UserRole } from '@/lib/auth';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: UserRole[];
}

export const NAV_ITEMS: NavItem[] = [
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