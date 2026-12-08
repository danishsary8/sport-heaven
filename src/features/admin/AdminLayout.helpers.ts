import { Activity, BadgePercent, ChartColumn, FolderTree, History, House, LayoutDashboard, MessageCircleQuestion, PackagePlus, RotateCcw, ScrollText, Settings, Shirt, ShoppingBag, Star, Truck, Users, Warehouse, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../lib/auth';

export type AdminLink = { to: string; label: string; adminOnly: boolean; icon: LucideIcon };

/** The admin menu, grouped by the job a person is doing. Staff see only what the counter needs. */
export const ADMIN_GROUPS: { title: string; links: AdminLink[] }[] = [
  {
    title: 'Sell',
    links: [
      { to: '/admin', label: 'Overview', adminOnly: false, icon: LayoutDashboard },
      { to: '/admin/orders', label: 'Orders', adminOnly: false, icon: ShoppingBag },
      { to: '/admin/stock', label: 'Stock', adminOnly: false, icon: Warehouse },
      { to: '/admin/reorder', label: 'Reorder', adminOnly: false, icon: PackagePlus },
      { to: '/admin/reports', label: 'Reports', adminOnly: true, icon: ChartColumn },
    ],
  },
  {
    title: 'Catalogue',
    links: [
      { to: '/admin/products', label: 'Products', adminOnly: true, icon: Shirt },
      { to: '/admin/promotions', label: 'Promotions', adminOnly: true, icon: BadgePercent },
      { to: '/admin/home', label: 'Home page', adminOnly: true, icon: House },
      { to: '/admin/brands-categories', label: 'Brands & categories', adminOnly: true, icon: FolderTree },
    ],
  },
  {
    title: 'Customers',
    links: [
      { to: '/admin/returns', label: 'Returns', adminOnly: false, icon: RotateCcw },
      { to: '/admin/reviews', label: 'Reviews', adminOnly: false, icon: Star },
      { to: '/admin/questions', label: 'Questions', adminOnly: false, icon: MessageCircleQuestion },
      { to: '/admin/users', label: 'Users', adminOnly: true, icon: Users },
    ],
  },
  {
    title: 'Setup',
    links: [
      { to: '/admin/delivery', label: 'Delivery', adminOnly: true, icon: Truck },
      { to: '/admin/settings', label: 'Settings', adminOnly: true, icon: Settings },
      { to: '/admin/activity', label: 'Activity', adminOnly: true, icon: History },
      { to: '/admin/health', label: 'Health', adminOnly: true, icon: Activity },
      { to: '/admin/logs', label: 'Logs', adminOnly: true, icon: ScrollText },
    ],
  },
];

/** [path, label, admin only], flat. */
export const ADMIN_LINKS: [string, string, boolean][] = ADMIN_GROUPS.flatMap((g) => g.links.map((l): [string, string, boolean] => [l.to, l.label, l.adminOnly]));

export function useIsAdmin(): boolean {
  return useAuth().user?.role === 'admin';
}
