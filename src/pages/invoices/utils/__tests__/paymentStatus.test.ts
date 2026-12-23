import { describe, it, expect } from 'vitest';
import type { Invoice } from '@/hooks/useInvoices';
import { getInvoicePaymentStatus } from '../paymentStatus';

const build = (overrides: Partial<Invoice>) =>
  ({
    total: 100000,
    total_payment: 0,
    status_value: 'Hoàn thành',
    purchase_date: '2026-12-20T02:00:00Z',
    customer: null,
    ...overrides,
  }) as Invoice;

describe('getInvoicePaymentStatus', () => {
  it('trả đủ → paid', () => {
    expect(getInvoicePaymentStatus(build({ total_payment: 100000 }))).toBe(
      'paid'
    );
  });

  it('chưa trả hoặc trả một phần → unpaid', () => {
    expect(getInvoicePaymentStatus(build({}))).toBe('unpaid');
    expect(
      getInvoicePaymentStatus(
        build({
          total_payment: 40000,
          customer: { debt: 60000, synced_at: '2026-12-21T00:00:00Z' },
        })
      )
    ).toBe('unpaid');
  });

  it('khách đã hết công nợ sau ngày bán → paid', () => {
    expect(
      getInvoicePaymentStatus(
        build({ customer: { debt: 0, synced_at: '2026-12-21T00:00:00Z' } })
      )
    ).toBe('paid');
  });

  it('công nợ 0 nhưng sync trước ngày bán → vẫn unpaid', () => {
    expect(
      getInvoicePaymentStatus(
        build({ customer: { debt: 0, synced_at: '2026-12-19T00:00:00Z' } })
      )
    ).toBe('unpaid');
  });

  it('đã hủy → null', () => {
    expect(getInvoicePaymentStatus(build({ status_value: 'Đã hủy' }))).toBe(
      null
    );
  });
});
