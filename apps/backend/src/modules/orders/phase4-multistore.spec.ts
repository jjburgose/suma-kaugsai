import {
  checkoutMultiStoreSchema,
  createCabinSchema,
  createProductSchema,
  updateProductSchema,
} from '@suma-kaugsai/shared-validation';

describe('Fase 4 — Validaciones multi-tienda, privacidad puntual y checkout agrupado', () => {
  it('valida checkoutMultiStoreSchema con múltiples tiendas y dirección de envío', () => {
    const parsed = checkoutMultiStoreSchema.safeParse({
      storeDeliveries: [
        { storeKey: 'official', deliveryMethod: 'recogida_maloca' },
        {
          storeKey: '11111111-1111-4111-8111-111111111111',
          deliveryMethod: 'envio_nacional',
        },
      ],
      defaultDeliveryMethod: 'envio_nacional',
      shippingAddress: {
        recipient: 'María Kamentsa',
        phone: '3105551234',
        department: 'Putumayo',
        city: 'Sibundoy',
        addressLine: 'Calle 10 # 5-20',
      },
      customerNotes: 'Entregar en horario de la tarde',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.storeDeliveries).toHaveLength(2);
      expect(parsed.data.shippingAddress?.city).toBe('Sibundoy');
    }
  });

  it('mantiene overrides de visibilidad puntual sin activar cuando no se envían en createProductSchema', () => {
    const parsed = createProductSchema.safeParse({
      categoryId: '11111111-1111-4111-8111-111111111111',
      storeId: '22222222-2222-4222-8222-222222222222',
      name: 'Chumbe artesanal tejido a mano',
      sku: 'ART-CHUMBE-01',
      description: 'Tejido tradicional elaborado por maestras artesanas del Valle de Sibundoy.',
      price: 120000,
      initialStock: 5,
      stockMinimo: 2,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.exposeStoreName).toBeUndefined();
      expect(parsed.data.exposeStorePhone).toBeUndefined();
      expect(parsed.data.exposeStoreAddress).toBeUndefined();
    }
  });

  it('permite activar overrides puntuales de visibilidad en actualización de producto', () => {
    const parsed = updateProductSchema.safeParse({
      exposeStoreName: true,
      exposeStorePhone: true,
      exposeStoreAddress: false,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.exposeStoreName).toBe(true);
      expect(parsed.data.exposeStorePhone).toBe(true);
      expect(parsed.data.exposeStoreAddress).toBe(false);
    }
  });

  it('valida visibilidad puntual y modo de moderación de reseñas en cabañas', () => {
    const parsed = createCabinSchema.safeParse({
      name: 'Cabaña Colibrí del Bosque',
      description: 'Cabaña ecológica rodeada de bosque de niebla y senderos ancestrales.',
      city: 'Sibundoy',
      approxLocation: 'A 10 minutos del parque central',
      exactAddress: 'Vereda San Pedro Km 3',
      pricePerNight: 220000,
      reviewModerationMode: 'revision_manual',
      exposeHostPhone: true,
      exposeHostAddress: false,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.reviewModerationMode).toBe('revision_manual');
      expect(parsed.data.exposeHostPhone).toBe(true);
      expect(parsed.data.exposeHostAddress).toBe(false);
    }
  });
});
