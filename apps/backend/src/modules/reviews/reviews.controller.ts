import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createProductReviewSchema,
  moderateReviewSchema,
  updateGlobalReviewModerationSchema,
  updateHomepageConfigSchema,
  type CreateProductReviewInput,
  type ModerateReviewInput,
  type UpdateGlobalReviewModerationInput,
  type UpdateHomepageConfigInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ReviewsService } from './reviews.service';

const listAdminReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  entityType: z.enum(['all', 'product', 'cabin']).default('all'),
  status: z
    .enum(['all', 'pendiente_revision', 'aprobada', 'rechazada', 'oculta'])
    .default('all'),
  search: z.string().trim().max(120).optional(),
});

type ListAdminReviewsQueryInput = z.infer<typeof listAdminReviewsQuerySchema>;

@ApiTags('Public Home Showcase')
@Controller('public')
export class HomeShowcasePublicController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('home-showcase')
  @ApiOperation({
    summary:
      'Showcase configurable de página principal con productos más vendidos, cabañas más alquiladas y tiendas destacadas',
  })
  getHomeShowcase() {
    return this.reviewsService.getPublicHomeShowcase();
  }
}

@ApiTags('Settings - Home & Reviews')
@ApiBearerAuth()
@Controller('settings')
export class ReviewsSettingsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('homepage-config')
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'Consulta la configuración global de visibilidad de la Página Principal' })
  getHomepageConfig() {
    return this.reviewsService.getHomepageConfig();
  }

  @Put('homepage-config')
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Actualiza la configuración global de visibilidad de la Página Principal' })
  updateHomepageConfig(
    @Body(new ZodValidationPipe(updateHomepageConfigSchema)) body: UpdateHomepageConfigInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reviewsService.updateHomepageConfig(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Get('review-moderation-config')
  @RequireAnyPermission(PERMISSIONS.SETTINGS_READ, PERMISSIONS.REVIEWS_MODERATE)
  @ApiOperation({
    summary: 'Consulta la configuración global de moderación de reseñas (productos y cabañas)',
  })
  getReviewModerationConfig() {
    return this.reviewsService.getGlobalReviewModerationConfig();
  }

  @Put('review-moderation-config')
  @RequireAnyPermission(PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.REVIEWS_MODERATE)
  @ApiOperation({
    summary: 'Actualiza la configuración global de moderación de reseñas (automática vs manual)',
  })
  updateReviewModerationConfig(
    @Body(new ZodValidationPipe(updateGlobalReviewModerationSchema))
    body: UpdateGlobalReviewModerationInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reviewsService.updateGlobalReviewModerationConfig(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}

@ApiTags('Reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/public')
  @ApiOperation({ summary: 'Lista las calificaciones y reseñas aprobadas de un producto' })
  listPublicProductReviews(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.reviewsService.listPublicProductReviews(productId);
  }

  @Get('my-eligible-products')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lista los productos comprados por el usuario autenticado elegibles para calificación',
  })
  listMyEligibleProducts(@CurrentUser() actor: AuthenticatedUser) {
    return this.reviewsService.listMyEligibleProducts(actor);
  }

  @Post('products/:productId')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Crea una calificación de producto (1-5 estrellas) aplicando moderación de tienda o global',
  })
  createProductReview(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body(new ZodValidationPipe(createProductReviewSchema)) body: CreateProductReviewInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reviewsService.createProductReview(productId, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Get('admin')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @ApiOperation({
    summary: 'Bandeja unificada de moderación de reseñas de productos y cabañas (Admin Suma Kaugsai)',
  })
  listAdminReviews(
    @Query(new ZodValidationPipe(listAdminReviewsQuerySchema)) query: ListAdminReviewsQueryInput,
  ) {
    return this.reviewsService.listAdminReviews(query);
  }

  @Patch('admin/:entityType/:id/moderate')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.REVIEWS_MODERATE)
  @ApiOperation({
    summary: 'Aprueba, rechaza u oculta una reseña de producto o cabaña recalculando el promedio',
  })
  moderateReview(
    @Param('entityType') entityType: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(moderateReviewSchema)) body: ModerateReviewInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reviewsService.moderateReview(entityType, id, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}
