export const ROLE_CODES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  TAITA: 'TAITA',
  COLLABORATOR: 'COLLABORATOR',
  STORE_ADMIN: 'STORE_ADMIN',
  CABIN_ADMIN: 'CABIN_ADMIN',
  EVENT_ORGANIZER: 'EVENT_ORGANIZER',
  PARTICIPANT: 'PARTICIPANT',
} as const;

export type RoleCode = (typeof ROLE_CODES)[keyof typeof ROLE_CODES];

export const PERMISSIONS = {
  // Users & RBAC
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  ROLES_READ: 'roles:read',
  ROLES_MANAGE: 'roles:manage',
  PERMISSIONS_READ: 'permissions:read',

  // Taitas
  TAITAS_READ: 'taitas:read',
  TAITAS_CREATE: 'taitas:create',
  TAITAS_UPDATE: 'taitas:update',
  TAITAS_DELETE: 'taitas:delete',
  TAITAS_PANEL_ACCESS: 'taitas:panel_access',
  TAITA_NOTES_CREATE_ASSIGNED: 'taita_notes:create_assigned',
  TAITA_NOTES_READ_ASSIGNED: 'taita_notes:read_assigned',
  TAITA_NOTES_UPDATE_OWN: 'taita_notes:update_own',

  // Ceremonies
  CEREMONIES_READ: 'ceremonies:read',
  CEREMONIES_CREATE: 'ceremonies:create',
  CEREMONIES_UPDATE: 'ceremonies:update',
  CEREMONIES_DELETE: 'ceremonies:delete',
  CEREMONIES_PUBLISH: 'ceremonies:publish',
  CEREMONIES_READ_ASSIGNED: 'ceremonies:read_assigned',

  // Reservations
  RESERVATIONS_READ: 'reservations:read',
  RESERVATIONS_CREATE: 'reservations:create',
  RESERVATIONS_UPDATE: 'reservations:update',
  RESERVATIONS_REVIEW: 'reservations:review',
  RESERVATIONS_APPROVE: 'reservations:approve',
  RESERVATIONS_REJECT: 'reservations:reject',
  RESERVATIONS_CANCEL: 'reservations:cancel',
  RESERVATIONS_ATTENDANCE: 'reservations:attendance',
  RESERVATIONS_READ_OWN: 'reservations:read_own',
  RESERVATIONS_READ_ASSIGNED: 'reservations:read_assigned',

  // Health Screenings (Segregated Sensitive Module)
  HEALTH_SCREENINGS_CREATE_OWN: 'health_screenings:create_own',
  HEALTH_SCREENINGS_READ_OWN: 'health_screenings:read_own',
  HEALTH_SCREENINGS_READ_ASSIGNED: 'health_screenings:read_assigned',
  HEALTH_SCREENINGS_READ_ALL: 'health_screenings:read_all',
  HEALTH_SCREENINGS_UPDATE_REVIEW: 'health_screenings:update_review',
  HEALTH_SCREENINGS_MANAGE_RETENTION: 'health_screenings:manage_retention',
  HEALTH_SCREENINGS_AUDIT_READ: 'health_screenings:audit_read',

  // Store & Inventory
  PRODUCTS_READ: 'products:read',
  PRODUCTS_CREATE: 'products:create',
  PRODUCTS_UPDATE: 'products:update',
  PRODUCTS_DELETE: 'products:delete',
  CATEGORIES_MANAGE: 'categories:manage',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_ADJUST: 'inventory:adjust',
  INVENTORY_TRANSFER: 'inventory:transfer',
  INVENTORY_MOVEMENTS_READ: 'inventory:movements_read',
  ORDERS_READ: 'orders:read',
  ORDERS_UPDATE_STATUS: 'orders:update_status',
  ORDERS_CANCEL: 'orders:cancel',
  ORDERS_REFUND: 'orders:refund',
  ORDERS_READ_OWN: 'orders:read_own',
  ORDERS_CREATE_OWN: 'orders:create_own',

  // Payments & Finance
  PAYMENTS_READ: 'payments:read',
  PAYMENTS_CREATE_OWN: 'payments:create_own',
  PAYMENTS_UPLOAD_PROOF_OWN: 'payments:upload_proof_own',
  PAYMENTS_VERIFY: 'payments:verify',
  PAYMENTS_RECONCILE: 'payments:reconcile',
  PAYMENTS_MODIFY_RECONCILED: 'payments:modify_reconciled',
  FINANCE_READ: 'finance:read',
  FINANCE_INCOMES_MANAGE: 'finance:incomes_manage',
  FINANCE_EXPENSES_MANAGE: 'finance:expenses_manage',
  FINANCE_RECEIVABLES_MANAGE: 'finance:receivables_manage',
  FINANCE_PAYABLES_MANAGE: 'finance:payables_manage',
  FINANCE_EXPORT: 'finance:export',

  // Suppliers & Purchases
  SUPPLIERS_READ: 'suppliers:read',
  SUPPLIERS_MANAGE: 'suppliers:manage',
  PURCHASES_READ: 'purchases:read',
  PURCHASES_MANAGE: 'purchases:manage',
  PURCHASES_RECEIVE: 'purchases:receive',

  // CRM, Notifications, Content, Reports, Audit, Settings
  CRM_READ: 'crm:read',
  CRM_NOTES_MANAGE: 'crm:notes_manage',
  CRM_SEGMENTS_READ: 'crm:segments_read',
  CRM_COMMUNICATIONS_MANAGE: 'crm:communications_manage',
  NOTIFICATIONS_READ_OWN: 'notifications:read_own',
  NOTIFICATIONS_TEMPLATES_MANAGE: 'notifications:templates_manage',
  NOTIFICATIONS_SEND_MANUAL: 'notifications:send_manual',
  CONTENT_MANAGE: 'content:manage',
  DASHBOARD_ADMIN_READ: 'dashboard:admin_read',
  REPORTS_READ: 'reports:read',
  REPORTS_EXPORT: 'reports:export',
  TABLES_EXPORT_EXCEL: 'tables:export_excel',
  AUDIT_READ: 'audit:read',
  AUDIT_EXPORT: 'audit:export',
  SETTINGS_READ: 'settings:read',
  SETTINGS_MANAGE: 'settings:manage',
  INTEGRATIONS_MANAGE: 'integrations:manage',
  BACKUPS_MANAGE: 'backups:manage',

  // Cabins & Lodging Marketplace
  CABINS_READ: 'cabins:read',
  CABINS_READ_OWN: 'cabins:read_own',
  CABINS_CREATE: 'cabins:create',
  CABINS_UPDATE_OWN: 'cabins:update_own',
  CABINS_MANAGE_AVAILABILITY: 'cabins:manage_availability',
  CABINS_MANAGE_ALL: 'cabins:manage_all',
  CABINS_HOSTS_MANAGE: 'cabins:hosts_manage',
  CABINS_HOSTS_CREATE_OWN: 'cabins:hosts_create_own',
  CABINS_HOSTS_UPDATE_OWN: 'cabins:hosts_update_own',
  CABINS_BOOKINGS_READ_OWN: 'cabins:bookings_read_own',
  CABINS_BOOKINGS_CREATE: 'cabins:bookings_create',

  // Multi-Store Marketplace
  STORES_READ_OWN: 'stores:read_own',
  STORES_CREATE: 'stores:create',
  STORES_UPDATE_OWN: 'stores:update_own',
  STORES_MANAGE_ALL: 'stores:manage_all',
  STORES_APPROVE: 'stores:approve',
  PRODUCTS_READ_OWN: 'products:read_own',
  PRODUCTS_CREATE_OWN: 'products:create_own',
  PRODUCTS_UPDATE_OWN: 'products:update_own',
  PRODUCTS_DELETE_OWN: 'products:delete_own',
  INVENTORY_READ_OWN: 'inventory:read_own',
  INVENTORY_ADJUST_OWN: 'inventory:adjust_own',
  ORDERS_READ_OWN_STORE: 'orders:read_own_store',
  ORDERS_UPDATE_STATUS_OWN_STORE: 'orders:update_status_own_store',

  // Billing, Bank Accounts, Tariffs, Add-ons & Reviews Moderation
  BILLING_READ_OWN: 'billing:read_own',
  BILLING_MANAGE_OWN: 'billing:manage_own',
  BILLING_READ_ALL: 'billing:read_all',
  BILLING_VERIFY: 'billing:verify',
  TARIFFS_MANAGE: 'tariffs:manage',
  ADDONS_MANAGE: 'addons:manage',
  PARTNER_FINANCE_READ_OWN: 'partner_finance:read_own',
  PARTNER_FINANCE_MANAGE: 'partner_finance:manage',
  REVIEWS_MODERATE: 'reviews:moderate',

  // Cultural Events (Multi-Organizer + Curated Categories)
  CULTURAL_EVENTS_READ: 'cultural_events:read',
  CULTURAL_EVENTS_MANAGE_ALL: 'cultural_events:manage_all',
  CULTURAL_EVENTS_APPROVE: 'cultural_events:approve',
  CULTURAL_EVENTS_CATEGORIES_MANAGE: 'cultural_events:categories_manage',
  CULTURAL_EVENTS_ORGANIZERS_MANAGE: 'cultural_events:organizers_manage',
  CULTURAL_EVENTS_READ_OWN: 'cultural_events:read_own',
  CULTURAL_EVENTS_CREATE_OWN: 'cultural_events:create_own',
  CULTURAL_EVENTS_UPDATE_OWN: 'cultural_events:update_own',
  CULTURAL_EVENTS_REGISTRATIONS_READ_OWN: 'cultural_events:registrations_read_own',
  CULTURAL_EVENTS_ATTENDANCE_OWN: 'cultural_events:attendance_own',
  CULTURAL_EVENTS_ORGANIZER_MANAGE_OWN: 'cultural_events:organizer_manage_own',

  // Spiritual Cleansings (With Selected Taita)
  CLEANSINGS_SERVICES_MANAGE: 'cleansings:services_manage',
  CLEANSINGS_READ_ALL: 'cleansings:read_all',
  CLEANSINGS_MANAGE_ALL: 'cleansings:manage_all',
  CLEANSINGS_READ_ASSIGNED: 'cleansings:read_assigned',
  CLEANSINGS_MANAGE_ASSIGNED: 'cleansings:manage_assigned',
  CLEANSINGS_NOTES_OWN: 'cleansings:notes_own',
  CLEANSINGS_CREATE_OWN: 'cleansings:create_own',
  CLEANSINGS_READ_OWN: 'cleansings:read_own',

  // Memories (Suma Kaugsai Ceremonies & Cultural Events Archive)
  MEMORIES_READ_ADMIN: 'memories:read_admin',
  MEMORIES_CREATE: 'memories:create',
  MEMORIES_UPDATE: 'memories:update',
  MEMORIES_PUBLISH: 'memories:publish',
  MEMORIES_DELETE: 'memories:delete',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const RESERVATION_STATUSES = [
  'borrador',
  'pendiente_revision',
  'en_revision',
  'aprobada',
  'pendiente_pago',
  'confirmada',
  'rechazada',
  'cancelada',
  'lista_espera',
  'asistio',
  'no_asistio',
] as const;

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const RESERVATION_CAPACITY_CONSUMING_STATUSES: readonly ReservationStatus[] = [
  'pendiente_revision',
  'en_revision',
  'aprobada',
  'pendiente_pago',
  'confirmada',
  'asistio',
];

export const VALID_RESERVATION_TRANSITIONS: Record<ReservationStatus, readonly ReservationStatus[]> = {
  borrador: ['pendiente_revision', 'lista_espera', 'cancelada'],
  lista_espera: ['pendiente_revision', 'cancelada'],
  pendiente_revision: ['en_revision', 'cancelada'],
  en_revision: ['aprobada', 'rechazada', 'cancelada'],
  aprobada: ['pendiente_pago', 'cancelada'],
  pendiente_pago: ['confirmada', 'cancelada'],
  confirmada: ['asistio', 'no_asistio', 'cancelada'],
  rechazada: [],
  cancelada: [],
  asistio: [],
  no_asistio: [],
};

export const ORDER_STATUSES = [
  'pendiente',
  'pendiente_pago',
  'pagado',
  'en_preparacion',
  'enviado',
  'listo_para_recoger',
  'entregado',
  'cancelado',
  'devuelto',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pendiente: ['pendiente_pago', 'cancelado'],
  pendiente_pago: ['pagado', 'cancelado'],
  pagado: ['en_preparacion', 'cancelado'],
  en_preparacion: ['enviado', 'listo_para_recoger'],
  enviado: ['entregado', 'devuelto'],
  listo_para_recoger: ['entregado', 'devuelto'],
  entregado: ['devuelto'],
  cancelado: [],
  devuelto: [],
};

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
    pagination?: PaginationMeta;
  };
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    statusCode: number;
    details?: unknown[];
    requestId: string;
    timestamp: string;
  };
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface UserProfileSummary {
  firstName: string;
  lastName: string;
  documentType: string | null;
  documentNumber: string | null;
  phone: string | null;
  birthDate: string | null;
  preferredChannel: string;
  marketingConsent: boolean;
  avatarUrl: string | null;
  socialLinks?: Record<string, string> | null;
}

