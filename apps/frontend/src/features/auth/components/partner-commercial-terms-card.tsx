'use client';

import type { PublicMarketplaceAddonOption } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Info, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { authApi } from '@/features/auth/services/auth-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';

interface PartnerCommercialTermsCardProps {
  wantsStore: boolean;
  wantsCabin: boolean;
  selectedStoreAddonIds: string[];
  selectedCabinAddonIds: string[];
  onToggleStoreAddon: (addonId: string) => void;
  onToggleCabinAddon: (addonId: string) => void;
  acceptedCommercialTerms: boolean;
  onAcceptedCommercialTermsChange: (checked: boolean) => void;
  errorMessage?: string;
}

export function PartnerCommercialTermsCard({
  wantsStore,
  wantsCabin,
  selectedStoreAddonIds,
  selectedCabinAddonIds,
  onToggleStoreAddon,
  onToggleCabinAddon,
  acceptedCommercialTerms,
  onAcceptedCommercialTermsChange,
  errorMessage,
}: PartnerCommercialTermsCardProps) {
  const infoQuery = useQuery({
    queryKey: ['public', 'registration-commercial-info'],
    queryFn: () => authApi.getRegistrationCommercialInfo(),
    staleTime: 60_000,
  });

  const info = infoQuery.data;
  const storeAddons = (info?.addons ?? []).filter(
    (a) => a.scope === 'tienda' || a.scope === 'ambos',
  );
  const cabinAddons = (info?.addons ?? []).filter(
    (a) => a.scope === 'cabana' || a.scope === 'ambos',
  );

  const calcMonthly = (addons: PublicMarketplaceAddonOption[], ids: string[]) =>
    addons
      .filter((a) => ids.includes(a.id))
      .reduce((sum, a) => sum + Number(a.monthlyPrice || 0), 0);

  const estimatedStoreMonthly = wantsStore ? calcMonthly(storeAddons, selectedStoreAddonIds) : 0;
  const estimatedCabinMonthly = wantsCabin ? calcMonthly(cabinAddons, selectedCabinAddonIds) : 0;
  const totalEstimatedMonthly = estimatedStoreMonthly + estimatedCabinMonthly;

  return (
    <div className="space-y-4 rounded-xl border border-brand-ochre/35 bg-brand-sand/35 p-4">
      <div className="flex items-start gap-2.5">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-ochre" />
        <div className="space-y-1">
          <h3 className="font-serif text-lg font-semibold text-brand-forest">
            Condiciones comerciales, privacidad y servicios opcionales
          </h3>
          <p className="text-xs leading-relaxed text-brand-ink/75">
            En Suma Kaugsai aprobamos únicamente propuestas alineadas con la cultura y el cuidado
            del territorio. Los pagos siempre pasan por la plataforma para garantizar respaldo,
            descuentos de tarifa y liquidación transparente.
          </p>
        </div>
      </div>

      {infoQuery.isLoading ? (
        <div className="flex items-center gap-2 py-2 text-xs text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando tarifas vigentes de Suma Kaugsai...
        </div>
      ) : (
        <>
          {/* Modalidad Estándar (Tarifa por venta) */}
          <div className="rounded-lg border border-brand-forest/15 bg-white p-3.5 text-xs">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-brand-forest">
                <ShieldCheck className="h-4 w-4 text-brand-moss" />
                Modalidad estándar (Sin servicios adicionales)
              </span>
              <Badge variant="success">Sin mensualidad fija</Badge>
            </div>
            <p className="leading-relaxed text-brand-ink/80">
              Si no activas servicios adicionales, <strong>no pagas mensualidad</strong>: se aplica
              únicamente una <strong>tarifa por venta o reserva confirmada</strong> (sujeta a
              confirmación o acuerdo individual al aprobar tu cuenta):
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {wantsStore && (
                <span className="rounded-md bg-brand-sand/60 px-2.5 py-1 font-medium text-brand-forest">
                  Tiendas: {info?.storeDefaultCommissionPercent ?? 10}% por venta
                  {info && info.storeDefaultFixedFee > 0
                    ? ` + ${formatCurrencyCOP(info.storeDefaultFixedFee, info.currency)}`
                    : ''}
                </span>
              )}
              {wantsCabin && (
                <span className="rounded-md bg-brand-sand/60 px-2.5 py-1 font-medium text-brand-forest">
                  Cabañas: {info?.cabinDefaultCommissionPercent ?? 12}% por reserva
                  {info && info.cabinDefaultFixedFee > 0
                    ? ` + ${formatCurrencyCOP(info.cabinDefaultFixedFee, info.currency)}`
                    : ''}
                </span>
              )}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-brand-ink/65">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-earth" />
              Por defecto, los datos de contacto directo (teléfono, WhatsApp y dirección exacta) se
              mantienen ocultos al público general.
            </p>
          </div>

          {/* Servicios Adicionales Mensuales Opcionales — Tienda */}
          {wantsStore && storeAddons.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-brand-forest">
                  Servicios adicionales mensuales para tu Tienda (opcionales)
                </p>
                {estimatedStoreMonthly > 0 && (
                  <Badge variant="ochre">
                    Solicitados: {formatCurrencyCOP(estimatedStoreMonthly, info?.currency ?? 'COP')}
                    /mes
                  </Badge>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {storeAddons.map((addon) => {
                  const selected = selectedStoreAddonIds.includes(addon.id);
                  return (
                    <button
                      key={`store-${addon.id}`}
                      type="button"
                      onClick={() => onToggleStoreAddon(addon.id)}
                      className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                          : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                      }`}
                    >
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          selected ? 'text-brand-forest' : 'text-brand-ink/25'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className="text-xs font-semibold text-brand-forest">
                            {addon.name}
                          </span>
                          <span className="text-[11px] font-semibold text-brand-earth">
                            {formatCurrencyCOP(addon.monthlyPrice, addon.currency)}/mes
                          </span>
                        </div>
                        {addon.description && (
                          <p className="mt-0.5 text-[11px] leading-snug text-brand-ink/65">
                            {addon.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Servicios Adicionales Mensuales Opcionales — Cabañas */}
          {wantsCabin && cabinAddons.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-brand-forest">
                  Servicios adicionales mensuales para tus Cabañas (opcionales)
                </p>
                {estimatedCabinMonthly > 0 && (
                  <Badge variant="ochre">
                    Solicitados: {formatCurrencyCOP(estimatedCabinMonthly, info?.currency ?? 'COP')}
                    /mes
                  </Badge>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {cabinAddons.map((addon) => {
                  const selected = selectedCabinAddonIds.includes(addon.id);
                  return (
                    <button
                      key={`cabin-${addon.id}`}
                      type="button"
                      onClick={() => onToggleCabinAddon(addon.id)}
                      className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                          : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                      }`}
                    >
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          selected ? 'text-brand-forest' : 'text-brand-ink/25'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className="text-xs font-semibold text-brand-forest">
                            {addon.name}
                          </span>
                          <span className="text-[11px] font-semibold text-brand-earth">
                            {formatCurrencyCOP(addon.monthlyPrice, addon.currency)}/mes
                          </span>
                        </div>
                        {addon.description && (
                          <p className="mt-0.5 text-[11px] leading-snug text-brand-ink/65">
                            {addon.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {totalEstimatedMonthly > 0 && (
            <p className="text-[11px] font-medium text-brand-forest">
              Total mensual estimado por servicios solicitados:{' '}
              <strong>{formatCurrencyCOP(totalEstimatedMonthly, info?.currency ?? 'COP')}/mes</strong>{' '}
              (solo se activan y cobran tras revisión y aprobación del administrador).
            </p>
          )}
        </>
      )}

      <div className="border-t border-brand-forest/15 pt-3">
        <label className="flex items-start gap-2.5 text-xs leading-relaxed text-brand-ink/85">
          <input
            type="checkbox"
            checked={acceptedCommercialTerms}
            onChange={(e) => onAcceptedCommercialTermsChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-brand-forest/30 accent-brand-forest"
          />
          <span>
            <strong>Confirmo condiciones de aliado cultural:</strong> Comprendo que mi tienda y/o
            entidad de cabañas requiere aprobación del administrador de Suma Kaugsai, que los
            pagos pasan por la plataforma y que aplica tarifa por venta (más cobro mensual solo si
            activo servicios adicionales).
          </span>
        </label>
        {errorMessage && <p className="mt-1.5 text-xs text-red-700">{errorMessage}</p>}
      </div>
    </div>
  );
}
