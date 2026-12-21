import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(10, 'La contraseña debe tener al menos 10 caracteres')
  .max(128, 'La contraseña no puede superar los 128 caracteres')
  .regex(/[A-Z]/, 'Debe contener al menos una letra mayúscula')
  .regex(/[a-z]/, 'Debe contener al menos una letra minúscula')
  .regex(/[0-9]/, 'Debe contener al menos un número')
  .regex(/[^A-Za-z0-9]/, 'Debe contener al menos un carácter especial');

export const registrationAccountTypeEnum = z.enum([
  'participant',
  'store_owner',
  'cabin_host',
  'event_organizer',
]);

export const socialLinksSchema = z
  .record(
    z
      .string()
      .trim()
      .max(300, 'Enlace demasiado largo (máx. 300 caracteres)')
      .refine(
        (v) => !v || /^https?:\/\//i.test(v) || /^@[a-zA-Z0-9._-]+$/.test(v),
        'Usa una URL válida (https://...) o usuario (@handle)',
      ),
  )
  .optional()
  .nullable();

export const initialStoreRegistrationSchema = z.object({
  name: z.string().trim().min(3, 'Nombre de la tienda requerido (mín. 3 caracteres)').max(180),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  contactWhatsapp: z.string().trim().max(40).optional().or(z.literal('')),
  socialLinks: socialLinksSchema,
  culturalFocus: z
    .string()
    .trim()
    .min(15, 'Describe brevemente el enfoque cultural de tu tienda (mín. 15 caracteres)')
    .max(2000),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  requestedAddonIds: z.array(z.string().uuid()).max(12).optional().default([]),
});

export const initialCabinHostRegistrationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Nombre de la entidad o persona anfitriona requerido')
    .max(180),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  contactWhatsapp: z.string().trim().max(40).optional().or(z.literal('')),
  socialLinks: socialLinksSchema,
  culturalFocus: z
    .string()
    .trim()
    .min(10, 'Describe brevemente tu propuesta de alojamiento/entorno (mín. 10 caracteres)')
    .max(2000)
    .optional()
    .or(z.literal('')),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  requestedAddonIds: z.array(z.string().uuid()).max(12).optional().default([]),
});

export const initialCulturalOrganizerRegistrationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nombre de tu colectivo u organización cultural requerido')
    .max(180),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  culturalFocus: z
    .string()
    .trim()
    .min(10, 'Describe brevemente el enfoque cultural de tus eventos (mín. 10 caracteres)')
    .max(2000),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  requestedAddonIds: z.array(z.string().uuid()).max(12).optional().default([]),
});

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
    password: passwordPolicySchema,
    firstName: z.string().trim().min(2, 'Nombre requerido').max(80),
    lastName: z.string().trim().min(2, 'Apellido requerido').max(80),
    phone: z.string().trim().min(7, 'Teléfono inválido').max(30).optional(),
    accountTypes: z
      .array(registrationAccountTypeEnum)
      .min(1, 'Selecciona al menos un tipo de cuenta')
      .optional()
      .default(['participant']),
    initialStore: initialStoreRegistrationSchema.optional(),
    initialCabinHost: initialCabinHostRegistrationSchema.optional(),
    initialCulturalOrganizer: initialCulturalOrganizerRegistrationSchema.optional(),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'Debe aceptar los términos y la política de privacidad' }),
    }),
    acceptedCommercialTerms: z.boolean().optional().default(false),
    marketingConsent: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const types = new Set(data.accountTypes ?? ['participant']);
    const wantsStore = types.has('store_owner');
    const wantsCabin = types.has('cabin_host');
    const wantsEvents = types.has('event_organizer');

    if (wantsStore && !data.initialStore) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialStore', 'name'],
        message: 'Completa los datos básicos y propuesta cultural de tu primera tienda',
      });
    }
    if (wantsCabin && !data.initialCabinHost) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialCabinHost', 'name'],
        message: 'Completa los datos básicos de tu primera entidad de cabañas',
      });
    }
    if (wantsEvents && !data.initialCulturalOrganizer) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialCulturalOrganizer', 'name'],
        message: 'Completa los datos básicos y enfoque cultural de tu perfil de organizador',
      });
    }
    if ((wantsStore || wantsCabin || wantsEvents) && !data.acceptedCommercialTerms) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['acceptedCommercialTerms'],
        message:
          'Debes confirmar que comprendes las condiciones de aprobación cultural, tarifas y servicios adicionales',
      });
    }
  });

export const activatePartnerRoleSchema = z
  .object({
    accountTypes: z
      .array(z.enum(['store_owner', 'cabin_host', 'event_organizer']))
      .min(1, 'Selecciona al menos un perfil aliado para activar'),
    initialStore: initialStoreRegistrationSchema.optional(),
    initialCabinHost: initialCabinHostRegistrationSchema.optional(),
    initialCulturalOrganizer: initialCulturalOrganizerRegistrationSchema.optional(),
    acceptedCommercialTerms: z.literal(true, {
      errorMap: () => ({
        message: 'Debes aceptar las condiciones comerciales y de aprobación cultural',
      }),
    }),
  })
  .superRefine((data, ctx) => {
    const types = new Set(data.accountTypes);
    if (types.has('store_owner') && !data.initialStore) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialStore', 'name'],
        message: 'Completa los datos y propuesta cultural de tu tienda',
      });
    }
    if (types.has('cabin_host') && !data.initialCabinHost) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialCabinHost', 'name'],
        message: 'Completa los datos de tu entidad de cabañas',
      });
    }
    if (types.has('event_organizer') && !data.initialCulturalOrganizer) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initialCulturalOrganizer', 'name'],
        message: 'Completa los datos y enfoque cultural de tu perfil de organizador',
      });
    }
  });

export type InitialStoreRegistrationInput = z.infer<typeof initialStoreRegistrationSchema>;
export type InitialCabinHostRegistrationInput = z.infer<typeof initialCabinHostRegistrationSchema>;
export type InitialCulturalOrganizerRegistrationInput = z.infer<
  typeof initialCulturalOrganizerRegistrationSchema
>;
export type ActivatePartnerRoleInput = z.infer<typeof activatePartnerRoleSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
  password: z.string().min(1, 'Contraseña requerida'),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().max(50).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Token de recuperación inválido'),
  newPassword: passwordPolicySchema,
});

export const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/api/media/public/') ||
      /^https?:\/\/.+/i.test(val),
    'URL de imagen inválida (debe ser una imagen subida o URL http/https)',
  );

export const updateOwnProfileSchema = z.object({
  firstName: z.string().trim().min(2, 'Nombre requerido').max(80),
  lastName: z.string().trim().min(2, 'Apellido requerido').max(80),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  documentType: z.string().trim().max(30).optional().or(z.literal('')),
  documentNumber: z.string().trim().max(50).optional().or(z.literal('')),
  avatarUrl: imageUrlSchema.optional().nullable(),
  preferredChannel: z.enum(['email', 'whatsapp']).default('email'),
  marketingConsent: z.boolean().optional(),
  socialLinks: socialLinksSchema,
});

export const createUserAdminSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
  password: passwordPolicySchema,
  firstName: z.string().trim().min(2, 'Nombre requerido').max(80),
  lastName: z.string().trim().min(2, 'Apellido requerido').max(80),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  documentType: z.string().trim().max(30).optional().or(z.literal('')),
  documentNumber: z.string().trim().max(50).optional().or(z.literal('')),
  avatarUrl: imageUrlSchema.optional().nullable(),
  isActive: z.boolean().default(true),
  roleIds: z.array(z.string().uuid('ID de rol inválido')).min(1, 'Asigna al menos un rol'),
  sendInvitationEmail: z.boolean().optional().default(false),
});

export const updateUserAdminSchema = z.object({
  firstName: z.string().trim().min(2, 'Nombre requerido').max(80).optional(),
  lastName: z.string().trim().min(2, 'Apellido requerido').max(80).optional(),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  documentType: z.string().trim().max(30).optional().or(z.literal('')),
  documentNumber: z.string().trim().max(50).optional().or(z.literal('')),
  avatarUrl: imageUrlSchema.optional().nullable(),
  isActive: z.boolean().optional(),
  emailVerified: z.boolean().optional(),
  roleIds: z.array(z.string().uuid('ID de rol inválido')).min(1, 'Asigna al menos un rol').optional(),
});

export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Mínimo 3 caracteres')
    .max(50)
    .regex(/^[A-Z][A-Z0-9_]*$/, 'Solo letras mayúsculas, números y guion bajo'),
  name: z.string().trim().min(3, 'Nombre requerido').max(100),
  description: z.string().trim().max(255).optional().or(z.literal('')),
  permissionIds: z.array(z.string().uuid()).default([]),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(3, 'Nombre requerido').max(100).optional(),
  description: z.string().trim().max(255).optional().or(z.literal('')),
});

export const updateRolePermissionsSchema = z.object({
  permissionIds: z.array(z.string().uuid('ID de permiso inválido')),
});

// ============================================================================
// FASE 4 — TAITAS, CEREMONIAS, RESERVAS Y TAMIZAJE DE SALUD
// ============================================================================

