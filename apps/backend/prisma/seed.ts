import {
  Prisma,
  PrismaClient,
  AddonScope,
  ApprovalStatus,
  CeremonyServiceCategory,
  CleansingCategory,
  CleansingModality,
  CleansingPricingMode,
  FinancialCategoryType,
  NotificationChannel,
  ServiceScope,
} from '@prisma/client';
import {
  DEFAULT_STORE_CAPABILITIES,
  PERMISSIONS,
  ROLE_CODES,
  PermissionCode,
} from '@suma-kaugsai/shared-types';

const prisma = new PrismaClient();

const PERMISSION_DEFINITIONS: Array<{
  code: PermissionCode;
  module: string;
  action: string;
  description: string;
}> = Object.values(PERMISSIONS).map((code) => {
  const [module, action] = code.split(':');
  return {
    code,
    module,
    action,
    description:
      code === PERMISSIONS.TABLES_EXPORT_EXCEL
        ? 'Exportar listados y tablas administrativas a Excel (.xlsx)'
        : `Permiso ${action} en módulo ${module}`,
  };
});

const ROLE_DEFINITIONS: Array<{
  code: string;
  name: string;
  description: string;
  permissions: PermissionCode[];
}> = [
  {
    code: ROLE_CODES.SUPER_ADMIN,
    name: 'Superadministrador',
    description: 'Acceso total a configuración, usuarios, permisos, finanzas, auditoría y operación.',
    permissions: Object.values(PERMISSIONS),
  },
  {
    code: ROLE_CODES.ADMIN,
    name: 'Administrador',
    description: 'Gestión operativa de ceremonias, reservas, tienda, inventario, pagos, proveedores y reportes.',
    permissions: [
      PERMISSIONS.USERS_READ,
      PERMISSIONS.TAITAS_READ,
      PERMISSIONS.TAITAS_CREATE,
      PERMISSIONS.TAITAS_UPDATE,
      PERMISSIONS.CEREMONIES_READ,
      PERMISSIONS.CEREMONIES_CREATE,
      PERMISSIONS.CEREMONIES_UPDATE,
      PERMISSIONS.CEREMONIES_DELETE,
      PERMISSIONS.CEREMONIES_PUBLISH,
      PERMISSIONS.RESERVATIONS_READ,
      PERMISSIONS.RESERVATIONS_CREATE,
      PERMISSIONS.RESERVATIONS_UPDATE,
      PERMISSIONS.RESERVATIONS_REVIEW,
      PERMISSIONS.RESERVATIONS_APPROVE,
      PERMISSIONS.RESERVATIONS_REJECT,
      PERMISSIONS.RESERVATIONS_CANCEL,
      PERMISSIONS.RESERVATIONS_ATTENDANCE,
      PERMISSIONS.HEALTH_SCREENINGS_READ_ALL,
      PERMISSIONS.HEALTH_SCREENINGS_UPDATE_REVIEW,
      PERMISSIONS.PRODUCTS_READ,
      PERMISSIONS.PRODUCTS_CREATE,
      PERMISSIONS.PRODUCTS_UPDATE,
      PERMISSIONS.PRODUCTS_DELETE,
      PERMISSIONS.CATEGORIES_MANAGE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_ADJUST,
      PERMISSIONS.INVENTORY_TRANSFER,
      PERMISSIONS.INVENTORY_MOVEMENTS_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.ORDERS_UPDATE_STATUS,
      PERMISSIONS.ORDERS_CANCEL,
      PERMISSIONS.ORDERS_REFUND,
      PERMISSIONS.PAYMENTS_READ,
      PERMISSIONS.PAYMENTS_VERIFY,
      PERMISSIONS.PAYMENTS_RECONCILE,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.FINANCE_INCOMES_MANAGE,
      PERMISSIONS.FINANCE_EXPENSES_MANAGE,
      PERMISSIONS.FINANCE_RECEIVABLES_MANAGE,
      PERMISSIONS.FINANCE_PAYABLES_MANAGE,
      PERMISSIONS.FINANCE_EXPORT,
      PERMISSIONS.SUPPLIERS_READ,
      PERMISSIONS.SUPPLIERS_MANAGE,
      PERMISSIONS.PURCHASES_READ,
      PERMISSIONS.PURCHASES_MANAGE,
      PERMISSIONS.PURCHASES_RECEIVE,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CRM_NOTES_MANAGE,
      PERMISSIONS.CRM_SEGMENTS_READ,
      PERMISSIONS.CRM_COMMUNICATIONS_MANAGE,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
      PERMISSIONS.NOTIFICATIONS_TEMPLATES_MANAGE,
      PERMISSIONS.NOTIFICATIONS_SEND_MANUAL,
      PERMISSIONS.CONTENT_MANAGE,
      PERMISSIONS.DASHBOARD_ADMIN_READ,
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.REPORTS_EXPORT,
      PERMISSIONS.TABLES_EXPORT_EXCEL,
      PERMISSIONS.SETTINGS_READ,
      PERMISSIONS.CABINS_READ,
      PERMISSIONS.CABINS_CREATE,
      PERMISSIONS.CABINS_UPDATE_OWN,
      PERMISSIONS.CABINS_MANAGE_AVAILABILITY,
      PERMISSIONS.CABINS_MANAGE_ALL,
      PERMISSIONS.CABINS_HOSTS_MANAGE,
      PERMISSIONS.CABINS_BOOKINGS_READ_OWN,
      PERMISSIONS.STORES_MANAGE_ALL,
      PERMISSIONS.STORES_APPROVE,
      PERMISSIONS.BILLING_READ_ALL,
      PERMISSIONS.BILLING_VERIFY,
      PERMISSIONS.TARIFFS_MANAGE,
      PERMISSIONS.ADDONS_MANAGE,
      PERMISSIONS.PARTNER_FINANCE_MANAGE,
      PERMISSIONS.REVIEWS_MODERATE,
      PERMISSIONS.CULTURAL_EVENTS_READ,
      PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
      PERMISSIONS.CULTURAL_EVENTS_APPROVE,
      PERMISSIONS.CULTURAL_EVENTS_CATEGORIES_MANAGE,
      PERMISSIONS.CULTURAL_EVENTS_ORGANIZERS_MANAGE,
      PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
      PERMISSIONS.CULTURAL_EVENTS_CREATE_OWN,
      PERMISSIONS.CULTURAL_EVENTS_UPDATE_OWN,
      PERMISSIONS.CULTURAL_EVENTS_REGISTRATIONS_READ_OWN,
      PERMISSIONS.CULTURAL_EVENTS_ATTENDANCE_OWN,
      PERMISSIONS.CULTURAL_EVENTS_ORGANIZER_MANAGE_OWN,
      PERMISSIONS.CLEANSINGS_SERVICES_MANAGE,
      PERMISSIONS.CLEANSINGS_READ_ALL,
      PERMISSIONS.CLEANSINGS_MANAGE_ALL,
      PERMISSIONS.MEMORIES_READ_ADMIN,
      PERMISSIONS.MEMORIES_CREATE,
      PERMISSIONS.MEMORIES_UPDATE,
      PERMISSIONS.MEMORIES_PUBLISH,
      PERMISSIONS.MEMORIES_DELETE,
    ],
  },
  {
    code: ROLE_CODES.STORE_ADMIN,
    name: 'Administrador de Tienda',
    description:
      'Gestiona sus propias tiendas/locales culturales aprobados, productos, inventario, pedidos propios y facturación según capacidades asignadas.',
    permissions: [
      PERMISSIONS.DASHBOARD_ADMIN_READ,
      PERMISSIONS.STORES_READ_OWN,
      PERMISSIONS.STORES_CREATE,
      PERMISSIONS.STORES_UPDATE_OWN,
      PERMISSIONS.PRODUCTS_READ_OWN,
      PERMISSIONS.PRODUCTS_CREATE_OWN,
      PERMISSIONS.PRODUCTS_UPDATE_OWN,
      PERMISSIONS.PRODUCTS_DELETE_OWN,
      PERMISSIONS.INVENTORY_READ_OWN,
      PERMISSIONS.INVENTORY_ADJUST_OWN,
      PERMISSIONS.ORDERS_READ_OWN_STORE,
      PERMISSIONS.ORDERS_UPDATE_STATUS_OWN_STORE,
      PERMISSIONS.BILLING_READ_OWN,
      PERMISSIONS.BILLING_MANAGE_OWN,
      PERMISSIONS.PARTNER_FINANCE_READ_OWN,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
    ],
  },
  {
    code: ROLE_CODES.CABIN_ADMIN,
    name: 'Administrador de Cabañas',
    description:
      'Gestiona sus propias entidades anfitrionas y cabañas: crear, editar tarifas/servicios, disponibilidad, reservas y facturación según capacidades asignadas.',
    permissions: [
      PERMISSIONS.DASHBOARD_ADMIN_READ,
      PERMISSIONS.CABINS_READ_OWN,
      PERMISSIONS.CABINS_CREATE,
      PERMISSIONS.CABINS_UPDATE_OWN,
      PERMISSIONS.CABINS_MANAGE_AVAILABILITY,
      PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
      PERMISSIONS.CABINS_HOSTS_UPDATE_OWN,
      PERMISSIONS.CABINS_BOOKINGS_READ_OWN,
      PERMISSIONS.BILLING_READ_OWN,
      PERMISSIONS.BILLING_MANAGE_OWN,
      PERMISSIONS.PARTNER_FINANCE_READ_OWN,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
    ],
  },
  {
    code: ROLE_CODES.EVENT_ORGANIZER,
    name: 'Organizador Cultural',
    description:
      'Gestiona su perfil de organizador, crea y administra eventos culturales aprobados, inscripciones y asistencia según capacidades y servicios contratados.',
    permissions: [
      PERMISSIONS.DASHBOARD_ADMIN_READ,
      PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
      PERMISSIONS.CULTURAL_EVENTS_CREATE_OWN,
      PERMISSIONS.CULTURAL_EVENTS_UPDATE_OWN,
      PERMISSIONS.CULTURAL_EVENTS_REGISTRATIONS_READ_OWN,
      PERMISSIONS.CULTURAL_EVENTS_ATTENDANCE_OWN,
      PERMISSIONS.CULTURAL_EVENTS_ORGANIZER_MANAGE_OWN,
      PERMISSIONS.BILLING_READ_OWN,
      PERMISSIONS.BILLING_MANAGE_OWN,
      PERMISSIONS.PARTNER_FINANCE_READ_OWN,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
    ],
  },
  {
    code: ROLE_CODES.TAITA,
    name: 'Taita',
    description: 'Guía ceremonial con acceso privado a su agenda, clientes asignados, limpias espirituales, memorias y seguridad acotada.',
    permissions: [
      PERMISSIONS.TAITAS_PANEL_ACCESS,
      PERMISSIONS.CEREMONIES_READ_ASSIGNED,
      PERMISSIONS.RESERVATIONS_READ_ASSIGNED,
      PERMISSIONS.RESERVATIONS_REVIEW,
      PERMISSIONS.RESERVATIONS_ATTENDANCE,
      PERMISSIONS.HEALTH_SCREENINGS_READ_ASSIGNED,
      PERMISSIONS.TAITA_NOTES_CREATE_ASSIGNED,
      PERMISSIONS.TAITA_NOTES_READ_ASSIGNED,
      PERMISSIONS.TAITA_NOTES_UPDATE_OWN,
      PERMISSIONS.CLEANSINGS_READ_ASSIGNED,
      PERMISSIONS.CLEANSINGS_MANAGE_ASSIGNED,
      PERMISSIONS.CLEANSINGS_NOTES_OWN,
      PERMISSIONS.MEMORIES_READ_ADMIN,
      PERMISSIONS.MEMORIES_CREATE,
      PERMISSIONS.MEMORIES_UPDATE,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
    ],
  },
  {
    code: ROLE_CODES.COLLABORATOR,
    name: 'Colaborador',
    description: 'Apoyo operativo en logística, inventario, eventos culturales, memorias y alistamiento de pedidos. Sin acceso a datos de salud.',
    permissions: [
      PERMISSIONS.CEREMONIES_READ,
      PERMISSIONS.RESERVATIONS_READ,
      PERMISSIONS.PRODUCTS_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_ADJUST,
      PERMISSIONS.INVENTORY_MOVEMENTS_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.ORDERS_UPDATE_STATUS,
      PERMISSIONS.PURCHASES_READ,
      PERMISSIONS.PURCHASES_RECEIVE,
      PERMISSIONS.CRM_READ,
      PERMISSIONS.CULTURAL_EVENTS_READ,
      PERMISSIONS.MEMORIES_READ_ADMIN,
      PERMISSIONS.MEMORIES_CREATE,
      PERMISSIONS.MEMORIES_UPDATE,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
      PERMISSIONS.DASHBOARD_ADMIN_READ,
    ],
  },
  {
    code: ROLE_CODES.PARTICIPANT,
    name: 'Cliente',
    description: 'Usuario registrado para gestionar su cuenta, reservas, limpias espirituales, eventos culturales, tamizaje propio y compras.',
    permissions: [
      PERMISSIONS.RESERVATIONS_CREATE,
      PERMISSIONS.RESERVATIONS_READ_OWN,
      PERMISSIONS.HEALTH_SCREENINGS_CREATE_OWN,
      PERMISSIONS.HEALTH_SCREENINGS_READ_OWN,
      PERMISSIONS.ORDERS_CREATE_OWN,
      PERMISSIONS.ORDERS_READ_OWN,
      PERMISSIONS.PAYMENTS_CREATE_OWN,
      PERMISSIONS.PAYMENTS_UPLOAD_PROOF_OWN,
      PERMISSIONS.CABINS_BOOKINGS_CREATE,
      PERMISSIONS.CLEANSINGS_CREATE_OWN,
      PERMISSIONS.CLEANSINGS_READ_OWN,
      PERMISSIONS.NOTIFICATIONS_READ_OWN,
    ],
  },
];

