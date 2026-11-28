import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { normaliseCustomer } from './customers.service';

describe('normaliseCustomer', () => {
  it('requires first and last name for individuals and strips company identifiers', () => {
    expect(() => normaliseCustomer({ type: 'INDIVIDUAL', firstName: 'Petar' })).toThrow(BadRequestException);
    const c = normaliseCustomer({ type: 'INDIVIDUAL', firstName: ' Petar ', lastName: 'Petrović', pib: '100000008', email: ' PETAR@Mail.rs ' });
    expect(c.firstName).toBe('Petar');
    expect(c.pib).toBeNull();
    expect(c.email).toBe('petar@mail.rs');
  });

  it('requires company name and a valid PIB for businesses', () => {
    expect(() => normaliseCustomer({ type: 'BUSINESS', companyName: 'Firma doo' })).toThrow('customers.pibRequired');
    expect(() => normaliseCustomer({ type: 'BUSINESS', companyName: 'Firma doo', pib: '100000009' })).toThrow('validation.pibChecksum');
    expect(normaliseCustomer({ type: 'BUSINESS', companyName: 'Firma doo', pib: '100000008' }).pib).toBe('100000008');
  });

  it('turns empty strings into null', () => {
    expect(normaliseCustomer({ type: 'INDIVIDUAL', firstName: 'A', lastName: 'B', phone: '  ' }).phone).toBeNull();
  });
});
