import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}

export const QrCodeCanvas: React.FC<QrCodeCanvasProps> = ({
  value,
  size = 136,
  label = 'Team invite QR code',
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-xl bg-white border border-slate-200 flex items-center justify-center text-xs text-slate-400 shrink-0 ${className}`}
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div
      className={`p-2 rounded-xl bg-white border border-slate-200 shadow-xs inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <img
        src={dataUrl}
        alt={label}
        width={size}
        height={size}
        className="rounded-md block"
      />
    </div>
  );
};
