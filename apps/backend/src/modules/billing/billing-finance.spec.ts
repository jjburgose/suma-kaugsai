import {
  createBankAccountSchema,
  createBillingProfileSchema,
  generateMonthlyChargesSchema,
  updateMonthlyChargeStatusSchema,
} from '@suma-kaugsai/shared-validation';

describe('Fase 3 — Validación de Facturación, Cuentas Bancarias y Cargos Mensuales', () => {
  it('valida creación de perfil fiscal de persona jurídica con NIT y DV', () => {
    const parsed = createBillingProfileSchema.safeParse({
      label: 'Razón Social Artesanías SAS',
      personType: 'juridica',
      documentType: 'NIT',
      documentNumber: '901234567',
      verificationDigit: '4',
      legalName: 'Artesanías del Valle SAS',
      taxRegime: 'responsable_iva',
      ciiuCode: '4771',
      billingEmail: 'facturacion@artesaniasvalle.co',
      billingPhone: '+57 310 000 0000',
      fiscalAddress: 'Carrera 10 # 12-34',
      city: 'Sibundoy',
      department: 'Putumayo',
      isDefault: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('valida cuenta bancaria y rechaza caracteres inválidos en número de cuenta', () => {
    const invalid = createBankAccountSchema.safeParse({
      bankName: 'Bancolombia',
      accountType: 'ahorros',
      accountNumber: 'ABC-123',
      holderName: 'Camila Chindoy',
      holderDocumentType: 'CC',
      holderDocumentNumber: '1085123456',
    });
    expect(invalid.success).toBe(false);

    const valid = createBankAccountSchema.safeParse({
      bankName: 'Bancolombia',
      accountType: 'ahorros',
      accountNumber: '245-123456-78',
      holderName: 'Camila Chindoy',
      holderDocumentType: 'CC',
      holderDocumentNumber: '1085123456',
      interbankKey: 'camila@llave.co',
      isPrimary: true,
    });
    expect(valid.success).toBe(true);
  });

  it('valida generación de cargos mensuales por periodo YYYY-MM y actualización de estado', () => {
    expect(generateMonthlyChargesSchema.safeParse({ billingPeriod: '2026-12' }).success).toBe(true);
    expect(generateMonthlyChargesSchema.safeParse({ billingPeriod: '2026-13' }).success).toBe(
      false,
    );
    expect(
      updateMonthlyChargeStatusSchema.safeParse({
        status: 'pagado',
        notes: 'Transferencia confirmada',
      }).success,
    ).toBe(true);
  });
});
