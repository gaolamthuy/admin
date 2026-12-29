/**
 * Types & hooks cho supplier cost defaults (chi phí nhập hàng: cước xe, xuống gạo...)
 * @module pages/purchase-orders/hooks/useSupplierCostDefaults
 */

import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { ensureSessionActive } from '@/lib/supabase-session';

export interface CostType {
  code: string;
  name: string;
  is_supplier_expense: boolean;
  sort_order: number;
}

export interface SupplierCostDefault {
  id: number;
  supplier_kiotviet_id: number;
  cost_type_code: string;
  cost_type_name: string;
  is_supplier_expense: boolean;
  sort_order: number;
  default_value: number;
  is_active: boolean;
  updated_at: string | null;
  note: string | null;
}

export const useCostTypes = () => {
  return useQuery({
    queryKey: ['cost-types'],
    queryFn: async (): Promise<CostType[]> => {
      const { data, error } = await supabase
        .from('glt_cost_types')
        .select('code, name, is_supplier_expense, sort_order')
        .order('sort_order');
      if (error) throw error;
      return data ?? [];
    },
  });
};

/** Loại chi phí nhập hàng dùng chung cho màn tạo đơn và trang cấu hình */
export interface SurchargeType {
  code: string;
  label: string;
}

// Dự phòng khi danh mục glt_cost_types rỗng (mã CHK* từ KiotViet)
export const FALLBACK_SURCHARGE_TYPES: SurchargeType[] = [
  { code: 'CHK000002', label: 'Cước xe' },
  { code: 'CHK000001', label: 'Xuống gạo' },
];

/**
 * Danh sách loại chi phí nhập hàng lấy từ glt_cost_types.
 * Trong lúc tải trả về mảng rỗng; danh mục rỗng thì dùng FALLBACK_SURCHARGE_TYPES.
 */
export const useSurchargeTypes = () => {
  const query = useCostTypes();
  const surchargeTypes = useMemo<SurchargeType[]>(() => {
    if (!query.data) return [];
    if (query.data.length === 0) return FALLBACK_SURCHARGE_TYPES;
    return query.data.map(t => ({ code: t.code, label: t.name }));
  }, [query.data]);

  return {
    surchargeTypes,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
};

/** Ghi chú chung + thời điểm cập nhật gần nhất của chi phí 1 NCC */
export const getSavedCostNote = (defaults: SupplierCostDefault[]) => {
  const byNewest = defaults
    .filter(d => d.updated_at)
    .sort(
      (a, b) =>
        new Date(b.updated_at!).getTime() - new Date(a.updated_at!).getTime()
    );
  return {
    note:
      byNewest.find(d => d.note)?.note ??
      defaults.find(d => d.note)?.note ??
      null,
    updatedAt: byNewest[0]?.updated_at ?? null,
  };
};

/** Map code → giá trị mặc định cho mọi loại chi phí (thiếu = 0) */
export const toSurchargeValues = (
  types: SurchargeType[],
  defaults: SupplierCostDefault[]
): Record<string, number> => {
  const values: Record<string, number> = {};
  types.forEach(t => {
    const def = defaults.find(d => d.cost_type_code === t.code);
    values[t.code] = def ? Number(def.default_value) || 0 : 0;
  });
  return values;
};

/** Lấy thông điệp lỗi từ Error hoặc lỗi Supabase */
export const getCostErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
};

/**
 * Fetch chi phí mặc định của tất cả NCC, group theo supplier_kiotviet_id.
 * Bảng nhỏ (vài chục NCC × vài loại chi phí).
 */
export const useAllSupplierCostDefaults = () => {
  return useQuery({
    queryKey: ['supplier-cost-defaults', 'all'],
    queryFn: async (): Promise<Record<number, SupplierCostDefault[]>> => {
      await ensureSessionActive(supabase);
      const { data, error } = await supabase
        .from('v_supplier_cost_defaults')
        .select(
          'id, supplier_kiotviet_id, cost_type_code, cost_type_name, is_supplier_expense, sort_order, default_value, is_active, updated_at, note'
        )
        .eq('is_active', true)
        .order('sort_order');
      if (error) throw error;

      const grouped: Record<number, SupplierCostDefault[]> = {};
      ((data ?? []) as SupplierCostDefault[]).forEach(row => {
        (grouped[row.supplier_kiotviet_id] ??= []).push(row);
      });
      return grouped;
    },
  });
};

/**
 * Fetch default surcharges cho 1 supplier.
 * Trả về mảng (có thể rỗng nếu chưa config).
 */
export const useSupplierCostDefaults = (
  supplierKiotvietId: number | null | undefined
) => {
  return useQuery({
    queryKey: ['supplier-cost-defaults', supplierKiotvietId],
    enabled: supplierKiotvietId != null,
    // Luôn lấy bản mới nhất để nhận thay đổi từ trang cấu hình
    staleTime: 0,
    queryFn: async (): Promise<SupplierCostDefault[]> => {
      if (supplierKiotvietId == null) return [];
      await ensureSessionActive(supabase);
      const { data, error } = await supabase
        .from('v_supplier_cost_defaults')
        .select(
          'id, supplier_kiotviet_id, cost_type_code, cost_type_name, is_supplier_expense, sort_order, default_value, is_active, updated_at, note'
        )
        .eq('supplier_kiotviet_id', supplierKiotvietId)
        .eq('is_active', true)
        .order('sort_order');
      if (error) throw error;
      return data ?? [];
    },
  });
};

