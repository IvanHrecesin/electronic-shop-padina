import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export interface DashboardSummary {
  todaySales: number;
  monthSales: number;
  yearSales: number;
  receiptsToday: number;
  receiptsMonth: number;
  averageOrderValue: number;
  productCount: number;
  inventoryValue: number | null;
  inventoryUnits: number;
  grossProfitMonth: number | null;
  lowStockCount: number;
  awaitingDelivery: number;
  activeWarranties: number;
  awaitingService: number;
  cashBalance: number;
  openShifts: number;
}

export interface DashboardCharts {
  days: number;
  daily: { day: string; revenue: number; receipts: number }[];
  monthly: { month: string; revenue: number; previous: number }[];
  byCategory: { id: string; name: string; nameEn: string | null; revenue: number; profit: number | null; quantity: number }[];
  byBrand: { id: string | null; name: string | null; revenue: number; quantity: number }[];
  topProducts: { id: string; name: string; sku: string; revenue: number; quantity: number }[];
  byPaymentMethod: { method: string; amount: number; count: number }[];
  inventoryByCategory: { id: string; name: string; nameEn: string | null; value: number; units: number }[];
}

type Person = { firstName: string | null; lastName: string | null; companyName?: string | null };

export interface DashboardActivity {
  sales: { id: string; number: string; total: string; status: string; createdAt: string; customer: Person | null; user: Person }[];
  refunds: { id: string; number: string; total: string; status: string; createdAt: string }[];
  purchases: { id: string; number: string; total: string; receivedAt: string; supplier: { name: string } }[];
  deliveries: { id: string; number: string; status: string; scheduledDate: string | null; city: string; contactName: string; updatedAt: string }[];
  warranties: { id: string; number: string; endDate: string; createdAt: string; product: { name: string } }[];
  service: { id: string; number: string; status: string; createdAt: string; model: string | null; product: { name: string } | null }[];
  movements: { id: string; type: string; quantity: number; documentNumber: string | null; createdAt: string; product: { id: string; name: string }; warehouse: { name: string } }[];
}

export const useDashboardSummary = () =>
  useQuery({ queryKey: ['dashboard', 'summary'], queryFn: () => api.get<DashboardSummary>('/dashboard/summary'), refetchInterval: 60_000 });

export const useDashboardCharts = (days: number) =>
  useQuery({ queryKey: ['dashboard', 'charts', days], queryFn: () => api.get<DashboardCharts>('/dashboard/charts', { days }) });

export const useDashboardActivity = () =>
  useQuery({ queryKey: ['dashboard', 'activity'], queryFn: () => api.get<DashboardActivity>('/dashboard/activity'), refetchInterval: 60_000 });
