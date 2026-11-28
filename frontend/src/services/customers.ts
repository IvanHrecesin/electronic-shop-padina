export type CustomerType = 'INDIVIDUAL' | 'BUSINESS';

export interface Customer {
  id: string;
  type: CustomerType;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  pib: string | null;
  registrationNumber: string | null;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  marketingConsent: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { sales: number; warranties: number; serviceRequests: number; deliveries: number };
}

export interface CustomerDetail extends Customer {
  stats: { purchases: number; purchaseTotal: string; refunds: number; refundTotal: string };
  sales: { id: string; number: string; type: string; status: string; total: string; createdAt: string; completedAt: string | null; _count: { items: number }; payments: { method: string; amount: string }[] }[];
  refunds: CustomerDetail['sales'];
  serials: { id: string; serialNumber: string; status: string; saleDate: string | null; warrantyEnd: string | null; product: { id: string; name: string; model: string | null } }[];
  warranties: { id: string; number: string; status: string; startDate: string; endDate: string; product: { id: string; name: string }; serialNumber: { serialNumber: string } | null }[];
  deliveries: { id: string; number: string; status: string; scheduledDate: string | null; address: string; city: string; deliveredAt: string | null }[];
  service: { id: string; number: string; status: string; reportedAt: string; model: string | null; faultDescription: string; product: { id: string; name: string } | null }[];
}

export type CustomerPayload = Omit<Customer, 'id' | 'createdAt' | 'updatedAt' | '_count'>;

export function customerName(c: Pick<Customer, 'type' | 'firstName' | 'lastName' | 'companyName'>) {
  return c.type === 'BUSINESS' ? (c.companyName ?? '') : [c.firstName, c.lastName].filter(Boolean).join(' ');
}
