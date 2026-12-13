'use client';

import {
  PERMISSIONS,
  type AdminReviewModerationItem,
  type ReviewModerationStatus,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  CheckCircle2,
  EyeOff,
  Loader2,
  Package,
  Search,
  Settings,
  Star,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { reviewsApi } from '@/features/reviews/services/reviews-api';
import { ApiClientError } from '@/services/api-client';

const STATUS_BADGES: Record<
  ReviewModerationStatus,
  { label: string; variant: 'ochre' | 'success' | 'danger' | 'muted' }
> = {
  pendiente_revision: { label: 'Pendiente revisión', variant: 'ochre' },
  aprobada: { label: 'Aprobada / Pública', variant: 'success' },
  rechazada: { label: 'Rechazada', variant: 'danger' },
  oculta: { label: 'Oculta', variant: 'muted' },
};

function renderStars(rating: number) {
  return (
    <div className="flex items-center gap-0.5 text-yellow-500" aria-label={`${rating} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${n <= rating ? 'fill-yellow-400 text-yellow-500' : 'text-brand-ink/20'}`}
        />
      ))}
    </div>
  );
}

function AdminReviewsContent() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [entityType, setEntityType] = useState<'all' | 'product' | 'cabin'>('all');
  const [status, setStatus] = useState<'all' | ReviewModerationStatus>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modal de decisión con nota opcional
  const [activeAction, setActiveAction] = useState<{
    item: AdminReviewModerationItem;
    targetStatus: 'aprobada' | 'rechazada' | 'oculta';
  } | null>(null);
  const [moderationNotes, setModerationNotes] = useState('');

  const reviewsQuery = useQuery({
    queryKey: ['admin', 'reviews', { page, limit, entityType, status, search }],
    queryFn: () =>
      reviewsApi.listAdminReviews({
        page,
        limit,
        entityType,
        status,
        search,
      }),
  });

  const moderateMutation = useMutation({
    mutationFn: ({
      item,
      targetStatus,
      notes,
    }: {
      item: AdminReviewModerationItem;
      targetStatus: 'aprobada' | 'rechazada' | 'oculta';
      notes?: string;
    }) =>
      reviewsApi.moderateReview(item.entityType, item.id, {
        moderationStatus: targetStatus,
        moderationNotes: notes ?? '',
      }),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Reseña de "${updated.entityName}" marcada como ${STATUS_BADGES[updated.moderationStatus].label}. El promedio fue recalculado.`,
      });
      setActiveAction(null);
      setModerationNotes('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'home-showcase'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const rows = reviewsQuery.data?.data ?? [];
  const pagination = reviewsQuery.data?.pagination ?? { page: 1, limit, total: 0, totalPages: 1 };
  const pendingCount = reviewsQuery.data?.pendingCount ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Comunidad y Confianza
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-4xl font-semibold text-brand-forest">
              Moderación de Calificaciones y Reseñas
            </h1>
            {pendingCount > 0 && (
              <Badge variant="ochre" className="text-xs">
                {pendingCount} pendiente{pendingCount === 1 ? '' : 's'} de revisión
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-brand-ink/70">
            Aprueba, rechaza u oculta los mensajes de clientes sobre productos y cabañas. Solo las
            reseñas aprobadas se publican y cuentan para el promedio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/configuracion">
            <Button variant="outline" size="sm">
              <Settings className="mr-1.5 h-4 w-4" />
              Reglas globales de moderación
            </Button>
          </Link>
          <TableExportButton
            fileName="resenas-suma-kaugsai"
            sheetName="Reseñas"
            rows={rows}
            columns={[
              { header: 'Tipo', value: (r) => (r.entityType === 'product' ? 'Producto' : 'Cabaña') },
              { header: 'Producto / Cabaña', value: (r) => r.entityName },
              { header: 'Tienda / Anfitrión', value: (r) => r.partnerName },
              { header: 'Cliente', value: (r) => r.authorName },
              { header: 'Correo', value: (r) => r.authorEmail },
              { header: 'Referencia', value: (r) => r.orderOrBookingCode },
              { header: 'Estrellas', value: (r) => r.rating },
              { header: 'Comentario', value: (r) => r.comment },
              { header: 'Estado', value: (r) => STATUS_BADGES[r.moderationStatus].label },
              { header: 'Nota moderación', value: (r) => r.moderationNotes ?? '' },
              {
                header: 'Fecha',
                value: (r) => new Date(r.createdAt).toLocaleString('es-CO'),
              },
            ]}
          />
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Filtros */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/40" />
            <Input
              className="pl-9"
              placeholder="Buscar por producto, cabaña, cliente, código o mensaje..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="sm:col-span-3">
            <SearchableSelect
              value={entityType}
              onChange={(v) => {
                setEntityType(v as 'all' | 'product' | 'cabin');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'Todos los tipos' },
                { value: 'product', label: 'Solo Productos (Tienda)' },
                { value: 'cabin', label: 'Solo Cabañas' },
              ]}
            />
          </div>
          <div className="sm:col-span-4">
            <SearchableSelect
              value={status}
              onChange={(v) => {
                setStatus(v as 'all' | ReviewModerationStatus);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'Todos los estados' },
                { value: 'pendiente_revision', label: 'Pendiente de revisión' },
                { value: 'aprobada', label: 'Aprobadas / Públicas' },
                { value: 'rechazada', label: 'Rechazadas' },
                { value: 'oculta', label: 'Ocultas' },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Tabla */}
      <Card>
        <CardContent className="p-0">
          {reviewsQuery.isLoading ? (
            <div className="flex items-center gap-2 p-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando bandeja de reseñas...
            </div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-brand-ink/65">
              No se encontraron calificaciones con los filtros actuales.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-brand-forest/10 bg-brand-sand/30 text-xs uppercase tracking-wider text-brand-forest">
                  <tr>
                    <th className="px-4 py-3">Elemento / Aliado</th>
                    <th className="px-4 py-3">Cliente y Referencia</th>
                    <th className="px-4 py-3">Calificación y Mensaje</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {rows.map((item) => {
                    const badge = STATUS_BADGES[item.moderationStatus];
                    return (
                      <tr key={`${item.entityType}-${item.id}`} className="align-top hover:bg-brand-sand/15">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            {item.entityType === 'product' ? (
                              <Badge variant="ochre" className="text-[10px]">
                                <Package className="mr-1 h-3 w-3" />
                                Producto
                              </Badge>
                            ) : (
                              <Badge variant="default" className="text-[10px]">
                                <BedDouble className="mr-1 h-3 w-3" />
                                Cabaña
                              </Badge>
                            )}
                          </div>
                          <Link
                            href={
                              item.entityType === 'product'
                                ? `/tienda/${item.entitySlug}`
                                : `/cabanas/${item.entitySlug}`
                            }
                            target="_blank"
                            className="mt-1 block font-semibold text-brand-forest hover:underline"
                          >
                            {item.entityName}
                          </Link>
                          <p className="text-xs text-brand-ink/60">{item.partnerName}</p>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-medium text-brand-ink">{item.authorName}</p>
                          <p className="text-xs text-brand-ink/60">{item.authorEmail}</p>
                          <p className="mt-1 font-mono text-[11px] text-brand-earth">
                            Ref: {item.orderOrBookingCode}
                          </p>
                          <p className="text-[11px] text-brand-ink/50">
                            {new Date(item.createdAt).toLocaleDateString('es-CO', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        </td>

                        <td className="max-w-md px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            {renderStars(item.rating)}
                            <span className="text-xs font-semibold text-brand-forest">
                              {item.rating}/5
                            </span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-line text-sm text-brand-ink/85">
                            {item.comment}
                          </p>
                          {item.moderationNotes && (
                            <p className="mt-1.5 rounded-lg bg-brand-sand/40 px-2.5 py-1 text-xs text-brand-ink/70">
                              <strong>Nota admin:</strong> {item.moderationNotes}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {item.moderationStatus !== 'aprobada' && (
                              <Button
                                size="sm"
                                disabled={moderateMutation.isPending}
                                onClick={() =>
                                  moderateMutation.mutate({
                                    item,
                                    targetStatus: 'aprobada',
                                  })
                                }
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                Aprobar
                              </Button>
                            )}
                            {item.moderationStatus !== 'rechazada' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setModerationNotes(item.moderationNotes ?? '');
                                  setActiveAction({ item, targetStatus: 'rechazada' });
                                }}
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" />
                                Rechazar
                              </Button>
                            )}
                            {item.moderationStatus === 'aprobada' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setModerationNotes(item.moderationNotes ?? '');
                                  setActiveAction({ item, targetStatus: 'oculta' });
                                }}
                              >
                                <EyeOff className="mr-1 h-3.5 w-3.5" />
                                Ocultar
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
          )}

          <div className="border-t border-brand-forest/10 px-4 py-3">
            <TablePagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              pageSize={limit}
              onPageChange={setPage}
              onPageSizeChange={(n) => {
                setLimit(n);
                setPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Modal de rechazo / ocultación */}
      {activeAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="font-serif text-xl font-semibold text-brand-forest">
              {activeAction.targetStatus === 'rechazada'
                ? 'Rechazar calificación'
                : 'Ocultar calificación publicada'}
            </h2>
            <p className="mt-1 text-xs text-brand-ink/70">
              {activeAction.item.entityName} — {activeAction.item.authorName} ({activeAction.item.rating}★)
            </p>
            <div className="mt-4 space-y-2">
              <Label>Nota interna de moderación (opcional)</Label>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-brand-forest/20 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                placeholder="Ej: Lenguaje inapropiado, contenido no relacionado o spam..."
                value={moderationNotes}
                onChange={(e) => setModerationNotes(e.target.value)}
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setActiveAction(null)}>
                Cancelar
              </Button>
              <Button
                className="bg-red-700 text-white hover:bg-red-800"
                disabled={moderateMutation.isPending}
                onClick={() =>
                  moderateMutation.mutate({
                    item: activeAction.item,
                    targetStatus: activeAction.targetStatus,
                    notes: moderationNotes,
                  })
                }
              >
                {moderateMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Confirmar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminReviewsPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.REVIEWS_MODERATE}>
      <AdminReviewsContent />
    </AuthGuard>
  );
}
