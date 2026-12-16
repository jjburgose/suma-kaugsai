'use client';

import type { PaymentProofItem } from '@suma-kaugsai/shared-types';
import { Download, FileText, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { formatHumanDateTime } from '@/lib/date-format';
import { ApiClientError } from '@/services/api-client';
import { financeApi } from '../services/finance-api';

export interface ProofPreviewTarget {
  paymentId: string;
  referenceCode?: string;
  proof: PaymentProofItem;
}

const PROOF_REVIEW_LABELS: Record<PaymentProofItem['reviewStatus'], string> = {
  pendiente: 'Pendiente de revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
};

const PROOF_REVIEW_VARIANTS: Record<
  PaymentProofItem['reviewStatus'],
  'ochre' | 'success' | 'danger'
> = {
  pendiente: 'ochre',
  aprobado: 'success',
  rechazado: 'danger',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProofPreviewModal({
  target,
  onClose,
}: {
  target: ProofPreviewTarget | null;
  onClose: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setBlobUrl(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setLoading(true);
    setErrorMsg(null);
    setBlobUrl(null);

    void financeApi
      .getProofBlobUrl(target.paymentId, target.proof.id)
      .then((res) => {
        if (cancelled) {
          window.URL.revokeObjectURL(res.url);
          return;
        }
        createdUrl = res.url;
        setBlobUrl(res.url);
        setMimeType(res.mimeType || target.proof.mimeType);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible cargar la vista previa del comprobante.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        window.URL.revokeObjectURL(createdUrl);
      }
    };
  }, [target]);

  const effectiveMime = mimeType || target?.proof.mimeType || '';
  const isImage = effectiveMime.startsWith('image/');
  const isPdf = effectiveMime === 'application/pdf';

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={
        target
          ? `Comprobante · ${target.proof.originalName}`
          : 'Vista previa de comprobante'
      }
      description={
        target
          ? `${target.referenceCode ? `Pago ${target.referenceCode} · ` : ''}${formatFileSize(target.proof.sizeBytes)} · Subido el ${formatHumanDateTime(target.proof.createdAt)}`
          : undefined
      }
      maxWidthClassName="max-w-3xl"
    >
      {target && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/30 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={PROOF_REVIEW_VARIANTS[target.proof.reviewStatus]}>
                {PROOF_REVIEW_LABELS[target.proof.reviewStatus]}
              </Badge>
              {target.proof.reviewNotes && (
                <span className="text-brand-ink/80">
                  Nota: <strong>{target.proof.reviewNotes}</strong>
                </span>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void financeApi.downloadProof(
                  target.paymentId,
                  target.proof.id,
                  target.proof.originalName,
                )
              }
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Descargar
            </Button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-brand-forest">
              <Loader2 className="h-5 w-5 animate-spin" />
              Cargando documento privado...
            </div>
          ) : errorMsg ? (
            <Alert variant="error">{errorMsg}</Alert>
          ) : blobUrl ? (
            <div className="overflow-hidden rounded-lg border border-brand-forest/15 bg-brand-cream/40">
              {isImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={blobUrl}
                  alt={target.proof.originalName}
                  className="mx-auto max-h-[65vh] w-auto object-contain p-2"
                />
              ) : isPdf ? (
                <iframe
                  src={blobUrl}
                  title={target.proof.originalName}
                  className="h-[65vh] w-full bg-white"
                />
              ) : (
                <div className="flex flex-col items-center gap-3 py-10 text-center text-xs text-brand-ink/75">
                  <FileText className="h-10 w-10 text-brand-forest/60" />
                  <p>
                    Vista previa no disponible para este formato ({effectiveMime}). Puedes descargar
                    el archivo para abrirlo.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