export interface UpsertSupplierCostDefaultInput {
  supplier_kiotviet_id: number;
  cost_type_code: string;
  default_value: number;
  note?: string | null;
}

/**
 * Upsert default value cho 1 (supplier, cost_type).
 * Dùng ở trang config.
 */
export const useUpsertSupplierCostDefault = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertSupplierCostDefaultInput) => {
      const { data: session } = await supabase.auth.getSession();
      const userId = session.session?.user?.id ?? null;

      const { data, error } = await supabase
        .from('glt_supplier_cost_defaults')
        .upsert(
          {
            supplier_kiotviet_id: input.supplier_kiotviet_id,
            cost_type_code: input.cost_type_code,
            default_value: input.default_value,
            note: input.note ?? null,
            updated_by: userId,
            is_active: true,
          },
          { onConflict: 'supplier_kiotviet_id,cost_type_code' }
        )
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['supplier-cost-defaults', variables.supplier_kiotviet_id],
      });
    },
  });
};

export interface SaveSupplierCostsInput {
  supplier_kiotviet_id: number;
  values: Record<string, number>;
  note?: string | null;
}

/**
 * Lưu toàn bộ chi phí mặc định của 1 NCC trong một lần upsert (admin).
 * Ghi chú chung được lưu giống nhau cho mọi loại chi phí.
 */
export const useSaveSupplierCosts = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SaveSupplierCostsInput) => {
      const entries = Object.entries(input.values);
      if (entries.length === 0) {
        throw new Error('Không có loại chi phí nào để lưu');
      }
      if (entries.some(([, value]) => !Number.isFinite(value) || value < 0)) {
        throw new Error('Chi phí phải là số không âm');
      }

      await ensureSessionActive(supabase);
      const { data: session } = await supabase.auth.getSession();
      const userId = session.session?.user?.id ?? null;

      const { data, error } = await supabase
        .from('glt_supplier_cost_defaults')
        .upsert(
          entries.map(([code, value]) => ({
            supplier_kiotviet_id: input.supplier_kiotviet_id,
            cost_type_code: code,
            default_value: value,
            note: input.note ?? null,
            updated_by: userId,
            is_active: true,
          })),
          { onConflict: 'supplier_kiotviet_id,cost_type_code' }
        )
        .select('id');
      if (error) throw error;
      if (!data || data.length !== entries.length) {
        throw new Error('Không lưu được chi phí (có thể thiếu quyền admin)');
      }
      return data;
    },
    // Chờ refetch xong để dòng không nháy về giá trị cũ
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['supplier-cost-defaults'] }),
  });
};

export interface SurchargeHistoryEntry {
  id: number;
  supplier_kiotviet_id: number;
  cost_type_code: string;
  value: number;
  note: string | null;
  po_code: string | null;
  created_at: string;
}

export interface SurchargeHistoryRow {
  supplier_kiotviet_id: number;
  cost_type_code: string;
  value: number;
  note?: string | null;
  po_code?: string | null;
}

/**
 * Lịch sử chi phí nhập hàng của supplier (append-only log),
 * group theo cost_type_code, mỗi loại tối đa perTypeLimit entries mới nhất.
 */
export const useSupplierSurchargeHistory = (
  supplierKiotvietId: number | null | undefined,
  perTypeLimit = 5
) => {
  return useQuery({
    queryKey: ['supplier-surcharge-history', supplierKiotvietId, perTypeLimit],
    enabled: supplierKiotvietId != null,
    staleTime: 30_000,
    queryFn: async (): Promise<Record<string, SurchargeHistoryEntry[]>> => {
      const { data, error } = await supabase
        .from('glt_supplier_surcharge_history')
        .select(
          'id, supplier_kiotviet_id, cost_type_code, value, note, po_code, created_at'
        )
        .eq('supplier_kiotviet_id', supplierKiotvietId!)
        .order('created_at', { ascending: false })
        .limit(Math.max(60, perTypeLimit * 4));
      if (error) throw error;

      const grouped: Record<string, SurchargeHistoryEntry[]> = {};
      (data ?? []).forEach(r => {
        const entry: SurchargeHistoryEntry = { ...r, value: Number(r.value) };
        const list = grouped[r.cost_type_code] ?? [];
        if (list.length < perTypeLimit) list.push(entry);
        grouped[r.cost_type_code] = list;
      });
      return grouped;
    },
  });
};

/**
 * Append rows vào lịch sử chi phí (gọi khi tạo PO thành công).
 */
export const useInsertSurchargeHistory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (rows: SurchargeHistoryRow[]) => {
      if (rows.length === 0) return;
      const { data: session } = await supabase.auth.getSession();
      const userId = session.session?.user?.id ?? null;
      const { error } = await supabase
        .from('glt_supplier_surcharge_history')
        .insert(rows.map(r => ({ ...r, created_by: userId })));
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['supplier-surcharge-history'],
      });
    },
  });
};
