import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FinancialCategoryType,
  FinancialEntryStatus,
  PaymentMethod,
  Prisma,
  ReservationStatus,
} from '@prisma/client';
import type {
  CashflowSummary,
  CeremonyFinancialBalance,
  ExpenseItem,
  FinancialCategoryItem,
  IncomeItem,
  PaginatedResult,
} from '@suma-kaugsai/shared-types';
import type {
  CreateExpenseInput,
  CreateIncomeInput,
  UpdateFinancialEntryStatusInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

export interface ListFinanceEntriesQuery {
  page: number;
  limit: number;
  status?: FinancialEntryStatus;
  categoryId?: string;
  ceremonyId?: string;
  supplierId?: string;
  from?: string;
  to?: string;
  search?: string;
}

export interface DateRangeQuery {
  from?: string;
  to?: string;
}

const INCOME_INCLUDE = {
  category: { select: { id: true, code: true, name: true } },
  ceremony: { select: { id: true, title: true } },
  recordedBy: { select: { email: true } },
} satisfies Prisma.IncomeInclude;

const EXPENSE_INCLUDE = {
  category: { select: { id: true, code: true, name: true } },
  ceremony: { select: { id: true, title: true } },
  supplier: { select: { id: true, name: true } },
  recordedBy: { select: { email: true } },
} satisfies Prisma.ExpenseInclude;

type IncomeRow = Prisma.IncomeGetPayload<{ include: typeof INCOME_INCLUDE }>;
type ExpenseRow = Prisma.ExpenseGetPayload<{ include: typeof EXPENSE_INCLUDE }>;

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listCategories(type?: FinancialCategoryType): Promise<FinancialCategoryItem[]> {
    const rows = await this.prisma.financialCategory.findMany({
      where: {
        isActive: true,
        ...(type ? { type } : {}),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });

    return rows.map((c) => ({
      id: c.id,
      type: c.type,
      code: c.code,
      name: c.name,
      description: c.description,
      isActive: c.isActive,
    }));
  }

  async listIncomes(query: ListFinanceEntriesQuery): Promise<PaginatedResult<IncomeItem>> {
    const where: Prisma.IncomeWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.ceremonyId) where.ceremonyId = query.ceremonyId;
    if (query.from || query.to) {
      where.occurredAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { concept: { contains: term } },
        { notes: { contains: term } },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.income.count({ where }),
      this.prisma.income.findMany({
        where,
        include: INCOME_INCLUDE,
        orderBy: { occurredAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: rows.map((r) => this.mapIncome(r)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async createIncome(
    input: CreateIncomeInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<IncomeItem> {
    const category = await this.prisma.financialCategory.findFirst({
      where: { id: input.categoryId, type: FinancialCategoryType.ingreso, isActive: true },
    });
    if (!category) {
      throw new BadRequestException({
        code: 'INVALID_FINANCIAL_CATEGORY',
        message: 'La categoría seleccionada no existe o no corresponde a un ingreso.',
      });
    }

    if (input.ceremonyId) {
      const ceremony = await this.prisma.ceremony.findFirst({
        where: { id: input.ceremonyId, deletedAt: null },
        select: { id: true },
      });
      if (!ceremony) {
        throw new NotFoundException({
          code: 'CEREMONY_NOT_FOUND',
          message: 'Ceremonia asociada no encontrada.',
        });
      }
    }

    const created = await this.prisma.income.create({
      data: {
        categoryId: input.categoryId,
        ceremonyId: input.ceremonyId ?? null,
        sourceType: input.sourceType,
        concept: input.concept.trim(),
        amount: new Prisma.Decimal(Number(input.amount.toFixed(2))),
        currency: input.currency,
        paymentMethod: (input.paymentMethod as PaymentMethod | null | undefined) ?? null,
        status: input.status as FinancialEntryStatus,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
        recordedById: actor.id,
        notes: input.notes?.trim() || null,
      },
      include: INCOME_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'INCOME_CREATED',
      entityName: 'Income',
      entityId: created.id,
      outcome: 'success',
      after: {
        concept: created.concept,
        amount: Number(created.amount),
        status: created.status,
        ceremonyId: created.ceremonyId,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapIncome(created);
  }

  async updateIncomeStatus(
    id: string,
    input: UpdateFinancialEntryStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<IncomeItem> {
    const existing = await this.prisma.income.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ingreso no encontrado.',
      });
    }

    const updated = await this.prisma.income.update({
      where: { id },
      data: {
        status: input.status as FinancialEntryStatus,
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
      },
      include: INCOME_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'INCOME_STATUS_UPDATED',
      entityName: 'Income',
      entityId: id,
      outcome: 'success',
      before: { status: existing.status },
      after: { status: updated.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapIncome(updated);
  }

  async listExpenses(query: ListFinanceEntriesQuery): Promise<PaginatedResult<ExpenseItem>> {
    const where: Prisma.ExpenseWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.ceremonyId) where.ceremonyId = query.ceremonyId;
    if (query.supplierId) where.supplierId = query.supplierId;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { concept: { contains: term } },
        { notes: { contains: term } },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({
        where,
        include: EXPENSE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: rows.map((r) => this.mapExpense(r)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async createExpense(
    input: CreateExpenseInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ExpenseItem> {
    const category = await this.prisma.financialCategory.findFirst({
      where: { id: input.categoryId, type: FinancialCategoryType.egreso, isActive: true },
    });
    if (!category) {
      throw new BadRequestException({
        code: 'INVALID_FINANCIAL_CATEGORY',
        message: 'La categoría seleccionada no existe o no corresponde a un egreso.',
      });
    }

    if (input.ceremonyId) {
      const ceremony = await this.prisma.ceremony.findFirst({
        where: { id: input.ceremonyId, deletedAt: null },
        select: { id: true },
      });
      if (!ceremony) {
        throw new NotFoundException({
          code: 'CEREMONY_NOT_FOUND',
          message: 'Ceremonia asociada no encontrada.',
        });
      }
    }

    if (input.supplierId) {
      const supplier = await this.prisma.supplier.findFirst({
        where: { id: input.supplierId, deletedAt: null },
        select: { id: true },
      });
      if (!supplier) {
        throw new NotFoundException({
          code: 'SUPPLIER_NOT_FOUND',
          message: 'Proveedor asociado no encontrado.',
        });
      }
    }

    const status = input.status as FinancialEntryStatus;
    const paidAt = input.paidAt
      ? new Date(input.paidAt)
      : status === FinancialEntryStatus.pagado
        ? new Date()
        : null;

    const created = await this.prisma.expense.create({
      data: {
        categoryId: input.categoryId,
        ceremonyId: input.ceremonyId ?? null,
        supplierId: input.supplierId ?? null,
        concept: input.concept.trim(),
        amount: new Prisma.Decimal(Number(input.amount.toFixed(2))),
        currency: input.currency,
        paymentMethod: (input.paymentMethod as PaymentMethod | null | undefined) ?? null,
        status,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        paidAt,
        recordedById: actor.id,
        notes: input.notes?.trim() || null,
      },
      include: EXPENSE_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'EXPENSE_CREATED',
      entityName: 'Expense',
      entityId: created.id,
      outcome: 'success',
      after: {
        concept: created.concept,
        amount: Number(created.amount),
        status: created.status,
        ceremonyId: created.ceremonyId,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapExpense(created);
  }

  async updateExpenseStatus(
    id: string,
    input: UpdateFinancialEntryStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ExpenseItem> {
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Egreso no encontrado.',
      });
    }

    const nextStatus = input.status as FinancialEntryStatus;
    const updated = await this.prisma.expense.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(nextStatus === FinancialEntryStatus.pagado && !existing.paidAt
          ? { paidAt: new Date() }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
      },
      include: EXPENSE_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'EXPENSE_STATUS_UPDATED',
      entityName: 'Expense',
      entityId: id,
      outcome: 'success',
      before: { status: existing.status },
      after: { status: updated.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapExpense(updated);
  }

  async getCashflow(range: DateRangeQuery): Promise<CashflowSummary> {
    const incomeWhere: Prisma.IncomeWhereInput = {
      status: { not: FinancialEntryStatus.anulado },
      ...(range.from || range.to
        ? {
            occurredAt: {
              ...(range.from ? { gte: new Date(range.from) } : {}),
              ...(range.to ? { lte: new Date(range.to) } : {}),
            },
          }
        : {}),
    };

    const expenseWhere: Prisma.ExpenseWhereInput = {
      status: { not: FinancialEntryStatus.anulado },
      ...(range.from || range.to
        ? {
            createdAt: {
              ...(range.from ? { gte: new Date(range.from) } : {}),
              ...(range.to ? { lte: new Date(range.to) } : {}),
            },
          }
        : {}),
    };

    const [incomes, expenses, ceremonies] = await this.prisma.$transaction([
      this.prisma.income.findMany({
        where: incomeWhere,
        select: {
          amount: true,
          status: true,
          ceremonyId: true,
          category: { select: { code: true, name: true } },
        },
      }),
      this.prisma.expense.findMany({
        where: expenseWhere,
        select: {
          amount: true,
          status: true,
          ceremonyId: true,
          category: { select: { code: true, name: true } },
        },
      }),
      this.prisma.ceremony.findMany({
        where: { deletedAt: null },
        orderBy: { startAt: 'desc' },
        take: 50,
        select: {
          id: true,
          title: true,
          startAt: true,
          _count: {
            select: {
              reservations: {
                where: {
                  deletedAt: null,
                  status: {
                    notIn: [ReservationStatus.cancelada, ReservationStatus.rechazada],
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    let totalIncomesPaid = 0;
    let receivablesPending = 0;
    const incomeCatMap = new Map<string, { categoryCode: string; categoryName: string; total: number }>();
    const ceremonyIncomeMap = new Map<string, number>();

    for (const inc of incomes) {
      const amount = Number(inc.amount);
      if (inc.status === FinancialEntryStatus.pagado) {
        totalIncomesPaid += amount;
        const curr = incomeCatMap.get(inc.category.code) ?? {
          categoryCode: inc.category.code,
          categoryName: inc.category.name,
          total: 0,
        };
        curr.total = Number((curr.total + amount).toFixed(2));
        incomeCatMap.set(inc.category.code, curr);

        if (inc.ceremonyId) {
          ceremonyIncomeMap.set(
            inc.ceremonyId,
            Number(((ceremonyIncomeMap.get(inc.ceremonyId) ?? 0) + amount).toFixed(2)),
          );
        }
      } else if (
        inc.status === FinancialEntryStatus.pendiente ||
        inc.status === FinancialEntryStatus.parcial
      ) {
        receivablesPending += amount;
      }
    }

    let totalExpensesPaid = 0;
    let payablesPending = 0;
    const expenseCatMap = new Map<string, { categoryCode: string; categoryName: string; total: number }>();
    const ceremonyExpenseMap = new Map<string, number>();

    for (const exp of expenses) {
      const amount = Number(exp.amount);
      if (exp.status === FinancialEntryStatus.pagado) {
        totalExpensesPaid += amount;
        const curr = expenseCatMap.get(exp.category.code) ?? {
          categoryCode: exp.category.code,
          categoryName: exp.category.name,
          total: 0,
        };
        curr.total = Number((curr.total + amount).toFixed(2));
        expenseCatMap.set(exp.category.code, curr);

        if (exp.ceremonyId) {
          ceremonyExpenseMap.set(
            exp.ceremonyId,
            Number(((ceremonyExpenseMap.get(exp.ceremonyId) ?? 0) + amount).toFixed(2)),
          );
        }
      } else if (
        exp.status === FinancialEntryStatus.pendiente ||
        exp.status === FinancialEntryStatus.parcial
      ) {
        payablesPending += amount;
      }
    }

    const ceremonyBalances: CeremonyFinancialBalance[] = ceremonies.map((cer) => {
      const incTotal = ceremonyIncomeMap.get(cer.id) ?? 0;
      const expTotal = ceremonyExpenseMap.get(cer.id) ?? 0;
      return {
        ceremonyId: cer.id,
        ceremonyTitle: cer.title,
        ceremonyStartAt: cer.startAt.toISOString(),
        totalIncomes: incTotal,
        totalExpenses: expTotal,
        netBalance: Number((incTotal - expTotal).toFixed(2)),
        reservationsCount: cer._count.reservations,
      };
    });

    return {
      totals: {
        totalIncomesPaid: Number(totalIncomesPaid.toFixed(2)),
        totalExpensesPaid: Number(totalExpensesPaid.toFixed(2)),
        netCashflow: Number((totalIncomesPaid - totalExpensesPaid).toFixed(2)),
        receivablesPending: Number(receivablesPending.toFixed(2)),
        payablesPending: Number(payablesPending.toFixed(2)),
      },
      incomesByCategory: Array.from(incomeCatMap.values()),
      expensesByCategory: Array.from(expenseCatMap.values()),
      ceremonyBalances,
    };
  }

  async exportCsv(
    range: DateRangeQuery,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<string> {
    const [incomes, expenses] = await this.prisma.$transaction([
      this.prisma.income.findMany({
        where:
          range.from || range.to
            ? {
                occurredAt: {
                  ...(range.from ? { gte: new Date(range.from) } : {}),
                  ...(range.to ? { lte: new Date(range.to) } : {}),
                },
              }
            : undefined,
        include: INCOME_INCLUDE,
        orderBy: { occurredAt: 'desc' },
      }),
      this.prisma.expense.findMany({
        where:
          range.from || range.to
            ? {
                createdAt: {
                  ...(range.from ? { gte: new Date(range.from) } : {}),
                  ...(range.to ? { lte: new Date(range.to) } : {}),
                },
              }
            : undefined,
        include: EXPENSE_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const headers = [
      'Tipo',
      'Fecha',
      'Categoria',
      'Ceremonia',
      'Concepto',
      'Estado',
      'MetodoPago',
      'Monto',
      'Moneda',
      'Responsable',
      'Notas',
    ];

    const lines: string[] = [headers.map((h) => this.escapeCsvCell(h)).join(',')];

    for (const inc of incomes) {
      lines.push(
        [
          'INGRESO',
          inc.occurredAt.toISOString(),
          inc.category.name,
          inc.ceremony?.title ?? '',
          inc.concept,
          inc.status,
          inc.paymentMethod ?? '',
          Number(inc.amount).toFixed(2),
          inc.currency,
          inc.recordedBy.email,
          inc.notes ?? '',
        ]
          .map((v) => this.escapeCsvCell(v))
          .join(','),
      );
    }

    for (const exp of expenses) {
      lines.push(
        [
          'EGRESO',
          (exp.paidAt ?? exp.createdAt).toISOString(),
          exp.category.name,
          exp.ceremony?.title ?? '',
          exp.concept,
          exp.status,
          exp.paymentMethod ?? '',
          (-Number(exp.amount)).toFixed(2),
          exp.currency,
          exp.recordedBy.email,
          exp.notes ?? '',
        ]
          .map((v) => this.escapeCsvCell(v))
          .join(','),
      );
    }

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'FINANCE_CSV_EXPORTED',
      entityName: 'FinanceReport',
      entityId: 'csv',
      outcome: 'success',
      after: {
        incomesCount: incomes.length,
        expensesCount: expenses.length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    // UTF-8 BOM para correcta apertura en Excel con acentos
    return `\uFEFF${lines.join('\r\n')}\r\n`;
  }

  /**
   * Escapa celdas CSV y neutraliza inyección de fórmulas (=, +, -, @, tab, CR).
   */
  private escapeCsvCell(rawValue: string | number): string {
    let str = String(rawValue ?? '');
    if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
      str = `'${str}`;
    }
    const escaped = str.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  private mapIncome(row: IncomeRow): IncomeItem {
    return {
      id: row.id,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      categoryCode: row.category.code,
      paymentId: row.paymentId,
      ceremonyId: row.ceremonyId,
      ceremonyTitle: row.ceremony?.title ?? null,
      sourceType: row.sourceType,
      concept: row.concept,
      amount: Number(row.amount),
      currency: row.currency,
      paymentMethod: row.paymentMethod,
      status: row.status,
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
      occurredAt: row.occurredAt.toISOString(),
      recordedByEmail: row.recordedBy.email,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private mapExpense(row: ExpenseRow): ExpenseItem {
    return {
      id: row.id,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      categoryCode: row.category.code,
      ceremonyId: row.ceremonyId,
      ceremonyTitle: row.ceremony?.title ?? null,
      supplierId: row.supplierId,
      supplierName: row.supplier?.name ?? null,
      concept: row.concept,
      amount: Number(row.amount),
      currency: row.currency,
      paymentMethod: row.paymentMethod,
      status: row.status,
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
      paidAt: row.paidAt ? row.paidAt.toISOString() : null,
      recordedByEmail: row.recordedBy.email,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
