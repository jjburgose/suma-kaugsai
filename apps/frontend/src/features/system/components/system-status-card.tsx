'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Database, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/services/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface HealthPayload {
  status: string;
  database: string;
  platform: {
    name: string;
    motto: string;
    currency: string;
    timezone: string;
  };
  uptimeSeconds: number;
}

export function SystemStatusCard() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['system-health'],
    queryFn: () => apiRequest<HealthPayload>('/health'),
  });

  return (
    <Card className="max-w-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle>Estado de Conectividad Real (Fase 2)</CardTitle>
          <p className="mt-1 text-sm text-brand-ink/70">
            Verificación en vivo entre Frontend (Next.js), Backend (NestJS) y MariaDB.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          Verificar
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <p className="text-sm text-brand-ink/70">Consultando /api/health en el backend...</p>
        )}

        {isError && (
          <div className="flex items-start gap-3 rounded-md border border-brand-earth/30 bg-brand-earth/10 p-4 text-sm text-brand-ink">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-earth" />
            <div>
              <p className="font-medium">No fue posible conectar con la API</p>
              <p className="mt-1 text-brand-ink/80">
                {error instanceof Error ? error.message : 'Verifica que NestJS y MariaDB estén activos.'}
              </p>
            </div>
          </div>
        )}

        {data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-md bg-brand-cream p-3">
              <CheckCircle2 className="h-5 w-5 text-brand-moss" />
              <div>
                <p className="text-xs uppercase tracking-wide text-brand-ink/60">API NestJS</p>
                <p className="font-medium text-brand-forest">Operativa ({data.status})</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-md bg-brand-cream p-3">
              <Database className="h-5 w-5 text-brand-moss" />
              <div>
                <p className="text-xs uppercase tracking-wide text-brand-ink/60">MariaDB</p>
                <p className="font-medium text-brand-forest">Conectada ({data.database})</p>
              </div>
            </div>
            <div className="rounded-md bg-brand-sand/50 p-3 sm:col-span-2">
              <p className="text-xs uppercase tracking-wide text-brand-ink/60">
                Configuración leída desde base de datos
              </p>
              <p className="mt-1 font-serif text-lg text-brand-forest">
                {data.platform.name} — <span className="italic">{data.platform.motto}</span>
              </p>
              <p className="mt-1 text-xs text-brand-ink/75">
                Moneda: <strong>{data.platform.currency}</strong> · Zona horaria:{' '}
                <strong>{data.platform.timezone}</strong>
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
