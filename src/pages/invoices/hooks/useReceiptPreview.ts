/**
 * Hook lấy HTML phiếu để xem trước — KHÔNG in, KHÔNG gửi.
 * - zalo: f/frontend_admin/share_invoice_zalo với return_html (đúng mẫu ảnh sẽ gửi)
 * - print: endpoint print, mẫu K80 (đúng mẫu sẽ in)
 *
 * @module pages/invoices/hooks/useReceiptPreview
 */

import { useQuery } from '@tanstack/react-query';
import { env } from '@/lib/env';
import { getPrintUrl, getWindmillApiUrl } from '@/lib/windmill';
import { SHARE_INVOICE_SCRIPT_PATH } from './useShareInvoiceZalo';

export type ReceiptKind = 'zalo' | 'print';

const postJson = async (
  url: string,
  body: unknown,
  headers: Record<string, string> = {}
) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Không tạo được phiếu (${response.status})`);
  }
  return response;
};

const fetchZaloHtml = async (kvId: number): Promise<string> => {
  const token = env.VITE_BACKEND_TOKEN;
  if (!env.VITE_BACKEND_URL || !token) {
    throw new Error('VITE_BACKEND_URL/VITE_BACKEND_TOKEN chưa được cấu hình');
  }
  const response = await postJson(
    getWindmillApiUrl('w', SHARE_INVOICE_SCRIPT_PATH),
    { invoice_kiotviet_id: kvId, return_html: true },
    { Authorization: `Bearer ${token}` }
  );
  const { html } = (await response.json()) as { html?: string };
  if (!html) throw new Error('Windmill không trả về nội dung phiếu');
  return html;
};

const fetchPrintHtml = async (kvId: number): Promise<string> => {
  const url = getPrintUrl();
  if (!url) throw new Error('VITE_BACKEND_URL chưa được cấu hình');
  const response = await postJson(url, {
    printType: 'invoice',
    kiotviet_id: kvId.toString(),
  });
  return response.text();
};

export const useReceiptPreview = (kvId: number | null, kind: ReceiptKind) =>
  useQuery({
    queryKey: ['receipt-preview', kind, kvId],
    queryFn: () =>
      kind === 'zalo' ? fetchZaloHtml(kvId!) : fetchPrintHtml(kvId!),
    enabled: kvId != null,
    // Trạng thái đã trả có thể vừa đổi → mở lại sau 30s thì lấy phiếu mới
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
