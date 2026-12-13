import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import {
  AddonSubscriptionStatus,
  ApprovalStatus,
  CabinAvailabilityStatus,
  CeremonyServiceCategory,
  CeremonyStatus,
  InventoryMovementType,
  PartnerEntityType,
  PrismaClient,
  ProductStatus,
  ReviewModerationMode,
} from '@prisma/client';
import {
  DEFAULT_CABIN_HOST_CAPABILITIES,
  DEFAULT_STORE_CAPABILITIES,
  ROLE_CODES,
} from '@suma-kaugsai/shared-types';

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || 'SumaDemo2026*';

async function main() {
  console.log('Iniciando carga idempotente de 6 elementos de prueba por cada servicio...');

  const roles = await prisma.role.findMany();
  const roleByCode = new Map(roles.map((r) => [r.code, r]));

  if (!roleByCode.get(ROLE_CODES.STORE_ADMIN) || !roleByCode.get(ROLE_CODES.CABIN_ADMIN)) {
    throw new Error('Faltan roles base. Ejecuta primero `pnpm db:seed`.');
  }

  const passwordHash = await hash(DEMO_PASSWORD, {
    algorithm: 2,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  async function ensureUser(params: {
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    roleCodes: string[];
  }) {
    const user = await prisma.user.upsert({
      where: { email: params.email },
      update: { isActive: true, emailVerified: true, passwordHash },
      create: {
        email: params.email,
        passwordHash,
        isActive: true,
        emailVerified: true,
        profile: {
          create: {
            firstName: params.firstName,
            lastName: params.lastName,
            phone: params.phone,
          },
        },
      },
    });

    for (const rc of params.roleCodes) {
      const role = roleByCode.get(rc);
      if (!role) continue;
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });
    }
    return user;
  }

  // Asegurar usuarios demo dedicados para TODOS los roles del sistema (socialización y pruebas)
  await ensureUser({
    email: 'superadmin.demo@sumakaugsai.org',
    firstName: 'Dirección',
    lastName: 'Suma Kaugsai (Demo)',
    phone: '+57 310 555 0001',
    roleCodes: [ROLE_CODES.SUPER_ADMIN],
  });

  const adminDemoUser = await ensureUser({
    email: 'admin.demo@sumakaugsai.org',
    firstName: 'Coordinación',
    lastName: 'Suma Kaugsai',
    phone: '+57 310 555 0000',
    roleCodes: [ROLE_CODES.ADMIN],
  });

  await ensureUser({
    email: 'colaborador.demo@sumakaugsai.org',
    firstName: 'Camila',
    lastName: 'Colaboradora',
    phone: '+57 310 555 0002',
    roleCodes: [ROLE_CODES.COLLABORATOR],
  });

  await ensureUser({
    email: 'participante.demo@sumakaugsai.org',
    firstName: 'Sofía',
    lastName: 'Participante',
    phone: '+57 310 555 0003',
    roleCodes: [ROLE_CODES.PARTICIPANT],
  });

  // Usuario administrador responsable para aprobaciones y kardex
  const adminUser =
    (await prisma.user.findFirst({
      where: {
        deletedAt: null,
        userRoles: {
          some: { role: { code: { in: [ROLE_CODES.SUPER_ADMIN, ROLE_CODES.ADMIN] } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    })) ?? adminDemoUser;

  // =========================================================================
  // 1. 6 MALOCAS
  // =========================================================================
  const malocasData = [
    {
      slug: 'maloca-suma-kaugsai-sibundoy',
      name: 'Maloca Principal Suma Kaugsai',
      shortDesc: 'Casa ceremonial rodeada de bosque altoandino y chagra medicinal en el Valle de Sibundoy.',
      description:
        'Espacio tradicional construido en madera noble y techo tejido, pensado para el encuentro sereno, la palabra limpia y la armonización comunitaria.',
      location: 'Sibundoy, Putumayo',
      addressDetails: 'Vereda San Pedro, Km 2 vía a Colón (ubicación exacta al confirmar).',
      maxCapacity: 24,
      amenities: 'Zona de fogata central, hamacas cubiertas, baños con agua caliente, comedor de dieta.',
    },
    {
      slug: 'maloca-rio-putumayo-mocoa',
      name: 'Maloca Brisa del Río Mocoa',
      shortDesc: 'Sede de pie de monte amazónico junto a quebrada de aguas cristalinas.',
      description:
        'Maloca circular abierta al sonido del río y la selva húmeda tropical, acondicionada para retiros de fin de semana e integración.',
      location: 'Mocoa, Putumayo',
      addressDetails: 'Vereda Pueblo Viejo, sector Hornoyaco.',
      maxCapacity: 20,
      amenities: 'Sendero a cascada, baños ecológicos, alojamiento en hamaca y cabañas cercanas.',
    },
    {
      slug: 'maloca-chagra-sagrada-santiago',
      name: 'Maloca Chagra Viva de Santiago',
      shortDesc: 'Territorio de encuentro rodeado de plantas aromáticas y medicina tradicional Inga.',
      description:
        'Espacio comunitario familiar enfocado en círculos de palabra, baños de plantas y transmisión de saberes ancestrales.',
      location: 'Santiago, Putumayo',
      addressDetails: 'Sector Las Balsas, a 12 minutos del casco urbano.',
      maxCapacity: 18,
      amenities: 'Huerta medicinal, cocina tradicional, zona de descanso, parqueadero.',
    },
    {
      slug: 'maloca-aguas-termales-colon',
      name: 'Maloca Valle de Aguas Calientes',
      shortDesc: 'Refugio de montaña cerca de fuentes termales naturales en Colón.',
      description:
        'Sede diseñada para jornadas de descanso profundo, silencio y acompañamiento espiritual en clima frío de montaña.',
      location: 'Colón, Putumayo',
      addressDetails: 'Vereda San José de las Cochas, Km 1.5.',
      maxCapacity: 16,
      amenities: 'Chimenea central, cobijas de lana artesanal, cocina saludable, zona verde.',
    },
    {
      slug: 'maloca-sendero-niebla-san-francisco',
      name: 'Maloca Sendero de Niebla',
      shortDesc: 'Espacio íntimo entre bosques de niebla y avistamiento de aves en San Francisco.',
      description:
        'Maloca de formato pequeño para grupos reducidos que buscan acompañamiento cercano y profunda conexión con el bosque.',
      location: 'San Francisco, Putumayo',
      addressDetails: 'Vereda Minchoy, finca El Mirador.',
      maxCapacity: 14,
      amenities: 'Mirador panorámico, comedor comunitario, senderos guiados.',
    },
    {
      slug: 'maloca-piedemonte-villagarzon',
      name: 'Maloca Corazón del Piedemonte',
      shortDesc: 'Encuentro amazónico entre palma canangucha y cantos tradicionales en Villagarzón.',
      description:
        'Amplia estructura tradicional con ventilación natural ideal para encuentros culturales, música tradicional y ceremonias nocturnas.',
      location: 'Villagarzón, Putumayo',
      addressDetails: 'Vereda San Vicente, Km 4 vía al río Guineo.',
      maxCapacity: 28,
      amenities: 'Área cubierta de hamacas, duchas, cocina amazónica, estacionamiento.',
    },
  ];

  const malocas = [];
  for (const m of malocasData) {
    const maloca = await prisma.maloca.upsert({
      where: { slug: m.slug },
      update: { ...m, isActive: true, isPublic: true },
      create: { ...m, isActive: true, isPublic: true },
    });
    malocas.push(maloca);
  }

  // =========================================================================
  // 2. 6 TAITAS PÚBLICOS
  // =========================================================================
  const taitasData = [
    {
      email: 'taita.juan.jacanamijoy@demo.sumakaugsai.org',
      firstName: 'Juan',
      lastName: 'Jacanamijoy',
      publicName: 'Taita Juan Jacanamijoy',
      slug: 'taita-juan-jacanamijoy',
      authorizedBio:
        'Sabedor tradicional del Valle de Sibundoy con más de 25 años acompañando procesos comunitarios de armonización y palabra dulce.',
      trajectory: 'Formado desde su juventud junto a mayores del pueblo Inga en Sibundoy y Mocoa.',
      experience: 'Más de 25 años guiando círculos de sanación, cantos y cuidado comunitario.',
      lineage: 'Tradición Inga del Alto Putumayo',
    },
    {
      email: 'taita.carlos.chasoy@demo.sumakaugsai.org',
      firstName: 'Carlos',
      lastName: 'Chasoy',
      publicName: 'Taita Carlos Chasoy',
      slug: 'taita-carlos-chasoy',
      authorizedBio:
        'Médico tradicional y guardián de chagra comprometido con la preservación de plantas aromáticas y el acompañamiento respetuoso.',
      trajectory: 'Guía espiritual reconocido por su trabajo en integración familiar y música tradicional.',
      experience: '18 años de servicio ceremonial en Putumayo y Nariño.',
      lineage: 'Tradición Kamëntsá Biyá',
    },
    {
      email: 'mama.rosa.tandioy@demo.sumakaugsai.org',
      firstName: 'Rosa',
      lastName: 'Tandioy',
      publicName: 'Mama Rosa Tandioy',
      slug: 'mama-rosa-tandioy',
      authorizedBio:
        'Sabedora, tejedora y guía de círculos de mujeres, baños de plantas y procesos de equilibrio emocional.',
      trajectory: 'Líder cultural dedicada a la enseñanza del tejido tradicional y la botánica andino-amazónica.',
      experience: '20 años en acompañamiento comunitario y medicina de plantas.',
      lineage: 'Tradición Inga de Santiago',
    },
    {
      email: 'taita.miguel.muchavisoy@demo.sumakaugsai.org',
      firstName: 'Miguel',
      lastName: 'Muchavisoy',
      publicName: 'Taita Miguel Muchavisoy',
      slug: 'taita-miguel-muchavisoy',
      authorizedBio:
        'Guía ceremonial enfocado en el canto tradicional, la escucha profunda y el cuidado responsable de cada participante.',
      trajectory: 'Aprendiz y continuador de los saberes de sus abuelos en el piedemonte amazónico.',
      experience: '15 años acompañando retiros y encuentros de silencio.',
      lineage: 'Tradición Kamëntsá del Valle de Sibundoy',
    },
    {
      email: 'taita.luis.tisoy@demo.sumakaugsai.org',
      firstName: 'Luis',
      lastName: 'Tisoy',
      publicName: 'Taita Luis Tisoy',
      slug: 'taita-luis-tisoy',
      authorizedBio:
        'Sabedor del piedemonte amazónico especializado en jornadas de armonización con cantos y plantas de limpieza.',
      trajectory: 'Ha participado en encuentros interculturales de preservación ecológica y saberes vivos.',
      experience: '22 años de acompañamiento espiritual y comunitario.',
      lineage: 'Tradición Inga del Piedemonte',
    },
    {
      email: 'taita.pedro.jansasoy@demo.sumakaugsai.org',
      firstName: 'Pedro',
      lastName: 'Jansasoy',
      publicName: 'Taita Pedro Jansasoy',
      slug: 'taita-pedro-jansasoy',
      authorizedBio:
        'Mayor de palabra serena y guardián de cantos tradicionales, dedicado a la formación ética de nuevas generaciones.',
      trajectory: 'Referente comunitario en la protección del territorio y las fuentes de agua del Putumayo.',
      experience: '30 años de trayectoria en guía espiritual tradicional.',
      lineage: 'Tradición Inga y Cofán de cooperación intercultural',
    },
  ];

  const taitas = [];
  for (const t of taitasData) {
    const user = await ensureUser({
      email: t.email,
      firstName: t.firstName,
      lastName: t.lastName,
      phone: '+57 311 555 1000',
      roleCodes: [ROLE_CODES.TAITA],
    });
    const taita = await prisma.taita.upsert({
      where: { slug: t.slug },
      update: {
        publicName: t.publicName,
        authorizedBio: t.authorizedBio,
        trajectory: t.trajectory,
        experience: t.experience,
        lineage: t.lineage,
        lineageConsent: true,
        isPublic: true,
      },
      create: {
        userId: user.id,
        publicName: t.publicName,
        slug: t.slug,
        authorizedBio: t.authorizedBio,
        trajectory: t.trajectory,
        experience: t.experience,
        lineage: t.lineage,
        lineageConsent: true,
        isPublic: true,
      },
    });
    taitas.push(taita);
  }

  // =========================================================================
  // 3. 6 CEREMONIAS PUBLICADAS (FECHAS FUTURAS + SERVICIOS + TAITAS)
  // =========================================================================
  const serviceCatalog = await prisma.serviceCatalog.findMany();
  const catalogByCode = new Map(serviceCatalog.map((s) => [s.code, s]));

  const now = new Date();
  const addDays = (days: number, hour = 19) => {
    const d = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    d.setHours(hour, 0, 0, 0);
    return d;
  };

  const ceremoniesData = [
    {
      slug: 'ceremonia-luna-llena-sibundoy',
      title: 'Ceremonia de Luna Llena y Palabra Dulce',
      summary: 'Encuentro nocturno de armonización, cantos tradicionales y desayuno comunitario de cierre.',
      description:
        'Jornada guiada en la Maloca Principal de Sibundoy con acompañamiento respetuoso, preparación previa y espacio de integración al amanecer.',
      daysFromNow: 7,
      durationHours: 14,
      price: 260000,
      maxCapacity: 20,
      isFeatured: true,
      malocaIdx: 0,
      taitaIdx: 0,
    },
    {
      slug: 'encuentro-armonizacion-rio-mocoa',
      title: 'Encuentro de Armonización en el Piedemonte',
      summary: 'Retiro de fin de semana junto al río Mocoa con baño de plantas y círculo de palabra.',
      description:
        'Espacio rodeado de selva húmeda para renovar la energía, escuchar el canto del agua y compartir saberes ancestrales con grupos cuidados.',
      daysFromNow: 14,
      durationHours: 24,
      price: 340000,
      maxCapacity: 18,
      isFeatured: true,
      malocaIdx: 1,
      taitaIdx: 1,
    },
    {
      slug: 'circulo-plantas-santiago',
      title: 'Círculo de Plantas Aromáticas y Sanación',
      summary: 'Jornada de limpieza con plantas de la chagra, tejido de palabra y acompañamiento femenino.',
      description:
        'Encuentro guiado por sabedoras y mayores en Santiago enfocado en equilibrio emocional, gratitud y fortalecimiento comunitario.',
      daysFromNow: 21,
      durationHours: 12,
      price: 220000,
      maxCapacity: 16,
      isFeatured: true,
      malocaIdx: 2,
      taitaIdx: 2,
    },
    {
      slug: 'retiro-silencio-aguas-calientes-colon',
      title: 'Retiro de Silencio y Descanso en Montaña',
      summary: 'Dos días de recogimiento, alimentación consciente y acompañamiento tradicional en Colón.',
      description:
        'Pensado para quienes buscan pausa profunda, cuidado en dieta tradicional y espacio cálido de integración.',
      daysFromNow: 28,
      durationHours: 36,
      price: 420000,
      maxCapacity: 14,
      isFeatured: false,
      malocaIdx: 3,
      taitaIdx: 3,
    },
    {
      slug: 'ceremonia-bosque-niebla-san-francisco',
      title: 'Encuentro del Bosque de Niebla',
      summary: 'Ceremonia íntima de cupo reducido con caminata ecológica de cierre.',
      description:
        'Experiencia cercana en San Francisco con enfoque en contemplación, respeto al territorio y escucha serena.',
      daysFromNow: 35,
      durationHours: 16,
      price: 290000,
      maxCapacity: 12,
      isFeatured: false,
      malocaIdx: 4,
      taitaIdx: 4,
    },
    {
      slug: 'ceremonia-cantos-ancestrales-villagarzon',
      title: 'Noche de Cantos Ancestrales y Gratitud',
      summary: 'Encuentro comunitario de música tradicional, palabra limpia y compartir fraterno.',
      description:
        'Celebración nocturna en el piedemonte de Villagarzón guiada por mayores de amplia trayectoria.',
      daysFromNow: 42,
      durationHours: 14,
      price: 250000,
      maxCapacity: 24,
      isFeatured: false,
      malocaIdx: 5,
      taitaIdx: 5,
    },
  ];

  for (const c of ceremoniesData) {
    const startAt = addDays(c.daysFromNow, 19);
    const endAt = new Date(startAt.getTime() + c.durationHours * 60 * 60 * 1000);
    const maloca = malocas[c.malocaIdx];
    const taita = taitas[c.taitaIdx];

    const ceremony = await prisma.ceremony.upsert({
      where: { slug: c.slug },
      update: {
        title: c.title,
        summary: c.summary,
        description: c.description,
        startAt,
        endAt,
        durationHours: c.durationHours,
        location: maloca.location,
        locationDetails: maloca.addressDetails,
        malocaId: maloca.id,
        maxCapacity: c.maxCapacity,
        price: c.price,
        status: CeremonyStatus.publicada,
        isFeatured: c.isFeatured,
        allowPartialPayment: true,
        minDepositPercent: 50,
        bookingOpenAt: addDays(-5, 8),
        bookingCloseAt: addDays(c.daysFromNow - 1, 18),
      },
      create: {
        slug: c.slug,
        title: c.title,
        summary: c.summary,
        description: c.description,
        startAt,
        endAt,
        durationHours: c.durationHours,
        location: maloca.location,
        locationDetails: maloca.addressDetails,
        malocaId: maloca.id,
        maxCapacity: c.maxCapacity,
        price: c.price,
        currency: 'COP',
        requirements: 'Completar el tamizaje confidencial de salud y seguir las pautas de dieta previa.',
        preparationInfo:
          'Mantener alimentación liviana 3 días antes, evitar alcohol y traer ropa abrigada cómoda.',
        conditions: 'La reserva se confirma tras validación y pago verificado en Suma Kaugsai.',
        bookingOpenAt: addDays(-5, 8),
        bookingCloseAt: addDays(c.daysFromNow - 1, 18),
        allowPartialPayment: true,
        minDepositPercent: 50,
        status: CeremonyStatus.publicada,
        isFeatured: c.isFeatured,
      },
    });

    await prisma.ceremonyTaita.upsert({
      where: { ceremonyId_taitaId: { ceremonyId: ceremony.id, taitaId: taita.id } },
      update: { isLead: true },
      create: { ceremonyId: ceremony.id, taitaId: taita.id, isLead: true },
    });

    const existingCeremonyServices = await prisma.ceremonyService.count({
      where: { ceremonyId: ceremony.id },
    });
    if (existingCeremonyServices === 0) {
      const hamaca = catalogByCode.get('SRV_HAMACA_MALOCA');
      const dieta = catalogByCode.get('SRV_ALIMENTACION_DIETA');
      const bano = catalogByCode.get('SRV_BANO_PLANTAS');
      await prisma.ceremonyService.createMany({
        data: [
          {
            ceremonyId: ceremony.id,
            catalogId: hamaca?.id ?? null,
            name: hamaca?.name ?? 'Espacio de hamaca en Maloca',
            category: CeremonyServiceCategory.hospedaje,
            description: 'Incluido con tu inscripción.',
            price: 0,
            isIncluded: true,
            isRequired: false,
            sortOrder: 1,
          },
          {
            ceremonyId: ceremony.id,
            catalogId: dieta?.id ?? null,
            name: dieta?.name ?? 'Alimentación consciente (dieta ceremonial)',
            category: CeremonyServiceCategory.alimentacion,
            description: 'Comidas acordes a la dieta tradicional.',
            price: 55000,
            isIncluded: false,
            isRequired: false,
            sortOrder: 2,
          },
          {
            ceremonyId: ceremony.id,
            catalogId: bano?.id ?? null,
            name: bano?.name ?? 'Baño de plantas y armonización',
            category: CeremonyServiceCategory.acompanamiento,
            description: 'Limpieza con plantas aromáticas de la región.',
            price: 70000,
            isIncluded: false,
            isRequired: false,
            sortOrder: 3,
          },
        ],
      });
    }
  }

  // =========================================================================
  // 4. 6 ENTIDADES ANFITRIONAS Y 6 CABAÑAS DE PRUEBA
  // =========================================================================
  const addons = await prisma.marketplaceAddon.findMany();
  const addonByFeature = new Map(addons.map((a) => [a.featureKey, a]));

  const cabinHostsData = [
    {
      email: 'cabanas.bosqueniebla@demo.sumakaugsai.org',
      firstName: 'Lucía',
      lastName: 'Chindoy',
      slug: 'refugio-bosque-de-niebla',
      name: 'Refugio Bosque de Niebla',
      shortDesc: 'Alojamientos ecológicos familiares rodeados de naturaleza en el Valle de Sibundoy.',
      culturalFocus: 'Hospitalidad campesina e indígena respetuosa del agua y la flora nativa.',
      city: 'Sibundoy',
      department: 'Putumayo',
      contactEmail: 'contacto@bosqueniebla.demo',
      contactPhone: '+57 312 400 1101',
      contactWhatsapp: '+57 312 400 1101',
      exactAddress: 'Vereda San Pedro, Km 3.2 finca La Esperanza',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: true,
      showContactPublicly: true,
      showAddressPublicly: false,
      commissionPercent: 10,
      useGlobalCommission: false,
    },
    {
      email: 'cabanas.miradorhorno@demo.sumakaugsai.org',
      firstName: 'Andrés',
      lastName: 'Patiño',
      slug: 'cabanas-mirador-hornoyaco',
      name: 'Cabañas Mirador de Hornoyaco',
      shortDesc: 'Estancias tranquilas en el piedemonte amazónico con acceso a senderos y cascadas.',
      culturalFocus: 'Turismo de naturaleza comunitario y conservación de aves del Putumayo.',
      city: 'Mocoa',
      department: 'Putumayo',
      contactEmail: 'reservas@hornoyaco.demo',
      contactPhone: '+57 312 400 1102',
      contactWhatsapp: '+57 312 400 1102',
      exactAddress: 'Vereda Pueblo Viejo, Km 5 vía a Fin del Mundo',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: true,
      showContactPublicly: false,
      showAddressPublicly: false,
      commissionPercent: 12,
      useGlobalCommission: true,
    },
    {
      email: 'cabanas.termalescolon@demo.sumakaugsai.org',
      firstName: 'Elena',
      lastName: 'Mutumbajoy',
      slug: 'posada-aguas-de-colon',
      name: 'Posada Aguas de Colón',
      shortDesc: 'Cabañas de madera cálida a pocos minutos de los termales naturales de Colón.',
      culturalFocus: 'Bienestar de montaña y gastronomía tradicional del Alto Putumayo.',
      city: 'Colón',
      department: 'Putumayo',
      contactEmail: 'hola@aguasdecolon.demo',
      contactPhone: '+57 312 400 1103',
      contactWhatsapp: '+57 312 400 1103',
      exactAddress: 'Vereda Las Cochas, callejón Los Sauces # 14',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      commissionPercent: 12,
      useGlobalCommission: true,
    },
    {
      email: 'cabanas.chagrasantiago@demo.sumakaugsai.org',
      firstName: 'Mateo',
      lastName: 'Agreda',
      slug: 'finca-chagra-santiago',
      name: 'Finca Chagra del Amanecer',
      shortDesc: 'Espacios rurales con huerta orgánica y vista abierta al valle.',
      culturalFocus: 'Agroturismo ancestral y cocina de fogón de leña.',
      city: 'Santiago',
      department: 'Putumayo',
      contactEmail: 'finca@chagraamanecer.demo',
      contactPhone: '+57 312 400 1104',
      contactWhatsapp: '+57 312 400 1104',
      exactAddress: 'Vereda Balsayaco, Km 1.8',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      commissionPercent: 12,
      useGlobalCommission: true,
    },
    {
      email: 'cabanas.sanfrancisco@demo.sumakaugsai.org',
      firstName: 'Sofía',
      lastName: 'Jojoa',
      slug: 'ecohotel-nubes-san-francisco',
      name: 'Eco-Cabañas Entre Nubes',
      shortDesc: 'Cabañas panorámicas para descanso silencioso y contemplación del bosque.',
      culturalFocus: 'Arquitectura en madera local y respeto por las reservas hídricas.',
      city: 'San Francisco',
      department: 'Putumayo',
      contactEmail: 'contacto@entrenubes.demo',
      contactPhone: '+57 312 400 1105',
      contactWhatsapp: '+57 312 400 1105',
      exactAddress: 'Vereda Minchoy, Km 2.4',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: true,
      showContactPublicly: false,
      showAddressPublicly: false,
      commissionPercent: 11,
      useGlobalCommission: false,
    },
    {
      email: 'cabanas.pendiente@demo.sumakaugsai.org',
      firstName: 'Diego',
      lastName: 'Narváez',
      slug: 'cabanas-sendero-guineo',
      name: 'Cabañas Sendero del Guineo (Pendiente)',
      shortDesc: 'Proyecto ecoturístico familiar en proceso de validación cultural por Suma Kaugsai.',
      culturalFocus: 'Conservación de corredor biológico del río Guineo.',
      city: 'Villagarzón',
      department: 'Putumayo',
      contactEmail: 'guineo@senderos.demo',
      contactPhone: '+57 312 400 1106',
      contactWhatsapp: '+57 312 400 1106',
      exactAddress: 'Vereda San Vicente, Km 6',
      approvalStatus: ApprovalStatus.pendiente_revision,
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      commissionPercent: 12,
      useGlobalCommission: true,
    },
  ];

  const cabinHosts = [];
  for (const h of cabinHostsData) {
    const user = await ensureUser({
      email: h.email,
      firstName: h.firstName,
      lastName: h.lastName,
      phone: h.contactPhone,
      roleCodes: [ROLE_CODES.CABIN_ADMIN],
    });
    const host = await prisma.cabinHost.upsert({
      where: { slug: h.slug },
      update: {
        name: h.name,
        shortDesc: h.shortDesc,
        culturalFocus: h.culturalFocus,
        city: h.city,
        department: h.department,
        contactEmail: h.contactEmail,
        contactPhone: h.contactPhone,
        contactWhatsapp: h.contactWhatsapp,
        exactAddress: h.exactAddress,
        approvalStatus: h.approvalStatus,
        approvedById: h.approvalStatus === ApprovalStatus.aprobada ? adminUser.id : null,
        approvedAt: h.approvalStatus === ApprovalStatus.aprobada ? new Date() : null,
        showBrandPublicly: h.showBrandPublicly,
        showContactPublicly: h.showContactPublicly,
        showAddressPublicly: h.showAddressPublicly,
        useGlobalCommission: h.useGlobalCommission,
        commissionPercent: h.commissionPercent,
        fixedFeeAmount: 0,
        capabilities: DEFAULT_CABIN_HOST_CAPABILITIES as unknown as Record<string, boolean>,
        isActive: true,
      },
      create: {
        userId: user.id,
        slug: h.slug,
        name: h.name,
        shortDesc: h.shortDesc,
        culturalFocus: h.culturalFocus,
        city: h.city,
        department: h.department,
        contactEmail: h.contactEmail,
        contactPhone: h.contactPhone,
        contactWhatsapp: h.contactWhatsapp,
        exactAddress: h.exactAddress,
        checkInTime: '15:00',
        checkOutTime: '12:00',
        approvalStatus: h.approvalStatus,
        approvedById: h.approvalStatus === ApprovalStatus.aprobada ? adminUser.id : null,
        approvedAt: h.approvalStatus === ApprovalStatus.aprobada ? new Date() : null,
        showBrandPublicly: h.showBrandPublicly,
        showContactPublicly: h.showContactPublicly,
        showAddressPublicly: h.showAddressPublicly,
        useGlobalCommission: h.useGlobalCommission,
        commissionPercent: h.commissionPercent,
        fixedFeeAmount: 0,
        capabilities: DEFAULT_CABIN_HOST_CAPABILITIES as unknown as Record<string, boolean>,
        isActive: true,
      },
    });
    cabinHosts.push(host);
  }

  // Suscripción de servicio mensual demo para la primera entidad anfitriona
  const directContactAddon = addonByFeature.get('SHOW_DIRECT_CONTACT');
  const brandAddon = addonByFeature.get('SHOW_BRAND_STOREFRONT');
  if (directContactAddon && cabinHosts[0]) {
    const exists = await prisma.entityAddonSubscription.findFirst({
      where: { cabinHostId: cabinHosts[0].id, addonId: directContactAddon.id },
    });
    if (!exists) {
      await prisma.entityAddonSubscription.create({
        data: {
          addonId: directContactAddon.id,
          entityType: PartnerEntityType.cabana_host,
          cabinHostId: cabinHosts[0].id,
          status: AddonSubscriptionStatus.activo,
          useGlobalPrice: true,
          approvedById: adminUser.id,
          startsAt: new Date(),
        },
      });
    }
  }

  const cabinsData = [
    {
      hostIdx: 0,
      slug: 'cabana-colibri-del-bosque',
      name: 'Cabaña Colibrí del Bosque',
      city: 'Sibundoy',
      department: 'Putumayo',
      approxLocation: 'A 10 minutos del parque central de Sibundoy',
      exactAddress: 'Vereda San Pedro Km 3.2, cabaña #1',
      arrivalInstructions: 'Portón de madera con tallado de colibrí frente a la quebrada.',
      shortDesc: 'Cabaña en madera nativa con balcón hacia el bosque de niebla y chimenea.',
      description:
        'Ideal para parejas o descanso post-ceremonia. Cuenta con cama doble confortable, chimenea, agua caliente y ventanales hacia los jardines de plantas medicinales.',
      maxGuests: 2,
      bedrooms: 1,
      beds: 1,
      bathrooms: 1,
      pricePerNight: 190000,
      exposeHostPhone: true,
      exposeHostAddress: false,
      ratingAvg: 4.9,
      ratingCount: 12,
    },
    {
      hostIdx: 0,
      slug: 'cabana-nido-de-montana',
      name: 'Cabaña Familiar Nido de Montaña',
      city: 'Sibundoy',
      department: 'Putumayo',
      approxLocation: 'Sector rural tranquilo cerca de senderos ecológicos',
      exactAddress: 'Vereda San Pedro Km 3.2, cabaña #2',
      arrivalInstructions: 'Ingreso por camino empedrado a mano izquierda.',
      shortDesc: 'Amplia cabaña familiar con cocina equipada, fogata y vista al valle.',
      description:
        'Pensada para familias o pequeños grupos de retiro. Dos habitaciones cálidas, comedor de madera artesanal y terraza privada para contemplar el amanecer.',
      maxGuests: 5,
      bedrooms: 2,
      beds: 3,
      bathrooms: 2,
      pricePerNight: 310000,
      exposeHostPhone: false,
      exposeHostAddress: false,
      ratingAvg: 4.8,
      ratingCount: 9,
    },
    {
      hostIdx: 1,
      slug: 'cabana-brisa-hornoyaco',
      name: 'Cabaña Brisa de Hornoyaco',
      city: 'Mocoa',
      department: 'Putumayo',
      approxLocation: 'Piedemonte amazónico, ruta ecológica a cascadas',
      exactAddress: 'Vereda Pueblo Viejo, finca Mirador cabaña A',
      arrivalInstructions: 'Se coordina acompañamiento desde el puente de Pueblo Viejo.',
      shortDesc: 'Alojamiento elevado rodeado de selva húmeda y sonido de río.',
      description:
        'Construida con maderas sostenibles de la región, cuenta con corredor en hamacas, mosquiteros y desayuno típico opcional con frutas amazónicas.',
      maxGuests: 3,
      bedrooms: 1,
      beds: 2,
      bathrooms: 1,
      pricePerNight: 215000,
      exposeHostPhone: false,
      exposeHostAddress: false,
      ratingAvg: 4.9,
      ratingCount: 15,
    },
    {
      hostIdx: 2,
      slug: 'cabana-sauces-termales-colon',
      name: 'Cabaña Los Sauces de Colón',
      city: 'Colón',
      department: 'Putumayo',
      approxLocation: 'A 8 minutos de los termales naturales de Colón',
      exactAddress: 'Vereda Las Cochas, callejón Los Sauces # 14',
      arrivalInstructions: 'Casa de madera techo verde junto al vivero.',
      shortDesc: 'Refugio acogedor de clima frío con chimenea y ropa de cama tejida.',
      description:
        'Un lugar sereno para descansar después de visitar las aguas termales o asistir a encuentros en el valle. Ambiente silencioso y atención familiar.',
      maxGuests: 4,
      bedrooms: 2,
      beds: 2,
      bathrooms: 1,
      pricePerNight: 240000,
      exposeHostPhone: false,
      exposeHostAddress: false,
      ratingAvg: 4.7,
      ratingCount: 7,
    },
    {
      hostIdx: 3,
      slug: 'cabana-chagra-del-amanecer',
      name: 'Cabaña Chagra del Amanecer',
      city: 'Santiago',
      department: 'Putumayo',
      approxLocation: 'Zona rural de huertas medicinales en Santiago',
      exactAddress: 'Vereda Balsayaco Km 1.8, casa #3',
      arrivalInstructions: 'Frente a la entrada del sendero de plantas aromáticas.',
      shortDesc: 'Cabaña rústica con terraza hacia la chagra y desayuno campesino opcional.',
      description:
        'Conecta con la vida cotidiana del campo putumayense, rodeado de hierbas aromáticas, cantos de aves y atardeceres despejados.',
      maxGuests: 4,
      bedrooms: 1,
      beds: 2,
      bathrooms: 1,
      pricePerNight: 175000,
      exposeHostPhone: false,
      exposeHostAddress: false,
      ratingAvg: 4.8,
      ratingCount: 6,
    },
    {
      hostIdx: 4,
      slug: 'cabana-mirador-entre-nubes',
      name: 'Cabaña Mirador Entre Nubes',
      city: 'San Francisco',
      department: 'Putumayo',
      approxLocation: 'Parte alta de San Francisco con vista panorámica',
      exactAddress: 'Vereda Minchoy Km 2.4, lote El Mirador',
      arrivalInstructions: 'Subir 600 m desde la escuela rural de Minchoy.',
      shortDesc: 'Suite ecológica de montaña ideal para retiros de escritura y descanso.',
      description:
        'Ventanal panorámico sobre el valle, ducha con agua caliente, escritorio de madera y zona de fogata privada.',
      maxGuests: 2,
      bedrooms: 1,
      beds: 1,
      bathrooms: 1,
      pricePerNight: 260000,
      exposeHostPhone: false,
      exposeHostAddress: false,
      ratingAvg: 5.0,
      ratingCount: 8,
    },
  ];

  for (const cb of cabinsData) {
    const host = cabinHosts[cb.hostIdx];
    const cabin = await prisma.cabin.upsert({
      where: { slug: cb.slug },
      update: {
        hostId: host.id,
        name: cb.name,
        city: cb.city,
        department: cb.department,
        approxLocation: cb.approxLocation,
        exactAddress: cb.exactAddress,
        arrivalInstructions: cb.arrivalInstructions,
        shortDesc: cb.shortDesc,
        description: cb.description,
        maxGuests: cb.maxGuests,
        bedrooms: cb.bedrooms,
        beds: cb.beds,
        bathrooms: cb.bathrooms,
        pricePerNight: cb.pricePerNight,
        availabilityStatus: CabinAvailabilityStatus.disponible,
        exposeHostPhone: cb.exposeHostPhone,
        exposeHostAddress: cb.exposeHostAddress,
        ratingAvg: cb.ratingAvg,
        ratingCount: cb.ratingCount,
        isPublic: true,
      },
      create: {
        hostId: host.id,
        slug: cb.slug,
        name: cb.name,
        city: cb.city,
        department: cb.department,
        approxLocation: cb.approxLocation,
        exactAddress: cb.exactAddress,
        arrivalInstructions: cb.arrivalInstructions,
        shortDesc: cb.shortDesc,
        description: cb.description,
        maxGuests: cb.maxGuests,
        bedrooms: cb.bedrooms,
        beds: cb.beds,
        bathrooms: cb.bathrooms,
        pricePerNight: cb.pricePerNight,
        currency: 'COP',
        availabilityStatus: CabinAvailabilityStatus.disponible,
        reviewModerationMode: ReviewModerationMode.heredar_global,
        exposeHostPhone: cb.exposeHostPhone,
        exposeHostAddress: cb.exposeHostAddress,
        ratingAvg: cb.ratingAvg,
        ratingCount: cb.ratingCount,
        isPublic: true,
      },
    });

    const existingCabinServices = await prisma.cabinService.count({ where: { cabinId: cabin.id } });
    if (existingCabinServices === 0) {
      const wifi = catalogByCode.get('SRV_WIFI_CABANA');
      const agua = catalogByCode.get('SRV_AGUA_CALIENTE');
      const fogata = catalogByCode.get('SRV_FOGATA_NATURALEZA');
      const desayuno = catalogByCode.get('SRV_DESAYUNO_ARTESANAL');
      await prisma.cabinService.createMany({
        data: [
          {
            cabinId: cabin.id,
            catalogId: wifi?.id ?? null,
            name: wifi?.name ?? 'Wi-Fi de alta velocidad',
            category: CeremonyServiceCategory.comodidades,
            price: 0,
            isIncluded: true,
            sortOrder: 1,
          },
          {
            cabinId: cabin.id,
            catalogId: agua?.id ?? null,
            name: agua?.name ?? 'Ducha con agua caliente',
            category: CeremonyServiceCategory.comodidades,
            price: 0,
            isIncluded: true,
            sortOrder: 2,
          },
          {
            cabinId: cabin.id,
            catalogId: fogata?.id ?? null,
            name: fogata?.name ?? 'Zona de fogata y sendero ecológico',
            category: CeremonyServiceCategory.naturaleza,
            price: 0,
            isIncluded: true,
            sortOrder: 3,
          },
          {
            cabinId: cabin.id,
            catalogId: desayuno?.id ?? null,
            name: desayuno?.name ?? 'Desayuno artesanal local',
            category: CeremonyServiceCategory.alimentacion,
            description: 'Preparado cada mañana con ingredientes frescos de la vereda.',
            price: 28000,
            isIncluded: false,
            sortOrder: 4,
          },
        ],
      });
    }
  }

  // =========================================================================
  // 5. 6 TIENDAS ARTESANALES (OFICIAL + 5 TIENDAS ALIADAS)
  // =========================================================================
  const officialStore = await prisma.store.upsert({
    where: { slug: 'suma-kaugsai-oficial' },
    update: {
      isOfficial: true,
      approvalStatus: ApprovalStatus.aprobada,
      isActive: true,
      showBrandPublicly: true,
      showContactPublicly: true,
      showAddressPublicly: true,
    },
    create: {
      userId: adminUser.id,
      slug: 'suma-kaugsai-oficial',
      name: 'Tienda Oficial Suma Kaugsai',
      shortDesc: 'Artesanías, libros y elementos tradicionales curados por la Maloca Suma Kaugsai.',
      culturalFocus:
        'Preservación y difusión de saberes ancestrales, artesanías y cultura viva del Putumayo.',
      city: 'Sibundoy',
      department: 'Putumayo',
      address: 'Vereda San Pedro, Maloca Principal Suma Kaugsai',
      contactEmail: 'tienda@sumakaugsai.org',
      contactPhone: '+57 300 000 0000',
      contactWhatsapp: '+57 300 000 0000',
      isOfficial: true,
      approvalStatus: ApprovalStatus.aprobada,
      approvedById: adminUser.id,
      approvedAt: new Date(),
      useGlobalCommission: false,
      commissionPercent: 0,
      fixedFeeAmount: 0,
      showBrandPublicly: true,
      showContactPublicly: true,
      showAddressPublicly: true,
      allowsNationalShipping: true,
      allowsLocalPickup: true,
      defaultShippingFee: 18000,
      capabilities: DEFAULT_STORE_CAPABILITIES as unknown as Record<string, boolean>,
      isActive: true,
    },
  });

  const partnerStoresData = [
    {
      email: 'tienda.tejedoras@demo.sumakaugsai.org',
      firstName: 'Carmenza',
      lastName: 'Chindoy',
      slug: 'taller-tejedoras-kamentsa',
      name: 'Taller Tejedoras del Valle',
      shortDesc: 'Chumbes, manillas en chaquira y tejidos simbólicos elaborados a mano.',
      culturalFocus: 'Arte textil tradicional Kamëntsá e Inga con iconografía de la naturaleza.',
      city: 'Sibundoy',
      department: 'Putumayo',
      address: 'Carrera 16 # 14-28, Barrio Oriental, Sibundoy',
      contactEmail: 'tejedoras@valledelsibundoy.demo',
      contactPhone: '+57 314 555 2101',
      contactWhatsapp: '+57 314 555 2101',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: true,
      showContactPublicly: true,
      showAddressPublicly: true,
      useGlobalCommission: false,
      commissionPercent: 8,
      allowsLocalPickup: true,
      defaultShippingFee: 16000,
    },
    {
      email: 'tienda.talla@demo.sumakaugsai.org',
      firstName: 'Humberto',
      lastName: 'Juajibioy',
      slug: 'arte-madera-sibundoy',
      name: 'Taller Talla y Madera Viva',
      shortDesc: 'Máscaras ceremoniales, bastones e instrumentos tallados en madera sostenible.',
      culturalFocus: 'Oficio ancestral de talla en madera del Alto Putumayo.',
      city: 'Colón',
      department: 'Putumayo',
      address: 'Calle 8 # 4-15, Colón',
      contactEmail: 'madera@tallaviva.demo',
      contactPhone: '+57 314 555 2102',
      contactWhatsapp: '+57 314 555 2102',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: true,
      showContactPublicly: false,
      showAddressPublicly: false,
      useGlobalCommission: true,
      commissionPercent: 10,
      allowsLocalPickup: false,
      defaultShippingFee: 20000,
    },
    {
      email: 'tienda.botanica@demo.sumakaugsai.org',
      firstName: 'Marisol',
      lastName: 'Becerra',
      slug: 'botanica-piedemonte-amazonico',
      name: 'Botánica del Piedemonte',
      shortDesc: 'Infusiones, aceites esenciales, sahumerios y preparaciones herbales locales.',
      culturalFocus: 'Saberes campesinos y amazónicos en cultivo agroecológico de plantas aromáticas.',
      city: 'Mocoa',
      department: 'Putumayo',
      address: 'Vereda San Antonio, finca La Aromática',
      contactEmail: 'botanica@piedemonte.demo',
      contactPhone: '+57 314 555 2103',
      contactWhatsapp: '+57 314 555 2103',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      useGlobalCommission: true,
      commissionPercent: 10,
      allowsLocalPickup: false,
      defaultShippingFee: 18000,
    },
    {
      email: 'tienda.editorial@demo.sumakaugsai.org',
      firstName: 'Gabriel',
      lastName: 'Quinchoa',
      slug: 'editorial-memoria-andina',
      name: 'Editorial Memoria Andino-Amazónica',
      shortDesc: 'Publicaciones independientes sobre historia oral, lenguas nativas y botánica.',
      culturalFocus: 'Divulgación literaria y documental de los pueblos originarios del sur de Colombia.',
      city: 'Pasto',
      department: 'Nariño',
      address: 'Calle 19 # 25-40, Pasto',
      contactEmail: 'libros@memoriaandina.demo',
      contactPhone: '+57 314 555 2104',
      contactWhatsapp: '+57 314 555 2104',
      approvalStatus: ApprovalStatus.aprobada,
      showBrandPublicly: true,
      showContactPublicly: false,
      showAddressPublicly: false,
      useGlobalCommission: false,
      commissionPercent: 9,
      allowsLocalPickup: true,
      defaultShippingFee: 14000,
    },
    {
      email: 'tienda.pendiente@demo.sumakaugsai.org',
      firstName: 'Valeria',
      lastName: 'Mueses',
      slug: 'ceramica-tierra-viva-pendiente',
      name: 'Cerámica Tierra Viva (Pendiente)',
      shortDesc: 'Vasijas y sahumadores moldeados en barro local, en revisión de identidad cultural.',
      culturalFocus: 'Alfarería tradicional inspirada en petroglifos andinos.',
      city: 'Santiago',
      department: 'Putumayo',
      address: 'Calle Principal # 6-12, Santiago',
      contactEmail: 'ceramica@tierraviva.demo',
      contactPhone: '+57 314 555 2105',
      contactWhatsapp: '+57 314 555 2105',
      approvalStatus: ApprovalStatus.pendiente_revision,
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      useGlobalCommission: true,
      commissionPercent: 10,
      allowsLocalPickup: false,
      defaultShippingFee: 18000,
    },
  ];

  const approvedStores = [officialStore];
  for (const s of partnerStoresData) {
    const user = await ensureUser({
      email: s.email,
      firstName: s.firstName,
      lastName: s.lastName,
      phone: s.contactPhone,
      roleCodes: [ROLE_CODES.STORE_ADMIN],
    });
    const store = await prisma.store.upsert({
      where: { slug: s.slug },
      update: {
        name: s.name,
        shortDesc: s.shortDesc,
        culturalFocus: s.culturalFocus,
        city: s.city,
        department: s.department,
        address: s.address,
        contactEmail: s.contactEmail,
        contactPhone: s.contactPhone,
        contactWhatsapp: s.contactWhatsapp,
        approvalStatus: s.approvalStatus,
        approvedById: s.approvalStatus === ApprovalStatus.aprobada ? adminUser.id : null,
        approvedAt: s.approvalStatus === ApprovalStatus.aprobada ? new Date() : null,
        useGlobalCommission: s.useGlobalCommission,
        commissionPercent: s.commissionPercent,
        fixedFeeAmount: 0,
        showBrandPublicly: s.showBrandPublicly,
        showContactPublicly: s.showContactPublicly,
        showAddressPublicly: s.showAddressPublicly,
        allowsNationalShipping: true,
        allowsLocalPickup: s.allowsLocalPickup,
        defaultShippingFee: s.defaultShippingFee,
        capabilities: DEFAULT_STORE_CAPABILITIES as unknown as Record<string, boolean>,
        isActive: true,
      },
      create: {
        userId: user.id,
        slug: s.slug,
        name: s.name,
        shortDesc: s.shortDesc,
        culturalFocus: s.culturalFocus,
        city: s.city,
        department: s.department,
        address: s.address,
        contactEmail: s.contactEmail,
        contactPhone: s.contactPhone,
        contactWhatsapp: s.contactWhatsapp,
        approvalStatus: s.approvalStatus,
        approvedById: s.approvalStatus === ApprovalStatus.aprobada ? adminUser.id : null,
        approvedAt: s.approvalStatus === ApprovalStatus.aprobada ? new Date() : null,
        useGlobalCommission: s.useGlobalCommission,
        commissionPercent: s.commissionPercent,
        fixedFeeAmount: 0,
        showBrandPublicly: s.showBrandPublicly,
        showContactPublicly: s.showContactPublicly,
        showAddressPublicly: s.showAddressPublicly,
        allowsNationalShipping: true,
        allowsLocalPickup: s.allowsLocalPickup,
        defaultShippingFee: s.defaultShippingFee,
        capabilities: DEFAULT_STORE_CAPABILITIES as unknown as Record<string, boolean>,
        isActive: true,
      },
    });
    if (s.approvalStatus === ApprovalStatus.aprobada) {
      approvedStores.push(store);
    }

    if (s.showBrandPublicly && brandAddon) {
      const exists = await prisma.entityAddonSubscription.findFirst({
        where: { storeId: store.id, addonId: brandAddon.id },
      });
      if (!exists) {
        await prisma.entityAddonSubscription.create({
          data: {
            addonId: brandAddon.id,
            entityType: PartnerEntityType.tienda,
            storeId: store.id,
            status: AddonSubscriptionStatus.activo,
            useGlobalPrice: true,
            approvedById: adminUser.id,
            startsAt: new Date(),
          },
        });
      }
    }
  }

  // =========================================================================
  // 6. 6 PRODUCTOS POR CADA CATEGORÍA DE LA TIENDA (5 CATEGORÍAS × 6 = 30)
  // =========================================================================
  const categories = await prisma.category.findMany({ where: { deletedAt: null } });
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  const productsByCategory: Record<
    string,
    Array<{
      sku: string;
      slug: string;
      name: string;
      shortDesc: string;
      description: string;
      price: number;
      promoPrice?: number;
      stock: number;
      storeIdx: number;
      isFeatured?: boolean;
      exposeStoreName?: boolean;
      exposeStorePhone?: boolean;
    }>
  > = {
    artesanias: [
      {
        sku: 'ART-CHUMBE-001',
        slug: 'chumbe-tradicional-sol-sibundoy',
        name: 'Chumbe Tradicional Sol de Sibundoy',
        shortDesc: 'Faja tejida en telar de cintura con simbología ancestral del sol y la montaña.',
        description:
          'Elaborado a mano por maestras tejedoras del Valle de Sibundoy en hilo de algodón mercerizado. Cada figura relata la armonía entre el territorio y la familia.',
        price: 145000,
        promoPrice: 129000,
        stock: 14,
        storeIdx: 1,
        isFeatured: true,
      },
      {
        sku: 'ART-MANILLA-002',
        slug: 'manilla-chaquira-colibri',
        name: 'Manilla en Chaquira Checa Colibrí',
        shortDesc: 'Tejido fino en mostacilla checa con diseño de colibrí amazónico.',
        description:
          'Pieza artesanal tejida puntada a puntada con colores vivos inspirados en la avifauna del Putumayo. Cierre graduable resistente.',
        price: 42000,
        stock: 30,
        storeIdx: 1,
      },
      {
        sku: 'ART-MOCHILA-003',
        slug: 'mochila-tejida-hilo-natural',
        name: 'Mochila Cultural en Algodón Natural',
        shortDesc: 'Mochila tejida a mano con franjas geométricas en tonos tierra y bosque.',
        description:
          'Accesorio resistente y liviano elaborado en comunidad. Ideal para uso diario, cuadernos y acompañamiento en caminatas.',
        price: 165000,
        stock: 10,
        storeIdx: 0,
        isFeatured: true,
      },
      {
        sku: 'ART-COLLAR-004',
        slug: 'collar-semillas-amazonicas',
        name: 'Collar de Semillas Amazónicas y Chaquira',
        shortDesc: 'Combinación artesanal de semillas recolectadas de forma sostenible y chaquira.',
        description:
          'Elaborado con semillas curadas y tejidas a mano en el piedemonte amazónico. Cada pieza es única por sus vetas naturales.',
        price: 78000,
        stock: 18,
        storeIdx: 1,
      },
      {
        sku: 'ART-MASCARA-005',
        slug: 'mascara-tallada-madera-sauce',
        name: 'Máscara Decorativa Tallada en Sauce',
        shortDesc: 'Escultura tallada a mano en madera liviana con acabados naturales.',
        description:
          'Obra representativa del oficio tallador de Colón y Sibundoy. Acabado en tintes naturales y cera de abejas.',
        price: 210000,
        stock: 8,
        storeIdx: 2,
        isFeatured: true,
      },
      {
        sku: 'ART-ARETES-006',
        slug: 'aretes-tejidos-flor-borrachero',
        name: 'Aretes Tejidos Flor de Montaña',
        shortDesc: 'Aretes livianos en mostacilla tejidos con motivos botánicos del valle.',
        description:
          'Diseño delicado con herrajes hipoalergénicos y tejido tradicional hecho a mano.',
        price: 38000,
        stock: 25,
        storeIdx: 1,
      },
    ],
    libros: [
      {
        sku: 'LIB-SABERES-001',
        slug: 'libro-saberes-valle-sibundoy',
        name: 'Saberes Vivos del Valle de Sibundoy',
        shortDesc: 'Recopilación de memoria oral, relatos y pensamiento comunitario del Alto Putumayo.',
        description:
          'Edición ilustrada de 220 páginas con entrevistas a mayores, glosario cultural y fotografías del territorio.',
        price: 68000,
        stock: 22,
        storeIdx: 4,
        isFeatured: true,
      },
      {
        sku: 'LIB-PLANTAS-002',
        slug: 'guia-botanica-chagra-tradicional',
        name: 'Guía Botánica de la Chagra Tradicional',
        shortDesc: 'Manual ilustrado sobre más de 60 plantas aromáticas y alimentarias de la región.',
        description:
          'Texto de consulta para conocer usos cotidianos, cultivo agroecológico y cuidado de semillas nativas.',
        price: 74000,
        promoPrice: 65000,
        stock: 16,
        storeIdx: 4,
      },
      {
        sku: 'LIB-TEJIDO-003',
        slug: 'lenguaje-simbolico-del-chumbe',
        name: 'El Lenguaje Simbólico del Chumbe',
        shortDesc: 'Estudio visual sobre la iconografía textil de los pueblos Inga y Kamëntsá.',
        description:
          'Libro a todo color que explica el significado de los rombos, espirales y figuras animales presentes en el tejido tradicional.',
        price: 82000,
        stock: 12,
        storeIdx: 4,
      },
      {
        sku: 'LIB-CUENTOS-004',
        slug: 'cuentos-del-colibri-y-la-niebla',
        name: 'Cuentos del Colibrí y la Niebla',
        shortDesc: 'Relatos bilingües ilustrados para niños y familias sobre el cuidado del agua.',
        description:
          'Obra pedagógica ideal para compartir en familia y fomentar el amor por el bosque y las lenguas originarias.',
        price: 49000,
        stock: 28,
        storeIdx: 0,
      },
      {
        sku: 'LIB-DIETA-005',
        slug: 'cuaderno-alimentacion-consciente',
        name: 'Alimentación Consciente y Recetas de la Chagra',
        shortDesc: 'Recetario tradicional con ingredientes frescos de montaña y selva.',
        description:
          'Incluye preparaciones saludables para antes y después de retiros, infusiones y principios de cocina limpia.',
        price: 56000,
        stock: 19,
        storeIdx: 4,
      },
      {
        sku: 'LIB-DIARIO-006',
        slug: 'bitacora-vivir-bonito-tapa-dura',
        name: 'Bitácora de Integración "Vivir Bonito"',
        shortDesc: 'Diario de tapa dura en papel ecológico con preguntas guía para reflexión personal.',
        description:
          'Diseñado por Suma Kaugsai para acompañar procesos de integración, gratitud y propósito cotidiano.',
        price: 45000,
        stock: 35,
        storeIdx: 0,
      },
    ],
    'plantas-productos-tradicionales': [
      {
        sku: 'PLA-SAHUMERIO-001',
        slug: 'sahumerio-salvia-romero-copal',
        name: 'Atado de Sahumerio Romero, Salvia y Copal',
        shortDesc: 'Ramillete artesanal secado a la sombra para armonizar espacios del hogar.',
        description:
          'Cultivado sin agroquímicos en el piedemonte putumayense. Aroma herbal suave y limpio para limpieza ambiental.',
        price: 26000,
        stock: 40,
        storeIdx: 3,
        isFeatured: true,
        exposeStoreName: true,
        exposeStorePhone: true,
      },
      {
        sku: 'PLA-INFUSION-002',
        slug: 'infusion-chagra-calma-nocturna',
        name: 'Infusión Herbal Calma de la Chagra (60 g)',
        shortDesc: 'Mezcla aromática de toronjil, cidrón, manzanilla y menta de montaña.',
        description:
          'Hojas enteras deshidratadas artesanalmente para disfrutar antes de descansar o durante momentos de lectura.',
        price: 32000,
        stock: 32,
        storeIdx: 3,
      },
      {
        sku: 'PLA-AGUA-003',
        slug: 'agua-florida-botanica-artesanal',
        name: 'Agua Botánica de Plantas Dulces (250 ml)',
        shortDesc: 'Macerado aromático tradicional elaborado con flores y hierbas frescas.',
        description:
          'Preparación artesanal de aroma refrescante utilizada tradicionalmente en baños aromáticos y armonización de ambientes.',
        price: 44000,
        promoPrice: 39000,
        stock: 25,
        storeIdx: 3,
      },
      {
        sku: 'PLA-ACEITE-004',
        slug: 'aceite-esencial-eucalipto-andino',
        name: 'Aceite Esencial de Eucalipto y Pino Andino (15 ml)',
        shortDesc: 'Destilación por arrastre de vapor de hojas frescas de montaña.',
        description:
          'Ideal para difusores, aromaterapia y ambientes de descanso respiratorio.',
        price: 48000,
        stock: 20,
        storeIdx: 3,
      },
      {
        sku: 'PLA-BANO-005',
        slug: 'kit-bano-plantas-dulces',
        name: 'Kit de Baño de Plantas Dulces (3 sesiones)',
        shortDesc: 'Mezcla seca de albahaca, ruda dulce, pétalos de caléndula y yerbabuena.',
        description:
          'Empacado en bolsa kraft compostable con instrucciones detalladas para preparar baños aromáticos en casa.',
        price: 52000,
        stock: 18,
        storeIdx: 0,
      },
      {
        sku: 'PLA-MIEL-006',
        slug: 'miel-pura-bosque-altoandino',
        name: 'Miel Pura del Bosque Altoandino (500 g)',
        shortDesc: 'Miel multifloral cosechada por apicultores locales del Valle de Sibundoy.',
        description:
          'Producto 100% natural sin aditivos, de sabor floral intenso y textura cremosa.',
        price: 38000,
        stock: 26,
        storeIdx: 3,
      },
    ],
    'elementos-ceremoniales': [
      {
        sku: 'CER-CHACAPA-001',
        slug: 'chacapa-hojas-tradicional',
        name: 'Chacapa Tradicional de Hojas Tejidas',
        shortDesc: 'Instrumento sonoro elaborado a mano para acompañamiento de cantos.',
        description:
          'Confeccionada con fibras vegetales curadas y mango tejido en hilo de algodón para un sonido sutil y envolvente.',
        price: 65000,
        stock: 15,
        storeIdx: 0,
        isFeatured: true,
      },
      {
        sku: 'CER-SAHUMADOR-002',
        slug: 'sahumador-barro-negro-artesanal',
        name: 'Sahumador en Barro Bruñido a Mano',
        shortDesc: 'Copa resistente al calor moldeada y quemada de manera tradicional.',
        description:
          'Ideal para carbón vegetal, copal, palo santo y resinas aromáticas. Incluye base estable.',
        price: 58000,
        stock: 20,
        storeIdx: 2,
      },
      {
        sku: 'CER-MANTA-003',
        slug: 'manta-ceremonial-algodon-tejido',
        name: 'Manta de Abrigo en Algodón Tejido',
        shortDesc: 'Manta cálida y respirable para noches de maloca y meditación.',
        description:
          'Tejida en tonos crema, tierra y bosque con terminaciones anudadas a mano. Medidas 140 × 200 cm.',
        price: 135000,
        promoPrice: 118000,
        stock: 12,
        storeIdx: 0,
      },
      {
        sku: 'CER-FLAUTA-004',
        slug: 'flauta-bambu-piedemonte',
        name: 'Flauta Tradicional en Bambú Curado',
        shortDesc: 'Instrumento de viento afinado artesanalmente en madera de bambú.',
        description:
          'Sonido cálido y suave para música contemplativa, círculos de canto y prácticas de respiración.',
        price: 92000,
        stock: 10,
        storeIdx: 2,
      },
      {
        sku: 'CER-RESINA-005',
        slug: 'resina-copal-natural-100g',
        name: 'Resina Natural de Copal Amazónico (100 g)',
        shortDesc: 'Resina aromática recolectada respetuosamente sin dañar los árboles.',
        description:
          'Aroma maderoso y limpio de combustión lenta para armonización de espacios.',
        price: 36000,
        stock: 28,
        storeIdx: 3,
      },
      {
        sku: 'CER-COJIN-006',
        slug: 'cojin-meditacion-semillas-lino',
        name: 'Cojín de Meditación en Lino y Cascarilla',
        shortDesc: 'Zafu ergonómico con funda lavable y relleno natural adaptable.',
        description:
          'Ofrece soporte cómodo para sesiones largas de silencio, lectura o círculos de palabra.',
        price: 110000,
        stock: 14,
        storeIdx: 0,
      },
    ],
    'productos-culturales': [
      {
        sku: 'CUL-RUANA-001',
        slug: 'ruana-artesanal-valle-sibundoy',
        name: 'Ruana Artesanal del Valle de Sibundoy',
        shortDesc: 'Prenda abrigadora tejida en telar tradicional con franjas culturales.',
        description:
          'Confeccionada en mezcla de lana suave y algodón para climas fríos de montaña. Pieza emblemática del sur de Colombia.',
        price: 225000,
        stock: 9,
        storeIdx: 1,
        isFeatured: true,
      },
      {
        sku: 'CUL-CAFE-002',
        slug: 'cafe-origen-putumayo-340g',
        name: 'Café Especial de Origen Putumayo (340 g)',
        shortDesc: 'Grano lavado de altura tostado medio con notas a panela y cacao.',
        description:
          'Producido por familias caficultoras del Alto Putumayo bajo sombrío nativo. Presentación molido o en grano.',
        price: 39000,
        stock: 34,
        storeIdx: 0,
      },
      {
        sku: 'CUL-CACAO-003',
        slug: 'cacao-puro-piedemonte-250g',
        name: 'Pasta de Cacao Puro Amazónico (250 g)',
        shortDesc: 'Cacao 100% artesanal sin azúcar añadido, molido en piedra.',
        description:
          'Elaborado con granos seleccionados del piedemonte amazónico para bebidas cálidas y compartir comunitario.',
        price: 42000,
        promoPrice: 37000,
        stock: 24,
        storeIdx: 3,
      },
      {
        sku: 'CUL-BOLSO-004',
        slug: 'bolso-mensajero-tela-telar',
        name: 'Bolso Mensajero en Tela de Telar',
        shortDesc: 'Bolso urbano con forro interno, bolsillo para libro y correa reforzada.',
        description:
          'Fusión de diseño funcional contemporáneo y tejido artesanal del Valle de Sibundoy.',
        price: 128000,
        stock: 13,
        storeIdx: 1,
      },
      {
        sku: 'CUL-CUADRO-005',
        slug: 'cuadro-talla-relieve-colibri',
        name: 'Retablo en Relieve Tallado Colibrí',
        shortDesc: 'Cuadro decorativo en madera tallada a mano por artesanos locales.',
        description:
          'Pieza de arte mural de 30 × 40 cm con acabado en aceites vegetales protectores.',
        price: 175000,
        stock: 7,
        storeIdx: 2,
      },
      {
        sku: 'CUL-SOMBRERO-006',
        slug: 'sombrero-fibra-natural-cinta-tejida',
        name: 'Sombrero en Fibra Natural con Cinta Tejida',
        shortDesc: 'Sombrero liviano para sol adornado con cinta en chaquira artesanal.',
        description:
          'Ideal para caminatas, viajes al campo y protección solar con identidad cultural.',
        price: 98000,
        stock: 16,
        storeIdx: 0,
      },
    ],
  };

  let createdProductsCount = 0;
  for (const [categorySlug, items] of Object.entries(productsByCategory)) {
    const category = catBySlug.get(categorySlug);
    if (!category) continue;

    for (const item of items) {
      const store = approvedStores[item.storeIdx] ?? officialStore;
      const product = await prisma.product.upsert({
        where: { sku: item.sku },
        update: {
          storeId: store.id,
          categoryId: category.id,
          name: item.name,
          shortDesc: item.shortDesc,
          description: item.description,
          price: item.price,
          promoPrice: item.promoPrice ?? null,
          status: ProductStatus.activo,
          isVisible: true,
          isFeatured: Boolean(item.isFeatured),
          exposeStoreName: Boolean(item.exposeStoreName),
          exposeStorePhone: Boolean(item.exposeStorePhone),
          exposeStoreAddress: false,
        },
        create: {
          storeId: store.id,
          categoryId: category.id,
          slug: item.slug,
          sku: item.sku,
          name: item.name,
          shortDesc: item.shortDesc,
          description: item.description,
          price: item.price,
          promoPrice: item.promoPrice ?? null,
          regulatoryNote: 'Elaborado respetando saberes locales y comercio justo cultural.',
          status: ProductStatus.activo,
          isVisible: true,
          isFeatured: Boolean(item.isFeatured),
          exposeStoreName: Boolean(item.exposeStoreName),
          exposeStorePhone: Boolean(item.exposeStorePhone),
          exposeStoreAddress: false,
        },
      });

      const existingInv = await prisma.inventory.findUnique({ where: { skuKey: item.sku } });
      if (!existingInv) {
        const inv = await prisma.inventory.create({
          data: {
            storeId: store.id,
            productId: product.id,
            skuKey: item.sku,
            stockActual: item.stock,
            stockReserved: 0,
            stockMinimo: 3,
            locationCode: store.isOfficial ? 'MALOCA-PRINCIPAL' : `LOCAL-${store.city.toUpperCase().slice(0, 12)}`,
          },
        });
        await prisma.inventoryMovement.create({
          data: {
            inventoryId: inv.id,
            type: InventoryMovementType.entrada_compra,
            quantity: item.stock,
            previousStock: 0,
            newStock: item.stock,
            referenceType: 'SEED_DEMO',
            notes: 'Stock inicial de prueba cargado por base de datos',
            responsibleId: adminUser.id,
          },
        });
      }
      createdProductsCount += 1;
    }
  }

  // =========================================================================
  // 7. 6 TESTIMONIOS Y 6 PREGUNTAS FRECUENTES PÚBLICOS
  // =========================================================================
  const existingTestimonials = await prisma.testimonial.count();
  if (existingTestimonials < 6) {
    const testimonialsData = [
      {
        authorName: 'Camila Restrepo',
        location: 'Medellín, Antioquia',
        content:
          'La organización de la ceremonia, el cuidado previo y el respeto de los Taitas hicieron que me sintiera segura y acompañada en todo momento.',
        sortOrder: 1,
      },
      {
        authorName: 'Sebastián Ortiz',
        location: 'Bogotá, Cundinamarca',
        content:
          'Alquilamos la Cabaña Colibrí del Bosque para descansar después del encuentro y fue una experiencia inolvidable de paz y naturaleza.',
        sortOrder: 2,
      },
      {
        authorName: 'Laura Méndez',
        location: 'Cali, Valle del Cauca',
        content:
          'Compré un chumbe y un sahumerio en la Tienda Artesanal; llegaron impecables y con una historia preciosa detrás de cada pieza.',
        sortOrder: 3,
      },
      {
        authorName: 'Juan Pablo Rojas',
        location: 'Pasto, Nariño',
        content:
          'Me dio mucha tranquilidad ver el manejo confidencial del tamizaje de salud y la claridad en cada paso de la reserva.',
        sortOrder: 4,
      },
      {
        authorName: 'Andrea Villamil',
        location: 'Pereira, Risaralda',
        content:
          'Un espacio auténtico donde se honra la cultura del Putumayo sin perder transparencia ni calidez humana.',
        sortOrder: 5,
      },
      {
        authorName: 'Felipe Castro',
        location: 'Manizales, Caldas',
        content:
          'Excelente atención desde el primer mensaje hasta el cierre de nuestra estadía en el valle.',
        sortOrder: 6,
      },
    ];
    for (const t of testimonialsData) {
      const exists = await prisma.testimonial.findFirst({ where: { authorName: t.authorName } });
      if (!exists) {
        await prisma.testimonial.create({
          data: { ...t, authorized: true, isPublic: true },
        });
      }
    }
  }

  const existingFaqs = await prisma.faq.count();
  if (existingFaqs < 6) {
    const faqsData = [
      {
        category: 'Ceremonias',
        question: '¿Cómo funciona el proceso de reserva para una ceremonia?',
        answer:
          'Eliges la ceremonia disponible, completas tu tamizaje confidencial de salud y una vez aprobada la solicitud puedes realizar el pago seguro dentro de Suma Kaugsai.',
        sortOrder: 1,
      },
      {
        category: 'Cabañas',
        question: '¿Cuándo recibo la dirección exacta de la cabaña reservada?',
        answer:
          'Por privacidad de nuestros anfitriones, la dirección exacta y las indicaciones de llegada se habilitan automáticamente en Mi Cuenta una vez confirmado tu pago.',
        sortOrder: 2,
      },
      {
        category: 'Tienda Artesanal',
        question: '¿Puedo comprar productos de varias tiendas artesanales en el mismo carrito?',
        answer:
          'Sí. El carrito agrupa tus productos por origen para que elijas envío nacional o recogida en cada punto, mientras todos los pagos se procesan de forma segura por Suma Kaugsai.',
        sortOrder: 3,
      },
      {
        category: 'Aliados',
        question: '¿Cómo puedo registrar mi tienda artesanal o mis cabañas?',
        answer:
          'Desde la página de registro selecciona el perfil de Tienda Artesanal o Anfitrión de Cabañas. Nuestro equipo revisará la identidad cultural de tu propuesta y activará tu panel.',
        sortOrder: 4,
      },
      {
        category: 'Pagos',
        question: '¿Es seguro pagar a través de la plataforma?',
        answer:
          'Sí. Todos los pagos se centralizan y verifican en Suma Kaugsai para proteger tu compra o reserva antes de liquidarse al aliado correspondiente.',
        sortOrder: 5,
      },
      {
        category: 'Privacidad',
        question: '¿Quién tiene acceso a mi información de salud en ceremonias?',
        answer:
          'Tu información de salud se cifra con estándares avanzados y solo es consultable por el Taita asignado en la ventana de tiempo de tu ceremonia, conforme a la Ley 1581.',
        sortOrder: 6,
      },
    ];
    for (const f of faqsData) {
      const exists = await prisma.faq.findFirst({ where: { question: f.question } });
      if (!exists) {
        await prisma.faq.create({ data: { ...f, isPublic: true } });
      }
    }
  }

  console.log('===================================================================');
  console.log('Seed de datos de prueba completado exitosamente:');
  console.log(`- Malocas: 6`);
  console.log(`- Taitas públicos: 6`);
  console.log(`- Ceremonias publicadas: 6`);
  console.log(`- Entidades de cabañas: 6 (5 aprobadas + 1 pendiente)`);
  console.log(`- Cabañas disponibles: 6`);
  console.log(`- Tiendas artesanales: 6 (Oficial + 4 aprobadas + 1 pendiente)`);
  console.log(`- Productos en Tienda Artesanal: ${createdProductsCount} (6 por cada una de las 5 categorías)`);
  console.log(`- Testimonios y FAQs públicos: 6 y 6`);
  console.log(`- Contraseña cuentas demo: ${DEMO_PASSWORD}`);
  console.log('===================================================================');
}

main()
  .catch((error) => {
    console.error('Error ejecutando seed-demo:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
