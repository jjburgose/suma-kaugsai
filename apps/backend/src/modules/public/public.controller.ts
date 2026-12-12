import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CeremonyStatus, ProductStatus } from '@prisma/client';
import type { ContactMessageItem, PublicOverview } from '@suma-kaugsai/shared-types';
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
}
