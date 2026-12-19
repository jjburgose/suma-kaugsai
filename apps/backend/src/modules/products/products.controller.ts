import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createCategorySchema,
  createProductPermissionRequestSchema,
  createProductSchema,
  extendProductSpecialPermissionsSchema,
  paginationQuerySchema,
  reviewProductPermissionRequestSchema,
  revokeProductSpecialPermissionsSchema,
  updateCategorySchema,
  updateProductSchema,
  type CreateCategoryInput,
  type CreateProductInput,
  type CreateProductPermissionRequestInput,
  type ExtendProductSpecialPermissionsInput,
  type ReviewProductPermissionRequestInput,
  type RevokeProductSpecialPermissionsInput,
  type UpdateCategoryInput,
  type UpdateProductInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ProductsService } from './products.service';

const listProductsQuerySchema = paginationQuerySchema.extend({
  storeId: z.string().uuid().optional(),
  storeSlug: z.string().trim().max(160).optional(),
  categorySlug: z.string().trim().max(140).optional(),
  categoryId: z.string().uuid().optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
});

type ListProductsQueryInput = z.infer<typeof listProductsQuerySchema>;

@ApiTags('Store — Categories & Products')
@Controller()
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // --- Categorías ---
  @Public()
  @Get('categories/public')
  @ApiOperation({ summary: 'Lista categorías activas de la tienda' })
  listPublicCategories() {
    return this.productsService.listCategories(true);
  }

  @Get('categories')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_READ_OWN,
    PERMISSIONS.CATEGORIES_MANAGE,
  )
  @ApiOperation({ summary: 'Lista todas las categorías globales (vista administrativa y vendedores)' })
  listAdminCategories() {
    return this.productsService.listCategories(false);
  }

  @Post('categories')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @ApiOperation({ summary: 'Crea una categoría de tienda' })
  createCategory(
    @Body(new ZodValidationPipe(createCategorySchema)) body: CreateCategoryInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.createCategory(body, actor.id, this.extractMeta(req));
  }

  @Patch('categories/:id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @ApiOperation({ summary: 'Actualiza una categoría de tienda' })
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCategorySchema)) body: UpdateCategoryInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.updateCategory(id, body, actor.id, this.extractMeta(req));
  }

  @Delete('categories/:id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CATEGORIES_MANAGE)
  @ApiOperation({ summary: 'Archiva una categoría sin productos asociados' })
  deleteCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.deleteCategory(id, actor.id, this.extractMeta(req));
  }

  // --- Productos ---
  @Public()
  @Get('products/public')
  @ApiOperation({ summary: 'Catálogo público de productos con stock en tiempo real' })
  listPublicProducts(
    @Query(new ZodValidationPipe(listProductsQuerySchema)) query: ListProductsQueryInput,
  ) {
    return this.productsService.listProducts(query, true);
  }

  @Public()
  @Get('products/public/:slugOrId')
  @ApiOperation({ summary: 'Detalle público de un producto' })
  findPublicProduct(@Param('slugOrId') slugOrId: string) {
    return this.productsService.findProductPublic(slugOrId);
  }

  @Get('products')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_READ, PERMISSIONS.PRODUCTS_READ_OWN)
  @ApiOperation({
    summary: 'Listado administrativo de productos (todos para Admin; propios para STORE_ADMIN)',
  })
  listAdminProducts(
    @Query(new ZodValidationPipe(listProductsQuerySchema)) query: ListProductsQueryInput,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.productsService.listProducts(query, false, actor);
  }

  @Get('products/permission-requests')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_READ, PERMISSIONS.PRODUCTS_READ_OWN)
  @ApiOperation({
    summary:
      'Lista solicitudes de permisos especiales por producto (todas para Admin; propias para vendedor)',
  })
  listPermissionRequests(@CurrentUser() actor: AuthenticatedUser) {
    return this.productsService.listPermissionRequests(actor);
  }

  @Patch('products/permission-requests/:requestId/review')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.STORES_APPROVE, PERMISSIONS.PRODUCTS_UPDATE)
  @ApiOperation({
    summary: 'Aprueba (con comisión diferencial y vigencia de 30 días) o rechaza una solicitud de permiso especial',
  })
  reviewPermissionRequest(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body(new ZodValidationPipe(reviewProductPermissionRequestSchema))
    body: ReviewProductPermissionRequestInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.reviewPermissionRequest(
      requestId,
      body,
      actor,
      this.extractMeta(req),
    );
  }

  @Get('products/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_READ, PERMISSIONS.PRODUCTS_READ_OWN)
  @ApiOperation({ summary: 'Detalle administrativo de un producto' })
  findAdminProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.productsService.findProductByIdAdmin(id, actor);
  }

  @Post('products')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_CREATE, PERMISSIONS.PRODUCTS_CREATE_OWN)
  @RequireVerifiedEmail('partner_operation')
  @ApiOperation({ summary: 'Crea un producto, sus imágenes/variantes y registros de inventario' })
  createProduct(
    @Body(new ZodValidationPipe(createProductSchema)) body: CreateProductInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.createProduct(body, actor, this.extractMeta(req));
  }

  @Patch('products/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_UPDATE, PERMISSIONS.PRODUCTS_UPDATE_OWN)
  @ApiOperation({ summary: 'Actualiza datos, imágenes y visibilidad comercial de un producto' })
  updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateProductSchema)) body: UpdateProductInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.updateProduct(id, body, actor, this.extractMeta(req));
  }

  @Post('products/:id/permission-requests')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_UPDATE, PERMISSIONS.PRODUCTS_UPDATE_OWN)
  @RequireVerifiedEmail('partner_operation')
  @ApiOperation({
    summary: 'Solicita permisos especiales puntuales para un producto específico (tarifa diferencial)',
  })
  createPermissionRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createProductPermissionRequestSchema))
    body: CreateProductPermissionRequestInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.createPermissionRequest(id, body, actor, this.extractMeta(req));
  }

  @Patch('products/:id/special-permissions/extend')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.STORES_APPROVE, PERMISSIONS.PRODUCTS_UPDATE)
  @ApiOperation({
    summary: 'Extiende manualmente la vigencia (y opcionalmente ajusta la comisión) de permisos especiales',
  })
  extendSpecialPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(extendProductSpecialPermissionsSchema))
    body: ExtendProductSpecialPermissionsInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.extendSpecialPermissions(id, body, actor, this.extractMeta(req));
  }

  @Post('products/:id/special-permissions/revoke')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.STORES_APPROVE,
    PERMISSIONS.PRODUCTS_UPDATE,
    PERMISSIONS.PRODUCTS_UPDATE_OWN,
  )
  @ApiOperation({
    summary: 'Desactiva los permisos especiales del producto y lo regresa a la herencia estándar de su tienda',
  })
  revokeSpecialPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(revokeProductSpecialPermissionsSchema))
    body: RevokeProductSpecialPermissionsInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.revokeSpecialPermissions(id, body, actor, this.extractMeta(req));
  }

  @Delete('products/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.PRODUCTS_DELETE, PERMISSIONS.PRODUCTS_DELETE_OWN)
  @ApiOperation({ summary: 'Archivado lógico de un producto' })
  deleteProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.productsService.deleteProduct(id, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
