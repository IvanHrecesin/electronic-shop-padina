import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/form';
import { cn } from '@/components/ui/utils';
import { api } from '@/services/api';
import type { Customer, CustomerPayload, CustomerType } from '@/services/customers';
import { isValidPib } from '@/services/validation';

type Form = Record<Exclude<keyof CustomerPayload, 'type' | 'marketingConsent'>, string> & { type: CustomerType; marketingConsent: boolean };

const toForm = (c?: Customer | null): Form => ({
  type: c?.type ?? 'INDIVIDUAL',
  firstName: c?.firstName ?? '',
  lastName: c?.lastName ?? '',
  companyName: c?.companyName ?? '',
  pib: c?.pib ?? '',
  registrationNumber: c?.registrationNumber ?? '',
  address: c?.address ?? '',
  city: c?.city ?? '',
  postalCode: c?.postalCode ?? '',
  phone: c?.phone ?? '',
  email: c?.email ?? '',
  notes: c?.notes ?? '',
  marketingConsent: c?.marketingConsent ?? false,
});

/** Client-side validation mirroring the API rules; returns i18n keys per field. */
export function validateCustomer(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (f.type === 'INDIVIDUAL') {
    if (!f.firstName.trim()) e.firstName = 'common:validation.required';
    if (!f.lastName.trim()) e.lastName = 'common:validation.required';
  } else {
    if (!f.companyName.trim()) e.companyName = 'common:validation.required';
    if (!f.pib.trim()) e.pib = 'common:validation.required';
    else if (!isValidPib(f.pib.trim())) e.pib = 'customers:validation.pib';
    if (f.registrationNumber && !/^\d{8}$/.test(f.registrationNumber.trim())) e.registrationNumber = 'customers:validation.registrationNumber';
  }
  if (f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'common:validation.email';
  if (f.phone && !/^[+\d][\d\s/-]{5,24}$/.test(f.phone.trim())) e.phone = 'customers:validation.phone';
  return e;
}

export function CustomerFormDialog({ open, onOpenChange, customer, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; customer?: Customer | null; onSaved?: (c: Customer) => void }) {
  const { t } = useTranslation('customers');
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(toForm(customer));
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setForm(toForm(customer));
      setTouched(false);
    }
  }, [open, customer]);

  const errors = validateCustomer(form);
  const err = (k: keyof Form) => (touched && errors[k] ? t(errors[k]!) : undefined);

  const save = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v]));
      return customer ? api.patch<Customer>(`/customers/${customer.id}`, body) : api.post<Customer>('/customers', body);
    },
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ['customers'] });
      void qc.invalidateQueries({ queryKey: ['customer', c.id] });
      toast.success(customer ? t('messages.updated') : t('messages.created'));
      onOpenChange(false);
      onSaved?.(c);
    },
  });

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const submit = () => {
    setTouched(true);
    if (Object.keys(errors).length === 0) save.mutate();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={customer ? t('form.editTitle') : t('form.newTitle')}
      description={t('form.privacy')}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} loading={save.isPending}>{t('common:actions.save')}</Button>
        </>
      }
    >
      <div role="radiogroup" aria-label={t('fields.type')} className="mb-5 grid grid-cols-2 gap-3">
        {(['INDIVIDUAL', 'BUSINESS'] as const).map((type) => {
          const Icon = type === 'INDIVIDUAL' ? User : Building2;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={form.type === type}
              onClick={() => setForm({ ...form, type })}
              className={cn('flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors', form.type === type ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/20' : 'border-line hover:bg-canvas')}
            >
              <Icon className={cn('size-5', form.type === type ? 'text-brand-600' : 'text-ink-3')} />
              <span className="font-medium">{t(`type.${type}`)}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {form.type === 'INDIVIDUAL' ? (
          <>
            <Field label={t('fields.firstName')} htmlFor="c-fn" required error={err('firstName')}><Input id="c-fn" value={form.firstName} onChange={set('firstName')} aria-invalid={!!err('firstName')} /></Field>
            <Field label={t('fields.lastName')} htmlFor="c-ln" required error={err('lastName')}><Input id="c-ln" value={form.lastName} onChange={set('lastName')} aria-invalid={!!err('lastName')} /></Field>
          </>
        ) : (
          <>
            <Field label={t('fields.companyName')} htmlFor="c-cn" required error={err('companyName')} className="sm:col-span-2"><Input id="c-cn" value={form.companyName} onChange={set('companyName')} aria-invalid={!!err('companyName')} /></Field>
            <Field label={t('fields.pib')} htmlFor="c-pib" required error={err('pib')}><Input id="c-pib" inputMode="numeric" maxLength={9} value={form.pib} onChange={set('pib')} aria-invalid={!!err('pib')} /></Field>
            <Field label={t('fields.registrationNumber')} htmlFor="c-mb" error={err('registrationNumber')}><Input id="c-mb" inputMode="numeric" maxLength={8} value={form.registrationNumber} onChange={set('registrationNumber')} /></Field>
            <Field label={t('fields.contactPerson')} htmlFor="c-fn2"><Input id="c-fn2" value={form.firstName} onChange={set('firstName')} /></Field>
            <Field label={t('fields.contactLastName')} htmlFor="c-ln2"><Input id="c-ln2" value={form.lastName} onChange={set('lastName')} /></Field>
          </>
        )}
        <Field label={t('fields.phone')} htmlFor="c-ph" error={err('phone')}><Input id="c-ph" type="tel" value={form.phone} onChange={set('phone')} aria-invalid={!!err('phone')} /></Field>
        <Field label={t('fields.email')} htmlFor="c-em" error={err('email')}><Input id="c-em" type="email" value={form.email} onChange={set('email')} aria-invalid={!!err('email')} /></Field>
        <Field label={t('fields.address')} htmlFor="c-ad" className="sm:col-span-2" hint={t('form.addressHint')}><Input id="c-ad" value={form.address} onChange={set('address')} /></Field>
        <Field label={t('fields.city')} htmlFor="c-ci"><Input id="c-ci" value={form.city} onChange={set('city')} /></Field>
        <Field label={t('fields.postalCode')} htmlFor="c-pc"><Input id="c-pc" value={form.postalCode} onChange={set('postalCode')} /></Field>
        <Field label={t('fields.notes')} htmlFor="c-no" className="sm:col-span-2"><Textarea id="c-no" value={form.notes} onChange={set('notes')} /></Field>
        <Checkbox id="c-mc" className="sm:col-span-2" label={t('fields.marketingConsent')} checked={form.marketingConsent} onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} />
      </div>
    </Dialog>
  );
}
