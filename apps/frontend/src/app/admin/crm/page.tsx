'use client';

import { PERMISSIONS, type CrmParticipantItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MessageSquarePlus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { ApiClientError } from '@/services/api-client';

const SEGMENT_LABELS: Record<CrmParticipantItem['segment'], string> = {
  frecuente: 'Frecuente',
  ceremonias: 'Ceremonias',
  tienda: 'Tienda',
  nuevo: 'Nuevo',
};

function AdminCrmContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageNotes = hasPermission(PERMISSIONS.CRM_NOTES_MANAGE);
  const canReadSegments = hasPermission(PERMISSIONS.CRM_SEGMENTS_READ);

  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState('');
  const [marketingOnly, setMarketingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [selectedUser, setSelectedUser] = useState<CrmParticipantItem | null>(null);
  const [noteContent, setNoteContent] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const participantsQuery = useQuery({
    queryKey: ['admin', 'crm', 'participants', search, segment, marketingOnly, page, pageSize],
    queryFn: () =>
      adminAdvancedApi.listCrmParticipants({
        page,
        limit: pageSize,
        search: search.trim() || undefined,
        segment: segment || undefined,
        marketingOnly,
      }),
  });

  const segmentsQuery = useQuery({
    queryKey: ['admin', 'crm', 'segments'],
    queryFn: () => adminAdvancedApi.getCrmSegments(),
    enabled: canReadSegments,
  });

  const notesQuery = useQuery({
    queryKey: ['admin', 'crm', 'notes', selectedUser?.id],
    queryFn: () => adminAdvancedApi.listCrmNotes(selectedUser!.id),
    enabled: Boolean(selectedUser),
  });

  const addNoteMutation = useMutation({
    mutationFn: () => adminAdvancedApi.createCrmNote(selectedUser!.id, { content: noteContent }),
    onSuccess: () => {
      setNoteContent('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'crm', 'notes', selectedUser?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'crm', 'participants'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) => adminAdvancedApi.deleteCrmNote(noteId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'crm', 'notes', selectedUser?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'crm', 'participants'] });
    },
  });

  const participants = participantsQuery.data?.items ?? [];
  const seg = segmentsQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
          Relación con la Comunidad
        </p>
        <h1 className="font-serif text-4xl font-semibold text-brand-forest">
          CRM Comercial de Participantes
        </h1>
        <p className="mt-1 text-sm text-brand-ink/70">
          Seguimiento comercial, segmentación y notas administrativas estrictamente aisladas de
          datos sensibles de salud (Ley 1581).
        </p>
      </div>

      <Alert variant="info">
        <span className="flex items-center gap-2 text-xs">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Aislamiento activo: este módulo nunca consulta ni muestra información del tamizaje de
          salud. No registres antecedentes médicos en las notas CRM.
        </span>
      </Alert>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {seg && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-brand-ink/60">Comunidad total</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-brand-forest">
                {seg.totalParticipants}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-brand-ink/60">Autorizan comunicaciones</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-emerald-800">
                {seg.marketingOptInCount}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-brand-ink/60">Frecuentes (3+)</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-brand-earth">
                {seg.bySegment.frecuente}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-brand-ink/60">Ceremonias</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-brand-forest">
                {seg.bySegment.ceremonias}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-brand-ink/60">Tienda Artesanal</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-brand-moss">
                {seg.bySegment.tienda}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <CardTitle className="text-xl">Directorio ({participants.length})</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <TableExportButton
              fileName="crm_participantes"
              sheetName="CRM Participantes"
              fetchRows={async () => {
                const res = await adminAdvancedApi.listCrmParticipants({
                  page: 1,
                  limit: 100,
                  search: search.trim() || undefined,
                  segment: segment || undefined,
                  marketingOnly,
                });
                return res.items;
              }}
              columns={[
                { header: 'Participante', value: (p) => p.fullName },
                { header: 'Correo', value: (p) => p.email },
                { header: 'Segmento', value: (p) => SEGMENT_LABELS[p.segment] },
                { header: 'Reservas', value: (p) => p.reservationsCount },
                { header: 'Pedidos', value: (p) => p.ordersCount },
                { header: 'Aporte acumulado (COP)', value: (p) => p.totalSpent },
                { header: 'Opt-in comunicaciones', value: (p) => p.marketingConsent },
                { header: 'Notas', value: (p) => p.notesCount },
              ]}
            />
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar nombre o correo..."
                className="h-9 w-full pl-8 text-xs sm:w-56"
              />
            </div>
            <div className="w-44">
              <SearchableSelect
                size="sm"
                value={segment}
                onChange={(val) => {
                  setSegment(val);
                  setPage(1);
                }}
                searchPlaceholder="Buscar segmento..."
                options={[
                  { value: '', label: 'Todos los segmentos' },
                  { value: 'frecuente', label: 'Frecuente' },
                  { value: 'ceremonias', label: 'Ceremonias' },
                  { value: 'tienda', label: 'Tienda' },
                  { value: 'nuevo', label: 'Nuevo' },
                ]}
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-brand-ink/80">
              <input
                type="checkbox"
                checked={marketingOnly}
                onChange={(e) => setMarketingOnly(e.target.checked)}
                className="accent-brand-forest"
              />
              Solo con opt-in
            </label>
          </div>
        </CardHeader>
        <CardContent>
          {participantsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando directorio...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Participante</th>
                    <th className="py-3 pr-4">Segmento</th>
                    <th className="py-3 pr-4">Reservas / Pedidos</th>
                    <th className="py-3 pr-4">Aporte acumulado</th>
                    <th className="py-3 pr-4">Comunicaciones</th>
                    <th className="py-3 text-right">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {participants.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-brand-forest">{p.fullName}</p>
                        <p className="text-xs text-brand-ink/65">{p.email}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={p.segment === 'frecuente' ? 'ochre' : 'muted'}>
                          {SEGMENT_LABELS[p.segment]}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/75">
                        {p.reservationsCount} res. · {p.ordersCount} ped.
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                        {formatCurrencyCOP(p.totalSpent)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={p.marketingConsent ? 'success' : 'muted'}>
                          {p.marketingConsent ? 'Autorizado' : 'No autorizado'}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setSelectedUser(p)}>
                          <MessageSquarePlus className="mr-1.5 h-3.5 w-3.5" />
                          Notas ({p.notesCount})
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination
            page={participantsQuery.data?.pagination.page ?? page}
            totalPages={participantsQuery.data?.pagination.totalPages ?? 1}
            totalItems={participantsQuery.data?.pagination.total ?? participants.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            itemLabel="participantes"
          />
        </CardContent>
      </Card>

      <Modal
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={`Notas comerciales · ${selectedUser?.fullName ?? ''}`}
        description="Solo información administrativa o comercial (prohibido incluir datos médicos)."
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-4">
          {canManageNotes && (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Ej: Interesado en retiro de fin de semana con cabaña privada..."
                className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
              />
              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={addNoteMutation.isPending || noteContent.trim().length < 3}
                  onClick={() => addNoteMutation.mutate()}
                >
                  {addNoteMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Agregar nota
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {(notesQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-brand-ink/60">Sin notas comerciales registradas.</p>
            ) : (
              (notesQuery.data ?? []).map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-2 rounded-md border border-brand-forest/15 bg-brand-sand/30 p-3 text-xs"
                >
                  <div>
                    <p className="text-brand-ink/90">{n.content}</p>
                    <p className="mt-1 text-[11px] text-brand-ink/55">
                      {n.authorEmail} · {new Date(n.createdAt).toLocaleString('es-CO')}
                    </p>
                  </div>
                  {canManageNotes && (
                    <button
                      type="button"
                      onClick={() => deleteNoteMutation.mutate(n.id)}
                      className="text-red-700 hover:opacity-75"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminCrmPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.CRM_READ}>
      <AdminCrmContent />
    </AuthGuard>
  );
}
