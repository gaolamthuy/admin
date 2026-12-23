/**
 * Hook fetch các dòng hàng của một hóa đơn từ kv_invoice_details
 *
 * @module pages/invoices/hooks/useInvoiceDetails
 */

import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';

export interface InvoiceDetailItem {
  id: number;
  product_code: string | null;
  product_name: string | null;
  quantity: number;
  price: number;
  /** Giảm giá trên MỘT đơn vị: sub_total = quantity * (price - discount) */
  discount: number;
  sub_total: number;
  note: string | null;
}

/**
 * @param invoiceId - kv_invoices.id (không phải kiotviet_id); null thì không fetch
 */
export const useInvoiceDetails = (invoiceId: number | null) => {
  const { data: session } = useSession();

  return useQuery({
    queryKey: ['invoice-details', invoiceId],
    queryFn: async (): Promise<InvoiceDetailItem[]> => {
      const { data, error } = await supabase
        .from('kv_invoice_details')
        .select(
          'id, product_code, product_name, quantity, price, discount, sub_total, note'
        )
        .eq('invoice_id', invoiceId!)
        .order('id');

      if (error) throw error;

      return (data ?? []).map(item => ({
        ...item,
        quantity: Number(item.quantity) || 0,
        price: Number(item.price) || 0,
        discount: Number(item.discount) || 0,
        sub_total: Number(item.sub_total) || 0,
      }));
    },
    enabled: !!session && invoiceId != null,
    staleTime: 30 * 1000,
  });
};
