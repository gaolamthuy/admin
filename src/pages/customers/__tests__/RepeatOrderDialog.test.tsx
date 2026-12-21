/**
 * RepeatOrderDialog Tests
 * Unit tests cho dialog đặt lại đơn (template + fallback HĐ gần nhất)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { RepeatOrderDialog } from '../components/RepeatOrderDialog';
import { renderWithProviders } from '@/test/utils';
import type { LastInvoice } from '../hooks/useLastInvoice';
import type { CustomerOrderTemplate } from '../hooks/useCustomerOrderTemplate';
import type { CreateRepeatInvoiceResult } from '../hooks/useCreateRepeatInvoice';

const mockCreateRepeatInvoice = vi.fn();
const mockPrintInvoice = vi.fn();
const mockShareInvoiceZalo = vi.fn();

vi.mock('@/pages/invoices/hooks/useShareInvoiceZalo', () => ({
  useShareInvoiceZalo: () => ({
    shareInvoiceZalo: mockShareInvoiceZalo,
    isSharing: false,
    errorMessage: null,
  }),
}));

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

let mockLastInvoice: LastInvoice | null = null;
let mockTemplate: CustomerOrderTemplate | null = null;

vi.mock('../hooks/useLastInvoice', () => ({
  useLastInvoice: () => ({
    data: mockLastInvoice,
    isLoading: false,
  }),
}));

vi.mock('../hooks/useCustomerOrderTemplate', () => ({
  useCustomerOrderTemplate: () => ({
    data: mockTemplate,
    isLoading: false,
  }),
  useSaveCustomerOrderTemplate: () => ({
    mutateAsync: mockSaveTemplate,
    isPending: false,
  }),
  useDeleteCustomerOrderTemplate: () => ({
    mutateAsync: mockDeleteTemplate,
    isPending: false,
  }),
}));

const mockSaveTemplate = vi.fn();
const mockDeleteTemplate = vi.fn();

const createMockLastInvoice = (
  overrides?: Partial<LastInvoice>
): LastInvoice => ({
  id: 1,
  kiotviet_id: 90001,
  code: 'HD001',
  purchase_date: '2026-12-01T02:00:00Z',
  branch_id: 15132,
  sold_by_id: 59020,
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

const createMockTemplate = (
  overrides?: Partial<CustomerOrderTemplate>
): CustomerOrderTemplate => ({
  id: 1,
  kiotviet_customer_id: 123,
  customer_code: 'KH000001',
  items: [
    {
      product_code: 'T1',
      product_name: 'Gạo template A',
      quantity: 3,
      price: 50000,
    },
  ],
  note: null,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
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

const CUSTOMER = { kiotviet_id: 123, code: 'KH000001', name: 'Khách test' };

const renderDialog = () =>
  renderWithProviders(
    <RepeatOrderDialog isOpen onClose={vi.fn()} customer={CUSTOMER} />
  );

describe('RepeatOrderDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLastInvoice = createMockLastInvoice();
    mockTemplate = null;
  });

  describe('Input phase — fallback đơn lần trước', () => {
    it('hiển thị items của đơn cũ với số lượng mặc định nguyên bản', () => {
      renderDialog();

      expect(screen.getByText('Gạo ST25 túi 5kg')).toBeInTheDocument();
      expect(screen.getByText('Gạo Đài Loan túi 10kg')).toBeInTheDocument();
      const inputs = screen.getAllByRole('textbox');
      expect(inputs[0]).toHaveValue('2');
      expect(inputs[1]).toHaveValue('1');
      expect(screen.getByText(/Đơn lần trước HD001/)).toBeInTheDocument();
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

    it('không có đơn cũ lẫn template → thông báo không có đơn', () => {
      mockLastInvoice = null;
      renderDialog();
      expect(screen.getByText(/không có đơn để lặp lại/i)).toBeInTheDocument();
    });
  });

  describe('Input phase — template ưu tiên', () => {
    it('có template → dùng items template thay vì đơn lần trước', () => {
      mockTemplate = createMockTemplate();
      renderDialog();

      expect(screen.getByText('Gạo template A')).toBeInTheDocument();
      expect(screen.queryByText('Gạo ST25 túi 5kg')).not.toBeInTheDocument();
      expect(screen.getByText(/Template · 1 món/)).toBeInTheDocument();
      const input = screen.getAllByRole('textbox')[0];
      expect(input).toHaveValue('3');
      // 3×50000 = 150000
      expect(screen.getByText('Tổng: 150.000 đ')).toBeInTheDocument();
    });

    it('Lưu làm template gọi save với items hiện tại', () => {
      renderDialog();
      fireEvent.change(screen.getAllByRole('textbox')[0], {
        target: { value: '4' },
      });
      fireEvent.click(screen.getByText('Lưu làm template'));

      expect(mockSaveTemplate).toHaveBeenCalledWith({
        kiotvietCustomerId: 123,
        customerCode: 'KH000001',
        items: [
          {
            product_code: 'P1',
            product_name: 'Gạo ST25 túi 5kg',
            quantity: 4,
            price: 100000,
          },
          {
            product_code: 'P2',
            product_name: 'Gạo Đài Loan túi 10kg',
            quantity: 1,
            price: 150000,
            discount: 5000,
          },
        ],
      });
    });

    it('có template → nút Cập nhật template + xóa template gọi delete', () => {
      mockTemplate = createMockTemplate();
      renderDialog();

      expect(screen.getByText('Cập nhật template')).toBeInTheDocument();
      fireEvent.click(screen.getByTitle('Xóa template của khách'));
      expect(mockDeleteTemplate).toHaveBeenCalledWith(123);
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
        sold_by_id: 59020,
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

    it('bấm Gửi nhóm Zalo → gọi share 1 lần, nút chuyển Đã gửi', async () => {
      mockShareInvoiceZalo.mockResolvedValueOnce({
        status: 'ok',
        invoice_code: 'HD002',
      });
      mockCreateRepeatInvoice.mockResolvedValueOnce(createMockResult());
      renderDialog();
      fireEvent.click(screen.getByText('Tiếp tục'));
      fireEvent.click(screen.getByText('Tạo hóa đơn'));

      await waitFor(() => {
        expect(screen.getByText(/HD002/)).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Gửi nhóm Zalo'));
      await waitFor(() => {
        expect(mockShareInvoiceZalo).toHaveBeenCalledWith(90002);
      });
      expect(screen.getByText('Đã gửi Zalo')).toBeInTheDocument();
    });
  });
});
