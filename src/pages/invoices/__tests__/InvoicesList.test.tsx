/**
 * InvoicesList Tests
 * Chi tiết hóa đơn, nhãn đã trả / chưa trả, và hộp thoại "Xem phiếu":
 * xem trước rồi mới gửi Zalo / in; gửi 1 lần thì khóa, lỗi thì cho bấm lại.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InvoicesList } from '../InvoicesList';
import { renderWithProviders } from '@/test/utils';
import type { Invoice } from '@/hooks/useInvoices';

const mockShareInvoiceZalo = vi.fn();
const mockUseReceiptPreview = vi.fn();
const mockUseInvoices = vi.fn();
const mockUseInvoiceDetails = vi.fn();

vi.mock('../hooks/useShareInvoiceZalo', () => ({
  useShareInvoiceZalo: () => ({
    shareInvoiceZalo: mockShareInvoiceZalo,
    isSharing: false,
    errorMessage: null,
  }),
}));

vi.mock('../hooks/useReceiptPreview', () => ({
  useReceiptPreview: (id: number | null, kind: string) =>
    mockUseReceiptPreview(id, kind),
}));

const mockCopyReceiptImage = vi.fn();

vi.mock('../utils/copyReceiptImage', () => ({
  copyReceiptImage: (html: string, fileName: string) =>
    mockCopyReceiptImage(html, fileName),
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
  useInvoices: () => mockUseInvoices(),
}));

vi.mock('../hooks/useInvoiceDetails', () => ({
  useInvoiceDetails: (id: number | null) => mockUseInvoiceDetails(id),
}));

beforeEach(() => {
  mockUseReceiptPreview.mockReset();
  mockUseReceiptPreview.mockImplementation((_id, kind) => ({
    data: `<p>phieu ${kind}</p>`,
    isFetching: false,
    error: null,
  }));
  mockUseInvoices.mockReturnValue({ data: invoices, isLoading: false });
  mockUseInvoiceDetails.mockReturnValue({ data: [], isLoading: false });
});

const rowOf = (code: string) => screen.getByText(code).closest('tr')!;
const openReceipt = (code: string) =>
  fireEvent.click(
    within(rowOf(code)).getByRole('button', { name: 'Xem phiếu' })
  );
const shareButton = () =>
  within(screen.getByRole('dialog')).getByRole('button', {
    name: /gửi zalo|đã gửi/i,
  });

describe('InvoicesList — chi tiết hóa đơn', () => {
  it('bấm mã hóa đơn → hiện mặt hàng, giảm giá và nhãn chưa trả', () => {
    mockUseInvoices.mockReturnValue({
      data: [{ ...invoices[0], total_payment: 40000 }],
      isLoading: false,
    });
    mockUseInvoiceDetails.mockReturnValue({
      data: [
        {
          id: 9,
          product_code: 'SP01',
          product_name: 'Gạo ST25',
          quantity: 2.5,
          price: 42000,
          discount: 2000,
          sub_total: 100000,
          note: null,
        },
      ],
      isLoading: false,
    });
    renderWithProviders(<InvoicesList />);

    fireEvent.click(screen.getByRole('button', { name: 'HD000001' }));

    const dialog = within(screen.getByRole('dialog'));
    expect(mockUseInvoiceDetails).toHaveBeenLastCalledWith(1);
    expect(dialog.getByText('Gạo ST25')).toBeInTheDocument();
    expect(dialog.getByText('2,5')).toBeInTheDocument();
    expect(dialog.getByText(/Giảm 2\.000/)).toBeInTheDocument();
    // Chỉ báo có/không, không hiện số tiền còn nợ
    expect(dialog.getByText('Chưa trả')).toBeInTheDocument();
    expect(dialog.queryByText(/60\.000/)).not.toBeInTheDocument();
  });

  it('danh sách hiện nhãn đã trả / chưa trả theo từng dòng', () => {
    mockUseInvoices.mockReturnValue({
      data: [
        { ...invoices[0], total_payment: 100000 },
        { ...invoices[1], total_payment: 0 },
      ],
      isLoading: false,
    });
    renderWithProviders(<InvoicesList />);

    expect(within(rowOf('HD000001')).getByText('Đã trả')).toBeInTheDocument();
    expect(within(rowOf('HD000002')).getByText('Chưa trả')).toBeInTheDocument();
  });

  it('lỗi tải chi tiết → báo lỗi và cho thử lại', () => {
    const refetch = vi.fn();
    mockUseInvoiceDetails.mockReturnValue({ isError: true, refetch });
    renderWithProviders(<InvoicesList />);

    fireEvent.click(screen.getByText('Khách A'));
    expect(
      screen.getByText('Không tải được chi tiết hóa đơn')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('InvoicesList — lỗi tải', () => {
  it('lỗi tải danh sách → báo lỗi thay vì "Chưa có hóa đơn nào"', () => {
    const refetch = vi.fn();
    mockUseInvoices.mockReturnValue({ isError: true, refetch });
    renderWithProviders(<InvoicesList />);

    expect(
      screen.getByText('Không tải được danh sách hóa đơn')
    ).toBeInTheDocument();
    expect(screen.queryByText('Chưa có hóa đơn nào')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('InvoicesList — Xem phiếu', () => {
  beforeEach(() => {
    mockShareInvoiceZalo.mockReset();
  });

  it('mở phiếu chỉ xem trước mẫu Zalo, chưa gửi gì', () => {
    renderWithProviders(<InvoicesList />);

    openReceipt('HD000001');

    expect(mockUseReceiptPreview).toHaveBeenLastCalledWith(1001, 'zalo');
    const frame = screen.getByTitle('Xem trước phiếu Zalo');
    expect(frame).toHaveAttribute('srcdoc', '<p>phieu zalo</p>');
    // sandbox rỗng → script tự in trong mẫu K80 không chạy
    expect(frame).toHaveAttribute('sandbox', '');
    expect(mockShareInvoiceZalo).not.toHaveBeenCalled();
  });

  it('bấm gửi → gọi share 1 lần, nút khóa; đơn khác vẫn gửi được', async () => {
    mockShareInvoiceZalo.mockResolvedValue({ channel: 'zalo' });
    renderWithProviders(<InvoicesList />);

    openReceipt('HD000001');
    fireEvent.click(shareButton());
    await waitFor(() => expect(shareButton()).toHaveTextContent('Đã gửi'));
    expect(shareButton()).toBeDisabled();
    fireEvent.click(shareButton());
    expect(mockShareInvoiceZalo).toHaveBeenCalledTimes(1);
    expect(mockShareInvoiceZalo).toHaveBeenCalledWith(1001);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    expect(
      within(rowOf('HD000001')).getByText('Đã gửi Zalo')
    ).toBeInTheDocument();

    openReceipt('HD000002');
    expect(shareButton()).toBeEnabled();
    expect(shareButton()).toHaveTextContent('Gửi Zalo');
  });

  it('gửi lỗi → nút bật lại để bấm lại được', async () => {
    mockShareInvoiceZalo
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ channel: 'zalo' });
    renderWithProviders(<InvoicesList />);

    openReceipt('HD000001');
    fireEvent.click(shareButton());
    await waitFor(() => expect(shareButton()).toBeEnabled());
    expect(shareButton()).toHaveTextContent('Gửi Zalo');

    fireEvent.click(shareButton());
    await waitFor(() => expect(shareButton()).toHaveTextContent('Đã gửi'));
    expect(mockShareInvoiceZalo).toHaveBeenCalledTimes(2);
  });

  it('không tải được phiếu → không cho gửi, có nút thử lại', () => {
    const refetch = vi.fn();
    mockUseReceiptPreview.mockReturnValue({
      isFetching: false,
      error: new Error('boom'),
      refetch,
    });
    renderWithProviders(<InvoicesList />);

    openReceipt('HD000001');
    expect(shareButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('thẻ Phiếu in → in đúng nội dung đang xem, không gửi Zalo', async () => {
    const write = vi.fn();
    const open = vi
      .spyOn(window, 'open')
      .mockReturnValue({ document: { write, close: vi.fn() } } as never);
    renderWithProviders(<InvoicesList />);

    openReceipt('HD000001');
    await userEvent.click(screen.getByRole('tab', { name: 'Phiếu in' }));
    expect(mockUseReceiptPreview).toHaveBeenLastCalledWith(1001, 'print');
    fireEvent.click(screen.getByRole('button', { name: 'In' }));

    expect(write).toHaveBeenCalledWith('<p>phieu print</p>');
    expect(mockShareInvoiceZalo).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('Copy ảnh → copy đúng phiếu đang xem, không gửi; lỗi thì bấm lại được', async () => {
    mockCopyReceiptImage
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('copied');
    renderWithProviders(<InvoicesList />);

    openReceipt('HD000001');
    const copyButton = screen.getByRole('button', { name: 'Copy ảnh' });
    fireEvent.click(copyButton);
    expect(copyButton).toBeDisabled();
    await waitFor(() => expect(copyButton).toBeEnabled());

    await userEvent.click(screen.getByRole('tab', { name: 'Phiếu in' }));
    fireEvent.click(copyButton);
    await waitFor(() => expect(copyButton).toBeEnabled());

    expect(mockCopyReceiptImage.mock.calls).toEqual([
      ['<p>phieu zalo</p>', 'HD000001.png'],
      ['<p>phieu print</p>', 'HD000001.png'],
    ]);
    expect(mockShareInvoiceZalo).not.toHaveBeenCalled();
  });
});
