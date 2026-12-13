import {
  createMarketplaceAddonSchema,
  createStoreSchema,
  updateGlobalTariffsSchema,
  updateStoreGovernanceSchema,
} from '@suma-kaugsai/shared-validation';

describe('Fase 2 — Validación de Tarifas Globales, Servicios Mensuales y Gobernanza de Tiendas', () => {
  it('valida configuración de tarifas globales por venta y reserva', () => {
    const parsed = updateGlobalTariffsSchema.safeParse({
      storeDefaultCommissionPercent: 9.5,
      storeDefaultFixedFee: 1000,
      cabinDefaultCommissionPercent: 12,
      cabinDefaultFixedFee: 0,
      requireStoreApproval: true,
      requireCabinHostApproval: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('valida creación de un servicio adicional mensual', () => {
    const parsed = createMarketplaceAddonSchema.safeParse({
      code: 'ADDON_CATALOGO_VIP',
      featureKey: 'FEATURED_HOME_BOOST',
      name: 'Catálogo Destacado VIP',
      description: 'Prioridad visual en portada principal',
      scope: 'ambos',
      monthlyPrice: 55000,
      currency: 'COP',
      sortOrder: 7,
      isActive: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('valida creación de tienda artesanal y rechaza sin enfoque cultural suficiente', () => {
    const invalid = createStoreSchema.safeParse({
      name: 'Mi Local',
      city: 'Mocoa',
      culturalFocus: 'Corto',
    });
    expect(invalid.success).toBe(false);

    const valid = createStoreSchema.safeParse({
      name: 'Taller Artesanal Inga',
      city: 'Sibundoy',
      department: 'Putumayo',
      culturalFocus: 'Tejidos tradicionales elaborados por familias artesanas del Valle de Sibundoy.',
      allowsNationalShipping: true,
      allowsLocalPickup: true,
      defaultShippingFee: 15000,
    });
    expect(valid.success).toBe(true);
  });

  it('valida aprobación cultural con tarifa personalizada, servicios mensuales y matriz de capacidades', () => {
    const addonId = '22222222-2222-4222-8222-222222222222';
    const parsed = updateStoreGovernanceSchema.safeParse({
      approvalStatus: 'aprobada',
      approvalNotes: 'Aprobada por autenticidad artesanal',
      isActive: true,
      useGlobalCommission: false,
      commissionPercent: 8,
      fixedFeeAmount: 0,
      tariffNotes: 'Acuerdo especial comunidad local 8%',
      showBrandPublicly: true,
      showContactPublicly: true,
      showAddressPublicly: false,
      capabilities: {
        canManageBranding: true,
        canManageProducts: true,
        canManageInventory: true,
        canManageOrders: true,
        canManageSuppliers: false,
        canViewFinancialSummary: true,
      },
      reviewModerationMode: 'revision_manual',
      addons: [
        {
          addonId,
          status: 'activo',
          useGlobalPrice: false,
          customMonthlyPrice: 30000,
          billingDayOfMonth: 5,
          notes: 'Descuento primer semestre',
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
