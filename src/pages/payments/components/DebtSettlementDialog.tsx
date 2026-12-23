/**
 * DebtSettlementDialog — gạch nợ ATY.
 * 3 chế độ:
 * - ĐÃ GẠCH (kv-receipt / manual): KiotViet đã có phiếu thu chứa mã FT, hoặc
 *   admin đã đánh dấu tay → chỉ hiện phiếu thu, không gợi ý gì thêm.
 * - CONFIDENT (mã HĐĐT/HD khớp): hiện nút "Duyệt & gạch nợ" → Windmill
 *   settle_aty_debt POST /payments lên KiotViet, tự lập phiếu thu.
 * - SUGGESTION-ONLY (fallback): copy station như cũ — admin tạo phiếu thu tay
 *   trên KiotViet portal.
 */

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useAtySuggestion } from '../hooks/useAtySuggestion';
import { useSettleDebt } from '../hooks/useSettleDebt';
import { MarkManualForm } from './MarkManualForm';

const fmtVnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

/** Link tới phiếu thu trên KiotViet portal, vd TT015997 */
const kvCashFlowUrl = (code: string) =>
  `https://gaolamthuy.kiotviet.vn/man/#/CashFlow?Code=${encodeURIComponent(code)}`;

const MATCH_LABELS: Record<string, string> = {
  'kv-receipt': 'Phiếu thu KiotViet',
  manual: 'Đánh dấu tay',
  einvoice: 'Mã HĐĐT',
  'invoice-code': 'Mã hóa đơn',
  'exact-amount': 'Đúng số tiền',
  'aty-range': 'Khoảng ngày',
  fifo: 'Phỏng đoán',
};

/** 'YYYY-MM-DD' → 'DD/MM/YYYY' (không qua Date để tránh lệch múi giờ) */
const fmtYmd = (ymd: string) => {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ymd;
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  });

const fmtDateFull = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

function CopyRow({
  label,
  value,
  long = false,
}: {
  label: string;
  value: string;
  long?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex items-center gap-2 rounded-md border p-2">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p
          className={cn(
            'font-mono text-xs',
            long
              ? 'max-h-24 overflow-y-auto break-all whitespace-pre-wrap'
              : 'truncate'
          )}
          title={value}
        >
          {value}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="h-7 shrink-0 gap-1 px-2 text-[11px]"
        onClick={handleCopy}
      >
        {copied ? (
          <Check className="size-3 text-green-600" />
        ) : (
          <Copy className="size-3" />
        )}
        {copied ? 'Đã copy' : 'Copy'}
      </Button>
    </div>
  );
}