export interface RoleBrief {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  profile: UserProfileSummary | null;
  roles: RoleBrief[];
  permissions: PermissionCode[];
}

export interface AuthSessionResponse {
  accessToken: string;
  expiresIn: string;
  user: AuthUser;
}

export interface UserListItem {
  id: string;
  email: string;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  profile: {
    firstName: string;
    lastName: string;
    phone: string | null;
    documentType: string | null;
    documentNumber: string | null;
    avatarUrl: string | null;
  } | null;
  roles: RoleBrief[];
}

export interface UserDetail extends UserListItem {
  profile: UserProfileSummary | null;
  updatedAt: string;
  stats: {
    reservationsCount: number;
    ordersCount: number;
  };
}

export interface PermissionItem {
  id: string;
  code: PermissionCode;
  module: string;
  action: string;
  description: string | null;
}

export interface RoleDetail {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  usersCount: number;
  permissions: PermissionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    rolesCount: number;
    permissionsCount: number;
    ceremoniesCount: number;
    productsCount: number;
    ordersCount: number;
    auditEventsLast24h: number;
  };
  usersByRole: Array<{
    roleCode: string;
    roleName: string;
    count: number;
  }>;
  recentAudit: Array<{
    id: string;
    module: string;
    action: string;
    entityName: string;
    entityId: string | null;
    outcome: string;
    actorEmail: string | null;
    createdAt: string;
  }>;
}

export const DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE = 6;

export interface PublicPaginationConfig {
  defaultPageSize: number;
  homePageSize: number;
  ceremoniesPageSize: number;
  cabinsPageSize: number;
  taitasPageSize: number;
  storePageSize: number;
  culturalEventsPageSize: number;
  memoriesPageSize: number;
}

export interface PublicModulesVisibility {
  ceremonies: boolean;
  spiritualCleansings: boolean;
  culturalEvents: boolean;
  cabins: boolean;
  taitas: boolean;
  memories: boolean;
  store: boolean;
}

export interface PublicOverview {
  siteName: string;
  siteMotto: string;
  siteDescription: string;
  logoUrl: string | null;
  about: string | null;
  mission: string | null;
  vision: string | null;
  values: string | null;
  currency: string;
  timezone: string;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  locationLabel: string | null;
  contactAddress: string | null;
  contactHours: string | null;
  socialInstagram: string | null;
  socialFacebook: string | null;
  socialYoutube: string | null;
  pagination: PublicPaginationConfig;
  modulesVisibility: PublicModulesVisibility;
  stats: {
    publishedCeremonies: number;
    activeTaitas: number;
    activeProducts: number;
  };
  faqs: Array<{
    id: string;
    category: string;
    question: string;
    answer: string;
  }>;
  testimonials: Array<{
    id: string;
    authorName: string;
    location: string | null;
    content: string;
  }>;
}

// ============================================================================
// FASE 4 — TAITAS, CEREMONIAS, RESERVAS, TAMIZAJE Y NOTIFICACIONES
// ============================================================================

export const CEREMONY_STATUSES = [
  'borrador',
  'publicada',
  'cerrada',
  'completada',
  'cancelada',
  'archivada',
] as const;

export type CeremonyStatus = (typeof CEREMONY_STATUSES)[number];

export const HEALTH_RISK_FLAGS = [
  'pendiente',
  'sin_alertas',
  'requiere_aclaracion',
  'requiere_valoracion_medica',
  'no_apto_temporal',
] as const;

export type HealthRiskFlag = (typeof HEALTH_RISK_FLAGS)[number];

export interface TaitaPublicItem {
  id: string;
  publicName: string;
  slug: string;
  photoUrl: string | null;
  authorizedBio: string | null;
  trajectory: string | null;
  experience: string | null;
  lineage: string | null;
  lineageConsent: boolean;
}

