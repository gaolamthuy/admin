/**
 * MarkManualForm — dự phòng khi hệ thống không tự tìm thấy phiếu thu theo mã FT:
 * admin nhập mã phiếu thu hoặc ghi chú để đánh dấu CK đã gạch tay.
 */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMarkAtyManual } from '../hooks/useMarkAtyManual';

export function MarkManualForm({ paymentRef }: { paymentRef: string }) {
  const [expanded, setExpanded] = useState(false);
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const mark = useMarkAtyManual();
  const canSubmit = !!(code.trim() || note.trim()) && !mark.isPending;

  if (!expanded) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => setExpanded(true)}
      >
        Đánh dấu đã gạch tay
      </Button>
    );
  }

  return (
    <form
      className="space-y-2 rounded-md border p-2"
      onSubmit={e => {
        e.preventDefault();
        if (!canSubmit) return;
        mark.mutate({
          ref: paymentRef,
          kv_payment_code: code.trim() || undefined,
          note: note.trim() || undefined,
        });
      }}
    >
      <p className="text-xs text-muted-foreground">
        Dùng khi đã tạo phiếu thu trên KiotViet mà hệ thống không tự nhận ra.
        Không tạo thêm phiếu thu.
      </p>
      <Input
        value={code}
        onChange={e => setCode(e.target.value)}
        placeholder="Mã phiếu thu, vd TT016047"
        aria-label="Mã phiếu thu"
        className="h-8 font-mono text-xs"
      />
      <Input
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="Ghi chú (bắt buộc nếu không có mã phiếu)"
        aria-label="Ghi chú"
        maxLength={300}
        className="h-8 text-xs"
      />
      {mark.isError && (
        <p role="alert" className="text-xs text-destructive">
          {mark.error.message}
        </p>
      )}
      <Button type="submit" size="sm" className="w-full" disabled={!canSubmit}>
        {mark.isPending && <Loader2 className="size-3.5 animate-spin" />}
        Xác nhận đã gạch tay
      </Button>
    </form>
  );
}

export default MarkManualForm;
