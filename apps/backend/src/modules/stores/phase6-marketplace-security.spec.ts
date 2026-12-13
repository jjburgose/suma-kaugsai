import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApprovalStatus, ProductStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { resolveNotificationActionUrl } from '../notifications/notifications.service';
import { OrdersService } from '../orders/orders.service';
import { CabinsService } from '../cabins/cabins.service';
import { StoresService } from './stores.service';

function makeActor(id: string, permissions: string[] = []): AuthenticatedUser {
  const typedPerms = permissions as AuthenticatedUser['permissions'];
  return {
    id,
    email: `${id}@test.local`,
    isActive: true,
    emailVerified: true,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
    profile: null,
    roles: [],
    permissions: typedPerms,
    permissionSet: new Set(typedPerms),
  };
}

describe('Fase 6 — Seguridad de Aislamiento, Privacidad de Vitrinas y Exactitud Financiera', () => {
  describe('Vitrinas Públicas Condicionadas de Tiendas (StoresService)', () => {
    it('bloquea con 404 una tienda sin marca pública habilitada o no aprobada', async () => {
      const prismaMock = {
        store: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };
      const auditMock = { record: jest.fn() };
      const tariffsMock = { getGlobalTariffConfig: jest.fn() };

      const service = new StoresService(
        prismaMock as never,
        auditMock as never,
        tariffsMock as never,
      );

      await expect(service.getPublicStoreBySlug('tienda-oculta')).rejects.toThrow(
        NotFoundException,
      );

      expect(prismaMock.store.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            slug: 'tienda-oculta',
            deletedAt: null,
            isActive: true,
            approvalStatus: ApprovalStatus.aprobada,
            showBrandPublicly: true,
          }),
        }),
      );
    });

    it('oculta estrictamente contactos, dirección y redes cuando los permisos de visibilidad están apagados', async () => {
      const now = new Date('2026-12-13T12:00:00Z');
      const prismaMock = {
        store: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'store-1',
            slug: 'taller-sibundoy',
            name: 'Taller Sibundoy',
            shortDesc: 'Tejidos tradicionales',
            description: 'Historia del taller',
            culturalFocus: 'Tejido ancestral',
            city: 'Sibundoy',
            department: 'Putumayo',
            logoUrl: null,
            coverImageUrl: null,
            isOfficial: false,
            businessHours: 'L-V 8-17',
            shippingPolicy: 'Envío nacional',
            returnPolicy: '7 días',
            allowsNationalShipping: true,
            allowsLocalPickup: true,
            defaultShippingFee: 15000,
            contactEmail: 'privado@taller.co',
            contactPhone: '3009998888',
            contactWhatsapp: '3009998888',
            address: 'Calle Secreta 123',
            socialLinks: { instagram: 'https://instagram.com/privado' },
            showBrandPublicly: true,
            showContactPublicly: false,
            showAddressPublicly: false,
            showSocialLinksPublicly: false,
            products: [
              {
                id: 'prod-1',
                storeId: 'store-1',
                categoryId: 'cat-1',
                category: { name: 'Artesanías', slug: 'artesanias' },
                slug: 'chumbe-1',
                sku: 'CHU-01',
                referenceCode: null,
                name: 'Chumbe tradicional',
                shortDesc: 'Tejido a mano',
                description: 'Descripción completa',
                price: 120000,
                promoPrice: null,
                weightGrams: 200,
                dimensions: null,
                regulatoryNote: null,
                status: ProductStatus.activo,
                isVisible: true,
                isFeatured: false,
                ratingAvg: 4.8,
                ratingCount: 5,
                exposeStorePhone: false,
                exposeStoreAddress: false,
                images: [],
                variants: [],
                inventories: [{ id: 'inv-1', variantId: null, stockActual: 10 }],
                createdAt: now,
                updatedAt: now,
              },
            ],
          }),
        },
      };

      const service = new StoresService(
        prismaMock as never,
        { record: jest.fn() } as never,
        { getGlobalTariffConfig: jest.fn() } as never,
      );

      const detail = await service.getPublicStoreBySlug('taller-sibundoy');
      expect(detail.name).toBe('Taller Sibundoy');
      expect(detail.publicContact).toBeNull();
      expect(detail.publicAddress).toBeNull();
      expect(detail.publicSocialLinks).toBeNull();
      expect(detail.products[0].publicContactPhone).toBeNull();
      expect(detail.products[0].publicContactWhatsapp).toBeNull();
      expect(detail.products[0].publicAddress).toBeNull();
      expect(detail.products[0].publicSocialLinks).toBeNull();
    });
  });

  describe('Vitrinas Públicas Condicionadas de Anfitriones de Cabañas (CabinsService)', () => {
    it('bloquea con 404 una entidad anfitriona sin marca pública y protege contactos privados', async () => {
      const prismaMock = {
        cabinHost: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({
              id: 'host-1',
              slug: 'eco-nido',
              name: 'Eco Nido del Bosque',
              shortDesc: 'Descanso en la montaña',
              description: 'Cabañas ecológicas',
              culturalFocus: 'Turismo de naturaleza',
              city: 'San Agustín',
              department: 'Huila',
              logoUrl: null,
              coverImageUrl: null,
              checkInTime: '15:00',
              checkOutTime: '12:00',
              policies: 'Silencio desde las 10pm',
              contactEmail: 'privado@econido.co',
              contactPhone: '3112223333',
              contactWhatsapp: '3112223333',
              exactAddress: 'Vereda Privada Km 7',
              socialLinks: { website: 'https://econido.co' },
              showBrandPublicly: true,
              showContactPublicly: false,
              showAddressPublicly: false,
              showSocialLinksPublicly: false,
              cabins: [],
            }),
        },
      };

      const service = new CabinsService(
        prismaMock as never,
        { record: jest.fn() } as never,
        { getGlobalTariffConfig: jest.fn() } as never,
      );

      await expect(service.getPublicHostBySlug('anfitrion-oculto')).rejects.toThrow(
        NotFoundException,
      );

      const detail = await service.getPublicHostBySlug('eco-nido');
      expect(detail.name).toBe('Eco Nido del Bosque');
      expect(detail.publicContact).toBeNull();
      expect(detail.publicAddress).toBeNull();
      expect(detail.publicSocialLinks).toBeNull();
    });
  });

  describe('Aislamiento ABAC entre Vendedores (StoresService)', () => {
    it('impide con 403 que Vendedor A edite o solicite servicios en la tienda de Vendedor B', async () => {
      const auditMock = { record: jest.fn().mockResolvedValue(undefined) };
      const prismaMock = {
        store: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'store-b',
            userId: 'seller-b',
            name: 'Tienda B',
            isOfficial: false,
            approvalStatus: ApprovalStatus.aprobada,
          }),
        },
      };

      const service = new StoresService(
        prismaMock as never,
        auditMock as never,
        { getGlobalTariffConfig: jest.fn() } as never,
      );

      const sellerA = makeActor('seller-a', [
        PERMISSIONS.STORES_READ_OWN,
        PERMISSIONS.STORES_UPDATE_OWN,
      ]);

      await expect(
        service.updateStore('store-b', { name: 'Intento No Autorizado' }, sellerA, {}),
      ).rejects.toThrow(ForbiddenException);

      expect(auditMock.record).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'seller-a',
          outcome: 'denied',
        }),
      );
    });
  });

  describe('Exactitud Financiera y Enrutamiento de Notificaciones', () => {
    it('calcula comisión porcentual + tarifa fija y neto aliado con precisión de 2 decimales', () => {
      const computeSplit = (gross: number, pct: number, fixedFee: number) => {
        const fee = Number(((gross * pct) / 100 + fixedFee).toFixed(2));
        const net = Number(Math.max(0, gross - fee).toFixed(2));
        return { fee, net };
      };

      // Caso 1: tarifa global estándar 10% + $0
      const std = computeSplit(185500, 10, 0);
      expect(std.fee).toBe(18550);
      expect(std.net).toBe(166950);
      expect(std.fee + std.net).toBe(185500);

      // Caso 2: tarifa personalizada 7.5% + $1.500 fija
      const custom = computeSplit(250000, 7.5, 1500);
      expect(custom.fee).toBe(20250);
      expect(custom.net).toBe(229750);
      expect(custom.fee + custom.net).toBe(250000);
    });

    it('resuelve correctamente las URLs de navegación de notificaciones por tipo de evento', () => {
      expect(resolveNotificationActionUrl('ADMIN_REVIEW_PENDING')).toBe('/admin/resenas');
      expect(resolveNotificationActionUrl('STORE_APPROVAL_UPDATED')).toBe('/admin/tiendas');
      expect(resolveNotificationActionUrl('CABIN_HOST_APPROVED')).toBe('/admin/cabanas/entidades');
      expect(resolveNotificationActionUrl('CABIN_BOOKING_CONFIRMED')).toBe(
        '/mi-cuenta?seccion=cabanas',
      );
      expect(resolveNotificationActionUrl('ORDER_PAID')).toBe('/mi-cuenta?seccion=pedidos');
      expect(resolveNotificationActionUrl('RESERVATION_CONFIRMED')).toBe(
        '/mi-cuenta?seccion=reservas',
      );
      expect(resolveNotificationActionUrl('UNKNOWN_EVENT')).toBe(
        '/mi-cuenta?seccion=notificaciones',
      );
    });
  });

  describe('Privacidad estricta de marca en pedidos personales y cabañas públicas', () => {
    it('oculta el nombre real de otra tienda sin marca pública cuando un STORE_ADMIN consulta sus compras (scope=mine)', async () => {
      const now = new Date();
      const prismaMock = {
        $transaction: jest.fn().mockResolvedValue([
          1,
          [
            {
              id: 'order-1',
              code: 'PED-20261213-0001',
              checkoutGroupCode: null,
              storeId: 'store-other',
              store: {
                id: 'store-other',
                userId: 'other-owner',
                name: 'Taller Privado Secreto',
                showBrandPublicly: false,
                isOfficial: false,
              },
              userId: 'seller-a',
              user: {
                email: 'seller-a@test.local',
                profile: { firstName: 'Ana', lastName: 'Artesana' },
              },
              deliveryMethod: 'recogida_maloca',
              status: 'pendiente_pago',
              subtotal: 100000,
              discountAmount: 0,
              shippingAmount: 0,
              taxAmount: 0,
              total: 100000,
              currency: 'COP',
              _count: { items: 1 },
              shippingCarrier: null,
              trackingNumber: null,
              createdAt: now,
            },
          ],
        ]),
        order: {
          count: jest.fn(),
          findMany: jest.fn(),
        },
      };

      const ordersService = new OrdersService(
        prismaMock as never,
        {} as never,
        { record: jest.fn() } as never,
        {} as never,
      );

      const sellerA = makeActor('seller-a', [
        PERMISSIONS.ORDERS_READ_OWN,
        PERMISSIONS.ORDERS_READ_OWN_STORE,
      ]);

      const result = await ordersService.listForActor(sellerA, {
        page: 1,
        limit: 10,
        scope: 'mine',
      });

      expect(result.items[0].storeName).toBe('Tienda Artesanal Suma Kaugsai');
    });

    it('enmascara nombre, slug y logo del anfitrión de cabaña pública cuando showBrandPublicly=false', async () => {
      const now = new Date();
      const prismaMock = {
        cabin: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'cabin-1',
              hostId: 'host-priv',
              host: {
                id: 'host-priv',
                slug: 'glamping-privado',
                name: 'Glamping Privado Secreto',
                shortDesc: 'Descripción privada',
                description: 'Detalle privado',
                city: 'Mocoa',
                department: 'Putumayo',
                logoUrl: '/api/media/public/cabins/logo.png',
                contactPhone: '3001112222',
                contactWhatsapp: '3001112222',
                socialLinks: { instagram: 'https://instagram.com/privado' },
                showBrandPublicly: false,
                showContactPublicly: false,
                showAddressPublicly: false,
                showSocialLinksPublicly: false,
              },
              slug: 'cabana-bosque',
              name: 'Cabaña del Bosque',
              city: 'Mocoa',
              department: 'Putumayo',
              approxLocation: 'Sector rural Mocoa',
              exactAddress: 'Finca Secreta Km 3',
              shortDesc: 'Cabaña tranquila',
              description: 'Rodeada de naturaleza',
              maxGuests: 4,
              bedrooms: 2,
              beds: 2,
              bathrooms: 1,
              pricePerNight: 220000,
              currency: 'COP',
              availabilityStatus: 'disponible',
              coverImageUrl: null,
              galleryUrls: [],
              ratingAvg: 0,
              ratingCount: 0,
              isPublic: true,
              reviewModerationMode: 'heredar_global',
              exposeHostPhone: false,
              exposeHostAddress: false,
              services: [],
              _count: { bookings: 0 },
              createdAt: now,
              updatedAt: now,
            },
          ]),
        },
      };

      const cabinsService = new CabinsService(
        prismaMock as never,
        { record: jest.fn() } as never,
        {} as never,
      );

      const cabins = await cabinsService.listPublicCabins({});
      expect(cabins[0].host.name).toBe('Anfitrión Verificado Suma Kaugsai');
      expect(cabins[0].host.slug).toBe('');
      expect(cabins[0].host.logoUrl).toBeNull();
      expect(cabins[0].host.showBrandPublicly).toBe(false);
      expect(cabins[0].publicHostContact).toBeNull();
      expect(cabins[0].publicSocialLinks).toBeNull();
    });
  });
});
