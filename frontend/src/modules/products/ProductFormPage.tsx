import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form';
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { apiErrorMessage } from '@/i18n';
import { api, ApiError } from '@/services/api';
import {
  attributeLabel,
  categoryOptions,
  useAllBrands,
  useCategories,
  useCategoryAttributes,
  useTaxCategories,
  type AttributeDefinition,
  type ProductDetail,
  type ProductPayload,
  type ProductStatus,
} from '@/services/catalog';
import { isValidGtin, parseDecimal } from '@/services/validation';
import { useOptionLabel } from './shared';

const decimal = (required: boolean) =>
  z.string().refine((v) => {
    const n = parseDecimal(v);
    return n === null ? !required : !Number.isNaN(n) && n >= 0;
  }, required ? 'validation.positiveNumber' : 'validation.number');

const integer = z.string().refine((v) => v.trim() === '' || /^\d+$/.test(v.trim()), 'validation.integer');

const schema = z
  .object({
    name: z.string().trim().min(2, 'validation.min2').max(200),
    sku: z.string().trim().max(60).regex(/^[A-Za-z0-9._\-/]*$/, 'validation.sku'),
    internalCode: z.string().trim().max(60),
    ean: z.string().trim().refine((v) => v === '' || isValidGtin(v), 'validation.ean'),
    brandId: z.string(),
    model: z.string().trim().max(120),
    categoryId: z.string().min(1, 'validation.required'),
    description: z.string().max(5000),
    status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'DISCONTINUED']),
    taxCategoryId: z.string().min(1, 'validation.required'),
    unit: z.string().trim().min(1, 'validation.required').max(10),
    purchasePrice: decimal(false),
    retailPrice: decimal(true).refine((v) => (parseDecimal(v) ?? 0) > 0, 'validation.positiveNumber'),
    discountPrice: decimal(false),
    priceChangeReason: z.string().max(200),
    minStock: integer,
    warrantyMonths: integer,
    trackSerial: z.boolean(),
    color: z.string().max(60),
    widthMm: integer,
    heightMm: integer,
    depthMm: integer,
    weightKg: decimal(false),
  })
  .refine((v) => {
    const d = parseDecimal(v.discountPrice);
    return d === null || d < (parseDecimal(v.retailPrice) ?? 0);
  }, { path: ['discountPrice'], message: 'products:validation.discountLower' });

type FormValues = z.infer<typeof schema>;
type AttrValue = string | boolean;

const empty: FormValues = {
  name: '', sku: '', internalCode: '', ean: '', brandId: '', model: '', categoryId: '', description: '', status: 'ACTIVE',
  taxCategoryId: '', unit: 'kom', purchasePrice: '', retailPrice: '', discountPrice: '', priceChangeReason: '', minStock: '0',
  warrantyMonths: '', trackSerial: true, color: '', widthMm: '', heightMm: '', depthMm: '', weightKg: '',
};

