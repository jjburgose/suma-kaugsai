'use client';

import { PERMISSIONS, type GlobalReviewModerationConfig } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Loader2, Package, Save, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { reviewsApi } from '@/features/reviews/services/reviews-api';
import { ApiClientError } from '@/services/api-client';

export function ReviewModerationConfigPanel() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore(
    (s) =>
      s.hasPermission(PERMISSIONS.SETTINGS_MANAGE) ||
      s.hasPermission(PERMISSIONS.REVIEWS_MODERATE),
  );

  const [form, setForm] = useState<GlobalReviewModerationConfig>({
    productsModerationMode: 'revision_manual',
    cabinsModerationMode: 'revision_manual',
  });
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const configQuery = useQuery({
    queryKey: ['admin', 'review-moderation-config'],
    queryFn: () => reviewsApi.getGlobalReviewModerationConfig(),
  });

  useEffect(() => {
    if (configQuery.data) {
      setForm(configQuery.data);
    }
  }, [configQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => reviewsApi.updateGlobalReviewModerationConfig(form),
    onSuccess: (updated) => {
      setForm(updated);
      setFeedback({
        type: 'success',
        message:
          'Política global de moderación de calificaciones guardada. Aplicará a las nuevas reseñas que hereden la regla global.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'review-moderation-config'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  if (configQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando reglas de moderación de reseñas...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Alert variant="info">
        <strong>Jerarquía de moderación:</strong> Esta configuración define el comportamiento global
        por defecto. También puedes configurar una regla independiente para cada tienda en{' '}
        <Link href="/admin/tiendas" className="font-semibold underline">
          Admin → Tiendas
        </Link>{' '}
        o para cada cabaña en{' '}
        <Link href="/admin/cabanas" className="font-semibold underline">
          Admin → Cabañas
        </Link>{' '}
        (<em>Heredar global / Automática / Revisión manual</em>).
      </Alert>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Package className="h-5 w-5 text-brand-forest" />
              Calificaciones de Productos (Tienda)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-forest/15 bg-white p-3.5 hover:border-brand-forest/35">
              <input
                type="radio"
                name="productsModerationMode"
                className="mt-1 accent-brand-forest"
                disabled={!canManage}
                checked={form.productsModerationMode === 'revision_manual'}
                onChange={() =>
                  setForm((f) => ({ ...f, productsModerationMode: 'revision_manual' }))
                }
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-brand-forest">Revisión manual previa</span>
                  <Badge variant="ochre">Recomendado</Badge>
                </div>
                <p className="mt-1 text-xs text-brand-ink/70">
                  Los mensajes de clientes quedan pendientes hasta que el administrador de Suma
                  Kaugsai los apruebe en la bandeja de moderación.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-forest/15 bg-white p-3.5 hover:border-brand-forest/35">
              <input
                type="radio"
                name="productsModerationMode"
                className="mt-1 accent-brand-forest"
                disabled={!canManage}
                checked={form.productsModerationMode === 'automatica'}
                onChange={() => setForm((f) => ({ ...f, productsModerationMode: 'automatica' }))}
              />
              <div>
                <span className="font-semibold text-brand-forest">Publicación automática</span>
                <p className="mt-1 text-xs text-brand-ink/70">
                  Las calificaciones verificadas de productos se publican al instante y suman de
                  inmediato al promedio (siempre pueden ocultarse luego si incumplen políticas).
                </p>
              </div>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BedDouble className="h-5 w-5 text-brand-earth" />
              Calificaciones de Cabañas (Alojamiento)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-forest/15 bg-white p-3.5 hover:border-brand-forest/35">
              <input
                type="radio"
                name="cabinsModerationMode"
                className="mt-1 accent-brand-forest"
                disabled={!canManage}
                checked={form.cabinsModerationMode === 'revision_manual'}
                onChange={() => setForm((f) => ({ ...f, cabinsModerationMode: 'revision_manual' }))}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-brand-forest">Revisión manual previa</span>
                  <Badge variant="ochre">Recomendado</Badge>
                </div>
                <p className="mt-1 text-xs text-brand-ink/70">
                  Las opiniones de huéspedes se revisan antes de aparecer en la ficha pública de la
                  cabaña y antes de afectar su promedio.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-forest/15 bg-white p-3.5 hover:border-brand-forest/35">
              <input
                type="radio"
                name="cabinsModerationMode"
                className="mt-1 accent-brand-forest"
                disabled={!canManage}
                checked={form.cabinsModerationMode === 'automatica'}
                onChange={() => setForm((f) => ({ ...f, cabinsModerationMode: 'automatica' }))}
              />
              <div>
                <span className="font-semibold text-brand-forest">Publicación automática</span>
                <p className="mt-1 text-xs text-brand-ink/70">
                  Las reseñas de estadías confirmadas se publican inmediatamente en la cabaña.
                </p>
              </div>
            </label>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-forest/15 bg-brand-sand/25 p-4">
        <div className="flex items-center gap-2 text-sm text-brand-forest">
          <ShieldCheck className="h-4 w-4 text-brand-earth" />
          <span>¿Deseas revisar reseñas pendientes ahora?</span>
          <Link href="/admin/resenas" className="font-semibold underline">
            Ir a Bandeja de Moderación →
          </Link>
        </div>

        {canManage && (
          <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Guardar política de moderación
          </Button>
        )}
      </div>
    </div>
  );
}
