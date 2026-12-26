/**
 * CashCountSend — ô ghi chú và nút "Chốt ca & gửi Discord"
 * trong dialog kiểm đếm cuối ca. Hỏi lại nếu chưa đếm tờ nào.
 */
import { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuthUser } from '@/hooks/useAuth';
import {
  useNotifyCashCount,
  type NotifyCashCountInput,
} from '../hooks/useNotifyCashCount';

interface CashCountSendProps {
  result: Omit<NotifyCashCountInput, 'note' | 'counted_by'>;
  /** Tổng số tờ đã đếm */
  sheets: number;
  /** Đang tải Sổ quỹ KiotViet — chưa cho gửi */
  loading: boolean;
}

export function CashCountSend({ result, sheets, loading }: CashCountSendProps) {
  const [note, setNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { data: user } = useAuthUser();
  const { mutate, isPending, isSuccess } = useNotifyCashCount();

  const send = () =>
    mutate({
      ...result,
      note: note.trim(),
      // name có thể là email khi user chưa đặt tên — chỉ gửi phần trước @
      counted_by: (user?.name ?? '').split('@')[0],
    });

  return (
    <section className="space-y-2 rounded-lg border p-3">
      <Textarea
        value={note}
        onChange={e => setNote(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Ghi chú (không bắt buộc), ví dụ lý do lệch"
        aria-label="Ghi chú kiểm đếm"
      />
      <Button
        className="w-full"
        disabled={loading || isPending}
        onClick={() => (sheets === 0 ? setConfirmOpen(true) : send())}
      >
        {isPending ? (
          <Loader2 className="mr-1.5 size-4 animate-spin" />
        ) : (
          <Send className="mr-1.5 size-4" />
        )}
        {isSuccess ? 'Gửi lại lên Discord' : 'Chốt ca & gửi Discord'}
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Chưa đếm tờ tiền nào</AlertDialogTitle>
            <AlertDialogDescription>
              Tin nhắn sẽ ghi tiền mặt đếm được là 0đ. Vẫn gửi lên Discord?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Quay lại đếm</AlertDialogCancel>
            <AlertDialogAction onClick={send}>Vẫn gửi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
