import type {
  CabinAvailabilityStatus,
  CabinBookingStatus,
  CeremonyServiceCategory,
  FinancialEntryStatus,
  PaymentMethod,
  PaymentStatus,
  ServiceScope,
} from '@suma-kaugsai/shared-types';

export const CEREMONY_SERVICE_CATEGORY_LABELS: Record<CeremonyServiceCategory, string> = {
  hospedaje: 'Hospedaje',
  alimentacion: 'Alimentación / Dieta',
  transporte: 'Transporte',
  acompanamiento: 'Acompañamiento / Preparación',
  comodidades: 'Comodidades y Equipamiento',
  naturaleza: 'Naturaleza y Exterior',
  otro: 'Otro servicio',
};

export const SERVICE_SCOPE_LABELS: Record<ServiceScope, string> = {
  ceremonia: 'Solo Ceremonias',
  cabana: 'Solo Cabañas',
  ambos: 'Ceremonias y Cabañas',
};

export const CABIN_AVAILABILITY_LABELS: Record<CabinAvailabilityStatus, string> = {
  disponible: 'Disponible',
  ocupada: 'Ocupada',
  no_disponible: 'No disponible',
  inactiva: 'Inactiva',
};

export const CABIN_AVAILABILITY_VARIANTS: Record<
  CabinAvailabilityStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'muted'
> = {
  disponible: 'success',
  ocupada: 'ochre',
  no_disponible: 'earth',
  inactiva: 'muted',
};

export const CABIN_BOOKING_STATUS_LABELS: Record<CabinBookingStatus, string> = {
  pendiente_pago: 'Pendiente de pago',
  confirmada: 'Confirmada',
  completada: 'Completada',
  cancelada: 'Cancelada',
};

export const CABIN_BOOKING_STATUS_VARIANTS: Record<
  CabinBookingStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'muted'
> = {
  pendiente_pago: 'ochre',
  confirmada: 'success',
  completada: 'default',
  cancelada: 'muted',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  transferencia_bancaria: 'Transferencia bancaria',
  consignacion: 'Consignación bancaria',
  efectivo: 'Efectivo en Maloca',
  wompi: 'Wompi (Pasarela)',
  mercado_pago: 'Mercado Pago',
  stripe: 'Stripe',
  sandbox_mock: 'Pasarela Sandbox',
  otro: 'Otro método',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pendiente: 'Pendiente',
  en_verificacion: 'En verificación',
  verificado: 'Verificado',
  rechazado: 'Rechazado',
  cancelado: 'Cancelado',
  reembolsado: 'Reembolsado',
};

export const PAYMENT_STATUS_VARIANTS: Record<
  PaymentStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'muted'
> = {
  pendiente: 'ochre',
  en_verificacion: 'default',
  verificado: 'success',
  rechazado: 'earth',
  cancelado: 'muted',
  reembolsado: 'muted',
};

export const FINANCIAL_STATUS_LABELS: Record<FinancialEntryStatus, string> = {
  pendiente: 'Pendiente',
  pagado: 'Pagado',
  parcial: 'Parcial',
  anulado: 'Anulado',
};

export const FINANCIAL_STATUS_VARIANTS: Record<
  FinancialEntryStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'muted'
> = {
  pendiente: 'ochre',
  pagado: 'success',
  parcial: 'default',
  anulado: 'muted',
};