export const createTaitaSchema = z.object({
  userId: z.string().uuid('ID de usuario inválido'),
  publicName: z.string().trim().min(3, 'Nombre público requerido').max(150),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(160)
    .regex(/^[a-z0-9-]+$/, 'El slug solo permite minúsculas, números y guiones')
    .optional(),
  photoUrl: imageUrlSchema.optional().or(z.literal('')),
  authorizedBio: z.string().trim().max(4000).optional().or(z.literal('')),
  trajectory: z.string().trim().max(4000).optional().or(z.literal('')),
  experience: z.string().trim().max(4000).optional().or(z.literal('')),
  lineage: z.string().trim().max(2000).optional().or(z.literal('')),
  lineageConsent: z.boolean().default(false),
  isPublic: z.boolean().default(false),
});

export const updateTaitaSchema = createTaitaSchema.omit({ userId: true }).partial();

export const ceremonyServiceCategoryEnum = z.enum([
  'hospedaje',
  'alimentacion',
  'transporte',
  'acompanamiento',
  'comodidades',
  'naturaleza',
  'otro',
]);

export const serviceScopeEnum = z.enum(['ceremonia', 'cabana', 'ambos']);

export const createServiceCatalogSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3)
    .max(60)
    .regex(/^[A-Z0-9_]+$/, 'Solo mayúsculas, números y guion bajo')
    .optional(),
  name: z.string().trim().min(3, 'Nombre requerido').max(150),
  category: ceremonyServiceCategoryEnum.default('otro'),
  scope: serviceScopeEnum.default('ambos'),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
  defaultPrice: z.coerce.number().min(0, 'Precio inválido').default(0),
  defaultCapacity: z.coerce.number().int().min(1).max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateServiceCatalogSchema = createServiceCatalogSchema.partial();

export const ceremonyServiceInputSchema = z.object({
  catalogId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, 'Nombre de servicio requerido').max(150),
  category: ceremonyServiceCategoryEnum.default('otro'),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
  price: z.coerce.number().min(0).default(0),
  isIncluded: z.boolean().default(false),
  isRequired: z.boolean().default(false),
  maxCapacity: z.coerce.number().int().min(1).max(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

const ceremonyBaseSchema = z.object({
  title: z.string().trim().min(4, 'Título requerido').max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'El slug solo permite minúsculas, números y guiones')
    .optional(),
  summary: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().min(10, 'Descripción requerida').max(10000),
  coverImageUrl: imageUrlSchema.optional().or(z.literal('')),
  startAt: z.string().datetime('Fecha de inicio inválida (ISO 8601)'),
  endAt: z.string().datetime('Fecha de finalización inválida (ISO 8601)'),
  durationHours: z.coerce.number().int().min(1).max(240),
  location: z.string().trim().min(3, 'Ubicación requerida').max(255),
  locationDetails: z.string().trim().max(2000).optional().or(z.literal('')),
  malocaId: z.string().uuid('ID de Maloca inválido').optional().nullable(),
  maxCapacity: z.coerce.number().int().min(1, 'Capacidad mínima 1').max(500),
  price: z.coerce.number().min(0, 'El aporte/precio no puede ser negativo'),
  currency: z.string().trim().toUpperCase().default('COP'),
  requirements: z.string().trim().max(4000).optional().or(z.literal('')),
  preparationInfo: z.string().trim().max(4000).optional().or(z.literal('')),
  conditions: z.string().trim().max(4000).optional().or(z.literal('')),
  bookingOpenAt: z.string().datetime('Fecha de apertura inválida (ISO 8601)'),
  bookingCloseAt: z.string().datetime('Fecha de cierre inválida (ISO 8601)'),
  allowPartialPayment: z.boolean().default(false),
  minDepositPercent: z.coerce.number().int().min(10).max(100).default(100),
  isFeatured: z.boolean().default(false),
  taitaIds: z.array(z.string().uuid('ID de Taita inválido')).default([]),
  leadTaitaId: z.string().uuid('ID de Taita guía inválido').optional().nullable(),
  services: z.array(ceremonyServiceInputSchema).default([]),
});

export const createCeremonySchema = ceremonyBaseSchema.refine(
  (data) => new Date(data.endAt) > new Date(data.startAt),
  { message: 'La fecha de finalización debe ser posterior al inicio', path: ['endAt'] },
);

export const updateCeremonySchema = ceremonyBaseSchema.partial();

export const publishCeremonySchema = z.object({
  status: z.enum(['borrador', 'publicada', 'cerrada', 'completada', 'cancelada']),
});

export const createReservationSchema = z.object({
  ceremonyId: z.string().uuid('ID de ceremonia inválido'),
  allowWaitlist: z.boolean().optional().default(false),
  selectedServices: z
    .array(
      z.object({
        ceremonyServiceId: z.string().uuid('ID de servicio inválido'),
        quantity: z.coerce.number().int().min(1).max(10).default(1),
      }),
    )
    .optional()
    .default([]),
});

export const transitionReservationStatusSchema = z.object({
  status: z.enum([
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
  ]),
  justification: z.string().trim().max(1000).optional(),
});

export const reviewDecisionSchema = z.object({
  justification: z
    .string()
    .trim()
    .min(5, 'Debes registrar una justificación de al menos 5 caracteres')
    .max(1000),
  paymentWindowHours: z.coerce.number().int().min(1).max(336).optional(),
});

export const cancelReservationSchema = z.object({
  reason: z.string().trim().min(3, 'Indica el motivo de la cancelación').max(1000),
});

export const attendanceSchema = z.object({
  status: z.enum(['asistio', 'no_asistio']),
  notes: z.string().trim().max(500).optional(),
});

export const createHealthScreeningSchema = z.object({
  reservationId: z.string().uuid('ID de reserva inválido'),
  medicalHistory: z.string().trim().min(2, 'Campo requerido (indica "Ninguno" si no aplica)').max(3000),
  allergies: z.string().trim().min(2, 'Campo requerido (indica "Ninguna" si no aplica)').max(2000),
  medications: z.string().trim().min(2, 'Campo requerido (indica "Ninguno" si no aplica)').max(2000),
  conditions: z.string().trim().min(2, 'Campo requerido (indica "Ninguna" si no aplica)').max(2000),
  safetyFactors: z.string().trim().min(2, 'Campo requerido (indica "Ninguno" si no aplica)').max(2000),
  emergencyContactName: z.string().trim().min(3, 'Nombre de contacto de emergencia requerido').max(150),
  emergencyContactPhone: z.string().trim().min(7, 'Teléfono de emergencia inválido').max(30),
  voluntaryNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  acceptedHealthConsent: z.literal(true, {
    errorMap: () => ({
      message: 'Debes autorizar expresamente el tratamiento confidencial de tus datos de salud (Ley 1581)',
    }),
  }),
  acknowledgedNonMedicalNotice: z.literal(true, {
    errorMap: () => ({
      message: 'Debes confirmar que comprendes que este tamizaje no reemplaza una valoración médica profesional',
    }),
  }),
});

export const updateHealthScreeningReviewSchema = z.object({
  riskFlag: z.enum([
    'pendiente',
    'sin_alertas',
    'requiere_aclaracion',
    'requiere_valoracion_medica',
    'no_apto_temporal',
  ]),
  reason: z.string().trim().min(3, 'Indica un motivo para auditoría').max(255).optional(),
});

// ============================================================================
// FASE 5 — CATEGORÍAS, PRODUCTOS, INVENTARIO, CARRITO Y PEDIDOS
// ============================================================================

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Nombre de categoría requerido').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(140)
    .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
    .optional(),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
  imageUrl: z.string().trim().url('URL inválida').max(500).optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  parentId: z.string().uuid().optional().nullable(),
});

export const updateCategorySchema = createCategorySchema.partial();

const productImageInputSchema = z.object({
  url: imageUrlSchema.refine((v) => v.length > 0, 'URL de imagen requerida'),
  altText: z.string().trim().max(200).optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isPrimary: z.boolean().default(false),
});

const productVariantInputSchema = z.object({
  sku: z.string().trim().toUpperCase().min(2, 'SKU de variante requerido').max(80),
  name: z.string().trim().min(2, 'Nombre de variante requerido').max(140),
  attributes: z.record(z.unknown()).optional(),
  priceOverride: z.coerce.number().min(0).optional().nullable(),
  initialStock: z.coerce.number().int().min(0).default(0),
  stockMinimo: z.coerce.number().int().min(0).default(5),
});

export const createProductSchema = z.object({
  storeId: z.string().uuid('Tienda inválida').optional(),
  categoryId: z.string().uuid('Categoría requerida'),
  name: z.string().trim().min(3, 'Nombre de producto requerido').max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
    .optional(),
  sku: z.string().trim().toUpperCase().min(2, 'SKU requerido').max(80),
  referenceCode: z.string().trim().max(80).optional().or(z.literal('')),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().min(10, 'Descripción requerida').max(10000),
  price: z.coerce.number().min(0, 'Precio inválido'),
  promoPrice: z.coerce.number().min(0).optional().nullable(),
  weightGrams: z.coerce.number().min(0).optional().nullable(),
  dimensions: z.string().trim().max(100).optional().or(z.literal('')),
  regulatoryNote: z.string().trim().max(500).optional().or(z.literal('')),
  status: z.enum(['borrador', 'activo', 'agotado', 'inactivo', 'archivado']).default('activo'),
  isVisible: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  exposeStoreName: z.boolean().optional(),
  exposeStorePhone: z.boolean().optional(),
  exposeStoreAddress: z.boolean().optional(),
  exposeStoreSocialLinks: z.boolean().optional(),
  specialCommissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  specialDurationDays: z.coerce.number().int().min(1).max(365).optional().nullable(),
  initialStock: z.coerce.number().int().min(0).default(0),
  stockMinimo: z.coerce.number().int().min(0).default(5),
  locationCode: z.string().trim().max(60).default('MALOCA-PRINCIPAL'),
  images: z.array(productImageInputSchema).default([]),
  variants: z.array(productVariantInputSchema).default([]),
});

