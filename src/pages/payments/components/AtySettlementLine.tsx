/**
 * AtySettlementLine — 1 dòng mở dialog gợi ý gạch nợ ATY, nhúng trong card
 * giao dịch aty (admin-only). Hiện trạng thái từ glt_debt_settlements:
 * - settled: đã lập phiếu thu trên KV (kèm mã TT…)
 * - pending: khớp chắc chắn, chờ duyệt
 * - none: chưa có ghi nhận — mở dialog để xem gợi ý / gạch tay
 */

import { CheckCircle2, FileCheck2, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AtySettlementStatus } from '../hooks/useAtySettlementStatus';

const STYLES = {
  settled: {
    box: 'border-emerald-500 bg-emerald-500/5 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400',
    arrow: 'text-emerald-400',
    Icon: CheckCircle2,
  },
  manual: {
    box: 'border-emerald-500/60 bg-emerald-500/[0.03] text-emerald-700/80 hover:bg-emerald-500/10 dark:text-emerald-400/80',
    arrow: 'text-emerald-400/70',
    Icon: CheckCircle2,
  },
  pending: {
    box: 'border-amber-500 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-400',
    arrow: 'text-amber-400',
    Icon: ShieldCheck,
  },
  none: {
    box: 'border-sky-500 bg-sky-500/5 text-sky-700 hover:bg-sky-500/10',
    arrow: 'text-sky-400',
    Icon: FileCheck2,
  },
} as const;

export function AtySettlementLine({
  onOpen,
  status,
  handleStatus,
  loading = false,
}: {
  onOpen: () => void;
  status?: AtySettlementStatus;
  /** glt_payment.handle_status — 'settled_manual' = admin đã gạch tay trên KV */
  handleStatus?: string | null;
  loading?: boolean;
}) {
  // Settlement tự động (glt_debt_settlements) ưu tiên hơn đánh dấu tay
  const state: keyof typeof STYLES =
    status && status.state !== 'none'
      ? status.state
      : handleStatus === 'settled_manual'
        ? 'manual'
        : 'none';
  const { box, arrow, Icon } = STYLES[state];
  const invoices = status?.invoiceCodes.join(', ') ?? '';

  const label =
    state === 'settled'
      ? `Đã gạch nợ${status?.kvPaymentCodes.length ? ` · ${status.kvPaymentCodes.join(', ')}` : ''}`
      : state === 'manual'
        ? 'Đã gạch nợ · xử lí tay'
        : state === 'pending'
          ? `Chờ duyệt gạch nợ · ${invoices}`
          : loading
            ? 'Gạch nợ ATY…'
            : 'Gạch nợ ATY · chưa xử lý';

  const title =
    state === 'settled'
      ? `Đã lập phiếu thu trên KiotViet cho ${invoices}`
      : state === 'manual'
        ? 'Admin đã gạch tay trên KiotViet'
        : state === 'pending'
          ? `Khớp chắc chắn ${invoices} — mở để duyệt & gạch nợ`
          : 'Chưa có ghi nhận gạch nợ — mở để xem gợi ý (có thể đã gạch tay trên KiotViet)';

  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation();
        onOpen();
      }}
      className={cn(
        'mt-1 flex w-full items-center gap-1.5 rounded-md border-l-2 px-2 py-1.5 text-left text-[11px] font-medium transition-colors',
        box
      )}
      title={title}
    >
      <Icon className="size-3.5 shrink-0" />
      <span className="truncate">{label}</span>
      <span className={cn('ml-auto shrink-0', arrow)}>→</span>
    </button>
  );
}

export default AtySettlementLine;
