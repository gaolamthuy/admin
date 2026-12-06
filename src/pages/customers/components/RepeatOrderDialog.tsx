/**
 * RepeatOrderDialog — tạo hóa đơn y như đơn lần trước của khách.
 * List items của HĐ hoàn thành gần nhất, mặc định số lượng nguyên bản,
 * admin chỉnh số lượng / bỏ món từng dòng rồi tạo HĐ hoàn tất trên KV
 * (trừ tồn kho + vào công nợ ngay). Giá giữ nguyên giá đơn cũ.
 *
 * Flow: input → confirm (tổng tiền + cảnh báo) → tạo qua Windmill
 * (f/frontend_admin/create_invoice) → success (mã HĐ + in).
 *
 * @module pages/customers/components/RepeatOrderDialog
 */

import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AlertTriangle, CheckCircle2, Loader2, Printer, X } from 'lucide-react';
import { formatDateTime } from '@/utils/date';
import { useCreateRepeatInvoice } from '../hooks/useCreateRepeatInvoice';
import type {
  CreateRepeatInvoiceResult,
  CreateRepeatInvoicePayload,
} from '../hooks/useCreateRepeatInvoice';
import { usePrintInvoice } from '@/pages/invoices/hooks/usePrintInvoice';
import type { LastInvoice } from '../hooks/useLastInvoice';

interface RepeatOrderDialogProps {
  isOpen: boolean;
  onClose: () => void;
  customerKiotvietId: number;
  customerName?: string | null;
  lastInvoice: LastInvoice | null;
  lastInvoiceLoading?: boolean;
}

interface EditableRow {
  product_code: string;
  product_name: string;
  quantityStr: string;
  price: number;
  discount: number;
  originalQuantity: number;
}

const fmt = (n: number | null | undefined) =>
  n != null ? Math.round(n).toLocaleString('vi-VN') : '-';

const formatError = (e: unknown): string => {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  return String(e);
};