const str = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const intOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t, i18n } = useTranslation('products');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canSeeCost = useCan('products.view_cost');
  const optionLabel = useOptionLabel();

  const existing = useQuery({ queryKey: ['product', id], queryFn: () => api.get<ProductDetail>(`/products/${id}`), enabled: isEdit });
  const categories = useCategories();
  const brands = useAllBrands();
  const taxes = useTaxCategories();

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: empty });
  const { register, handleSubmit, formState, reset, watch, setValue } = form;
  const [attrs, setAttrs] = useState<Record<string, AttrValue>>({});
  const [attrErrors, setAttrErrors] = useState<Record<string, string>>({});

  const categoryId = watch('categoryId');
  const definitions = useCategoryAttributes(categoryId || undefined);

  // Load existing product into the form
  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    reset({
      name: p.name, sku: p.sku, internalCode: str(p.internalCode), ean: str(p.ean), brandId: str(p.brandId), model: str(p.model),
      categoryId: p.categoryId, description: str(p.description), status: p.status, taxCategoryId: p.taxCategoryId, unit: p.unit,
      purchasePrice: str(p.purchasePrice), retailPrice: str(p.retailPrice), discountPrice: str(p.discountPrice), priceChangeReason: '',
      minStock: str(p.minStock), warrantyMonths: str(p.warrantyMonths), trackSerial: p.trackSerial, color: str(p.color),
      widthMm: str(p.widthMm), heightMm: str(p.heightMm), depthMm: str(p.depthMm), weightKg: str(p.weightKg),
    });
    const values: Record<string, AttrValue> = {};
    for (const a of p.attributes) {
      values[a.definitionId] = a.valueBoolean !== null ? a.valueBoolean : a.valueNumber !== null ? String(Number(a.valueNumber)) : (a.valueText ?? '');
    }
    setAttrs(values);
  }, [existing.data, reset]);

  // Defaults for a new product
  useEffect(() => {
    if (isEdit || !taxes.data) return;
    const def = taxes.data.find((x) => x.isDefault && x.isActive) ?? taxes.data[0];
    if (def && !form.getValues('taxCategoryId')) setValue('taxCategoryId', def.id);
  }, [isEdit, taxes.data, setValue, form]);

  const defs = definitions.data ?? [];
  const groupedDefs = useMemo(() => {
    const groups = new Map<string, AttributeDefinition[]>();
    for (const d of defs) {
      const key = d.categoryName ?? '';
      groups.set(key, [...(groups.get(key) ?? []), d]);
    }
    return [...groups.entries()];
  }, [defs]);

  const mutation = useMutation({
    mutationFn: (payload: ProductPayload) => (isEdit ? api.patch<{ id: string }>(`/products/${id}`, payload) : api.post<{ id: string }>('/products', payload)),
    meta: { silent: true },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['product', res.id] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(isEdit ? t('messages.updated') : t('messages.created'));
      navigate(`/products/${res.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.message === 'attributes.invalid' && Array.isArray(e.errors)) {
        const map: Record<string, string> = {};
        for (const err of e.errors as { code: string; error: string }[]) {
          const def = defs.find((d) => d.code === err.code || d.id === err.code);
          if (def) map[def.id] = t(`validation.attribute.${err.error}`);
        }
        setAttrErrors(map);
        toast.error(t('validation.attributesInvalid'));
        return;
      }
      toast.error(apiErrorMessage(e instanceof ApiError ? e.message : 'errors.network'));
    },
  });

  const onSubmit = (v: FormValues) => {
    // Client-side required check for specifications
    const missing: Record<string, string> = {};
    for (const d of defs) {
      const val = attrs[d.id];
      if (d.isRequired && (val === undefined || val === '')) missing[d.id] = t('validation.attribute.required');
      if (d.dataType === 'NUMBER' && typeof val === 'string' && val !== '' && Number.isNaN(parseDecimal(val))) missing[d.id] = t('validation.attribute.notNumber');
    }
    setAttrErrors(missing);
    if (Object.keys(missing).length) {
      toast.error(t('validation.attributesInvalid'));
      return;
    }

    const payload: ProductPayload = {
      name: v.name,
      sku: v.sku || undefined,
      internalCode: v.internalCode || null,
      ean: v.ean || null,
      brandId: v.brandId || null,
      model: v.model || null,
      categoryId: v.categoryId,
      description: v.description || null,
      status: v.status as ProductStatus,
      taxCategoryId: v.taxCategoryId,
      unit: v.unit,
      ...(canSeeCost && { purchasePrice: parseDecimal(v.purchasePrice) ?? 0 }),
      retailPrice: parseDecimal(v.retailPrice)!,
      discountPrice: parseDecimal(v.discountPrice),
      priceChangeReason: v.priceChangeReason || undefined,
      minStock: Number(v.minStock || 0),
      warrantyMonths: intOrNull(v.warrantyMonths),
      trackSerial: v.trackSerial,
      color: v.color || null,
      widthMm: intOrNull(v.widthMm),
      heightMm: intOrNull(v.heightMm),
      depthMm: intOrNull(v.depthMm),
      weightKg: parseDecimal(v.weightKg),
      attributes: defs.map((d) => {
        const val = attrs[d.id];
        if (val === undefined || val === '') return { definitionId: d.id, value: null };
        if (d.dataType === 'NUMBER') return { definitionId: d.id, value: parseDecimal(val as string) };
        return { definitionId: d.id, value: val };
      }),
    };
    mutation.mutate(payload);
  };

  if (isEdit && existing.isLoading) return <PageLoader />;
  if (isEdit && existing.isError) return <EmptyState title={t('common:errors.loadFailed')} />;

  const err = (name: keyof FormValues) => {
    const m = formState.errors[name]?.message;
    return m ? t(m.includes(':') ? m : `common:${m}`) : undefined;
  };
  const activeCategories = categoryOptions(categories.data ?? [], i18n.language);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <PageHeader
        breadcrumb={
          <Link to={isEdit ? `/products/${id}` : '/products'} className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="size-3" /> {isEdit ? existing.data?.name : t('title')}
          </Link>
        }
        title={isEdit ? t('form.editTitle') : t('form.newTitle')}
        description={t('form.subtitle')}
        actions={
          <>
            <Link to={isEdit ? `/products/${id}` : '/products'} className={buttonVariants({ variant: 'secondary' })}>
              {t('common:actions.cancel')}
            </Link>
            <Button type="submit" loading={mutation.isPending}>
              <Save /> {t('common:actions.save')}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title={t('form.sections.basic')} />
            <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('fields.name')} htmlFor="name" required error={err('name')} className="md:col-span-2">
                <Input id="name" aria-invalid={!!formState.errors.name} {...register('name')} />
              </Field>
              <Field label={t('fields.category')} htmlFor="categoryId" required error={err('categoryId')}>
                <Select id="categoryId" aria-invalid={!!formState.errors.categoryId} {...register('categoryId')}>
                  <option value="">{t('form.selectCategory')}</option>
                  {activeCategories.map((o) => (
                    <option key={o.id} value={o.id}>
                      {' '.repeat(o.depth)}
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('fields.brand')} htmlFor="brandId">
                <Select id="brandId" {...register('brandId')}>
                  <option value="">{t('form.noBrand')}</option>
                  {brands.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('fields.model')} htmlFor="model">
                <Input id="model" {...register('model')} />
              </Field>
              <Field label={t('fields.status')} htmlFor="status">
                <Select id="status" {...register('status')}>
                  {(['ACTIVE', 'DRAFT', 'INACTIVE', 'DISCONTINUED'] as const).map((s) => (
                    <option key={s} value={s}>
                      {t(`status.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('fields.description')} htmlFor="description" className="md:col-span-2">
                <Textarea id="description" rows={4} {...register('description')} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('form.sections.specs')} description={categoryId ? t('form.specsHint') : t('form.specsSelectCategory')} />
            <CardBody>
              {!categoryId ? (
                <p className="text-sm text-ink-3">{t('form.specsSelectCategory')}</p>
              ) : defs.length === 0 ? (
                <p className="text-sm text-ink-3">{t('form.noSpecs')}</p>
              ) : (
                <div className="space-y-5">
                  {groupedDefs.map(([group, list]) => (
                    <div key={group}>
                      {groupedDefs.length > 1 && <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-3">{group}</h4>}
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {list.map((d) => {
                          const value = attrs[d.id];
                          const label = (
                            <>
                              {attributeLabel(d, i18n.language)}
                              {d.unit && <span className="font-normal text-ink-3"> ({d.unit})</span>}
                            </>
                          );
                          const set = (v: AttrValue) => setAttrs((s) => ({ ...s, [d.id]: v }));
                          const fid = `attr-${d.id}`;
                          return (
                            <Field key={d.id} label={label} htmlFor={fid} required={d.isRequired} error={attrErrors[d.id]}>
                              {d.dataType === 'BOOLEAN' ? (
                                <Select id={fid} value={value === undefined || value === '' ? '' : String(value)} onChange={(e) => set(e.target.value === '' ? '' : e.target.value === 'true')}>
                                  <option value="">—</option>
                                  <option value="true">{t('common:yes')}</option>
                                  <option value="false">{t('common:no')}</option>
                                </Select>
                              ) : d.dataType === 'SELECT' ? (
                                <Select id={fid} value={String(value ?? '')} onChange={(e) => set(e.target.value)}>
                                  <option value="">—</option>
                                  {(d.options ?? []).map((o) => (
                                    <option key={o} value={o}>
                                      {optionLabel(o)}
                                    </option>
                                  ))}
                                </Select>
                              ) : (
                                <Input id={fid} inputMode={d.dataType === 'NUMBER' ? 'decimal' : undefined} value={String(value ?? '')} onChange={(e) => set(e.target.value)} aria-invalid={!!attrErrors[d.id]} />
                              )}
                            </Field>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('form.sections.physical')} />
            <CardBody className="grid grid-cols-2 gap-4 md:grid-cols-5">
              <Field label={t('fields.color')} htmlFor="color" className="col-span-2 md:col-span-1">
                <Input id="color" {...register('color')} />
              </Field>
              <Field label={t('fields.widthMm')} htmlFor="widthMm" error={err('widthMm')}>
                <Input id="widthMm" inputMode="numeric" {...register('widthMm')} />
              </Field>
              <Field label={t('fields.heightMm')} htmlFor="heightMm" error={err('heightMm')}>
                <Input id="heightMm" inputMode="numeric" {...register('heightMm')} />
              </Field>
              <Field label={t('fields.depthMm')} htmlFor="depthMm" error={err('depthMm')}>
                <Input id="depthMm" inputMode="numeric" {...register('depthMm')} />
              </Field>
              <Field label={t('fields.weightKg')} htmlFor="weightKg" error={err('weightKg')}>
                <Input id="weightKg" inputMode="decimal" {...register('weightKg')} />
              </Field>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('form.sections.codes')} />
            <CardBody className="space-y-4">
              <Field label={t('fields.sku')} htmlFor="sku" error={err('sku')} hint={isEdit ? undefined : t('form.skuHint')}>
                <Input id="sku" className="font-mono" {...register('sku')} />
              </Field>
              <Field label={t('fields.ean')} htmlFor="ean" error={err('ean')} hint={t('form.eanHint')}>
                <Input id="ean" className="font-mono" inputMode="numeric" aria-invalid={!!formState.errors.ean} {...register('ean')} />
              </Field>
              <Field label={t('fields.internalCode')} htmlFor="internalCode">
                <Input id="internalCode" className="font-mono" {...register('internalCode')} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('form.sections.prices')} description={t('form.pricesHint')} />
            <CardBody className="space-y-4">
              {canSeeCost && (
                <Field label={t('fields.purchasePrice')} htmlFor="purchasePrice" error={err('purchasePrice')} hint={t('form.purchaseHint')}>
                  <Input id="purchasePrice" inputMode="decimal" {...register('purchasePrice')} />
                </Field>
              )}
              <Field label={t('fields.retailPrice')} htmlFor="retailPrice" required error={err('retailPrice')}>
                <Input id="retailPrice" inputMode="decimal" aria-invalid={!!formState.errors.retailPrice} {...register('retailPrice')} />
              </Field>
              <Field label={t('fields.discountPrice')} htmlFor="discountPrice" error={err('discountPrice')}>
                <Input id="discountPrice" inputMode="decimal" {...register('discountPrice')} />
              </Field>
              <Field label={t('fields.taxCategory')} htmlFor="taxCategoryId" required error={err('taxCategoryId')}>
                <Select id="taxCategoryId" {...register('taxCategoryId')}>
                  <option value="">—</option>
                  {taxes.data?.filter((x) => x.isActive).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label} · {x.name} ({Number(x.rate)}%)
                    </option>
                  ))}
                </Select>
              </Field>
              {isEdit && (
                <Field label={t('fields.priceChangeReason')} htmlFor="priceChangeReason" hint={t('form.reasonHint')}>
                  <Input id="priceChangeReason" {...register('priceChangeReason')} />
                </Field>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('form.sections.stock')} />
            <CardBody className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label={t('fields.unit')} htmlFor="unit" error={err('unit')}>
                  <Input id="unit" {...register('unit')} />
                </Field>
                <Field label={t('fields.minStock')} htmlFor="minStock" error={err('minStock')}>
                  <Input id="minStock" inputMode="numeric" {...register('minStock')} />
                </Field>
              </div>
              <Field label={t('fields.warrantyMonths')} htmlFor="warrantyMonths" error={err('warrantyMonths')} hint={t('form.warrantyHint')}>
                <Input id="warrantyMonths" inputMode="numeric" {...register('warrantyMonths')} />
              </Field>
              <Checkbox id="trackSerial" label={t('fields.trackSerial')} {...register('trackSerial')} />
              <p className="-mt-2 text-xs text-ink-3">{t('form.trackSerialHint')}</p>
              <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-ink-2">{t('form.stockNote')}</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </form>
  );
}
