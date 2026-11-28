export interface Supplier {
  id: string;
  name: string;
  pib: string | null;
  registrationNumber: string | null;
  address: string | null;
  city: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  bankAccount: string | null;
  paymentTermsDays: number | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  purchaseTotal?: string;
  lastReceiptAt?: string | null;
  _count?: { goodsReceipts: number; supplierProducts: number };
}

export interface SupplierDetail extends Supplier {
  stats: { receipts: number; purchaseTotal: string };
  receipts: { id: string; number: string; status: ReceiptStatus; receivedAt: string; supplierInvoiceNumber: string | null; total: string; warehouse: { name: string }; _count: { items: number } }[];
  products: { id: string; supplierSku: string | null; price: string | null; updatedAt: string; product: { id: string; name: string; sku: string; model: string | null } }[];
}

export type ReceiptStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';

export interface GoodsReceiptListItem {
  id: string;
  number: string;
  status: ReceiptStatus;
  receivedAt: string;
  createdAt: string;
  supplierInvoiceNumber: string | null;
  total: string;
  supplier: { id: string; name: string };
  warehouse: { name: string };
  _count: { items: number };
}

export interface GoodsReceipt {
  id: string;
  number: string;
  status: ReceiptStatus;
  receivedAt: string;
  createdAt: string;
  supplierInvoiceNumber: string | null;
  supplierInvoiceDate: string | null;
  notes: string | null;
  total: string;
  supplier: { id: string; name: string; pib: string | null };
  warehouse: { id: string; name: string; code: string };
  items: {
    id: string;
    productId: string;
    quantity: number;
    unitCost: string;
    discountPercent: string;
    lineTotal: string;
    pendingSerials: string[];
    product: { id: string; name: string; sku: string; model: string | null; trackSerial: boolean; unit: string };
    serialNumbers: { id: string; serialNumber: string; status: string }[];
  }[];
}

export interface StockRow {
  id: string;
  quantity: number;
  reserved: number;
  available: number;
  averageCost?: string;
  value?: string;
  product: { id: string; name: string; sku: string; model: string | null; minStock: number; trackSerial: boolean; unit: string; brand: { name: string } | null; category: { name: string; nameEn: string | null } };
  warehouse: { id: string; name: string; code: string };
}

export interface Movement {
  id: string;
  type: string;
  quantity: number;
  balanceAfter: number;
  unitCost?: string | null;
  documentType: string;
  documentId: string | null;
  documentNumber: string | null;
  note: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string };
  warehouse: { name: string };
  serialNumber: { id: string; serialNumber: string } | null;
  user: { firstName: string; lastName: string } | null;
}

export interface SerialUnit {
  id: string;
  serialNumber: string;
  status: string;
  arrivalDate: string | null;
  saleDate: string | null;
  warrantyEnd: string | null;
  createdAt: string;
  product: { id: string; name: string; model: string | null; sku: string; brand: { name: string } | null };
  warehouse: { name: string } | null;
  supplier: { name: string } | null;
  customer: { id: string; type: 'INDIVIDUAL' | 'BUSINESS'; firstName: string | null; lastName: string | null; companyName: string | null } | null;
}

export interface SerialDetail extends SerialUnit {
  goodsReceiptItem: { goodsReceipt: { id: string; number: string; receivedAt: string } } | null;
  movements: (Omit<Movement, 'product' | 'serialNumber'>)[];
  warranties: { id: string; number: string; status: string; endDate: string }[];
  serviceRequests: { id: string; number: string; status: string; reportedAt: string }[];
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
}
