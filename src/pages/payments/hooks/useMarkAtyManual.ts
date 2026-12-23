/**
 * useMarkAtyManual — đánh dấu CK ATY đã gạch nợ tay trên KiotViet qua Windmill
 * f/frontend_admin/mark_aty_manual. Chỉ cập nhật DB, không tạo phiếu thu.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import { getWindmillApiUrl } from '@/lib/windmill';

const SCRIPT_PATH = 'jobs/run_wait_result/p/f/frontend_admin/mark_aty_manual';

export interface MarkAtyManualInput {
  ref: string;
  kv_payment_code?: string;
  note?: string;
}

export interface MarkAtyManualResult {
  status: 'marked' | 'already_settled';
  kv_payment_code: string | null;
  verified: boolean;
  message: string;
}

async function callMark(
  input: MarkAtyManualInput
): Promise<MarkAtyManualResult> {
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
    body: JSON.stringify(input),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const message =
      (err?.error?.message as string | undefined) ||
      `Windmill error: ${res.status}`;
    throw new Error(message);
  }

  return (await res.json()) as MarkAtyManualResult;
}

export const useMarkAtyManual = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: callMark,
    onSuccess: result => {
      toast.success(
        result.status === 'marked'
          ? 'Đã đánh dấu gạch nợ tay'
          : 'CK này đã được đánh dấu trước đó',
        { description: result.message }
      );
      queryClient.invalidateQueries({ queryKey: ['aty-suggestion'] });
      queryClient.invalidateQueries({ queryKey: ['aty-settlements'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (error: Error) => {
      toast.error('Chưa đánh dấu được', { description: error.message });
    },
  });
};
