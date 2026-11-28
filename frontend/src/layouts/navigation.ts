import {
  BadgeCheck,
  Banknote,
  BarChart3,
  Boxes,
  ClipboardList,
  Factory,
  FolderTree,
  LayoutDashboard,
  Package,
  Receipt,
  ScanBarcode,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tags,
  Truck,
  UserRound,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  key: string;
  path: string;
  icon: LucideIcon;
  /** Any of these permissions grants visibility. */
  permissions: string[];
  /** Development phase in which the module is delivered; undefined = available now. */
  phase?: number;
  group: 'main' | 'catalog' | 'stock' | 'after' | 'admin';
}

export const NAVIGATION: NavItem[] = [
  { key: 'dashboard', path: '/', icon: LayoutDashboard, permissions: ['dashboard.view'], group: 'main' },
  { key: 'pos', path: '/pos', icon: ShoppingCart, permissions: ['sales.create'], phase: 3, group: 'main' },
  { key: 'sales', path: '/sales', icon: ClipboardList, permissions: ['sales.view'], phase: 3, group: 'main' },
  { key: 'fiscal', path: '/fiscal', icon: Receipt, permissions: ['fiscal.view'], phase: 4, group: 'main' },

  { key: 'products', path: '/products', icon: Package, permissions: ['products.view'], group: 'catalog' },
  { key: 'categories', path: '/categories', icon: FolderTree, permissions: ['products.view'], group: 'catalog' },
  { key: 'brands', path: '/brands', icon: Tags, permissions: ['products.view'], group: 'catalog' },

  { key: 'inventory', path: '/inventory', icon: Boxes, permissions: ['inventory.view'], phase: 5, group: 'stock' },
  { key: 'serials', path: '/serials', icon: ScanBarcode, permissions: ['serials.view'], phase: 5, group: 'stock' },
  { key: 'purchases', path: '/purchases', icon: Factory, permissions: ['purchases.view'], phase: 5, group: 'stock' },
  { key: 'suppliers', path: '/suppliers', icon: Users, permissions: ['suppliers.view'], phase: 5, group: 'stock' },

  { key: 'customers', path: '/customers', icon: UserRound, permissions: ['customers.view'], phase: 3, group: 'after' },
  { key: 'deliveries', path: '/deliveries', icon: Truck, permissions: ['deliveries.view'], phase: 7, group: 'after' },
  { key: 'warranties', path: '/warranties', icon: ShieldCheck, permissions: ['warranties.view'], phase: 6, group: 'after' },
  { key: 'service', path: '/service', icon: Wrench, permissions: ['service.view'], phase: 6, group: 'after' },

  { key: 'employees', path: '/employees', icon: BadgeCheck, permissions: ['employees.view'], phase: 8, group: 'admin' },
  { key: 'cash', path: '/cash', icon: Wallet, permissions: ['cash.view'], phase: 8, group: 'admin' },
  { key: 'finance', path: '/finance', icon: Banknote, permissions: ['finance.view'], phase: 8, group: 'admin' },
  { key: 'reports', path: '/reports', icon: BarChart3, permissions: ['reports.view'], phase: 8, group: 'admin' },
  { key: 'settings', path: '/settings', icon: Settings, permissions: ['settings.manage', 'users.manage', 'dashboard.view'], group: 'admin' },
];

export const NAV_GROUPS: NavItem['group'][] = ['main', 'catalog', 'stock', 'after', 'admin'];