export const updateProductSchema = z.object({
  storeId: z.string().uuid('Tienda inválida').optional(),
  categoryId: z.string().uuid().optional(),
  name: z.string().trim().min(3).max(200).optional(),
  referenceCode: z.string().trim().max(80).optional().or(z.literal('')),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().min(10).max(10000).optional(),
  price: z.coerce.number().min(0).optional(),
  promoPrice: z.coerce.number().min(0).optional().nullable(),
  weightGrams: z.coerce.number().min(0).optional().nullable(),
  dimensions: z.string().trim().max(100).optional().or(z.literal('')),
  regulatoryNote: z.string().trim().max(500).optional().or(z.literal('')),
  status: z.enum(['borrador', 'activo', 'agotado', 'inactivo', 'archivado']).optional(),
  isVisible: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  exposeStoreName: z.boolean().optional(),
  exposeStorePhone: z.boolean().optional(),
  exposeStoreAddress: z.boolean().optional(),
  exposeStoreSocialLinks: z.boolean().optional(),
  specialCommissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  specialDurationDays: z.coerce.number().int().min(1).max(365).optional().nullable(),
  images: z.array(productImageInputSchema).optional(),
});

export const createProductPermissionRequestSchema = z
  .object({
    requestBrand: z.boolean().default(false),
    requestContact: z.boolean().default(false),
    requestAddress: z.boolean().default(false),
    requestSocialLinks: z.boolean().default(false),
    requestFeatured: z.boolean().default(false),
    justification: z.string().trim().max(1500).optional().or(z.literal('')),
  })
  .refine(
    (d) =>
      d.requestBrand ||
      d.requestContact ||
      d.requestAddress ||
      d.requestSocialLinks ||
      d.requestFeatured,
    { message: 'Debes seleccionar al menos un permiso especial para solicitar.' },
  );

export const reviewProductPermissionRequestSchema = z.object({
  decision: z.enum(['aprobada', 'rechazada']),
  approvedCommissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  durationDays: z.coerce.number().int().min(1).max(365).default(30),
  reviewNotes: z.string().trim().max(1500).optional().or(z.literal('')),
});