async function main() {
  console.log('Iniciando seed idempotente de Suma Kaugsai ("Vivir Bonito")...');

  // 1. Permisos granulares
  for (const perm of PERMISSION_DEFINITIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: {
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
      create: perm,
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permIdByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  // 2. Roles y matriz inicial rol_permisos
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        isSystem: true,
      },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        isSystem: true,
      },
    });

    for (const permCode of roleDef.permissions) {
      const permissionId = permIdByCode.get(permCode);
      if (!permissionId) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
  }

  // 3. Categorías iniciales de tienda
  const storeCategories = [
    { slug: 'artesanias', name: 'Artesanías', sortOrder: 1 },
    { slug: 'libros', name: 'Libros', sortOrder: 2 },
    { slug: 'plantas-productos-tradicionales', name: 'Plantas y productos tradicionales', sortOrder: 3 },
    { slug: 'elementos-ceremoniales', name: 'Elementos ceremoniales', sortOrder: 4 },
    { slug: 'productos-culturales', name: 'Productos culturales', sortOrder: 5 },
  ];

  for (const cat of storeCategories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: cat.sortOrder },
      create: cat,
    });
  }

  // 4. Categorías financieras iniciales
  const financialCategories: Array<{
    code: string;
    name: string;
    type: FinancialCategoryType;
  }> = [
    { code: 'ING_CEREMONIAS', name: 'Reservas de ceremonias', type: FinancialCategoryType.ingreso },
    { code: 'ING_CABANAS', name: 'Alquiler de cabañas', type: FinancialCategoryType.ingreso },
    { code: 'ING_TIENDA', name: 'Venta de productos', type: FinancialCategoryType.ingreso },
    {
      code: 'ING_COMISIONES_TIENDAS',
      name: 'Comisiones por ventas de tiendas',
      type: FinancialCategoryType.ingreso,
    },
    {
      code: 'ING_COMISIONES_CABANAS',
      name: 'Comisiones por alquiler de cabañas',
      type: FinancialCategoryType.ingreso,
    },
    {
      code: 'ING_SERVICIOS_MENSUALES',
      name: 'Servicios adicionales mensuales a aliados',
      type: FinancialCategoryType.ingreso,
    },
    { code: 'ING_OTROS', name: 'Otros ingresos', type: FinancialCategoryType.ingreso },
    { code: 'EGR_OPERATIVO', name: 'Gastos operativos', type: FinancialCategoryType.egreso },
    { code: 'EGR_PROVEEDORES', name: 'Compras a proveedores', type: FinancialCategoryType.egreso },
    {
      code: 'EGR_GIROS_ALIADOS',
      name: 'Giros y liquidaciones a tiendas y anfitriones',
      type: FinancialCategoryType.egreso,
    },
    { code: 'EGR_SERVICIOS', name: 'Servicios', type: FinancialCategoryType.egreso },
    { code: 'EGR_TRANSPORTE', name: 'Transporte', type: FinancialCategoryType.egreso },
    { code: 'EGR_MANTENIMIENTO', name: 'Mantenimiento', type: FinancialCategoryType.egreso },
    { code: 'EGR_OTROS', name: 'Otros gastos', type: FinancialCategoryType.egreso },
  ];

  for (const fcat of financialCategories) {
    await prisma.financialCategory.upsert({
      where: { code: fcat.code },
      update: { name: fcat.name, type: fcat.type },
      create: fcat,
    });
  }

  // 5. Plantillas de notificación base (SIN variables de información médica)
  const templates: Array<{
    code: string;
    name: string;
    channel: NotificationChannel;
    subject: string;
    bodyTemplate: string;
  }> = [
    {
      code: 'USER_WELCOME_EMAIL',
      name: 'Bienvenida de usuario',
      channel: NotificationChannel.email,
      subject: 'Bienvenido a Suma Kaugsai — Vivir Bonito',
      bodyTemplate:
        'Hola {{firstName}}, tu cuenta en Suma Kaugsai ("Vivir Bonito") ha sido creada exitosamente.',
    },
    {
      code: 'RESERVATION_REQUESTED_EMAIL',
      name: 'Solicitud de reserva recibida',
      channel: NotificationChannel.email,
      subject: 'Solicitud de reserva {{reservationCode}} recibida — Suma Kaugsai',
      bodyTemplate:
        'Hola {{firstName}}, recibimos tu solicitud {{reservationCode}} para {{ceremonyTitle}}. Te notificaremos cuando finalice la revisión.',
    },
    {
      code: 'RESERVATION_APPROVED_EMAIL',
      name: 'Reserva aprobada pendiente de pago',
      channel: NotificationChannel.email,
      subject: 'Reserva {{reservationCode}} aprobada — Pago habilitado',
      bodyTemplate:
        'Hola {{firstName}}, tu solicitud {{reservationCode}} fue aprobada. Puedes realizar el pago antes de {{paymentDueAt}} desde tu cuenta en Suma Kaugsai.',
    },
    {
      code: 'RESERVATION_CONFIRMED_EMAIL',
      name: 'Reserva confirmada',
      channel: NotificationChannel.email,
      subject: 'Reserva {{reservationCode}} confirmada — Suma Kaugsai',
      bodyTemplate:
        'Hola {{firstName}}, tu pago ha sido verificado y tu reserva {{reservationCode}} para {{ceremonyTitle}} está confirmada.',
    },
    {
      code: 'ORDER_CREATED_EMAIL',
      name: 'Pedido recibido',
      channel: NotificationChannel.email,
      subject: 'Pedido {{orderCode}} recibido — Tienda Suma Kaugsai',
      bodyTemplate:
        'Hola {{firstName}}, registramos tu pedido {{orderCode}} por un total de {{totalFormatted}}.',
    },
    {
      code: 'EMAIL_VERIFICATION',
      name: 'Verificación de correo electrónico (híbrida OTP + enlace)',
      channel: NotificationChannel.email,
      subject: 'Confirma tu correo electrónico — Suma Kaugsai',
      bodyTemplate:
        'Hola {{firstName}}, confirma tu correo en Suma Kaugsai ingresando tu código de verificación o haciendo clic en el enlace seguro.',
    },
    {
      code: 'STAFF_INVITATION_EMAIL',
      name: 'Invitación de acceso para equipo interno',
      channel: NotificationChannel.email,
      subject: 'Invitación a Suma Kaugsai — Configura tu acceso',
      bodyTemplate:
        'Hola {{firstName}}, has sido invitado al equipo de Suma Kaugsai. Usa el enlace seguro enviado para definir tu contraseña e ingresar.',
    },
  ];

  for (const tpl of templates) {
    await prisma.notificationTemplate.upsert({
      where: { code: tpl.code },
      update: {
        name: tpl.name,
        subject: tpl.subject,
        bodyTemplate: tpl.bodyTemplate,
      },
      create: tpl,
    });
  }

  // 6. Configuraciones generales por defecto
  const defaultSettings = [
    {
      key: 'site.name',
      value: 'Suma Kaugsai',
      groupName: 'institutional',
      description: 'Nombre oficial de la Maloca y plataforma',
      isPublic: true,
    },
    {
      key: 'site.motto',
      value: 'Vivir Bonito',
      groupName: 'institutional',
      description: 'Lema institucional traducido de Suma Kaugsai',
      isPublic: true,
    },
    {
      key: 'site.description',
      value:
        'Maloca de sanación ancestral dedicada a la transmisión de saberes tradicionales, acompañamiento espiritual y productos tradicionales del Putumayo y la Amazonía.',
      groupName: 'institutional',
      description: 'Descripción pública principal',
      isPublic: true,
    },
    {
      key: 'site.logo_url',
      value: '/images/logo-icon.jpg',
      groupName: 'institutional',
      description: 'URL del logo oficial de la Maloca / empresa',
      isPublic: true,
    },
    {
      key: 'company.about',
      value:
        'Somos una comunidad y Maloca dedicada a preservar y compartir los saberes tradicionales del Putumayo y la Amazonía en un entorno respetuoso, sereno y organizado.',
      groupName: 'institutional',
      description: 'Reseña institucional (Quiénes somos)',
      isPublic: true,
    },
    {
      key: 'company.mission',
      value:
        'Acompañar procesos de bienestar espiritual y preservación cultural con palabra limpia, cuidado responsable de cada persona y profundo respeto por los saberes ancestrales.',
      groupName: 'institutional',
      description: 'Misión institucional visible en la página principal',
      isPublic: true,
    },
    {
      key: 'company.vision',
      value:
        'Consolidarnos como un referente de confianza, ética y transparencia en el encuentro cultural, el acompañamiento comunitario y la difusión del arte tradicional amazónico.',
      groupName: 'institutional',
      description: 'Visión institucional visible en la página principal',
      isPublic: true,
    },
    {
      key: 'company.values',
      value:
        'Respeto por el linaje · Palabra limpia · Cuidado confidencial · Transparencia comunitaria · Amor por el territorio',
      groupName: 'institutional',
      description: 'Principios y valores institucionales',
      isPublic: true,
    },
    {
      key: 'contact.email',
      value: 'contacto@sumakaugsai.org',
      groupName: 'contact',
      description: 'Correo electrónico oficial de contacto',
      isPublic: true,
    },
    {
      key: 'contact.phone',
      value: '+57 300 000 0000',
      groupName: 'contact',
      description: 'Teléfono principal de atención',
      isPublic: true,
    },
    {
      key: 'contact.whatsapp',
      value: '+57 300 000 0000',
      groupName: 'contact',
      description: 'Número de WhatsApp oficial',
      isPublic: true,
    },
    {
      key: 'contact.location',
      value: 'Valle de Sibundoy · Putumayo, Colombia',
      groupName: 'contact',
      description: 'Ubicación general visible en pie de página',
      isPublic: true,
    },
    {
      key: 'contact.address',
      value: 'Vereda La Maloca, Putumayo (la ruta exacta se comparte al confirmar reserva)',
      groupName: 'contact',
      description: 'Dirección o referencia de ubicación',
      isPublic: true,
    },
    {
      key: 'contact.hours',
      value: 'Lunes a sábado · 8:00 a. m. – 6:00 p. m. (Hora Colombia)',
      groupName: 'contact',
      description: 'Horario de atención al público',
      isPublic: true,
    },
    {
      key: 'social.instagram',
      value: '',
      groupName: 'social',
      description: 'URL del perfil oficial de Instagram',
      isPublic: true,
    },
    {
      key: 'social.facebook',
      value: '',
      groupName: 'social',
      description: 'URL de la página oficial de Facebook',
      isPublic: true,
    },
    {
      key: 'social.youtube',
      value: '',
      groupName: 'social',
      description: 'URL del canal oficial de YouTube',
      isPublic: true,
    },
    {
      key: 'general.currency',
      value: 'COP',
      groupName: 'general',
      description: 'Moneda base de la plataforma',
      isPublic: true,
    },
    {
      key: 'general.timezone',
      value: 'America/Bogota',
      groupName: 'general',
      description: 'Zona horaria oficial',
      isPublic: true,
    },
    {
      key: 'finance.default_tax_rate',
      value: 0,
      groupName: 'finance',
      description: 'Porcentaje de impuesto aplicable por defecto (configurable)',
      isPublic: false,
    },
    {
      key: 'reservations.payment_window_hours',
      value: 48,
      groupName: 'reservations',
      description: 'Horas disponibles para completar pago tras aprobación',
      isPublic: true,
    },
    {
      key: 'health_screening.taita_access_days_before',
      value: 30,
      groupName: 'security',
      description: 'Días previos a la ceremonia en los que el Taita asignado puede consultar tamizajes',
      isPublic: false,
    },
    {
      key: 'health_screening.taita_access_days_after',
      value: 7,
      groupName: 'security',
      description: 'Días posteriores a la ceremonia en los que el Taita asignado puede consultar tamizajes',
      isPublic: false,
    },
    {
      key: 'health_screening.retention_days',
      value: 365,
      groupName: 'security',
      description: 'Días de retención máxima de tamizajes cifrados antes de purga/anonimización',
      isPublic: false,
    },
    {
      key: 'auth.email_verification_mode',
      value: 'opcional',
      groupName: 'security',
      description:
        'Política de verificación de correo por tipo de usuario: opcional | progresiva | estricta',
      isPublic: true,
    },
    {
      key: 'auth.email_verification_token_ttl_minutes',
      value: 15,
      groupName: 'security',
      description:
        'Vigencia en minutos de los códigos OTP y enlaces de verificación de correo electrónico',
      isPublic: false,
    },
    {
      key: 'health_screening.consent_version',
      value: '1.0',
      groupName: 'legal',
      description: 'Versión vigente del consentimiento informado de tamizaje',
      isPublic: true,
    },
    // Tarifas globales del Marketplace (precargadas al aprobar tiendas o cabañas)
    {
      key: 'marketplace.store_default_commission_percent',
      value: 10,
      groupName: 'tariffs',
      description: 'Porcentaje de comisión global por venta para tiendas sin servicios adicionales',
      isPublic: true,
    },
    {
      key: 'marketplace.store_default_fixed_fee',
      value: 0,
      groupName: 'tariffs',
      description: 'Tarifa fija opcional en COP por pedido de tienda',
      isPublic: true,
    },
    {
      key: 'marketplace.cabin_default_commission_percent',
      value: 12,
      groupName: 'tariffs',
      description: 'Porcentaje de comisión global por reserva de cabaña',
      isPublic: true,
    },
    {
      key: 'marketplace.cabin_default_fixed_fee',
      value: 0,
      groupName: 'tariffs',
      description: 'Tarifa fija opcional en COP por reserva de cabaña',
      isPublic: true,
    },
    {
      key: 'marketplace.require_store_approval',
      value: true,
      groupName: 'tariffs',
      description: 'Exige aprobación administrativa por identidad cultural antes de publicar tiendas',
      isPublic: true,
    },
    {
      key: 'marketplace.require_cabin_host_approval',
      value: true,
      groupName: 'tariffs',
      description: 'Exige aprobación administrativa antes de publicar nuevas entidades de cabañas',
      isPublic: true,
    },
    {
      key: 'marketplace.store_default_show_brand_publicly',
      value: false,
      groupName: 'tariffs',
      description: 'Permiso inicial de visibilidad de marca/nombre al crear nuevas tiendas',
      isPublic: false,
    },
    {
      key: 'marketplace.store_default_show_contact_publicly',
      value: false,
      groupName: 'tariffs',
      description: 'Permiso inicial de visibilidad de contacto directo al crear nuevas tiendas',
      isPublic: false,
    },
    {
      key: 'marketplace.store_default_show_address_publicly',
      value: false,
      groupName: 'tariffs',
      description: 'Permiso inicial de visibilidad de dirección física al crear nuevas tiendas',
      isPublic: false,
    },
    {
      key: 'marketplace.store_default_show_social_links_publicly',
      value: false,
      groupName: 'tariffs',
      description: 'Permiso inicial de visibilidad de redes sociales al crear nuevas tiendas',
      isPublic: false,
    },
    {
      key: 'marketplace.store_default_capabilities',
      value: DEFAULT_STORE_CAPABILITIES as unknown as Prisma.InputJsonValue,
      groupName: 'tariffs',
      description: 'Matriz inicial de capacidades operativas asignada al crear nuevas tiendas',
      isPublic: false,
    },
    {
      key: 'marketplace.product_special_commission_surcharge_percent',
      value: 3,
      groupName: 'tariffs',
      description: 'Recargo sugerido en % sobre la comisión base cuando un producto recibe permisos especiales',
      isPublic: true,
    },
    {
      key: 'marketplace.product_special_default_duration_days',
      value: 30,
      groupName: 'tariffs',
      description: 'Vigencia estándar en días para permisos especiales aprobados en productos',
      isPublic: true,
    },
    // Moderación global de calificaciones y reseñas (automatica | revision_manual)
    {
      key: 'reviews.products_moderation_mode',
      value: 'revision_manual',
      groupName: 'reviews',
      description: 'Modo global de publicación de reseñas de productos (revision_manual | automatica)',
      isPublic: false,
    },
    {
      key: 'reviews.cabins_moderation_mode',
      value: 'revision_manual',
      groupName: 'reviews',
      description: 'Modo global de publicación de reseñas de cabañas (revision_manual | automatica)',
      isPublic: false,
    },
    // Configuración global de visibilidad y composición de la Página Principal
    {
      key: 'home.visibility_mode',
      value: 'all',
      groupName: 'homepage',
      description: 'Modo maestro de portada: all (todo visible) o custom (secciones seleccionadas)',
      isPublic: true,
    },
    {
      key: 'home.show_nav_ceremonies',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Ceremonias en la navegación y página principal',
      isPublic: true,
    },
    {
      key: 'home.show_nav_cabins',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Cabañas en la navegación y página principal',
      isPublic: true,
    },
    {
      key: 'home.show_nav_taitas',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Taitas en la navegación y página principal',
      isPublic: true,
    },
    {
      key: 'home.show_nav_store',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Tienda Artesanal en la navegación y página principal',
      isPublic: true,
    },
    {
      key: 'home.show_taitas',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de Taitas en la página principal',
      isPublic: true,
    },
    {
      key: 'home.show_hero',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar banner principal (Hero) en la página principal',
      isPublic: true,
    },
    {
      key: 'home.show_pillars',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar sección de pilares comunitarios en la página principal',
      isPublic: true,
    },
    {
      key: 'home.show_ceremonies',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de próximas ceremonias en la página principal',
      isPublic: true,
    },
    {
      key: 'home.ceremonies_limit',
      value: 3,
      groupName: 'homepage',
      description: 'Cantidad máxima de ceremonias en la página principal',
      isPublic: true,
    },
    {
      key: 'home.show_top_products',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de productos más vendidos en la página principal',
      isPublic: true,
    },
    {
      key: 'home.top_products_limit',
      value: 8,
      groupName: 'homepage',
      description: 'Cantidad máxima de productos visibles en la página principal',
      isPublic: true,
    },
    {
      key: 'home.products_sort_mode',
      value: 'most_sold',
      groupName: 'homepage',
      description: 'Orden de productos en portada: most_sold | featured | recent',
      isPublic: true,
    },
    {
      key: 'home.store_visibility_mode',
      value: 'all',
      groupName: 'homepage',
      description: 'Visibilidad de la tienda en portada: all | featured_only | hidden',
      isPublic: true,
    },
    {
      key: 'home.show_top_cabins',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de cabañas más alquiladas en la página principal',
      isPublic: true,
    },
    {
      key: 'home.top_cabins_limit',
      value: 6,
      groupName: 'homepage',
      description: 'Cantidad máxima de cabañas visibles en la página principal',
      isPublic: true,
    },
    {
      key: 'home.cabins_sort_mode',
      value: 'most_booked',
      groupName: 'homepage',
      description: 'Orden de cabañas en portada: most_booked | top_rated | recent',
      isPublic: true,
    },
    {
      key: 'home.show_featured_stores',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de tiendas artesanales destacadas con marca visible',
      isPublic: true,
    },
    {
      key: 'home.show_community_sections',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar identidad institucional, testimonios y preguntas frecuentes en portada',
      isPublic: true,
    },
    {
      key: 'home.show_partner_cta',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar convocatoria para nuevos vendedores culturales, anfitriones y organizadores de eventos',
      isPublic: true,
    },
    {
      key: 'home.show_nav_spiritual_cleansings',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Limpias Espirituales en navegación y portada',
      isPublic: true,
    },
    {
      key: 'home.show_nav_cultural_events',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Eventos Culturales en navegación y portada',
      isPublic: true,
    },
    {
      key: 'home.show_nav_memories',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar módulo Memorias en navegación y portada',
      isPublic: true,
    },
    {
      key: 'home.show_spiritual_cleansings',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de Limpias Espirituales en la página principal',
      isPublic: true,
    },
    {
      key: 'home.show_cultural_events',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de próximos Eventos Culturales en la página principal',
      isPublic: true,
    },
    {
      key: 'home.show_memories',
      value: true,
      groupName: 'homepage',
      description: 'Mostrar bloque de Memorias recientes en la página principal',
      isPublic: true,
    },
    // Configuración global de paginación del sitio público
    {
      key: 'pagination.default_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad predeterminada global de elementos por página en listados públicos',
      isPublic: true,
    },
    {
      key: 'pagination.home_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de elementos por página en las secciones de la Página Principal',
      isPublic: true,
    },
    {
      key: 'pagination.ceremonies_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de ceremonias por página en /ceremonias',
      isPublic: true,
    },
    {
      key: 'pagination.cabins_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de cabañas por página en /cabanas',
      isPublic: true,
    },
    {
      key: 'pagination.taitas_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de perfiles de Taitas por página en /taitas',
      isPublic: true,
    },
    {
      key: 'pagination.store_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de productos por página en la Tienda Artesanal (/tienda y /tiendas)',
      isPublic: true,
    },
    {
      key: 'pagination.cultural_events_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de eventos culturales por página en /eventos-culturales',
      isPublic: true,
    },
    {
      key: 'pagination.memories_page_size',
      value: 6,
      groupName: 'pagination',
      description: 'Cantidad de memorias por página en /memorias',
      isPublic: true,
    },
    {
      key: 'ceremonies.guidance_catalog',
      value: {
        preparation: [
          {
            id: 'prep-dieta',
            text: 'Mantener alimentación liviana 3 días antes (evitar carnes rojas, embutidos, lácteos pesados y fritos).',
            isDefault: true,
          },
          {
            id: 'prep-alcohol',
            text: 'Evitar alcohol y sustancias psicoactivas al menos 72 horas antes de la ceremonia.',
            isDefault: true,
          },
          {
            id: 'prep-ropa',
            text: 'Traer ropa abrigada y cómoda, linterna pequeña, manta o sleeping y termo de agua.',
            isDefault: true,
          },
          {
            id: 'prep-energia',
            text: 'Evitar relaciones sexuales 24 a 48 horas antes del encuentro para cuidar la energía personal.',
            isDefault: false,
          },
          {
            id: 'prep-calzado',
            text: 'Llevar repelente natural y calzado cerrado apto para terreno rural.',
            isDefault: false,
          },
        ],
        requirements: [
          {
            id: 'req-tamizaje',
            text: 'Completar el tamizaje confidencial de salud antes de confirmar la reserva.',
            isDefault: true,
          },
          {
            id: 'req-edad',
            text: 'Ser mayor de edad (o asistir con autorización y acompañamiento de un acudiente).',
            isDefault: true,
          },
          {
            id: 'req-medicamentos',
            text: 'Informar oportunamente cualquier medicamento, alergia o antecedente relevante.',
            isDefault: true,
          },
          {
            id: 'req-puntualidad',
            text: 'Llegar al menos 30 minutos antes del inicio para el registro y orientación previa.',
            isDefault: false,
          },
        ],
        conditions: [
          {
            id: 'cond-confirmacion',
            text: 'La reserva se confirma únicamente tras validación del tamizaje y pago verificado en Suma Kaugsai.',
            isDefault: true,
          },
          {
            id: 'cond-respeto',
            text: 'Mantener respeto, silencio y cuidado por el espacio sagrado y los demás asistentes.',
            isDefault: true,
          },
          {
            id: 'cond-celulares',
            text: 'No usar teléfonos, cámaras ni realizar grabaciones durante el desarrollo de la ceremonia.',
            isDefault: true,
          },
          {
            id: 'cond-cancelacion',
            text: 'Cancelaciones o reprogramaciones deben notificarse con al menos 48 horas de anticipación.',
            isDefault: false,
          },
        ],
        malocaAmenities: [
          { id: 'amen-hamacas', text: 'Zona de hamacas', isDefault: true },
          { id: 'amen-banos', text: 'Baños ecológicos', isDefault: true },
          { id: 'amen-cocina', text: 'Cocina de dieta', isDefault: true },
          { id: 'amen-jardin', text: 'Jardín de descanso', isDefault: true },
          { id: 'amen-fogon', text: 'Fogón central', isDefault: false },
          { id: 'amen-duchas', text: 'Duchas con agua caliente', isDefault: false },
          { id: 'amen-parqueadero', text: 'Parqueadero privado', isDefault: false },
          { id: 'amen-sendero', text: 'Sendero natural', isDefault: false },
          { id: 'amen-cabanas', text: 'Cabañas privadas de descanso', isDefault: false },
        ],
      },
      groupName: 'ceremonies',
      description:
        'Catálogo global de ítems de Guía de preparación, Requisitos, Condiciones y Comodidades de Malocas',
      isPublic: true,
    },
  ];

  for (const setting of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  // 7. Catálogo base de servicios configurables para ceremonias
  const defaultServices: Array<{
    code: string;
    name: string;
    category: CeremonyServiceCategory;
    description: string;
    scope: ServiceScope;
    defaultPrice: number;
    defaultCapacity: number | null;
  }> = [
    {
      code: 'SRV_HAMACA_MALOCA',
      name: 'Espacio de hamaca en Maloca',
      category: CeremonyServiceCategory.hospedaje,
      scope: ServiceScope.ceremonia,
      description: 'Espacio cubierto en la Maloca con soporte para hamaca o colchoneta.',
      defaultPrice: 0,
      defaultCapacity: null,
    },
    {
      code: 'SRV_CABANA_PRIVADA',
      name: 'Cabaña privada (noche)',
      category: CeremonyServiceCategory.hospedaje,
      scope: ServiceScope.ceremonia,
      description: 'Alojamiento privado para descanso e integración post-ceremonia.',
      defaultPrice: 120000,
      defaultCapacity: 4,
    },
    {
      code: 'SRV_ALIMENTACION_DIETA',
      name: 'Alimentación consciente (dieta ceremonial)',
      category: CeremonyServiceCategory.alimentacion,
      scope: ServiceScope.ambos,
      description: 'Desayuno de cierre y comidas preparadas acorde a la dieta tradicional.',
      defaultPrice: 55000,
      defaultCapacity: null,
    },
    {
      code: 'SRV_TRANSPORTE_IDA_VUELTA',
      name: 'Transporte ida y vuelta desde punto de encuentro',
      category: CeremonyServiceCategory.transporte,
      scope: ServiceScope.ambos,
      description: 'Traslado grupal coordinado entre el punto de encuentro y la sede.',
      defaultPrice: 60000,
      defaultCapacity: 12,
    },
    {
      code: 'SRV_BANO_PLANTAS',
      name: 'Baño de plantas y armonización',
      category: CeremonyServiceCategory.acompanamiento,
      scope: ServiceScope.ambos,
      description: 'Espacio tradicional complementario con plantas aromáticas de la región.',
      defaultPrice: 70000,
      defaultCapacity: 10,
    },
    {
      code: 'SRV_WIFI_CABANA',
      name: 'Wi-Fi de alta velocidad',
      category: CeremonyServiceCategory.comodidades,
      scope: ServiceScope.cabana,
      description: 'Conexión inalámbrica disponible durante toda la estadía.',
      defaultPrice: 0,
      defaultCapacity: null,
    },
    {
      code: 'SRV_COCINA_EQUIPADA',
      name: 'Cocina equipada',
      category: CeremonyServiceCategory.comodidades,
      scope: ServiceScope.cabana,
      description: 'Utensilios, estufa y espacio de preparación de alimentos.',
      defaultPrice: 0,
      defaultCapacity: null,
    },
    {
      code: 'SRV_AGUA_CALIENTE',
      name: 'Ducha con agua caliente',
      category: CeremonyServiceCategory.comodidades,
      scope: ServiceScope.cabana,
      description: 'Baño privado con agua caliente permanente.',
      defaultPrice: 0,
      defaultCapacity: null,
    },
    {
      code: 'SRV_PARQUEADERO',
      name: 'Parqueadero privado',
      category: CeremonyServiceCategory.comodidades,
      scope: ServiceScope.cabana,
      description: 'Estacionamiento seguro dentro de la propiedad.',
      defaultPrice: 0,
      defaultCapacity: null,
    },
    {
      code: 'SRV_FOGATA_NATURALEZA',
      name: 'Zona de fogata y sendero ecológico',
      category: CeremonyServiceCategory.naturaleza,
      scope: ServiceScope.cabana,
      description: 'Espacio al aire libre rodeado de naturaleza con fogata nocturna.',
      defaultPrice: 0,
      defaultCapacity: null,
    },
    {
      code: 'SRV_DESAYUNO_ARTESANAL',
      name: 'Desayuno artesanal local',
      category: CeremonyServiceCategory.alimentacion,
      scope: ServiceScope.cabana,
      description: 'Desayuno típico preparado con ingredientes frescos de la región.',
      defaultPrice: 28000,
      defaultCapacity: null,
    },
  ];

  for (const srv of defaultServices) {
    await prisma.serviceCatalog.upsert({
      where: { code: srv.code },
      update: {
        name: srv.name,
        category: srv.category,
        scope: srv.scope,
        description: srv.description,
      },
      create: srv,
    });
  }

  // 8. Catálogo base de Servicios Adicionales Mensuales (configurable desde Admin)
  const defaultAddons: Array<{
    code: string;
    featureKey: string;
    name: string;
    description: string;
    scope: AddonScope;
    monthlyPrice: number;
    sortOrder: number;
  }> = [
    {
      code: 'ADDON_BRAND_STOREFRONT',
      featureKey: 'SHOW_BRAND_STOREFRONT',
      name: 'Vitrina y Marca Propia',
      description:
        'Muestra el nombre comercial y logo de tu tienda o entidad en el catálogo y habilita tu vitrina dedicada.',
      scope: AddonScope.ambos,
      monthlyPrice: 35000,
      sortOrder: 1,
    },
    {
      code: 'ADDON_DIRECT_CONTACT',
      featureKey: 'SHOW_DIRECT_CONTACT',
      name: 'Contacto Directo Visible (Teléfono / WhatsApp)',
      description:
        'Permite mostrar teléfono, WhatsApp y correo en los productos o alojamientos habilitados por Suma Kaugsai.',
      scope: AddonScope.ambos,
      monthlyPrice: 45000,
      sortOrder: 2,
    },
    {
      code: 'ADDON_PHYSICAL_ADDRESS',
      featureKey: 'SHOW_PHYSICAL_ADDRESS',
      name: 'Dirección Física y Horarios Públicos',
      description:
        'Publica la dirección exacta del local o recepción, mapa y horarios de atención antes de la compra.',
      scope: AddonScope.ambos,
      monthlyPrice: 25000,
      sortOrder: 3,
    },
    {
      code: 'ADDON_FEATURED_BOOST',
      featureKey: 'FEATURED_HOME_BOOST',
      name: 'Posicionamiento Destacado en Portada',
      description:
        'Prioridad visual en bloques promocionales del catálogo y sección destacada en la página principal.',
      scope: AddonScope.ambos,
      monthlyPrice: 60000,
      sortOrder: 4,
    },
    {
      code: 'ADDON_EXTRA_LOCATIONS',
      featureKey: 'EXTRA_LOCATIONS_PACK',
      name: 'Multi-Local / Entidades Adicionales',
      description:
        'Habilita la operación simultánea de múltiples locales físicos o complejos de cabañas bajo la misma cuenta.',
      scope: AddonScope.ambos,
      monthlyPrice: 40000,
      sortOrder: 5,
    },
    {
      code: 'ADDON_SUPPLIERS_ANALYTICS',
      featureKey: 'EXTENDED_ADMIN_SUITE',
      name: 'Módulo de Proveedores y Analítica Exportable',
      description:
        'Activa gestión de proveedores propios, órdenes de compra y exportación de reportes comerciales.',
      scope: AddonScope.tienda,
      monthlyPrice: 50000,
      sortOrder: 6,
    },
    {
      code: 'ADDON_EVENTS_GUEST_REGISTRATION',
      featureKey: 'EVENTS_GUEST_REGISTRATION',
      name: 'Inscripciones Abiertas sin Registro (Eventos Culturales)',
      description:
        'Permite recibir inscripciones rápidas sin exigir cuenta previa, con control de aforo, códigos de confirmación y exportación a Excel.',
      scope: AddonScope.evento_cultural,
      monthlyPrice: 30000,
      sortOrder: 7,
    },
    {
      code: 'ADDON_EVENTS_ONLINE_TICKETING',
      featureKey: 'EVENTS_ONLINE_TICKETING',
      name: 'Recaudo y Boletería en Línea (Eventos Culturales)',
      description:
        'Habilita eventos pagos con recaudo centralizado en Suma Kaugsai y liquidación automática en el libro de aliados.',
      scope: AddonScope.evento_cultural,
      monthlyPrice: 45000,
      sortOrder: 8,
    },
    {
      code: 'ADDON_EVENTS_BRAND_FEATURED',
      featureKey: 'EVENTS_BRAND_AND_FEATURED',
      name: 'Visibilidad de Colectivo, Contacto y Destacado en Portada',
      description:
        'Muestra el nombre del colectivo, WhatsApp, redes sociales y destaca los eventos culturales en la página principal.',
      scope: AddonScope.evento_cultural,
      monthlyPrice: 40000,
      sortOrder: 9,
    },
  ];

  for (const addon of defaultAddons) {
    await prisma.marketplaceAddon.upsert({
      where: { code: addon.code },
      update: {
        featureKey: addon.featureKey,
        name: addon.name,
        description: addon.description,
        scope: addon.scope,
        sortOrder: addon.sortOrder,
      },
      create: addon,
    });
  }

  // 9. Tienda Oficial por defecto para productos/pedidos existentes (si existe un administrador)
  const existingOfficialStore = await prisma.store.findFirst({
    where: { isOfficial: true, deletedAt: null },
    select: { id: true },
  });

  if (!existingOfficialStore) {
    const adminOwner = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        userRoles: {
          some: {
            role: {
              code: { in: [ROLE_CODES.SUPER_ADMIN, ROLE_CODES.ADMIN] },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });

    if (adminOwner) {
      const officialStore = await prisma.store.upsert({
        where: { slug: 'suma-kaugsai-oficial' },
        update: {
          isOfficial: true,
          approvalStatus: ApprovalStatus.aprobada,
          isActive: true,
        },
        create: {
          userId: adminOwner.id,
          slug: 'suma-kaugsai-oficial',
          name: 'Tienda Oficial Suma Kaugsai',
          shortDesc: 'Artesanías, libros y elementos tradicionales curados por la Maloca Suma Kaugsai.',
          culturalFocus:
            'Preservación y difusión de saberes ancestrales, artesanías y cultura viva del Putumayo y la Amazonía.',
          city: 'Sibundoy',
          department: 'Putumayo',
          isOfficial: true,
          approvalStatus: ApprovalStatus.aprobada,
          approvedById: adminOwner.id,
          approvedAt: new Date(),
          useGlobalCommission: false,
          commissionPercent: 0,
          fixedFeeAmount: 0,
          showBrandPublicly: true,
          showContactPublicly: true,
          showAddressPublicly: true,
          allowsNationalShipping: true,
          allowsLocalPickup: true,
          capabilities: DEFAULT_STORE_CAPABILITIES as unknown as Record<string, boolean>,
          isActive: true,
        },
      });

      await prisma.product.updateMany({
        where: { storeId: null },
        data: { storeId: officialStore.id },
      });
      await prisma.inventory.updateMany({
        where: { storeId: null },
        data: { storeId: officialStore.id },
      });
      await prisma.order.updateMany({
        where: { storeId: null },
        data: { storeId: officialStore.id },
      });
    }
  }

  // 10. Categorías curadas de Eventos Culturales (coherencia cultural)
  const defaultCulturalCategories = [
    {
      code: 'CAT_MUSICA_TRADICIONAL',
      slug: 'musica-tradicional',
      name: 'Música Tradicional y Cantos Ancestrales',
      description:
        'Conciertos acústicos, cantos medicina, tambores, flautas andinas/amazónicas y ensambles tradicionales.',
      iconName: 'Music',
      sortOrder: 1,
    },
    {
      code: 'CAT_TALLERES_CULTURALES',
      slug: 'talleres-culturales',
      name: 'Talleres Culturales y Artesanales',
      description:
        'Espacios prácticos de tejido, chaquira, cerámica, instrumentos musicales, lengua y oficios ancestrales.',
      iconName: 'Palette',
      sortOrder: 2,
    },
    {
      code: 'CAT_DANZA_EXPRESIONES',
      slug: 'danza-y-artes-tradicionales',
      name: 'Danza y Expresiones Artísticas Tradicionales',
      description:
        'Danzas comunitarias, teatro territorial, narración oral y muestras artísticas con raíz cultural.',
      iconName: 'Sparkles',
      sortOrder: 3,
    },
    {
      code: 'CAT_CIRCULOS_PALABRA',
      slug: 'circulos-de-palabra',
      name: 'Círculos de Palabra y Transmisión de Saberes',
      description:
        'Conversatorios, mambeaderos abiertos, diálogo intergeneracional y pensamiento del Buen Vivir.',
      iconName: 'MessageCircle',
      sortOrder: 4,
    },
    {
      code: 'CAT_MINGAS_ENCUENTROS',
      slug: 'mingas-y-encuentros',
      name: 'Mingas y Encuentros Comunitarios',
      description:
        'Jornadas de siembra, cuidado del territorio, intercambio de semillas y trabajo colectivo.',
      iconName: 'Users',
      sortOrder: 5,
    },
    {
      code: 'CAT_FERIAS_CINE',
      slug: 'ferias-y-cine-cultural',
      name: 'Ferias Culturales y Cine Documental',
      description:
        'Muestras de cine indígena/territorial, ferias de economía solidaria y encuentros artesanales.',
      iconName: 'Film',
      sortOrder: 6,
    },
  ];

  for (const cat of defaultCulturalCategories) {
    await prisma.culturalEventCategory.upsert({
      where: { code: cat.code },
      update: {
        name: cat.name,
        description: cat.description,
        iconName: cat.iconName,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      create: cat,
    });
  }

  // 11. Catálogo base de Servicios de Limpiezas Espirituales
  const defaultCleansingServices = [
    {
      code: 'LMP_INDIVIDUAL',
      slug: 'limpia-espiritual-individual',
      name: 'Limpia Espiritual y Armonización Individual',
      category: CleansingCategory.individual,
      description:
        'Sesión personal de descarga, armonización energética y palabra de consejo guiada por el Taita seleccionado con plantas tradicionales.',
      preparationNotes:
        'Asistir con ropa cómoda, alimentación liviana el mismo día y evitar alcohol 24 horas antes.',
      durationMinutes: 60,
      modality: CleansingModality.presencial_maloca,
      pricingMode: CleansingPricingMode.por_definir,
      price: 0,
      sortOrder: 1,
    },
    {
      code: 'LMP_PAREJA_FAMILIA',
      slug: 'armonizacion-familiar-pareja',
      name: 'Armonización Familiar o de Pareja',
      category: CleansingCategory.pareja_familia,
      description:
        'Encuentro de armonización para fortalecer el diálogo, la paz y el cuidado mutuo del núcleo familiar con acompañamiento del Taita.',
      preparationNotes: 'Acordar previamente el número de integrantes que asistirán a la sesión.',
      durationMinutes: 90,
      modality: CleansingModality.presencial_maloca,
      pricingMode: CleansingPricingMode.por_definir,
      price: 0,
      sortOrder: 2,
    },
    {
      code: 'LMP_HOGAR_ESPACIO',
      slug: 'limpia-hogar-o-negocio',
      name: 'Limpia y Armonización de Hogar o Espacio de Trabajo',
      category: CleansingCategory.espacio_hogar,
      description:
        'Ritual tradicional de sahumerio, plantas aromáticas y armonización para viviendas, proyectos o lugares de trabajo.',
      preparationNotes: 'Mantener el espacio ordenado y coordinar logística de desplazamiento con el Taita.',
      durationMinutes: 90,
      modality: CleansingModality.domicilio,
      pricingMode: CleansingPricingMode.por_definir,
      price: 0,
      sortOrder: 3,
    },
    {
      code: 'LMP_DISTANCIA',
      slug: 'orientacion-y-armonizacion-a-distancia',
      name: 'Orientación y Armonización a Distancia',
      category: CleansingCategory.distancia,
      description:
        'Acompañamiento virtual de palabra limpia, orientación espiritual y recomendaciones de cuidado tradicional cuando no es posible viajar a la maloca.',
      preparationNotes: 'Contar con un espacio tranquilo, buena conexión y una vela o planta aromática si el Taita lo sugiere.',
      durationMinutes: 45,
      modality: CleansingModality.virtual,
      pricingMode: CleansingPricingMode.aporte_voluntario,
      price: 0,
      sortOrder: 4,
    },
  ];

  for (const srv of defaultCleansingServices) {
    await prisma.spiritualCleansingService.upsert({
      where: { code: srv.code },
      update: {
        name: srv.name,
        category: srv.category,
        description: srv.description,
        preparationNotes: srv.preparationNotes,
        durationMinutes: srv.durationMinutes,
        modality: srv.modality,
        pricingMode: srv.pricingMode,
        sortOrder: srv.sortOrder,
        isActive: true,
        isPublic: true,
      },
      create: srv,
    });
  }

  console.log(
    `Seed completado: ${PERMISSION_DEFINITIONS.length} permisos, ${ROLE_DEFINITIONS.length} roles, categorías culturales, servicios de limpias, servicios adicionales y configuración Suma Kaugsai ("Vivir Bonito").`,
  );
}

main()
  .catch((error) => {
    console.error('Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
