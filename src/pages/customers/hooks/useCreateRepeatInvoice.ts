/**
 * Hook tạo hóa đơn bán lặp lại đơn lần trước — gọi Windmill script
 * f/frontend_admin/create_invoice (POST /invoices lên KiotViet, hoàn tất).
 * Hóa đơn hoàn tất trừ tồn kho + vào công nợ khách ngay lập tức.
 *
 * @module pages/customers/hooks/useCreateRepeatInvoice
 */

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import { getWindmillApiUrl } from '@/lib/windmill';

const SCRIPT_PATH = 'jobs/run_wait_result/p/f/frontend_admin/create_invoice';

const DEFAULT_ERROR_MESSAGE = 'Không thể tạo hóa đơn. Vui lòng thử lại.';

export interface CreateInvoiceItemInput {
  product_code: string;
  quantity: number;
  price: number;
  discount?: number;
}

export interface CreateRepeatInvoicePayload {
  customer_kiotviet_id: number;
  items: CreateInvoiceItemInput[];
  branch_id?: number;
  sold_by_id?: number;
  is_test?: boolean;
}

export interface CreateRepeatInvoiceResult {
  status: string;
  invoice_id: number;
  invoice_code: string | null;
  customer: { code: string; name: string };
  branch_id: number;
  total: number | null;
  lines: {
    product_code: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    discount: number;
    line_total: number;
  }[];
  sync: { ok: boolean; invoices?: number; details?: number };
  is_test: boolean;
}

export const useCreateRepeatInvoice = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createRepeatInvoice = useCallback(
    async (
      payload: CreateRepeatInvoicePayload
    ): Promise<CreateRepeatInvoiceResult> => {
      const backendUrl = env.VITE_BACKEND_URL;
      const token = env.VITE_BACKEND_TOKEN;

      if (!backendUrl) {
        throw new Error(
          'VITE_BACKEND_URL chưa được cấu hình. Vui lòng kiểm tra file .env.local.'
        );
      }
      if (!token) {
        throw new Error(
          'VITE_BACKEND_TOKEN chưa được cấu hình. Vui lòng kiểm tra file .env.local.'
        );
      }

      const url = getWindmillApiUrl('w', SCRIPT_PATH);

      setIsSubmitting(true);
      setErrorMessage(null);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const err = await response.json().catch(() => null);
          const message =
            (err?.error?.message as string) ||
            `Create invoice failed: ${response.status}`;
          throw new Error(message);
        }

        const result = (await response.json()) as CreateRepeatInvoiceResult;

        toast.success(
          `Đã tạo hóa đơn ${result.invoice_code ?? result.invoice_id}`,
          {
            description: `Tổng tiền: ${(result.total ?? 0).toLocaleString('vi-VN')}đ`,
          }
        );

        return result;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : DEFAULT_ERROR_MESSAGE;
        setErrorMessage(message);
        toast.error('Tạo hóa đơn thất bại', {
          description: message,
        });
        throw error;
      } finally {
        setIsSubmitting(false);
      }
    },
    []
  );

  const resetError = useCallback(() => setErrorMessage(null), []);

  return {
    createRepeatInvoice,
    isSubmitting,
    errorMessage,
    resetError,
  };
};

export default useCreateRepeatInvoice;
