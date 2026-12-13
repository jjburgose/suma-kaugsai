import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BankAccountType,
  DocumentVerificationStatus,
  LegalPersonType,
  type Prisma,
  TaxRegime,
} from '@prisma/client';
import {
  PERMISSIONS,
  type BankAccountItem,
  type BankAccountType as SharedBankAccountType,
  type BillingProfileItem,
  type DocumentVerificationStatus as SharedDocumentVerificationStatus,
  type LegalPersonType as SharedLegalPersonType,
  type TaxRegime as SharedTaxRegime,
} from '@suma-kaugsai/shared-types';
import type {
  AssignEntityBillingInput,
  CreateBankAccountInput,
  CreateBillingProfileInput,
  UpdateBillingProfileInput,
  VerifyBillingDocumentInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

const ALLOWED_BILLING_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_BILLING_DOC_BYTES = 8 * 1024 * 1024; // 8 MB

const BILLING_PROFILE_INCLUDE = {
  user: {
    select: {
      email: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  bankAccounts: {
    where: { deletedAt: null },
    orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
  },
  stores: {
    where: { deletedAt: null },
    select: { id: true, name: true },
  },
  cabinHosts: {
    where: { deletedAt: null },
    select: { id: true, name: true },
  },
} satisfies Prisma.BillingProfileInclude;

type BillingProfileWithRelations = Prisma.BillingProfileGetPayload<{
  include: typeof BILLING_PROFILE_INCLUDE;
}>;

@Injectable()
export class BillingService {
  private readonly privateStorageRoot = path.resolve(process.cwd(), 'storage', 'private', 'billing');

  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: HealthCryptoService,
    private readonly auditService: AuditService,
  ) {}

  async listProfiles(actor: AuthenticatedUser): Promise<BillingProfileItem[]> {
    const canReadAll =
      actor.permissionSet.has(PERMISSIONS.BILLING_READ_ALL) ||
      actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY);

    const rows = await this.prisma.billingProfile.findMany({
      where: {
        deletedAt: null,
        ...(canReadAll ? {} : { userId: actor.id }),
      },
      include: BILLING_PROFILE_INCLUDE,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((row) => this.mapProfile(row));
  }

  async createProfile(
    input: CreateBillingProfileInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BillingProfileItem> {
    const created = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.billingProfile.updateMany({
          where: { userId: actor.id, deletedAt: null, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.billingProfile.create({
        data: {
          userId: actor.id,
          label: input.label.trim(),
          personType: input.personType as LegalPersonType,
          documentType: input.documentType.trim().toUpperCase(),
          documentNumber: input.documentNumber.trim(),
          verificationDigit: input.verificationDigit?.trim() || null,
          legalName: input.legalName.trim(),
          taxRegime: input.taxRegime as TaxRegime,
          ciiuCode: input.ciiuCode?.trim() || null,
          billingEmail: input.billingEmail.trim().toLowerCase(),
          billingPhone: input.billingPhone?.trim() || null,
          fiscalAddress: input.fiscalAddress.trim(),
          city: input.city.trim(),
          department: input.department?.trim() || null,
          verificationStatus: DocumentVerificationStatus.pendiente_revision,
          isDefault: Boolean(input.isDefault),
        },
        include: BILLING_PROFILE_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BILLING_PROFILE_CREATED',
      entityName: 'BillingProfile',
      entityId: created.id,
      outcome: 'success',
      after: {
        label: created.label,
        personType: created.personType,
        documentType: created.documentType,
        taxRegime: created.taxRegime,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapProfile(created);
  }

  async updateProfile(
    id: string,
    input: UpdateBillingProfileInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BillingProfileItem> {
    const canManageAll =
      actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY) ||
      actor.permissionSet.has(PERMISSIONS.BILLING_READ_ALL);

    const existing = await this.prisma.billingProfile.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de facturación no encontrado.',
      });
    }
    if (!canManageAll && existing.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'BILLING_OWNERSHIP_REQUIRED',
        message: 'Solo puedes modificar tus propios perfiles de facturación.',
      });
    }

    const fiscalChanged =
      (input.documentNumber !== undefined && input.documentNumber !== existing.documentNumber) ||
      (input.legalName !== undefined && input.legalName !== existing.legalName) ||
      (input.taxRegime !== undefined && input.taxRegime !== existing.taxRegime);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.billingProfile.updateMany({
          where: { userId: existing.userId, deletedAt: null, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      return tx.billingProfile.update({
        where: { id },
        data: {
          ...(input.label !== undefined ? { label: input.label.trim() } : {}),
          ...(input.personType !== undefined
            ? { personType: input.personType as LegalPersonType }
            : {}),
          ...(input.documentType !== undefined
            ? { documentType: input.documentType.trim().toUpperCase() }
            : {}),
          ...(input.documentNumber !== undefined
            ? { documentNumber: input.documentNumber.trim() }
            : {}),
          ...(input.verificationDigit !== undefined
            ? { verificationDigit: input.verificationDigit.trim() || null }
            : {}),
          ...(input.legalName !== undefined ? { legalName: input.legalName.trim() } : {}),
          ...(input.taxRegime !== undefined ? { taxRegime: input.taxRegime as TaxRegime } : {}),
          ...(input.ciiuCode !== undefined ? { ciiuCode: input.ciiuCode.trim() || null } : {}),
          ...(input.billingEmail !== undefined
            ? { billingEmail: input.billingEmail.trim().toLowerCase() }
            : {}),
          ...(input.billingPhone !== undefined
            ? { billingPhone: input.billingPhone.trim() || null }
            : {}),
          ...(input.fiscalAddress !== undefined
            ? { fiscalAddress: input.fiscalAddress.trim() }
            : {}),
          ...(input.city !== undefined ? { city: input.city.trim() } : {}),
          ...(input.department !== undefined
            ? { department: input.department.trim() || null }
            : {}),
          ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
          ...(fiscalChanged && !canManageAll
            ? { verificationStatus: DocumentVerificationStatus.pendiente_revision }
            : {}),
        },
        include: BILLING_PROFILE_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BILLING_PROFILE_UPDATED',
      entityName: 'BillingProfile',
      entityId: updated.id,
      outcome: 'success',
      after: { label: updated.label, verificationStatus: updated.verificationStatus },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapProfile(updated);
  }

  async uploadProfileDocument(
    profileId: string,
    docType: 'rut' | 'chamber',
    file: Express.Multer.File,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BillingProfileItem> {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Debes adjuntar un archivo PDF o imagen (JPG/PNG/WebP).',
      });
    }
    if (!ALLOWED_BILLING_MIMES.has(file.mimetype)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Formato no permitido. Usa PDF, JPG, PNG o WebP.',
      });
    }
    if (file.size > MAX_BILLING_DOC_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'El documento supera el tamaño máximo de 8 MB.',
      });
    }

    const canManageAll = actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY);
    const existing = await this.prisma.billingProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de facturación no encontrado.',
      });
    }
    if (!canManageAll && existing.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'BILLING_OWNERSHIP_REQUIRED',
        message: 'Solo puedes cargar soportes en tus propios perfiles de facturación.',
      });
    }

    await fs.mkdir(this.privateStorageRoot, { recursive: true });
    const ext = file.mimetype === 'application/pdf' ? '.pdf' : path.extname(file.originalname) || '.bin';
    const safeFileName = `${profileId}_${docType}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    const fullPath = path.join(this.privateStorageRoot, safeFileName);
    await fs.writeFile(fullPath, file.buffer);

    const updated = await this.prisma.billingProfile.update({
      where: { id: profileId },
      data: {
        ...(docType === 'rut'
          ? { rutStorageKey: safeFileName }
          : { chamberStorageKey: safeFileName }),
        verificationStatus: DocumentVerificationStatus.pendiente_revision,
      },
      include: BILLING_PROFILE_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BILLING_DOCUMENT_UPLOADED',
      entityName: 'BillingProfile',
      entityId: profileId,
      outcome: 'success',
      after: { docType, sizeBytes: file.size },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapProfile(updated);
  }

  async getProfileDocumentFile(
    profileId: string,
    docType: 'rut' | 'chamber',
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
    const canReadAll =
      actor.permissionSet.has(PERMISSIONS.BILLING_READ_ALL) ||
      actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY);

    const existing = await this.prisma.billingProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de facturación no encontrado.',
      });
    }
    if (!canReadAll && existing.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'BILLING_OWNERSHIP_REQUIRED',
        message: 'No tienes permiso para descargar este documento fiscal.',
      });
    }

    const storageKey = docType === 'rut' ? existing.rutStorageKey : existing.chamberStorageKey;
    if (!storageKey) {
      throw new NotFoundException({
        code: 'DOCUMENT_NOT_FOUND',
        message: 'Este perfil aún no tiene cargado ese documento.',
      });
    }

    const safeBase = path.basename(storageKey);
    const fullPath = path.join(this.privateStorageRoot, safeBase);
    const buffer = await fs.readFile(fullPath).catch(() => null);
    if (!buffer) {
      throw new NotFoundException({
        code: 'DOCUMENT_FILE_MISSING',
        message: 'El archivo privado no se encontró en almacenamiento.',
      });
    }

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BILLING_DOCUMENT_DOWNLOADED',
      entityName: 'BillingProfile',
      entityId: profileId,
      outcome: 'success',
      after: { docType },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const ext = path.extname(safeBase).toLowerCase();
    const contentType =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';

    return {
      buffer,
      filename: `${docType}-${existing.documentNumber}${ext}`,
      contentType,
    };
  }

  async verifyProfile(
    profileId: string,
    input: VerifyBillingDocumentInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BillingProfileItem> {
    const existing = await this.prisma.billingProfile.findFirst({
      where: { id: profileId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de facturación no encontrado.',
      });
    }

    const updated = await this.prisma.billingProfile.update({
      where: { id: profileId },
      data: {
        verificationStatus: input.verificationStatus as DocumentVerificationStatus,
        verificationNotes: input.verificationNotes?.trim() || null,
        verifiedById: actor.id,
        verifiedAt: input.verificationStatus === 'verificado' ? new Date() : null,
      },
      include: BILLING_PROFILE_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BILLING_PROFILE_VERIFIED',
      entityName: 'BillingProfile',
      entityId: profileId,
      outcome: 'success',
      after: {
        verificationStatus: updated.verificationStatus,
        verificationNotes: updated.verificationNotes,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapProfile(updated);
  }

  async addBankAccount(
    profileId: string,
    input: CreateBankAccountInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BankAccountItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY);
    const profile = await this.prisma.billingProfile.findFirst({
      where: { id: profileId, deletedAt: null },
      select: { id: true, userId: true },
    });
    if (!profile) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de facturación no encontrado.',
      });
    }
    if (!canManageAll && profile.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'BILLING_OWNERSHIP_REQUIRED',
        message: 'Solo puedes agregar cuentas bancarias a tus propios perfiles.',
      });
    }

    const normalizedDigits = input.accountNumber.replace(/[^0-9]/g, '');
    if (normalizedDigits.length < 6) {
      throw new BadRequestException({
        code: 'INVALID_ACCOUNT_NUMBER',
        message: 'El número de cuenta debe tener al menos 6 dígitos.',
      });
    }
    const last4 = normalizedDigits.slice(-4);
    const aadContext = `bank-account:${profileId}:${input.holderDocumentNumber.trim()}`;
    const envelope = this.cryptoService.encryptJson(
      { accountNumber: input.accountNumber.trim() },
      aadContext,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.bankAccount.updateMany({
          where: { billingProfileId: profileId, deletedAt: null, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      return tx.bankAccount.create({
        data: {
          billingProfileId: profileId,
          bankName: input.bankName.trim(),
          accountType: input.accountType as BankAccountType,
          encryptedAccountNumber: envelope.encryptedPayload,
          encryptedDek: envelope.encryptedDek,
          iv: envelope.iv,
          authTag: envelope.authTag,
          keyVersion: envelope.keyVersion,
          accountLast4: last4,
          holderName: input.holderName.trim(),
          holderDocumentType: input.holderDocumentType.trim().toUpperCase(),
          holderDocumentNumber: input.holderDocumentNumber.trim(),
          interbankKey: input.interbankKey?.trim() || null,
          isPrimary: Boolean(input.isPrimary),
          verificationStatus: DocumentVerificationStatus.pendiente_revision,
        },
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BANK_ACCOUNT_CREATED',
      entityName: 'BankAccount',
      entityId: created.id,
      outcome: 'success',
      after: {
        billingProfileId: profileId,
        bankName: created.bankName,
        accountType: created.accountType,
        accountLast4: created.accountLast4,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapBankAccount(created);
  }

  async deleteBankAccount(
    accountId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY);
    const existing = await this.prisma.bankAccount.findFirst({
      where: { id: accountId, deletedAt: null },
      include: { billingProfile: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cuenta bancaria no encontrada.',
      });
    }
    if (!canManageAll && existing.billingProfile.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'BILLING_OWNERSHIP_REQUIRED',
        message: 'Solo puedes eliminar tus propias cuentas bancarias.',
      });
    }

    await this.prisma.bankAccount.update({
      where: { id: accountId },
      data: { deletedAt: new Date(), isPrimary: false },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BANK_ACCOUNT_DELETED',
      entityName: 'BankAccount',
      entityId: accountId,
      outcome: 'success',
      after: { bankName: existing.bankName, accountLast4: existing.accountLast4 },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Cuenta bancaria retirada correctamente.' };
  }

  async verifyBankAccount(
    accountId: string,
    input: VerifyBillingDocumentInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<BankAccountItem> {
    const existing = await this.prisma.bankAccount.findFirst({
      where: { id: accountId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cuenta bancaria no encontrada.',
      });
    }

    const updated = await this.prisma.bankAccount.update({
      where: { id: accountId },
      data: {
        verificationStatus: input.verificationStatus as DocumentVerificationStatus,
        verificationNotes: input.verificationNotes?.trim() || null,
        verifiedById: actor.id,
        verifiedAt: input.verificationStatus === 'verificado' ? new Date() : null,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'BANK_ACCOUNT_VERIFIED',
      entityName: 'BankAccount',
      entityId: accountId,
      outcome: 'success',
      after: {
        bankName: updated.bankName,
        accountLast4: updated.accountLast4,
        verificationStatus: updated.verificationStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapBankAccount(updated);
  }

  async assignEntityBilling(
    input: AssignEntityBillingInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const canManageAll =
      actor.permissionSet.has(PERMISSIONS.BILLING_VERIFY) ||
      actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_HOSTS_MANAGE);

    if (input.billingProfileId) {
      const profile = await this.prisma.billingProfile.findFirst({
        where: { id: input.billingProfileId, deletedAt: null },
        select: { id: true, userId: true },
      });
      if (!profile) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Perfil de facturación no encontrado.',
        });
      }
      if (!canManageAll && profile.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'BILLING_OWNERSHIP_REQUIRED',
          message: 'Solo puedes asignar tus propios perfiles de facturación.',
        });
      }
    }

    if (input.entityType === 'tienda') {
      const store = await this.prisma.store.findFirst({
        where: { id: input.entityId, deletedAt: null },
        select: { id: true, userId: true, name: true },
      });
      if (!store) {
        throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message: 'Tienda no encontrada.' });
      }
      if (!canManageAll && store.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes configurar la facturación de tus propias tiendas.',
        });
      }
      await this.prisma.store.update({
        where: { id: store.id },
        data: { billingProfileId: input.billingProfileId },
      });
    } else {
      const host = await this.prisma.cabinHost.findFirst({
        where: { id: input.entityId, deletedAt: null },
        select: { id: true, userId: true, name: true },
      });
      if (!host) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Entidad de cabañas no encontrada.',
        });
      }
      if (!canManageAll && host.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'CABIN_HOST_OWNERSHIP_REQUIRED',
          message: 'Solo puedes configurar la facturación de tus propias entidades de cabañas.',
        });
      }
      await this.prisma.cabinHost.update({
        where: { id: host.id },
        data: { billingProfileId: input.billingProfileId },
      });
    }

    await this.auditService.record({
      userId: actor.id,
      module: 'billing',
      action: 'ENTITY_BILLING_ASSIGNED',
      entityName: input.entityType === 'tienda' ? 'Store' : 'CabinHost',
      entityId: input.entityId,
      outcome: 'success',
      after: { billingProfileId: input.billingProfileId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Perfil de facturación vinculado correctamente.' };
  }

  private mapBankAccount(row: BillingProfileWithRelations['bankAccounts'][number]): BankAccountItem {
    return {
      id: row.id,
      billingProfileId: row.billingProfileId,
      bankName: row.bankName,
      accountType: row.accountType as SharedBankAccountType,
      accountLast4: row.accountLast4,
      accountMasked: `•••• ${row.accountLast4}`,
      holderName: row.holderName,
      holderDocumentType: row.holderDocumentType,
      holderDocumentNumber: row.holderDocumentNumber,
      interbankKey: row.interbankKey,
      hasCertificateDocument: Boolean(row.certificateStorageKey),
      isPrimary: row.isPrimary,
      verificationStatus: row.verificationStatus as SharedDocumentVerificationStatus,
      verificationNotes: row.verificationNotes,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapProfile(row: BillingProfileWithRelations): BillingProfileItem {
    return {
      id: row.id,
      userId: row.userId,
      userEmail: row.user.email,
      userName: row.user.profile
        ? `${row.user.profile.firstName} ${row.user.profile.lastName}`.trim()
        : row.user.email,
      label: row.label,
      personType: row.personType as SharedLegalPersonType,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      verificationDigit: row.verificationDigit,
      legalName: row.legalName,
      taxRegime: row.taxRegime as SharedTaxRegime,
      ciiuCode: row.ciiuCode,
      billingEmail: row.billingEmail,
      billingPhone: row.billingPhone,
      fiscalAddress: row.fiscalAddress,
      city: row.city,
      department: row.department,
      hasRutDocument: Boolean(row.rutStorageKey),
      hasChamberDocument: Boolean(row.chamberStorageKey),
      verificationStatus: row.verificationStatus as SharedDocumentVerificationStatus,
      verificationNotes: row.verificationNotes,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      isDefault: row.isDefault,
      bankAccounts: row.bankAccounts.map((acc) => this.mapBankAccount(acc)),
      linkedStores: row.stores,
      linkedCabinHosts: row.cabinHosts,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
