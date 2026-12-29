/**
 * Purchase Order Create Page
 * Sử dụng step-based flow với usePurchaseOrderForm
 * Step 1: Chọn supplier
 * Step 2: Chọn products từ template (admin sửa template ngay tại đây)
 *
 * @module pages/purchase-orders/PurchaseOrderCreate
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePurchaseOrderForm } from './hooks/usePurchaseOrderForm';
import { useSuppliers, SupplierOption } from './hooks/useSuppliers';
import { useTemplates } from './hooks/useTemplates';
import { useCreatePurchaseOrder } from './hooks/useCreatePurchaseOrder';
import {
  useSupplierCostDefaults,
  useSupplierSurchargeHistory,
  useInsertSurchargeHistory,
  useSurchargeTypes,
  getSavedCostNote,
  toSurchargeValues,
} from './hooks/useSupplierCostDefaults';
import { useIsAdmin } from '@/hooks/useAuth';
import {
  useSupplierFavorites,
  useToggleSupplierFavorite,
} from './hooks/useSupplierFavorites';
import { SupplierSelector } from './components/SupplierSelector';
import { ProductSelector } from './components/ProductSelector';
import { SupplierTemplateDialog } from './components/SupplierTemplateDialog';
import { useSupplierPoTemplateCounts } from './hooks/useSupplierPoTemplate';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  History,
  ListChecks,
  Loader2,
  Pencil,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDate, formatDaysAgo } from '@/utils/date';

// Chi phí sửa riêng cho đơn đang tạo, gắn với 1 NCC
interface SurchargeOverride {
  supplierId: number;
  values: Record<string, number>;
  note: string;
}

/**
 * Purchase Order Create Page Component với step-based flow
 */
