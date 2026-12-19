import { BadRequestException } from '@nestjs/common';
import {
  AddonSubscriptionStatus,
  PartnerEntityType,
  ProductPermissionRequestStatus,
  SettlementStatus,
} from '@prisma/client';
import { DEFAULT_STORE_CAPABILITIES, PERMISSIONS } from '@suma-kaugsai/shared-types';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PartnerFinanceService } from '../finance/partner-finance.service';
import { StoresService } from '../stores/stores.service';
import { TariffsService } from '../stores/tariffs.service';
import { ProductsService } from './products.service';

function makeActor(id: string, perms: string[]): AuthenticatedUser {
  return {
    id,
    email: `${id}@sumakaugsai.test`,
    roles: [],
    permissions: perms as never,
    permissionSet: new Set(perms as never),
    profile: null,
    isActive: true,
    emailVerified: true,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };
}

describe('Permisos jerárquicos Global → Tienda → Producto, vigencia 30 días y comisión diferencial', () => {
  it('hereda los permisos globales iniciales al crear una tienda nueva', async () => {
    const storeCreateMock = jest.fn().mockImplementation(async ({ data }) => ({
      id: 'store-new-1',
      userId: data.userId,
      billingProfileId: null,
      slug: data.slug,
      name: data.name,
      shortDesc: data.shortDesc,
      description: data.description,
      culturalFocus: data.culturalFocus,
      logoUrl: data.logoUrl,
      coverImageUrl: data.coverImageUrl,
      city: data.city,
      department: data.department,
      address: data.address,
      contactEmail: data.contactEmail,
      contactPhone: data.contactPhone,
      contactWhatsapp: data.contactWhatsapp,
      businessHours: data.businessHours,
      socialLinks: null,
      shippingPolicy: null,
      returnPolicy: null,
      allowsNationalShipping: true,
      allowsLocalPickup: false,
      defaultShippingFee: 18000,
      isOfficial: false,
      approvalStatus: data.approvalStatus,
      approvalNotes: null,
      approvedAt: null,
      useGlobalCommission: true,
      commissionPercent: null,
      fixedFeeAmount: null,
      tariffNotes: null,
      showBrandPublicly: data.showBrandPublicly,
      showContactPublicly: data.showContactPublicly,
      showAddressPublicly: data.showAddressPublicly,
      showSocialLinksPublicly: data.showSocialLinksPublicly,
      capabilities: data.capabilities,
      reviewModerationMode: 'heredar_global',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      user: { email: 'seller@test.local', profile: { firstName: 'Ana', lastName: 'Artesana' } },
      addonSubscriptions: [],
      _count: { products: 0, orders: 0 },
    }));

    const prismaMock = {
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'seller-1', email: 'seller@test.local' }) },
      store: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: storeCreateMock,
      },
    };
    const tariffsServiceMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        currency: 'COP',
        storeDefaultCommissionPercent: 10,
        storeDefaultFixedFee: 0,
        cabinDefaultCommissionPercent: 12,
        cabinDefaultFixedFee: 0,
        requireStoreApproval: true,
        requireCabinHostApproval: true,
        storeDefaultPermissions: {
          showBrandPublicly: true,
          showContactPublicly: false,
          showAddressPublicly: false,
          showSocialLinksPublicly: true,
          capabilities: {
            ...DEFAULT_STORE_CAPABILITIES,
            canManageSuppliers: true,
          },
        },
        productSpecialCommissionSurchargePercent: 3,
        productSpecialDefaultDurationDays: 30,
      }),
    };
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };

    const storesService = new StoresService(
      prismaMock as never,
      auditMock as never,
      tariffsServiceMock as never,
    );

    const created = await storesService.createStore(
      {
        name: 'Tejidos Sibundoy',
        city: 'Sibundoy',
        culturalFocus: 'Tejido ancestral en telar y chaquira tradicional.',
        allowsNationalShipping: true,
        allowsLocalPickup: false,
        defaultShippingFee: 15000,
        isActive: true,
      },
      makeActor('seller-1', [PERMISSIONS.STORES_CREATE]),
      {},
    );

    expect(created.showBrandPublicly).toBe(true);
    expect(created.showSocialLinksPublicly).toBe(true);
    expect(created.showContactPublicly).toBe(false);
    expect(created.capabilities.canManageSuppliers).toBe(true);
  });

  it('sincroniza tiendas existentes protegiendo tienda oficial, planes mensuales activos y tarifas personalizadas', async () => {
    const updateManyMock = jest.fn().mockResolvedValue({ count: 1 });
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };
    const prismaMock = {
      setting: {
        findMany: jest.fn().mockResolvedValue([
          { key: 'marketplace.store_default_show_brand_publicly', value: true },
          {
            key: 'marketplace.store_default_capabilities',
            value: { ...DEFAULT_STORE_CAPABILITIES, canExportExcel: true },
          },
        ]),
      },
      store: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'store-official',
            name: 'Tienda Oficial Suma Kaugsai',
            isOfficial: true,
            useGlobalCommission: true,
            addonSubscriptions: [],
          },
          {
            id: 'store-with-plan',
            name: 'Tienda con Plan Activo',
            isOfficial: false,
            useGlobalCommission: true,
            addonSubscriptions: [
              { id: 'sub-1', status: AddonSubscriptionStatus.activo, addon: { name: 'Vitrina VIP' } },
            ],
          },
          {
            id: 'store-custom-tariff',
            name: 'Tienda Tarifa Especial',
            isOfficial: false,
            useGlobalCommission: false,
            addonSubscriptions: [],
          },
          {
            id: 'store-eligible',
            name: 'Tienda Estándar Elegible',
            isOfficial: false,
            useGlobalCommission: true,
            addonSubscriptions: [],
          },
        ]),
        updateMany: updateManyMock,
      },
    };

    const tariffsService = new TariffsService(prismaMock as never, auditMock as never);
    const admin = makeActor('admin-1', [PERMISSIONS.TARIFFS_MANAGE]);

    const dry = await tariffsService.syncExistingStoresWithGlobalDefaults(
      { dryRun: true, includeCustomTariffStores: false },
      admin,
      {},
    );
    expect(dry.syncedCount).toBe(1);
    expect(dry.skippedCount).toBe(3);
    expect(updateManyMock).not.toHaveBeenCalled();

    const applied = await tariffsService.syncExistingStoresWithGlobalDefaults(
      { dryRun: false, includeCustomTariffStores: false },
      admin,
      {},
    );
    expect(applied.syncedCount).toBe(1);
    expect(applied.syncedStores[0].id).toBe('store-eligible');
    expect(updateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['store-eligible'] } },
        data: expect.objectContaining({ showBrandPublicly: true }),
      }),
    );
    expect(auditMock.record).toHaveBeenCalled();
  });

  it('evita doble cobro si el permiso ya está en la tienda y calcula comisión propuesta base + recargo al solicitar', async () => {
    const createReqMock = jest.fn().mockImplementation(async ({ data }) => ({
      id: 'req-1',
      ...data,
      approvedCommissionPercent: null,
      startsAt: null,
      expiresAt: null,
      reviewNotes: null,
      reviewedAt: null,
      createdAt: new Date(),
      product: { id: 'prod-1', name: 'Mochila Tejida', sku: 'MOC-01' },
      store: { id: 'store-1', name: 'Taller Inga', userId: 'seller-1' },
      requestedBy: {
        email: 'seller-1@sumakaugsai.test',
        profile: { firstName: 'Rosa', lastName: 'Chindoy' },
      },
    }));

    const prismaMock = {
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'prod-1',
          name: 'Mochila Tejida',
          sku: 'MOC-01',
          store: {
            id: 'store-1',
            userId: 'seller-1',
            name: 'Taller Inga',
            isOfficial: false,
            useGlobalCommission: true,
            commissionPercent: null,
            showBrandPublicly: true,
            showContactPublicly: false,
            showAddressPublicly: false,
            showSocialLinksPublicly: false,
          },
        }),
      },
      productPermissionRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createReqMock,
      },
    };
    const tariffsMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        storeDefaultCommissionPercent: 10,
        productSpecialCommissionSurchargePercent: 3,
        productSpecialDefaultDurationDays: 30,
      }),
    };
    const notifMock = {
      notifyInternal: jest.fn().mockResolvedValue(undefined),
      notifyUsersWithPermissions: jest.fn().mockResolvedValue(undefined),
    };
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };

    const service = new ProductsService(
      prismaMock as never,
      auditMock as never,
      tariffsMock as never,
      notifMock as never,
    );
    // Bypass periodic expiry sweep in unit mock
    (service as unknown as { lastExpirySweepAt: number }).lastExpirySweepAt = Date.now();

    const seller = makeActor('seller-1', [PERMISSIONS.PRODUCTS_UPDATE_OWN]);

    // Si solo pide marca y la tienda YA tiene showBrandPublicly=true, se bloquea (anti-doble cobro)
    await expect(
      service.createPermissionRequest(
        'prod-1',
        {
          requestBrand: true,
          requestContact: false,
          requestAddress: false,
          requestSocialLinks: false,
          requestFeatured: false,
          justification: 'Solo quiero marca',
        },
        seller,
        {},
      ),
    ).rejects.toThrow(BadRequestException);

    // Si solicita contacto directo (que la tienda no tiene), calcula 10% + 3% = 13% por 30 días
    const res = await service.createPermissionRequest(
      'prod-1',
      {
        requestBrand: true,
        requestContact: true,
        requestAddress: false,
        requestSocialLinks: false,
        requestFeatured: false,
        justification: 'Contacto directo para pedidos personalizados',
      },
      seller,
      {},
    );

    expect(res.requestBrand).toBe(false);
    expect(res.requestContact).toBe(true);
    expect(res.proposedCommissionPercent).toBe(13);
    expect(res.durationDays).toBe(30);
    expect(notifMock.notifyUsersWithPermissions).toHaveBeenCalled();
  });

  it('aprueba solicitud con vigencia de 30 días, la extiende manualmente y la desactiva automáticamente al expirar', async () => {
    const now = new Date();
    const pastExpiry = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const prodUpdateMock = jest.fn().mockResolvedValue({});
    const reqUpdateMock = jest.fn().mockImplementation(async ({ data }) => ({
      id: 'req-2',
      productId: 'prod-2',
      storeId: 'store-2',
      requestedById: 'seller-2',
      requestBrand: false,
      requestContact: true,
      requestAddress: false,
      requestSocialLinks: false,
      requestFeatured: true,
      justification: 'Feria artesanal',
      status: data.status,
      proposedCommissionPercent: 13,
      approvedCommissionPercent: data.approvedCommissionPercent ?? 13.5,
      durationDays: data.durationDays ?? 30,
      startsAt: data.startsAt ?? now,
      expiresAt: data.expiresAt ?? new Date(now.getTime() + 30 * 86_400_000),
      reviewNotes: data.reviewNotes ?? null,
      reviewedAt: data.reviewedAt ?? now,
      createdAt: now,
      product: { id: 'prod-2', name: 'Flauta de Bambú', sku: 'FLA-02' },
      store: { id: 'store-2', name: 'Sonidos del Valle', userId: 'seller-2' },
      requestedBy: {
        email: 'seller-2@test.local',
        profile: { firstName: 'Carlos', lastName: 'Mavisoy' },
      },
    }));

    const prodUpdateManyMock = jest.fn().mockResolvedValue({ count: 1 });
    const reqUpdateManyMock = jest.fn().mockResolvedValue({ count: 1 });

    const prismaMock = {
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: unknown) => Promise<unknown>)({
            productPermissionRequest: { update: reqUpdateMock },
            product: { update: prodUpdateMock },
          });
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
      productPermissionRequest: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'req-2',
          productId: 'prod-2',
          storeId: 'store-2',
          requestedById: 'seller-2',
          requestBrand: false,
          requestContact: true,
          requestAddress: false,
          requestSocialLinks: false,
          requestFeatured: true,
          status: ProductPermissionRequestStatus.pendiente_revision,
          proposedCommissionPercent: 13,
          durationDays: 30,
          product: {
            id: 'prod-2',
            name: 'Flauta de Bambú',
            specialPermissionsActive: false,
            specialPermissionsExpiresAt: null,
            exposeStoreName: false,
            exposeStorePhone: false,
            exposeStoreAddress: false,
            exposeStoreSocialLinks: false,
            isFeatured: false,
          },
          store: { id: 'store-2', userId: 'seller-2', name: 'Sonidos del Valle' },
        }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'req-2',
          productId: 'prod-2',
          durationDays: 30,
          approvedCommissionPercent: 13.5,
          requestContact: true,
          requestFeatured: true,
          requestBrand: false,
          requestAddress: false,
          requestSocialLinks: false,
          reviewNotes: null,
        }),
        findMany: jest.fn().mockResolvedValue([]),
        update: reqUpdateMock,
        updateMany: reqUpdateManyMock,
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'prod-2',
          storeId: 'store-2',
          categoryId: 'cat-1',
          slug: 'flauta-bambu',
          sku: 'FLA-02',
          referenceCode: null,
          name: 'Flauta de Bambú',
          shortDesc: null,
          description: 'Flauta tradicional',
          price: 80000,
          promoPrice: null,
          weightGrams: null,
          dimensions: null,
          regulatoryNote: null,
          status: 'activo',
          isVisible: true,
          isFeatured: true,
          ratingAvg: 0,
          ratingCount: 0,
          exposeStoreName: false,
          exposeStorePhone: true,
          exposeStoreAddress: false,
          exposeStoreSocialLinks: false,
          specialPermissionsActive: true,
          specialCommissionPercent: 13.5,
          specialPermissionsStartsAt: now,
          specialPermissionsExpiresAt: new Date(now.getTime() + 10 * 86_400_000),
          createdAt: now,
          updatedAt: now,
          store: {
            id: 'store-2',
            userId: 'seller-2',
            name: 'Sonidos del Valle',
            slug: 'sonidos-valle',
            logoUrl: null,
            city: 'Sibundoy',
            address: null,
            contactPhone: '3001112233',
            contactWhatsapp: '3001112233',
            socialLinks: null,
            isOfficial: false,
            useGlobalCommission: true,
            commissionPercent: null,
            showBrandPublicly: false,
            showContactPublicly: false,
            showAddressPublicly: false,
            showSocialLinksPublicly: false,
          },
          category: { name: 'Instrumentos', slug: 'instrumentos' },
          images: [],
          variants: [],
          inventories: [{ id: 'inv-1', variantId: null, stockActual: 5 }],
          permissionRequests: [],
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'prod-2',
            name: 'Flauta de Bambú',
            sku: 'FLA-02',
            specialCommissionPercent: 13.5,
            specialPermissionsExpiresAt: pastExpiry,
            store: { id: 'store-2', userId: 'seller-2', name: 'Sonidos del Valle' },
          },
        ]),
        update: prodUpdateMock,
        updateMany: prodUpdateManyMock,
      },
    };
    const tariffsMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        storeDefaultCommissionPercent: 10,
        productSpecialCommissionSurchargePercent: 3,
        productSpecialDefaultDurationDays: 30,
      }),
    };
    const notifMock = {
      notifyInternal: jest.fn().mockResolvedValue(undefined),
      notifyUsersWithPermissions: jest.fn().mockResolvedValue(undefined),
    };
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) };

    const service = new ProductsService(
      prismaMock as never,
      auditMock as never,
      tariffsMock as never,
      notifMock as never,
    );
    const admin = makeActor('admin-1', [
      PERMISSIONS.STORES_APPROVE,
      PERMISSIONS.PRODUCTS_UPDATE,
      PERMISSIONS.PRODUCTS_READ,
    ]);

    const approved = await service.reviewPermissionRequest(
      'req-2',
      {
        decision: 'aprobada',
        approvedCommissionPercent: 13.5,
        durationDays: 30,
        reviewNotes: 'Aprobado para feria',
      },
      admin,
      {},
    );
    expect(approved.status).toBe('aprobada');
    expect(approved.approvedCommissionPercent).toBe(13.5);
    expect(prodUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          specialPermissionsActive: true,
          exposeStorePhone: true,
          isFeatured: true,
        }),
      }),
    );

    // Extensión manual +15 días
    (service as unknown as { lastExpirySweepAt: number }).lastExpirySweepAt = Date.now();
    await service.extendSpecialPermissions('prod-2', { extraDays: 15, notes: 'Prórroga' }, admin, {});
    expect(reqUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ durationDays: 45 }),
      }),
    );

    // Desactivación automática al expirar
    const expiredCount = await service.expireOverdueSpecialPermissions(now, true);
    expect(expiredCount).toBe(1);
    expect(prodUpdateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['prod-2'] } },
        data: expect.objectContaining({
          specialPermissionsActive: false,
          exposeStoreName: false,
          exposeStorePhone: false,
          exposeStoreAddress: false,
          exposeStoreSocialLinks: false,
          isFeatured: false,
          specialCommissionPercent: null,
        }),
      }),
    );
    expect(reqUpdateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: ProductPermissionRequestStatus.expirada },
      }),
    );
    expect(notifMock.notifyInternal).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'seller-2',
        eventType: 'PRODUCT_SPECIAL_PERMISSIONS_EXPIRED',
      }),
    );
  });

  it('calcula comisión diferencial línea por línea en PartnerFinanceService para pedido mixto (10% + 13%)', async () => {
    const ledgerCreateMock = jest.fn().mockResolvedValue({ id: 'ledger-1' });
    const txMock = {
      partnerLedgerEntry: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: ledgerCreateMock,
      },
      order: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'order-1',
          code: 'PED-20261216-0001',
          store: {
            id: 'store-1',
            isOfficial: false,
            useGlobalCommission: true,
            commissionPercent: null,
            fixedFeeAmount: null,
          },
          items: [
            // Producto estándar (hereda 10% de la tienda): 10% de 100.000 = 10.000
            {
              productNameSnapshot: 'Manilla Chaquiras',
              lineTotal: 100000,
              commissionPercentSnapshot: null,
            },
            // Producto con permiso especial aprobado (13%): 13% de 100.000 = 13.000
            {
              productNameSnapshot: 'Collar Ceremonial Especial',
              lineTotal: 100000,
              commissionPercentSnapshot: 13,
            },
          ],
        }),
      },
    };

    const tariffsMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        currency: 'COP',
        storeDefaultCommissionPercent: 10,
        storeDefaultFixedFee: 0,
        cabinDefaultCommissionPercent: 12,
        cabinDefaultFixedFee: 0,
        requireStoreApproval: true,
        requireCabinHostApproval: true,
      }),
    };

    const financeService = new PartnerFinanceService(
      {} as never,
      tariffsMock as never,
      { record: jest.fn() } as never,
    );

    await financeService.recordLedgerForVerifiedPaymentInTx(txMock as never, {
      id: 'pay-1',
      orderId: 'order-1',
      cabinBookingId: null,
      amount: 200000 as never,
      currency: 'COP',
      referenceCode: 'PAG-001',
    });

    expect(ledgerCreateMock).toHaveBeenCalledTimes(1);
    const createdData = ledgerCreateMock.mock.calls[0][0].data;
    expect(Number(createdData.platformFeeAmount)).toBe(23000); // 10.000 + 13.000
    expect(Number(createdData.netPartnerAmount)).toBe(177000); // 200.000 - 23.000
    expect(Number(createdData.commissionPercentSnapshot)).toBe(11.5); // Blended efectivo: 23.000 / 200.000
    expect(createdData.entityType).toBe(PartnerEntityType.tienda);
    expect(createdData.settlementStatus).toBe(SettlementStatus.pendiente_liquidacion);
  });

  it('propaga permisos globales de visibilidad en vivo hacia productos aunque la tienda los tenga en false', async () => {
    const now = new Date();
    const prismaMock = {
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'prod-global-1',
          storeId: 'store-priv-1',
          categoryId: 'cat-1',
          slug: 'mochila-sagrada',
          sku: 'MOCH-01',
          referenceCode: null,
          name: 'Mochila Sagrada',
          shortDesc: 'Tejida a mano',
          description: 'Descripción completa',
          price: 150000,
          promoPrice: null,
          weightGrams: 300,
          dimensions: null,
          regulatoryNote: null,
          status: 'activo',
          isVisible: true,
          isFeatured: false,
          exposeStoreName: false,
          exposeStorePhone: false,
          exposeStoreAddress: false,
          exposeStoreSocialLinks: false,
          specialPermissionsActive: false,
          specialCommissionPercent: null,
          specialPermissionsStartsAt: null,
          specialPermissionsExpiresAt: null,
          ratingAvg: 5,
          ratingCount: 2,
          createdAt: now,
          updatedAt: now,
          store: {
            id: 'store-priv-1',
            userId: 'u-vendor',
            name: 'Taller Kamëntsá',
            slug: 'taller-kamentsa',
            logoUrl: '/api/media/public/logo.png',
            city: 'Sibundoy',
            address: 'Calle 5 # 10-20',
            contactPhone: '3001234567',
            contactWhatsapp: '3001234567',
            socialLinks: { instagram: 'https://instagram.com/tallerkamentsa' },
            isOfficial: false,
            useGlobalCommission: true,
            commissionPercent: null,
            showBrandPublicly: false,
            showContactPublicly: false,
            showAddressPublicly: false,
            showSocialLinksPublicly: false,
          },
          category: { name: 'Artesanías', slug: 'artesanias' },
          images: [],
          variants: [],
          inventories: [{ id: 'inv-1', variantId: null, stockActual: 8 }],
        }),
      },
    };

    const tariffsMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        currency: 'COP',
        storeDefaultCommissionPercent: 10,
        storeDefaultFixedFee: 0,
        cabinDefaultCommissionPercent: 12,
        cabinDefaultFixedFee: 0,
        requireStoreApproval: true,
        requireCabinHostApproval: true,
        storeDefaultPermissions: {
          showBrandPublicly: true,
          showContactPublicly: false,
          showAddressPublicly: false,
          showSocialLinksPublicly: true,
          capabilities: DEFAULT_STORE_CAPABILITIES,
        },
      }),
    };

    const service = new ProductsService(
      prismaMock as never,
      { record: jest.fn() } as never,
      tariffsMock as never,
      { notifyInternal: jest.fn(), notifyUsersWithPermissions: jest.fn() } as never,
    );

    const pub = await service.findProductPublic('mochila-sagrada');
    expect(pub.storeName).toBe('Taller Kamëntsá');
    expect(pub.storeSlug).toBe('taller-kamentsa');
    expect(pub.publicSocialLinks).toEqual({ instagram: 'https://instagram.com/tallerkamentsa' });
    expect(pub.publicContactPhone).toBeNull();
    expect(pub.publicAddress).toBeNull();
  });

  it('impide que el administrador active comisión diferencial en updateProduct por permisos ya heredados de global o tienda', async () => {
    const now = new Date();
    const productUpdateMock = jest.fn().mockResolvedValue({});
    const existingProduct = {
      id: 'prod-inherited-1',
      storeId: 'store-1',
      categoryId: 'cat-1',
      slug: 'collar-1',
      sku: 'COL-01',
      referenceCode: null,
      name: 'Collar Tradicional',
      shortDesc: null,
      description: 'Collar artesanal',
      price: 80000,
      promoPrice: null,
      weightGrams: 100,
      dimensions: null,
      regulatoryNote: null,
      status: 'activo',
      isVisible: true,
      isFeatured: false,
      exposeStoreName: false,
      exposeStorePhone: false,
      exposeStoreAddress: false,
      exposeStoreSocialLinks: false,
      specialPermissionsActive: false,
      specialCommissionPercent: null,
      specialPermissionsStartsAt: null,
      specialPermissionsExpiresAt: null,
      ratingAvg: 0,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
      store: {
        id: 'store-1',
        userId: 'u-vendor',
        name: 'Taller Uno',
        slug: 'taller-uno',
        logoUrl: null,
        city: 'Sibundoy',
        address: 'Dir 1',
        contactPhone: '3001112222',
        contactWhatsapp: '3001112222',
        socialLinks: null,
        capabilities: DEFAULT_STORE_CAPABILITIES,
        isOfficial: false,
        useGlobalCommission: true,
        commissionPercent: null,
        showBrandPublicly: true,
        showContactPublicly: false,
        showAddressPublicly: false,
        showSocialLinksPublicly: false,
      },
      category: { name: 'Artesanías', slug: 'artesanias' },
      images: [],
      variants: [],
      inventories: [{ id: 'inv-1', variantId: null, stockActual: 4 }],
    };

    const prismaMock = {
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(existingProduct),
        findUniqueOrThrow: jest.fn().mockResolvedValue(existingProduct),
        update: productUpdateMock,
      },
      productImage: { deleteMany: jest.fn(), createMany: jest.fn() },
      productPermissionRequest: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          product: { update: productUpdateMock },
          productImage: { deleteMany: jest.fn(), createMany: jest.fn() },
        }),
      ),
    };

    const tariffsMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        currency: 'COP',
        storeDefaultCommissionPercent: 10,
        storeDefaultFixedFee: 0,
        cabinDefaultCommissionPercent: 12,
        cabinDefaultFixedFee: 0,
        requireStoreApproval: true,
        requireCabinHostApproval: true,
        productSpecialCommissionSurchargePercent: 3,
        productSpecialDefaultDurationDays: 30,
        storeDefaultPermissions: {
          showBrandPublicly: false,
          showContactPublicly: true,
          showAddressPublicly: false,
          showSocialLinksPublicly: false,
          capabilities: DEFAULT_STORE_CAPABILITIES,
        },
      }),
    };

    const service = new ProductsService(
      prismaMock as never,
      { record: jest.fn() } as never,
      tariffsMock as never,
      { notifyInternal: jest.fn(), notifyUsersWithPermissions: jest.fn() } as never,
    );

    const admin = makeActor('admin-1', [PERMISSIONS.PRODUCTS_UPDATE, PERMISSIONS.STORES_MANAGE_ALL]);
    await service.updateProduct(
      'prod-inherited-1',
      {
        exposeStoreName: true, // heredado de tienda
        exposeStorePhone: true, // heredado de configuración global
        exposeStoreAddress: false,
        exposeStoreSocialLinks: false,
        isFeatured: false,
      },
      admin,
      {},
    );

    expect(productUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          exposeStoreName: false,
          exposeStorePhone: false,
          specialPermissionsActive: false,
          specialCommissionPercent: null,
        }),
      }),
    );
  });

  it('propaga showBrandPublicly global en vivo en StoresService.listPublicStores', async () => {
    const findManyMock = jest.fn().mockResolvedValue([
      {
        id: 'st-1',
        slug: 'tienda-global-vis',
        name: 'Tejidos del Valle',
        shortDesc: 'Artesanía viva',
        culturalFocus: 'Tejido',
        city: 'Sibundoy',
        department: 'Putumayo',
        logoUrl: null,
        coverImageUrl: null,
        isOfficial: false,
        contactEmail: 'hola@tejidos.co',
        contactPhone: '3101112222',
        contactWhatsapp: '3101112222',
        address: 'Cra 1 # 2-3',
        socialLinks: null,
        showBrandPublicly: false,
        showContactPublicly: false,
        showAddressPublicly: false,
        showSocialLinksPublicly: false,
        _count: { products: 4 },
      },
    ]);

    const tariffsMock = {
      getGlobalTariffConfig: jest.fn().mockResolvedValue({
        currency: 'COP',
        storeDefaultCommissionPercent: 10,
        storeDefaultFixedFee: 0,
        cabinDefaultCommissionPercent: 12,
        cabinDefaultFixedFee: 0,
        requireStoreApproval: true,
        requireCabinHostApproval: true,
        storeDefaultPermissions: {
          showBrandPublicly: true,
          showContactPublicly: true,
          showAddressPublicly: false,
          showSocialLinksPublicly: false,
          capabilities: DEFAULT_STORE_CAPABILITIES,
        },
      }),
    };

    const storesService = new StoresService(
      { store: { findMany: findManyMock } } as never,
      { record: jest.fn() } as never,
      tariffsMock as never,
    );

    const list = await storesService.listPublicStores();
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({ showBrandPublicly: true }),
      }),
    );
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Tejidos del Valle');
    expect(list[0].publicContact?.phone).toBe('3101112222');
    expect(list[0].publicAddress).toBeNull();
  });
});
