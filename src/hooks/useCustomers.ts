/**
 * useCustomers hook với TanStack Query
 * Fetch customers từ Supabase
 *
 * @module hooks/useCustomers
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/hooks/useAuth';
import { compareDates } from '@/utils/date';

/**
 * Sản phẩm mua gần đây (tổng hợp từ 5 hóa đơn gần nhất)
 * Định dạng khớp với column recently_purchased_products trong view v_customers_admin
 */
export interface RecentlyPurchasedProduct {
  product_code: string;
  product_name: string;
  total_quantity: number;
}

/**
 * Customer interface
 * ⭐ Không include recently_purchased_products ở list page để tối ưu performance
 * recently_purchased_products chỉ load khi vào detail page
 */
export interface Customer {
  id: number;
  kiotviet_id: number;
  code: string | null;
  name: string | null;
  contact_number: string | null;
  address: string | null;
  debt: number | null;
  retailer_id: number | null;
  branch_id: number | null;
  location_name: string | null;
  ward_name: string | null;
  type: number | null;
  groups: string | null;
  comments: string | null;
  glt_is_active: boolean | null;
  glt_customer_group_name: string | null;
  glt_notes: string | null;
  glt_is_favorite: boolean | null;
  search_priority: number;
  created_date: string | null;
  modified_date: string | null;
  synced_at: string | null;
  // ⭐ NEW: Latest invoice datetime để sort (không load recently_purchased_products ở list)
  latest_invoice_datetime: string | null;
}

/**
 * Hook fetch customers từ view v_customers_admin
 * View này clone từ kv_customers và có thể mở rộng thêm các field custom sau này
 *
 * @param searchTerm - Từ khóa tìm kiếm theo tên/mã/SĐT (tùy chọn)
 * @returns Query result với customers data
 */
export const useCustomers = (searchTerm?: string) => {
  const { data: session } = useSession();
  const sanitizedSearch = searchTerm?.trim();

  return useQuery({
    queryKey: ['customers', sanitizedSearch],
    queryFn: async (): Promise<Customer[]> => {
      if (!session) {
        throw new Error('Not authenticated');
      }

      // Query từ view v_customers_admin
      // ⭐ Tối ưu: Không select recently_purchased_products ở list page (chỉ load khi vào detail)
      // Chỉ select các fields cần thiết + latest_invoice_datetime để sort
      // ⭐ Performance: Limit 2000 records để tránh load quá nhiều (frontend sẽ paginate)
      const baseQuery = supabase.from('v_customers_admin').select(
        `
          id,
          kiotviet_id,
          code,
          name,
          contact_number,
          address,
          debt,
          retailer_id,
          branch_id,
          location_name,
          ward_name,
          type,
          groups,
          comments,
          glt_is_active,
          glt_customer_group_name,
          glt_notes,
          glt_is_favorite,
          search_priority,
          created_date,
          modified_date,
          synced_at,
          latest_invoice_datetime
          `
      );

      // Thêm filter search nếu có
      let query = baseQuery;
      if (sanitizedSearch) {
        const escaped = sanitizedSearch.replace(/[%_]/g, '\\$&');
        query = query.or(
          `name.ilike.%${escaped}%,code.ilike.%${escaped}%,contact_number.ilike.%${escaped}%`
        );
      }

      // ⭐ Sort phải được gọi SAU khi đã áp dụng tất cả filters
      // Đảm bảo sort luôn được áp dụng (mới nhất trước, nulls ở cuối)
      // ⚠️ Supabase chỉ hỗ trợ nullsFirst, không có nullsLast
      // Để đưa nulls về cuối, dùng nullsFirst: false
      query = query
        .order('latest_invoice_datetime', {
          ascending: false,
          nullsFirst: false,
        })
        .limit(2000); // ⭐ Limit để tối ưu performance

      const { data, error } = await query;

      if (error) throw error;

      // ⭐ Sort ở frontend để đảm bảo luôn được áp dụng
      // KH quen (glt_is_favorite) ghim đầu, sau đó latest_invoice_datetime DESC
      // (mới nhất trước), nulls ở cuối — compareDates parse đúng timezone
      const sortedData = (data || []).sort((a, b) => {
        const favA = a.glt_is_favorite === true;
        const favB = b.glt_is_favorite === true;
        if (favA !== favB) return favA ? -1 : 1;
        // Nếu cả hai đều null, giữ nguyên thứ tự
        if (!a.latest_invoice_datetime && !b.latest_invoice_datetime) return 0;
        // Nếu a null, đưa về cuối
        if (!a.latest_invoice_datetime) return 1;
        // Nếu b null, đưa về cuối
        if (!b.latest_invoice_datetime) return -1;
        // So sánh datetime (mới nhất trước) - dùng compareDates để parse đúng UTC
        // compareDates trả về -1 nếu date1 < date2, 1 nếu date1 > date2
        // Để sort DESC (mới nhất trước), cần đảo ngược: b so với a
        return compareDates(
          b.latest_invoice_datetime,
          a.latest_invoice_datetime
        );
      });

      return sortedData as Customer[];
    },
    enabled: !!session,
    staleTime: 30 * 1000, // Giảm xuống 30s để đảm bảo sort được áp dụng
    refetchOnWindowFocus: true,
  });
};

