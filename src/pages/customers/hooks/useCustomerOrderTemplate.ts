/**
 * Hook CRUD template đặt hàng của KH (glt_customer_order_templates).
 * 1 template / KH — dùng làm base cho quick-order; nếu không có thì
 * frontend fallback về items của HĐ hoàn thành gần nhất.
 *
 * @module pages/customers/hooks/useCustomerOrderTemplate
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/hooks/useAuth';

export interface OrderTemplateItem {
  product_code: string;
  product_name: string;
  quantity: number;
  price: number;
  discount?: number;
}

export interface CustomerOrderTemplate {
  id: number;
  kiotviet_customer_id: number;
  customer_code: string | null;
  items: OrderTemplateItem[];
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const TABLE = 'glt_customer_order_templates';

export const useCustomerOrderTemplate = (customerKiotvietId: number | null) => {
  const { data: session } = useSession();

  return useQuery({
    queryKey: ['customer-order-template', customerKiotvietId],
    queryFn: async (): Promise<CustomerOrderTemplate | null> => {
      if (!session) {
        throw new Error('Not authenticated');
      }

      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .eq('kiotviet_customer_id', customerKiotvietId!)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      return {
        ...data,
        items: (data.items ?? []).map((it: OrderTemplateItem) => ({
          ...it,
          quantity: Number(it.quantity),
          price: Number(it.price),
          discount: it.discount != null ? Number(it.discount) : undefined,
        })),
      };
    },
    enabled: !!session && customerKiotvietId != null,
    staleTime: 2 * 60 * 1000,
  });
};

export const useSaveCustomerOrderTemplate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      kiotvietCustomerId,
      customerCode,
      items,
    }: {
      kiotvietCustomerId: number;
      customerCode?: string | null;
      items: OrderTemplateItem[];
    }) => {
      const { data, error } = await supabase
        .from(TABLE)
        .upsert(
          {
            kiotviet_customer_id: kiotvietCustomerId,
            customer_code: customerCode ?? null,
            items,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'kiotviet_customer_id' }
        )
        .select('*')
        .single();

      if (error) throw error;
      return data as CustomerOrderTemplate;
    },
    onSuccess: () => {
      toast.success('Đã lưu template đặt hàng');
      void queryClient.invalidateQueries({
        queryKey: ['customer-order-template'],
      });
    },
    onError: error => {
      toast.error('Lưu template thất bại', {
        description: error instanceof Error ? error.message : String(error),
      });
    },
  });
};

export const useDeleteCustomerOrderTemplate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (kiotvietCustomerId: number) => {
      const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq('kiotviet_customer_id', kiotvietCustomerId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Đã xóa template');
      void queryClient.invalidateQueries({
        queryKey: ['customer-order-template'],
      });
    },
    onError: error => {
      toast.error('Xóa template thất bại', {
        description: error instanceof Error ? error.message : String(error),
      });
    },
  });
};