export function DebtSettlementDialog({
  paymentRef,
  open,
  onOpenChange,
}: {
  paymentRef: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: sug, isLoading } = useAtySuggestion(open ? paymentRef : null);
  const settleDebt = useSettleDebt();
  const confident = !!sug?.matched && sug.settlement_id != null;
  // Dialog luôn mounted — reset kết quả gạch nợ khi chuyển sang CK khác
  const { reset: resetSettle } = settleDebt;
  useEffect(() => {
    resetSettle();
  }, [paymentRef, resetSettle]);
  const settled = sug?.settlement_status === 'settled' || settleDebt.isSuccess;
  // Lấy ngay từ response gạch nợ, không chờ suggestion refetch
  const kvPaymentCode =
    sug?.kv_payment_code ?? settleDebt.data?.kv_payment_code ?? null;
  // CK đã có phiếu thu trên KV nhưng tổng tiền không khớp CK
  const receiptMismatch =
    !!sug?.matched && sug.match_how === 'kv-receipt' && sug.diff !== 0;
  const isGuess = !!sug?.matched && sug.match_how === 'fifo';
  // 1 CK có thể nằm trong nhiều phiếu thu
  const receiptCodes = [
    ...new Set([
      ...(kvPaymentCode ? kvPaymentCode.split(', ') : []),
      ...(sug?.receipts ?? []).map(r => r.code),
    ]),
  ];
  const canListInvoices =
    !!sug?.matched &&
    !isGuess &&
    sug.invoices.length > 0 &&
    sug.sum_remaining === sug.amount;
  // Mã HĐĐT/HD khớp nhưng tiền lệch → backend không tạo settlement
  const codeMismatch =
    !!sug?.matched &&
    (sug.match_how === 'einvoice' || sug.match_how === 'invoice-code') &&
    sug.settlement_id == null &&
    sug.sum_remaining > 0;
  const title = !sug?.matched
    ? 'Gợi ý gạch nợ ATY'
    : settled
      ? '✅ Đã gạch nợ ATY'
      : confident
        ? '🎯 Khớp chắc chắn — chờ duyệt'
        : codeMismatch
          ? '⚠️ Mã khớp nhưng tiền lệch'
          : receiptMismatch
            ? '⚠️ Có phiếu thu nhưng tiền lệch'
            : isGuess
              ? '🤔 Chưa xác định được đơn hàng'
              : '🧾 Gợi ý gạch nợ ATY';

  const handleSettle = () => {
    if (sug?.settlement_id == null) return;
    settleDebt.mutate(sug.settlement_id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {settled
              ? 'CK này đã được gạch nợ — không cần tạo thêm phiếu thu'
              : receiptMismatch
                ? 'Kiểm tra lại phiếu thu trên KiotViet trước khi tạo thêm'
                : confident
                  ? `Mã ${sug.match_how === 'einvoice' ? 'HĐĐT' : 'hóa đơn'} khớp — bấm "Duyệt & gạch nợ", hệ thống tự lập phiếu thu trên KiotViet`
                  : 'Copy thông tin bên dưới rồi tạo phiếu thu trên KiotViet'}
            {sug?.matched ? ` — ${sug.customer_name ?? sug.customer_code}` : ''}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : !sug?.matched ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {sug?.reason ?? 'Không phải giao dịch ATY'}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[10px]">
                {MATCH_LABELS[sug.match_how] ?? sug.match_how}
                {sug.range_start && sug.range_end
                  ? ` ${fmtDate(sug.range_start)}→${fmtDate(sug.range_end)}`
                  : ''}
              </Badge>
              {sug.live ? (
                <Badge variant="outline" className="text-[10px]">
                  live KV
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-orange-500/50 text-[10px] text-orange-600"
                  title="KiotViet API lỗi — dùng dữ liệu DB, có thể chưa cập nhật"
                >
                  DB (có thể cũ)
                </Badge>
              )}
              {sug.is_test && (
                <Badge
                  variant="outline"
                  className="border-purple-500/50 text-[10px] text-purple-600"
                >
                  TEST
                </Badge>
              )}
              {sug.diff !== 0 && (
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px]',
                    sug.diff < 0
                      ? 'border-orange-500/50 text-orange-600'
                      : 'border-blue-500/50 text-blue-600'
                  )}
                >
                  {/* diff = CK − tổng đơn: dương = thừa, âm = thiếu */}
                  {sug.diff > 0
                    ? `CK thừa ${fmtVnd(sug.diff)}`
                    : `CK thiếu ${fmtVnd(-sug.diff)}`}
                </Badge>
              )}
            </div>

            {receiptCodes.map(code => (
              <a
                key={code}
                href={kvCashFlowUrl(code)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-400"
              >
                <CheckCircle2 className="size-4 shrink-0" />
                <span>
                  Phiếu thu <span className="font-mono">{code}</span> — xem trên
                  KiotViet
                </span>
                <ExternalLink className="ml-auto size-3.5 shrink-0" />
              </a>
            ))}

            {isGuess && (
              <div className="flex gap-2 rounded-md border border-orange-500/50 bg-orange-500/10 p-2 text-xs text-orange-700 dark:text-orange-400">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>
                  Chỉ là phỏng đoán theo đơn nợ cũ nhất, có thể sai đơn. Đối
                  chiếu trên KiotViet trước khi gạch.
                </p>
              </div>
            )}

            {codeMismatch && (
              <div className="flex gap-2 rounded-md border border-orange-500/50 bg-orange-500/10 p-2 text-xs text-orange-700 dark:text-orange-400">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>
                  Mã {MATCH_LABELS[sug.match_how]} khớp{' '}
                  <span className="font-mono">{sug.invoices[0]?.code}</span>{' '}
                  nhưng CK {fmtVnd(sug.amount)} ≠ còn nợ{' '}
                  {fmtVnd(sug.sum_remaining)}. Không tự gạch được — kiểm tra rồi
                  tạo phiếu thu tay trên KiotViet.
                </p>
              </div>
            )}

            {!settled && !receiptMismatch && (
              <div className="space-y-2">
                {/* Chỉ liệt kê đơn vào mô tả khi CK khớp trọn tổng còn lại —
                  ngược lại copy ref trần, tránh dán sai list vào phiếu thu. */}
                <CopyRow
                  label={`Mô tả${canListInvoices ? ' (kèm gạch nợ đơn hàng)' : ''}`}
                  value={
                    canListInvoices
                      ? `${sug.ref}\ngạch nợ cho đơn hàng ${sug.invoices
                          .map(
                            inv =>
                              `${inv.code} (${fmtDateFull(inv.purchase_date)})`
                          )
                          .join(' + ')}`.slice(0, 500)
                      : sug.ref
                  }
                  long
                />
                <CopyRow label="Số tiền" value={String(sug.amount)} />
                {sug.received_str && (
                  <CopyRow label="Thời gian" value={sug.received_str} />
                )}
              </div>
            )}

            {sug.invoices.length > 0 ? (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-[10px] text-muted-foreground">
                    <th className="py-1 pr-2 font-medium">
                      {settled || receiptMismatch
                        ? 'Đơn hàng đã gạch'
                        : isGuess
                          ? 'Đơn phỏng đoán'
                          : 'Đơn hàng cần thu'}
                    </th>
                    <th className="py-1 pr-2 font-medium">Ngày</th>
                    <th className="py-1 pr-2 text-right font-medium">Tổng</th>
                    <th className="py-1 text-right font-medium">Còn lại</th>
                  </tr>
                </thead>
                <tbody>
                  {sug.invoices.map(inv => (
                    <tr
                      key={inv.code}
                      className={cn(
                        'border-b last:border-0',
                        inv.remaining === sug.amount &&
                          'font-semibold text-emerald-500'
                      )}
                      title={
                        inv.remaining === sug.amount
                          ? 'Khớp đúng số tiền CK'
                          : undefined
                      }
                    >
                      <td className="py-1.5 pr-2 font-mono">{inv.code}</td>
                      <td className="py-1.5 pr-2 text-muted-foreground">
                        {fmtYmd(inv.purchase_date)}
                      </td>
                      <td className="py-1.5 pr-2 text-right text-muted-foreground">
                        {fmtVnd(inv.total)}
                      </td>
                      <td className="py-1.5 text-right font-semibold">
                        {fmtVnd(inv.remaining)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : settled ? null : (
              <p className="text-xs italic text-muted-foreground">
                Các đơn hàng trong khoảng này đã trả đủ trên KiotViet — CK có
                thể đã được gạch rồi
              </p>
            )}

            {sug.notes.length > 0 && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {sug.notes.join(' | ')}
              </p>
            )}

            {!settled && !confident && (
              <MarkManualForm key={sug.ref} paymentRef={sug.ref} />
            )}
          </div>
        )}

        <DialogFooter>
          {confident && (
            <Button
              size="sm"
              className="gap-1.5"
              disabled={settleDebt.isPending || settled}
              onClick={handleSettle}
            >
              {settleDebt.isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Đang gạch nợ...
                </>
              ) : settled ? (
                <>
                  <CheckCircle2 className="size-3.5" />
                  Đã gạch {kvPaymentCode ?? ''}
                </>
              ) : (
                <>
                  <ShieldCheck className="size-3.5" />
                  Duyệt & gạch nợ
                </>
              )}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default DebtSettlementDialog;