export const extendProductSpecialPermissionsSchema = z.object({
  extraDays: z.coerce.number().int().min(1).max(365).default(30),
  commissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const revokeProductSpecialPermissionsSchema = z.object({
  reason: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const adjustInventorySchema = z.object({
  inventoryId: z.string().uuid('ID de inventario inválido'),
  type: z.enum([
    'entrada_compra',
    'entrada_devolucion',
    'entrada_ajuste',
    'salida_ajuste',
  ]),
  quantity: z.coerce.number().int().min(1, 'Cantidad mínima 1').max(100000),
  stockMinimo: z.coerce.number().int().min(0).max(100000).optional(),
  notes: z.string().trim().min(3, 'Indica un motivo para el kardex').max(500),
});

export const transferInventorySchema = z.object({
  inventoryId: z.string().uuid('ID de inventario inválido'),
  targetLocationCode: z.string().trim().min(2, 'Ubicación destino requerida').max(60),
  notes: z.string().trim().min(3, 'Indica motivo de la transferencia').max(500),
});

export const addCartItemSchema = z.object({
  productId: z.string().uuid('ID de producto inválido'),
  variantId: z.string().uuid('ID de variante inválido').optional().nullable(),
  quantity: z.coerce.number().int().min(1, 'Cantidad mínima 1').max(99).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(99),
});

export const shippingAddressInputSchema = z.object({
  recipient: z.string().trim().min(3, 'Nombre de destinatario requerido').max(150),
  phone: z.string().trim().min(7, 'Teléfono requerido').max(30),
  department: z.string().trim().min(2, 'Departamento requerido').max(100),
  city: z.string().trim().min(2, 'Ciudad requerida').max(100),
  addressLine: z.string().trim().min(5, 'Dirección requerida').max(255),
  reference: z.string().trim().max(255).optional().or(z.literal('')),
});

export const checkoutOrderSchema = z.object({
  deliveryMethod: z.enum(['envio_nacional', 'recogida_maloca']),
  addressId: z.string().uuid().optional(),
  shippingAddress: shippingAddressInputSchema.optional(),
  customerNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().optional().nullable(),
        quantity: z.coerce.number().int().min(1).max(99),
      }),
    )
    .optional(),
});

export const checkoutMultiStoreSchema = z.object({
  storeDeliveries: z
    .array(
      z.object({
        storeKey: z.string().trim().min(1).max(80),
        deliveryMethod: z.enum(['envio_nacional', 'recogida_maloca']),
      }),
    )
    .optional()
    .default([]),
  defaultDeliveryMethod: z.enum(['envio_nacional', 'recogida_maloca']).default('envio_nacional'),
  addressId: z.string().uuid().optional(),
  shippingAddress: shippingAddressInputSchema.optional(),
  customerNotes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export type CheckoutMultiStoreInput = z.infer<typeof checkoutMultiStoreSchema>;

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'pendiente',
    'pendiente_pago',
    'pagado',
    'en_preparacion',
    'enviado',
    'listo_para_recoger',
    'entregado',
    'cancelado',
    'devuelto',
  ]),
  shippingCarrier: z.string().trim().max(100).optional().or(z.literal('')),
  trackingNumber: z.string().trim().max(120).optional().or(z.literal('')),
  internalNotes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Indica el motivo de la cancelación').max(1000),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateProductPermissionRequestInput = z.infer<
  typeof createProductPermissionRequestSchema
>;
export type ReviewProductPermissionRequestInput = z.infer<
  typeof reviewProductPermissionRequestSchema
>;
export type ExtendProductSpecialPermissionsInput = z.infer<
  typeof extendProductSpecialPermissionsSchema
>;
export type RevokeProductSpecialPermissionsInput = z.infer<
  typeof revokeProductSpecialPermissionsSchema
>;
export type AdjustInventoryInput = z.infer<typeof adjustInventorySchema>;
export type TransferInventoryInput = z.infer<typeof transferInventorySchema>;
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type CheckoutOrderInput = z.infer<typeof checkoutOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;

// ============================================================================
// FASE 6 — PAGOS, CONCILIACIÓN Y FINANZAS
// ============================================================================

export const paymentMethodEnum = z.enum([
  'wompi',
  'mercado_pago',
  'stripe',
  'transferencia_bancaria',
  'consignacion',
  'efectivo',
  'sandbox_mock',
  'otro',
]);

export const createPaymentSchema = z
  .object({
    reservationId: z.string().uuid().optional(),
    orderId: z.string().uuid().optional(),
    cabinBookingId: z.string().uuid().optional(),
    method: paymentMethodEnum,
    amount: z.coerce.number().positive('El monto debe ser mayor a 0').optional(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
  })
  .refine(
    (d) =>
      [Boolean(d.reservationId), Boolean(d.orderId), Boolean(d.cabinBookingId)].filter(Boolean)
        .length === 1,
    {
      message: 'Debes asociar el pago exactamente a una reserva, un pedido o una reserva de cabaña',
    },
  );

export const verifyPaymentSchema = z.object({
  approve: z.boolean(),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const modifyPaymentSchema = z.object({
  amount: z.coerce.number().positive().optional(),
  notes: z.string().trim().max(500).optional(),
  status: z
    .enum(['pendiente', 'en_verificacion', 'verificado', 'rechazado', 'cancelado', 'reembolsado'])
    .optional(),
  justification: z.string().trim().max(1000).optional(),
});

export const createIncomeSchema = z.object({
  categoryId: z.string().uuid('Categoría financiera requerida'),
  ceremonyId: z.string().uuid().optional().nullable(),
  sourceType: z.string().trim().min(2).max(50).default('manual'),
  concept: z.string().trim().min(3, 'Concepto requerido').max(255),
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  currency: z.string().trim().toUpperCase().default('COP'),
  paymentMethod: paymentMethodEnum.optional().nullable(),
  status: z.enum(['pendiente', 'pagado', 'parcial', 'anulado']).default('pagado'),
  dueDate: z.string().datetime().optional().nullable(),
  occurredAt: z.string().datetime().optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const updateFinancialEntryStatusSchema = z.object({
  status: z.enum(['pendiente', 'pagado', 'parcial', 'anulado']),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const createExpenseSchema = z.object({
  categoryId: z.string().uuid('Categoría financiera requerida'),
  ceremonyId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  concept: z.string().trim().min(3, 'Concepto requerido').max(255),
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  currency: z.string().trim().toUpperCase().default('COP'),
  paymentMethod: paymentMethodEnum.optional().nullable(),
  status: z.enum(['pendiente', 'pagado', 'parcial', 'anulado']).default('pagado'),
  dueDate: z.string().datetime().optional().nullable(),
  paidAt: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export type CreateServiceCatalogInput = z.infer<typeof createServiceCatalogSchema>;
export type UpdateServiceCatalogInput = z.infer<typeof updateServiceCatalogSchema>;
export type CeremonyServiceInput = z.infer<typeof ceremonyServiceInputSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type ModifyPaymentInput = z.infer<typeof modifyPaymentSchema>;
export type CreateIncomeInput = z.infer<typeof createIncomeSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateFinancialEntryStatusInput = z.infer<typeof updateFinancialEntryStatusSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileSchema>;
export type CreateUserAdminInput = z.infer<typeof createUserAdminSchema>;
export type UpdateUserAdminInput = z.infer<typeof updateUserAdminSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
export type CreateTaitaInput = z.infer<typeof createTaitaSchema>;
export type UpdateTaitaInput = z.infer<typeof updateTaitaSchema>;
export type CreateCeremonyInput = z.infer<typeof createCeremonySchema>;
export type UpdateCeremonyInput = z.infer<typeof updateCeremonySchema>;
export type PublishCeremonyInput = z.infer<typeof publishCeremonySchema>;
export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type TransitionReservationStatusInput = z.infer<typeof transitionReservationStatusSchema>;
export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;
export type CancelReservationInput = z.infer<typeof cancelReservationSchema>;
export type AttendanceInput = z.infer<typeof attendanceSchema>;
export type CreateHealthScreeningInput = z.infer<typeof createHealthScreeningSchema>;
export type UpdateHealthScreeningReviewInput = z.infer<typeof updateHealthScreeningReviewSchema>;

// ============================================================================
// FASE 7 — PROVEEDORES, COMPRAS, CRM, PANEL TAITA, CONTENIDO Y CONFIGURACIÓN
// ============================================================================

export const createSupplierSchema = z.object({
  taxId: z.string().trim().min(3, 'NIT o identificación fiscal requerida').max(60),
  name: z.string().trim().min(2, 'Nombre del proveedor requerido').max(180),
  contactName: z.string().trim().max(140).optional().or(z.literal('')),
  email: z.string().trim().email('Correo inválido').optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  address: z.string().trim().max(255).optional().or(z.literal('')),
  suppliedProducts: z.string().trim().max(2000).optional().or(z.literal('')),
  rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  status: z.enum(['activo', 'inactivo', 'suspendido']).default('activo'),
  notes: z.string().trim().max(2000).optional().or(z.literal('')),
});

export const updateSupplierSchema = createSupplierSchema.partial();

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().uuid('Proveedor requerido'),
  currency: z.string().trim().toUpperCase().default('COP'),
  expectedAt: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(2000).optional().or(z.literal('')),
  items: z
    .array(
      z.object({
        productId: z.string().uuid('Producto requerido'),
        variantId: z.string().uuid().optional().nullable(),
        orderedQty: z.coerce.number().int().min(1, 'Cantidad mínima 1').max(100000),
        unitCost: z.coerce.number().min(0, 'Costo unitario inválido'),
      }),
    )
    .min(1, 'Debes incluir al menos un producto en la orden de compra'),
});

export const receivePurchaseOrderSchema = z.object({
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  expenseStatus: z.enum(['pendiente', 'pagado']).default('pendiente'),
  items: z
    .array(
      z.object({
        purchaseOrderItemId: z.string().uuid(),
        receivedQty: z.coerce.number().int().min(0).max(100000),
      }),
    )
    .optional(),
});

export const createCrmNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, 'La nota comercial debe tener al menos 3 caracteres')
    .max(3000),
});

export const createTaitaObservationSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, 'La observación debe tener al menos 3 caracteres')
    .max(5000),
});

export const updateSettingBatchSchema = z.object({
  settings: z
    .array(
      z.object({
        key: z.string().trim().min(2).max(120),
        value: z.unknown(),
        groupName: z.string().trim().min(2).max(60).optional(),
        description: z.string().trim().max(255).optional(),
        isPublic: z.boolean().optional(),
      }),
    )
    .min(1),
});

export const createTestimonialSchema = z.object({
  authorName: z.string().trim().min(2, 'Nombre requerido').max(140),
  location: z.string().trim().max(120).optional().or(z.literal('')),
  content: z.string().trim().min(10, 'El testimonio es muy corto').max(3000),
  authorized: z.boolean().default(false),
  isPublic: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateTestimonialSchema = createTestimonialSchema.partial();

export const createFaqSchema = z.object({
  category: z.string().trim().min(2, 'Categoría requerida').max(80),
  question: z.string().trim().min(5, 'Pregunta requerida').max(300),
  answer: z.string().trim().min(5, 'Respuesta requerida').max(5000),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isPublic: z.boolean().default(true),
});

export const updateFaqSchema = createFaqSchema.partial();

export const createContactMessageSchema = z.object({
  name: z.string().trim().min(2, 'Nombre requerido').max(140),
  email: z.string().trim().email('Correo inválido'),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  subject: z.string().trim().min(3, 'Asunto requerido').max(200),
  message: z.string().trim().min(10, 'Escribe un mensaje de al menos 10 caracteres').max(4000),
});

export const updateContactMessageStatusSchema = z.object({
  status: z.enum(['nuevo', 'en_proceso', 'respondido', 'archivado']),
});

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type ReceivePurchaseOrderInput = z.infer<typeof receivePurchaseOrderSchema>;
export type CreateCrmNoteInput = z.infer<typeof createCrmNoteSchema>;
export type CreateTaitaObservationInput = z.infer<typeof createTaitaObservationSchema>;
export type UpdateSettingBatchInput = z.infer<typeof updateSettingBatchSchema>;
export type CreateTestimonialInput = z.infer<typeof createTestimonialSchema>;
export type UpdateTestimonialInput = z.infer<typeof updateTestimonialSchema>;
export type CreateFaqInput = z.infer<typeof createFaqSchema>;
export type UpdateFaqInput = z.infer<typeof updateFaqSchema>;
export type CreateContactMessageInput = z.infer<typeof createContactMessageSchema>;
export type UpdateContactMessageStatusInput = z.infer<typeof updateContactMessageStatusSchema>;

// ============================================================================
// MALOCAS (SEDES Y ESPACIOS CEREMONIALES)
// ============================================================================

export const createMalocaSchema = z.object({
  name: z.string().trim().min(3, 'Nombre de la Maloca requerido').max(180),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(160)
    .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
    .optional(),
  shortDesc: z.string().trim().max(400).optional().or(z.literal('')),
  description: z.string().trim().min(10, 'Describe el espacio de la Maloca').max(6000),
  location: z.string().trim().min(3, 'Lugar / municipio requerido').max(255),
  addressDetails: z.string().trim().max(2000).optional().or(z.literal('')),
  maxCapacity: z.coerce.number().int().min(1, 'Capacidad mínima 1').max(500).default(20),
  amenities: z.string().trim().max(2000).optional().or(z.literal('')),
  coverImageUrl: imageUrlSchema.optional().or(z.literal('')),
  galleryUrls: z.array(imageUrlSchema).max(12).default([]),
  mapUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\//i.test(v), 'Debe ser un enlace http(s) válido')
    .optional()
    .or(z.literal('')),
  contactWhatsapp: z.string().trim().max(40).optional().or(z.literal('')),
  socialLinks: socialLinksSchema,
  showSocialLinksPublicly: z.boolean().optional().default(false),
  taitaId: z.string().uuid('Taita vinculado inválido').optional().nullable().or(z.literal('')),
  lineageOrCabildo: z.string().trim().max(255, 'Máximo 255 caracteres').optional().or(z.literal('')),
  isActive: z.boolean().default(true),
  isPublic: z.boolean().default(true),
});

export const updateMalocaSchema = createMalocaSchema.partial();

export type CreateMalocaInput = z.infer<typeof createMalocaSchema>;
export type UpdateMalocaInput = z.infer<typeof updateMalocaSchema>;

// ============================================================================
// ALQUILER Y GESTIÓN DE CABAÑAS
// ============================================================================

export const cabinAvailabilityStatusEnum = z.enum([
  'disponible',
  'ocupada',
  'no_disponible',
  'inactiva',
]);

export const createCabinHostSchema = z.object({
  userId: z.string().uuid('Debes seleccionar un usuario responsable').optional(),
  name: z.string().trim().min(3, 'Nombre de la entidad requerido').max(180),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().max(4000).optional().or(z.literal('')),
  culturalFocus: z.string().trim().max(2000).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  taxId: z.string().trim().max(60).optional().or(z.literal('')),
  contactEmail: z.string().trim().email('Correo inválido').optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  contactWhatsapp: z.string().trim().max(40).optional().or(z.literal('')),
  exactAddress: z.string().trim().max(1000).optional().or(z.literal('')),
  logoUrl: imageUrlSchema.optional().or(z.literal('')),
  coverImageUrl: imageUrlSchema.optional().or(z.literal('')),
  checkInTime: z.string().trim().max(20).optional().or(z.literal('')),
  checkOutTime: z.string().trim().max(20).optional().or(z.literal('')),
  policies: z.string().trim().max(4000).optional().or(z.literal('')),
  socialLinks: z.record(z.string().trim().max(300)).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateCabinHostSchema = createCabinHostSchema.partial();

export const cabinServiceInputSchema = z.object({
  catalogId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, 'Nombre del servicio requerido').max(150),
  category: ceremonyServiceCategoryEnum.default('comodidades'),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
  price: z.coerce.number().min(0).default(0),
  isIncluded: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const createCabinSchema = z.object({
  hostId: z.string().uuid('Entidad administradora requerida').optional(),
  name: z.string().trim().min(3, 'Nombre de la cabaña requerido').max(180),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  approxLocation: z.string().trim().min(3, 'Zona aproximada requerida').max(255),
  exactAddress: z.string().trim().min(5, 'Dirección exacta (privada) requerida').max(2000),
  arrivalInstructions: z.string().trim().max(2000).optional().or(z.literal('')),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().min(10, 'Descripción requerida').max(8000),
  maxGuests: z.coerce.number().int().min(1).max(50).default(2),
  bedrooms: z.coerce.number().int().min(0).max(30).default(1),
  beds: z.coerce.number().int().min(1).max(40).default(1),
  bathrooms: z.coerce.number().int().min(1).max(20).default(1),
  pricePerNight: z.coerce.number().positive('La tarifa por noche debe ser mayor a 0'),
  currency: z.string().trim().toUpperCase().default('COP'),
  availabilityStatus: cabinAvailabilityStatusEnum.default('disponible'),
  coverImageUrl: imageUrlSchema.optional().or(z.literal('')),
  galleryUrls: z.array(imageUrlSchema).max(12).default([]),
  isPublic: z.boolean().default(true),
  reviewModerationMode: z.enum(['heredar_global', 'automatica', 'revision_manual']).optional(),
  exposeHostPhone: z.boolean().optional(),
  exposeHostAddress: z.boolean().optional(),
  services: z.array(cabinServiceInputSchema).default([]),
});

export const updateCabinSchema = createCabinSchema.partial();

export const updateCabinAvailabilitySchema = z.object({
  availabilityStatus: cabinAvailabilityStatusEnum,
});

export const createCabinBookingSchema = z
  .object({
    cabinId: z.string().uuid('Cabaña inválida'),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de entrada inválida (YYYY-MM-DD)'),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de salida inválida (YYYY-MM-DD)'),
    guests: z.coerce.number().int().min(1).max(50),
    selectedServiceIds: z.array(z.string().uuid()).default([]),
    guestNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  })
  .refine((d) => new Date(d.checkOut) > new Date(d.checkIn), {
    message: 'La fecha de salida debe ser posterior a la fecha de entrada',
    path: ['checkOut'],
  });

export const createCabinReviewSchema = z.object({
  bookingId: z.string().uuid('Reserva inválida'),
  rating: z.coerce.number().int().min(1, 'Mínimo 1 estrella').max(5, 'Máximo 5 estrellas'),
  comment: z.string().trim().min(5, 'Escribe un comentario de al menos 5 caracteres').max(2000),
});

export type CreateCabinHostInput = z.infer<typeof createCabinHostSchema>;
export type UpdateCabinHostInput = z.infer<typeof updateCabinHostSchema>;
export type CabinServiceInput = z.infer<typeof cabinServiceInputSchema>;
export type CreateCabinInput = z.infer<typeof createCabinSchema>;
export type UpdateCabinInput = z.infer<typeof updateCabinSchema>;
export type UpdateCabinAvailabilityInput = z.infer<typeof updateCabinAvailabilitySchema>;
export type CreateCabinBookingInput = z.infer<typeof createCabinBookingSchema>;
export type CreateCabinReviewInput = z.infer<typeof createCabinReviewSchema>;

// ============================================================================
// FASE 2 — TARIFAS GLOBALES, SERVICIOS ADICIONALES, TIENDAS Y GOBERNANZA
// ============================================================================

export const approvalStatusEnum = z.enum([
  'borrador',
  'pendiente_revision',
  'aprobada',
  'rechazada',
  'suspendida',
]);

export const addonScopeEnum = z.enum(['tienda', 'cabana', 'ambos', 'evento_cultural', 'todos']);

export const addonSubscriptionStatusEnum = z.enum([
  'solicitado',
  'activo',
  'pausado',
  'cancelado',
  'rechazado',
]);

export const reviewModerationModeEnum = z.enum([
  'heredar_global',
  'automatica',
  'revision_manual',
]);

export const storeCapabilitiesSchema = z.object({
  canManageBranding: z.boolean(),
  canManageProducts: z.boolean(),
  canManageInventory: z.boolean(),
  canManageOrders: z.boolean(),
  canManageSuppliers: z.boolean(),
  canViewFinancialSummary: z.boolean(),
  canExportExcel: z.boolean().optional().default(false),
});

export const storeDefaultPermissionsSchema = z.object({
  showBrandPublicly: z.boolean().default(false),
  showContactPublicly: z.boolean().default(false),
  showAddressPublicly: z.boolean().default(false),
  showSocialLinksPublicly: z.boolean().default(false),
  capabilities: storeCapabilitiesSchema,
});

export const updateGlobalTariffsSchema = z.object({
  storeDefaultCommissionPercent: z.coerce.number().min(0).max(100),
  storeDefaultFixedFee: z.coerce.number().min(0).max(10_000_000),
  cabinDefaultCommissionPercent: z.coerce.number().min(0).max(100),
  cabinDefaultFixedFee: z.coerce.number().min(0).max(10_000_000),
  requireStoreApproval: z.boolean().default(true),
  requireCabinHostApproval: z.boolean().default(true),
  storeDefaultPermissions: storeDefaultPermissionsSchema.optional(),
  productSpecialCommissionSurchargePercent: z.coerce.number().min(0).max(50).optional(),
  productSpecialDefaultDurationDays: z.coerce.number().int().min(1).max(365).optional(),
});

export const syncStoresGlobalPermissionsSchema = z.object({
  dryRun: z.boolean().default(true),
  includeCustomTariffStores: z.boolean().default(false),
});

export const createMarketplaceAddonSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Código requerido (mín. 3 caracteres)')
    .max(60)
    .regex(/^[A-Z0-9_]+$/, 'Solo mayúsculas, números y guion bajo'),
  featureKey: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Clave funcional requerida')
    .max(80)
    .regex(/^[A-Z0-9_]+$/, 'Solo mayúsculas, números y guion bajo'),
  name: z.string().trim().min(3, 'Nombre del servicio requerido').max(150),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  scope: addonScopeEnum.default('ambos'),
  monthlyPrice: z.coerce.number().min(0, 'El valor mensual no puede ser negativo').max(100_000_000),
  currency: z.string().trim().toUpperCase().default('COP'),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateMarketplaceAddonSchema = createMarketplaceAddonSchema
  .omit({ code: true })
  .partial();

export const cabinHostCapabilitiesSchema = z.object({
  canManageBranding: z.boolean(),
  canManageCabins: z.boolean(),
  canManageAvailability: z.boolean(),
  canManageServices: z.boolean(),
  canViewBookings: z.boolean(),
  canViewFinancialSummary: z.boolean(),
  canExportExcel: z.boolean().optional().default(false),
});

export const entityAddonGovernanceItemSchema = z.object({
  addonId: z.string().uuid('ID de servicio adicional inválido'),
  status: addonSubscriptionStatusEnum,
  useGlobalPrice: z.boolean().default(true),
  customMonthlyPrice: z.coerce.number().min(0).max(100_000_000).optional().nullable(),
  billingDayOfMonth: z.coerce.number().int().min(1).max(28).optional().default(1),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const createStoreSchema = z.object({
  userId: z.string().uuid('Usuario propietario inválido').optional(),
  name: z.string().trim().min(3, 'Nombre de la tienda requerido').max(180),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().max(5000).optional().or(z.literal('')),
  culturalFocus: z
    .string()
    .trim()
    .min(10, 'Describe el enfoque cultural de la tienda (mín. 10 caracteres)')
    .max(2000),
  logoUrl: imageUrlSchema.optional().or(z.literal('')),
  coverImageUrl: imageUrlSchema.optional().or(z.literal('')),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  address: z.string().trim().max(1000).optional().or(z.literal('')),
  contactEmail: z.string().trim().email('Correo inválido').optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  contactWhatsapp: z.string().trim().max(40).optional().or(z.literal('')),
  businessHours: z.string().trim().max(255).optional().or(z.literal('')),
  socialLinks: z.record(z.string().trim().max(300)).optional().nullable(),
  shippingPolicy: z.string().trim().max(3000).optional().or(z.literal('')),
  returnPolicy: z.string().trim().max(3000).optional().or(z.literal('')),
  allowsNationalShipping: z.boolean().default(true),
  allowsLocalPickup: z.boolean().default(false),
  defaultShippingFee: z.coerce.number().min(0).max(5_000_000).default(18000),
  isActive: z.boolean().default(true),
});

export const updateStoreSchema = createStoreSchema.partial();

export const requestEntityAddonsSchema = z.object({
  addonIds: z.array(z.string().uuid('Servicio adicional inválido')).min(1).max(12),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const updateStoreGovernanceSchema = z.object({
  approvalStatus: approvalStatusEnum,
  approvalNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  isActive: z.boolean().optional(),
  useGlobalCommission: z.boolean(),
  commissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  fixedFeeAmount: z.coerce.number().min(0).max(10_000_000).optional().nullable(),
  tariffNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  showBrandPublicly: z.boolean(),
  showContactPublicly: z.boolean(),
  showAddressPublicly: z.boolean(),
  showSocialLinksPublicly: z.boolean().optional().default(false),
  capabilities: storeCapabilitiesSchema,
  reviewModerationMode: reviewModerationModeEnum,
  addons: z.array(entityAddonGovernanceItemSchema).default([]),
});

export const updateCabinHostGovernanceSchema = z.object({
  approvalStatus: approvalStatusEnum,
  approvalNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  isActive: z.boolean().optional(),
  useGlobalCommission: z.boolean(),
  commissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  fixedFeeAmount: z.coerce.number().min(0).max(10_000_000).optional().nullable(),
  tariffNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  showBrandPublicly: z.boolean(),
  showContactPublicly: z.boolean(),
  showAddressPublicly: z.boolean(),
  showSocialLinksPublicly: z.boolean().optional().default(false),
  capabilities: cabinHostCapabilitiesSchema,
  addons: z.array(entityAddonGovernanceItemSchema).default([]),
});

export type UpdateGlobalTariffsInput = z.infer<typeof updateGlobalTariffsSchema>;
export type SyncStoresGlobalPermissionsInput = z.infer<typeof syncStoresGlobalPermissionsSchema>;
export type CreateMarketplaceAddonInput = z.infer<typeof createMarketplaceAddonSchema>;
export type UpdateMarketplaceAddonInput = z.infer<typeof updateMarketplaceAddonSchema>;
export type EntityAddonGovernanceItemInput = z.infer<typeof entityAddonGovernanceItemSchema>;
export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
export type RequestEntityAddonsInput = z.infer<typeof requestEntityAddonsSchema>;
export type UpdateStoreGovernanceInput = z.infer<typeof updateStoreGovernanceSchema>;
export type UpdateCabinHostGovernanceInput = z.infer<typeof updateCabinHostGovernanceSchema>;

// ============================================================================
// FASE 3 — FACTURACIÓN, CUENTAS BANCARIAS Y CARGOS MENSUALES
// ============================================================================

export const legalPersonTypeEnum = z.enum(['natural', 'juridica']);
export const taxRegimeEnum = z.enum([
  'no_responsable_iva',
  'responsable_iva',
  'regimen_simple',
  'gran_contribuyente',
]);
export const bankAccountTypeEnum = z.enum(['ahorros', 'corriente', 'billetera_digital']);
export const documentVerificationStatusEnum = z.enum([
  'incompleto',
  'pendiente_revision',
  'verificado',
  'rechazado',
]);
export const monthlyChargeStatusEnum = z.enum([
  'pendiente',
  'pagado',
  'descontado_de_liquidacion',
  'anulado',
]);

export const createBillingProfileSchema = z.object({
  label: z.string().trim().min(2, 'Etiqueta del perfil requerida').max(120),
  personType: legalPersonTypeEnum.default('natural'),
  documentType: z.string().trim().min(2, 'Tipo de documento requerido').max(30),
  documentNumber: z
    .string()
    .trim()
    .min(5, 'Número de documento inválido')
    .max(50)
    .regex(/^[A-Za-z0-9-]+$/, 'Solo letras, números y guiones'),
  verificationDigit: z.string().trim().max(5).optional().or(z.literal('')),
  legalName: z.string().trim().min(3, 'Razón social o nombre legal requerido').max(200),
  taxRegime: taxRegimeEnum.default('no_responsable_iva'),
  ciiuCode: z.string().trim().max(20).optional().or(z.literal('')),
  billingEmail: z.string().trim().toLowerCase().email('Correo de facturación inválido'),
  billingPhone: z.string().trim().max(40).optional().or(z.literal('')),
  fiscalAddress: z.string().trim().min(5, 'Dirección fiscal requerida').max(255),
  city: z.string().trim().min(2, 'Ciudad fiscal requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  isDefault: z.boolean().optional().default(false),
});

export const updateBillingProfileSchema = createBillingProfileSchema.partial();

export const createBankAccountSchema = z.object({
  bankName: z.string().trim().min(2, 'Entidad bancaria o billetera requerida').max(120),
  accountType: bankAccountTypeEnum.default('ahorros'),
  accountNumber: z
    .string()
    .trim()
    .min(6, 'Número de cuenta inválido (mín. 6 dígitos)')
    .max(40)
    .regex(/^[0-9-]+$/, 'El número de cuenta solo debe contener dígitos y guiones'),
  holderName: z.string().trim().min(3, 'Nombre del titular requerido').max(180),
  holderDocumentType: z.string().trim().min(2, 'Tipo de documento del titular requerido').max(30),
  holderDocumentNumber: z.string().trim().min(5, 'Documento del titular inválido').max(50),
  interbankKey: z.string().trim().max(120).optional().or(z.literal('')),
  isPrimary: z.boolean().optional().default(true),
});

export const verifyBillingDocumentSchema = z.object({
  verificationStatus: z.enum(['verificado', 'rechazado', 'pendiente_revision']),
  verificationNotes: z.string().trim().max(1500).optional().or(z.literal('')),
});

export const assignEntityBillingSchema = z.object({
  entityType: z.enum(['tienda', 'cabana_host']),
  entityId: z.string().uuid('ID de entidad inválido'),
  billingProfileId: z.string().uuid('ID de perfil de facturación inválido').nullable(),
});

export const generateMonthlyChargesSchema = z.object({
  billingPeriod: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Periodo inválido (usa formato YYYY-MM, ej: 2026-12)'),
});

export const updateMonthlyChargeStatusSchema = z.object({
  status: monthlyChargeStatusEnum,
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export type CreateBillingProfileInput = z.infer<typeof createBillingProfileSchema>;
export type UpdateBillingProfileInput = z.infer<typeof updateBillingProfileSchema>;
export type CreateBankAccountInput = z.infer<typeof createBankAccountSchema>;
export type VerifyBillingDocumentInput = z.infer<typeof verifyBillingDocumentSchema>;
export type AssignEntityBillingInput = z.infer<typeof assignEntityBillingSchema>;
export type GenerateMonthlyChargesInput = z.infer<typeof generateMonthlyChargesSchema>;
export type UpdateMonthlyChargeStatusInput = z.infer<typeof updateMonthlyChargeStatusSchema>;

// ============================================================================
// FASE 5 — PÁGINA PRINCIPAL CONFIGURABLE Y MODERACIÓN DE RESEÑAS
// ============================================================================

export const updateHomepageConfigSchema = z.object({
  visibilityMode: z.enum(['all', 'custom']),
  showNavCeremonies: z.boolean().default(true),
  showNavSpiritualCleansings: z.boolean().default(true),
  showNavCulturalEvents: z.boolean().default(true),
  showNavCabins: z.boolean().default(true),
  showNavTaitas: z.boolean().default(true),
  showNavMemories: z.boolean().default(true),
  showNavStore: z.boolean().default(true),
  showHero: z.boolean(),
  showPillars: z.boolean(),
  showCeremonies: z.boolean(),
  ceremoniesLimit: z.coerce.number().int().min(1).max(24),
  showSpiritualCleansings: z.boolean().default(true),
  showCulturalEvents: z.boolean().default(true),
  showTaitas: z.boolean().default(true),
  showMemories: z.boolean().default(true),
  showTopProducts: z.boolean(),
  topProductsLimit: z.coerce.number().int().min(1).max(24),
  productsSortMode: z.enum(['most_sold', 'featured', 'recent']),
  storeVisibilityMode: z.enum(['all', 'featured_only', 'hidden']),
  showTopCabins: z.boolean(),
  topCabinsLimit: z.coerce.number().int().min(1).max(24),
  cabinsSortMode: z.enum(['most_booked', 'top_rated', 'recent']),
  showFeaturedStores: z.boolean(),
  showCommunitySections: z.boolean(),
  showPartnerCta: z.boolean(),
});

export const updateGlobalReviewModerationSchema = z.object({
  productsModerationMode: z.enum(['revision_manual', 'automatica']),
  cabinsModerationMode: z.enum(['revision_manual', 'automatica']),
});

export const createProductReviewSchema = z.object({
  orderId: z.string().uuid('Pedido inválido').optional(),
  rating: z.coerce.number().int().min(1, 'Calificación mínima 1 estrella').max(5, 'Máximo 5 estrellas'),
  comment: z
    .string()
    .trim()
    .min(5, 'Cuéntanos brevemente tu experiencia (mínimo 5 caracteres)')
    .max(2000, 'El comentario no puede superar 2000 caracteres'),
});

export const moderateReviewSchema = z.object({
  moderationStatus: z.enum(['aprobada', 'rechazada', 'oculta']),
  moderationNotes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export type UpdateHomepageConfigInput = z.infer<typeof updateHomepageConfigSchema>;
export type UpdateGlobalReviewModerationInput = z.infer<typeof updateGlobalReviewModerationSchema>;
export type CreateProductReviewInput = z.infer<typeof createProductReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;

// ============================================================================
// FASE 2 — EVENTOS CULTURALES
// ============================================================================

export const createCulturalEventCategorySchema = z.object({
  code: z.string().trim().min(2).max(60).optional(),
  name: z.string().trim().min(2, 'Nombre de categoría requerido').max(140),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
  iconName: z.string().trim().max(60).optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

export const updateCulturalEventCategorySchema = createCulturalEventCategorySchema.partial();

export const createCulturalOrganizerSchema = z.object({
  name: z.string().trim().min(2, 'Nombre del organizador requerido').max(180),
  shortDesc: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().max(4000).optional().or(z.literal('')),
  culturalFocus: z.string().trim().min(10, 'Describe el enfoque cultural').max(2000),
  logoUrl: z.string().trim().max(500).optional().or(z.literal('')),
  coverImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'Ciudad requerida').max(120),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  contactEmail: z.string().trim().email('Correo inválido').optional().or(z.literal('')),
  contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
  contactWhatsapp: z.string().trim().max(40).optional().or(z.literal('')),
  socialLinks: z.record(z.string().max(300)).optional(),
  isOfficial: z.boolean().optional(),
});

export const updateCulturalOrganizerSchema = createCulturalOrganizerSchema.partial();

export const updateCulturalOrganizerGovernanceSchema = z.object({
  approvalStatus: z.enum(['borrador', 'pendiente_revision', 'aprobada', 'rechazada', 'suspendida']),
  approvalNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  useGlobalCommission: z.boolean().optional(),
  commissionPercent: z.coerce.number().min(0).max(100).nullable().optional(),
  fixedFeeAmount: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  publicationFeeOverride: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  tariffNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  showBrandPublicly: z.boolean().optional(),
  showContactPublicly: z.boolean().optional(),
  showSocialLinksPublicly: z.boolean().optional(),
  capabilities: z
    .object({
      canUseGuestRegistration: z.boolean(),
      canCollectOnlinePayments: z.boolean(),
      canFeatureOnHome: z.boolean(),
      canExportExcel: z.boolean(),
    })
    .optional(),
  isActive: z.boolean().optional(),
});

export const createCulturalEventSchema = z
  .object({
    organizerId: z.string().uuid('Organizador inválido').optional(),
    categoryId: z.string().uuid('Selecciona una categoría cultural válida'),
    malocaId: z.string().uuid().nullable().optional().or(z.literal('')),
    title: z.string().trim().min(3, 'Título requerido').max(200),
    summary: z.string().trim().max(500).optional().or(z.literal('')),
    description: z
      .string()
      .trim()
      .min(15, 'Descripción detallada requerida (mín. 15 caracteres)')
      .max(8000),
    coverImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
    galleryUrls: z.array(z.string().trim().max(500)).max(12).optional().default([]),
    modality: z.enum(['presencial', 'virtual', 'hibrido']).default('presencial'),
    city: z.string().trim().min(2, 'Ciudad requerida').max(120),
    department: z.string().trim().max(120).optional().or(z.literal('')),
    locationName: z.string().trim().min(2, 'Lugar del evento requerido').max(200),
    addressDetails: z.string().trim().max(1000).optional().or(z.literal('')),
    streamUrl: z.string().trim().max(500).optional().or(z.literal('')),
    startAt: z.string().min(1, 'Fecha y hora de inicio requeridas'),
    endAt: z.string().min(1, 'Fecha y hora de finalización requeridas'),
    isFree: z.boolean().default(true),
    price: z.coerce.number().min(0).max(50_000_000).default(0),
    currency: z.string().trim().min(3).max(10).default('COP'),
    maxCapacity: z.coerce.number().int().min(1).max(10000).nullable().optional(),
    registrationMode: z
      .enum(['informativo', 'abierta_sin_registro', 'solo_registrados'])
      .default('abierta_sin_registro'),
    requirements: z.string().trim().max(3000).optional().or(z.literal('')),
    status: z.enum(['borrador', 'publicado', 'cerrado', 'completado', 'cancelado']).optional(),
    isFeatured: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.isFree && data.price <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price'],
        message: 'Indica el valor del aporte o entrada para un evento pago',
      });
    }
    const start = new Date(data.startAt);
    const end = new Date(data.endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'La fecha de finalización debe ser posterior al inicio',
      });
    }
  });

export const updateCulturalEventSchema = z.object({
  categoryId: z.string().uuid().optional(),
  malocaId: z.string().uuid().nullable().optional().or(z.literal('')),
  title: z.string().trim().min(3).max(200).optional(),
  summary: z.string().trim().max(500).optional().or(z.literal('')),
  description: z.string().trim().min(15).max(8000).optional(),
  coverImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  galleryUrls: z.array(z.string().trim().max(500)).max(12).optional(),
  modality: z.enum(['presencial', 'virtual', 'hibrido']).optional(),
  city: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  locationName: z.string().trim().min(2).max(200).optional(),
  addressDetails: z.string().trim().max(1000).optional().or(z.literal('')),
  streamUrl: z.string().trim().max(500).optional().or(z.literal('')),
  startAt: z.string().optional(),
  endAt: z.string().optional(),
  isFree: z.boolean().optional(),
  price: z.coerce.number().min(0).max(50_000_000).optional(),
  maxCapacity: z.coerce.number().int().min(1).max(10000).nullable().optional(),
  registrationMode: z.enum(['informativo', 'abierta_sin_registro', 'solo_registrados']).optional(),
  requirements: z.string().trim().max(3000).optional().or(z.literal('')),
  status: z.enum(['borrador', 'publicado', 'cerrado', 'completado', 'cancelado']).optional(),
  isFeatured: z.boolean().optional(),
});

export const approveCulturalEventSchema = z.object({
  approvalStatus: z.enum(['aprobada', 'rechazada', 'suspendida', 'pendiente_revision']),
  approvalNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  publishImmediately: z.boolean().optional().default(true),
});

export const registerCulturalEventSchema = z.object({
  guestFullName: z.string().trim().min(2, 'Nombre completo requerido').max(160),
  guestEmail: z.string().trim().toLowerCase().email('Correo electrónico inválido'),
  guestPhone: z
    .string()
    .trim()
    .min(7, 'Teléfono o WhatsApp inválido')
    .max(40)
    .optional()
    .or(z.literal('')),
  attendeesCount: z.coerce.number().int().min(1).max(10).default(1),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  consentAccepted: z.literal(true, {
    errorMap: () => ({
      message: 'Debes aceptar el tratamiento de datos personales (Ley 1581) para inscribirte',
    }),
  }),
  website: z.string().max(100).optional().or(z.literal('')),
});

export const updateCulturalEventRegistrationStatusSchema = z.object({
  status: z.enum(['pendiente_pago', 'confirmada', 'lista_espera', 'asistio', 'cancelada']),
});

// ============================================================================
// FASE 3 — LIMPIEZAS ESPIRITUALES
// ============================================================================

export const createCleansingServiceSchema = z.object({
  code: z.string().trim().min(2).max(60).optional(),
  name: z.string().trim().min(3, 'Nombre del servicio requerido').max(180),
  category: z
    .enum(['individual', 'pareja_familia', 'espacio_hogar', 'distancia', 'otro'])
    .default('individual'),
  description: z.string().trim().min(10, 'Descripción requerida').max(4000),
  preparationNotes: z.string().trim().max(3000).optional().or(z.literal('')),
  durationMinutes: z.coerce.number().int().min(15).max(480).default(60),
  modality: z.enum(['presencial_maloca', 'domicilio', 'virtual']).default('presencial_maloca'),
  pricingMode: z.enum(['tarifa_fija', 'aporte_voluntario', 'por_definir']).default('por_definir'),
  price: z.coerce.number().min(0).max(50_000_000).default(0),
  currency: z.string().trim().min(3).max(10).default('COP'),
  taitaId: z.string().uuid().nullable().optional().or(z.literal('')),
  isActive: z.boolean().default(true),
  isPublic: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const updateCleansingServiceSchema = createCleansingServiceSchema.partial();

export const updateTaitaCleansingProfileSchema = z.object({
  offersSpiritualCleansings: z.boolean(),
  cleansingSummary: z.string().trim().max(2000).optional().or(z.literal('')),
  cleansingModalities: z
    .array(z.enum(['presencial_maloca', 'domicilio', 'virtual']))
    .optional()
    .default([]),
  cleansingPreparation: z.string().trim().max(2000).optional().or(z.literal('')),
});

export const createCleansingRequestSchema = z.object({
  taitaId: z.string().uuid('Debes seleccionar un Taita para tu limpia espiritual'),
  serviceId: z.string().uuid('Debes seleccionar el tipo de limpia espiritual'),
  malocaId: z.string().uuid().nullable().optional().or(z.literal('')),
  modality: z.enum(['presencial_maloca', 'domicilio', 'virtual']),
  preferredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha válida (AAAA-MM-DD)'),
  preferredTimeSlot: z.enum(['manana', 'tarde', 'noche', 'flexible']).default('flexible'),
  intention: z
    .string()
    .trim()
    .min(10, 'Comparte brevemente tu intención o motivo (mínimo 10 caracteres)')
    .max(3000),
  consentAccepted: z.literal(true, {
    errorMap: () => ({
      message: 'Debes aceptar el consentimiento confidencial (Ley 1581) para enviar tu solicitud',
    }),
  }),
});

export const updateCleansingRequestStatusSchema = z.object({
  status: z.enum([
    'solicitada',
    'en_valoracion',
    'agendada',
    'pendiente_pago',
    'confirmada',
    'reprogramada',
    'realizada',
    'cancelada',
  ]),
  scheduledAt: z.string().nullable().optional().or(z.literal('')),
  quotedAmount: z.coerce.number().min(0).max(50_000_000).optional(),
  adminNotes: z.string().trim().max(2000).optional().or(z.literal('')),
  cancellationReason: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const createCleansingTaitaNoteSchema = z.object({
  note: z.string().trim().min(3, 'Escribe una nota confidencial (mín. 3 caracteres)').max(4000),
});

// ============================================================================
// FASE 4 — MEMORIAS DE SUMA KAUGSAI
// ============================================================================

export const memoryMediaItemInputSchema = z.object({
  kind: z.enum(['uploaded_image', 'flickr_embed', 'youtube_video', 'soundcloud_audio']),
  title: z.string().trim().max(180).optional().or(z.literal('')),
  caption: z.string().trim().max(500).optional().or(z.literal('')),
  sourceUrl: z.string().trim().min(4, 'URL o archivo requerido').max(1000),
  thumbnailUrl: z.string().trim().max(500).optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

export const createMemorySchema = z
  .object({
    sourceType: z.enum(['ceremonia', 'evento_cultural']),
    ceremonyId: z.string().uuid().nullable().optional().or(z.literal('')),
    culturalEventId: z.string().uuid().nullable().optional().or(z.literal('')),
    title: z.string().trim().min(3, 'Título de la memoria requerido').max(200),
    summary: z.string().trim().max(500).optional().or(z.literal('')),
    storyContent: z
      .string()
      .trim()
      .min(15, 'Relato o crónica requerida (mín. 15 caracteres)')
      .max(12000),
    eventDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional()
      .or(z.literal('')),
    coverImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
    status: z.enum(['borrador', 'publicada', 'archivada']).optional().default('borrador'),
    isFeatured: z.boolean().optional().default(false),
    mediaItems: z.array(memoryMediaItemInputSchema).max(40).optional().default([]),
  })
  .superRefine((data, ctx) => {
    const hasCeremony = Boolean(data.ceremonyId);
    const hasEvent = Boolean(data.culturalEventId);
    if (data.sourceType === 'ceremonia' && (!hasCeremony || hasEvent)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ceremonyId'],
        message: 'Una memoria de ceremonia debe vincularse únicamente a una ceremonia válida',
      });
    }
    if (data.sourceType === 'evento_cultural' && (!hasEvent || hasCeremony)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['culturalEventId'],
        message: 'Una memoria de evento cultural debe vincularse únicamente a un evento válido',
      });
    }
  });

export const updateMemorySchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  summary: z.string().trim().max(500).optional().or(z.literal('')),
  storyContent: z.string().trim().min(15).max(12000).optional(),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .or(z.literal('')),
  coverImageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  status: z.enum(['borrador', 'publicada', 'archivada']).optional(),
  isFeatured: z.boolean().optional(),
  mediaItems: z.array(memoryMediaItemInputSchema).max(40).optional(),
});

export type CreateCulturalEventCategoryInput = z.infer<typeof createCulturalEventCategorySchema>;
export type UpdateCulturalEventCategoryInput = z.infer<typeof updateCulturalEventCategorySchema>;
export type CreateCulturalOrganizerInput = z.infer<typeof createCulturalOrganizerSchema>;
export type UpdateCulturalOrganizerInput = z.infer<typeof updateCulturalOrganizerSchema>;
export type UpdateCulturalOrganizerGovernanceInput = z.infer<
  typeof updateCulturalOrganizerGovernanceSchema
>;
export type CreateCulturalEventInput = z.infer<typeof createCulturalEventSchema>;
export type UpdateCulturalEventInput = z.infer<typeof updateCulturalEventSchema>;
export type ApproveCulturalEventInput = z.infer<typeof approveCulturalEventSchema>;
export type RegisterCulturalEventInput = z.infer<typeof registerCulturalEventSchema>;
export type UpdateCulturalEventRegistrationStatusInput = z.infer<
  typeof updateCulturalEventRegistrationStatusSchema
>;
export type CreateCleansingServiceInput = z.infer<typeof createCleansingServiceSchema>;
export type UpdateCleansingServiceInput = z.infer<typeof updateCleansingServiceSchema>;
export type UpdateTaitaCleansingProfileInput = z.infer<typeof updateTaitaCleansingProfileSchema>;
export type CreateCleansingRequestInput = z.infer<typeof createCleansingRequestSchema>;
export type UpdateCleansingRequestStatusInput = z.infer<typeof updateCleansingRequestStatusSchema>;
export type CreateCleansingTaitaNoteInput = z.infer<typeof createCleansingTaitaNoteSchema>;
export type MemoryMediaItemInput = z.infer<typeof memoryMediaItemInputSchema>;
export type CreateMemoryInput = z.infer<typeof createMemorySchema>;
export type UpdateMemoryInput = z.infer<typeof updateMemorySchema>;

// ============================================================================
// CORREO TRANSACCIONAL SMTP Y VERIFICACIÓN HÍBRIDA DE CORREO
// ============================================================================

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(20, 'Enlace o token de verificación inválido').max(256).optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'El código de verificación debe tener 6 dígitos numéricos')
      .optional(),
    email: z.string().trim().toLowerCase().email('Correo electrónico inválido').optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.token && !data.code) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['code'],
        message: 'Ingresa el código de 6 dígitos o abre el enlace de verificación enviado a tu correo',
      });
    }
  });

export const resendEmailVerificationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido').optional(),
});

export const testSmtpEmailSchema = z.object({
  toEmail: z.string().trim().toLowerCase().email('Ingresa un correo destino válido'),
});

const BLOCKED_SMTP_HOST_SUFFIXES = [
  '.local',
  '.localhost',
  '.internal',
  '.lan',
  '.home.arpa',
];

const SMTP_FQDN_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$/;

const SIMPLE_EMAIL_REGEX = /^[^\s@<>()[\]\\,;:]+@[^\s@<>()[\]\\,;:]+\.[^\s@<>()[\]\\,;:]{2,}$/;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function isValidPublicSmtpHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 253 || hasControlChars(host)) return false;
  if (!SMTP_FQDN_REGEX.test(host)) return false;
  if (BLOCKED_SMTP_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return false;
  }
  return true;
}

