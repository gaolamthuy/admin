/**
 * Chụp HTML phiếu thành ảnh PNG ngay trên trình duyệt rồi đưa vào clipboard.
 *
 * @module pages/invoices/utils/copyReceiptImage
 */

/** Bằng viewport Windmill dùng khi chụp ảnh gửi Zalo */
const RECEIPT_WIDTH = 520;
const LOAD_TIMEOUT_MS = 15_000;

const loadReceiptFrame = (html: string) =>
  new Promise<HTMLIFrameElement>((resolve, reject) => {
    const frame = document.createElement('iframe');
    // Không có allow-scripts: chặn mẫu K80 tự gọi window.print()
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${RECEIPT_WIDTH}px;height:900px;border:0`;
    const timer = setTimeout(() => {
      frame.remove();
      reject(new Error('Tải phiếu quá lâu, vui lòng thử lại'));
    }, LOAD_TIMEOUT_MS);
    frame.onload = () => {
      clearTimeout(timer);
      resolve(frame);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Nhúng ảnh ngoài (QR); lỗi thì dừng hẳn, tránh copy phiếu thiếu mã QR */
const inlineImages = (doc: Document) =>
  Promise.all(
    Array.from(doc.images, async img => {
      try {
        if (!img.src.startsWith('data:')) {
          const response = await fetch(img.src);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          img.src = await toDataUrl(await response.blob());
        }
        await img.decode();
      } catch {
        throw new Error('Không tải được ảnh QR trên phiếu');
      }
    })
  );

export const renderReceiptImage = async (html: string): Promise<Blob> => {
  const { toBlob } = await import('html-to-image');
  const frame = await loadReceiptFrame(html);
  try {
    const doc = frame.contentDocument!;
    const { body } = doc;
    // flow-root: giữ lề trên/dưới của phiếu nằm trong khung ảnh
    body.style.display = 'flow-root';
    body.style.margin = '0';
    if (
      frame.contentWindow!.getComputedStyle(body).backgroundColor ===
      'rgba(0, 0, 0, 0)'
    ) {
      body.style.backgroundColor = '#fff';
    }
    // html-to-image chỉ dò được font khai báo ở body khi phiếu nằm trong iframe
    // (mẫu K80 khai báo ở .printBox) → đưa font lên body để được nhúng vào ảnh
    if (body.firstElementChild) {
      body.style.fontFamily = frame.contentWindow!.getComputedStyle(
        body.firstElementChild
      ).fontFamily;
    }
    await inlineImages(doc);
    await doc.fonts.ready;
    const blob = await toBlob(body, { pixelRatio: 2 });
    if (!blob) throw new Error('Không tạo được ảnh phiếu');
    return blob;
  } finally {
    frame.remove();
  }
};

const downloadImage = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Trình duyệt không cho copy ảnh → tải ảnh về thay thế */
export const copyReceiptImage = async (
  html: string,
  fileName: string
): Promise<'copied' | 'downloaded'> => {
  const image = renderReceiptImage(html);
  try {
    // Truyền promise để lệnh copy vẫn nằm trong thao tác bấm của người dùng
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': image }),
    ]);
    return 'copied';
  } catch {
    // Nếu chính bước tạo ảnh lỗi thì await này ném lại đúng lỗi đó
    downloadImage(await image, fileName);
    return 'downloaded';
  }
};
