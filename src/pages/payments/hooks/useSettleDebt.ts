/**
 * useSettleDebt — duyệt gạch nợ ATY qua Windmill
 * f/frontend_admin/settle_aty_debt (POST /payments lên KiotViet).
 * Admin bấm "Duyệt & gạch nợ" trong DebtSettlementDialog.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import { getWindmillApiUrl } from '@/lib/windmill';

const SCRIPT_PATH = 'jobs/run_wait_result/p/f/frontend_admin/settle_aty_debt';

export interface SettleDebtResult {
  status: 'settled' | 'already_settled' | 'skipped';
  settlement_id: number;
  invoice_code: string;
  amount: number;
  kv_payment_id: number | null;
  kv_payment_code: string | null;
  message: string;
}

async function callSettle(settlementId: number): Promise<SettleDebtResult> {
  const token = env.VITE_BACKEND_TOKEN;
  const url = getWindmillApiUrl('w', SCRIPT_PATH);
  if (!token) throw new Error('VITE_BACKEND_TOKEN chưa được cấu hình');
  if (!url) throw new Error('VITE_BACKEND_URL chưa được cấu hình');

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ settlement_id: settlementId }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const message =
      (err?.error?.message as string | undefined) ||
      `Windmill error: ${res.status}`;
    throw new Error(message);
  }

  return (await res.json()) as SettleDebtResult;
}

export const useSettleDebt = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: callSettle,
    onSuccess: result => {
      toast.success(
        result.status === 'skipped'
          ? 'Bỏ qua — hóa đơn đã được gạch ở nơi khác'
          : `Đã gạch nợ ${result.invoice_code}`,
        {
          description:
            result.kv_payment_code != null
              ? `Phiếu thu KiotViet: ${result.kv_payment_code}`
              : result.message,
        }
      );
      // Làm tươi suggestion (settlement → settled)
      queryClient.invalidateQueries({ queryKey: ['aty-suggestion'] });
      queryClient.invalidateQueries({ queryKey: ['aty-settlements'] });
    },
    onError: (error: Error) => {
      toast.error('Gạch nợ thất bại', { description: error.message });
    },
  });
};