export function isValidEmailFromHeader(rawFrom: string): boolean {
  const value = rawFrom.trim();
  if (!value || value.length > 200 || hasControlChars(value)) {
    return false;
  }
  if (SIMPLE_EMAIL_REGEX.test(value)) {
    return true;
  }
  const angleMatch = /^([^<>]{1,100})<\s*([^<>\s]+)\s*>$/.exec(value);
  if (!angleMatch) return false;
  const displayName = angleMatch[1].trim();
  const address = angleMatch[2].trim();
  return displayName.length > 0 && SIMPLE_EMAIL_REGEX.test(address);
}

export const updateMailTransportConfigSchema = z
  .object({
    provider: z.enum(['mock', 'smtp']),
    smtpHost: z
      .string()
      .trim()
      .toLowerCase()
      .max(253, 'El servidor SMTP no puede superar 253 caracteres')
      .optional()
      .default(''),
    smtpPort: z.coerce
      .number()
      .int('El puerto SMTP debe ser un número entero')
      .min(1, 'El puerto SMTP debe estar entre 1 y 65535')
      .max(65535, 'El puerto SMTP debe estar entre 1 y 65535')
      .default(587),
    smtpSecure: z.boolean().default(false),
    smtpUser: z
      .string()
      .trim()
      .max(180, 'El usuario SMTP no puede superar 180 caracteres')
      .refine((v) => !hasControlChars(v), 'El usuario SMTP contiene caracteres no permitidos')
      .optional()
      .default(''),
    emailFrom: z
      .string()
      .trim()
      .max(200, 'El remitente no puede superar 200 caracteres')
      .optional()
      .default(''),
    replyTo: z
      .string()
      .trim()
      .toLowerCase()
      .max(180, 'El correo Reply-To no puede superar 180 caracteres')
      .optional()
      .default(''),
    appPublicUrl: z
      .string()
      .trim()
      .max(250, 'La URL pública no puede superar 250 caracteres')
      .optional()
      .default(''),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.smtpHost) {
      if (!isValidPublicSmtpHost(data.smtpHost)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['smtpHost'],
          message:
            'Ingresa un dominio SMTP público válido (ej. smtp.resend.com). No se permiten IPs ni direcciones locales.',
        });
      }
    } else if (data.provider === 'smtp') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['smtpHost'],
        message: 'El servidor SMTP (host) es obligatorio cuando el proveedor está en modo SMTP.',
      });
    }

    if (data.emailFrom) {
      if (!isValidEmailFromHeader(data.emailFrom)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['emailFrom'],
          message:
            'Usa un correo válido o el formato "Nombre Visible <no-reply@tudominio.com>".',
        });
      }
    } else if (data.provider === 'smtp') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['emailFrom'],
        message: 'El remitente (From) es obligatorio en modo SMTP.',
      });
    }

    if (data.replyTo) {
      if (hasControlChars(data.replyTo) || !SIMPLE_EMAIL_REGEX.test(data.replyTo)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['replyTo'],
          message: 'Ingresa un correo electrónico válido para Reply-To o déjalo vacío.',
        });
      }
    }

    if (data.appPublicUrl) {
      if (hasControlChars(data.appPublicUrl)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['appPublicUrl'],
          message: 'La URL pública contiene caracteres no permitidos.',
        });
      } else {
        try {
          const parsed = new URL(data.appPublicUrl);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['appPublicUrl'],
              message: 'La URL pública debe comenzar con https:// o http://.',
            });
          }
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['appPublicUrl'],
            message:
              'Ingresa una URL pública válida (ej. https://sumakaugsai.nexuscloud.com.co).',
          });
        }
      }
    }
  });

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendEmailVerificationInput = z.infer<typeof resendEmailVerificationSchema>;
export type TestSmtpEmailInput = z.infer<typeof testSmtpEmailSchema>;
export type UpdateMailTransportConfigInput = z.infer<typeof updateMailTransportConfigSchema>;
