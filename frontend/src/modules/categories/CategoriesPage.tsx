import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ChevronRight, FolderPlus, ImagePlus, ListPlus, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Badge, EmptyState, PageHeader, Skeleton, Table, Td, Th } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useCan } from '@/hooks/useAuth';
import { api } from '@/services/api';
import {
  attributeLabel,
  categoryName,
  categoryOptions,
  useAllBrands,
  useCategories,
  useCategoryAttributes,
  type AttributeDataType,
  type AttributeDefinition,
  type Category,
} from '@/services/catalog';
import { useOptionLabel } from '../products/shared';

interface CategoryForm {
  name: string;
  nameEn: string;
  parentId: string;
  description: string;
  sortOrder: string;
}

const emptyAttr = { code: '', labelSr: '', labelEn: '', dataType: 'TEXT' as AttributeDataType, unit: '', options: '', isRequired: false, isFilterable: false, sortOrder: '0' };

export function CategoriesPage() {
  const { t, i18n } = useTranslation('products');
  const qc = useQueryClient();
  const canManage = useCan('categories.manage');
  const [showArchived, setShowArchived] = useState(false);
  const { data: categories, isLoading } = useCategories(showArchived);
  const brands = useAllBrands();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [form, setForm] = useState<CategoryForm>({ name: '', nameEn: '', parentId: '', description: '', sortOrder: '0' });
  const [attrEditing, setAttrEditing] = useState<AttributeDefinition | 'new' | null>(null);
  const [attrForm, setAttrForm] = useState(emptyAttr);
  const [deleteAttr, setDeleteAttr] = useState<AttributeDefinition | null>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const optionLabel = useOptionLabel();

  const selected = categories?.find((c) => c.id === selectedId) ?? null;
  const attributes = useCategoryAttributes(selected?.id);
  const options = useMemo(() => categoryOptions(categories ?? [], i18n.language), [categories, i18n.language]);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['categories'] });
    void qc.invalidateQueries({ queryKey: ['brands'] });
  };

  const save = useMutation({
    mutationFn: (payload: object) => (editing === 'new' ? api.post<Category>('/categories', payload) : api.patch<Category>(`/categories/${(editing as Category).id}`, payload)),
    onSuccess: (c) => {
      invalidate();
      setEditing(null);
      setSelectedId(c.id);
      toast.success(t('categories.saved'));
    },
  });
  const archive = useMutation({
    mutationFn: (c: Category) => api.post(`/categories/${c.id}/${c.isActive ? 'archive' : 'restore'}`),
    onSuccess: () => {
      invalidate();
      toast.success(t('categories.saved'));
    },
  });
  const uploadImage = useMutation({
    mutationFn: (file: File) => api.upload(`/categories/${selected!.id}/image`, file),
    onSuccess: invalidate,
  });
  const assignBrands = useMutation({
    mutationFn: (brandIds: string[]) => api.put(`/categories/${selected!.id}/brands`, { brandIds }),
    onSuccess: invalidate,
  });
  const saveAttr = useMutation({
    mutationFn: (payload: object) =>
      attrEditing === 'new' ? api.post(`/categories/${selected!.id}/attributes`, payload) : api.patch(`/attributes/${(attrEditing as AttributeDefinition).id}`, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['categories'] });
      setAttrEditing(null);
      toast.success(t('attributes.saved'));
    },
  });
  const removeAttr = useMutation({
    mutationFn: (a: AttributeDefinition) => api.delete(`/attributes/${a.id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['categories'] }),
    onSettled: () => setDeleteAttr(null),
  });

  const openForm = (c: Category | 'new', parentId?: string) => {
    setEditing(c);
    setForm(
      c === 'new'
        ? { name: '', nameEn: '', parentId: parentId ?? '', description: '', sortOrder: '0' }
        : { name: c.name, nameEn: c.nameEn ?? '', parentId: c.parentId ?? '', description: c.description ?? '', sortOrder: String(c.sortOrder) },
    );
  };
  const openAttr = (a: AttributeDefinition | 'new') => {
    setAttrEditing(a);
    setAttrForm(
      a === 'new'
        ? emptyAttr
        : { code: a.code, labelSr: a.labelSr, labelEn: a.labelEn, dataType: a.dataType, unit: a.unit ?? '', options: (a.options ?? []).join(', '), isRequired: a.isRequired, isFilterable: a.isFilterable, sortOrder: String(a.sortOrder) },
    );
  };

  const children = (parentId: string | null) => (categories ?? []).filter((c) => c.parentId === parentId);
  const Node = ({ c, depth }: { c: Category; depth: number }) => (
    <>
      <button
        type="button"
        onClick={() => setSelectedId(c.id)}
        className={cn(
          'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
          selectedId === c.id ? 'bg-brand-50 text-brand-700' : 'hover:bg-canvas',
          !c.isActive && 'opacity-60',
        )}
        style={{ paddingLeft: 12 + depth * 18 }}
      >
        <ChevronRight className={cn('size-3.5 shrink-0 text-ink-3', children(c.id).length === 0 && 'invisible')} />
        <span className="flex-1 truncate font-medium">{categoryName(c, i18n.language)}</span>
        {!c.isActive && <Badge tone="warning">{t('categories.archived')}</Badge>}
        <span className="tabular text-xs text-ink-3">{c._count.products}</span>
      </button>
      {children(c.id).map((ch) => (
        <Node key={ch.id} c={ch} depth={depth + 1} />
      ))}
    </>
  );

  const roots = (categories ?? []).filter((c) => !c.parentId || !categories?.some((x) => x.id === c.parentId));
  const ownAttrs = (attributes.data ?? []).filter((a) => !a.inherited);
  const inheritedAttrs = (attributes.data ?? []).filter((a) => a.inherited);

  return (
    <>
      <PageHeader
        title={t('categories.title')}
        description={t('categories.subtitle')}
        actions={
          canManage && (
            <Button onClick={() => openForm('new')}>
              <FolderPlus /> {t('categories.new')}
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
        <Card className="self-start">
          <CardHeader title={t('categories.tree')} actions={<Checkbox id="arch" label={t('categories.showArchived')} checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />} />
          <div className="max-h-[70vh] overflow-y-auto p-2">
            {isLoading ? (
              <div className="space-y-2 p-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
            ) : roots.length === 0 ? (
              <EmptyState title={t('categories.empty')} />
            ) : (
              roots.map((c) => <Node key={c.id} c={c} depth={0} />)
            )}
          </div>
        </Card>

        {!selected ? (
          <Card>
            <EmptyState title={t('categories.selectTitle')} description={t('categories.selectText')} />
          </Card>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader
                title={categoryName(selected, i18n.language)}
                description={selected.description ?? t('categories.productCount', { count: selected._count.products })}
                actions={
                  canManage && (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => openForm('new', selected.id)}>
                        <FolderPlus /> {t('categories.addSub')}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => imageRef.current?.click()} loading={uploadImage.isPending}>
                        <ImagePlus /> {t('categories.image')}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => openForm(selected)}>
                        <Pencil /> {t('common:actions.edit')}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => archive.mutate(selected)} loading={archive.isPending}>
                        {selected.isActive ? <Archive /> : <ArchiveRestore />} {selected.isActive ? t('common:actions.archive') : t('common:actions.restore')}
                      </Button>
                      <input ref={imageRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage.mutate(f); e.target.value = ''; }} />
                    </>
                  )
                }
              />
              <CardBody className="flex flex-wrap items-start gap-5">
                {selected.imageUrl && <img src={selected.imageUrl} alt="" className="size-24 rounded-lg border border-line object-contain" />}
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-3">{t('categories.brands')}</h4>
                  <p className="mt-1 text-xs text-ink-3">{t('categories.brandsHint')}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {brands.data?.map((b) => {
                      const on = selected.brands.some((x) => x.id === b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          disabled={!canManage || assignBrands.isPending}
                          aria-pressed={on}
                          onClick={() => assignBrands.mutate(on ? selected.brands.filter((x) => x.id !== b.id).map((x) => x.id) : [...selected.brands.map((x) => x.id), b.id])}
                          className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-2 hover:border-brand-500', !canManage && 'cursor-default')}
                        >
                          {b.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title={t('attributes.title')}
                description={t('attributes.subtitle')}
                actions={
                  canManage && (
                    <Button size="sm" onClick={() => openAttr('new')}>
                      <ListPlus /> {t('attributes.new')}
                    </Button>
                  )
                }
              />
              {attributes.isLoading ? (
                <div className="p-4"><Skeleton className="h-24" /></div>
              ) : !attributes.data?.length ? (
                <EmptyState title={t('attributes.empty')} description={t('attributes.emptyText')} />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>{t('attributes.label')}</Th>
                      <Th>{t('attributes.code')}</Th>
                      <Th>{t('attributes.type')}</Th>
                      <Th>{t('attributes.unit')}</Th>
                      <Th>{t('attributes.flags')}</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {[...inheritedAttrs, ...ownAttrs].map((a) => (
                      <tr key={a.id} className={a.inherited ? 'bg-canvas/40' : ''}>
                        <Td>
                          <div className="font-medium">{attributeLabel(a, i18n.language)}</div>
                          {a.dataType === 'SELECT' && <div className="max-w-xs truncate text-xs text-ink-3">{(a.options ?? []).map(optionLabel).join(', ')}</div>}
                        </Td>
                        <Td className="font-mono text-xs">{a.code}</Td>
                        <Td>{t(`attributes.types.${a.dataType}`)}</Td>
                        <Td>{a.unit ?? '—'}</Td>
                        <Td>
                          <div className="flex flex-wrap gap-1">
                            {a.inherited && <Badge>{t('attributes.inheritedFrom', { name: a.categoryName })}</Badge>}
                            {a.isRequired && <Badge tone="brand">{t('attributes.required')}</Badge>}
                            {a.isFilterable && <Badge>{t('attributes.filterable')}</Badge>}
                          </div>
                        </Td>
                        <Td className="text-right whitespace-nowrap">
                          {canManage && !a.inherited && (
                            <>
                              <Button variant="ghost" size="icon" onClick={() => openAttr(a)} aria-label={t('common:actions.edit')}><Pencil /></Button>
                              <Button variant="ghost" size="icon" onClick={() => setDeleteAttr(a)} aria-label={t('common:actions.delete')}><Trash2 /></Button>
                            </>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>
        )}
      </div>

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === 'new' ? t('categories.new') : t('categories.edit')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t('common:actions.cancel')}</Button>
            <Button
              loading={save.isPending}
              disabled={form.name.trim().length < 2}
              onClick={() =>
                save.mutate({
                  name: form.name.trim(),
                  nameEn: form.nameEn.trim() || null,
                  parentId: form.parentId || null,
                  description: form.description.trim() || null,
                  sortOrder: Number(form.sortOrder) || 0,
                })
              }
            >
              {t('common:actions.save')}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('categories.nameSr')} htmlFor="cname" required>
            <Input id="cname" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t('categories.nameEn')} htmlFor="cnameen">
            <Input id="cnameen" value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
          </Field>
          <Field label={t('categories.parent')} htmlFor="cparent">
            <Select id="cparent" value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
              <option value="">{t('categories.noParent')}</option>
              {(editing && editing !== 'new' ? categoryOptions(categories ?? [], i18n.language, editing.id) : options).map((o) => (
                <option key={o.id} value={o.id}>{' '.repeat(o.depth)}{o.label}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('categories.sortOrder')} htmlFor="csort">
            <Input id="csort" inputMode="numeric" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
          </Field>
          <Field label={t('fields.description')} htmlFor="cdesc" className="sm:col-span-2">
            <Textarea id="cdesc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={attrEditing !== null}
        onOpenChange={(o) => !o && setAttrEditing(null)}
        title={attrEditing === 'new' ? t('attributes.new') : t('attributes.edit')}
        description={selected ? categoryName(selected, i18n.language) : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAttrEditing(null)}>{t('common:actions.cancel')}</Button>
            <Button
              loading={saveAttr.isPending}
              disabled={!/^[a-z][a-z0-9_]{1,49}$/.test(attrForm.code) || !attrForm.labelSr.trim() || !attrForm.labelEn.trim()}
              onClick={() =>
                saveAttr.mutate({
                  code: attrForm.code,
                  labelSr: attrForm.labelSr.trim(),
                  labelEn: attrForm.labelEn.trim(),
                  dataType: attrForm.dataType,
                  unit: attrForm.unit.trim() || null,
                  options: attrForm.dataType === 'SELECT' ? attrForm.options.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
                  isRequired: attrForm.isRequired,
                  isFilterable: attrForm.isFilterable,
                  sortOrder: Number(attrForm.sortOrder) || 0,
                })
              }
            >
              {t('common:actions.save')}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('attributes.labelSr')} htmlFor="alsr" required>
            <Input id="alsr" value={attrForm.labelSr} onChange={(e) => setAttrForm({ ...attrForm, labelSr: e.target.value })} />
          </Field>
          <Field label={t('attributes.labelEn')} htmlFor="alen" required>
            <Input id="alen" value={attrForm.labelEn} onChange={(e) => setAttrForm({ ...attrForm, labelEn: e.target.value })} />
          </Field>
          <Field label={t('attributes.code')} htmlFor="acode" required hint={t('attributes.codeHint')}>
            <Input id="acode" className="font-mono" value={attrForm.code} onChange={(e) => setAttrForm({ ...attrForm, code: e.target.value.toLowerCase() })} />
          </Field>
          <Field label={t('attributes.type')} htmlFor="atype">
            <Select id="atype" value={attrForm.dataType} onChange={(e) => setAttrForm({ ...attrForm, dataType: e.target.value as AttributeDataType })}>
              {(['TEXT', 'NUMBER', 'BOOLEAN', 'SELECT'] as const).map((x) => <option key={x} value={x}>{t(`attributes.types.${x}`)}</option>)}
            </Select>
          </Field>
          <Field label={t('attributes.unit')} htmlFor="aunit">
            <Input id="aunit" value={attrForm.unit} onChange={(e) => setAttrForm({ ...attrForm, unit: e.target.value })} />
          </Field>
          <Field label={t('categories.sortOrder')} htmlFor="asort">
            <Input id="asort" inputMode="numeric" value={attrForm.sortOrder} onChange={(e) => setAttrForm({ ...attrForm, sortOrder: e.target.value })} />
          </Field>
          {attrForm.dataType === 'SELECT' && (
            <Field label={t('attributes.options')} htmlFor="aopts" hint={t('attributes.optionsHint')} className="sm:col-span-2">
              <Input id="aopts" value={attrForm.options} onChange={(e) => setAttrForm({ ...attrForm, options: e.target.value })} />
            </Field>
          )}
          <div className="flex gap-6 sm:col-span-2">
            <Checkbox id="areq" label={t('attributes.required')} checked={attrForm.isRequired} onChange={(e) => setAttrForm({ ...attrForm, isRequired: e.target.checked })} />
            <Checkbox id="afil" label={t('attributes.filterable')} checked={attrForm.isFilterable} onChange={(e) => setAttrForm({ ...attrForm, isFilterable: e.target.checked })} />
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteAttr}
        onOpenChange={(o) => !o && setDeleteAttr(null)}
        title={t('attributes.deleteTitle')}
        message={t('attributes.deleteText', { name: deleteAttr ? attributeLabel(deleteAttr, i18n.language) : '' })}
        confirmLabel={t('common:actions.delete')}
        onConfirm={() => deleteAttr && removeAttr.mutate(deleteAttr)}
        loading={removeAttr.isPending}
      />
    </>
  );
}
