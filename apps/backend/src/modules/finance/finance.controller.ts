import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FinancialCategoryType, FinancialEntryStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createExpenseSchema,
  createIncomeSchema,
  generateMonthlyChargesSchema,
  paginationQuerySchema,
  updateFinancialEntryStatusSchema,
  updateMonthlyChargeStatusSchema,
  type CreateExpenseInput,
  type CreateIncomeInput,
  type GenerateMonthlyChargesInput,
  type UpdateFinancialEntryStatusInput,
  type UpdateMonthlyChargeStatusInput,
} from '@suma-kaugsai/shared-validation';
import type { Response } from 'express';
import { z } from 'zod';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { FinanceService } from './finance.service';
import { PartnerFinanceService } from './partner-finance.service';

const listFinanceEntriesQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(FinancialEntryStatus).optional(),
  categoryId: z.string().uuid().optional(),
  ceremonyId: z.string().uuid().optional(),
  supplierId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

const dateRangeQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

type ListFinanceEntriesQueryInput = z.infer<typeof listFinanceEntriesQuerySchema>;
type DateRangeQueryInput = z.infer<typeof dateRangeQuerySchema>;

@ApiTags('Finance')
@ApiBearerAuth()
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly partnerFinanceService: PartnerFinanceService,
  ) {}

  @Get('categories')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({ summary: 'Lista categorías financieras activas (ingresos y egresos)' })
  listCategories(@Query('type') type?: FinancialCategoryType) {
    return this.financeService.listCategories(type);
  }

  @Get('incomes')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({ summary: 'Lista ingresos registrados con filtros por categoría, ceremonia y estado' })
  listIncomes(
    @Query(new ZodValidationPipe(listFinanceEntriesQuerySchema))
    query: ListFinanceEntriesQueryInput,
  ) {
    return this.financeService.listIncomes(query);
  }

  @Post('incomes')
  @RequirePermissions(PERMISSIONS.FINANCE_INCOMES_MANAGE)
  @ApiOperation({ summary: 'Registra un ingreso manual o cuenta por cobrar (CxC)' })
  createIncome(
    @Body(new ZodValidationPipe(createIncomeSchema)) body: CreateIncomeInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.financeService.createIncome(body, actor, this.extractMeta(req));
  }

  @Patch('incomes/:id')
  @RequirePermissions(PERMISSIONS.FINANCE_INCOMES_MANAGE)
  @ApiOperation({ summary: 'Actualiza el estado de un ingreso (pendiente/pagado/parcial/anulado)' })
  updateIncomeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateFinancialEntryStatusSchema))
    body: UpdateFinancialEntryStatusInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.financeService.updateIncomeStatus(id, body, actor, this.extractMeta(req));
  }

  @Get('expenses')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({ summary: 'Lista egresos con filtros por categoría, ceremonia y proveedor' })
  listExpenses(
    @Query(new ZodValidationPipe(listFinanceEntriesQuerySchema))
    query: ListFinanceEntriesQueryInput,
  ) {
    return this.financeService.listExpenses(query);
  }

  @Post('expenses')
  @RequirePermissions(PERMISSIONS.FINANCE_EXPENSES_MANAGE)
  @ApiOperation({ summary: 'Registra un egreso o cuenta por pagar (CxP), opcionalmente ligado a una ceremonia' })
  createExpense(
    @Body(new ZodValidationPipe(createExpenseSchema)) body: CreateExpenseInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.financeService.createExpense(body, actor, this.extractMeta(req));
  }

  @Patch('expenses/:id')
  @RequirePermissions(PERMISSIONS.FINANCE_EXPENSES_MANAGE)
  @ApiOperation({ summary: 'Actualiza el estado de un egreso (pendiente/pagado/parcial/anulado)' })
  updateExpenseStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateFinancialEntryStatusSchema))
    body: UpdateFinancialEntryStatusInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.financeService.updateExpenseStatus(id, body, actor, this.extractMeta(req));
  }

  @Get('cashflow')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({
    summary:
      'Flujo de caja agregado en tiempo real, CxC/CxP, desglose por categoría y balance por ceremonia',
  })
  getCashflow(
    @Query(new ZodValidationPipe(dateRangeQuerySchema)) query: DateRangeQueryInput,
  ) {
    return this.financeService.getCashflow(query);
  }

  @Get('export/csv')
  @RequirePermissions(PERMISSIONS.FINANCE_EXPORT)
  @ApiOperation({
    summary:
      'Exporta libro financiero en CSV UTF-8 con BOM y neutralización anti-inyección de fórmulas',
  })
  async exportCsv(
    @Query(new ZodValidationPipe(dateRangeQuerySchema)) query: DateRangeQueryInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
    @Res() res: Response,
  ) {
    const csv = await this.financeService.exportCsv(query, actor, this.extractMeta(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="finanzas-suma-kaugsai.csv"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(csv);
  }

  @Get('marketplace-overview')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.PARTNER_FINANCE_MANAGE,
    PERMISSIONS.PARTNER_FINANCE_READ_OWN,
  )
  @ApiOperation({
    summary:
      'Resumen financiero del marketplace: comisiones de Suma Kaugsai, mensualidades y saldos por girar (propios para aliados)',
  })
  getMarketplaceOverview(@CurrentUser() actor: AuthenticatedUser) {
    return this.partnerFinanceService.getMarketplaceOverview(actor);
  }

  @Post('monthly-charges/generate')
  @RequireAnyPermission(PERMISSIONS.PARTNER_FINANCE_MANAGE, PERMISSIONS.FINANCE_INCOMES_MANAGE)
  @ApiOperation({
    summary: 'Genera cargos mensuales de servicios adicionales activos para un periodo YYYY-MM',
  })
  generateMonthlyCharges(
    @Body(new ZodValidationPipe(generateMonthlyChargesSchema)) body: GenerateMonthlyChargesInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.partnerFinanceService.generateMonthlyCharges(body, actor, this.extractMeta(req));
  }

  @Patch('monthly-charges/:id/status')
  @RequireAnyPermission(PERMISSIONS.PARTNER_FINANCE_MANAGE, PERMISSIONS.FINANCE_INCOMES_MANAGE)
  @ApiOperation({
    summary:
      'Actualiza el estado de un cargo mensual (pagado/descontado crea ingreso automático en ING_SERVICIOS_MENSUALES)',
  })
  updateMonthlyChargeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateMonthlyChargeStatusSchema))
    body: UpdateMonthlyChargeStatusInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.partnerFinanceService.updateMonthlyChargeStatus(
      id,
      body,
      actor,
      this.extractMeta(req),
    );
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
