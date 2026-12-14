'use client';

import {
  PERMISSIONS,
  type HealthScreeningDecryptedResponse,
  type TaitaPanelCeremonyItem,
  type TaitaPanelParticipantItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Flame, Loader2, Lock, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import {
  CEREMONY_STATUS_LABELS,
  HEALTH_RISK_FLAG_LABELS,
  RESERVATION_STATUS_LABELS,
  RESERVATION_STATUS_VARIANTS,
} from '@/features/ceremonies/utils/status-labels';
import { ApiClientError } from '@/services/api-client';

function TaitaPanelContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageTaitas = hasPermission(PERMISSIONS.TAITAS_CREATE);
  const [selectedCeremony, setSelectedCeremony] = useState<TaitaPanelCeremonyItem | null>(null);
  const [obsTarget, setObsTarget] = useState<TaitaPanelParticipantItem | null>(null);
  const [newNote, setNewNote] = useState('');
  const [viewedScreening, setViewedScreening] =
    useState<HealthScreeningDecryptedResponse | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const ceremoniesQuery = useQuery({
    queryKey: ['taita-panel', 'ceremonies'],
    queryFn: () => adminAdvancedApi.listTaitaCeremonies(),
  });

  const participantsQuery = useQuery({
    queryKey: ['taita-panel', 'participants', selectedCeremony?.id],
    queryFn: () => adminAdvancedApi.listTaitaParticipants(selectedCeremony!.id),
    enabled: Boolean(selectedCeremony),
  });

  const observationsQuery = useQuery({
    queryKey: ['taita-panel', 'observations', obsTarget?.reservationId],
    queryFn: () => adminAdvancedApi.listTaitaObservations(obsTarget!.reservationId),
    enabled: Boolean(obsTarget),
  });

  const addObsMutation = useMutation({
    mutationFn: () =>
      adminAdvancedApi.createTaitaObservation(obsTarget!.reservationId, { note: newNote }),
    onSuccess: () => {
      setNewNote('');
      setFeedback({
        type: 'success',
        message: 'Observación privada cifrada (AES-256-GCM) y guardada.',
      });
      void queryClient.invalidateQueries({
        queryKey: ['taita-panel', 'observations', obsTarget?.reservationId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['taita-panel', 'participants', selectedCeremony?.id],
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const readScreeningMutation = useMutation({
    mutationFn: (reservationId: string) =>
      ceremoniesApi.readHealthScreeningByReservation(
        reservationId,
        'Revisión de seguridad por Taita asignado a la ceremonia',
      ),
    onSuccess: (data) => {
      setViewedScreening(data);
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const ceremonies = ceremoniesQuery.data ?? [];
  const participants = participantsQuery.data ?? [];
  const observations = observationsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Espacio Confidencial de Acompañamiento
          </p>
          <h1 className="flex items-center gap-2 font-serif text-4xl font-semibold text-brand-forest">
            <Flame className="h-8 w-8 text-brand-ochre" />
            Panel Privado del Taita
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Consulta únicamente tus ceremonias asignadas, clientes, tamizajes autorizados y tus
            observaciones privadas cifradas con AES-256-GCM.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/limpias-espirituales">Mis Limpias Espirituales</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/memorias">Cargar Memorias</Link>
          </Button>
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {ceremoniesQuery.error ? (
        <Alert variant="info">
          <div className="space-y-2">
            <p className="font-medium">
              {(ceremoniesQuery.error as Error).message ||
                'Este panel está disponible para cuentas con perfil de Taita activo.'}
            </p>
            <p className="text-xs opacity-90">
              Además de tener el rol <code className="font-mono">TAITA</code>, tu usuario debe
              tener una ficha de Taita creada y vinculada en <strong>Ceremonias y Guías → Taitas</strong>.
            </p>
            {canManageTaitas && (
              <div className="pt-1">
                <Button asChild size="sm" variant="outline">
                  <Link href="/admin/taitas">Ir a crear / vincular perfil de Taita</Link>
                </Button>
              </div>
            )}
          </div>
        </Alert>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-xl">Mis Ceremonias Asignadas ({ceremonies.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {ceremoniesQuery.isLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cargando ceremonias...
                </div>
              ) : ceremonies.length === 0 ? (
                <p className="py-4 text-sm text-brand-ink/65">
                  No tienes ceremonias asignadas actualmente.
                </p>
              ) : (
                ceremonies.map((c) => {
                  const active = selectedCeremony?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCeremony(c)}
                      className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-brand-forest bg-brand-forest/10'
                          : 'border-brand-forest/15 bg-white hover:bg-brand-sand/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-serif text-lg font-semibold text-brand-forest">
                          {c.title}
                        </p>
                        <Badge variant={c.status === 'publicada' ? 'success' : 'muted'}>
                          {CEREMONY_STATUS_LABELS[c.status]}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-brand-ink/65">
                        {new Date(c.startAt).toLocaleString('es-CO')} · {c.location}
                      </p>
                      <p className="mt-1 text-xs font-medium text-brand-moss">
                        Cupos: {c.occupiedSpots}/{c.maxCapacity} · Confirmados: {c.confirmedCount}
                      </p>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-xl">
                {selectedCeremony
                  ? `Clientes · ${selectedCeremony.title}`
                  : 'Selecciona una ceremonia'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!selectedCeremony ? (
                <p className="py-8 text-center text-sm text-brand-ink/65">
                  Elige una de tus ceremonias asignadas para revisar clientes, tamizaje y
                  registrar observaciones privadas.
                </p>
              ) : participantsQuery.isLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cargando clientes...
                </div>
              ) : participants.length === 0 ? (
                <p className="py-6 text-center text-sm text-brand-ink/65">
                  Aún no hay clientes activos en esta ceremonia.
                </p>
              ) : (
                <div className="space-y-3">
                  {participants.map((p) => (
                    <div
                      key={p.reservationId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-brand-earth">
                            {p.reservationCode}
                          </span>
                          <Badge variant={RESERVATION_STATUS_VARIANTS[p.status]}>
                            {RESERVATION_STATUS_LABELS[p.status]}
                          </Badge>
                        </div>
                        <p className="font-medium text-brand-forest">{p.participantName}</p>
                        <p className="text-xs text-brand-ink/60">{p.participantEmail}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {p.hasHealthScreening && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={readScreeningMutation.isPending}
                            onClick={() => readScreeningMutation.mutate(p.reservationId)}
                          >
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            Tamizaje
                          </Button>
                        )}
                        <Button size="sm" onClick={() => setObsTarget(p)}>
                          <Lock className="mr-1.5 h-3.5 w-3.5" />
                          Notas ({p.observationsCount})
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal Observaciones Cifradas */}
      <Modal
        open={Boolean(obsTarget)}
        onClose={() => setObsTarget(null)}
        title={`Observaciones privadas · ${obsTarget?.participantName ?? ''}`}
        description="Cifradas con AES-256-GCM + AAD. Solo tú como Taita autor puedes descifrarlas."
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <textarea
              rows={3}
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Escribe tu observación privada de acompañamiento..."
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={addObsMutation.isPending || newNote.trim().length < 3}
                onClick={() => addObsMutation.mutate()}
              >
                {addObsMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                )}
                Guardar observación cifrada
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {observations.length === 0 ? (
              <p className="text-xs text-brand-ink/60">Sin observaciones registradas aún.</p>
            ) : (
              observations.map((obs) => (
                <div
                  key={obs.id}
                  className="rounded-md border border-brand-forest/15 bg-white p-3 text-xs"
                >
                  <p className="whitespace-pre-line text-brand-ink/90">{obs.note}</p>
                  <p className="mt-1 text-[11px] text-brand-ink/55">
                    {new Date(obs.createdAt).toLocaleString('es-CO')} · Cifrado AES-256-GCM
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Modal Tamizaje Descifrado */}
      <Modal
        open={Boolean(viewedScreening)}
        onClose={() => setViewedScreening(null)}
        title="Tamizaje Confidencial de Seguridad"
        description="Acceso auditado en accesos_datos_sensibles (sin caché)."
        maxWidthClassName="max-w-xl"
      >
        {viewedScreening && (
          <div className="space-y-3 text-xs">
            <Alert variant="info">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {viewedScreening.nonMedicalNotice}
              </span>
            </Alert>
            <Badge variant="default">
              Indicador: {HEALTH_RISK_FLAG_LABELS[viewedScreening.riskFlag]}
            </Badge>
            {viewedScreening.payload ? (
              <div className="space-y-2 rounded-lg border border-brand-forest/15 bg-white p-4">
                <p>
                  <strong>Antecedentes:</strong> {viewedScreening.payload.medicalHistory}
                </p>
                <p>
                  <strong>Alergias:</strong> {viewedScreening.payload.allergies}
                </p>
                <p>
                  <strong>Medicamentos:</strong> {viewedScreening.payload.medications}
                </p>
                <p>
                  <strong>Condiciones:</strong> {viewedScreening.payload.conditions}
                </p>
                <p>
                  <strong>Factores de seguridad:</strong> {viewedScreening.payload.safetyFactors}
                </p>
                <p>
                  <strong>Contacto de emergencia:</strong>{' '}
                  {viewedScreening.payload.emergencyContactName} (
                  {viewedScreening.payload.emergencyContactPhone})
                </p>
              </div>
            ) : (
              <p className="text-brand-ink/70">Contenido purgado por revocación de consentimiento.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function TaitaPanelPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.TAITAS_PANEL_ACCESS}>
      <TaitaPanelContent />
    </AuthGuard>
  );
}
