/**
 * Một dòng cấu hình chi phí nhập hàng của 1 NCC.
 * Desktop: dạng hàng ngang. Mobile: xếp dọc dạng thẻ.
 */
import { Check, History, Loader2, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { formatDate } from '@/utils/date';
import type { SupplierOption } from '../hooks/useSuppliers';
import type { SurchargeType } from '../hooks/useSupplierCostDefaults';

export interface SupplierCostDraft {
  values: Record<string, number>;
  note: string;
}

interface SupplierCostRowProps {
  supplier: SupplierOption;
  surchargeTypes: SurchargeType[];
  draft: SupplierCostDraft;
  updatedAt: string | null;
  dirty: boolean;
  saving: boolean;
  onChange: (draft: SupplierCostDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  onShowHistory: () => void;
}

export const SupplierCostRow = ({
  supplier,
  surchargeTypes,
  draft,
  updatedAt,
  dirty,
  saving,
  onChange,
  onSave,
  onCancel,
  onShowHistory,
}: SupplierCostRowProps) => {
  const id = supplier.kiotviet_id;
  const name = supplier.name || supplier.code || 'Không tên';
  const total = surchargeTypes.reduce(
    (sum, t) => sum + (draft.values[t.code] || 0),
    0
  );

  return (
    <div
      role="group"
      aria-label={name}
      className={cn(
        '@container rounded-lg border p-4',
        dirty && 'border-primary/60 bg-primary/5'
      )}
    >
      <div className="grid gap-3 @lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] @5xl:grid-cols-[minmax(11rem,1.2fr)_minmax(14rem,2fr)_6rem_minmax(9rem,1.2fr)_auto] @5xl:items-end">
        <button
          type="button"
          onClick={onShowHistory}
          className="min-w-0 text-left hover:text-primary @lg:col-span-2 @5xl:col-span-1"
          title="Xem lịch sử chi phí"
        >
          <span className="flex items-center gap-1.5 font-medium">
            {supplier.is_favorite && (
              <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />
            )}
            <span className="truncate">{name}</span>
            <History className="size-3.5 shrink-0 text-muted-foreground" />
          </span>
          <span className="block text-xs text-muted-foreground">
            {supplier.code && `${supplier.code} · `}
            {updatedAt ? `Cập nhật ${formatDate(updatedAt)}` : 'Chưa cấu hình'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          {surchargeTypes.map(t => (
            <div key={t.code} className="space-y-1">
              <Label htmlFor={`cost-${id}-${t.code}`} className="text-xs">
                {t.label}
              </Label>
              <CurrencyInput
                id={`cost-${id}-${t.code}`}
                value={draft.values[t.code] ?? 0}
                placeholder="0"
                disabled={saving}
                onValueChange={value =>
                  onChange({
                    ...draft,
                    values: { ...draft.values, [t.code]: value },
                  })
                }
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 @lg:block @lg:space-y-1">
          <p className="text-xs text-muted-foreground">Tổng</p>
          <p className="flex items-center text-sm font-medium tabular-nums @lg:h-9">
            {total.toLocaleString('vi-VN')}đ
          </p>
        </div>

        <div className="space-y-1">
          <Label htmlFor={`cost-${id}-note`} className="text-xs">
            Ghi chú
          </Label>
          <Input
            id={`cost-${id}-note`}
            value={draft.note}
            placeholder="vd: tăng giá xăng"
            disabled={saving}
            onChange={e => onChange({ ...draft, note: e.target.value })}
          />
        </div>

        <div className="flex items-end gap-2 @5xl:justify-end">
          <Button
            size="sm"
            className="h-9"
            onClick={onSave}
            disabled={!dirty || saving}
          >
            {saving ? (
              <Loader2 className="mr-1 size-3.5 animate-spin" />
            ) : (
              <Check className="mr-1 size-3.5" />
            )}
            Lưu
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-9"
            onClick={onCancel}
            disabled={!dirty || saving}
          >
            <X className="mr-1 size-3.5" />
            Hủy
          </Button>
        </div>
      </div>
    </div>
  );
};
