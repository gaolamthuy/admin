import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CashCountSend } from '../CashCountSend';

const mutate = vi.fn();

vi.mock('@/hooks/useAuth', () => ({
  useAuthUser: () => ({ data: { name: 'lam@example.com' } }),
}));
vi.mock('../../hooks/useNotifyCashCount', () => ({
  useNotifyCashCount: () => ({ mutate, isPending: false, isSuccess: false }),
}));

const result = {
  date: '2026-12-25',
  counts: { 500000: 2 },
  transfer: {
    total: 215000,
    count: 1,
    excluded_total: 300000,
    excluded_count: 2,
    excluded_items: [
      { amount: 200000, ref: 'FT1,NGUYEN VAN A,chuyen tien' },
      { amount: 100000, ref: null },
    ],
  },
  kiotviet: { total_in: 1400850, total_out: 0 },
};

const sendButton = () =>
  screen.getByRole('button', { name: /chốt ca & gửi discord/i });

describe('CashCountSend', () => {
  beforeEach(() => mutate.mockClear());

  it('gửi đúng số trên màn hình kèm ghi chú, không gửi email đầy đủ', () => {
    render(<CashCountSend result={result} sheets={2} loading={false} />);
    fireEvent.change(screen.getByLabelText('Ghi chú kiểm đếm'), {
      target: { value: '  khách trả thiếu ' },
    });
    fireEvent.click(sendButton());
    expect(mutate).toHaveBeenCalledWith({
      ...result,
      note: 'khách trả thiếu',
      counted_by: 'lam',
    });
  });

  it('chưa đếm tờ nào thì hỏi lại trước khi gửi', () => {
    render(<CashCountSend result={result} sheets={0} loading={false} />);
    fireEvent.click(sendButton());
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Vẫn gửi' }));
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('khóa nút khi đang tải Sổ quỹ', () => {
    render(<CashCountSend result={result} sheets={2} loading />);
    expect(sendButton()).toBeDisabled();
  });
});