/**
 * Hook fetch single customer by ID từ view v_customers_admin
 * ⭐ Load đầy đủ data bao gồm recently_purchased_products (dùng cho detail page)
 *
 * @param id - Customer ID
 * @returns Query result với customer data (bao gồm recently_purchased_products)
 */
export const useCustomer = (id: string | number) => {
  const { data: session } = useSession();

  return useQuery({
    queryKey: ['customers', id],
    queryFn: async (): Promise<
      | (Customer & {
          recently_purchased_products?: RecentlyPurchasedProduct[] | null;
        })
      | null
    > => {
      if (!session) {
        throw new Error('Not authenticated');
      }

      // ⭐ Detail page: Load đầy đủ bao gồm recently_purchased_products
      const { data, error } = await supabase
        .from('v_customers_admin')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as Customer & {
        recently_purchased_products?: RecentlyPurchasedProduct[] | null;
      };
    },
    enabled: !!session && !!id,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
};

/**
 * Hook toggle ⭐ KH quen (kv_customers.glt_is_favorite)
 * Admin + staff (policy write_customers) đều dùng được.
 * Optimistic update cache list + detail, fail thì rollback.
 */
export const useToggleCustomerFavorite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      kiotvietId,
      newValue,
    }: {
      kiotvietId: number;
      newValue: boolean;
    }) => {
      const { error } = await supabase
        .from('kv_customers')
        .update({ glt_is_favorite: newValue })
        .eq('kiotviet_id', kiotvietId);

      if (error) throw error;
    },
    onMutate: async ({ kiotvietId, newValue }) => {
      // Optimistic flip trong mọi cache ['customers', ...]
      const queries = queryClient.getQueriesData<{ data?: unknown }>({
        queryKey: ['customers'],
        exact: false,
      });
      const snapshots = queries.map(([key, data]) => ({
        key,
        data,
      }));

      for (const [key, data] of queries) {
        if (!data) continue;
        const apply = (entry: Record<string, unknown>) =>
          entry.kiotviet_id === kiotvietId
            ? { ...entry, glt_is_favorite: newValue }
            : entry;
        if (Array.isArray(data)) {
          queryClient.setQueryData(key, data.map(apply));
        } else if (data && typeof data === 'object') {
          queryClient.setQueryData(key, apply(data as Record<string, unknown>));
        }
      }
      return { snapshots };
    },
    onError: (error, _vars, context) => {
      // Rollback
      context?.snapshots.forEach(({ key, data }) =>
        queryClient.setQueryData(key, data)
      );
      toast.error('Không cập nhật được KH quen', {
        description: error instanceof Error ? error.message : String(error),
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
  });
};
