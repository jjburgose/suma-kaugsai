'use client';

import {
  PERMISSIONS,
  type BankAccountType,
  type BillingProfileItem,
  type DocumentVerificationStatus,
  type LegalPersonType,
  type TaxRegime,
} from '@suma-kaugsai/shared-types';
import {
  createBankAccountSchema,
  createBillingProfileSchema,
} from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Landmark,
  Loader2,
  Lock,
  Plus,
  Store,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton } from '@/components/ui/table-pagination';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { billingApi } from '@/features/billing/services/billing-api';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { storesApi } from '@/features/stores/services/stores-api';
import { ApiClientError } from '@/services/api-client';

const VERIFICATION_LABELS: Record<DocumentVerificationStatus, string> = {
  incompleto: 'Incompleto',
  pendiente_revision: 'Pendiente revisión',
  verificado: 'Verificado',
  rechazado: 'Rechazado',
};

const VERIFICATION_VARIANTS: Record<
  DocumentVerificationStatus,
  'success' | 'ochre' | 'earth' | 'muted'
> = {
  incompleto: 'muted',
  pendiente_revision: 'ochre',
  verificado: 'success',
  rechazado: 'earth',
};

const TAX_REGIME_LABELS: Record<TaxRegime, string> = {
  no_responsable_iva: 'No responsable de IVA',
  responsable_iva: 'Responsable de IVA',
  regimen_simple: 'Régimen Simple (RST)',
  gran_contribuyente: 'Gran Contribuyente',
};

const ACCOUNT_TYPE_LABELS: Record<BankAccountType, string> = {
  ahorros: 'Cuenta de Ahorros',
  corriente: 'Cuenta Corriente',
  billetera_digital: 'Billetera Digital (Nequi / Daviplata)',
};

const COLOMBIA_BANKS = [
  'Bancolombia',
  'Davivienda',
  'Banco de Bogotá',
  'BBVA Colombia',
  'Banco de Occidente',
  'Banco Popular',
  'Banco AV Villas',
  'Banco Caja Social',
  'Banco Agrario',
  'Scotiabank Colpatria',
  'Nequi',
  'Daviplata',
  'Nu Colombia',
  'Lulo Bank',
  'Otro',
];

function AdminBillingContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canVerify = hasPermission(PERMISSIONS.BILLING_VERIFY);
  const canManageOwn = hasPermission(PERMISSIONS.BILLING_MANAGE_OWN) || canVerify;
  const canSeeStores =
    hasPermission(PERMISSIONS.STORES_READ_OWN) || hasPermission(PERMISSIONS.STORES_MANAGE_ALL);
  const canSeeHosts =
    hasPermission(PERMISSIONS.CABINS_READ_OWN) || hasPermission(PERMISSIONS.CABINS_HOSTS_MANAGE);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<BillingProfileItem | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    label: 'Perfil Principal',
    personType: 'natural' as LegalPersonType,
    documentType: 'CC',
    documentNumber: '',
    verificationDigit: '',
    legalName: '',
    taxRegime: 'no_responsable_iva' as TaxRegime,
    ciiuCode: '',
    billingEmail: '',
    billingPhone: '',
    fiscalAddress: '',
    city: '',
    department: '',
    isDefault: true,
  });

  const [bankModalProfile, setBankModalProfile] = useState<BillingProfileItem | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankForm, setBankForm] = useState({
    bankName: 'Bancolombia',
    accountType: 'ahorros' as BankAccountType,
    accountNumber: '',
    holderName: '',
    holderDocumentType: 'CC',
    holderDocumentNumber: '',
    interbankKey: '',
    isPrimary: true,
  });

  const profilesQuery = useQuery({
    queryKey: ['admin', 'billing', 'profiles'],
    queryFn: () => billingApi.listProfiles(),
  });

  const storesQuery = useQuery({
    queryKey: ['admin', 'stores'],
    queryFn: () => storesApi.listAdminStores(),
    enabled: canSeeStores,
  });

  const hostsQuery = useQuery({
    queryKey: ['admin', 'cabin-hosts'],
    queryFn: () => cabinsApi.listHosts(true),
    enabled: canSeeHosts,
  });

  const profiles = profilesQuery.data ?? [];
  const stores = storesQuery.data ?? [];
  const hosts = hostsQuery.data ?? [];

  const saveProfileMutation = useMutation({
    mutationFn: () => {
      if (editingProfile) {
        return billingApi.updateProfile(editingProfile.id, profileForm);
      }
      const parsed = createBillingProfileSchema.safeParse(profileForm);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return billingApi.createProfile(parsed.data);
    },
    onSuccess: () => {
      setProfileModalOpen(false);
      setEditingProfile(null);
      setProfileError(null);
      setFeedback({
        type: 'success',
        message: editingProfile
          ? 'Perfil de facturación actualizado correctamente.'
          : 'Perfil de facturación creado y enviado a verificación.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
    },
    onError: (err) => {
      setProfileError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const addBankMutation = useMutation({
    mutationFn: () => {
      if (!bankModalProfile) throw new Error('Perfil no seleccionado.');
      const parsed = createBankAccountSchema.safeParse(bankForm);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return billingApi.addBankAccount(bankModalProfile.id, parsed.data);
    },
    onSuccess: () => {
      setBankModalProfile(null);
      setBankError(null);
      setFeedback({
        type: 'success',
        message:
          'Cuenta bancaria registrada y cifrada con AES-256-GCM para futuras liquidaciones.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
    },
    onError: (err) => {
      setBankError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteBankMutation = useMutation({
    mutationFn: (accountId: string) => billingApi.deleteBankAccount(accountId),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Cuenta bancaria eliminada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const verifyProfileMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'verificado' | 'rechazado' }) =>
      billingApi.verifyProfile(id, { verificationStatus: status }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Estado documental del perfil actualizado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
    },
  });

  const verifyBankMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'verificado' | 'rechazado' }) =>
      billingApi.verifyBankAccount(id, { verificationStatus: status }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Estado de la cuenta bancaria actualizado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
    },
  });

  const assignEntityMutation = useMutation({
    mutationFn: (payload: {
      entityType: 'tienda' | 'cabana_host';
      entityId: string;
      billingProfileId: string | null;
    }) => billingApi.assignEntity(payload),
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message: 'Perfil fiscal vinculado a tu tienda / entidad correctamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stores'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-hosts'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  async function handleUploadDoc(profileId: string, docType: 'rut' | 'chamber', file?: File) {
    if (!file) return;
    try {
      await billingApi.uploadDocument(profileId, docType, file);
      setFeedback({
        type: 'success',
        message: `Soporte (${docType === 'rut' ? 'RUT' : 'Cámara de Comercio'}) cargado en almacenamiento privado.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'billing', 'profiles'] });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    }
  }

  function openCreateProfile() {
    setEditingProfile(null);
    setProfileError(null);
    setProfileForm({
      label: profiles.length === 0 ? 'Perfil Fiscal Principal' : `Perfil Fiscal ${profiles.length + 1}`,
      personType: 'natural',
      documentType: 'CC',
      documentNumber: '',
      verificationDigit: '',
      legalName: '',
      taxRegime: 'no_responsable_iva',
      ciiuCode: '',
      billingEmail: '',
      billingPhone: '',
      fiscalAddress: '',
      city: '',
      department: '',
      isDefault: profiles.length === 0,
    });
    setProfileModalOpen(true);
  }

  function openEditProfile(p: BillingProfileItem) {
    setEditingProfile(p);
    setProfileError(null);
    setProfileForm({
      label: p.label,
      personType: p.personType,
      documentType: p.documentType,
      documentNumber: p.documentNumber,
      verificationDigit: p.verificationDigit ?? '',
      legalName: p.legalName,
      taxRegime: p.taxRegime,
      ciiuCode: p.ciiuCode ?? '',
      billingEmail: p.billingEmail,
      billingPhone: p.billingPhone ?? '',
      fiscalAddress: p.fiscalAddress,
      city: p.city,
      department: p.department ?? '',
      isDefault: p.isDefault,
    });
    setProfileModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest">
            Facturación y Cuentas Bancarias
          </h1>
          <p className="text-sm text-brand-ink/70">
            Registra tus datos fiscales, RUT y cuentas bancarias cifradas para preparar futuras
            liquidaciones y giros. Puedes reutilizar un mismo perfil en varias tiendas/entidades o
            crear uno independiente por local.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <TableExportButton
            fileName="perfiles_facturacion"
            sheetName="Facturación"
            rows={profiles}
            columns={[
              { header: 'Etiqueta', value: (p) => p.label },
              { header: 'Razón Social / Nombre', value: (p) => p.legalName },
              { header: 'Tipo persona', value: (p) => (p.personType === 'juridica' ? 'Jurídica' : 'Natural') },
              { header: 'Documento', value: (p) => `${p.documentType} ${p.documentNumber}` },
              { header: 'Régimen tributario', value: (p) => TAX_REGIME_LABELS[p.taxRegime] },
              { header: 'Correo facturación', value: (p) => p.billingEmail },
              { header: 'Ciudad', value: (p) => p.city },
              { header: 'Estado verificación', value: (p) => VERIFICATION_LABELS[p.verificationStatus] },
              { header: 'Cuentas bancarias', value: (p) => p.bankAccounts.length },
              {
                header: 'Cuenta principal (enmascarada)',
                value: (p) => {
                  const primary = p.bankAccounts.find((b) => b.isPrimary) ?? p.bankAccounts[0];
                  return primary ? `${primary.bankName} ${primary.accountMasked}` : '';
                },
              },
            ]}
          />
          {canManageOwn && (
            <Button onClick={openCreateProfile}>
              <Plus className="mr-2 h-4 w-4" />
              Nuevo perfil fiscal
            </Button>
          )}
        </div>
      </div>

      <Alert variant="info">
        <div className="flex items-start gap-2">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Seguridad bancaria:</strong> Los números de cuenta se almacenan cifrados con{' '}
            <strong>AES-256-GCM</strong> y se muestran enmascarados (<code className="font-mono">•••• 1234</code>). Por ahora solo recopilamos y verificamos tus datos de facturación; la dispersión automatizada de giros se activará en una etapa posterior.
          </span>
        </div>
      </Alert>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Vinculación rápida por Tienda / Entidad */}
      {(stores.length > 0 || hosts.length > 0) && profiles.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Asignación de Perfil Fiscal a Tiendas y Entidades de Cabañas
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {stores.map((store) => (
              <div
                key={`assign-store-${store.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-brand-ochre" />
                  <div>
                    <p className="font-semibold text-brand-forest">{store.name}</p>
                    <p className="text-[11px] text-brand-ink/60">Tienda · {store.city}</p>
                  </div>
                </div>
                <select
                  value={store.billingProfileId ?? ''}
                  onChange={(e) =>
                    assignEntityMutation.mutate({
                      entityType: 'tienda',
                      entityId: store.id,
                      billingProfileId: e.target.value || null,
                    })
                  }
                  className="h-8 rounded-md border border-brand-forest/20 bg-white px-2 text-xs text-brand-forest"
                >
                  <option value="">Sin perfil asignado</option>
                  {profiles
                    .filter((p) => p.userId === store.userId || canVerify)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.documentType} {p.documentNumber})
                      </option>
                    ))}
                </select>
              </div>
            ))}

            {hosts.map((host) => (
              <div
                key={`assign-host-${host.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-brand-moss" />
                  <div>
                    <p className="font-semibold text-brand-forest">{host.name}</p>
                    <p className="text-[11px] text-brand-ink/60">Cabañas · {host.city}</p>
                  </div>
                </div>
                <select
                  value={host.billingProfileId ?? ''}
                  onChange={(e) =>
                    assignEntityMutation.mutate({
                      entityType: 'cabana_host',
                      entityId: host.id,
                      billingProfileId: e.target.value || null,
                    })
                  }
                  className="h-8 rounded-md border border-brand-forest/20 bg-white px-2 text-xs text-brand-forest"
                >
                  <option value="">Sin perfil asignado</option>
                  {profiles
                    .filter((p) => p.userId === host.userId || canVerify)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.documentType} {p.documentNumber})
                      </option>
                    ))}
                </select>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Listado de Perfiles Fiscales y Cuentas Bancarias */}
      {profilesQuery.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando perfiles de facturación...
        </div>
      ) : profiles.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-brand-ink/70">
            Aún no hay perfiles de facturación registrados. Crea tu primer perfil fiscal y añade tu
            cuenta bancaria para futuras liquidaciones.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {profiles.map((profile) => (
            <Card key={profile.id} className="border-brand-forest/15">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-brand-forest/10 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <FileText className="h-5 w-5 text-brand-ochre" />
                      {profile.label}
                    </CardTitle>
                    <Badge variant={VERIFICATION_VARIANTS[profile.verificationStatus]}>
                      {VERIFICATION_LABELS[profile.verificationStatus]}
                    </Badge>
                    {profile.isDefault && <Badge variant="default">Principal</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-brand-ink/70">
                    <strong>{profile.legalName}</strong> · {profile.documentType}{' '}
                    {profile.documentNumber}
                    {profile.verificationDigit ? `-${profile.verificationDigit}` : ''} ·{' '}
                    {TAX_REGIME_LABELS[profile.taxRegime]}
                  </p>
                  <p className="text-[11px] text-brand-ink/60">
                    {profile.billingEmail} · {profile.fiscalAddress}, {profile.city}
                    {profile.department ? `, ${profile.department}` : ''}
                    {canVerify ? ` · Usuario: ${profile.userName} (${profile.userEmail})` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => openEditProfile(profile)}>
                    <Edit3 className="mr-1 h-3.5 w-3.5" />
                    Editar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBankModalProfile(profile);
                      setBankError(null);
                      setBankForm({
                        bankName: 'Bancolombia',
                        accountType: 'ahorros',
                        accountNumber: '',
                        holderName: profile.legalName,
                        holderDocumentType: profile.documentType,
                        holderDocumentNumber: profile.documentNumber,
                        interbankKey: '',
                        isPrimary: profile.bankAccounts.length === 0,
                      });
                    }}
                  >
                    <Landmark className="mr-1 h-3.5 w-3.5" />
                    + Cuenta bancaria
                  </Button>
                  {canVerify && profile.verificationStatus !== 'verificado' && (
                    <Button
                      size="sm"
                      onClick={() =>
                        verifyProfileMutation.mutate({ id: profile.id, status: 'verificado' })
                      }
                    >
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                      Verificar
                    </Button>
                  )}
                  {canVerify && profile.verificationStatus !== 'rechazado' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        verifyProfileMutation.mutate({ id: profile.id, status: 'rechazado' })
                      }
                    >
                      <XCircle className="mr-1 h-3.5 w-3.5 text-red-700" />
                      Rechazar
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4">
                {/* Soportes documentales privados */}
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/30 px-3 py-2">
                    <span className="font-medium text-brand-forest">RUT:</span>
                    {profile.hasRutDocument ? (
                      <button
                        type="button"
                        onClick={() => billingApi.downloadDocument(profile.id, 'rut')}
                        className="inline-flex items-center gap-1 font-semibold text-brand-moss hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar RUT
                      </button>
                    ) : (
                      <span className="text-brand-ink/55">Sin cargar</span>
                    )}
                    <label className="ml-2 inline-flex cursor-pointer items-center gap-1 rounded bg-white px-2 py-0.5 font-medium text-brand-forest ring-1 ring-brand-forest/20 hover:bg-brand-sand/40">
                      <Upload className="h-3 w-3" />
                      {profile.hasRutDocument ? 'Reemplazar' : 'Subir'}
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => handleUploadDoc(profile.id, 'rut', e.target.files?.[0])}
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/30 px-3 py-2">
                    <span className="font-medium text-brand-forest">Cámara / Soporte:</span>
                    {profile.hasChamberDocument ? (
                      <button
                        type="button"
                        onClick={() => billingApi.downloadDocument(profile.id, 'chamber')}
                        className="inline-flex items-center gap-1 font-semibold text-brand-moss hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar
                      </button>
                    ) : (
                      <span className="text-brand-ink/55">Opcional</span>
                    )}
                    <label className="ml-2 inline-flex cursor-pointer items-center gap-1 rounded bg-white px-2 py-0.5 font-medium text-brand-forest ring-1 ring-brand-forest/20 hover:bg-brand-sand/40">
                      <Upload className="h-3 w-3" />
                      {profile.hasChamberDocument ? 'Reemplazar' : 'Subir'}
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleUploadDoc(profile.id, 'chamber', e.target.files?.[0])
                        }
                      />
                    </label>
                  </div>
                </div>

                {/* Cuentas bancarias */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                    Cuentas bancarias / Billeteras registradas ({profile.bankAccounts.length})
                  </p>
                  {profile.bankAccounts.length === 0 ? (
                    <p className="text-xs text-brand-ink/60">
                      Aún no hay cuentas bancarias en este perfil. Agrega al menos una para
                      futuros giros.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 md:grid-cols-2">
                      {profile.bankAccounts.map((acc) => (
                        <div
                          key={acc.id}
                          className="flex items-start justify-between gap-2 rounded-xl border border-brand-forest/15 bg-white p-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <CreditCard className="h-4 w-4 text-brand-forest" />
                              <span className="font-semibold text-brand-forest">
                                {acc.bankName}
                              </span>
                              <span className="font-mono font-semibold text-brand-ink">
                                {acc.accountMasked}
                              </span>
                              {acc.isPrimary && (
                                <Badge variant="default" className="text-[10px]">
                                  Principal
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11px] text-brand-ink/70">
                              {ACCOUNT_TYPE_LABELS[acc.accountType]} · Titular: {acc.holderName} (
                              {acc.holderDocumentType} {acc.holderDocumentNumber})
                            </p>
                            {acc.interbankKey && (
                              <p className="text-[11px] text-brand-ink/60">
                                Llave interbancaria: {acc.interbankKey}
                              </p>
                            )}
                            <Badge
                              variant={VERIFICATION_VARIANTS[acc.verificationStatus]}
                              className="mt-1 text-[10px]"
                            >
                              {VERIFICATION_LABELS[acc.verificationStatus]}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-1">
                            {canVerify && acc.verificationStatus !== 'verificado' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Verificar cuenta"
                                onClick={() =>
                                  verifyBankMutation.mutate({ id: acc.id, status: 'verificado' })
                                }
                              >
                                <CheckCircle2 className="h-4 w-4 text-brand-moss" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Retirar cuenta"
                              onClick={() => deleteBankMutation.mutate(acc.id)}
                            >
                              <Trash2 className="h-4 w-4 text-red-700" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Crear / Editar Perfil Fiscal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title={editingProfile ? 'Editar perfil de facturación' : 'Nuevo perfil de facturación'}
        description="Datos fiscales legales para emisión de documentos y soporte de liquidaciones."
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-3.5">
          {profileError && <Alert variant="error">{profileError}</Alert>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Etiqueta del perfil *</Label>
              <Input
                value={profileForm.label}
                onChange={(e) => setProfileForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="Ej: Perfil Fiscal Principal"
              />
            </div>
            <div className="space-y-1">
              <Label>Tipo de persona *</Label>
              <select
                value={profileForm.personType}
                onChange={(e) =>
                  setProfileForm((f) => ({
                    ...f,
                    personType: e.target.value as LegalPersonType,
                    documentType: e.target.value === 'juridica' ? 'NIT' : f.documentType,
                  }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="natural">Persona Natural</option>
                <option value="juridica">Persona Jurídica (Empresa)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label>Tipo Doc *</Label>
              <select
                value={profileForm.documentType}
                onChange={(e) => setProfileForm((f) => ({ ...f, documentType: e.target.value }))}
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="CC">CC</option>
                <option value="NIT">NIT</option>
                <option value="CE">CE</option>
                <option value="PASAPORTE">Pasaporte</option>
                <option value="PPT">PPT</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Número de documento *</Label>
              <Input
                value={profileForm.documentNumber}
                onChange={(e) => setProfileForm((f) => ({ ...f, documentNumber: e.target.value }))}
                placeholder="Sin puntos ni espacios"
              />
            </div>
            <div className="space-y-1">
              <Label>DV (si NIT)</Label>
              <Input
                value={profileForm.verificationDigit}
                onChange={(e) =>
                  setProfileForm((f) => ({ ...f, verificationDigit: e.target.value }))
                }
                placeholder="Ej: 4"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Razón social o nombre legal completo *</Label>
              <Input
                value={profileForm.legalName}
                onChange={(e) => setProfileForm((f) => ({ ...f, legalName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Régimen tributario *</Label>
              <select
                value={profileForm.taxRegime}
                onChange={(e) =>
                  setProfileForm((f) => ({ ...f, taxRegime: e.target.value as TaxRegime }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="no_responsable_iva">No responsable de IVA</option>
                <option value="responsable_iva">Responsable de IVA</option>
                <option value="regimen_simple">Régimen Simple (RST)</option>
                <option value="gran_contribuyente">Gran Contribuyente</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label>Correo de facturación electrónica *</Label>
              <Input
                type="email"
                value={profileForm.billingEmail}
                onChange={(e) => setProfileForm((f) => ({ ...f, billingEmail: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Código CIIU (opcional)</Label>
              <Input
                value={profileForm.ciiuCode}
                onChange={(e) => setProfileForm((f) => ({ ...f, ciiuCode: e.target.value }))}
                placeholder="Ej: 4771"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label>Dirección fiscal *</Label>
              <Input
                value={profileForm.fiscalAddress}
                onChange={(e) => setProfileForm((f) => ({ ...f, fiscalAddress: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Teléfono fiscal</Label>
              <Input
                value={profileForm.billingPhone}
                onChange={(e) => setProfileForm((f) => ({ ...f, billingPhone: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Ciudad fiscal *</Label>
              <Input
                value={profileForm.city}
                onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Departamento</Label>
              <Input
                value={profileForm.department}
                onChange={(e) => setProfileForm((f) => ({ ...f, department: e.target.value }))}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
            <input
              type="checkbox"
              checked={profileForm.isDefault}
              onChange={(e) => setProfileForm((f) => ({ ...f, isDefault: e.target.checked }))}
              className="accent-brand-forest"
            />
            Usar como perfil fiscal principal
          </label>

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setProfileModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={saveProfileMutation.isPending}
              onClick={() => saveProfileMutation.mutate()}
            >
              {saveProfileMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Guardar perfil fiscal
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Agregar Cuenta Bancaria Cifrada */}
      <Modal
        open={Boolean(bankModalProfile)}
        onClose={() => setBankModalProfile(null)}
        title={`Registrar cuenta bancaria — ${bankModalProfile?.label ?? ''}`}
        description="El número de cuenta se cifrará inmediatamente con AES-256-GCM y solo se mostrarán los últimos 4 dígitos."
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-3.5">
          {bankError && <Alert variant="error">{bankError}</Alert>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Banco o Billetera *</Label>
              <SearchableSelect
                value={bankForm.bankName}
                onChange={(val) => setBankForm((f) => ({ ...f, bankName: val }))}
                placeholder="Selecciona banco o billetera..."
                searchPlaceholder="Buscar banco (Bancolombia, Nequi...)"
                options={COLOMBIA_BANKS.map((bank) => ({ value: bank, label: bank }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Tipo de cuenta *</Label>
              <select
                value={bankForm.accountType}
                onChange={(e) =>
                  setBankForm((f) => ({ ...f, accountType: e.target.value as BankAccountType }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="ahorros">Cuenta de Ahorros</option>
                <option value="corriente">Cuenta Corriente</option>
                <option value="billetera_digital">Billetera Digital</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Número de cuenta / celular billetera *</Label>
              <Input
                value={bankForm.accountNumber}
                onChange={(e) => setBankForm((f) => ({ ...f, accountNumber: e.target.value }))}
                placeholder="Solo dígitos o guiones"
              />
            </div>
            <div className="space-y-1">
              <Label>Llave interbancaria / Bre-B (opcional)</Label>
              <Input
                value={bankForm.interbankKey}
                onChange={(e) => setBankForm((f) => ({ ...f, interbankKey: e.target.value }))}
                placeholder="Correo, celular o llave"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Nombre completo del titular *</Label>
            <Input
              value={bankForm.holderName}
              onChange={(e) => setBankForm((f) => ({ ...f, holderName: e.target.value }))}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Tipo doc. titular *</Label>
              <select
                value={bankForm.holderDocumentType}
                onChange={(e) =>
                  setBankForm((f) => ({ ...f, holderDocumentType: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="CC">CC</option>
                <option value="NIT">NIT</option>
                <option value="CE">CE</option>
                <option value="PASAPORTE">Pasaporte</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Documento del titular *</Label>
              <Input
                value={bankForm.holderDocumentNumber}
                onChange={(e) =>
                  setBankForm((f) => ({ ...f, holderDocumentNumber: e.target.value }))
                }
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
            <input
              type="checkbox"
              checked={bankForm.isPrimary}
              onChange={(e) => setBankForm((f) => ({ ...f, isPrimary: e.target.checked }))}
              className="accent-brand-forest"
            />
            Marcar como cuenta principal para liquidaciones
          </label>

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setBankModalProfile(null)}>
              Cancelar
            </Button>
            <Button disabled={addBankMutation.isPending} onClick={() => addBankMutation.mutate()}>
              {addBankMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar cuenta cifrada
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminBillingPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.BILLING_READ_OWN,
        PERMISSIONS.BILLING_MANAGE_OWN,
        PERMISSIONS.BILLING_READ_ALL,
        PERMISSIONS.BILLING_VERIFY,
      ]}
    >
      <AdminBillingContent />
    </AuthGuard>
  );
}
