import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { PageLoader } from './components/ui/misc';
import { hasPermission, useAuth } from './hooks/useAuth';
import i18n, { rememberLanguage } from './i18n';
import { AppLayout } from './layouts/AppLayout';
import { NAVIGATION } from './layouts/navigation';
import { LoginPage } from './modules/auth/LoginPage';
import { BrandsPage } from './modules/brands/BrandsPage';
import { CategoriesPage } from './modules/categories/CategoriesPage';
import { CustomerDetailPage } from './modules/customers/CustomerDetailPage';
import { CustomersPage } from './modules/customers/CustomersPage';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { ForbiddenPage, NotFoundPage } from './modules/errors/ErrorPages';
import { GoodsReceiptDetailPage } from './modules/inventory/GoodsReceiptDetailPage';
import { GoodsReceiptFormPage } from './modules/inventory/GoodsReceiptFormPage';
import { GoodsReceiptsPage } from './modules/inventory/GoodsReceiptsPage';
import { InventoryPage } from './modules/inventory/InventoryPage';
import { SerialsPage } from './modules/inventory/SerialsPage';
import { SupplierDetailPage, SuppliersPage } from './modules/suppliers/SuppliersPage';
import { PlannedModulePage } from './modules/planned/PlannedModulePage';
import { ProductComparePage } from './modules/products/ProductComparePage';
import { ProductDetailPage } from './modules/products/ProductDetailPage';
import { ProductFormPage } from './modules/products/ProductFormPage';
import { ProductsPage } from './modules/products/ProductsPage';
import { SettingsPage } from './modules/settings/SettingsPage';
import { refreshSession } from './services/api';
import '@/i18n';

/** Restores the session from the refresh cookie once on start-up. */
function useSessionRestore() {
  const ready = useAuth((s) => s.ready);
  useEffect(() => {
    if (ready) return;
    void refreshSession().finally(() => useAuth.getState().markReady());
  }, [ready]);

  // Apply the user's saved interface language.
  const language = useAuth((s) => s.user?.language);
  useEffect(() => {
    if (language && language !== i18n.language) {
      void i18n.changeLanguage(language);
      rememberLanguage(language);
    }
  }, [language]);
  return ready;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const user = useAuth((s) => s.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function Guard({ any, children }: { any: string[]; children: ReactNode }) {
  const user = useAuth((s) => s.user);
  if (!any.some((p) => hasPermission(user, p))) return <ForbiddenPage />;
  return <>{children}</>;
}

export function App() {
  const ready = useSessionRestore();
  if (!ready) return <PageLoader />;

  const planned = NAVIGATION.filter((n) => n.phase);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Guard any={['dashboard.view']}><DashboardPage /></Guard>} />
          <Route path="products" element={<Guard any={['products.view']}><ProductsPage /></Guard>} />
          <Route path="products/new" element={<Guard any={['products.create']}><ProductFormPage /></Guard>} />
          <Route path="products/compare" element={<Guard any={['products.view']}><ProductComparePage /></Guard>} />
          <Route path="products/:id" element={<Guard any={['products.view']}><ProductDetailPage /></Guard>} />
          <Route path="products/:id/edit" element={<Guard any={['products.update']}><ProductFormPage /></Guard>} />
          <Route path="categories" element={<Guard any={['products.view']}><CategoriesPage /></Guard>} />
          <Route path="brands" element={<Guard any={['products.view']}><BrandsPage /></Guard>} />
          <Route path="customers" element={<Guard any={['customers.view']}><CustomersPage /></Guard>} />
          <Route path="customers/:id" element={<Guard any={['customers.view']}><CustomerDetailPage /></Guard>} />
          <Route path="suppliers" element={<Guard any={['suppliers.view']}><SuppliersPage /></Guard>} />
          <Route path="suppliers/:id" element={<Guard any={['suppliers.view']}><SupplierDetailPage /></Guard>} />
          <Route path="purchases" element={<Guard any={['inventory.view']}><GoodsReceiptsPage /></Guard>} />
          <Route path="purchases/new" element={<Guard any={['inventory.receive']}><GoodsReceiptFormPage /></Guard>} />
          <Route path="purchases/:id" element={<Guard any={['inventory.view']}><GoodsReceiptDetailPage /></Guard>} />
          <Route path="purchases/:id/edit" element={<Guard any={['inventory.receive']}><GoodsReceiptFormPage /></Guard>} />
          <Route path="inventory" element={<Guard any={['inventory.view']}><InventoryPage /></Guard>} />
          <Route path="serials" element={<Guard any={['serials.view']}><SerialsPage /></Guard>} />
          <Route path="settings" element={<SettingsPage />} />
          {planned.map((item) => (
            <Route key={item.key} path={item.path.slice(1)} element={<Guard any={item.permissions}><PlannedModulePage item={item} /></Guard>} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
