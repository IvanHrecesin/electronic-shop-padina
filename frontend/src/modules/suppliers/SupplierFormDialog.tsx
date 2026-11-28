import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/form';
import { api } from '@/services/api';
import type { Supplier } from '@/services/inventory';
import { isValidPib } from '@/services/validation';

const FIELDS = ['name', 'pib', 'registrationNumber', 'contactPerson', 'phone', 'email', 'address', 'city', 'bankAccount', 'paymentTermsDays'] as const;
type Form = Record<(typeof FIELDS)[number] | 'notes', string> & { isActive: boolean };

const toForm = (s?: Supplier | null): Form => ({
  name: s?.name ?? '',
  pib: s?.pib ?? '',
  registrationNumber: s?.registrationNumber ?? '',
  contactPerson: s?.contactPerson ?? '',
  phone: s?.phone ?? '',
  email: s?.email ?? '',
  address: s?.address ?? '',
  city: s?.city ?? '',
  bankAccount: s?.bankAccount ?? '',
  paymentTermsDays: s?.paymentTermsDays?.toString() ?? '',
  notes: s?.notes ?? '',
  isActive: s?.isActive ?? true,
});

export function validateSupplier(f: Form) {
  const e: Partial<Record<keyof Form, string>> = {};
  if (f.name.trim().length < 2) e.name = 'common:validation.min2';
  if (f.pib && !isValidPib(f.pib.trim())) e.pib = 'customers:validation.pib';
  if (f.registrationNumber && !/^\d{8}$/.test(f.registrationNumber.trim())) e.registrationNumber = 'customers:validation.registrationNumber';
  if (f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'common:validation.email';
  if (f.bankAccount && !/^\d{3}-?\d{1,13}-?\d{2}$/.test(f.bankAccount.trim())) e.bankAccount = 'suppliers:validation.bankAccount';
  if (f.paymentTermsDays && !/^\d{1,3}$/.test(f.paymentTermsDays.trim())) e.paymentTermsDays = 'common:validation.integer';
  return e;
}

export function SupplierFormDialog({ open, onOpenChange, supplier, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; supplier?: Supplier | null; onSaved?: (s: Supplier) => void }) {
  const { t } = useTranslation('suppliers');
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(toForm(supplier));
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setForm(toForm(supplier));
      setTouched(false);
    }
  }, [open, supplier]);
  const errors = validateSupplier(form);
  const err = (k: keyof Form) => (touched && errors[k] ? t(errors[k]!) : undefined);

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { isActive: form.isActive, notes: form.notes.trim() || null };
      for (const k of FIELDS) body[k] = form[k].trim() || null;
      body.paymentTermsDays = form.paymentTermsDays.trim() ? Number(form.paymentTermsDays) : null;
      return supplier ? api.patch<Supplier>(`/suppliers/${supplier.id}`, body) : api.post<Supplier>('/suppliers', body);
    },
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ['suppliers'] });
      void qc.invalidateQueries({ queryKey: ['supplier', s.id] });
      toast.success(t('messages.saved'));
      onOpenChange(false);
      onSaved?.(s);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={supplier ? t('form.editTitle') : t('form.newTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t('common:actions.cancel')}</Button>
          <Button loading={save.isPending} onClick={() => { setTouched(true); if (!Object.keys(errors).length) save.mutate(); }}>{t('common:actions.save')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((k) => (
          <Field key={k} label={t(`fields.${k}`)} htmlFor={`s-${k}`} required={k === 'name'} error={err(k)} className={k === 'name' || k === 'address' ? 'sm:col-span-2' : ''}>
            <Input id={`s-${k}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-invalid={!!err(k)} inputMode={k === 'pib' || k === 'registrationNumber' || k === 'paymentTermsDays' ? 'numeric' : undefined} />
          </Field>
        ))}
        <Field label={t('fields.notes')} htmlFor="s-notes" className="sm:col-span-2"><Textarea id="s-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <Checkbox id="s-active" label={t('fields.isActive')} checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
      </div>
    </Dialog>
  );
}
