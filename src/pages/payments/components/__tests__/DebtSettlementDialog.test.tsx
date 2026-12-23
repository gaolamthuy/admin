import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtSettlementDialog } from '../DebtSettlementDialog';

const { state, mutate } = vi.hoisted(() => ({
  state: { sug: null as unknown },
  mutate: vi.fn(),
}));

vi.mock('../../hooks/useAtySuggestion', () => ({
  useAtySuggestion: () => ({ data: state.sug, isLoading: false }),
}));
vi.mock('../../hooks/useSettleDebt', () => {
  const settle = { reset: vi.fn(), mutate: vi.fn(), isPending: false };
  return { useSettleDebt: () => settle };
});
vi.mock('../../hooks/useMarkAtyManual', () => ({
  useMarkAtyManual: () => ({ mutate, isPending: false, isError: false }),
}));

const base = {
  matched: true,
  ref: 'FT26356456434399,ATY',
  amount: 3061000,
  received_str: '22/12/2026 22:27',
  customer_code: 'aty q12',
  customer_name: 'ATY Q12',
  range_start: null,
  range_end: null,
  invoices: [
    {
      code: 'HD075946.01',
      purchase_date: '2026-12-10',
      total: 3061000,
      remaining: 0,
    },
  ],
  sum_remaining: 0,
  diff: 0,
  notes: [],
  live: true,
  settlement_id: null,
  settlement_status: null,
  kv_payment_code: null,
  is_test: false,
  approve_url: null,
};

const open = (sug: object) => {
  state.sug = { ...base, ...sug };
  render(
    <DebtSettlementDialog paymentRef={base.ref} open onOpenChange={() => {}} />
  );
};

describe('DebtSettlementDialog', () => {
  beforeEach(() => mutate.mockClear());

  it('CK đã có phiếu thu: hiện phiếu, không gợi ý copy hay đánh dấu tay', () => {
    open({
      match_how: 'kv-receipt',
      settlement_status: 'settled',
      kv_payment_code: 'TT016047',
      receipts: [
        { code: 'TT016047', invoice_code: 'HD075946.01', amount: 3061000 },
      ],
    });
    expect(screen.getByText('✅ Đã gạch nợ ATY')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      expect.stringContaining('TT016047')
    );
    expect(screen.queryByText('Số tiền')).not.toBeInTheDocument();
    expect(screen.queryByText('Đánh dấu đã gạch tay')).not.toBeInTheDocument();
  });

  it('phiếu thu lệch tiền: cảnh báo và liệt kê đủ các phiếu', () => {
    open({
      match_how: 'kv-receipt',
      diff: -2655000,
      kv_payment_code: 'TT1',
      receipts: [
        { code: 'TT1', invoice_code: 'HD1', amount: 1 },
        { code: 'TT2', invoice_code: 'HD2', amount: 1 },
      ],
    });
    expect(
      screen.getByText('⚠️ Có phiếu thu nhưng tiền lệch')
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('FIFO: cảnh báo phỏng đoán, không chèn mã đơn vào mô tả copy', () => {
    open({
      match_how: 'fifo',
      sum_remaining: 3061000,
      invoices: [{ ...base.invoices[0], code: 'HD073539', remaining: 3061000 }],
    });
    expect(screen.getByText(/Chỉ là phỏng đoán/)).toBeInTheDocument();
    expect(screen.queryByText(/gạch nợ cho đơn hàng/)).not.toBeInTheDocument();
  });

  it('đánh dấu tay: cần mã phiếu hoặc ghi chú mới gửi được', () => {
    open({ match_how: 'fifo' });
    fireEvent.click(screen.getByText('Đánh dấu đã gạch tay'));
    const submit = screen.getByRole('button', { name: 'Xác nhận đã gạch tay' });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Mã phiếu thu'), {
      target: { value: ' TT016047 ' },
    });
    fireEvent.click(submit);
    expect(mutate).toHaveBeenCalledWith({
      ref: base.ref,
      kv_payment_code: 'TT016047',
      note: undefined,
    });
  });
});
