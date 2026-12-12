import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  addCartItemSchema,
  updateCartItemSchema,
  type AddCartItemInput,
  type UpdateCartItemInput,
} from '@suma-kaugsai/shared-validation';
import { CurrentUser } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CartService } from './cart.service';

@ApiTags('Cart')
@ApiBearerAuth()
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Obtiene el carrito persistente del usuario autenticado' })
  getCart(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.getOrCreateCartView(user.id);
  }

  @Post('items')
  @ApiOperation({ summary: 'Agrega un producto/variante al carrito validando stock' })
  addItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addCartItemSchema)) body: AddCartItemInput,
  ) {
    return this.cartService.addItem(user.id, body);
  }

  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Actualiza la cantidad de un ítem del carrito (0 lo elimina)' })
  updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body(new ZodValidationPipe(updateCartItemSchema)) body: UpdateCartItemInput,
  ) {
    return this.cartService.updateItem(user.id, itemId, body);
  }

  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Elimina un ítem del carrito' })
  removeItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.cartService.removeItem(user.id, itemId);
  }

  @Delete()
  @ApiOperation({ summary: 'Vacía el carrito actual' })
  clearCart(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.clearCart(user.id);
  }
}
