import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  alt: string;
  className?: string;
}

export function QrCodeCanvas({ value, size = 180, alt, className = '' }: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      margin: 1,
      width: size * 2,
      color: { dark: '#141413', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`qr-surface flex items-center justify-center rounded-lg border border-[#E7E5E0] bg-white text-[11px] text-[#78716C] ${className}`}
        style={{ width: size, height: size }}
      >
        Generando QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className={`qr-surface rounded-lg border border-[#E7E5E0] bg-white p-1.5 ${className}`}
    />
  );
}
