/**
 * Hook gửi phiếu HĐ + QR thanh toán vào nhóm Zalo staff — gọi Windmill
 * f/frontend_admin/share_invoice_zalo (render phiếu → screenshot → upload
 * storage → sendGroupMedia 2 ảnh: phiếu + QR VietQR).
 *
 * @module pages/customers/hooks/useShareInvoiceZalo
 */

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import { getWindmillApiUrl } from '@/lib/windmill';

const SCRIPT_PATH =
  'jobs/run_wait_result/p/f/frontend_admin/share_invoice_zalo';

const DEFAULT_ERROR_MESSAGE = 'Không gửi được Zalo. Vui lòng thử lại.';

export interface ShareInvoiceZaloResult {
  status: string;
  channel: 'discord' | 'zalo';
  invoice_code: string;
  total: number | null;
  group_id?: string;
  receipt_url: string;
  qr_url: string;
}

export const useShareInvoiceZalo = () => {
  const [isSharing, setIsSharing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shareInvoiceZalo = useCallback(
    async (invoiceKiotvietId: number): Promise<ShareInvoiceZaloResult> => {
      const backendUrl = env.VITE_BACKEND_URL;
      const token = env.VITE_BACKEND_TOKEN;

      if (!backendUrl || !token) {
        throw new Error(
          'VITE_BACKEND_URL/VITE_BACKEND_TOKEN chưa được cấu hình. Kiểm tra file .env.local.'
        );
      }

      const url = getWindmillApiUrl('w', SCRIPT_PATH);

      setIsSharing(true);
      setErrorMessage(null);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ invoice_kiotviet_id: invoiceKiotvietId }),
        });

        if (!response.ok) {
          const err = await response.json().catch(() => null);
          const message =
            (err?.error?.message as string) ||
            `Share invoice failed: ${response.status}`;
          throw new Error(message);
        }

        const result = (await response.json()) as ShareInvoiceZaloResult;

        // KH test → Discord dev, khách thật → nhóm Zalo staff
        if (result.channel === 'discord') {
          toast.success('Đã gửi Discord (đơn test)', {
            description: `HĐ ${result.invoice_code} — phiếu + QR vào channel dev`,
          });
        } else {
          toast.success('Đã gửi phiếu + QR vào nhóm Zalo', {
            description: `HĐ ${result.invoice_code} — nhóm ${result.group_id ?? ''}`,
          });
        }

        return result;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : DEFAULT_ERROR_MESSAGE;
        setErrorMessage(message);
        toast.error('Gửi Zalo thất bại', {
          description: message,
        });
        throw error;
      } finally {
        setIsSharing(false);
      }
    },
    []
  );

  return {
    shareInvoiceZalo,
    isSharing,
    errorMessage,
  };
};

export default useShareInvoiceZalo;
