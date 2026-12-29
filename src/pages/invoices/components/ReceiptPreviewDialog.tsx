/**
 * Hộp thoại xem phiếu trước khi gửi Zalo hoặc in.
 * Hai thẻ vì hai mẫu khác nhau: ảnh gửi Zalo và phiếu in K80.
 *
 * @module pages/invoices/components/ReceiptPreviewDialog
 */

import { useState } from 'react';
import { Copy, Loader2, Printer, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Invoice } from '@/hooks/useInvoices';
import {
  useReceiptPreview,
  type ReceiptKind,
} from '../hooks/useReceiptPreview';
import { copyReceiptImage } from '../utils/copyReceiptImage';

interface ReceiptPreviewDialogProps {
  invoice: Invoice;
  onClose: () => void;
  onShare: (invoice: Invoice) => void;
  isSharing: boolean;
  isShared: boolean;
}

/** Mở phiếu ở tab mới; mẫu K80 tự gọi window.print() khi tải xong */
const openPrintWindow = (html: string) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    toast.error('Không thể mở cửa sổ in', {
      description: 'Vui lòng cho phép trình duyệt mở popup.',
    });
    return;
  }
  printWindow.document.write(html);
  printWindow.document.close();
};

export const ReceiptPreviewDialog = ({
  invoice,
  onClose,
  onShare,
  isSharing,
  isShared,
}: ReceiptPreviewDialogProps) => {
  const [kind, setKind] = useState<ReceiptKind>('zalo');
  const {
    data: html,
    isFetching,
    error,
    refetch,
  } = useReceiptPreview(invoice.kiotviet_id, kind);
  const ready = !!html && !isFetching && !error;
  const [isCopying, setIsCopying] = useState(false);

  const handleCopy = async () => {
    if (!html) return;
    setIsCopying(true);
    try {
      const result = await copyReceiptImage(
        html,
        `${invoice.code || invoice.id}.png`
      );
      if (result === 'copied') {
        toast.success('Đã copy ảnh phiếu', {
          description: 'Bấm Ctrl+V để dán.',
        });
      } else {
        toast.info('Trình duyệt không cho copy ảnh', {
          description: 'Đã tải ảnh phiếu về máy.',
        });
      }
    } catch (err) {
      toast.error('Không copy được ảnh phiếu', {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Phiếu {invoice.code || `#${invoice.id}`}</DialogTitle>
          <DialogDescription>
            {invoice.customer_name || 'Khách lẻ'}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={kind}
          onValueChange={value => setKind(value as ReceiptKind)}
        >
          <TabsList>
            <TabsTrigger value="zalo">Phiếu Zalo</TabsTrigger>
            <TabsTrigger value="print">Phiếu in</TabsTrigger>
          </TabsList>
          <TabsContent value={kind}>
            {isFetching ? (
              <div className="flex h-[60vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            ) : ready ? (
              // sandbox rỗng: chặn script trong mẫu K80 (tự bật hộp thoại in)
              <iframe
                title={
                  kind === 'zalo'
                    ? 'Xem trước phiếu Zalo'
                    : 'Xem trước phiếu in'
                }
                sandbox=""
                srcDoc={html}
                className="h-[60vh] w-full rounded-md border bg-white"
              />
            ) : (
              <div className="py-12 text-center" role="alert">
                <p className="text-destructive">Không tải được phiếu</p>
                <p className="text-sm text-muted-foreground">
                  {error?.message}
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => void refetch()}
                >
                  Thử lại
                </Button>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button
            variant="outline"
            disabled={!ready || isCopying}
            onClick={() => void handleCopy()}
          >
            {isCopying ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Copy className="mr-1 h-4 w-4" />
            )}
            Copy ảnh
          </Button>
          {kind === 'zalo' ? (
            <Button
              disabled={!ready || isSharing || isShared}
              onClick={() => onShare(invoice)}
            >
              {isSharing ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-1 h-4 w-4" />
              )}
              {isShared ? 'Đã gửi' : 'Gửi Zalo'}
            </Button>
          ) : (
            <Button
              disabled={!ready}
              onClick={() => html && openPrintWindow(html)}
            >
              <Printer className="mr-1 h-4 w-4" />
              In
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
