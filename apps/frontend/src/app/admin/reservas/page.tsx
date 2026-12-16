'use client';

import {
  HEALTH_RISK_FLAGS,
  PERMISSIONS,
  RESERVATION_STATUSES,
  type HealthRiskFlag,
  type HealthScreeningDecryptedResponse,
  type PaymentItem,
  type ReservationListItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import {
  formatCurrencyCOP,
  HEALTH_RISK_FLAG_LABELS,
  RESERVATION_STATUS_LABELS,
  RESERVATION_STATUS_VARIANTS,
} from '@/features/ceremonies/utils/status-labels';
import {
  AdminRowPaymentsCell,
  QuickVerifyPaymentModal,
} from '@/features/finance/components/payment-records-box';
import {
  ProofPreviewModal,
  type ProofPreviewTarget,
} from '@/features/finance/components/proof-preview-modal';
import { financeApi } from '@/features/finance/services/finance-api';
import { ApiClientError } from '@/services/api-client';

function AdminReservationsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);

  const canApprove = hasPermission(PERMISSIONS.RESERVATIONS_APPROVE);
  const canReject = hasPermission(PERMISSIONS.RESERVATIONS_REJECT);
  const canReadScreening = hasAnyPermission([
    PERMISSIONS.HEALTH_SCREENINGS_READ_ALL,
    PERMISSIONS.HEALTH_SCREENINGS_READ_ASSIGNED,
  ]);
  const canUpdateScreening = hasPermission(PERMISSIONS.HEALTH_SCREENINGS_UPDATE_REVIEW);
  const canReadPayments = hasPermission(PERMISSIONS.PAYMENTS_READ);
  const canVerifyPayments = hasPermission(PERMISSIONS.PAYMENTS_VERIFY);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    payment: PaymentItem;
    approve: boolean;
  } | null>(null);

  // Modal decisión aprobar/rechazar
  const [decisionTarget, setDecisionTarget] = useState<{
    reservation: ReservationListItem;
    mode: 'approve' | 'reject';
  } | null>(null);
  const [justification, setJustification] = useState('');

  // Modal consulta segregada de tamizaje (descifrado temporal en memoria)
  const [screeningData, setScreeningData] = useState<HealthScreeningDecryptedResponse | null>(null);
  const [screeningReservationCode, setScreeningReservationCode] = useState('');
  const [selectedRiskFlag, setSelectedRiskFlag] = useState<HealthRiskFlag>('pendiente');

  const reservationsQuery = useQuery({
    queryKey: ['admin', 'reservations', { page, pageSize, search, statusFilter }],
    queryFn: () =>
      ceremoniesApi.listReservations({
        page,
        limit: pageSize,
        search,
        status: statusFilter || undefined,
      }),
  });

  const adminPaymentsQuery = useQuery({
    queryKey: ['admin', 'payments', 'for-reservations'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100 }),
    enabled: canReadPayments,
  });

  const paymentsByReservation = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of adminPaymentsQuery.data?.items ?? []) {
      if (!p.reservationId) continue;
      const list = map.get(p.reservationId) ?? [];
      list.push(p);
      map.set(p.reservationId, list);
    }
    return map;
  }, [adminPaymentsQuery.data]);

  const decisionMutation = useMutation({
    mutationFn: () => {
      if (!decisionTarget) throw new Error('Sin reserva seleccionada');
      if (decisionTarget.mode === 'approve') {
        return ceremoniesApi.approveReservation(decisionTarget.reservation.id, { justification });
      }
      return ceremoniesApi.rejectReservation(decisionTarget.reservation.id, { justification });
    },
    onSuccess: (updated) => {
      setDecisionTarget(null);
      setJustification('');
      setFeedback({
        type: 'success',
        message: `Reserva ${updated.code} actualizada a ${RESERVATION_STATUS_LABELS[updated.status]}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'reservations'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const openScreeningMutation = useMutation({
    mutationFn: async (reservation: ReservationListItem) => {
      const data = await ceremoniesApi.readHealthScreeningByReservation(
        reservation.id,
        'Revisión operativa desde Panel Administrativo',
      );
      return { data, code: reservation.code };
    },
    onSuccess: ({ data, code }) => {
      setScreeningReservationCode(code);
      setScreeningData(data);
      setSelectedRiskFlag(data.riskFlag);
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const updateRiskMutation = useMutation({
    mutationFn: () => {
      if (!screeningData) throw new Error('Sin tamizaje cargado');
      return ceremoniesApi.updateHealthScreeningReview(screeningData.id, {
        riskFlag: selectedRiskFlag,
        reason: 'Clasificación de seguridad actualizada por revisor',
      });
    },
    onSuccess: (updated) => {
      setScreeningData((prev) => (prev ? { ...prev, riskFlag: updated.riskFlag } : null));
      setFeedback({
        type: 'success',
        message: `Indicador de riesgo actualizado a "${HEALTH_RISK_FLAG_LABELS[updated.riskFlag]}".`,
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const items = reservationsQuery.data?.items ?? [];
  const pagination = reservationsQuery.data?.pagination;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Operación Ceremonial
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Reservas</h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Revisión, aprobación con justificación, lista de espera y consulta auditada del módulo
            segregado de tamizaje.
          </p>
        </div>
        <TableExportButton
          fileName="reservas_ceremonias"
          sheetName="Reservas"
          fetchRows={async () => {
            const res = await ceremoniesApi.listReservations({
              page: 1,
              limit: 100,
              search,
              status: statusFilter || undefined,
            });
            return res.items;
          }}
          columns={[
            { header: 'Código', value: (r) => r.code },
            { header: 'Cliente', value: (r) => r.participantName },
            { header: 'Correo', value: (r) => r.participantEmail },
            { header: 'Ceremonia', value: (r) => r.ceremonyTitle },
            { header: 'Monto (COP)', value: (r) => r.amount },
            { header: 'Estado', value: (r) => RESERVATION_STATUS_LABELS[r.status] },
            { header: 'Tamizaje registrado', value: (r) => r.hasHealthScreening },
          ]}
        />
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader className="pb-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-7">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por código RES-, cliente o ceremonia..."
                className="pl-9"
              />
            </div>
            <div className="md:col-span-5">
              <SearchableSelect
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                placeholder="Todos los estados (11)"
                searchPlaceholder="Buscar estado..."
                options={[
                  { value: '', label: 'Todos los estados (11)' },
                  ...RESERVATION_STATUSES.map((st) => ({
                    value: st,
                    label: RESERVATION_STATUS_LABELS[st],
                  })),
                ]}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {reservationsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando reservas...
            </div>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              No hay reservas registradas con estos filtros.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Código / Cliente</th>
                      <th className="py-3 pr-4">Ceremonia</th>
                      <th className="py-3 pr-4">Estado</th>
                      <th className="py-3 pr-4">Tamizaje</th>
                      {canReadPayments && <th className="py-3 pr-4">Pagos y Comprobante</th>}
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {items.map((r) => {
                      const canReview =
                        r.status === 'pendiente_revision' || r.status === 'en_revision';
                      return (
                        <tr key={r.id}>
                          <td className="py-3 pr-4">
                            <p className="font-mono text-xs font-semibold text-brand-earth">
                              {r.code}
                            </p>
                            <p className="font-medium text-brand-forest">{r.participantName}</p>
                            <p className="text-xs text-brand-ink/60">{r.participantEmail}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <p className="text-sm text-brand-ink">{r.ceremonyTitle}</p>
                            <p className="text-xs text-brand-ink/60">
                              {formatCurrencyCOP(r.amount, r.currency)}
                            </p>
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={RESERVATION_STATUS_VARIANTS[r.status]}>
                              {RESERVATION_STATUS_LABELS[r.status]}
                              {r.waitlistPosition ? ` #${r.waitlistPosition}` : ''}
                            </Badge>
                          </td>
                          <td className="py-3 pr-4">
                            {r.hasHealthScreening ? (
                              canReadScreening ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={openScreeningMutation.isPending}
                                  onClick={() => openScreeningMutation.mutate(r)}
                                  className="gap-1.5 text-xs"
                                >
                                  <ShieldAlert className="h-3.5 w-3.5 text-brand-earth" />
                                  Consultar (Auditado)
                                </Button>
                              ) : (
                                <Badge variant="muted">Registrado (Restringido)</Badge>
                              )
                            ) : (
                              <Badge variant="ochre">Pendiente</Badge>
                            )}
                          </td>
                          {canReadPayments && (
                            <td className="py-3 pr-4">
                              <AdminRowPaymentsCell
                                payments={paymentsByReservation.get(r.id) ?? []}
                                canVerify={canVerifyPayments}
                                onPreview={setPreviewTarget}
                                onVerify={setVerifyTarget}
                                onError={(message) => setFeedback({ type: 'error', message })}
                              />
                            </td>
                          )}
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canReview && canApprove && (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setJustification('');
                                    setDecisionTarget({ reservation: r, mode: 'approve' });
                                  }}
                                >
                                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                  Aprobar
                                </Button>
                              )}
                              {canReview && canReject && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setJustification('');
                                    setDecisionTarget({ reservation: r, mode: 'reject' });
                                  }}
                                  className="text-red-700 hover:bg-red-50"
                                >
                                  <XCircle className="mr-1 h-3.5 w-3.5" />
                                  Rechazar
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {pagination && (
                <TablePagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  totalItems={pagination.total}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(next) => {
                    setPageSize(next);
                    setPage(1);
                  }}
                  itemLabel="reservas"
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Modal Aprobar / Rechazar */}
      <Modal
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={
          decisionTarget?.mode === 'approve' ? 'Aprobar solicitud de reserva' : 'Rechazar reserva'
        }
        description={`Reserva ${decisionTarget?.reservation.code} · La justificación queda registrada en el historial inmutable.`}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Justificación obligatoria</Label>
            <textarea
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder={
                decisionTarget?.mode === 'approve'
                  ? 'Ej: Tamizaje revisado sin alertas, se habilita pago por 48 horas.'
                  : 'Ej: Requiere valoración médica previa antes de participar.'
              }
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDecisionTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant={decisionTarget?.mode === 'approve' ? 'default' : 'earth'}
              disabled={decisionMutation.isPending || justification.trim().length < 5}
              onClick={() => decisionMutation.mutate()}
            >
              {decisionMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar decisión
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Segregado de Tamizaje Confidencial */}
      <Modal
        open={Boolean(screeningData)}
        onClose={() => setScreeningData(null)}
        title={`Tamizaje Confidencial · ${screeningReservationCode}`}
        description="Acceso auditado en accesos_datos_sensibles · Respuesta sin caché (Cache-Control: no-store)."
        maxWidthClassName="max-w-2xl"
      >
        {screeningData && (
          <div className="space-y-4 text-sm">
            <Alert variant="info">
              <p className="text-xs">{screeningData.nonMedicalNotice}</p>
            </Alert>

            {screeningData.purgedAt || !screeningData.payload ? (
              <Alert variant="info">
                Contenido médico purgado criptográficamente por revocación de consentimiento.
              </Alert>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-brand-forest/15 bg-white p-4 text-xs">
                <p>
                  <strong>Antecedentes médicos:</strong> {screeningData.payload.medicalHistory}
                </p>
                <p>
                  <strong>Alergias:</strong> {screeningData.payload.allergies}
                </p>
                <p>
                  <strong>Medicamentos:</strong> {screeningData.payload.medications}
                </p>
                <p>
                  <strong>Condiciones declaradas:</strong> {screeningData.payload.conditions}
                </p>
                <p>
                  <strong>Factores de seguridad:</strong> {screeningData.payload.safetyFactors}
                </p>
                <p>
                  <strong>Contacto de emergencia:</strong>{' '}
                  {screeningData.payload.emergencyContactName} (
                  {screeningData.payload.emergencyContactPhone})
                </p>
                {screeningData.payload.voluntaryNotes && (
                  <p>
                    <strong>Notas voluntarias:</strong> {screeningData.payload.voluntaryNotes}
                  </p>
                )}
              </div>
            )}

            {canUpdateScreening && !screeningData.purgedAt && (
              <div className="flex flex-wrap items-end gap-3 border-t border-brand-forest/10 pt-4">
                <div className="flex-1 space-y-1">
                  <Label>Indicador de riesgo de seguridad</Label>
                  <select
                    value={selectedRiskFlag}
                    onChange={(e) => setSelectedRiskFlag(e.target.value as HealthRiskFlag)}
                    className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                  >
                    {HEALTH_RISK_FLAGS.map((flag) => (
                      <option key={flag} value={flag}>
                        {HEALTH_RISK_FLAG_LABELS[flag]}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  disabled={updateRiskMutation.isPending}
                  onClick={() => updateRiskMutation.mutate()}
                >
                  <ClipboardCheck className="mr-1.5 h-4 w-4" />
                  Guardar clasificación
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <QuickVerifyPaymentModal
        target={verifyTarget}
        onClose={() => setVerifyTarget(null)}
        onSuccess={(updated) =>
          setFeedback({
            type: 'success',
            message:
              updated.status === 'verificado'
                ? `Pago ${updated.referenceCode} verificado y reserva actualizada.`
                : `Pago ${updated.referenceCode} marcado como rechazado.`,
          })
        }
      />

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}

export default function AdminReservationsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.RESERVATIONS_READ,
        PERMISSIONS.RESERVATIONS_READ_ASSIGNED,
      ]}
    >
      <AdminReservationsContent />
    </AuthGuard>
  );
}
