/**
 * Hook fetch hóa đơn gần nhất (trạng thái hoàn thành) của một customer
 * từ kv_invoices + kv_invoice_details — dùng cho "tạo đơn như lần trước".
 *
 * @module pages/customers/hooks/useLastInvoice
 */

import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';

export interface LastInvoiceItem {
  id: number;
  product_code: string;
  product_name: string;
  quantity: number;
  price: number;
  discount: number | null;
  sub_total: number | null;
  note: string | null;
}

export interface LastInvoice {
  id: number;
  kiotviet_id: number;
  code: string | null;
  purchase_date: string | null;
  branch_id: number | null;
  sold_by_id: number | null;
  total: number | null;
  items: LastInvoiceItem[];
}

export const useLastInvoice = (customerKiotvietId: number | null) => {
  const { data: session } = useSession();

  return useQuery({
    queryKey: ['customer-last-invoice', customerKiotvietId],
    queryFn: async (): Promise<LastInvoice | null> => {
      if (!session) {
        throw new Error('Not authenticated');
      }

      const { data: invoice, error: invoiceError } = await supabase
        .from('kv_invoices')
        .select(
          'id, kiotviet_id, code, purchase_date, branch_id, sold_by_id, total'
        )
        .eq('kiotviet_customer_id', customerKiotvietId!)
        .ilike('status_value', 'hoàn thành')
        .order('purchase_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (invoiceError) throw invoiceError;
      if (!invoice) return null;

      const { data: items, error: itemsError } = await supabase
        .from('kv_invoice_details')
        .select(
          'id, product_code, product_name, quantity, price, discount, sub_total, note'
        )
        .eq('invoice_id', invoice.id)
        .order('id');

      if (itemsError) throw itemsError;

      return {
        ...invoice,
        items: (items ?? []).map(it => ({
          ...it,
          quantity: Number(it.quantity),
          price: Number(it.price),
          discount: it.discount != null ? Number(it.discount) : null,
          sub_total: it.sub_total != null ? Number(it.sub_total) : null,
        })),
      };
    },
    enabled: !!session && customerKiotvietId != null,
    staleTime: 2 * 60 * 1000,
  });
};

export default useLastInvoice;
