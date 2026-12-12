import { Module } from '@nestjs/common';
import { PurchaseOrdersController, SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

@Module({
  controllers: [SuppliersController, PurchaseOrdersController],
  providers: [SuppliersService],
  exports: [SuppliersService],
})
export class SuppliersModule {}
