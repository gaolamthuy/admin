/**
 * Hộp thoại chi tiết hóa đơn: mặt hàng, số lượng, đơn giá, tổng tiền
 *
 * @module pages/invoices/components/InvoiceDetailDialog
 */

import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import type { Invoice } from '@/hooks/useInvoices';
import { formatDateTime } from '@/utils/date';
import { useInvoiceDetails } from '../hooks/useInvoiceDetails';

interface InvoiceDetailDialogProps {
  /** Hóa đơn đang xem; null = đóng */
  invoice: Invoice | null;
  onClose: () => void;
  formatMoney: (value: number | null | undefined) => string;
  renderStatus: (statusValue: string | null) => ReactNode;
  renderPayment: (invoice: Invoice) => ReactNode;
}

const SummaryRow = ({
  label,
  value,
  className = '',
}: {
  label: string;
  value: string;
  className?: string;
}) => (
  <div className={`flex justify-between gap-4 ${className}`}>
    <span>{label}</span>
    <span>{value}</span>
  </div>
);

export const InvoiceDetailDialog = ({
  invoice,
  onClose,
  formatMoney,
  renderStatus,
  renderPayment,
}: InvoiceDetailDialogProps) => {
  const {
    data: items = [],
    isLoading,
    isError,
    refetch,
  } = useInvoiceDetails(invoice?.id ?? null);

  const total = Number(invoice?.total) || 0;
  const discount = Number(invoice?.discount) || 0;

  return (
    <Dialog open={!!invoice} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        {invoice && (
          <>
            <DialogHeader>
              <DialogTitle>
                Hóa đơn {invoice.code || `#${invoice.id}`}
              </DialogTitle>
              <DialogDescription>
                {invoice.customer_name || 'Khách lẻ'}
                {invoice.purchase_date &&
                  ` · ${formatDateTime(invoice.purchase_date)}`}
                {invoice.sold_by_name && ` · NV bán: ${invoice.sold_by_name}`}
              </DialogDescription>
              <div className="flex justify-center gap-2 sm:justify-start">
                {renderStatus(invoice.status_value)}
                {renderPayment(invoice)}
              </div>
            </DialogHeader>

            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            ) : isError ? (
              <div className="py-12 text-center" role="alert">
                <p className="text-destructive">
                  Không tải được chi tiết hóa đơn
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => void refetch()}
                >
                  Thử lại
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-muted-foreground">
                  Hóa đơn không có mặt hàng nào
                </p>
              </div>
            ) : (
              <div className="min-w-0 rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mặt hàng</TableHead>
                      <TableHead className="text-right">SL</TableHead>
                      <TableHead className="text-right">Đơn giá</TableHead>
                      <TableHead className="text-right">Thành tiền</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map(item => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-normal">
                          <div className="font-medium">
                            {item.product_name || '-'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.product_code}
                          </div>
                          {item.note && (
                            <div className="text-xs text-muted-foreground">
                              Ghi chú: {item.note}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {item.quantity.toLocaleString('vi-VN')}
                        </TableCell>
                        <TableCell className="text-right">
                          <div>{formatMoney(item.price)}</div>
                          {item.discount > 0 && (
                            <div className="text-xs text-muted-foreground">
                              Giảm {formatMoney(item.discount)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatMoney(item.sub_total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {invoice.description && (
              <p className="text-sm text-muted-foreground">
                Ghi chú: {invoice.description}
              </p>
            )}

            <div className="ml-auto w-full space-y-1 text-sm sm:max-w-xs">
              {discount > 0 && (
                <SummaryRow
                  label="Giảm giá hóa đơn"
                  value={formatMoney(discount)}
                />
              )}
              <SummaryRow
                label="Tổng tiền"
                value={formatMoney(total)}
                className="text-base font-semibold"
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
