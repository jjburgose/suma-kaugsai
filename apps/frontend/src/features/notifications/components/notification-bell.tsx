'use client';

import type { NotificationItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ChevronRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cn } from '@/lib/utils';
import { notificationsApi } from '../services/notifications-api';

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Hace ${days} d`;
  return new Date(isoDate).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
  });
}

function resolveFallbackUrl(item: NotificationItem): string {
  if (item.actionUrl) return item.actionUrl;
  const evt = item.eventType.toUpperCase();
  if (evt.includes('REVIEW')) return '/admin/resenas';
  if (evt.includes('STORE')) return '/admin/tiendas';
  if (evt.includes('CABIN_HOST')) return '/admin/cabanas/entidades';
  if (evt.includes('CABIN')) return '/mi-cuenta?seccion=cabanas';
  if (evt.includes('ORDER')) return '/mi-cuenta?seccion=pedidos';
  if (evt.includes('RESERVATION') || evt.includes('WAITLIST')) return '/mi-cuenta?seccion=reservas';
  return '/mi-cuenta?seccion=notificaciones';
}

interface NotificationBellProps {
  className?: string;
}

export function NotificationBell({ className }: NotificationBellProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = status === 'authenticated' && Boolean(user);

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const notificationsQuery = useQuery({
    queryKey: ['my', 'notifications'],
    queryFn: () => notificationsApi.listOwn(),
    enabled: isAuthenticated,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my', 'notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my', 'notifications'] });
    },
  });

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!isAuthenticated) return null;

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => n.status !== 'leida').length;

  function handleSelectNotification(item: NotificationItem) {
    if (item.status !== 'leida') {
      // Actualización optimista inmediata para el contador numérico
      queryClient.setQueryData<NotificationItem[]>(['my', 'notifications'], (prev) =>
        (prev ?? []).map((n) =>
          n.id === item.id ? { ...n, status: 'leida', readAt: new Date().toISOString() } : n,
        ),
      );
      markReadMutation.mutate(item.id);
    }
    setOpen(false);
    router.push(resolveFallbackUrl(item));
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) {
            void notificationsQuery.refetch();
          }
        }}
        aria-label="Notificaciones"
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-forest transition-colors hover:bg-brand-sand/70',
          open && 'bg-brand-sand/80 ring-1 ring-brand-forest/20',
        )}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span
            aria-label={String(unreadCount)}
            className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white shadow-sm ring-2 ring-brand-cream"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[92vw] overflow-hidden rounded-2xl border border-brand-forest/15 bg-white shadow-xl"
        >
          {/* Cabecera */}
          <div className="flex items-center justify-between gap-2 border-b border-brand-forest/10 bg-brand-sand/30 px-4 py-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-brand-forest" />
              <span className="font-serif text-base font-semibold text-brand-forest">
                Notificaciones
              </span>
              {unreadCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-forest transition-colors hover:bg-brand-forest/10 disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar leídas
              </button>
            )}
          </div>

          {/* Lista de mensajes */}
          <div className="max-h-96 overflow-y-auto divide-y divide-brand-forest/10">
            {notificationsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando notificaciones...
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-brand-ink/65">
                No tienes notificaciones por el momento.
              </div>
            ) : (
              notifications.slice(0, 20).map((item) => {
                const isUnread = item.status !== 'leida';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNotification(item)}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-sand/40',
                      isUnread ? 'bg-brand-ochre/10' : 'bg-white',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full',
                        isUnread ? 'bg-red-600' : 'bg-brand-forest/20',
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            'line-clamp-1 text-xs',
                            isUnread
                              ? 'font-semibold text-brand-forest'
                              : 'font-medium text-brand-ink/80',
                          )}
                        >
                          {item.subject || item.eventType}
                        </p>
                        <span className="shrink-0 text-[10px] text-brand-ink/50">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed text-brand-ink/70">
                        {item.bodyRendered}
                      </p>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-brand-ink/35" />
                  </button>
                );
              })
            )}
          </div>

          {/* Pie */}
          <div className="border-t border-brand-forest/10 bg-brand-sand/20 px-4 py-2.5 text-center">
            <Link
              href="/mi-cuenta?seccion=notificaciones"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-brand-forest hover:underline"
            >
              Ver todas en Mi Cuenta →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
