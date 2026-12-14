'use client';

import { Camera, Check, Copy, Download, QrCode, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { downloadQrPosterPng, generateQrDataUrl } from '@/lib/qr-code';

interface QrCodeInlineProps {
  value: string;
  label?: string;
  displayCode?: string;
  size?: number;
}

export function QrCodeInline({ value, label, displayCode, size = 128 }: QrCodeInlineProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void generateQrDataUrl(value, size * 2).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-brand-forest/15 bg-white p-2.5 text-center shadow-2xs">
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt={label || 'Código QR'}
          style={{ width: size, height: size }}
          className="rounded-md"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-md bg-brand-sand/40 text-brand-forest/50"
        >
          <QrCode className="h-6 w-6" />
        </div>
      )}
      {label && <p className="mt-1.5 text-[10px] font-semibold uppercase text-brand-earth">{label}</p>}
      {displayCode && (
        <p className="font-mono text-[11px] font-bold text-brand-forest">{displayCode}</p>
      )}
    </div>
  );
}

interface QrShareModalProps {
  open: boolean;
  onClose: () => void;
  badge?: string;
  title: string;
  subtitle?: string;
  qrValue: string;
  displayCodeOrUrl: string;
  footerNote?: string;
  fileName: string;
}

export function QrShareModal({
  open,
  onClose,
  badge,
  title,
  subtitle,
  qrValue,
  displayCodeOrUrl,
  footerNote,
  fileName,
}: QrShareModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !qrValue) return;
    let active = true;
    void generateQrDataUrl(qrValue, 420).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, qrValue]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(displayCodeOrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback silencioso si el navegador bloquea portapapeles
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={badge || 'Código QR'} description={title}>
      <div className="flex flex-col items-center space-y-4 py-2 text-center">
        {subtitle && <p className="text-xs text-brand-ink/70">{subtitle}</p>}
        <div className="rounded-2xl border-2 border-brand-ochre/60 bg-white p-4 shadow-sm">
          {dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={dataUrl} alt={title} className="h-56 w-56" />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center bg-brand-sand/30">
              <QrCode className="h-10 w-10 text-brand-forest/40" />
            </div>
          )}
        </div>
        <p className="max-w-full break-all rounded-lg bg-brand-sand/40 px-3 py-1.5 font-mono text-xs text-brand-forest">
          {displayCodeOrUrl}
        </p>
        {footerNote && <p className="text-xs text-brand-ink/65">{footerNote}</p>}
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            onClick={() =>
              void downloadQrPosterPng({
                badge,
                title,
                subtitle,
                qrValue,
                displayCodeOrUrl,
                footerNote,
                fileName,
              })
            }
          >
            <Download className="mr-1.5 h-4 w-4" />
            Descargar Afiche QR (PNG)
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handleCopy}>
            {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
            {copied ? 'Copiado' : 'Copiar'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface QrCameraScannerProps {
  onDetected: (rawValue: string) => void;
  onClose: () => void;
}

/**
 * Lector QR con cámara usando BarcodeDetector nativo del navegador (Android / Chrome / Edge)
 * con detección automática sin librerías pesadas.
 */
export function QrCameraScanner({ onDetected, onClose }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let rafId = 0;
    let active = true;

    async function start() {
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!DetectorCtor) {
        setCameraError(
          'Tu navegador no soporta escaneo QR directo por cámara. Usa un lector USB/Bluetooth o escribe/pega el código EVT-... arriba.',
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const detector = new DetectorCtor({ formats: ['qr_code'] });
        const scan = async () => {
          if (!active || !videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0]?.rawValue) {
              active = false;
              stream?.getTracks().forEach((t) => t.stop());
              onDetected(barcodes[0].rawValue);
              return;
            }
          } catch {
            // Reintenta en el siguiente frame
          }
          rafId = requestAnimationFrame(() => void scan());
        };
        rafId = requestAnimationFrame(() => void scan());
      } catch {
        setCameraError(
          'No se pudo acceder a la cámara (verifica permisos HTTPS). También puedes ingresar o pegar el código manualmente.',
        );
      }
    }

    void start();
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onDetected]);

  return (
    <div className="space-y-2 rounded-xl border border-brand-forest/20 bg-brand-forest/5 p-3">
      <div className="flex items-center justify-between text-xs font-semibold text-brand-forest">
        <span className="inline-flex items-center gap-1.5">
          <Camera className="h-4 w-4 text-brand-earth" />
          Escáner QR de Cámara
        </span>
        <button type="button" onClick={onClose} className="text-brand-ink/60 hover:text-brand-forest">
          <X className="h-4 w-4" />
        </button>
      </div>
      {cameraError ? (
        <p className="text-xs text-amber-800">{cameraError}</p>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-black">
          <video ref={videoRef} playsInline muted className="h-52 w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-36 w-36 rounded-xl border-2 border-brand-ochre/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
        </div>
      )}
    </div>
  );
}
