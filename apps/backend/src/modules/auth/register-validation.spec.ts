import {
  activatePartnerRoleSchema,
  registerSchema,
} from '@suma-kaugsai/shared-validation';

describe('Fase 1 — Validación de Registro Multi-Perfil y Activación de Aliados', () => {
  const basePersonal = {
    firstName: 'Camila',
    lastName: 'Chindoy',
    email: 'camila@example.com',
    password: 'PasswordSegura1!',
    acceptedTerms: true as const,
  };

  it('permite registro simple de participante sin datos de tienda ni cabaña', () => {
    const parsed = registerSchema.safeParse(basePersonal);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.accountTypes).toEqual(['participant']);
    }
  });

  it('rechaza registro como vendedor de tienda si falta enfoque cultural o términos comerciales', () => {
    const missingCultural = registerSchema.safeParse({
      ...basePersonal,
      accountTypes: ['participant', 'store_owner'],
      initialStore: {
        name: 'Tejidos Sibundoy',
        city: 'Sibundoy',
        culturalFocus: 'Corto',
      },
      acceptedCommercialTerms: true,
    });
    expect(missingCultural.success).toBe(false);

    const missingCommercial = registerSchema.safeParse({
      ...basePersonal,
      accountTypes: ['participant', 'store_owner'],
      initialStore: {
        name: 'Tejidos Sibundoy',
        city: 'Sibundoy',
        culturalFocus: 'Artesanías tradicionales tejidas a mano por comunidad Kamëntsá.',
      },
      acceptedCommercialTerms: false,
    });
    expect(missingCommercial.success).toBe(false);
  });

  it('acepta registro combinado de Tienda Artesanal + Anfitrión de Cabañas con servicios solicitados', () => {
    const addonUuid = '11111111-1111-4111-8111-111111111111';
    const parsed = registerSchema.safeParse({
      ...basePersonal,
      accountTypes: ['participant', 'store_owner', 'cabin_host'],
      initialStore: {
        name: 'Arte Ancestral del Valle',
        city: 'Sibundoy',
        department: 'Putumayo',
        culturalFocus: 'Piezas tejidas en chaquira y lana natural con simbología ancestral.',
        requestedAddonIds: [addonUuid],
      },
      initialCabinHost: {
        name: 'Eco-Refugio La Niebla',
        city: 'Colón',
        department: 'Putumayo',
        culturalFocus: 'Cabañas ecológicas rodeadas de bosque andino amazónico.',
        requestedAddonIds: [addonUuid],
      },
      acceptedCommercialTerms: true,
    });

    expect(parsed.success).toBe(true);
  });

  it('valida activación posterior de perfil aliado desde Mi Cuenta', () => {
    const parsed = activatePartnerRoleSchema.safeParse({
      accountTypes: ['store_owner'],
      initialStore: {
        name: 'Herbolaria Viva',
        city: 'Mocoa',
        culturalFocus: 'Productos botánicos y saberes tradicionales preparados por familias locales.',
      },
      acceptedCommercialTerms: true,
    });
    expect(parsed.success).toBe(true);
  });
});
