import type {
  DeliveryMethod,
  InventoryMovementType,
  OrderStatus,
  ProductStatus,
} from '@suma-kaugsai/shared-types';

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  borrador: 'Borrador',
  activo: 'Activo',
  agotado: 'Agotado',
  inactivo: 'Inactivo',
  archivado: 'Archivado',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: 'Pendiente',
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  en_preparacion: 'En preparación',
  enviado: 'Enviado',
  listo_para_recoger: 'Listo para recoger',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  devuelto: 'Devuelto',
};

export const ORDER_STATUS_VARIANTS: Record<
  OrderStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'danger' | 'muted'
> = {
  pendiente: 'muted',
  pendiente_pago: 'ochre',
  pagado: 'default',
  en_preparacion: 'earth',
  enviado: 'default',
  listo_para_recoger: 'default',
  entregado: 'success',
  cancelado: 'danger',
  devuelto: 'danger',
};

export const INVENTORY_MOVEMENT_LABELS: Record<InventoryMovementType, string> = {
  entrada_compra: 'Entrada · Compra',
  entrada_devolucion: 'Entrada · Devolución',
  entrada_ajuste: 'Entrada · Ajuste',
  salida_venta: 'Salida · Venta',
  salida_ajuste: 'Salida · Ajuste',
  transferencia_entrada: 'Transferencia · Entrada',
  transferencia_salida: 'Transferencia · Salida',
};

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethod, string> = {
  envio_nacional: 'Envío nacional',
  recogida_maloca: 'Recogida en la Maloca',
};
