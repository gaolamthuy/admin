/**
 * RepeatOrderDialog Tests
 * Unit tests cho dialog tạo đơn lặp lại đơn lần trước
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { RepeatOrderDialog } from '../components/RepeatOrderDialog';
import { renderWithProviders } from '@/test/utils';
import type { LastInvoice } from '../hooks/useLastInvoice';
import type { CreateRepeatInvoiceResult } from '../hooks/useCreateRepeatInvoice';

const mockCreateRepeatInvoice = vi.fn();
const mockPrintInvoice = vi.fn();

vi.mock('../hooks/useCreateRepeatInvoice', () => ({
  useCreateRepeatInvoice: () => ({
    createRepeatInvoice: mockCreateRepeatInvoice,
    isSubmitting: false,
    errorMessage: null,
    resetError: vi.fn(),
  }),
}));

vi.mock('@/pages/invoices/hooks/usePrintInvoice', () => ({
  usePrintInvoice: () => ({
    printInvoice: mockPrintInvoice,
    isLoading: false,
    error: null,
  }),
}));

const createMockLastInvoice = (
  overrides?: Partial<LastInvoice>
): LastInvoice => ({
  id: 1,
  kiotviet_id: 90001,
  code: 'HD001',
  purchase_date: '2026-12-01T02:00:00Z',
  branch_id: 15132,
  total: 350000,
  items: [
    {
      id: 1,
      product_code: 'P1',
      product_name: 'Gạo ST25 túi 5kg',
      quantity: 2,
      price: 100000,
      discount: 0,
      sub_total: 200000,
      note: null,
    },
    {
      id: 2,
      product_code: 'P2',
      product_name: 'Gạo Đài Loan túi 10kg',
      quantity: 1,
      price: 150000,
      discount: 5000,
      sub_total: 145000,
      note: null,
    },
  ],
  ...overrides,
});

const createMockResult = (
  overrides?: Partial<CreateRepeatInvoiceResult>
): CreateRepeatInvoiceResult => ({
  status: 'ok',
  invoice_id: 90002,
  invoice_code: 'HD002',
  customer: { code: 'KH000001', name: 'Khách test' },
  branch_id: 15132,
  total: 345000,
  lines: [
    {
      product_code: 'P1',
      product_name: 'Gạo ST25 túi 5kg',
      quantity: 2,
      unit_price: 100000,
      discount: 0,
      line_total: 200000,
    },
  ],
  sync: { ok: true, invoices: 1, details: 2 },
  is_test: false,
  ...overrides,
});

const renderDialog = (props: Record<string, unknown> = {}) =>
  renderWithProviders(
    <RepeatOrderDialog
      isOpen
      onClose={vi.fn()}
      customerKiotvietId={123}
      customerName="Khách test"
      lastInvoice={createMockLastInvoice()}
      {...props}
    />
  );

describe('RepeatOrderDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Input phase', () => {
    it('hiển thị items của đơn cũ với số lượng mặc định nguyên bản', () => {
      renderDialog();

      expect(screen.getByText('Gạo ST25 túi 5kg')).toBeInTheDocument();
      expect(screen.getByText('Gạo Đài Loan túi 10kg')).toBeInTheDocument();
      const inputs = screen.getAllByRole('textbox');
      expect(inputs[0]).toHaveValue('2');
      expect(inputs[1]).toHaveValue('1');
    });

    it('tổng = sum(qty × price − discount) của đơn cũ', () => {
      renderDialog();
      // 2×100000 + 1×150000 − 5000 = 345000
      expect(screen.getByText('Tổng: 345.000 đ')).toBeInTheDocument();
    });

    it('chỉnh số lượng cập nhật tổng', () => {
      renderDialog();
      const firstInput = screen.getAllByRole('textbox')[0];
      fireEvent.change(firstInput, { target: { value: '5' } });
      // 5×100000 + 150000 − 5000 = 645000
      expect(screen.getByText('Tổng: 645.000 đ')).toBeInTheDocument();
    });

    it('bỏ món xóa khỏi bảng và tổng', () => {
      renderDialog();
      const removeButtons = screen.getAllByTitle('Bỏ món này');
      fireEvent.click(removeButtons[1]);
      expect(
        screen.queryByText('Gạo Đài Loan túi 10kg')
      ).not.toBeInTheDocument();
      expect(screen.getByText('Tổng: 200.000 đ')).toBeInTheDocument();
    });

    it('không có đơn cũ → hiện thông báo chưa có hóa đơn', () => {
      renderDialog({ lastInvoice: null });
      expect(
        screen.getByText(/không có đơn lần trước để lặp lại/i)
      ).toBeInTheDocument();
    });
  });

  describe('Confirm phase', () => {
    it('bấm Tiếp tục → cảnh báo hoàn tất + tổng tiền, chưa gọi API', () => {
      renderDialog();
      fireEvent.click(screen.getByText('Tiếp tục'));

      expect(mockCreateRepeatInvoice).not.toHaveBeenCalled();
      expect(
        screen.getByText(/trừ tồn kho và vào công nợ khách/i)
      ).toBeInTheDocument();
      expect(screen.getByText('Quay lại')).toBeInTheDocument();
      expect(screen.getByText('Tạo hóa đơn')).toBeInTheDocument();
    });

    it('Quay lại trả về phase input', () => {
      renderDialog();
      fireEvent.click(screen.getByText('Tiếp tục'));
      fireEvent.click(screen.getByText('Quay lại'));

      expect(screen.getByText('Tiếp tục')).toBeInTheDocument();
    });

    it('bấm Tạo hóa đơn → gọi hook với payload đúng (giá + discount giữ nguyên)', async () => {
      mockCreateRepeatInvoice.mockResolvedValueOnce(createMockResult());
      renderDialog();
      fireEvent.click(screen.getByText('Tiếp tục'));
      fireEvent.click(screen.getByText('Tạo hóa đơn'));

      await waitFor(() => {
        expect(mockCreateRepeatInvoice).toHaveBeenCalledTimes(1);
      });
      expect(mockCreateRepeatInvoice).toHaveBeenCalledWith({
        customer_kiotviet_id: 123,
        items: [
          { product_code: 'P1', quantity: 2, price: 100000 },
          { product_code: 'P2', quantity: 1, price: 150000, discount: 5000 },
        ],
        branch_id: 15132,
      });
    });

    it('API lỗi → ở lại confirm và hiện lỗi, thử lại được', async () => {
      mockCreateRepeatInvoice.mockRejectedValueOnce(new Error('KV API error'));
      renderDialog();
      fireEvent.click(screen.getByText('Tiếp tục'));
      fireEvent.click(screen.getByText('Tạo hóa đơn'));

      await waitFor(() => {
        expect(screen.getByText(/Lỗi: KV API error/i)).toBeInTheDocument();
      });
      expect(screen.getByText('Tạo hóa đơn')).toBeInTheDocument();
    });
  });

  describe('Success phase', () => {
    it('hiện mã HĐ mới + tổng + trạng thái sync, bấm in gọi printInvoice', async () => {
      mockCreateRepeatInvoice.mockResolvedValueOnce(createMockResult());
      renderDialog();
      fireEvent.click(screen.getByText('Tiếp tục'));
      fireEvent.click(screen.getByText('Tạo hóa đơn'));

      await waitFor(() => {
        expect(screen.getByText(/HD002/)).toBeInTheDocument();
      });
      expect(screen.getByText('Đã đồng bộ')).toBeInTheDocument();

      fireEvent.click(screen.getByText('In hóa đơn'));
      expect(mockPrintInvoice).toHaveBeenCalledWith(90002);
    });
  });
});
