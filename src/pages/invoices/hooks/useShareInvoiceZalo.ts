/**
 * Hook gửi phiếu HĐ + QR thanh toán vào nhóm Zalo staff — gọi Windmill
 * f/frontend_admin/share_invoice_zalo (render phiếu có QR nhúng → screenshot →
 * upload storage → gửi 1 ảnh phiếu; ảnh QR riêng chỉ gửi khi fallback).
 * KH test → DM Zalo chủ shop (hoặc Discord dev nếu chưa link Zalo).
 *
 * @module pages/invoices/hooks/useShareInvoiceZalo
 */

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { env } from '@/lib/env';
import { getWindmillApiUrl } from '@/lib/windmill';

export const SHARE_INVOICE_SCRIPT_PATH =
  'jobs/run_wait_result/p/f/frontend_admin/share_invoice_zalo';

const DEFAULT_ERROR_MESSAGE = 'Không gửi được Zalo. Vui lòng thử lại.';

export interface ShareInvoiceZaloResult {
  status: string;
  channel: 'discord' | 'zalo' | 'zalo-dm';
  invoice_code: string;
  total: number | null;
  group_id?: string;
  receipt_url: string;
  qr_url: string | null;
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

      const url = getWindmillApiUrl('w', SHARE_INVOICE_SCRIPT_PATH);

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

        // KH test → DM Zalo / Discord dev, khách thật → nhóm Zalo staff
        if (result.channel === 'discord') {
          toast.success('Đã gửi Discord (đơn test)', {
            description: `HĐ ${result.invoice_code} — phiếu vào channel dev`,
          });
        } else if (result.channel === 'zalo-dm') {
          toast.success('Đã gửi Zalo riêng (đơn test)', {
            description: `HĐ ${result.invoice_code} — không gửi vào nhóm staff`,
          });
        } else {
          toast.success('Đã gửi phiếu vào nhóm Zalo', {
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
