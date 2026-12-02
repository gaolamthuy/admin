/**
 * ProductImage — thumbnail ảnh SP với placeholder mặc định.
 * Không có ảnh (hoặc ảnh lỗi) thì render div placeholder thay vì <img>,
 * tránh vòng lặp onError gây nháy ảnh khi file không tồn tại.
 *
 * @module pages/products/components/ProductImage
 */

import React from 'react';
import { Package } from 'lucide-react';

export interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  className = '',
  iconClassName = 'h-1/3 w-1/3',
}) => {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-muted text-muted-foreground/50 ${className}`}
      >
        <Package className={iconClassName} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
};

export default ProductImage;
