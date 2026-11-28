import { useQuery } from '@tanstack/react-query';
import { api, type Paginated } from './api';

export type Money = string; // Prisma Decimal serialised as string
export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';
export type AttributeDataType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'SELECT';

export interface TaxCategory {
  id: string;
  code: string;
  label: string;
  name: string;
  rate: Money;
  isDefault: boolean;
  isActive: boolean;
}

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  nameEn: string | null;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  _count: { products: number; attributeDefinitions: number };
  brands: { id: string; name: string }[];
}

export interface AttributeDefinition {
  id: string;
  categoryId: string;
  code: string;
  labelSr: string;
  labelEn: string;
  dataType: AttributeDataType;
  unit: string | null;
  options: string[] | null;
  isRequired: boolean;
  isFilterable: boolean;
  sortOrder: number;
  inherited?: boolean;
  categoryName?: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  website: string | null;
  description: string | null;
  serviceContact: string | null;
  servicePhone: string | null;
  serviceEmail: string | null;
  isActive: boolean;
  _count: { products: number };
  categories: { id: string; name: string; nameEn: string | null }[];
}

export interface ProductListItem {
  id: string;
  name: string;
  sku: string;
  ean: string | null;
  model: string | null;
  internalCode: string | null;
  status: ProductStatus;
  retailPrice: Money;
  discountPrice: Money | null;
  purchasePrice?: Money;
  minStock: number;
  trackSerial: boolean;
  imageUrl: string | null;
  brand: { id: string; name: string } | null;
  category: { id: string; name: string; nameEn: string | null };
  taxCategory: { id: string; label: string; rate: Money };
  quantity: number;
  reserved: number;
  available: number;
}

export interface ProductImage {
  id: string;
  url: string;
  fileName: string;
  isPrimary: boolean;
  sortOrder: number;
  alt: string | null;
}

export interface ProductAttributeValue {
  id: string;
  definitionId: string;
  valueText: string | null;
  valueNumber: string | null;
  valueBoolean: boolean | null;
  definition: AttributeDefinition;
}

export interface ProductDetail extends Omit<ProductListItem, 'imageUrl' | 'brand' | 'taxCategory'> {
  description: string | null;
  unit: string;
  warrantyMonths: number | null;
  color: string | null;
  widthMm: number | null;
  heightMm: number | null;
  depthMm: number | null;
  weightKg: Money | null;
  categoryId: string;
  brandId: string | null;
  taxCategoryId: string;
  defaultSupplierId: string | null;
  createdAt: string;
  updatedAt: string;
  brand: Brand | null;
  taxCategory: TaxCategory;
  defaultSupplier: { id: string; name: string } | null;
  attributes: ProductAttributeValue[];
  images: ProductImage[];
  stocks: { id: string; quantity: number; reserved: number; averageCost?: Money; warehouse: { id: string; name: string; code: string } }[];
  prices: { id: string; priceType: 'PURCHASE' | 'RETAIL' | 'DISCOUNT'; amount: Money | null; validFrom: string; validTo: string | null; reason: string | null; changedBy: { firstName: string; lastName: string } | null }[];
  stockMovements: { id: string; type: string; quantity: number; balanceAfter: number; documentNumber: string | null; documentType: string; createdAt: string; warehouse: { name: string }; user: { firstName: string; lastName: string } | null }[];
  purchaseHistory: { id: string; quantity: number; unitCost: Money; goodsReceipt: { id: string; number: string; receivedAt: string; supplier: { id: string; name: string } } }[];
  supplierProducts: { id: string; supplierSku: string | null; price?: Money | null; leadTimeDays: number | null; supplier: { id: string; name: string } }[];
  serialCounts: Record<string, number>;
  soldQuantity: number;
  soldValue: Money;
  activeWarranties: number;
}

export interface ProductPayload {
  name: string;
  sku?: string;
  internalCode?: string | null;
  ean?: string | null;
  brandId?: string | null;
  model?: string | null;
  categoryId: string;
  description?: string | null;
  taxCategoryId: string;
  unit?: string;
  purchasePrice?: number;
  retailPrice: number;
  discountPrice?: number | null;
  minStock?: number;
  warrantyMonths?: number | null;
  trackSerial?: boolean;
  status?: ProductStatus;
  color?: string | null;
  widthMm?: number | null;
  heightMm?: number | null;
  depthMm?: number | null;
  weightKg?: number | null;
  attributes?: { definitionId: string; value: string | number | boolean | null }[];
  priceChangeReason?: string;
}

export interface ProductQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  brandId?: string;
  categoryId?: string;
  status?: ProductStatus | '';
  stock?: 'in' | 'low' | 'out' | '';
  sortBy?: 'name' | 'sku' | 'retailPrice' | 'createdAt';
  sortDir?: 'asc' | 'desc';
}

export const catalogKeys = {
  categories: (archived = false) => ['categories', { archived }] as const,
  attributes: (categoryId: string) => ['categories', categoryId, 'attributes'] as const,
  brands: (q: object) => ['brands', q] as const,
  products: (q: object) => ['products', q] as const,
  product: (id: string) => ['product', id] as const,
  tax: ['tax-categories'] as const,
};

export const useCategories = (includeArchived = false) =>
  useQuery({
    queryKey: catalogKeys.categories(includeArchived),
    queryFn: () => api.get<Category[]>('/categories', { includeArchived }),
  });

export const useCategoryAttributes = (categoryId: string | undefined) =>
  useQuery({
    queryKey: catalogKeys.attributes(categoryId ?? ''),
    queryFn: () => api.get<AttributeDefinition[]>(`/categories/${categoryId}/attributes`),
    enabled: !!categoryId,
  });

export const useAllBrands = () =>
  useQuery({
    queryKey: catalogKeys.brands({ all: true }),
    queryFn: () => api.get<Paginated<Brand>>('/brands', { pageSize: 100 }),
    select: (d) => d.items,
  });

export const useTaxCategories = () =>
  useQuery({ queryKey: catalogKeys.tax, queryFn: () => api.get<TaxCategory[]>('/tax-categories') });

/** Builds an indented, ordered option list from a flat category list. */
export function categoryOptions(categories: Category[], lang: string, excludeId?: string) {
  const byParent = new Map<string | null, Category[]>();
  for (const c of categories) {
    const list = byParent.get(c.parentId) ?? [];
    list.push(c);
    byParent.set(c.parentId, list);
  }
  const ids = new Set(categories.map((c) => c.id));
  const out: { id: string; label: string; depth: number; category: Category }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const c of byParent.get(parentId) ?? []) {
      if (c.id === excludeId) continue;
      out.push({ id: c.id, label: categoryName(c, lang), depth, category: c });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  // Orphans whose parent is archived/hidden
  for (const c of categories) if (c.parentId && !ids.has(c.parentId) && c.id !== excludeId) {
    out.push({ id: c.id, label: categoryName(c, lang), depth: 0, category: c });
    walk(c.id, 1);
  }
  return out;
}

export const categoryName = (c: { name: string; nameEn: string | null }, lang: string) => (lang === 'en' && c.nameEn ? c.nameEn : c.name);

export const attributeLabel = (d: Pick<AttributeDefinition, 'labelSr' | 'labelEn'>, lang: string) => (lang === 'en' ? d.labelEn : d.labelSr);
