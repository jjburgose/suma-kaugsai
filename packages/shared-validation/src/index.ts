import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(10, 'La contraseña debe tener al menos 10 caracteres')
  .max(128, 'La contraseña no puede superar los 128 caracteres')
  .regex(/[A-Z]/, 'Debe contener al menos una letra mayúscula')
  .regex(/[a-z]/, 'Debe contener al menos una letra minúscula')
  .regex(/[0-9]/, 'Debe contener al menos un número')
  .regex(/[^A-Za-z0-9]/, 'Debe contener al menos un carácter especial');

export const registrationAccountTypeEnum = z.enum(['participant', 'store_owner', 'cabin_host']);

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
    if ((wantsStore || wantsCabin) && !data.acceptedCommercialTerms) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['acceptedCommercialTerms'],
        message:
          'Debes confirmar que comprendes las condiciones de aprobación cultural, tarifas por venta y servicios adicionales',
      });
    }
  });

export const activatePartnerRoleSchema = z
  .object({
    accountTypes: z
      .array(z.enum(['store_owner', 'cabin_host']))
      .min(1, 'Selecciona al menos un perfil aliado para activar'),
    initialStore: initialStoreRegistrationSchema.optional(),
    initialCabinHost: initialCabinHostRegistrationSchema.optional(),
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
  });

export type InitialStoreRegistrationInput = z.infer<typeof initialStoreRegistrationSchema>;
export type InitialCabinHostRegistrationInput = z.infer<typeof initialCabinHostRegistrationSchema>;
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
});

export const updateUserAdminSchema = z.object({
  firstName: z.string().trim().min(2, 'Nombre requerido').max(80).optional(),
  lastName: z.string().trim().min(2, 'Apellido requerido').max(80).optional(),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  documentType: z.string().trim().max(30).optional().or(z.literal('')),
  documentNumber: z.string().trim().max(50).optional().or(z.literal('')),
  avatarUrl: imageUrlSchema.optional().nullable(),
  isActive: z.boolean().optional(),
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
  images: z.array(productImageInputSchema).optional(),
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

export const addonScopeEnum = z.enum(['tienda', 'cabana', 'ambos']);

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

export const updateGlobalTariffsSchema = z.object({
  storeDefaultCommissionPercent: z.coerce.number().min(0).max(100),
  storeDefaultFixedFee: z.coerce.number().min(0).max(10_000_000),
  cabinDefaultCommissionPercent: z.coerce.number().min(0).max(100),
  cabinDefaultFixedFee: z.coerce.number().min(0).max(10_000_000),
  requireStoreApproval: z.boolean().default(true),
  requireCabinHostApproval: z.boolean().default(true),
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

export const storeCapabilitiesSchema = z.object({
  canManageBranding: z.boolean(),
  canManageProducts: z.boolean(),
  canManageInventory: z.boolean(),
  canManageOrders: z.boolean(),
  canManageSuppliers: z.boolean(),
  canViewFinancialSummary: z.boolean(),
  canExportExcel: z.boolean().optional().default(false),
});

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
  showNavCabins: z.boolean().default(true),
  showNavTaitas: z.boolean().default(true),
  showNavStore: z.boolean().default(true),
  showHero: z.boolean(),
  showPillars: z.boolean(),
  showCeremonies: z.boolean(),
  ceremoniesLimit: z.coerce.number().int().min(1).max(24),
  showTaitas: z.boolean().default(true),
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
