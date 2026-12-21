/**
 * InvoicesList Tests
 * Nút "Gửi Zalo" trên từng dòng: gọi share 1 lần, khóa sau khi gửi,
 * lỗi thì cho bấm lại, mỗi dòng độc lập.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { InvoicesList } from '../InvoicesList';
import { renderWithProviders } from '@/test/utils';
import type { Invoice } from '@/hooks/useInvoices';

const mockShareInvoiceZalo = vi.fn();

vi.mock('../hooks/useShareInvoiceZalo', () => ({
  useShareInvoiceZalo: () => ({
    shareInvoiceZalo: mockShareInvoiceZalo,
    isSharing: false,
    errorMessage: null,
  }),
}));

vi.mock('../hooks/usePrintInvoice', () => ({
  usePrintInvoice: () => ({
    printInvoice: vi.fn(),
    isLoading: false,
    error: null,
  }),
}));

const invoices = [
  {
    id: 1,
    kiotviet_id: 1001,
    code: 'HD000001',
    purchase_date: '2026-12-20T02:00:00Z',
    customer_name: 'Khách A',
    total: 100000,
    status_value: 'Hoàn thành',
    sold_by_name: 'NV',
  },
  {
    id: 2,
    kiotviet_id: 1002,
    code: 'HD000002',
    purchase_date: '2026-12-20T03:00:00Z',
    customer_name: 'Khách B',
    total: 200000,
    status_value: 'Hoàn thành',
    sold_by_name: 'NV',
  },
] as unknown as Invoice[];

vi.mock('@/hooks/useInvoices', () => ({
  useInvoices: () => ({ data: invoices, isLoading: false }),
}));

const rowOf = (code: string) => screen.getByText(code).closest('tr')!;
const shareButtonIn = (code: string) =>
  within(rowOf(code)).getByRole('button', { name: /gửi zalo|đã gửi/i });

describe('InvoicesList — nút Gửi Zalo', () => {
  beforeEach(() => {
    mockShareInvoiceZalo.mockReset();
  });

  it('bấm gửi → gọi share với kiotviet_id, nút chuyển "Đã gửi" và bị khóa', async () => {
    mockShareInvoiceZalo.mockResolvedValue({ channel: 'zalo' });
    renderWithProviders(<InvoicesList />);

    fireEvent.click(shareButtonIn('HD000001'));

    await waitFor(() =>
      expect(shareButtonIn('HD000001')).toHaveTextContent('Đã gửi')
    );
    expect(mockShareInvoiceZalo).toHaveBeenCalledTimes(1);
    expect(mockShareInvoiceZalo).toHaveBeenCalledWith(1001);
    expect(shareButtonIn('HD000001')).toBeDisabled();

    // Bấm lại không gửi thêm
    fireEvent.click(shareButtonIn('HD000001'));
    expect(mockShareInvoiceZalo).toHaveBeenCalledTimes(1);
  });

  it('gửi một dòng không khóa nút của dòng khác', async () => {
    mockShareInvoiceZalo.mockResolvedValue({ channel: 'zalo' });
    renderWithProviders(<InvoicesList />);

    fireEvent.click(shareButtonIn('HD000001'));
    await waitFor(() =>
      expect(shareButtonIn('HD000001')).toBeDisabled()
    );
    expect(shareButtonIn('HD000002')).toBeEnabled();
    expect(shareButtonIn('HD000002')).toHaveTextContent('Gửi Zalo');
  });

  it('gửi lỗi → nút bật lại để bấm lại được', async () => {
    mockShareInvoiceZalo
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ channel: 'zalo' });
    renderWithProviders(<InvoicesList />);

    fireEvent.click(shareButtonIn('HD000001'));
    await waitFor(() => expect(shareButtonIn('HD000001')).toBeEnabled());
    expect(shareButtonIn('HD000001')).toHaveTextContent('Gửi Zalo');

    fireEvent.click(shareButtonIn('HD000001'));
    await waitFor(() =>
      expect(shareButtonIn('HD000001')).toHaveTextContent('Đã gửi')
    );
    expect(mockShareInvoiceZalo).toHaveBeenCalledTimes(2);
  });
});
