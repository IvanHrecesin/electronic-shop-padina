/**
 * Granular permission catalogue and default system roles.
 * Single source of truth - used by the API guards and by the database seed.
 */
export const PERMISSIONS = {
  // Dashboard
  DASHBOARD_VIEW: 'dashboard.view',
  // Catalog
  PRODUCTS_VIEW: 'products.view',
  PRODUCTS_CREATE: 'products.create',
  PRODUCTS_UPDATE: 'products.update',
  PRODUCTS_DELETE: 'products.delete',
  PRODUCTS_VIEW_COST: 'products.view_cost',
  CATEGORIES_MANAGE: 'categories.manage',
  BRANDS_MANAGE: 'brands.manage',
  // Sales / POS
  SALES_VIEW: 'sales.view',
  SALES_CREATE: 'sales.create',
  SALES_REFUND: 'sales.refund',
  SALES_DISCOUNT: 'sales.discount',
  // Fiscal
  FISCAL_VIEW: 'fiscal.view',
  FISCAL_MANAGE: 'fiscal.manage',
  // Customers & suppliers
  CUSTOMERS_VIEW: 'customers.view',
  CUSTOMERS_MANAGE: 'customers.manage',
  SUPPLIERS_VIEW: 'suppliers.view',
  SUPPLIERS_MANAGE: 'suppliers.manage',
  // Purchasing & inventory
  PURCHASES_VIEW: 'purchases.view',
  PURCHASES_MANAGE: 'purchases.manage',
  INVENTORY_VIEW: 'inventory.view',
  INVENTORY_RECEIVE: 'inventory.receive',
  INVENTORY_TRANSFER: 'inventory.transfer',
  INVENTORY_ADJUST: 'inventory.adjust',
  INVENTORY_COUNT: 'inventory.count',
  SERIALS_VIEW: 'serials.view',
  SERIALS_MANAGE: 'serials.manage',
  // After-sales
  WARRANTIES_VIEW: 'warranties.view',
  WARRANTIES_CREATE: 'warranties.create',
  WARRANTIES_MANAGE: 'warranties.manage',
  DELIVERIES_VIEW: 'deliveries.view',
  DELIVERIES_MANAGE: 'deliveries.manage',
  SERVICE_VIEW: 'service.view',
  SERVICE_MANAGE: 'service.manage',
  // People, cash & finance
  EMPLOYEES_VIEW: 'employees.view',
  EMPLOYEES_MANAGE: 'employees.manage',
  CASH_VIEW: 'cash.view',
  CASH_OPERATE: 'cash.operate',
  CASH_MANAGE: 'cash.manage',
  FINANCE_VIEW: 'finance.view',
  FINANCE_MANAGE: 'finance.manage',
  REPORTS_VIEW: 'reports.view',
  REPORTS_EXPORT: 'reports.export',
  // Administration
  USERS_MANAGE: 'users.manage',
  SETTINGS_MANAGE: 'settings.manage',
  AUDIT_VIEW: 'audit.view',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: PermissionCode[] = Object.values(PERMISSIONS);

export const permissionModule = (code: string) => code.split('.')[0];

const P = PERMISSIONS;

export interface SystemRoleDefinition {
  code: string;
  name: string;
  description: string;
  permissions: PermissionCode[];
}

export const SYSTEM_ROLES: SystemRoleDefinition[] = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Puna kontrola nad sistemom',
    permissions: ALL_PERMISSIONS,
  },
  {
    code: 'ADMIN',
    name: 'Administrator',
    description: 'Administracija prodavnice',
    permissions: ALL_PERMISSIONS,
  },
  {
    code: 'MANAGER',
    name: 'Menadžer',
    description: 'Upravljanje prodajom, zalihama i timom',
    permissions: ALL_PERMISSIONS.filter((p) => p !== P.USERS_MANAGE && p !== P.SETTINGS_MANAGE),
  },
  {
    code: 'CASHIER',
    name: 'Kasir',
    description: 'Rad na kasi',
    permissions: [
      P.DASHBOARD_VIEW, P.PRODUCTS_VIEW, P.SALES_VIEW, P.SALES_CREATE, P.FISCAL_VIEW,
      P.CUSTOMERS_VIEW, P.CUSTOMERS_MANAGE, P.CASH_VIEW, P.CASH_OPERATE, P.WARRANTIES_VIEW,
      P.SERIALS_VIEW, P.INVENTORY_VIEW,
    ],
  },
  {
    code: 'WAREHOUSE',
    name: 'Magacioner',
    description: 'Prijem robe, zalihe i serijski brojevi',
    permissions: [
      P.DASHBOARD_VIEW, P.PRODUCTS_VIEW, P.PRODUCTS_VIEW_COST, P.INVENTORY_VIEW, P.INVENTORY_RECEIVE,
      P.INVENTORY_TRANSFER, P.INVENTORY_ADJUST, P.INVENTORY_COUNT, P.SERIALS_VIEW, P.SERIALS_MANAGE,
      P.PURCHASES_VIEW, P.SUPPLIERS_VIEW, P.DELIVERIES_VIEW,
    ],
  },
  {
    code: 'SALES_REP',
    name: 'Prodavac',
    description: 'Prodaja i rad sa kupcima',
    permissions: [
      P.DASHBOARD_VIEW, P.PRODUCTS_VIEW, P.SALES_VIEW, P.SALES_CREATE, P.SALES_DISCOUNT,
      P.CUSTOMERS_VIEW, P.CUSTOMERS_MANAGE, P.WARRANTIES_VIEW, P.WARRANTIES_CREATE,
      P.DELIVERIES_VIEW, P.SERVICE_VIEW, P.INVENTORY_VIEW, P.SERIALS_VIEW,
    ],
  },
  {
    code: 'ACCOUNTANT',
    name: 'Knjigovođa',
    description: 'Finansije, izveštaji i fiskalni pregled',
    permissions: [
      P.DASHBOARD_VIEW, P.PRODUCTS_VIEW, P.PRODUCTS_VIEW_COST, P.SALES_VIEW, P.FISCAL_VIEW,
      P.CUSTOMERS_VIEW, P.SUPPLIERS_VIEW, P.PURCHASES_VIEW, P.INVENTORY_VIEW, P.CASH_VIEW,
      P.FINANCE_VIEW, P.FINANCE_MANAGE, P.REPORTS_VIEW, P.REPORTS_EXPORT, P.AUDIT_VIEW,
    ],
  },
  {
    code: 'DELIVERY',
    name: 'Dostavljač',
    description: 'Isporuka robe kupcima',
    permissions: [P.PRODUCTS_VIEW, P.CUSTOMERS_VIEW, P.DELIVERIES_VIEW, P.DELIVERIES_MANAGE, P.SERIALS_VIEW],
  },
  {
    code: 'SERVICE',
    name: 'Serviser',
    description: 'Servis i reklamacije',
    permissions: [
      P.PRODUCTS_VIEW, P.CUSTOMERS_VIEW, P.SERVICE_VIEW, P.SERVICE_MANAGE, P.WARRANTIES_VIEW,
      P.WARRANTIES_MANAGE, P.SERIALS_VIEW,
    ],
  },
];
