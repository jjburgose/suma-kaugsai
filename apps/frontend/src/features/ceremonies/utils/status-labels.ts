import type {
  CeremonyStatus,
  HealthRiskFlag,
  ReservationStatus,
} from '@suma-kaugsai/shared-types';

export const CEREMONY_STATUS_LABELS: Record<CeremonyStatus, string> = {
  borrador: 'Borrador',
  publicada: 'Publicada',
  cerrada: 'Cerrada',
  completada: 'Completada',
  cancelada: 'Cancelada',
  archivada: 'Archivada',
};

export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  borrador: 'Borrador',
  pendiente_revision: 'Pendiente de revisión',
  en_revision: 'En revisión',
  aprobada: 'Aprobada',
  pendiente_pago: 'Pendiente de pago',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
  lista_espera: 'Lista de espera',
  asistio: 'Asistió',
  no_asistio: 'No asistió',
};

export const RESERVATION_STATUS_VARIANTS: Record<
  ReservationStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'danger' | 'muted'
> = {
  borrador: 'muted',
  pendiente_revision: 'ochre',
  en_revision: 'earth',
  aprobada: 'default',
  pendiente_pago: 'ochre',
  confirmada: 'success',
  rechazada: 'danger',
  cancelada: 'muted',
  lista_espera: 'earth',
  asistio: 'success',
  no_asistio: 'danger',
};

export const HEALTH_RISK_FLAG_LABELS: Record<HealthRiskFlag, string> = {
  pendiente: 'Pendiente de revisión',
  sin_alertas: 'Sin alertas declaradas',
  requiere_aclaracion: 'Requiere aclaración',
  requiere_valoracion_medica: 'Requiere valoración médica previa',
  no_apto_temporal: 'No apto temporalmente',
};

export function formatCurrencyCOP(amount: number, currency = 'COP'): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
