/**
 * Lịch sử chi phí nhập hàng của 1 NCC.
 * Bấm một giá trị để điền vào dòng đang sửa (chưa lưu).
 */
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/utils/date';
import type { SupplierOption } from '../hooks/useSuppliers';
import {
  useSupplierSurchargeHistory,
  type SurchargeType,
} from '../hooks/useSupplierCostDefaults';

const HISTORY_LIMIT = 20;

interface SupplierCostHistoryDialogProps {
  supplier: SupplierOption | null;
  surchargeTypes: SurchargeType[];
  onOpenChange: (open: boolean) => void;
  onPick: (code: string, value: number) => void;
}

export const SupplierCostHistoryDialog = ({
  supplier,
  surchargeTypes,
  onOpenChange,
  onPick,
}: SupplierCostHistoryDialogProps) => {
  const {
    data: history = {},
    isLoading,
    error,
  } = useSupplierSurchargeHistory(supplier?.kiotviet_id, HISTORY_LIMIT);

  return (
    <Dialog open={!!supplier} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Lịch sử chi phí — {supplier?.name || supplier?.code || ''}
          </DialogTitle>
          <DialogDescription>
            Tối đa {HISTORY_LIMIT} lần gần nhất mỗi loại. Bấm một giá trị để
            điền vào ô đang sửa.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="text-sm text-destructive">
            Không tải được lịch sử chi phí.
          </p>
        ) : isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {surchargeTypes.map(t => {
              const entries = history[t.code] ?? [];
              return (
                <div key={t.code} className="space-y-2">
                  <p className="text-sm font-medium">{t.label}</p>
                  <ScrollArea className="h-72 rounded-md border">
                    {entries.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        Chưa có lịch sử
                      </p>
                    ) : (
                      <div className="divide-y">
                        {entries.map(h => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => onPick(t.code, h.value)}
                            className="flex w-full flex-col px-3 py-2 text-left transition-colors hover:bg-muted"
                          >
                            <span className="text-sm font-medium tabular-nums">
                              {h.value.toLocaleString('vi-VN')}đ
                              {h.po_code && (
                                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                  {h.po_code}
                                </span>
                              )}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatDate(h.created_at)}
                              {h.note ? ` · ${h.note}` : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
