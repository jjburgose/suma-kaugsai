import {
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import {
  AddonScope,
  AddonSubscriptionStatus,
  ApprovalStatus,
  ConsentType,
  NotificationChannel,
  NotificationStatus,
  PartnerEntityType,
  Prisma,
} from '@prisma/client';
import {
  ActivatePartnerRoleResponse,
  AuthSessionResponse,
  AuthUser,
  DEFAULT_CABIN_HOST_CAPABILITIES,
  DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES,
  DEFAULT_STORE_CAPABILITIES,
  EmailVerificationStatusResponse,
  PartnerEntityCreationSummary,
  PermissionCode,
  ROLE_CODES,
  SendEmailVerificationResponse,
  VerifyEmailResponse,
} from '@suma-kaugsai/shared-types';
import type {
  ActivatePartnerRoleInput,
  ForgotPasswordInput,
  InitialCabinHostRegistrationInput,
  InitialCulturalOrganizerRegistrationInput,
  InitialStoreRegistrationInput,
  LoginInput,
  RegisterInput,
  ResendEmailVerificationInput,
  ResetPasswordInput,
  UpdateOwnProfileInput,
  VerifyEmailInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { JwtAccessPayload } from '../../common/auth/auth.types';
import {
  INTERNAL_STAFF_ROLE_CODES,
  PARTNER_ROLE_CODES,
  resolveEmailVerificationMode,
} from '../../common/auth/email-verification.guard';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from './password.service';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCK_MINUTES = 15;
const PASSWORD_RESET_TTL_MINUTES = 30;
const DEFAULT_EMAIL_VERIFICATION_TTL_MINUTES = 15;
const EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS = 60;
const EMAIL_VERIFICATION_MAX_OTP_ATTEMPTS = 5;
const TERMS_VERSION = '1.0.0';
const TERMS_DOCUMENT_HASH = crypto
  .createHash('sha256')
  .update('SUMA_KAUGSAI_TERMINOS_Y_PRIVACIDAD_LEY_1581_V1.0.0')
  .digest('hex');

function slugifyEntityName(value: string, fallback: string): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  return clean || fallback;
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

export interface AuthSessionWithRefresh extends AuthSessionResponse {
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    const email = input.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Ya existe una cuenta registrada con este correo electrónico.',
      });
    }

    const accountTypes = new Set(input.accountTypes ?? ['participant']);
    const wantsStore = accountTypes.has('store_owner');
    const wantsCabin = accountTypes.has('cabin_host');
    const wantsEvents = accountTypes.has('event_organizer');

    const neededRoleCodes: string[] = [ROLE_CODES.PARTICIPANT];
    if (wantsStore) neededRoleCodes.push(ROLE_CODES.STORE_ADMIN);
    if (wantsCabin) neededRoleCodes.push(ROLE_CODES.CABIN_ADMIN);
    if (wantsEvents) neededRoleCodes.push(ROLE_CODES.EVENT_ORGANIZER);

    const resolvedRoles = await this.prisma.role.findMany({
      where: { code: { in: neededRoleCodes } },
      select: { id: true, code: true },
    });
    const roleIdByCode = new Map(resolvedRoles.map((r) => [r.code, r.id]));

    for (const code of neededRoleCodes) {
      if (!roleIdByCode.has(code)) {
        throw new InternalServerErrorException({
          code: 'SYSTEM_ROLE_MISSING',
          message: `El rol base ${code} no está configurado en el sistema. Ejecuta el seed inicial.`,
        });
      }
    }

    const passwordHash = await this.passwordService.hash(input.password);

    const txResult = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          isActive: true,
          emailVerified: false,
          lastLoginAt: new Date(),
          profile: {
            create: {
              firstName: input.firstName,
              lastName: input.lastName,
              phone: input.phone || null,
              marketingConsent: Boolean(input.marketingConsent),
            },
          },
          userRoles: {
            create: neededRoleCodes.map((code) => ({
              roleId: roleIdByCode.get(code)!,
            })),
          },
        },
        select: { id: true },
      });

      await tx.consent.create({
        data: {
          userId: user.id,
          type: ConsentType.terminos_y_privacidad,
          version: TERMS_VERSION,
          documentHash: TERMS_DOCUMENT_HASH,
          accepted: true,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });

      if (input.marketingConsent) {
        await tx.consent.create({
          data: {
            userId: user.id,
            type: ConsentType.comunicaciones_comerciales,
            version: TERMS_VERSION,
            documentHash: TERMS_DOCUMENT_HASH,
            accepted: true,
            ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
            userAgent: meta.userAgent?.slice(0, 255) ?? null,
          },
        });
      }

      let createdStore: PartnerEntityCreationSummary | null = null;
      let createdCabinHost: PartnerEntityCreationSummary | null = null;
      let createdCulturalOrganizer: PartnerEntityCreationSummary | null = null;

      if (wantsStore && input.initialStore) {
        createdStore = await this.createInitialStoreInTx(tx, user.id, input.initialStore, email, input.phone);
      }

      if (wantsCabin && input.initialCabinHost) {
        createdCabinHost = await this.createInitialCabinHostInTx(
          tx,
          user.id,
          input.initialCabinHost,
          email,
          input.phone,
        );
      }

      if (wantsEvents && input.initialCulturalOrganizer) {
        createdCulturalOrganizer = await this.createInitialCulturalOrganizerInTx(
          tx,
          user.id,
          input.initialCulturalOrganizer,
          email,
          input.phone,
        );
      }

      return {
        userId: user.id,
        createdStore,
        createdCabinHost,
        createdCulturalOrganizer,
      };
    });

    const authUser = await this.loadAuthUserOrThrow(txResult.userId);
    const session = await this.issueSession(authUser, meta);

    await this.auditService.record({
      userId: authUser.id,
      module: 'auth',
      action: 'REGISTER',
      entityName: 'User',
      entityId: authUser.id,
      outcome: 'success',
      after: {
        email: authUser.email,
        accountTypes: Array.from(accountTypes),
        roles: authUser.roles.map((r) => r.code),
        createdStoreId: txResult.createdStore?.id ?? null,
        createdCabinHostId: txResult.createdCabinHost?.id ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    // Emite correo híbrido de verificación (código OTP 6 dígitos + enlace 1 clic) sin bloquear el registro
    try {
      await this.issueEmailVerificationForUser(
        {
          id: authUser.id,
          email: authUser.email,
          firstName: authUser.profile?.firstName ?? input.firstName,
        },
        meta,
        { enforceCooldown: false },
      );
    } catch (err) {
      this.logger.warn(
        `No se pudo enviar verificación de correo inicial para ${authUser.email}: ${(err as Error).message}`,
      );
    }

    return session;
  }

  async activatePartnerRole(
    userId: string,
    input: ActivatePartnerRoleInput,
    meta: RequestMeta,
  ): Promise<ActivatePartnerRoleResponse> {
    const userRecord = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        profile: { select: { phone: true } },
      },
    });
    if (!userRecord) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Usuario no encontrado.',
      });
    }

    const types = new Set(input.accountTypes);
    const wantsStore = types.has('store_owner');
    const wantsCabin = types.has('cabin_host');
    const wantsEvents = types.has('event_organizer');

    const neededRoleCodes: string[] = [];
    if (wantsStore) neededRoleCodes.push(ROLE_CODES.STORE_ADMIN);
    if (wantsCabin) neededRoleCodes.push(ROLE_CODES.CABIN_ADMIN);
    if (wantsEvents) neededRoleCodes.push(ROLE_CODES.EVENT_ORGANIZER);

    const resolvedRoles = await this.prisma.role.findMany({
      where: { code: { in: neededRoleCodes } },
      select: { id: true, code: true },
    });
    const roleIdByCode = new Map(resolvedRoles.map((r) => [r.code, r.id]));

    for (const code of neededRoleCodes) {
      if (!roleIdByCode.has(code)) {
        throw new InternalServerErrorException({
          code: 'SYSTEM_ROLE_MISSING',
          message: `El rol base ${code} no está configurado en el sistema.`,
        });
      }
    }

    const txResult = await this.prisma.$transaction(async (tx) => {
      for (const code of neededRoleCodes) {
        const roleId = roleIdByCode.get(code)!;
        await tx.userRole.upsert({
          where: { userId_roleId: { userId, roleId } },
          update: {},
          create: { userId, roleId },
        });
      }

      let createdStore: PartnerEntityCreationSummary | null = null;
      let createdCabinHost: PartnerEntityCreationSummary | null = null;
      let createdCulturalOrganizer: PartnerEntityCreationSummary | null = null;

      if (wantsStore && input.initialStore) {
        createdStore = await this.createInitialStoreInTx(
          tx,
          userId,
          input.initialStore,
          userRecord.email,
          userRecord.profile?.phone ?? undefined,
        );
      }

      if (wantsCabin && input.initialCabinHost) {
        createdCabinHost = await this.createInitialCabinHostInTx(
          tx,
          userId,
          input.initialCabinHost,
          userRecord.email,
          userRecord.profile?.phone ?? undefined,
        );
      }

      if (wantsEvents && input.initialCulturalOrganizer) {
        createdCulturalOrganizer = await this.createInitialCulturalOrganizerInTx(
          tx,
          userId,
          input.initialCulturalOrganizer,
          userRecord.email,
          userRecord.profile?.phone ?? undefined,
        );
      }

      return { createdStore, createdCabinHost, createdCulturalOrganizer };
    });

    const authUser = await this.loadAuthUserOrThrow(userId);

    await this.auditService.record({
      userId,
      module: 'auth',
      action: 'ACTIVATE_PARTNER_ROLE',
      entityName: 'User',
      entityId: userId,
      outcome: 'success',
      after: {
        activatedTypes: Array.from(types),
        createdStoreId: txResult.createdStore?.id ?? null,
        createdCabinHostId: txResult.createdCabinHost?.id ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      user: authUser,
      createdStore: txResult.createdStore,
      createdCabinHost: txResult.createdCabinHost,
    };
  }

  private async createInitialCulturalOrganizerInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    input: InitialCulturalOrganizerRegistrationInput,
    contactEmail: string,
    contactPhone?: string,
  ): Promise<PartnerEntityCreationSummary> {
    const baseSlug = slugifyEntityName(input.name, 'organizador-cultural');
    let slug = baseSlug;
    let counter = 1;
    while (await tx.culturalOrganizer.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const organizer = await tx.culturalOrganizer.create({
      data: {
        userId,
        slug,
        name: input.name.trim(),
        shortDesc: input.shortDesc?.trim() || null,
        culturalFocus: input.culturalFocus.trim(),
        city: input.city.trim(),
        department: input.department?.trim() || null,
        contactEmail,
        contactPhone: contactPhone?.trim() || null,
        contactWhatsapp: contactPhone?.trim() || null,
        approvalStatus: ApprovalStatus.pendiente_revision,
        useGlobalCommission: true,
        showBrandPublicly: false,
        showContactPublicly: false,
        showSocialLinksPublicly: false,
        capabilities: DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES as unknown as Prisma.InputJsonValue,
        isActive: true,
      },
      select: { id: true, slug: true, name: true, approvalStatus: true },
    });

    const addonIds = Array.from(new Set(input.requestedAddonIds ?? []));
    if (addonIds.length > 0) {
      const validAddons = await tx.marketplaceAddon.findMany({
        where: {
          id: { in: addonIds },
          isActive: true,
          deletedAt: null,
          scope: { in: [AddonScope.evento_cultural, AddonScope.todos] },
        },
        select: { id: true },
      });
      if (validAddons.length > 0) {
        await tx.entityAddonSubscription.createMany({
          data: validAddons.map((addon) => ({
            addonId: addon.id,
            entityType: PartnerEntityType.organizador_eventos,
            culturalOrganizerId: organizer.id,
            status: AddonSubscriptionStatus.solicitado,
            useGlobalPrice: true,
          })),
        });
      }
    }

    return {
      id: organizer.id,
      slug: organizer.slug,
      name: organizer.name,
      approvalStatus: organizer.approvalStatus,
    };
  }

  private async createInitialStoreInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    input: InitialStoreRegistrationInput,
    contactEmail: string,
    contactPhone?: string,
  ): Promise<PartnerEntityCreationSummary> {
    const baseSlug = slugifyEntityName(input.name, 'tienda-cultural');
    let slug = baseSlug;
    let counter = 1;
    while (await tx.store.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const cleanedSocial = input.socialLinks
      ? Object.fromEntries(
          Object.entries(input.socialLinks)
            .map(([k, v]) => [k, v.trim()])
            .filter(([, v]) => v.length > 0),
        )
      : undefined;
    const resolvedPhone = input.contactPhone?.trim() || contactPhone?.trim() || null;
    const resolvedWhatsapp = input.contactWhatsapp?.trim() || resolvedPhone;

    const defaultSettings = await tx.setting.findMany({
      where: {
        key: {
          in: [
            'marketplace.store_default_show_brand_publicly',
            'marketplace.store_default_show_contact_publicly',
            'marketplace.store_default_show_address_publicly',
            'marketplace.store_default_show_social_links_publicly',
            'marketplace.store_default_capabilities',
          ],
        },
      },
      select: { key: true, value: true },
    });
    const settingMap = Object.fromEntries(defaultSettings.map((s) => [s.key, s.value]));
    const readBool = (k: string, fb: boolean) =>
      typeof settingMap[k] === 'boolean' ? (settingMap[k] as boolean) : fb;
    const rawCaps = settingMap['marketplace.store_default_capabilities'];
    const initialCapabilities =
      rawCaps && typeof rawCaps === 'object' && !Array.isArray(rawCaps)
        ? { ...DEFAULT_STORE_CAPABILITIES, ...(rawCaps as Record<string, unknown>) }
        : DEFAULT_STORE_CAPABILITIES;

    const store = await tx.store.create({
      data: {
        userId,
        slug,
        name: input.name.trim(),
        shortDesc: input.shortDesc?.trim() || null,
        culturalFocus: input.culturalFocus.trim(),
        city: input.city.trim(),
        department: input.department?.trim() || null,
        contactEmail,
        contactPhone: resolvedPhone,
        contactWhatsapp: resolvedWhatsapp,
        socialLinks:
          cleanedSocial && Object.keys(cleanedSocial).length > 0
            ? (cleanedSocial as unknown as Prisma.InputJsonValue)
            : undefined,
        approvalStatus: ApprovalStatus.pendiente_revision,
        useGlobalCommission: true,
        showBrandPublicly: readBool('marketplace.store_default_show_brand_publicly', false),
        showContactPublicly: readBool('marketplace.store_default_show_contact_publicly', false),
        showAddressPublicly: readBool('marketplace.store_default_show_address_publicly', false),
        showSocialLinksPublicly: readBool(
          'marketplace.store_default_show_social_links_publicly',
          false,
        ),
        capabilities: initialCapabilities as unknown as Prisma.InputJsonValue,
        isActive: true,
      },
      select: { id: true, slug: true, name: true, approvalStatus: true },
    });

    const addonIds = Array.from(new Set(input.requestedAddonIds ?? []));
    if (addonIds.length > 0) {
      const validAddons = await tx.marketplaceAddon.findMany({
        where: {
          id: { in: addonIds },
          isActive: true,
          deletedAt: null,
          scope: { in: [AddonScope.tienda, AddonScope.ambos] },
        },
        select: { id: true },
      });

      if (validAddons.length > 0) {
        await tx.entityAddonSubscription.createMany({
          data: validAddons.map((addon) => ({
            addonId: addon.id,
            entityType: PartnerEntityType.tienda,
            storeId: store.id,
            status: AddonSubscriptionStatus.solicitado,
            useGlobalPrice: true,
          })),
        });
      }
    }

    return {
      id: store.id,
      slug: store.slug,
      name: store.name,
      approvalStatus: store.approvalStatus,
    };
  }

  private async createInitialCabinHostInTx(
    tx: Prisma.TransactionClient,
    userId: string,
    input: InitialCabinHostRegistrationInput,
    contactEmail: string,
    contactPhone?: string,
  ): Promise<PartnerEntityCreationSummary> {
    const baseSlug = slugifyEntityName(input.name, 'entidad-cabanas');
    let slug = baseSlug;
    let counter = 1;
    while (await tx.cabinHost.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const cleanedSocial = input.socialLinks
      ? Object.fromEntries(
          Object.entries(input.socialLinks)
            .map(([k, v]) => [k, v.trim()])
            .filter(([, v]) => v.length > 0),
        )
      : undefined;
    const resolvedPhone = input.contactPhone?.trim() || contactPhone?.trim() || null;
    const resolvedWhatsapp = input.contactWhatsapp?.trim() || resolvedPhone;

    const host = await tx.cabinHost.create({
      data: {
        userId,
        slug,
        name: input.name.trim(),
        shortDesc: input.shortDesc?.trim() || null,
        culturalFocus: input.culturalFocus?.trim() || null,
        city: input.city.trim(),
        department: input.department?.trim() || null,
        contactEmail,
        contactPhone: resolvedPhone,
        contactWhatsapp: resolvedWhatsapp,
        socialLinks:
          cleanedSocial && Object.keys(cleanedSocial).length > 0
            ? (cleanedSocial as unknown as Prisma.InputJsonValue)
            : undefined,
        approvalStatus: ApprovalStatus.pendiente_revision,
        useGlobalCommission: true,
        showBrandPublicly: false,
        showContactPublicly: false,
        showAddressPublicly: false,
        showSocialLinksPublicly: false,
        capabilities: DEFAULT_CABIN_HOST_CAPABILITIES as unknown as Prisma.InputJsonValue,
        isActive: true,
      },
      select: { id: true, slug: true, name: true, approvalStatus: true },
    });

    const addonIds = Array.from(new Set(input.requestedAddonIds ?? []));
    if (addonIds.length > 0) {
      const validAddons = await tx.marketplaceAddon.findMany({
        where: {
          id: { in: addonIds },
          isActive: true,
          deletedAt: null,
          scope: { in: [AddonScope.cabana, AddonScope.ambos] },
        },
        select: { id: true },
      });

      if (validAddons.length > 0) {
        await tx.entityAddonSubscription.createMany({
          data: validAddons.map((addon) => ({
            addonId: addon.id,
            entityType: PartnerEntityType.cabana_host,
            cabinHostId: host.id,
            status: AddonSubscriptionStatus.solicitado,
            useGlobalPrice: true,
          })),
        });
      }
    }

    return {
      id: host.id,
      slug: host.slug,
      name: host.name,
      approvalStatus: host.approvalStatus,
    };
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    const email = input.email.trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: {
        email,
        deletedAt: null,
      },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        isActive: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!user) {
      await this.auditService.record({
        module: 'auth',
        action: 'LOGIN_FAILED',
        entityName: 'User',
        outcome: 'failure',
        after: { email, reason: 'user_not_found' },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Correo electrónico o contraseña incorrectos.',
      });
    }

    if (!user.isActive) {
      await this.auditService.record({
        userId: user.id,
        module: 'auth',
        action: 'LOGIN_FAILED',
        entityName: 'User',
        entityId: user.id,
        outcome: 'denied',
        after: { reason: 'account_inactive' },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Esta cuenta se encuentra desactivada. Contacta al administrador.',
      });
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000);
      await this.auditService.record({
        userId: user.id,
        module: 'auth',
        action: 'LOGIN_LOCKED',
        entityName: 'User',
        entityId: user.id,
        outcome: 'denied',
        after: { lockedUntil: user.lockedUntil.toISOString() },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: `Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta nuevamente en ${minutesLeft} minuto(s).`,
        },
        423,
      );
    }

    const isPasswordValid = await this.passwordService.verify(user.passwordHash, input.password);
    if (!isPasswordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(now.getTime() + ACCOUNT_LOCK_MINUTES * 60 * 1000)
        : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });

      await this.auditService.record({
        userId: user.id,
        module: 'auth',
        action: shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        entityName: 'User',
        entityId: user.id,
        outcome: 'failure',
        after: { failedLoginAttempts: nextAttempts, locked: shouldLock },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      if (shouldLock) {
        throw new HttpException(
          {
            code: 'ACCOUNT_LOCKED',
            message: `Demasiados intentos fallidos. Tu cuenta ha sido bloqueada temporalmente por ${ACCOUNT_LOCK_MINUTES} minutos.`,
          },
          423,
        );
      }

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Correo electrónico o contraseña incorrectos.',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
    });

    const authUser = await this.loadAuthUserOrThrow(user.id);
    const session = await this.issueSession(authUser, meta);

    await this.auditService.record({
      userId: authUser.id,
      module: 'auth',
      action: 'LOGIN_SUCCESS',
      entityName: 'User',
      entityId: authUser.id,
      outcome: 'success',
      after: { roles: authUser.roles.map((r) => r.code) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return session;
  }

  async refresh(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'No se encontró una sesión activa.',
      });
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!existing) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Token de actualización inválido.',
      });
    }

    const now = new Date();

    // Detección de reutilización de token revocado -> revocar toda la familia de sesión
    if (existing.revokedAt !== null) {
      await this.prisma.refreshToken.updateMany({
        where: {
          familyId: existing.familyId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await this.auditService.record({
        userId: existing.userId,
        module: 'auth',
        action: 'REFRESH_REUSE_DETECTED',
        entityName: 'RefreshToken',
        entityId: existing.familyId,
        outcome: 'denied',
        after: { familyId: existing.familyId, tokenId: existing.id },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      throw new UnauthorizedException({
        code: 'TOKEN_REUSE_DETECTED',
        message: 'Se detectó reutilización de sesión. Todas las sesiones de este dispositivo fueron cerradas por seguridad.',
      });
    }

    if (existing.expiresAt <= now) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.',
      });
    }

    const authUser = await this.loadAuthUserOrNull(existing.userId);
    if (!authUser || !authUser.isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Tu cuenta no se encuentra activa.',
      });
    }

    const nextRawRefresh = this.generateOpaqueToken();
    const nextTokenHash = this.hashToken(nextRawRefresh);
    const expiresAt = this.computeRefreshExpiry();

    await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: authUser.id,
          familyId: existing.familyId,
          tokenHash: nextTokenHash,
          expiresAt,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
        select: { id: true },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: now,
          replacedByTokenId: created.id,
        },
      });
    });

    const { accessToken, expiresIn } = await this.signAccessToken(authUser);

    return {
      accessToken,
      expiresIn,
      user: authUser,
      refreshToken: nextRawRefresh,
    };
  }

  async logout(userId: string, rawRefreshToken: string | undefined, meta: RequestMeta): Promise<{ message: string }> {
    const now = new Date();
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: {
          tokenHash,
          userId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
    }

    await this.auditService.record({
      userId,
      module: 'auth',
      action: 'LOGOUT',
      entityName: 'User',
      entityId: userId,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Sesión cerrada correctamente.' };
  }

  async forgotPassword(input: ForgotPasswordInput, meta: RequestMeta): Promise<{ message: string }> {
    const email = input.email.trim().toLowerCase();
    const uniformResponse = {
      message:
        'Si el correo electrónico está registrado, recibirás instrucciones para restablecer tu contraseña en los próximos minutos.',
    };

    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, deletedAt: null },
      select: {
        id: true,
        email: true,
        profile: { select: { firstName: true } },
      },
    });

    if (!user) {
      return uniformResponse;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
    const appPublicUrl =
      (await this.mailService?.resolvePublicAppUrl?.()) ??
      this.mailService?.getPublicAppUrl?.() ??
      'http://localhost:3000';
    const resetUrl = `${appPublicUrl}/auth/reset-password?token=${rawToken}`;
    const firstName = user.profile?.firstName ?? 'Hola';

    let deliveryStatus: NotificationStatus = NotificationStatus.enviada;
    let deliverySentAt: Date | null = new Date();
    let deliveryError: string | null = null;

    if (this.mailService) {
      const delivery = await this.mailService.sendMail({
        to: user.email,
        subject: 'Recuperación de contraseña — Suma Kaugsai',
        text: [
          `Hola ${firstName},`,
          '',
          'Recibimos una solicitud para restablecer la contraseña de tu cuenta en Suma Kaugsai — Vivir Bonito.',
          `Abre este enlace para definir tu nueva contraseña (válido por ${PASSWORD_RESET_TTL_MINUTES} minutos):`,
          resetUrl,
          '',
          'Si no solicitaste este cambio, puedes ignorar este mensaje de forma segura.',
        ].join('\n'),
        html: this.mailService.renderBrandedHtml({
          eyebrow: 'Seguridad de Cuenta',
          title: 'Restablece tu contraseña',
          greeting: `Hola ${firstName},`,
          paragraphs: [
            'Recibimos una solicitud para restablecer la contraseña de tu cuenta en Suma Kaugsai — Vivir Bonito.',
            `El enlace seguro tiene una vigencia de ${PASSWORD_RESET_TTL_MINUTES} minutos y cierra tus sesiones anteriores al aplicarse.`,
          ],
          ctaLabel: 'Restablecer contraseña',
          ctaUrl: resetUrl,
          footnote:
            'Si tú no realizaste esta solicitud, no necesitas hacer nada: tu contraseña actual seguirá intacta.',
        }),
        tag: 'PASSWORD_RESET',
      });

      if (!delivery.delivered) {
        deliveryStatus = NotificationStatus.fallida;
        deliverySentAt = null;
        deliveryError = delivery.error?.slice(0, 480) ?? 'Error enviando correo de recuperación';
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          channel: NotificationChannel.email,
          eventType: 'PASSWORD_RESET',
          status: deliveryStatus,
          recipientAddress: user.email,
          subject: 'Recuperación de contraseña — Suma Kaugsai',
          bodyRendered: `Solicitud de recuperación de contraseña válida por ${PASSWORD_RESET_TTL_MINUTES} minutos.`,
          errorMessage: deliveryError,
          sentAt: deliverySentAt,
        },
      });
    });

    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const emailProvider = this.configService.get<string>('EMAIL_PROVIDER', 'mock');
    if (nodeEnv === 'development' && emailProvider === 'mock') {
      this.logger.warn(
        `[MOCK EMAIL] Token de recuperación generado para ${user.email} (válido ${PASSWORD_RESET_TTL_MINUTES}m): /auth/reset-password?token=${rawToken}`,
      );
    }

    await this.auditService.record({
      userId: user.id,
      module: 'auth',
      action: 'PASSWORD_RESET_REQUESTED',
      entityName: 'User',
      entityId: user.id,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return uniformResponse;
  }

  async resetPassword(input: ResetPasswordInput, meta: RequestMeta): Promise<{ message: string }> {
    const tokenHash = this.hashToken(input.token.trim());
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, isActive: true, deletedAt: true },
        },
      },
    });

    const now = new Date();
    if (
      !resetRecord ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt <= now ||
      !resetRecord.user ||
      !resetRecord.user.isActive ||
      resetRecord.user.deletedAt !== null
    ) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'El enlace de recuperación es inválido o ha expirado.',
      });
    }

    const newPasswordHash = await this.passwordService.hash(input.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash: newPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    await this.auditService.record({
      userId: resetRecord.userId,
      module: 'auth',
      action: 'PASSWORD_RESET_COMPLETED',
      entityName: 'User',
      entityId: resetRecord.userId,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      message:
        'Tu contraseña ha sido actualizada correctamente. Todas las sesiones anteriores fueron cerradas.',
    };
  }

  // ============================================================================
  // VERIFICACIÓN HÍBRIDA DE CORREO ELECTRÓNICO (OTP 6 DÍGITOS + ENLACE 1 CLIC)
  // ============================================================================

  async resolveUserIdFromOptionalAuthHeader(authHeader?: string): Promise<string | null> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    try {
      const payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      return payload?.type === 'access' && payload.sub ? payload.sub : null;
    } catch {
      return null;
    }
  }

  async getVerificationStatus(userId: string): Promise<EmailVerificationStatusResponse> {
    const authUser = await this.loadAuthUserOrThrow(userId);
    const mode = await resolveEmailVerificationMode(this.prisma);
    const roleCodes = authUser.roles.map((r) => r.code);
    const isInternalStaff = roleCodes.some((c) => INTERNAL_STAFF_ROLE_CODES.has(c));
    const isPartner = roleCodes.some((c) => PARTNER_ROLE_CODES.has(c));
    const needsCheck = !authUser.emailVerified && !isInternalStaff;

    let canResendAt: string | null = null;
    let pendingExpiresAt: string | null = null;

    if (!authUser.emailVerified) {
      const latest = await this.prisma.emailVerificationToken.findFirst({
        where: { userId, usedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, expiresAt: true },
      });
      if (latest) {
        const nextAllowedMs =
          latest.createdAt.getTime() + EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000;
        if (nextAllowedMs > Date.now()) {
          canResendAt = new Date(nextAllowedMs).toISOString();
        }
        if (latest.expiresAt.getTime() > Date.now()) {
          pendingExpiresAt = latest.expiresAt.toISOString();
        }
      }
    }

    return {
      email: authUser.email,
      emailVerified: authUser.emailVerified,
      mode,
      isInternalStaff,
      isPartner,
      requiresVerificationForClientActions: needsCheck && mode !== 'opcional',
      requiresVerificationForPartnerActions: needsCheck && isPartner && mode !== 'opcional',
      requiresImmediateVerification: needsCheck && mode === 'estricta',
      canResendAt,
      pendingExpiresAt,
    };
  }

  async resendVerificationForUser(
    userId: string,
    meta: RequestMeta,
  ): Promise<SendEmailVerificationResponse> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        profile: { select: { firstName: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Usuario no encontrado.',
      });
    }

    if (user.emailVerified) {
      return {
        message: 'Tu correo electrónico ya se encuentra verificado.',
        delivered: false,
        provider:
          (await this.mailService?.resolveProvider?.()) ??
          this.mailService?.getProvider?.() ??
          'mock',
        expiresAt: null,
        canResendAt: null,
      };
    }

    return this.issueEmailVerificationForUser(
      {
        id: user.id,
        email: user.email,
        firstName: user.profile?.firstName ?? 'Hola',
      },
      meta,
      { enforceCooldown: true },
    );
  }

  async requestVerificationByEmail(
    input: ResendEmailVerificationInput,
    meta: RequestMeta,
  ): Promise<SendEmailVerificationResponse> {
    const provider =
      (await this.mailService?.resolveProvider?.()) ??
      this.mailService?.getProvider?.() ??
      'mock';
    const uniform: SendEmailVerificationResponse = {
      message:
        'Si el correo existe y aún está pendiente de verificación, enviamos un código de 6 dígitos y un enlace seguro a tu bandeja.',
      delivered: true,
      provider,
    };

    if (!input.email) {
      return uniform;
    }

    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, deletedAt: null },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        profile: { select: { firstName: true } },
      },
    });

    if (!user || user.emailVerified) {
      return uniform;
    }

    try {
      await this.issueEmailVerificationForUser(
        {
          id: user.id,
          email: user.email,
          firstName: user.profile?.firstName ?? 'Hola',
        },
        meta,
        { enforceCooldown: true },
      );
    } catch (err) {
      if (err instanceof HttpException && err.getStatus() === 429) {
        throw err;
      }
      this.logger.warn(
        `No se pudo reenviar verificación por correo a ${email}: ${(err as Error).message}`,
      );
    }

    return uniform;
  }

  async verifyEmail(
    input: VerifyEmailInput,
    authenticatedUserId: string | null,
    meta: RequestMeta,
  ): Promise<VerifyEmailResponse> {
    const now = new Date();

    // Ruta A: Verificación 1 clic por enlace seguro (?token=...)
    if (input.token) {
      const tokenHash = this.hashToken(input.token.trim());
      const record = await this.prisma.emailVerificationToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: { id: true, email: true, isActive: true, deletedAt: true, emailVerified: true },
          },
        },
      });

      if (
        !record ||
        record.usedAt !== null ||
        record.expiresAt <= now ||
        !record.user ||
        !record.user.isActive ||
        record.user.deletedAt !== null
      ) {
        throw new BadRequestException({
          code: 'INVALID_VERIFICATION_TOKEN',
          message: 'El enlace de verificación es inválido o ha expirado. Solicita un nuevo código.',
        });
      }

      await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id: record.userId },
          data: { emailVerified: true },
        }),
        this.prisma.emailVerificationToken.updateMany({
          where: { userId: record.userId, usedAt: null },
          data: { usedAt: now },
        }),
      ]);

      await this.auditService.record({
        userId: record.userId,
        module: 'auth',
        action: 'EMAIL_VERIFIED',
        entityName: 'User',
        entityId: record.userId,
        outcome: 'success',
        after: { method: 'link', email: record.user.email },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      const refreshedUser =
        authenticatedUserId === record.userId
          ? await this.loadAuthUserOrNull(record.userId)
          : null;

      return {
        message: '¡Correo electrónico verificado correctamente! Ya puedes continuar en Suma Kaugsai.',
        emailVerified: true,
        ...(refreshedUser ? { user: refreshedUser } : {}),
      };
    }

    // Ruta B: Verificación por código OTP de 6 dígitos (ideal para app móvil / WebView y web)
    const rawCode = input.code?.trim() ?? '';
    let targetUser:
      | { id: string; email: string; isActive: boolean; deletedAt: Date | null; emailVerified: boolean }
      | null = null;

    if (authenticatedUserId) {
      targetUser = await this.prisma.user.findFirst({
        where: { id: authenticatedUserId, deletedAt: null },
        select: { id: true, email: true, isActive: true, deletedAt: true, emailVerified: true },
      });
    } else if (input.email) {
      targetUser = await this.prisma.user.findFirst({
        where: { email: input.email.trim().toLowerCase(), deletedAt: null },
        select: { id: true, email: true, isActive: true, deletedAt: true, emailVerified: true },
      });
    } else {
      throw new BadRequestException({
        code: 'VERIFICATION_EMAIL_REQUIRED',
        message: 'Indica tu correo electrónico o inicia sesión para validar el código de 6 dígitos.',
      });
    }

    if (!targetUser || !targetUser.isActive) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_CODE',
        message: 'El código de verificación es inválido o ha expirado.',
      });
    }

    if (targetUser.emailVerified) {
      const refreshedUser =
        authenticatedUserId === targetUser.id
          ? await this.loadAuthUserOrNull(targetUser.id)
          : null;
      return {
        message: 'Tu correo electrónico ya se encuentra verificado.',
        emailVerified: true,
        ...(refreshedUser ? { user: refreshedUser } : {}),
      };
    }

    const latestToken = await this.prisma.emailVerificationToken.findFirst({
      where: {
        userId: targetUser.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestToken || latestToken.otpAttempts >= latestToken.maxAttempts) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_CODE',
        message:
          'No hay un código activo o se agotaron los intentos permitidos. Solicita un nuevo código.',
      });
    }

    const providedHash = this.hashToken(rawCode);
    const providedBuf = Buffer.from(providedHash, 'hex');
    const expectedBuf = Buffer.from(latestToken.otpHash, 'hex');
    const isMatch =
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!isMatch) {
      const nextAttempts = latestToken.otpAttempts + 1;
      const exhausted = nextAttempts >= latestToken.maxAttempts;
      await this.prisma.emailVerificationToken.update({
        where: { id: latestToken.id },
        data: {
          otpAttempts: nextAttempts,
          ...(exhausted ? { usedAt: now } : {}),
        },
      });

      await this.auditService.record({
        userId: targetUser.id,
        module: 'auth',
        action: 'EMAIL_VERIFICATION_FAILED',
        entityName: 'EmailVerificationToken',
        entityId: latestToken.id,
        outcome: 'failure',
        after: { otpAttempts: nextAttempts, exhausted },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      const remaining = Math.max(0, latestToken.maxAttempts - nextAttempts);
      throw new BadRequestException({
        code: exhausted ? 'VERIFICATION_CODE_EXHAUSTED' : 'INVALID_VERIFICATION_CODE',
        message: exhausted
          ? 'Se agotaron los intentos para este código. Solicita un nuevo código de verificación.'
          : `Código incorrecto. Te quedan ${remaining} intento(s).`,
      });
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: targetUser.id },
        data: { emailVerified: true },
      }),
      this.prisma.emailVerificationToken.updateMany({
        where: { userId: targetUser.id, usedAt: null },
        data: { usedAt: now },
      }),
    ]);

    await this.auditService.record({
      userId: targetUser.id,
      module: 'auth',
      action: 'EMAIL_VERIFIED',
      entityName: 'User',
      entityId: targetUser.id,
      outcome: 'success',
      after: { method: 'otp', email: targetUser.email },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const refreshedUser =
      authenticatedUserId === targetUser.id
        ? await this.loadAuthUserOrNull(targetUser.id)
        : null;

    return {
      message: '¡Correo electrónico verificado correctamente!',
      emailVerified: true,
      ...(refreshedUser ? { user: refreshedUser } : {}),
    };
  }

  private async issueEmailVerificationForUser(
    user: { id: string; email: string; firstName: string },
    meta: RequestMeta,
    options: { enforceCooldown: boolean },
  ): Promise<SendEmailVerificationResponse> {
    const now = new Date();

    if (options.enforceCooldown) {
      const latest = await this.prisma.emailVerificationToken.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      if (latest) {
        const elapsedMs = now.getTime() - latest.createdAt.getTime();
        const cooldownMs = EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000;
        if (elapsedMs < cooldownMs) {
          const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
          throw new HttpException(
            {
              code: 'VERIFICATION_COOLDOWN',
              message: `Ya enviamos un código recientemente. Espera ${retryAfterSeconds} segundo(s) antes de solicitar otro.`,
              details: { retryAfterSeconds },
            },
            429,
          );
        }
      }
    }

    const ttlSetting = await this.prisma.setting.findUnique({
      where: { key: 'auth.email_verification_token_ttl_minutes' },
      select: { value: true },
    });
    const parsedTtl = Number(ttlSetting?.value);
    const ttlMinutes =
      Number.isFinite(parsedTtl) && parsedTtl >= 5 && parsedTtl <= 1440
        ? Math.round(parsedTtl)
        : DEFAULT_EMAIL_VERIFICATION_TTL_MINUTES;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const rawOtp = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const tokenHash = this.hashToken(rawToken);
    const otpHash = this.hashToken(rawOtp);
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);
    const canResendAt = new Date(
      now.getTime() + EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
    );

    const appPublicUrl =
      (await this.mailService?.resolvePublicAppUrl?.()) ??
      this.mailService?.getPublicAppUrl?.() ??
      'http://localhost:3000';
    const verifyUrl = `${appPublicUrl}/auth/verify-email?token=${rawToken}`;
    const subject = 'Confirma tu correo electrónico — Suma Kaugsai';

    let delivered = true;
    let provider: 'mock' | 'smtp' =
      (await this.mailService?.resolveProvider?.()) ??
      this.mailService?.getProvider?.() ??
      'mock';
    let deliveryError: string | null = null;

    if (this.mailService) {
      const res = await this.mailService.sendMail({
        to: user.email,
        subject,
        text: [
          `Hola ${user.firstName},`,
          '',
          'Gracias por registrarte en Suma Kaugsai — Vivir Bonito.',
          `Tu código de verificación de 6 dígitos (útil en app móvil y web) es: ${rawOtp}`,
          '',
          'También puedes confirmar tu correo en 1 clic abriendo este enlace:',
          verifyUrl,
          '',
          `Tanto el código como el enlace vencen en ${ttlMinutes} minutos.`,
        ].join('\n'),
        html: this.mailService.renderBrandedHtml({
          eyebrow: 'Confirmación de Correo',
          title: 'Verifica tu correo electrónico',
          greeting: `Hola ${user.firstName},`,
          paragraphs: [
            'Confirma que este correo te pertenece para proteger tu cuenta, recibir comprobantes y habilitar reservas, compras o gestión como aliado en Suma Kaugsai.',
            'Si estás en la aplicación móvil, ingresa el código de 6 dígitos. Si estás en navegador web, también puedes confirmar con el botón en 1 clic.',
          ],
          otpCode: rawOtp,
          otpExpiresMinutes: ttlMinutes,
          ctaLabel: 'Confirmar correo en 1 clic',
          ctaUrl: verifyUrl,
          footnote:
            'Si no creaste una cuenta en Suma Kaugsai, puedes ignorar este mensaje con total tranquilidad.',
        }),
        tag: 'EMAIL_VERIFICATION',
      });
      delivered = res.delivered;
      provider = res.provider;
      deliveryError = res.error ?? null;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash,
          otpHash,
          otpAttempts: 0,
          maxAttempts: EMAIL_VERIFICATION_MAX_OTP_ATTEMPTS,
          expiresAt,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        },
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          channel: NotificationChannel.email,
          eventType: 'EMAIL_VERIFICATION',
          status: delivered ? NotificationStatus.enviada : NotificationStatus.fallida,
          recipientAddress: user.email,
          subject,
          bodyRendered: `Código OTP de 6 dígitos y enlace de verificación enviados (vigencia ${ttlMinutes} minutos).`,
          errorMessage: deliveryError?.slice(0, 480) ?? null,
          sentAt: delivered ? now : null,
        },
      });
    });

    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    if (nodeEnv === 'development' && provider === 'mock') {
      this.logger.warn(
        `[MOCK EMAIL] Verificación para ${user.email} (válida ${ttlMinutes}m): OTP=${rawOtp} | Enlace=/auth/verify-email?token=${rawToken}`,
      );
    }

    await this.auditService.record({
      userId: user.id,
      module: 'auth',
      action: 'EMAIL_VERIFICATION_SENT',
      entityName: 'User',
      entityId: user.id,
      outcome: delivered ? 'success' : 'failure',
      after: { provider, delivered, ttlMinutes },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      message: delivered
        ? 'Enviamos un código de 6 dígitos y un enlace de confirmación a tu correo electrónico.'
        : 'Generamos tu código de verificación, pero el servidor de correo reportó un error temporal. Intenta nuevamente o contacta al administrador.',
      delivered,
      provider,
      expiresAt: expiresAt.toISOString(),
      canResendAt: canResendAt.toISOString(),
    };
  }

  async updateOwnProfile(
    userId: string,
    input: UpdateOwnProfileInput,
    meta: RequestMeta,
  ): Promise<AuthUser> {
    const cleanedProfileSocial =
      input.socialLinks !== undefined
        ? input.socialLinks
          ? Object.fromEntries(
              Object.entries(input.socialLinks)
                .map(([k, v]) => [k, v.trim()])
                .filter(([, v]) => v.length > 0),
            )
          : null
        : undefined;

    await this.prisma.profile.upsert({
      where: { userId },
      update: {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone || null,
        documentType: input.documentType || null,
        documentNumber: input.documentNumber || null,
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl || null } : {}),
        ...(cleanedProfileSocial !== undefined
          ? {
              socialLinks:
                cleanedProfileSocial && Object.keys(cleanedProfileSocial).length > 0
                  ? (cleanedProfileSocial as unknown as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
            }
          : {}),
        preferredChannel: input.preferredChannel,
        ...(input.marketingConsent !== undefined
          ? { marketingConsent: input.marketingConsent }
          : {}),
      },
      create: {
        userId,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone || null,
        documentType: input.documentType || null,
        documentNumber: input.documentNumber || null,
        avatarUrl: input.avatarUrl || null,
        socialLinks:
          cleanedProfileSocial && Object.keys(cleanedProfileSocial).length > 0
            ? (cleanedProfileSocial as unknown as Prisma.InputJsonValue)
            : undefined,
        preferredChannel: input.preferredChannel,
        marketingConsent: Boolean(input.marketingConsent),
      },
    });

    await this.auditService.record({
      userId,
      module: 'auth',
      action: 'UPDATE_OWN_PROFILE',
      entityName: 'Profile',
      entityId: userId,
      outcome: 'success',
      after: {
        firstName: input.firstName,
        lastName: input.lastName,
        preferredChannel: input.preferredChannel,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.loadAuthUserOrThrow(userId);
  }

  async loadAuthUserOrNull(userId: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: {
        profile: true,
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: { select: { code: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) return null;

    const permissionSet = new Set<PermissionCode>();
    const roles = user.userRoles.map((ur) => {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.code as PermissionCode);
      }
      return {
        id: ur.role.id,
        code: ur.role.code,
        name: ur.role.name,
        isSystem: ur.role.isSystem,
      };
    });

    return {
      id: user.id,
      email: user.email,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      profile: user.profile
        ? {
            firstName: user.profile.firstName,
            lastName: user.profile.lastName,
            documentType: user.profile.documentType,
            documentNumber: user.profile.documentNumber,
            phone: user.profile.phone,
            birthDate: user.profile.birthDate ? user.profile.birthDate.toISOString() : null,
            preferredChannel: user.profile.preferredChannel,
            marketingConsent: user.profile.marketingConsent,
            avatarUrl: user.profile.avatarUrl,
            socialLinks:
              user.profile.socialLinks &&
              typeof user.profile.socialLinks === 'object' &&
              !Array.isArray(user.profile.socialLinks)
                ? (user.profile.socialLinks as Record<string, string>)
                : null,
          }
        : null,
      roles,
      permissions: Array.from(permissionSet).sort(),
    };
  }

  private async loadAuthUserOrThrow(userId: string): Promise<AuthUser> {
    const authUser = await this.loadAuthUserOrNull(userId);
    if (!authUser) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Usuario no encontrado.',
      });
    }
    return authUser;
  }

  private async issueSession(authUser: AuthUser, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    const rawRefresh = this.generateOpaqueToken();
    const tokenHash = this.hashToken(rawRefresh);
    const familyId = crypto.randomUUID();
    const expiresAt = this.computeRefreshExpiry();

    await this.prisma.refreshToken.create({
      data: {
        userId: authUser.id,
        familyId,
        tokenHash,
        expiresAt,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
      },
    });

    const { accessToken, expiresIn } = await this.signAccessToken(authUser);

    return {
      accessToken,
      expiresIn,
      user: authUser,
      refreshToken: rawRefresh,
    };
  }

  private async signAccessToken(authUser: AuthUser): Promise<{ accessToken: string; expiresIn: string }> {
    const expiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const payload: JwtAccessPayload = {
      sub: authUser.id,
      email: authUser.email,
      type: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret,
      expiresIn: expiresIn as JwtSignOptions['expiresIn'],
    });

    return { accessToken, expiresIn };
  }

  private computeRefreshExpiry(): Date {
    const days = this.configService.get<number>('JWT_REFRESH_EXPIRES_DAYS', 14);
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private generateOpaqueToken(): string {
    return crypto.randomBytes(48).toString('base64url');
  }

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }
}