export const RepeatOrderDialog: React.FC<RepeatOrderDialogProps> = ({
  isOpen,
  onClose,
  customerKiotvietId,
  customerName,
  lastInvoice,
  lastInvoiceLoading,
}) => {
  const [rows, setRows] = React.useState<EditableRow[]>([]);
  const [phase, setPhase] = React.useState<'input' | 'confirm' | 'success'>(
    'input'
  );
  const [errorMsg, setErrorMsg] = React.useState('');
  const [result, setResult] = React.useState<CreateRepeatInvoiceResult | null>(
    null
  );

  const { createRepeatInvoice, isSubmitting } = useCreateRepeatInvoice();
  const { printInvoice } = usePrintInvoice();

  // Prefill khi mở dialog
  React.useEffect(() => {
    if (isOpen) {
      setRows(
        (lastInvoice?.items ?? []).map(it => ({
          product_code: it.product_code,
          product_name: it.product_name,
          quantityStr: String(it.quantity),
          price: it.price,
          discount: it.discount ?? 0,
          originalQuantity: it.quantity,
        }))
      );
      setPhase('input');
      setResult(null);
      setErrorMsg('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const parsedRows = rows
    .map(r => ({ ...r, quantity: Number(r.quantityStr) }))
    .filter(r => Number.isFinite(r.quantity) && r.quantity > 0);

  const total = parsedRows.reduce(
    (sum, r) => sum + r.quantity * r.price - r.discount,
    0
  );

  const setQuantity = (idx: number, value: string) => {
    setRows(prev =>
      prev.map((r, i) =>
        i === idx ? { ...r, quantityStr: value.replace(/[^\d.]/g, '') } : r
      )
    );
  };

  const removeRow = (idx: number) => {
    setRows(prev => prev.filter((_, i) => i !== idx));
  };

  const handleContinue = () => {
    if (!lastInvoice || parsedRows.length === 0) return;
    setPhase('confirm');
    setErrorMsg('');
  };

  const handleCreate = async () => {
    if (!lastInvoice || parsedRows.length === 0) return;
    setErrorMsg('');
    try {
      const payload: CreateRepeatInvoicePayload = {
        customer_kiotviet_id: customerKiotvietId,
        items: parsedRows.map(r => ({
          product_code: r.product_code,
          quantity: r.quantity,
          price: r.price,
          ...(r.discount > 0 ? { discount: r.discount } : {}),
        })),
        ...(lastInvoice.branch_id != null
          ? { branch_id: lastInvoice.branch_id }
          : {}),
        ...(lastInvoice.sold_by_id != null
          ? { sold_by_id: lastInvoice.sold_by_id }
          : {}),
      };
      const r = await createRepeatInvoice(payload);
      setResult(r);
      setPhase('success');
    } catch (e) {
      setErrorMsg(formatError(e));
      setPhase('confirm');
    }
  };

  const handlePrint = () => {
    if (!result) return;
    void printInvoice(result.invoice_id);
  };

  const noValidRows = parsedRows.length === 0;
  const changedQty = parsedRows.some(r => r.quantity !== r.originalQuantity);

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader className="min-w-0">
          <DialogTitle>Tạo đơn như lần trước</DialogTitle>
          <DialogDescription className="break-words">
            <span className="font-semibold">{customerName}</span>
            {lastInvoice && (
              <span className="text-xs text-muted-foreground ml-2">
                Đơn gốc {lastInvoice.code || `#${lastInvoice.id}`} ·{' '}
                {formatDateTime(lastInvoice.purchase_date)}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {lastInvoiceLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang tải đơn lần trước...
          </div>
        ) : !lastInvoice ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Khách chưa có hóa đơn hoàn thành nào — không có đơn lần trước để lặp
            lại.
          </div>
        ) : phase === 'success' && result ? (
          /* ── Màn hình thành công ── */
          <div className="min-w-0 space-y-4 py-2">
            <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-medium">
                Đã tạo hóa đơn hoàn tất trên KiotViet:{' '}
                {result.invoice_code ?? `#${result.invoice_id}`}
              </span>
            </div>
            <div className="rounded-lg border p-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tổng tiền:</span>
                <span className="font-semibold tabular-nums">
                  {fmt(result.total ?? total)} đ
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Số món:</span>
                <span className="tabular-nums">
                  {result.lines?.length ?? parsedRows.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Đồng bộ về app:</span>
                <span
                  className={
                    result.sync?.ok
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-muted-foreground'
                  }
                >
                  {result.sync?.ok ? 'Đã đồng bộ' : 'Chờ sync định kỳ'}
                </span>
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              HĐ đã trừ tồn kho và vào công nợ khách. Kiểm tra lại trên KiotViet
              nếu cần chỉnh.
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="h-4 w-4 mr-1.5" />
                In hóa đơn
              </Button>
              <Button onClick={onClose}>Đóng</Button>
            </div>
          </div>
        ) : (
          /* ── Màn hình input / confirm ── */
          <div className="min-w-0 space-y-4 py-2">
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead className="text-right">SL cũ</TableHead>
                    <TableHead className="text-right w-28">SL mới</TableHead>
                    <TableHead className="text-right">Đơn giá</TableHead>
                    <TableHead className="text-right">Thành tiền</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, idx) => {
                    const q = Number(row.quantityStr) || 0;
                    const lineTotal = q > 0 ? q * row.price - row.discount : 0;
                    return (
                      <TableRow key={row.product_code}>
                        <TableCell className="whitespace-normal break-words font-medium">
                          {row.product_name}
                          <div className="text-xs text-muted-foreground font-mono">
                            {row.product_code}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {fmt(row.originalQuantity)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            inputMode="decimal"
                            value={row.quantityStr}
                            disabled={isSubmitting}
                            onChange={e => setQuantity(idx, e.target.value)}
                            className="h-8 w-24 font-mono text-right"
                          />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {fmt(row.price)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-semibold">
                          {lineTotal > 0 ? fmt(lineTotal) : '-'}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={isSubmitting}
                            onClick={() => removeRow(idx)}
                            title="Bỏ món này"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                {parsedRows.length} món
                {changedQty && ' (đã chỉnh số lượng)'}
              </span>
              <span className="font-semibold tabular-nums text-base">
                Tổng: {fmt(total)} đ
              </span>
            </div>

            {phase === 'confirm' && (
              <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 space-y-2">
                <div className="flex items-start gap-2 text-sm text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Hóa đơn tạo ra là <strong>hoàn tất</strong> — trừ tồn kho và
                    vào công nợ khách ngay. Tổng{' '}
                    <strong className="tabular-nums">{fmt(total)} đ</strong> ·{' '}
                    {parsedRows.length} món.
                  </span>
                </div>
                {errorMsg && (
                  <div className="text-sm text-destructive break-words">
                    Lỗi: {errorMsg}
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  Bấm "Tạo hóa đơn" lần nữa để xác nhận, hoặc "Quay lại" để
                  chỉnh.
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              {phase === 'confirm' && (
                <Button
                  variant="outline"
                  onClick={() => setPhase('input')}
                  disabled={isSubmitting}
                >
                  Quay lại
                </Button>
              )}
              <Button
                onClick={() =>
                  phase === 'confirm' ? void handleCreate() : handleContinue()
                }
                disabled={noValidRows || isSubmitting}
                title={
                  noValidRows ? 'Cần ít nhất 1 món với số lượng > 0' : undefined
                }
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                    Đang tạo hóa đơn...
                  </>
                ) : phase === 'confirm' ? (
                  'Tạo hóa đơn'
                ) : (
                  'Tiếp tục'
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RepeatOrderDialog;
