/**
 * useNotifyCashCount — gửi kết quả kiểm đếm cuối ca lên Discord
 * qua Windmill script f/frontend_admin/notify_cash_count (không lưu DB).
 */
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import { getWindmillApiUrl } from '@/lib/windmill';
import type { CountMap } from '@/pages/misc/cash-count/constants';

const SCRIPT_PATH = 'jobs/run_wait_result/p/f/frontend_admin/notify_cash_count';

export interface NotifyCashCountInput {
  date: string;
  counts: CountMap;
  transfer: {
    total: number;
    count: number;
    excluded_total: number;
    excluded_count: number;
    excluded_items: { amount: number; ref: string | null }[];
  };
  /** null khi không lấy được Sổ quỹ KiotViet */
  kiotviet: { total_in: number; total_out: number } | null;
  note: string;
  counted_by: string;
}

async function notifyCashCount(input: NotifyCashCountInput): Promise<void> {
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
    throw new Error(
      (err?.error?.message as string | undefined) ||
        `Windmill error: ${res.status}`
    );
  }
}

export const useNotifyCashCount = () =>
  useMutation({
    mutationFn: notifyCashCount,
    onSuccess: () => {
      toast.success('Đã gửi kết quả kiểm đếm lên Discord');
    },
    onError: (error: Error) => {
      toast.error('Gửi Discord thất bại', { description: error.message });
    },
  });
