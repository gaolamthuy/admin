/**
 * Trang cấu hình chi phí nhập hàng mặc định theo NCC (chỉ admin).
 * Màn tạo đơn dùng các giá trị này để điền sẵn và không ghi đè lại.
 *
 * @module pages/purchase-orders/SupplierCosts
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { SupplierCostHistoryDialog } from './components/SupplierCostHistoryDialog';
import {
  SupplierCostRow,
  type SupplierCostDraft,
} from './components/SupplierCostRow';
import {
  getCostErrorMessage,
  getSavedCostNote,
  toSurchargeValues,
  useAllSupplierCostDefaults,
  useSaveSupplierCosts,
  useSurchargeTypes,
} from './hooks/useSupplierCostDefaults';
import { useSupplierFavorites } from './hooks/useSupplierFavorites';
import { useSuppliers, type SupplierOption } from './hooks/useSuppliers';

// Bỏ dấu để tìm kiếm tiếng Việt dễ hơn
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();

export const SupplierCosts = () => {
  const navigate = useNavigate();
  const {
    suppliers,
    loading: suppliersLoading,
    error: suppliersError,
  } = useSuppliers(true);
  const { data: favoriteIds = [] } = useSupplierFavorites();
  const types = useSurchargeTypes();
  const { surchargeTypes } = types;
  const costs = useAllSupplierCostDefaults();
  const saveCosts = useSaveSupplierCosts();

  const [search, setSearch] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(true);
  // Bản nháp theo NCC — giữ lại cả khi dòng bị ẩn bởi bộ lọc
  const [drafts, setDrafts] = useState<Record<number, SupplierCostDraft>>({});
  const [savingIds, setSavingIds] = useState<number[]>([]);
  const [historySupplier, setHistorySupplier] = useState<SupplierOption | null>(
    null
  );

  const enriched = useMemo(() => {
    const favoriteSet = new Set(favoriteIds);
    return suppliers
      .map(s => ({ ...s, is_favorite: favoriteSet.has(s.kiotviet_id) }))
      .sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite));
  }, [suppliers, favoriteIds]);

  const hasAnyFavorite = enriched.some(s => s.is_favorite);
  const showFavoritesOnly = onlyFavorites && hasAnyFavorite;

  const visible = useMemo(() => {
    const keyword = normalize(search);
    return enriched.filter(s => {
      if (showFavoritesOnly && !s.is_favorite) return false;
      if (!keyword) return true;
      return normalize(`${s.name ?? ''} ${s.code ?? ''}`).includes(keyword);
    });
  }, [enriched, search, showFavoritesOnly]);

  const getSaved = (supplierId: number) => {
    const defaults = costs.data?.[supplierId] ?? [];
    const { note, updatedAt } = getSavedCostNote(defaults);
    return {
      draft: {
        values: toSurchargeValues(surchargeTypes, defaults),
        note: note ?? '',
      } as SupplierCostDraft,
      updatedAt,
    };
  };

  const isDirty = (draft: SupplierCostDraft, saved: SupplierCostDraft) =>
    draft.note.trim() !== saved.note.trim() ||
    surchargeTypes.some(
      t => (draft.values[t.code] || 0) !== (saved.values[t.code] || 0)
    );

  const updateDraft = (supplierId: number, draft: SupplierCostDraft) =>
    setDrafts(prev => ({ ...prev, [supplierId]: draft }));

  const clearDraft = (supplierId: number) =>
    setDrafts(prev => {
      const next = { ...prev };
      delete next[supplierId];
      return next;
    });

  const handleSave = async (supplier: SupplierOption) => {
    const supplierId = supplier.kiotviet_id;
    const draft = drafts[supplierId];
    if (!draft || savingIds.includes(supplierId)) return;

    const values: Record<string, number> = {};
    surchargeTypes.forEach(t => {
      values[t.code] = draft.values[t.code] || 0;
    });

    setSavingIds(prev => [...prev, supplierId]);
    try {
      await saveCosts.mutateAsync({
        supplier_kiotviet_id: supplierId,
        values,
        note: draft.note.trim() || null,
      });
      clearDraft(supplierId);
      toast.success(
        `Đã lưu chi phí cho ${supplier.name || supplier.code || 'NCC'}`
      );
    } catch (e) {
      toast.error('Lưu chi phí thất bại', {
        description: getCostErrorMessage(e),
      });
    } finally {
      setSavingIds(prev => prev.filter(id => id !== supplierId));
    }
  };

  const handlePickHistory = (code: string, value: number) => {
    if (!historySupplier) return;
    const supplierId = historySupplier.kiotviet_id;
    if (savingIds.includes(supplierId)) return;
    const current = drafts[supplierId] ?? getSaved(supplierId).draft;
    updateDraft(supplierId, {
      ...current,
      values: { ...current.values, [code]: value },
    });
    setHistorySupplier(null);
  };

  const unsavedCount = Object.entries(drafts).filter(([id, draft]) =>
    isDirty(draft, getSaved(Number(id)).draft)
  ).length;

  const loading = suppliersLoading || types.isLoading || costs.isLoading;
  const loadError =
    suppliersError ||
    (types.error &&
      surchargeTypes.length === 0 &&
      getCostErrorMessage(types.error)) ||
    (costs.error && !costs.data && getCostErrorMessage(costs.error));

  return (
    <div className="container mx-auto space-y-6 py-6">
      <Button variant="ghost" onClick={() => navigate('/purchase-orders')}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Quay lại
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Chi phí nhập hàng theo nhà cung cấp</CardTitle>
          <CardDescription>
            Mức mặc định được điền sẵn khi tạo đơn nhập. Số 0 = không áp dụng.
            Bấm tên nhà cung cấp để xem lịch sử.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Tìm nhà cung cấp..."
                aria-label="Tìm nhà cung cấp"
                className="pl-8"
              />
            </div>
            <Button
              variant={showFavoritesOnly ? 'default' : 'outline'}
              className="gap-1.5"
              onClick={() => setOnlyFavorites(v => !v)}
              disabled={!hasAnyFavorite}
            >
              <Star
                className={cn('h-4 w-4', showFavoritesOnly && 'fill-current')}
              />
              Yêu thích
            </Button>
          </div>

          {unsavedCount > 0 && (
            <p className="text-sm text-primary">
              Có {unsavedCount} nhà cung cấp chưa lưu thay đổi.
            </p>
          )}

          {loadError ? (
            <Alert variant="destructive">
              <AlertTitle>Không tải được dữ liệu chi phí</AlertTitle>
              <AlertDescription>
                <p>{loadError}</p>
                {!suppliersError && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => {
                      types.refetch();
                      costs.refetch();
                    }}
                  >
                    Thử lại
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Không có nhà cung cấp nào phù hợp.
            </p>
          ) : (
            <div className="space-y-3">
              {visible.map(supplier => {
                const supplierId = supplier.kiotviet_id;
                const { draft: saved, updatedAt } = getSaved(supplierId);
                const draft = drafts[supplierId] ?? saved;
                return (
                  <SupplierCostRow
                    key={supplierId}
                    supplier={supplier}
                    surchargeTypes={surchargeTypes}
                    draft={draft}
                    updatedAt={updatedAt}
                    dirty={isDirty(draft, saved)}
                    saving={savingIds.includes(supplierId)}
                    onChange={next => updateDraft(supplierId, next)}
                    onSave={() => handleSave(supplier)}
                    onCancel={() => clearDraft(supplierId)}
                    onShowHistory={() => setHistorySupplier(supplier)}
                  />
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <SupplierCostHistoryDialog
        supplier={historySupplier}
        surchargeTypes={surchargeTypes}
        onOpenChange={open => {
          if (!open) setHistorySupplier(null);
        }}
        onPick={handlePickHistory}
      />
    </div>
  );
};

export default SupplierCosts;
