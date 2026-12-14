import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CeremonyStatus, ProductStatus } from '@prisma/client';
import {
  DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
  type AddonScope,
  type ContactMessageItem,
  type PublicModulesVisibility,
  type PublicOverview,
  type PublicRegistrationCommercialInfo,
} from '@suma-kaugsai/shared-types';
import {
  createContactMessageSchema,
  type CreateContactMessageInput,
} from '@suma-kaugsai/shared-validation';
import { Public } from '../../common/auth/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('overview')
  @ApiOperation({ summary: 'Información institucional pública de Suma Kaugsai ("Vivir Bonito")' })
  async getOverview(): Promise<PublicOverview> {
    const [settings, publishedCeremonies, activeTaitas, activeProducts, faqs, testimonials] =
      await this.prisma.$transaction([
        this.prisma.setting.findMany({
          where: { isPublic: true },
          select: { key: true, value: true },
        }),
        this.prisma.ceremony.count({
          where: { status: CeremonyStatus.publicada, deletedAt: null },
        }),
        this.prisma.taita.count({
          where: { isPublic: true, deletedAt: null },
        }),
        this.prisma.product.count({
          where: { status: ProductStatus.activo, deletedAt: null },
        }),
        this.prisma.faq.findMany({
          where: { isPublic: true, deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          take: 8,
          select: { id: true, category: true, question: true, answer: true },
        }),
        this.prisma.testimonial.findMany({
          where: { authorized: true, isPublic: true, deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          take: 6,
          select: { id: true, authorName: true, location: true, content: true },
        }),
      ]);

    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));

    const readStr = (key: string): string | null =>
      typeof map[key] === 'string' && (map[key] as string).trim().length > 0
        ? (map[key] as string)
        : null;

    const readPageSize = (key: string, fallback: number): number => {
      const val = map[key];
      const parsed = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
      if (!Number.isFinite(parsed) || parsed < 1) return fallback;
      return Math.max(1, Math.min(48, Math.round(parsed)));
    };

    const defaultPageSize = readPageSize(
      'pagination.default_page_size',
      DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
    );

    const readBool = (key: string, fallback = true): boolean => {
      const val = map[key];
      if (typeof val === 'boolean') return val;
      if (typeof val === 'string') {
        if (val.toLowerCase() === 'true') return true;
        if (val.toLowerCase() === 'false') return false;
      }
      return fallback;
    };

    const visibilityMode = map['home.visibility_mode'] === 'custom' ? 'custom' : 'all';
    const modulesVisibility: PublicModulesVisibility =
      visibilityMode === 'all'
        ? {
            ceremonies: true,
            spiritualCleansings: true,
            culturalEvents: true,
            cabins: true,
            taitas: true,
            memories: true,
            store: true,
          }
        : {
            ceremonies: readBool('home.show_nav_ceremonies', true),
            spiritualCleansings: readBool('home.show_nav_spiritual_cleansings', true),
            culturalEvents: readBool('home.show_nav_cultural_events', true),
            cabins: readBool('home.show_nav_cabins', true),
            taitas: readBool('home.show_nav_taitas', true),
            memories: readBool('home.show_nav_memories', true),
            store:
              readBool('home.show_nav_store', true) &&
              map['home.store_visibility_mode'] !== 'hidden',
          };

    return {
      siteName: readStr('site.name') ?? 'Suma Kaugsai',
      siteMotto: readStr('site.motto') ?? 'Vivir Bonito',
      siteDescription:
        readStr('site.description') ??
        'Maloca de sanación ancestral dedicada a la transmisión respetuosa de saberes tradicionales, acompañamiento espiritual y cultura viva.',
      logoUrl: readStr('site.logo_url'),
      about: readStr('company.about'),
      mission: readStr('company.mission'),
      vision: readStr('company.vision'),
      values: readStr('company.values'),
      currency: readStr('general.currency') ?? 'COP',
      timezone: readStr('general.timezone') ?? 'America/Bogota',
      contactEmail: readStr('contact.email'),
      contactPhone: readStr('contact.phone'),
      contactWhatsapp: readStr('contact.whatsapp'),
      locationLabel: readStr('contact.location') ?? 'Putumayo y Amazonía · Colombia',
      contactAddress: readStr('contact.address'),
      contactHours: readStr('contact.hours'),
      socialInstagram: readStr('social.instagram'),
      socialFacebook: readStr('social.facebook'),
      socialYoutube: readStr('social.youtube'),
      pagination: {
        defaultPageSize,
        homePageSize: readPageSize('pagination.home_page_size', defaultPageSize),
        ceremoniesPageSize: readPageSize('pagination.ceremonies_page_size', defaultPageSize),
        cabinsPageSize: readPageSize('pagination.cabins_page_size', defaultPageSize),
        taitasPageSize: readPageSize('pagination.taitas_page_size', defaultPageSize),
        storePageSize: readPageSize('pagination.store_page_size', defaultPageSize),
        culturalEventsPageSize: readPageSize(
          'pagination.cultural_events_page_size',
          defaultPageSize,
        ),
        memoriesPageSize: readPageSize('pagination.memories_page_size', defaultPageSize),
      },
      modulesVisibility,
      stats: {
        publishedCeremonies,
        activeTaitas,
        activeProducts,
      },
      faqs,
      testimonials,
    };
  }

  @Public()
  @Post('contact')
  @ApiOperation({ summary: 'Envía un mensaje de contacto desde el sitio público' })
  async submitContact(
    @Body(new ZodValidationPipe(createContactMessageSchema)) body: CreateContactMessageInput,
  ): Promise<ContactMessageItem> {
    const created = await this.prisma.contactMessage.create({
      data: {
        name: body.name.trim(),
        email: body.email.trim().toLowerCase(),
        phone: body.phone?.trim() || null,
        subject: body.subject.trim(),
        message: body.message.trim(),
        status: 'nuevo',
      },
    });
    return {
      id: created.id,
      name: created.name,
      email: created.email,
      phone: created.phone,
      subject: created.subject,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }

  @Public()
  @Get('registration-commercial-info')
  @ApiOperation({
    summary:
      'Tarifas globales por venta y catálogo público de servicios adicionales mensuales para el registro de aliados',
  })
  async getRegistrationCommercialInfo(): Promise<PublicRegistrationCommercialInfo> {
    const [settings, addons] = await this.prisma.$transaction([
      this.prisma.setting.findMany({
        where: {
          key: {
            in: [
              'general.currency',
              'marketplace.store_default_commission_percent',
              'marketplace.store_default_fixed_fee',
              'marketplace.cabin_default_commission_percent',
              'marketplace.cabin_default_fixed_fee',
              'marketplace.require_store_approval',
              'marketplace.require_cabin_host_approval',
            ],
          },
        },
        select: { key: true, value: true },
      }),
      this.prisma.marketplaceAddon.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    const readNumber = (key: string, fallback: number): number => {
      const val = map[key];
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val))) {
        return Number(val);
      }
      return fallback;
    };
    const readBool = (key: string, fallback: boolean): boolean => {
      const val = map[key];
      if (typeof val === 'boolean') return val;
      if (val === 'true') return true;
      if (val === 'false') return false;
      return fallback;
    };

    const currency =
      typeof map['general.currency'] === 'string' && map['general.currency'].trim()
        ? map['general.currency'].trim()
        : 'COP';

    return {
      currency,
      storeDefaultCommissionPercent: readNumber('marketplace.store_default_commission_percent', 10),
      storeDefaultFixedFee: readNumber('marketplace.store_default_fixed_fee', 0),
      cabinDefaultCommissionPercent: readNumber('marketplace.cabin_default_commission_percent', 12),
      cabinDefaultFixedFee: readNumber('marketplace.cabin_default_fixed_fee', 0),
      requireStoreApproval: readBool('marketplace.require_store_approval', true),
      requireCabinHostApproval: readBool('marketplace.require_cabin_host_approval', true),
      addons: addons.map((addon) => ({
        id: addon.id,
        code: addon.code,
        featureKey: addon.featureKey,
        name: addon.name,
        description: addon.description,
        scope: addon.scope as AddonScope,
        monthlyPrice: Number(addon.monthlyPrice),
        currency: addon.currency,
      })),
    };
  }
}
