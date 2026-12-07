import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

interface Props {
  onDetected: (isbn: string) => void;
}

/** Kamera ile ISBN (EAN-13, 978/979 ile başlayan) barkodu okur. */
export default function BarcodeScanner({ onDetected }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();
  const doneRef = useRef(false);

  useEffect(() => {
    let controls: IScannerControls | undefined;
    let cancelled = false;
    doneRef.current = false;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Kamera yalnızca HTTPS (veya localhost) üzerinden açılabilir. Telefonda "npm run dev:phone" ile çalıştır.');
      return;
    }

    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]);
    const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });

    reader
      .decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } },
        videoRef.current!,
        (result) => {
          if (!result || doneRef.current) return;
          const text = result.getText();
          if (/^97[89]\d{10}$/.test(text) || /^\d{9}[\dX]$/.test(text)) {
            doneRef.current = true;
            navigator.vibrate?.(80);
            controls?.stop();
            onDetected(text);
          }
        },
      )
      .then((c) => {
        controls = c;
        if (cancelled) c.stop();
      })
      .catch((e: Error) => setError(e.name === 'NotAllowedError' ? 'Kamera izni verilmedi.' : `Kamera açılamadı: ${e.message}`));

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, [onDetected]);

  if (error) return <div className="notice error">{error}</div>;

  return (
    <div className="scanner">
      <video ref={videoRef} muted playsInline />
      <div className="scanner-frame" />
      <p className="muted small center">Barkodu çerçevenin içine getir</p>
    </div>
  );
}