export const PurchaseOrderCreate = () => {
  const navigate = useNavigate();
  const { isAdmin } = useIsAdmin();

  const [isOpen] = useState(true);

  // Form state management
  const form = usePurchaseOrderForm();

  // Hooks cho data fetching
  const {
    suppliers,
    loading: suppliersLoading,
    error: suppliersError,
  } = useSuppliers(isOpen);

  // Favorites — merge is_favorite + sort favorites lên đầu
  const { data: favoriteIds = [] } = useSupplierFavorites();
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const enrichedSuppliers = useMemo(() => {
    return suppliers
      .map(s => ({ ...s, is_favorite: favoriteSet.has(s.kiotviet_id) }))
      .sort(
        (a, b) =>
          Number(Boolean(b.is_favorite)) - Number(Boolean(a.is_favorite))
      );
  }, [suppliers, favoriteSet]);

  const toggleFavorite = useToggleSupplierFavorite();

  // Số SP template theo NCC (badge trên card) — từ glt_supplier_po_templates
  const { data: templateCounts = {} } = useSupplierPoTemplateCounts();

  // Dialog soạn template (admin) — mở từ step 2
  const [templateDialogSupplier, setTemplateDialogSupplier] =
    useState<SupplierOption | null>(null);

  const handleToggleFavorite = (supplier: typeof form.selectedSupplier) => {
    if (!supplier) return;
    toggleFavorite.mutate(
      {
        supplierKiotvietId: supplier.kiotviet_id,
        favorite: !supplier.is_favorite,
      },
      {
        onError: e =>
          toast.error('Không cập nhật được yêu thích', {
            description: String(e),
          }),
      }
    );
  };

  // Tìm supplier data từ suppliers list để lấy po_template_products
  const selectedSupplierData = suppliers.find(
    s => s.kiotviet_id === form.selectedSupplier?.kiotviet_id
  );

  const {
    templates,
    loading: templatesLoading,
    error: templatesError,
  } = useTemplates(
    isOpen && form.step === 2,
    form.selectedSupplier?.kiotviet_id,
    selectedSupplierData || null
  );

  // Hook cho create purchase order (webhook với n8n)
  const {
    createPurchaseOrder,
    isSubmitting: hookSubmitting,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    errorMessage,
  } = useCreatePurchaseOrder();

  // Chống tạo trùng PO: khóa submit đồng bộ (ref) từ lúc bấm đến khi navigate xong.
  // isSubmitting của hook mở khóa ngay sau fetch, trong lúc captureSurcharges
  // còn chạy — đúng cửa sổ đó user bấm thêm lần nữa sẽ sinh 2 PO (đã xảy ra).
  const submitLockRef = useRef(false);
  const [pageSubmitting, setPageSubmitting] = useState(false);
  const isSubmitting = pageSubmitting || hookSubmitting;

  // Loại chi phí nhập hàng (mã CHK* từ KiotViet — route vào ex_return_third_party)
  const {
    surchargeTypes,
    isLoading: surchargeTypesLoading,
    error: surchargeTypesError,
    refetch: refetchSurchargeTypes,
  } = useSurchargeTypes();

  // Default surcharges của supplier đã chọn (cước xe, xuống gạo...)
  const selectedSupplierId = form.selectedSupplier?.kiotviet_id;
  const {
    data: costDefaultsData,
    isLoading: costDefaultsLoading,
    error: costDefaultsError,
    refetch: refetchCostDefaults,
  } = useSupplierCostDefaults(selectedSupplierId);
  const insertHistory = useInsertSurchargeHistory();
  const { data: surchargeHistory = {} } = useSupplierSurchargeHistory(
    form.selectedSupplier?.kiotviet_id
  );

  // Chưa có chi phí mặc định thì không cho tạo đơn, tránh gửi thiếu chi phí
  const surchargesLoading = surchargeTypesLoading || costDefaultsLoading;
  const surchargesFailed =
    (!!surchargeTypesError && surchargeTypes.length === 0) ||
    (!!costDefaultsError && !costDefaultsData);
  const surchargesBlocked = surchargesLoading || surchargesFailed;
  const visibleSurchargeTypes = surchargesBlocked ? [] : surchargeTypes;

  // Chi phí = mặc định của NCC + phần sửa riêng cho đơn này
  const [surchargeOverride, setSurchargeOverride] =
    useState<SurchargeOverride | null>(null);
  const [editingSurcharges, setEditingSurcharges] = useState(false);
  const [isTestSwitch, setIsTestSwitch] = useState(false);

  const activeOverride =
    surchargeOverride && surchargeOverride.supplierId === selectedSupplierId
      ? surchargeOverride
      : null;

  const defaultSurchargeValues = useMemo(
    () => toSurchargeValues(surchargeTypes, costDefaultsData ?? []),
    [surchargeTypes, costDefaultsData]
  );
  const surchargeValues = {
    ...defaultSurchargeValues,
    ...activeOverride?.values,
  };
  // Ghi chú riêng cho đơn này, chỉ lưu vào lịch sử
  const surchargeNote = activeOverride?.note ?? '';

  const updateOverride = (
    change: (prev: SurchargeOverride) => SurchargeOverride
  ) => {
    if (selectedSupplierId == null) return;
    setSurchargeOverride(prev =>
      change(
        prev && prev.supplierId === selectedSupplierId
          ? prev
          : { supplierId: selectedSupplierId, values: {}, note: '' }
      )
    );
  };

  const setSurchargeValue = (code: string, value: number) =>
    updateOverride(prev => ({
      ...prev,
      values: { ...prev.values, [code]: value },
    }));

  const resetSurcharges = () => {
    setSurchargeOverride(null);
    setEditingSurcharges(false);
  };

  // Note chung + thời gian lưu gần nhất của cấu hình mặc định
  const savedNoteInfo = useMemo(
    () => getSavedCostNote(costDefaultsData ?? []),
    [costDefaultsData]
  );

  const totalSurcharges = surchargeTypes.reduce(
    (sum, t) => sum + (Number(surchargeValues[t.code]) || 0),
    0
  );

  // Khi tạo đơn thành công: chỉ append vào lịch sử (kèm po_code).
  // Chi phí mặc định chỉ sửa ở trang cấu hình. PO test không ghi lịch sử.
  // Lỗi ghi lịch sử không chặn việc tạo đơn — chỉ cảnh báo.
  const captureSurcharges = async (poCode: string | null) => {
    const supplierId = form.selectedSupplier?.kiotviet_id;
    if (!supplierId || isTestSwitch) return;
    const note = surchargeNote.trim() || null;
    try {
      const historyRows = surchargeTypes
        .filter(t => (Number(surchargeValues[t.code]) || 0) > 0)
        .map(t => ({
          supplier_kiotviet_id: supplierId,
          cost_type_code: t.code,
          value: Number(surchargeValues[t.code]) || 0,
          note,
          po_code: poCode,
        }));

      if (historyRows.length > 0) {
        await insertHistory.mutateAsync(historyRows);
      }
    } catch (e) {
      console.warn('[PO] Capture surcharges failed:', e);
      toast.warning('Đã tạo đơn nhưng chưa ghi lại chi phí lần này');
    }
  };

  // Auto-select all products khi templates load xong
  useEffect(() => {
    if (
      form.step === 2 &&
      templates.length > 0 &&
      Object.keys(form.selectedProducts).length === 0
    ) {
      form.autoSelectAll(templates);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.step, templates.length]);

  // Không cần tính isSelectAll nữa vì đã thay bằng removeAll

  // Danh sách hiển thị = template + SP thêm one-off đã chọn (không có trong template)
  const displayTemplates = useMemo(() => {
    const extra = Object.values(form.selectedProducts).filter(
      p => !templates.some(t => t.product_id === p.product_id)
    );
    return [...templates, ...extra];
  }, [templates, form.selectedProducts]);

  /**
   * Xử lý chọn supplier và chuyển sang step 2
   * Clear selectedProducts để tránh sót items của supplier trước đó
   */
  const handleSupplierSelect = (supplier: typeof form.selectedSupplier) => {
    form.removeAll();
    resetSurcharges();
    form.setSelectedSupplier(supplier);
    form.setStep(2);
  };

  /**
   * Xử lý quay lại step 1
   * Clear selectedProducts để khi chọn supplier mới không sót items cũ
   */
  const handleBackToStep1 = () => {
    form.removeAll();
    resetSurcharges();
    form.setStep(1);
  };

  /**
   * Xử lý submit purchase order
   * submitLockRef chặn đồng bộ mọi click thừa (double-tap/bấm lại khi đang xử lý)
   */
  const handleSubmit = async () => {
    if (submitLockRef.current || surchargesBlocked) return;

    // Validate form
    if (!form.validate()) {
      if (!form.selectedSupplier) {
        // Có thể show toast error ở đây nếu cần
        return;
      }
      if (Object.keys(form.selectedProducts).length === 0) {
        // Có thể show toast error ở đây nếu cần
        return;
      }
      return;
    }

    if (!form.selectedSupplier) {
      return;
    }

    submitLockRef.current = true;
    setPageSubmitting(true);
    try {
      // Build payload cho Windmill flow create_purchase_order
      // Giá nhập KHÔNG gửi — script tự lấy latest PO price phía server.
      // is_draft luôn = 1 (nháp) — admin duyệt trên KiotViet portal.
      const surcharges = surchargeTypes
        .map(t => ({
          code: t.code,
          name: t.label,
          value: Number(surchargeValues[t.code]) || 0,
          isSupplierExpense: false,
        }))
        .filter(s => s.value > 0);

      const payload = {
        supplier_code: form.selectedSupplier.code ?? '',
        items: form.selectedProductList.map(product => {
          // Convert quantity từ số bao (child unit) sang kg (master unit)
          // Nếu có child_units[0]: quantity (số bao) * conversion_value = kg
          // Nếu không có child_units: quantity giữ nguyên
          const quantityInKg =
            product.child_units && product.child_units.length > 0
              ? product.quantity * product.child_units[0].conversion_value
              : product.quantity;

          return {
            kiotviet_id: product.product_id,
            quantity: quantityInKg, // Gửi kg (master unit)
          };
        }),
        branch_id: form.selectedSupplier.branch_id ?? undefined,
        ...(surcharges.length > 0 ? { surcharges } : {}),
        ...(isTestSwitch ? { is_test: true } : {}),
      };

      const result = await createPurchaseOrder(payload);
      // Ghi lại chi phí vừa dùng vào lịch sử (kèm po_code)
      // (await để chắc chắn persist trước khi navigate; lỗi bên trong tự warn, không chặn)
      await captureSurcharges(result?.po_code ?? null);
      // Navigate về list sau khi tạo thành công
      navigate('/purchase-orders');
    } catch (error) {
      // Error đã được handle trong useCreatePurchaseOrder hook
      console.error('Error creating purchase order:', error);
    } finally {
      // Mở khóa sau cùng — sau navigate, không để cửa sổ "nút sáng lại
      // nhưng trang chưa chuyển" sinh đơn trùng
      submitLockRef.current = false;
      setPageSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto py-6 space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => navigate('/purchase-orders')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Quay lại
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tạo đơn nhập hàng mới</CardTitle>
          <div className="flex items-center gap-2 mt-4">
            <div
              className={cn(
                'flex items-center gap-2',
                form.step >= 1 && 'text-primary'
              )}
            >
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium',
                  form.step >= 1
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                1
              </div>
              <span>Chọn nhà cung cấp</span>
            </div>
            <div className="h-px w-8 bg-border" />
            <div
              className={cn(
                'flex items-center gap-2',
                form.step >= 2 && 'text-primary'
              )}
            >
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium',
                  form.step >= 2
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                2
              </div>
              <span>Chọn sản phẩm</span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Step 1: Chọn supplier */}
          {form.step === 1 && (
            <div className="space-y-6">
              <SupplierSelector
                suppliers={enrichedSuppliers}
                loading={suppliersLoading}
                error={suppliersError}
                selectedSupplier={form.selectedSupplier}
                onSelect={handleSupplierSelect}
                onToggleFavorite={handleToggleFavorite}
                templateCounts={templateCounts}
              />

              <div className="flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => navigate('/purchase-orders')}
                >
                  Hủy
                </Button>
              </div>
            </div>
          )}

          {/* Step 2: Chọn products từ templates */}
          {form.step === 2 && (
            <div className="space-y-6">
              {form.selectedSupplier && (
                <div className="p-4 bg-muted rounded-md space-y-2">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Nhà cung cấp đã chọn:
                    </p>
                    <p className="font-medium">
                      {form.selectedSupplier.name ||
                        form.selectedSupplier.code ||
                        'Không tên'}
                    </p>
                  </div>
                  {/* Lần cuối nhập hàng của NCC */}
                  {form.selectedSupplier.last_purchase_date && (
                    <p className="text-sm text-muted-foreground">
                      Lần cuối:{' '}
                      {formatDate(form.selectedSupplier.last_purchase_date)} (
                      {formatDaysAgo(form.selectedSupplier.last_purchase_date)})
                    </p>
                  )}
                  {/* ⭐ Mới: Hiển thị last_master_unit_quantity để gợi ý */}
                  {form.selectedSupplier.last_master_unit_quantity && (
                    <p className="text-sm text-muted-foreground">
                      Gợi ý số lượng:{' '}
                      {form.selectedSupplier.last_master_unit_quantity} kg
                    </p>
                  )}
                </div>
              )}

              {isAdmin && (
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setTemplateDialogSupplier(form.selectedSupplier)
                    }
                    disabled={isSubmitting}
                  >
                    <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                    Sửa template
                  </Button>
                </div>
              )}

              <ProductSelector
                templates={displayTemplates}
                loading={templatesLoading}
                error={templatesError}
                selectedProducts={form.selectedProducts}
                selectedSupplierId={form.selectedSupplier?.kiotviet_id}
                onRemoveProduct={form.removeProduct}
                onAddProduct={form.addProduct}
                onRemoveAll={form.removeAll}
                onQuantityChange={form.updateQuantity}
                isAdminHint={isAdmin}
              />

              {(() => {
                const selectedProducts = form.selectedProductList;
                if (selectedProducts.length === 0) return null;

                const childUnitTotals = new Map<string, number>();
                let totalMasterUnit = 0;

                selectedProducts.forEach(product => {
                  if (product.child_units && product.child_units.length > 0) {
                    const childUnit = product.child_units[0];
                    const unit = childUnit.unit;
                    const quantity = product.quantity || 0;
                    const currentTotal = childUnitTotals.get(unit) || 0;
                    childUnitTotals.set(unit, currentTotal + quantity);
                    totalMasterUnit += quantity * childUnit.conversion_value;
                  }
                });

                const firstProduct = selectedProducts[0];
                const masterUnit = firstProduct.master_unit || 'kg';

                const childUnitsText = Array.from(childUnitTotals.entries())
                  .map(([unit, total]) => `${total} ${unit}`)
                  .join(' + ');

                return (
                  <div className="rounded-lg border bg-primary/5 p-4 flex items-center justify-between">
                    <span className="text-sm font-medium text-primary">
                      Tổng số lượng
                    </span>
                    <div className="text-right">
                      {totalMasterUnit > 0 ? (
                        <p className="text-lg font-semibold">
                          {totalMasterUnit.toLocaleString('vi-VN')} {masterUnit}
                        </p>
                      ) : null}
                      {childUnitsText && (
                        <p className="text-sm text-muted-foreground">
                          {childUnitsText}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Chi phí nhập hàng (surcharges) — prefill từ default, cho override */}
              <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">Chi phí nhập hàng</p>
                    {isAdmin && (
                      // Mở tab mới để không mất đơn đang soạn
                      <a
                        href="/purchase-orders/supplier-costs"
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary underline-offset-2 hover:underline"
                      >
                        Cấu hình mặc định
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {totalSurcharges > 0 && (
                      <span className="text-sm text-muted-foreground">
                        Tổng:{' '}
                        <span className="font-medium text-foreground">
                          {totalSurcharges.toLocaleString('vi-VN')}đ
                        </span>
                      </span>
                    )}
                    {editingSurcharges ? (
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-green-600"
                          onClick={() => setEditingSurcharges(false)}
                          disabled={isSubmitting}
                          title="Áp dụng cho đơn này"
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground"
                          onClick={resetSurcharges}
                          disabled={isSubmitting}
                          title="Hủy, dùng lại chi phí mặc định"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => setEditingSurcharges(true)}
                        disabled={isSubmitting || surchargesBlocked}
                        title="Chỉnh sửa chi phí"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
                {surchargesLoading && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Đang tải chi phí mặc định...
                  </p>
                )}
                {surchargesFailed && (
                  <div className="flex items-center gap-2 text-xs text-destructive">
                    Không tải được chi phí mặc định.
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7"
                      onClick={() => {
                        refetchSurchargeTypes();
                        refetchCostDefaults();
                      }}
                    >
                      Thử lại
                    </Button>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  {visibleSurchargeTypes.map(t => (
                    <div key={t.code} className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <Label
                          htmlFor={`surcharge-${t.code}`}
                          className="text-xs"
                        >
                          {t.label}
                        </Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-5 text-muted-foreground hover:text-foreground"
                              title="Các lần gần nhất — bấm để điền nhanh"
                            >
                              <History className="size-3.5" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-64 p-2" align="start">
                            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                              {t.label} — các lần gần nhất
                            </p>
                            {(surchargeHistory[t.code]?.length ?? 0) === 0 ? (
                              <p className="py-3 text-center text-xs text-muted-foreground">
                                Chưa có lịch sử
                              </p>
                            ) : (
                              <div className="space-y-0.5">
                                {surchargeHistory[t.code]!.map(h => (
                                  <button
                                    key={h.id}
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() =>
                                      setSurchargeValue(t.code, h.value)
                                    }
                                    className="flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted"
                                    title="Bấm để điền giá trị này"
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
                                      {new Date(
                                        h.created_at
                                      ).toLocaleDateString('vi-VN')}
                                      {h.note ? ` · ${h.note}` : ''}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                      <CurrencyInput
                        id={`surcharge-${t.code}`}
                        value={surchargeValues[t.code] ?? 0}
                        onValueChange={n => setSurchargeValue(t.code, n)}
                        disabled={isSubmitting || !editingSurcharges}
                        readOnly={!editingSurcharges}
                        className={
                          !editingSurcharges
                            ? 'bg-transparent border-none focus-visible:ring-0 cursor-default'
                            : ''
                        }
                      />
                    </div>
                  ))}
                </div>

                {/* Ghi chú của cấu hình mặc định (chỉ xem) */}
                {savedNoteInfo.note && (
                  <p className="text-xs text-muted-foreground">
                    {savedNoteInfo.note}
                    {savedNoteInfo.updatedAt && (
                      <span className="text-muted-foreground/70">
                        {' '}
                        · cập nhật{' '}
                        {new Date(savedNoteInfo.updatedAt).toLocaleDateString(
                          'vi-VN'
                        )}
                      </span>
                    )}
                  </p>
                )}
                {/* Ghi chú riêng cho đơn này — chỉ lưu vào lịch sử */}
                {editingSurcharges && isAdmin ? (
                  <Input
                    value={surchargeNote}
                    onChange={e => {
                      const note = e.target.value;
                      updateOverride(prev => ({ ...prev, note }));
                    }}
                    placeholder="Ghi chú chi phí cho đơn này (vd: xe chạy thêm chuyến)"
                    disabled={isSubmitting}
                    className="h-8 text-xs"
                  />
                ) : (
                  surchargeNote.trim() && (
                    <p className="text-xs">Đơn này: {surchargeNote.trim()}</p>
                  )
                )}
                <p className="text-xs text-muted-foreground">
                  Điền sẵn theo chi phí mặc định của nhà cung cấp. Bấm bút chì
                  để sửa riêng cho đơn này, check để áp dụng, X để dùng lại mặc
                  định. Số 0 = không áp dụng.
                </p>
              </div>

              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={handleBackToStep1}
                    disabled={isSubmitting}
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Quay lại
                  </Button>
                  {isAdmin && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex items-center gap-2">
                          <Switch
                            id="po-test-switch"
                            checked={isTestSwitch}
                            onCheckedChange={setIsTestSwitch}
                            disabled={isSubmitting}
                          />
                          <Label
                            htmlFor="po-test-switch"
                            className="text-sm font-medium cursor-pointer"
                          >
                            PO test
                          </Label>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        Bật khi test — không gửi thông báo Zalo
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => navigate('/purchase-orders')}
                    disabled={isSubmitting}
                  >
                    Hủy
                  </Button>
                  <Button
                    onClick={handleSubmit}
                    disabled={
                      isSubmitting ||
                      surchargesBlocked ||
                      Object.keys(form.selectedProducts).length === 0
                    }
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Đang tạo...
                      </>
                    ) : (
                      <>
                        Tạo đơn nhập hàng
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog soạn template NCC (admin) — SP thêm vào template cũng được
          auto-chọn vào đơn hôm nay qua onProductsAdded */}
      <SupplierTemplateDialog
        open={!!templateDialogSupplier}
        onOpenChange={open => {
          if (!open) setTemplateDialogSupplier(null);
        }}
        supplier={templateDialogSupplier}
        onProductsAdded={products => {
          products.forEach(p => form.addProduct(p));
          toast.success(
            `Đã thêm ${products.length} SP vào template và đơn hôm nay`
          );
        }}
      />
    </div>
  );
};

export default PurchaseOrderCreate;
