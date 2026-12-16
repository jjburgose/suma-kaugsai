'use client';

import {
  CABIN_BOOKING_STATUSES,
  PERMISSIONS,
  type CabinBookingStatus,
  type PaymentItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Building2, Loader2, Search, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import {
  AdminRowPaymentsCell,
  QuickVerifyPaymentModal,
} from '@/features/finance/components/payment-records-box';
import {
  ProofPreviewModal,
  type ProofPreviewTarget,
} from '@/features/finance/components/proof-preview-modal';
import { financeApi } from '@/features/finance/services/finance-api';
import {
  CABIN_BOOKING_STATUS_LABELS,
  CABIN_BOOKING_STATUS_VARIANTS,
} from '@/features/finance/utils/finance-labels';
import { useClientPagination } from '@/hooks/use-table-tools';
import { ApiClientError } from '@/services/api-client';

function AdminCabinBookingsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const activeCabinHostId = useAdminWorkspaceStore((s) => s.activeCabinHostId);

  const canReadPayments = hasPermission(PERMISSIONS.PAYMENTS_READ);
  const canVerifyPayments = hasPermission(PERMISSIONS.PAYMENTS_VERIFY);
  const canSeeHosts = hasAnyPermission([
    PERMISSIONS.CABINS_HOSTS_MANAGE,
    PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
    PERMISSIONS.CABINS_HOSTS_UPDATE_OWN,
    PERMISSIONS.CABINS_READ_OWN,
  ]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CabinBookingStatus | ''>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    payment: PaymentItem;
    approve: boolean;
  } | null>(null);

  const cabinsQuery = useQuery({
    queryKey: ['admin', 'cabins'],
    queryFn: () => cabinsApi.listAdminCabins(),
  });

  const bookingsQuery = useQuery({
    queryKey: ['admin', 'cabin-bookings'],
    queryFn: () => cabinsApi.listBookings(),
  });

  const adminPaymentsQuery = useQuery({
    queryKey: ['admin', 'payments', 'for-cabins'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100 }),
    enabled: canReadPayments,
  });

  const cancelBookingMutation = useMutation({
    mutationFn: (id: string) => cabinsApi.cancelBooking(id, 'Cancelada desde administración'),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Reserva de cabaña cancelada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-bookings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const paymentsByBooking = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of adminPaymentsQuery.data?.items ?? []) {
      if (!p.cabinBookingId) continue;
      const list = map.get(p.cabinBookingId) ?? [];
      list.push(p);
      map.set(p.cabinBookingId, list);
    }
    return map;
  }, [adminPaymentsQuery.data]);

  const filteredBookings = useMemo(() => {
    const cabins = cabinsQuery.data ?? [];
    const bookings = bookingsQuery.data ?? [];
    const q = search.trim().toLowerCase();

    return bookings.filter((b) => {
      if (activeCabinHostId !== 'all') {
        const cabin = cabins.find((c) => c.id === b.cabinId);
        if (cabin && cabin.hostId !== activeCabinHostId) return false;
      }
      if (statusFilter && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.code.toLowerCase().includes(q) ||
        b.cabinName.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        b.guestEmail.toLowerCase().includes(q) ||
        b.hostName.toLowerCase().includes(q)
      );
    });
  }, [bookingsQuery.data, cabinsQuery.data, activeCabinHostId, statusFilter, search]);

  const bookingsPagination = useClientPagination(filteredBookings, 12);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Alojamiento y Cabañas
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Reservas de Cabañas
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Seguimiento de reservas, validación de pagos y comprobantes; los datos exactos de
            llegada se revelan al huésped únicamente tras confirmar el pago.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/cabanas">
              <BedDouble className="mr-1.5 h-4 w-4 text-brand-forest" />
              Cabañas
            </Link>
          </Button>
          {canSeeHosts && (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/cabanas/entidades">
                <Building2 className="mr-1.5 h-4 w-4 text-brand-forest" />
                Entidades Anfitrionas
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/cabanas/servicios">
              <Sparkles className="mr-1.5 h-4 w-4 text-brand-ochre" />
              Servicios
            </Link>
          </Button>
          <TableExportButton
            fileName="reservas_cabanas"
            sheetName="Reservas Cabañas"
            entityScope="cabin_host"
            rows={filteredBookings}
            columns={[
              { header: 'Código', value: (b) => b.code },
              { header: 'Cabaña', value: (b) => b.cabinName },
              { header: 'Entidad', value: (b) => b.hostName },
              { header: 'Ciudad', value: (b) => b.cabinCity },
              { header: 'Huésped', value: (b) => b.guestName },
              { header: 'Correo', value: (b) => b.guestEmail },
              { header: 'Check-in', value: (b) => b.checkIn.slice(0, 10) },
              { header: 'Check-out', value: (b) => b.checkOut.slice(0, 10) },
              { header: 'Noches', value: (b) => b.nights },
              { header: 'Huéspedes', value: (b) => b.guests },
              { header: 'Total (COP)', value: (b) => b.totalAmount },
              { header: 'Estado', value: (b) => CABIN_BOOKING_STATUS_LABELS[b.status] },
            ]}
          />
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.message}
        </Alert>
      )}

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-xl">
              Listado de Reservas ({filteredBookings.length})
            </CardTitle>
            <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
              <div className="relative sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    bookingsPagination.setPage(1);
                  }}
                  placeholder="Buscar por código, cabaña o huésped..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <div className="sm:w-52">
                <SearchableSelect
                  size="sm"
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter((val as CabinBookingStatus) || '');
                    bookingsPagination.setPage(1);
                  }}
                  placeholder="Todos los estados"
                  searchPlaceholder="Filtrar estado..."
                  options={[
                    { value: '', label: 'Todos los estados' },
                    ...CABIN_BOOKING_STATUSES.map((st) => ({
                      value: st,
                      label: CABIN_BOOKING_STATUS_LABELS[st],
                    })),
                  ]}
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {bookingsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando reservas de cabañas...
            </div>
          ) : bookingsQuery.isError ? (
            <Alert variant="error">
              No se pudieron cargar las reservas:{' '}
              {bookingsQuery.error instanceof ApiClientError
                ? bookingsQuery.error.message
                : 'Error inesperado'}
            </Alert>
          ) : filteredBookings.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              {(bookingsQuery.data?.length ?? 0) === 0
                ? 'No hay reservas de cabañas registradas aún.'
                : 'No se encontraron reservas con los filtros seleccionados.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Código / Cabaña</th>
                    <th className="py-3 pr-4">Huésped</th>
                    <th className="py-3 pr-4">Estancia</th>
                    <th className="py-3 pr-4">Total</th>
                    <th className="py-3 pr-4">Estado</th>
                    {canReadPayments && <th className="py-3 pr-4">Pagos y Comprobante</th>}
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {bookingsPagination.paginatedItems.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pr-4">
                        <p className="font-mono text-xs font-semibold text-brand-forest">
                          {b.code}
                        </p>
                        <p className="text-xs font-medium text-brand-ink">{b.cabinName}</p>
                        <p className="text-[11px] text-brand-ink/60">
                          {b.cabinCity} · {b.hostName}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-medium text-brand-forest">{b.guestName}</p>
                        <p className="text-brand-ink/65">{b.guestEmail}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/80">
                        <p>
                          {b.checkIn.slice(0, 10)} → {b.checkOut.slice(0, 10)}
                        </p>
                        <p className="text-[11px] text-brand-ink/60">
                          {b.nights} noche(s) · {b.guests} huésped(es)
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                        {formatCurrencyCOP(b.totalAmount, b.currency)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={CABIN_BOOKING_STATUS_VARIANTS[b.status]}>
                          {CABIN_BOOKING_STATUS_LABELS[b.status]}
                        </Badge>
                      </td>
                      {canReadPayments && (
                        <td className="py-3 pr-4">
                          <AdminRowPaymentsCell
                            payments={paymentsByBooking.get(b.id) ?? []}
                            canVerify={canVerifyPayments}
                            onPreview={setPreviewTarget}
                            onVerify={setVerifyTarget}
                            onError={(message) => setFeedback({ type: 'error', message })}
                          />
                        </td>
                      )}
                      <td className="py-3 text-right">
                        {b.status === 'pendiente_pago' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={cancelBookingMutation.isPending}
                            className="text-red-700 hover:bg-red-50"
                            onClick={() => cancelBookingMutation.mutate(b.id)}
                          >
                            Cancelar
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            page={bookingsPagination.page}
            totalPages={bookingsPagination.totalPages}
            totalItems={bookingsPagination.total}
            pageSize={bookingsPagination.pageSize}
            onPageChange={bookingsPagination.setPage}
            onPageSizeChange={bookingsPagination.setPageSize}
            itemLabel="reservas"
          />
        </CardContent>
      </Card>

      <QuickVerifyPaymentModal
        target={verifyTarget}
        onClose={() => setVerifyTarget(null)}
        onSuccess={(updated) =>
          setFeedback({
            type: 'success',
            message:
              updated.status === 'verificado'
                ? `Pago ${updated.referenceCode} verificado y reserva de cabaña confirmada.`
                : `Pago ${updated.referenceCode} marcado como rechazado.`,
          })
        }
      />

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}

export default function AdminCabinBookingsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.CABINS_READ,
        PERMISSIONS.CABINS_READ_OWN,
        PERMISSIONS.CABINS_BOOKINGS_READ_OWN,
        PERMISSIONS.CABINS_MANAGE_ALL,
      ]}
    >
      <AdminCabinBookingsContent />
    </AuthGuard>
  );
}
