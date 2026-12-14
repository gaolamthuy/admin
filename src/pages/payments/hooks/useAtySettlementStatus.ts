/**
 * useAtySettlementStatus — đọc trạng thái gạch nợ ATY của nhiều giao dịch 1 lần
 * từ glt_debt_settlements (Supabase, RLS read cho admin). Dùng để hiện trạng thái
 * ngay trên dòng "Gạch nợ ATY" mà không phải mở dialog / gọi Windmill.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type AtySettlementState = 'settled' | 'pending' | 'none';

export interface AtySettlementStatus {
  state: AtySettlementState;
  invoiceCodes: string[];
  kvPaymentCodes: string[];
}

interface SettlementRow {
  glt_payment_id: string;
  invoice_code: string;
  status: string;
  kv_payment_code: string | null;
}

export const ATY_SETTLEMENTS_KEY = 'aty-settlements';

export const useAtySettlementStatus = (paymentIds: string[]) => {
  const ids = [...new Set(paymentIds)].sort();
  return useQuery({
    queryKey: [ATY_SETTLEMENTS_KEY, ids],
    enabled: ids.length > 0,
    staleTime: 30 * 1000,
    queryFn: async (): Promise<Map<string, AtySettlementStatus>> => {
      const { data, error } = await supabase
        .from('glt_debt_settlements')
        .select('glt_payment_id, invoice_code, status, kv_payment_code')
        .in('glt_payment_id', ids);
      if (error) throw error;

      const map = new Map<string, AtySettlementStatus>();
      for (const row of (data ?? []) as SettlementRow[]) {
        const cur = map.get(row.glt_payment_id) ?? {
          state: 'none' as AtySettlementState,
          invoiceCodes: [],
          kvPaymentCodes: [],
        };
        cur.invoiceCodes.push(row.invoice_code);
        if (row.status === 'settled') {
          cur.state = 'settled';
          if (row.kv_payment_code) cur.kvPaymentCodes.push(row.kv_payment_code);
        } else if (row.status === 'pending' && cur.state !== 'settled') {
          cur.state = 'pending';
        }
        map.set(row.glt_payment_id, cur);
      }
      return map;
    },
  });
};