export interface TaitaAdminItem extends TaitaPublicItem {
  userId: string;
  userEmail: string;
  isPublic: boolean;
  ceremoniesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CeremonyTaitaBrief {
  taitaId: string;
  publicName: string;
  slug: string;
  photoUrl: string | null;
  isLead: boolean;
  lineage: string | null;
}

export interface MalocaItem {
  id: string;
  slug: string;
  name: string;
  shortDesc: string | null;
  description: string;
  location: string;
  addressDetails: string | null;
  maxCapacity: number;
  amenities: string | null;
  coverImageUrl: string | null;
  galleryUrls: string[];
  mapUrl: string | null;
  contactWhatsapp?: string | null;
  socialLinks?: Record<string, string> | null;
  showSocialLinksPublicly?: boolean;
  taitaId?: string | null;
  taitaName?: string | null;
  lineageOrCabildo?: string | null;
  isActive: boolean;
  isPublic: boolean;
  ceremoniesCount: number;
  activeCeremoniesCount?: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CeremonyMalocaBrief {
  id: string;
  slug: string;
  name: string;
  location: string;
  addressDetails: string | null;
  maxCapacity: number;
  amenities: string | null;
  coverImageUrl: string | null;
  galleryUrls: string[];
  mapUrl: string | null;
  taitaId?: string | null;
  taitaName?: string | null;
  lineageOrCabildo?: string | null;
}

export interface CeremonyItem {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  description: string;
  coverImageUrl: string | null;
  startAt: string;
  endAt: string;
  durationHours: number;
  location: string;
  locationDetails: string | null;
  malocaId: string | null;
  maloca: CeremonyMalocaBrief | null;
  maxCapacity: number;
  occupiedSpots: number;
  availableSpots: number;
  waitlistCount: number;
  price: number;
  currency: string;
  requirements: string | null;
  preparationInfo: string | null;
  conditions: string | null;
  bookingOpenAt: string;
  bookingCloseAt: string;
  allowPartialPayment: boolean;
  minDepositPercent: number;
  status: CeremonyStatus;
  isFeatured: boolean;
  taitas: CeremonyTaitaBrief[];
  services: CeremonyServiceItem[];
  createdAt: string;
  updatedAt: string;
}

export const CEREMONY_SERVICE_CATEGORIES = [
  'hospedaje',
  'alimentacion',
  'transporte',
  'acompanamiento',
  'comodidades',
  'naturaleza',
  'otro',
] as const;

export type CeremonyServiceCategory = (typeof CEREMONY_SERVICE_CATEGORIES)[number];

export const SERVICE_SCOPES = ['ceremonia', 'cabana', 'ambos'] as const;
export type ServiceScope = (typeof SERVICE_SCOPES)[number];

export interface ServiceCatalogItem {
  id: string;
  code: string;
  name: string;
  category: CeremonyServiceCategory;
  scope: ServiceScope;
  description: string | null;
  defaultPrice: number;
  defaultCapacity: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CeremonyServiceItem {
  id: string;
  catalogId: string | null;
  name: string;
  category: CeremonyServiceCategory;
  description: string | null;
  price: number;
  isIncluded: boolean;
  isRequired: boolean;
  maxCapacity: number | null;
  occupiedSpots: number;
  availableSpots: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ReservationServiceItem {
  id: string;
  ceremonyServiceId: string;
  nameSnapshot: string;
  categorySnapshot: CeremonyServiceCategory;
  quantity: number;
  unitPriceSnapshot: number;
  lineTotal: number;
}

export interface ReservationHistoryItem {
  id: string;
  previousStatus: ReservationStatus | null;
  newStatus: ReservationStatus;
  justification: string | null;
  changedByEmail: string;
  createdAt: string;
}

export interface ReservationListItem {
  id: string;
  code: string;
  ceremonyId: string;
  ceremonyTitle: string;
  ceremonySlug: string;
  ceremonyStartAt: string;
  userId: string;
  participantName: string;
  participantEmail: string;
  status: ReservationStatus;
  baseAmount: number;
  servicesAmount: number;
  discountAmount: number;
  amount: number;
  paidAmount: number;
  balanceDue: number;
  allowPartialPayment: boolean;
  minDepositPercent: number;
  currency: string;
  waitlistPosition: number | null;
  paymentDueAt: string | null;
  approvedAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  attendanceAt: string | null;
  hasHealthScreening: boolean;
  createdAt: string;
}

export interface ReservationDetail extends ReservationListItem {
  cancellationNote: string | null;
  ceremonyLocation: string;
  ceremonyEndAt: string;
  services: ReservationServiceItem[];
  history: ReservationHistoryItem[];
}

export interface HealthScreeningPayload {
  medicalHistory: string;
  allergies: string;
  medications: string;
  conditions: string;
  safetyFactors: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  voluntaryNotes?: string;
}

export interface HealthScreeningMeta {
  id: string;
  reservationId: string;
  userId: string;
  riskFlag: HealthRiskFlag;
  consentVersion: string;
  consentAcceptedAt: string;
  consentRevokedAt: string | null;
  retentionUntil: string;
  purgedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HealthScreeningDecryptedResponse extends HealthScreeningMeta {
  payload: HealthScreeningPayload | null;
  nonMedicalNotice: string;
  accessAudited: true;
}

export interface SensitiveAccessLogItem {
  id: string;
  healthScreeningId: string;
  userId: string;
  actorEmail: string;
  action: string;
  granted: boolean;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  channel: 'email' | 'whatsapp' | 'interna';
  eventType: string;
  status: 'pendiente' | 'enviada' | 'fallida' | 'leida';
  subject: string | null;
  bodyRendered: string;
  actionUrl?: string | null;
  sentAt: string | null;
  readAt: string | null;
  createdAt: string;
}

// ============================================================================
// FASE 5 — TIENDA VIRTUAL, INVENTARIO TRANSACCIONAL, CARRITO Y PEDIDOS
// ============================================================================

export const PRODUCT_STATUSES = [
  'borrador',
  'activo',
  'agotado',
  'inactivo',
  'archivado',
] as const;

export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const INVENTORY_MOVEMENT_TYPES = [
  'entrada_compra',
  'entrada_devolucion',
  'entrada_ajuste',
  'salida_venta',
  'salida_ajuste',
  'transferencia_entrada',
  'transferencia_salida',
] as const;

export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

export const DELIVERY_METHODS = ['envio_nacional', 'recogida_maloca'] as const;

export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export interface CategoryItem {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productsCount: number;
}

export interface ProductImageItem {
  id: string;
  url: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductVariantItem {
  id: string;
  sku: string;
  name: string;
  attributes: Record<string, unknown> | null;
  priceOverride: number | null;
  isActive: boolean;
  stockActual: number;
  inventoryId: string | null;
}

export interface ProductItem {
  id: string;
  storeId?: string | null;
  storeName?: string | null;
  storeSlug?: string | null;
  storeLogoUrl?: string | null;
  storeCity?: string | null;
  publicContactPhone?: string | null;
  publicContactWhatsapp?: string | null;
  publicAddress?: string | null;
  publicSocialLinks?: Record<string, string> | null;
  exposeStoreName?: boolean;
  exposeStorePhone?: boolean;
  exposeStoreAddress?: boolean;
  exposeStoreSocialLinks?: boolean;
  specialPermissionsActive?: boolean;
  specialCommissionPercent?: number | null;
  specialPermissionsStartsAt?: string | null;
  specialPermissionsExpiresAt?: string | null;
  permissionsSummary?: ProductPermissionsSummary;
  ratingAvg?: number;
  ratingCount?: number;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  slug: string;
  sku: string;
  referenceCode: string | null;
  name: string;
  shortDesc: string | null;
  description: string;
  price: number;
  promoPrice: number | null;
  effectivePrice: number;
  weightGrams: number | null;
  dimensions: string | null;
  regulatoryNote: string | null;
  status: ProductStatus;
  isVisible: boolean;
  isFeatured: boolean;
  totalStock: number;
  baseInventoryId: string | null;
  images: ProductImageItem[];
  variants: ProductVariantItem[];
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  storeId?: string | null;
  storeName?: string | null;
  productId: string;
  productName: string;
  productStatus: ProductStatus;
  variantId: string | null;
  variantName: string | null;
  skuKey: string;
  stockActual: number;
  stockReserved: number;
  stockMinimo: number;
  isLowStock: boolean;
  locationCode: string;
  updatedAt: string;
}

export interface InventoryMovementItem {
  id: string;
  storeId?: string | null;
  storeName?: string | null;
  inventoryId: string;
  skuKey: string;
  productName: string;
  variantName: string | null;
  type: InventoryMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  responsibleEmail: string;
  createdAt: string;
}

export interface CartItemView {
  id: string;
  storeId?: string | null;
  storeDisplayName?: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  availableStock: number;
}

export interface CartStoreGroup {
  storeKey: string;
  storeId: string | null;
  displayName: string;
  city: string | null;
  allowsNationalShipping: boolean;
  allowsLocalPickup: boolean;
  defaultShippingFee: number;
  itemsCount: number;
  subtotal: number;
  items: CartItemView[];
}

export interface CartView {
  id: string;
  items: CartItemView[];
  storeGroups?: CartStoreGroup[];
  itemsCount: number;
  subtotal: number;
  currency: string;
}

export interface OrderItemView {
  id: string;
  productId: string;
  variantId: string | null;
  productNameSnapshot: string;
  skuSnapshot: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderListItem {
  id: string;
  code: string;
  checkoutGroupCode?: string | null;
  storeId?: string | null;
  storeName?: string | null;
  userId: string;
  customerName: string;
  customerEmail: string;
  deliveryMethod: DeliveryMethod;
  status: OrderStatus;
  subtotal: number;
  discountAmount: number;
  shippingAmount: number;
  taxAmount: number;
  total: number;
  currency: string;
  itemsCount: number;
  shippingCarrier: string | null;
  trackingNumber: string | null;
  createdAt: string;
}

export interface MultiOrderCheckoutResponse {
  checkoutGroupCode: string;
  orders: OrderDetail[];
  grandTotal: number;
  currency: string;
}

export interface MediaUploadResponse {
  url: string;
  filename: string;
  category:
    | 'avatars'
    | 'products'
    | 'taitas'
    | 'ceremonies'
    | 'branding'
    | 'malocas'
    | 'cabins'
    | 'events'
    | 'memories';
  mimeType: string;
  sizeBytes: number;
}

export interface OrderDetail extends OrderListItem {
  customerNotes: string | null;
  internalNotes: string | null;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  shippingAddress: {
    recipient: string;
    phone: string | null;
    country: string;
    department: string;
    city: string;
    addressLine: string;
    reference: string | null;
  } | null;
  items: OrderItemView[];
}

// ============================================================================
// FASE 6 — PAGOS, COMPROBANTES PRIVADOS, WEBHOOKS HMAC Y FINANZAS
// ============================================================================

export const PAYMENT_METHODS = [
  'wompi',
  'mercado_pago',
  'stripe',
  'transferencia_bancaria',
  'consignacion',
  'efectivo',
  'sandbox_mock',
  'otro',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  'pendiente',
  'en_verificacion',
  'verificado',
  'rechazado',
  'cancelado',
  'reembolsado',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const FINANCIAL_ENTRY_STATUSES = ['pendiente', 'pagado', 'parcial', 'anulado'] as const;

export type FinancialEntryStatus = (typeof FINANCIAL_ENTRY_STATUSES)[number];

export interface PaymentProofItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  reviewStatus: 'pendiente' | 'aprobado' | 'rechazado';
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface PaymentItem {
  id: string;
  referenceCode: string;
  reservationId: string | null;
  reservationCode: string | null;
  orderId: string | null;
  orderCode: string | null;
  cabinBookingId: string | null;
  cabinBookingCode: string | null;
  userId: string;
  userName: string;
  userEmail: string;
  method: PaymentMethod;
  provider: string | null;
  status: PaymentStatus;
  amount: number;
  currency: string;
  reconciled: boolean;
  reconciledAt: string | null;
  verifiedAt: string | null;
  notes: string | null;
  proofs: PaymentProofItem[];
  createdAt: string;
}

export interface FinancialCategoryItem {
  id: string;
  type: 'ingreso' | 'egreso';
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface IncomeItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  paymentId: string | null;
  ceremonyId: string | null;
  ceremonyTitle: string | null;
  sourceType: string;
  concept: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod | null;
  status: FinancialEntryStatus;
  dueDate: string | null;
  occurredAt: string;
  recordedByEmail: string;
  notes: string | null;
  createdAt: string;
}

export interface ExpenseItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  ceremonyId: string | null;
  ceremonyTitle: string | null;
  supplierId: string | null;
  supplierName: string | null;
  concept: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod | null;
  status: FinancialEntryStatus;
  dueDate: string | null;
  paidAt: string | null;
  recordedByEmail: string;
  notes: string | null;
  createdAt: string;
}

export interface CeremonyFinancialBalance {
  ceremonyId: string;
  ceremonyTitle: string;
  ceremonyStartAt: string;
  totalIncomes: number;
  totalExpenses: number;
  netBalance: number;
  reservationsCount: number;
}

export interface CashflowSummary {
  totals: {
    totalIncomesPaid: number;
    totalExpensesPaid: number;
    netCashflow: number;
    receivablesPending: number;
    payablesPending: number;
  };
  incomesByCategory: Array<{ categoryCode: string; categoryName: string; total: number }>;
  expensesByCategory: Array<{ categoryCode: string; categoryName: string; total: number }>;
  ceremonyBalances: CeremonyFinancialBalance[];
}

// ============================================================================
// FASE 7 — PROVEEDORES, COMPRAS, CRM, PANEL TAITA, CONTENIDO, AUDITORÍA Y CONFIG
// ============================================================================

export const SUPPLIER_STATUSES = ['activo', 'inactivo', 'suspendido'] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

export const PURCHASE_ORDER_STATUSES = [
  'borrador',
  'emitida',
  'parcialmente_recibida',
  'recibida',
  'cancelada',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export interface SupplierItem {
  id: string;
  taxId: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  suppliedProducts: string | null;
  rating: number | null;
  status: SupplierStatus;
  notes: string | null;
  purchaseOrdersCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItemView {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  variantId: string | null;
  variantName: string | null;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrderView {
  id: string;
  code: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  totalAmount: number;
  currency: string;
  expectedAt: string | null;
  receivedAt: string | null;
  notes: string | null;
  items: PurchaseOrderItemView[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmNoteItem {
  id: string;
  userId: string;
  authorId: string;
  authorEmail: string;
  content: string;
  createdAt: string;
}

export interface CrmParticipantItem {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  city: string | null;
  isActive: boolean;
  marketingConsent: boolean;
  reservationsCount: number;
  ordersCount: number;
  totalSpent: number;
  notesCount: number;
  segment: 'frecuente' | 'ceremonias' | 'tienda' | 'nuevo';
  lastActivityAt: string | null;
  createdAt: string;
}

export interface CrmSegmentsSummary {
  totalParticipants: number;
  marketingOptInCount: number;
  bySegment: {
    frecuente: number;
    ceremonias: number;
    tienda: number;
    nuevo: number;
  };
}

export interface TaitaObservationView {
  id: string;
  reservationId: string;
  taitaId: string;
  taitaName: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaitaPanelCeremonyItem {
  id: string;
  slug: string;
  title: string;
  startAt: string;
  endAt: string;
  location: string;
  status: CeremonyStatus;
  maxCapacity: number;
  occupiedSpots: number;
  isLead: boolean;
  reservationsCount: number;
  confirmedCount: number;
}

export interface TaitaPanelParticipantItem {
  reservationId: string;
  reservationCode: string;
  status: ReservationStatus;
  participantName: string;
  participantEmail: string;
  hasHealthScreening: boolean;
  observationsCount: number;
  attendanceAt: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  userEmail: string | null;
  module: string;
  action: string;
  entityName: string;
  entityId: string | null;
  outcome: string;
  beforeRedacted: Record<string, unknown> | null;
  afterRedacted: Record<string, unknown> | null;
  ipAddress: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface SettingItem {
  id: string;
  key: string;
  value: unknown;
  groupName: string;
  description: string | null;
  isPublic: boolean;
  updatedAt: string;
}

export interface TestimonialAdminItem {
  id: string;
  authorName: string;
  location: string | null;
  content: string;
  authorized: boolean;
  isPublic: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface FaqAdminItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  sortOrder: number;
  isPublic: boolean;
  createdAt: string;
}

export interface ContactMessageItem {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface ReportsSummary {
  ceremonies: {
    total: number;
    published: number;
    totalCapacity: number;
    totalOccupied: number;
    occupancyRatePercent: number;
  };
  reservationsByStatus: Array<{ status: ReservationStatus; count: number }>;
  store: {
    activeProducts: number;
    lowStockItems: number;
    ordersCount: number;
    ordersRevenuePaid: number;
    topProducts: Array<{ productName: string; unitsSold: number; revenue: number }>;
  };
  finance: {
    incomesPaid: number;
    expensesPaid: number;
    netCashflow: number;
    receivablesPending: number;
    payablesPending: number;
  };
  crm: {
    totalUsers: number;
    marketingOptIn: number;
    unreadContacts: number;
  };
}

// ============================================================================
// MÓDULO DE ALQUILER Y GESTIÓN DE CABAÑAS
// ============================================================================

export const CABIN_AVAILABILITY_STATUSES = [
  'disponible',
  'ocupada',
  'no_disponible',
  'inactiva',
] as const;
export type CabinAvailabilityStatus = (typeof CABIN_AVAILABILITY_STATUSES)[number];

export const CABIN_BOOKING_STATUSES = [
  'pendiente_pago',
  'confirmada',
  'completada',
  'cancelada',
] as const;
export type CabinBookingStatus = (typeof CABIN_BOOKING_STATUSES)[number];

export interface CabinHostPublicBrief {
  id: string;
  slug: string;
  name: string;
  shortDesc: string | null;
  description: string | null;
  city: string;
  department: string | null;
  logoUrl: string | null;
  showBrandPublicly?: boolean;
}

export interface CabinHostAdminItem extends CabinHostPublicBrief {
  userId: string;
  userEmail: string;
  userName: string;
  billingProfileId?: string | null;
  culturalFocus?: string | null;
  coverImageUrl?: string | null;
  socialLinks?: Record<string, string> | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  policies?: string | null;
  taxId: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  exactAddress: string | null;
  approvalStatus: ApprovalStatus;
  approvalNotes?: string | null;
  approvedAt?: string | null;
  useGlobalCommission: boolean;
  commissionPercent: number | null;
  fixedFeeAmount: number | null;
  effectiveCommissionPercent: number;
  effectiveFixedFee: number;
  tariffNotes?: string | null;
  showBrandPublicly: boolean;
  showContactPublicly: boolean;
  showAddressPublicly: boolean;
  showSocialLinksPublicly?: boolean;
  capabilities: CabinHostCapabilities;
  addons: EntityAddonSubscriptionItem[];
  isActive: boolean;
  cabinsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CabinServiceItem {
  id: string;
  catalogId: string | null;
  name: string;
  category: CeremonyServiceCategory;
  description: string | null;
  price: number;
  isIncluded: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface CabinReviewItem {
  id: string;
  cabinId: string;
  bookingId: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  moderationStatus?: ReviewModerationStatus;
  publishedImmediately?: boolean;
  message?: string;
  createdAt: string;
}

/**
 * Vista pública de cabaña: NUNCA incluye dirección exacta ni datos de contacto del anfitrión.
 */
export interface CabinPublicItem {
  id: string;
  hostId: string;
  host: CabinHostPublicBrief;
  slug: string;
  name: string;
  city: string;
  department: string | null;
  approxLocation: string;
  shortDesc: string | null;
  description: string;
  maxGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  pricePerNight: number;
  currency: string;
  availabilityStatus: CabinAvailabilityStatus;
  coverImageUrl: string | null;
  galleryUrls: string[];
  ratingAvg: number;
  ratingCount: number;
  isPublic: boolean;
  publicHostContact?: {
    phone: string | null;
    whatsapp: string | null;
    address: string | null;
  } | null;
  publicSocialLinks?: Record<string, string> | null;
  services: CabinServiceItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CabinPublicDetail extends CabinPublicItem {
  reviews: CabinReviewItem[];
}

export interface CabinAdminItem extends CabinPublicItem {
  exactAddress: string;
  arrivalInstructions: string | null;
  reviewModerationMode?: ReviewModerationMode;
  exposeHostPhone?: boolean;
  exposeHostAddress?: boolean;
  bookingsCount: number;
}

export interface CabinBookingItem {
  id: string;
  code: string;
  cabinId: string;
  cabinName: string;
  cabinSlug: string;
  cabinCity: string;
  hostName: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  baseAmount: number;
  servicesAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  currency: string;
  status: CabinBookingStatus;
  guestNotes: string | null;
  hasReview: boolean;
  selectedServices: Array<{
    cabinServiceId: string;
    name: string;
    price: number;
  }>;
  /** Solo presente cuando status es confirmada o completada (pago verificado) */
  privateAccessDetails: {
    exactAddress: string;
    arrivalInstructions: string | null;
    hostContactEmail: string | null;
    hostContactPhone: string | null;
    hostContactWhatsapp: string | null;
  } | null;
  confirmedAt: string | null;
  createdAt: string;
}

// ============================================================================
// FASE 1 — MARKETPLACE MULTI-TIENDA, TARIFAS, FACTURACIÓN Y RESEÑAS
// ============================================================================

export const REGISTRATION_ACCOUNT_TYPES = [
  'participant',
  'store_owner',
  'cabin_host',
  'event_organizer',
] as const;
export type RegistrationAccountType = (typeof REGISTRATION_ACCOUNT_TYPES)[number];

export const APPROVAL_STATUSES = [
  'borrador',
  'pendiente_revision',
  'aprobada',
  'rechazada',
  'suspendida',
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const ADDON_SCOPES = ['tienda', 'cabana', 'ambos', 'evento_cultural', 'todos'] as const;
export type AddonScope = (typeof ADDON_SCOPES)[number];

export const REVIEW_MODERATION_MODES = [
  'heredar_global',
  'automatica',
  'revision_manual',
] as const;
export type ReviewModerationMode = (typeof REVIEW_MODERATION_MODES)[number];

export const REVIEW_MODERATION_STATUSES = [
  'pendiente_revision',
  'aprobada',
  'rechazada',
  'oculta',
] as const;
export type ReviewModerationStatus = (typeof REVIEW_MODERATION_STATUSES)[number];

export interface StoreCapabilities {
  canManageBranding: boolean;
  canManageProducts: boolean;
  canManageInventory: boolean;
  canManageOrders: boolean;
  canManageSuppliers: boolean;
  canViewFinancialSummary: boolean;
  canExportExcel?: boolean;
}

export interface CabinHostCapabilities {
  canManageBranding: boolean;
  canManageCabins: boolean;
  canManageAvailability: boolean;
  canManageServices: boolean;
  canViewBookings: boolean;
  canViewFinancialSummary: boolean;
  canExportExcel?: boolean;
}

export const DEFAULT_STORE_CAPABILITIES: StoreCapabilities = {
  canManageBranding: true,
  canManageProducts: true,
  canManageInventory: true,
  canManageOrders: true,
  canManageSuppliers: false,
  canViewFinancialSummary: true,
  canExportExcel: false,
};

export const DEFAULT_CABIN_HOST_CAPABILITIES: CabinHostCapabilities = {
  canManageBranding: true,
  canManageCabins: true,
  canManageAvailability: true,
  canManageServices: true,
  canViewBookings: true,
  canViewFinancialSummary: true,
  canExportExcel: false,
};

export interface PublicMarketplaceAddonOption {
  id: string;
  code: string;
  featureKey: string;
  name: string;
  description: string | null;
  scope: AddonScope;
  monthlyPrice: number;
  currency: string;
}

export interface PublicRegistrationCommercialInfo {
  currency: string;
  storeDefaultCommissionPercent: number;
  storeDefaultFixedFee: number;
  cabinDefaultCommissionPercent: number;
  cabinDefaultFixedFee: number;
  requireStoreApproval: boolean;
  requireCabinHostApproval: boolean;
  addons: PublicMarketplaceAddonOption[];
}

export interface PartnerEntityCreationSummary {
  id: string;
  slug: string;
  name: string;
  approvalStatus: ApprovalStatus;
}

export interface ActivatePartnerRoleResponse {
  user: AuthUser;
  createdStore: PartnerEntityCreationSummary | null;
  createdCabinHost: PartnerEntityCreationSummary | null;
}

// ============================================================================
// FASE 2 — TARIFAS GLOBALES, SERVICIOS ADICIONALES, TIENDAS Y GOBERNANZA
// ============================================================================

export const ADDON_SUBSCRIPTION_STATUSES = [
  'solicitado',
  'activo',
  'pausado',
  'cancelado',
  'rechazado',
] as const;
export type AddonSubscriptionStatus = (typeof ADDON_SUBSCRIPTION_STATUSES)[number];

export const PRODUCT_PERMISSION_REQUEST_STATUSES = [
  'pendiente_revision',
  'aprobada',
  'rechazada',
  'expirada',
  'revocada',
] as const;
export type ProductPermissionRequestStatus =
  (typeof PRODUCT_PERMISSION_REQUEST_STATUSES)[number];

export interface StoreDefaultPermissionsConfig {
  showBrandPublicly: boolean;
  showContactPublicly: boolean;
  showAddressPublicly: boolean;
  showSocialLinksPublicly: boolean;
  capabilities: StoreCapabilities;
}

export interface SyncStoresGlobalPermissionsResult {
  dryRun: boolean;
  totalEvaluated: number;
  syncedCount: number;
  skippedCount: number;
  syncedStores: Array<{ id: string; name: string }>;
  skippedStores: Array<{ id: string; name: string; reason: string }>;
}

export interface ProductPermissionRequestItem {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  storeId: string;
  storeName: string;
  requestedByName: string;
  requestedByEmail: string;
  requestBrand: boolean;
  requestContact: boolean;
  requestAddress: boolean;
  requestSocialLinks: boolean;
  requestFeatured: boolean;
  justification: string | null;
  status: ProductPermissionRequestStatus;
  proposedCommissionPercent: number;
  approvedCommissionPercent: number | null;
  durationDays: number;
  startsAt: string | null;
  expiresAt: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StoreVisibilityFlags {
  showBrandPublicly: boolean;
  showContactPublicly: boolean;
  showAddressPublicly: boolean;
  showSocialLinksPublicly: boolean;
}

export interface ProductPermissionsSummary {
  storeBaseCommissionPercent: number;
  effectiveCommissionPercent: number;
  inheritedFromGlobal?: StoreVisibilityFlags;
  inheritedFromStore: StoreVisibilityFlags;
  specialPermissions: {
    active: boolean;
    isExpired: boolean;
    exposeStoreName: boolean;
    exposeStorePhone: boolean;
    exposeStoreAddress: boolean;
    exposeStoreSocialLinks: boolean;
    isFeatured: boolean;
    commissionPercent: number | null;
    startsAt: string | null;
    expiresAt: string | null;
    daysRemaining: number | null;
  };
  effective: {
    showBrandPublicly: boolean;
    showContactPublicly: boolean;
    showAddressPublicly: boolean;
    showSocialLinksPublicly: boolean;
    isFeatured: boolean;
  };
  pendingRequest: ProductPermissionRequestItem | null;
}

export interface GlobalTariffConfig {
  currency: string;
  storeDefaultCommissionPercent: number;
  storeDefaultFixedFee: number;
  cabinDefaultCommissionPercent: number;
  cabinDefaultFixedFee: number;
  requireStoreApproval: boolean;
  requireCabinHostApproval: boolean;
  storeDefaultPermissions?: StoreDefaultPermissionsConfig;
  productSpecialCommissionSurchargePercent?: number;
  productSpecialDefaultDurationDays?: number;
}

export interface MarketplaceAddonAdminItem {
  id: string;
  code: string;
  featureKey: string;
  name: string;
  description: string | null;
  scope: AddonScope;
  monthlyPrice: number;
  currency: string;
  sortOrder: number;
  isActive: boolean;
  activeSubscriptionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceTariffsOverview {
  tariffs: GlobalTariffConfig;
  addons: MarketplaceAddonAdminItem[];
}

export interface EntityAddonSubscriptionItem {
  id: string;
  addonId: string;
  addonCode: string;
  featureKey: string;
  addonName: string;
  addonDescription: string | null;
  globalMonthlyPrice: number;
  currency: string;
  status: AddonSubscriptionStatus;
  useGlobalPrice: boolean;
  customMonthlyPrice: number | null;
  effectiveMonthlyPrice: number;
  billingDayOfMonth: number;
  startsAt: string | null;
  endsAt: string | null;
  notes: string | null;
  approvedAt: string | null;
}

export interface StoreAdminItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  billingProfileId: string | null;
  slug: string;
  name: string;
  shortDesc: string | null;
  description: string | null;
  culturalFocus: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  city: string;
  department: string | null;
  address: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  businessHours: string | null;
  socialLinks: Record<string, string> | null;
  shippingPolicy: string | null;
  returnPolicy: string | null;
  allowsNationalShipping: boolean;
  allowsLocalPickup: boolean;
  defaultShippingFee: number;
  isOfficial: boolean;
  approvalStatus: ApprovalStatus;
  approvalNotes: string | null;
  approvedAt: string | null;
  useGlobalCommission: boolean;
  commissionPercent: number | null;
  fixedFeeAmount: number | null;
  effectiveCommissionPercent: number;
  effectiveFixedFee: number;
  tariffNotes: string | null;
  showBrandPublicly: boolean;
  showContactPublicly: boolean;
  showAddressPublicly: boolean;
  showSocialLinksPublicly?: boolean;
  inheritedFromGlobal?: StoreVisibilityFlags;
  effectiveVisibility?: StoreVisibilityFlags;
  capabilities: StoreCapabilities;
  reviewModerationMode: ReviewModerationMode;
  addons: EntityAddonSubscriptionItem[];
  isActive: boolean;
  productsCount: number;
  ordersCount: number;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// FASE 3 — FACTURACIÓN, CUENTAS BANCARIAS CIFRADAS Y FINANZAS DE ALIADOS
// ============================================================================

export const LEGAL_PERSON_TYPES = ['natural', 'juridica'] as const;
export type LegalPersonType = (typeof LEGAL_PERSON_TYPES)[number];

export const TAX_REGIMES = [
  'no_responsable_iva',
  'responsable_iva',
  'regimen_simple',
  'gran_contribuyente',
] as const;
export type TaxRegime = (typeof TAX_REGIMES)[number];

export const BANK_ACCOUNT_TYPES = ['ahorros', 'corriente', 'billetera_digital'] as const;
export type BankAccountType = (typeof BANK_ACCOUNT_TYPES)[number];

export const DOCUMENT_VERIFICATION_STATUSES = [
  'incompleto',
  'pendiente_revision',
  'verificado',
  'rechazado',
] as const;
export type DocumentVerificationStatus = (typeof DOCUMENT_VERIFICATION_STATUSES)[number];

export const PARTNER_ENTITY_TYPES = ['tienda', 'cabana_host', 'organizador_eventos'] as const;
export type PartnerEntityType = (typeof PARTNER_ENTITY_TYPES)[number];

export const SETTLEMENT_STATUSES = [
  'pendiente_liquidacion',
  'incluido_en_corte',
  'girado',
  'anulado',
] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export const MONTHLY_CHARGE_STATUSES = [
  'pendiente',
  'pagado',
  'descontado_de_liquidacion',
  'anulado',
] as const;
export type MonthlyChargeStatus = (typeof MONTHLY_CHARGE_STATUSES)[number];

export interface BankAccountItem {
  id: string;
  billingProfileId: string;
  bankName: string;
  accountType: BankAccountType;
  accountLast4: string;
  accountMasked: string;
  holderName: string;
  holderDocumentType: string;
  holderDocumentNumber: string;
  interbankKey: string | null;
  hasCertificateDocument: boolean;
  isPrimary: boolean;
  verificationStatus: DocumentVerificationStatus;
  verificationNotes: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillingProfileItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  label: string;
  personType: LegalPersonType;
  documentType: string;
  documentNumber: string;
  verificationDigit: string | null;
  legalName: string;
  taxRegime: TaxRegime;
  ciiuCode: string | null;
  billingEmail: string;
  billingPhone: string | null;
  fiscalAddress: string;
  city: string;
  department: string | null;
  hasRutDocument: boolean;
  hasChamberDocument: boolean;
  verificationStatus: DocumentVerificationStatus;
  verificationNotes: string | null;
  verifiedAt: string | null;
  isDefault: boolean;
  bankAccounts: BankAccountItem[];
  linkedStores: Array<{ id: string; name: string }>;
  linkedCabinHosts: Array<{ id: string; name: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerLedgerItem {
  id: string;
  entityType: PartnerEntityType;
  entityId: string | null;
  entityName: string;
  paymentId: string | null;
  paymentReference: string | null;
  orderCode: string | null;
  cabinBookingCode: string | null;
  grossAmount: number;
  commissionPercentSnapshot: number;
  fixedFeeSnapshot: number;
  platformFeeAmount: number;
  netPartnerAmount: number;
  currency: string;
  settlementStatus: SettlementStatus;
  settledAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PartnerMonthlyChargeItem {
  id: string;
  entityType: PartnerEntityType;
  entityId: string | null;
  entityName: string;
  subscriptionId: string | null;
  addonName: string | null;
  billingPeriod: string;
  concept: string;
  amount: number;
  currency: string;
  status: MonthlyChargeStatus;
  dueDate: string | null;
  paidAt: string | null;
  incomeId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PartnerBalanceRow {
  entityType: PartnerEntityType;
  entityId: string;
  entityName: string;
  ownerName: string;
  ownerEmail: string;
  effectiveCommissionPercent: number;
  activeMonthlyAddonsTotal: number;
  grossSalesTotal: number;
  platformCommissionTotal: number;
  netPendingPayout: number;
  netSettledTotal: number;
  pendingMonthlyCharges: number;
  netAfterPendingCharges: number;
  billingStatus: DocumentVerificationStatus | 'sin_perfil';
  primaryBankSummary: string | null;
}

export interface MarketplaceFinanceOverview {
  isGlobalView: boolean;
  currency: string;
  summary: {
    grossPartnerVolume: number;
    platformCommissionsEarned: number;
    monthlyAddonsBilled: number;
    monthlyAddonsCollected: number;
    monthlyAddonsPending: number;
    thirdPartyPendingPayout: number;
    thirdPartySettledPayout: number;
    platformOwnRevenueEstimate: number;
  };
  balances: PartnerBalanceRow[];
  recentLedger: PartnerLedgerItem[];
  monthlyCharges: PartnerMonthlyChargeItem[];
}

// ============================================================================
// FASE 5 — PÁGINA PRINCIPAL CONFIGURABLE, RANKINGS Y MODERACIÓN DE RESEÑAS
// ============================================================================

export const HOME_VISIBILITY_MODES = ['all', 'custom'] as const;
export type HomeVisibilityMode = (typeof HOME_VISIBILITY_MODES)[number];

export const HOME_PRODUCTS_SORT_MODES = ['most_sold', 'featured', 'recent'] as const;
export type HomeProductsSortMode = (typeof HOME_PRODUCTS_SORT_MODES)[number];

export const HOME_STORE_VISIBILITY_MODES = ['all', 'featured_only', 'hidden'] as const;
export type HomeStoreVisibilityMode = (typeof HOME_STORE_VISIBILITY_MODES)[number];

export const HOME_CABINS_SORT_MODES = ['most_booked', 'top_rated', 'recent'] as const;
export type HomeCabinsSortMode = (typeof HOME_CABINS_SORT_MODES)[number];

export const GLOBAL_REVIEW_MODERATION_MODES = ['revision_manual', 'automatica'] as const;
export type GlobalReviewModerationMode = (typeof GLOBAL_REVIEW_MODERATION_MODES)[number];

export interface HomepageVisibilityConfig {
  visibilityMode: HomeVisibilityMode;
  showNavCeremonies: boolean;
  showNavSpiritualCleansings: boolean;
  showNavCulturalEvents: boolean;
  showNavCabins: boolean;
  showNavTaitas: boolean;
  showNavMemories: boolean;
  showNavStore: boolean;
  showHero: boolean;
  showPillars: boolean;
  showCeremonies: boolean;
  ceremoniesLimit: number;
  showSpiritualCleansings: boolean;
  showCulturalEvents: boolean;
  showTaitas: boolean;
  showMemories: boolean;
  showTopProducts: boolean;
  topProductsLimit: number;
  productsSortMode: HomeProductsSortMode;
  storeVisibilityMode: HomeStoreVisibilityMode;
  showTopCabins: boolean;
  topCabinsLimit: number;
  cabinsSortMode: HomeCabinsSortMode;
  showFeaturedStores: boolean;
  showCommunitySections: boolean;
  showPartnerCta: boolean;
}

export interface GlobalReviewModerationConfig {
  productsModerationMode: GlobalReviewModerationMode;
  cabinsModerationMode: GlobalReviewModerationMode;
}

export interface FeaturedStorePublicCard {
  id: string;
  slug: string;
  name: string;
  shortDesc: string | null;
  city: string;
  department: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  isOfficial: boolean;
  productsCount: number;
}

export interface HomeRankedProductItem extends ProductItem {
  unitsSold: number;
}

export interface HomeRankedCabinItem extends CabinPublicItem {
  bookingsCount: number;
}

export interface PublicHomeShowcaseResponse {
  config: HomepageVisibilityConfig;
  topProducts: HomeRankedProductItem[];
  topCabins: HomeRankedCabinItem[];
  featuredStores: FeaturedStorePublicCard[];
}

export interface ProductReviewItem {
  id: string;
  productId: string;
  orderId: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  moderationStatus: ReviewModerationStatus;
  isPublic: boolean;
  createdAt: string;
}

export interface CreateProductReviewResponse {
  review: ProductReviewItem;
  publishedImmediately: boolean;
  message: string;
}

export interface EligibleProductReviewItem {
  orderId: string;
  orderCode: string;
  orderDate: string;
  productId: string;
  productSlug: string;
  productName: string;
  imageUrl: string | null;
  existingReview: ProductReviewItem | null;
}

export interface AdminReviewModerationItem {
  id: string;
  entityType: 'product' | 'cabin';
  entityId: string;
  entityName: string;
  entitySlug: string;
  partnerName: string;
  authorName: string;
  authorEmail: string;
  orderOrBookingCode: string;
  rating: number;
  comment: string;
  moderationStatus: ReviewModerationStatus;
  moderationNotes: string | null;
  moderatedAt: string | null;
  isPublic: boolean;
  createdAt: string;
}

export interface AdminReviewModerationListResponse {
  data: AdminReviewModerationItem[];
  pendingCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ============================================================================
// FASE 6 — VITRINAS PÚBLICAS CONDICIONADAS POR SERVICIO
// ============================================================================

export interface PublicStoreContact {
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
}

export interface PublicStoreCard {
  id: string;
  slug: string;
  name: string;
  shortDesc: string | null;
  culturalFocus: string | null;
  city: string;
  department: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  isOfficial: boolean;
  productsCount: number;
  publicContact: PublicStoreContact | null;
  publicAddress: string | null;
  publicSocialLinks: Record<string, string> | null;
}

export interface PublicStoreDetail extends PublicStoreCard {
  description: string | null;
  businessHours: string | null;
  shippingPolicy: string | null;
  returnPolicy: string | null;
  allowsNationalShipping: boolean;
  allowsLocalPickup: boolean;
  defaultShippingFee: number;
  products: ProductItem[];
}

export interface PublicCabinHostDetail {
  id: string;
  slug: string;
  name: string;
  shortDesc: string | null;
  description: string | null;
  culturalFocus: string | null;
  city: string;
  department: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  policies: string | null;
  cabinsCount: number;
  publicContact: PublicStoreContact | null;
  publicAddress: string | null;
  publicSocialLinks: Record<string, string> | null;
  cabins: CabinPublicItem[];
}

// ============================================================================
// FASE 2 — EVENTOS CULTURALES (MULTI-ORGANIZADOR, SERVICIOS E INSCRIPCIONES)
// ============================================================================

export const CULTURAL_EVENT_MODALITIES = ['presencial', 'virtual', 'hibrido'] as const;
export type CulturalEventModality = (typeof CULTURAL_EVENT_MODALITIES)[number];

export const CULTURAL_EVENT_STATUSES = [
  'borrador',
  'publicado',
  'cerrado',
  'completado',
  'cancelado',
] as const;
export type CulturalEventStatus = (typeof CULTURAL_EVENT_STATUSES)[number];

export const CULTURAL_EVENT_REGISTRATION_MODES = [
  'informativo',
  'abierta_sin_registro',
  'solo_registrados',
] as const;
export type CulturalEventRegistrationMode = (typeof CULTURAL_EVENT_REGISTRATION_MODES)[number];

export const CULTURAL_EVENT_REGISTRATION_STATUSES = [
  'pendiente_pago',
  'confirmada',
  'lista_espera',
  'asistio',
  'cancelada',
] as const;
export type CulturalEventRegistrationStatus = (typeof CULTURAL_EVENT_REGISTRATION_STATUSES)[number];

export interface CulturalOrganizerCapabilities {
  canUseGuestRegistration: boolean;
  canCollectOnlinePayments: boolean;
  canFeatureOnHome: boolean;
  canExportExcel: boolean;
}

export const DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES: CulturalOrganizerCapabilities = {
  canUseGuestRegistration: true,
  canCollectOnlinePayments: false,
  canFeatureOnHome: false,
  canExportExcel: true,
};

export interface CulturalEventCategoryItem {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  iconName: string | null;
  sortOrder: number;
  isActive: boolean;
  eventsCount?: number;
}

export interface CulturalOrganizerItem {
  id: string;
  userId: string;
  ownerEmail?: string | null;
  ownerName?: string | null;
  billingProfileId: string | null;
  slug: string;
  name: string;
  shortDesc: string | null;
  description: string | null;
  culturalFocus: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  city: string;
  department: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  socialLinks: Record<string, string> | null;
  isOfficial: boolean;
  approvalStatus: ApprovalStatus;
  approvalNotes: string | null;
  useGlobalCommission: boolean;
  commissionPercent: number | null;
  fixedFeeAmount: number | null;
  publicationFeeOverride: number | null;
  tariffNotes: string | null;
  showBrandPublicly: boolean;
  showContactPublicly: boolean;
  showSocialLinksPublicly: boolean;
  capabilities: CulturalOrganizerCapabilities;
  isActive: boolean;
  eventsCount?: number;
  createdAt: string;
}

export interface CulturalEventPublicItem {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  description: string;
  coverImageUrl: string | null;
  galleryUrls: string[];
  modality: CulturalEventModality;
  city: string;
  department: string | null;
  locationName: string;
  addressDetails: string | null;
  streamUrl: string | null;
  startAt: string;
  endAt: string;
  isFree: boolean;
  price: number;
  currency: string;
  maxCapacity: number | null;
  occupiedSpots: number;
  availableSpots: number | null;
  registrationMode: CulturalEventRegistrationMode;
  requirements: string | null;
  status: CulturalEventStatus;
  isFeatured: boolean;
  category: {
    id: string;
    code: string;
    slug: string;
    name: string;
  };
  maloca: {
    id: string;
    slug: string;
    name: string;
    location: string;
  } | null;
  organizer: {
    id: string;
    name: string;
    isOfficial: boolean;
    showBrandPublicly: boolean;
    contactWhatsapp: string | null;
    contactEmail: string | null;
    socialLinks: Record<string, string> | null;
  };
  memoriesCount?: number;
}

export interface CulturalEventAdminItem extends CulturalEventPublicItem {
  organizerId: string;
  organizerName: string;
  approvalStatus: ApprovalStatus;
  approvalNotes: string | null;
  registrationsCount: number;
  confirmedSpots: number;
  attendedSpots: number;
  pendingPaymentSpots: number;
  cancelledSpots: number;
  createdAt: string;
}

export interface CulturalEventCheckInResponse {
  registration: CulturalEventRegistrationItem;
  alreadyCheckedIn: boolean;
  message: string;
}

export interface CulturalEventRegistrationItem {
  id: string;
  code: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  eventStartAt: string;
  userId: string | null;
  guestFullName: string;
  guestEmail: string;
  guestPhone: string | null;
  attendeesCount: number;
  unitPrice: number;
  totalAmount: number;
  currency: string;
  notes: string | null;
  status: CulturalEventRegistrationStatus;
  checkedInAt: string | null;
  createdAt: string;
}

export interface PublicCulturalEventRegistrationResponse {
  registration: CulturalEventRegistrationItem;
  requiresPayment: boolean;
  message: string;
}

// ============================================================================
// FASE 3 — LIMPIEZAS ESPIRITUALES (CON TAITA SELECCIONADO Y CIFRADO)
// ============================================================================

export const CLEANSING_CATEGORIES = [
  'individual',
  'pareja_familia',
  'espacio_hogar',
  'distancia',
  'otro',
] as const;
export type CleansingCategory = (typeof CLEANSING_CATEGORIES)[number];

export const CLEANSING_MODALITIES = ['presencial_maloca', 'domicilio', 'virtual'] as const;
export type CleansingModality = (typeof CLEANSING_MODALITIES)[number];

export const CLEANSING_PRICING_MODES = [
  'tarifa_fija',
  'aporte_voluntario',
  'por_definir',
] as const;
export type CleansingPricingMode = (typeof CLEANSING_PRICING_MODES)[number];

export const CLEANSING_TIME_SLOTS = ['manana', 'tarde', 'noche', 'flexible'] as const;
export type CleansingTimeSlot = (typeof CLEANSING_TIME_SLOTS)[number];

export const CLEANSING_REQUEST_STATUSES = [
  'solicitada',
  'en_valoracion',
  'agendada',
  'pendiente_pago',
  'confirmada',
  'reprogramada',
  'realizada',
  'cancelada',
] as const;
export type CleansingRequestStatus = (typeof CLEANSING_REQUEST_STATUSES)[number];

export interface SpiritualCleansingServiceItem {
  id: string;
  code: string;
  slug: string;
  name: string;
  category: CleansingCategory;
  description: string;
  preparationNotes: string | null;
  durationMinutes: number;
  modality: CleansingModality;
  pricingMode: CleansingPricingMode;
  price: number;
  currency: string;
  taitaId: string | null;
  taitaName: string | null;
  isActive: boolean;
  isPublic: boolean;
  sortOrder: number;
}

export interface CleansingTaitaPublicItem {
  id: string;
  slug: string;
  publicName: string;
  photoUrl: string | null;
  authorizedBio: string | null;
  lineage: string | null;
  cleansingSummary: string | null;
  cleansingModalities: CleansingModality[];
  cleansingPreparation: string | null;
}

export interface CleansingTaitaNoteItem {
  id: string;
  requestId: string;
  taitaId: string;
  taitaName: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface CleansingRequestItem {
  id: string;
  code: string;
  userId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string | null;
  taitaId: string;
  taitaName: string;
  taitaEmail: string | null;
  taitaPhone: string | null;
  serviceId: string;
  serviceName: string;
  serviceCategory: CleansingCategory;
  malocaId: string | null;
  malocaName: string | null;
  modality: CleansingModality;
  preferredDate: string;
  preferredTimeSlot: CleansingTimeSlot;
  scheduledAt: string | null;
  quotedAmount: number;
  currency: string;
  status: CleansingRequestStatus;
  intention?: string | null;
  adminNotes: string | null;
  cancellationReason: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  notesCount?: number;
  createdAt: string;
}

// ============================================================================
// FASE 4 — MEMORIAS DE SUMA KAUGSAI (CEREMONIAS Y EVENTOS CULTURALES)
// ============================================================================

export const MEMORY_SOURCE_TYPES = ['ceremonia', 'evento_cultural'] as const;
export type MemorySourceType = (typeof MEMORY_SOURCE_TYPES)[number];

export const MEMORY_STATUSES = ['borrador', 'publicada', 'archivada'] as const;
export type MemoryStatus = (typeof MEMORY_STATUSES)[number];

export const MEMORY_MEDIA_KINDS = [
  'uploaded_image',
  'flickr_embed',
  'youtube_video',
  'soundcloud_audio',
] as const;
export type MemoryMediaKind = (typeof MEMORY_MEDIA_KINDS)[number];

export interface MemoryMediaItemDto {
  id: string;
  kind: MemoryMediaKind;
  title: string | null;
  caption: string | null;
  sourceUrl: string;
  embedUrl: string;
  thumbnailUrl: string | null;
  sortOrder: number;
}

export interface MemoryItem {
  id: string;
  slug: string;
  sourceType: MemorySourceType;
  ceremonyId: string | null;
  culturalEventId: string | null;
  sourceTitle: string;
  sourceSlug: string | null;
  sourceLocation: string | null;
  title: string;
  summary: string | null;
  storyContent: string;
  eventDate: string | null;
  coverImageUrl: string | null;
  status: MemoryStatus;
  isFeatured: boolean;
  authorUserId: string;
  authorName: string;
  publishedAt: string | null;
  mediaItems: MemoryMediaItemDto[];
  mediaCounts: {
    photos: number;
    flickr: number;
    videos: number;
    audios: number;
  };
  createdAt: string;
}

// ============================================================================
// CORREO TRANSACCIONAL SMTP Y VERIFICACIÓN HÍBRIDA DE CORREO ELECTRÓNICO
// ============================================================================

export const EMAIL_VERIFICATION_MODES = ['opcional', 'progresiva', 'estricta'] as const;
export type EmailVerificationMode = (typeof EMAIL_VERIFICATION_MODES)[number];

export const MAIL_PROVIDERS = ['mock', 'smtp'] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];

export type MailConfigSource = 'database' | 'env';

export interface EmailTransportStatus {
  provider: MailProvider;
  configured: boolean;
  configSource: MailConfigSource;
  hasSmtpPassword: boolean;
  smtpHost: string | null;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string | null;
  emailFrom: string;
  replyTo: string | null;
  appPublicUrl: string;
  envAppPublicUrl: string;
  verificationMode: EmailVerificationMode;
  tokenTtlMinutes: number;
}

export interface EmailVerificationStatusResponse {
  email: string;
  emailVerified: boolean;
  mode: EmailVerificationMode;
  isInternalStaff: boolean;
  isPartner: boolean;
  requiresVerificationForClientActions: boolean;
  requiresVerificationForPartnerActions: boolean;
  requiresImmediateVerification: boolean;
  canResendAt: string | null;
  pendingExpiresAt: string | null;
}

export interface SendEmailVerificationResponse {
  message: string;
  delivered: boolean;
  provider: 'mock' | 'smtp';
  expiresAt?: string | null;
  canResendAt?: string | null;
}

export interface VerifyEmailResponse {
  message: string;
  emailVerified: boolean;
  user?: AuthUser;
}

export interface TestSmtpResponse {
  ok: boolean;
  provider: 'mock' | 'smtp';
  message: string;
  messageId?: string | null;
}
