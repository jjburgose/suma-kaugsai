'use client';

import type { PermissionCode } from '@suma-kaugsai/shared-types';
import { Loader2, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '../store/auth-store';

interface AuthGuardProps {
  children: ReactNode;
  requiredPermission?: PermissionCode;
  requiredAnyPermission?: PermissionCode[];
}

export function AuthGuard({
  children,
  requiredPermission,
  requiredAnyPermission,
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);

  useEffect(() => {
    if (status === 'unauthenticated') {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/auth/login${nextParam}`);
    }
  }, [status, pathname, router]);

  if (status === 'idle' || status === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-brand-forest">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Verificando sesión segura...</span>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated' || !user) {
    return null;
  }

  const allowedSingle = !requiredPermission || hasPermission(requiredPermission);
  const allowedAny =
    !requiredAnyPermission ||
    requiredAnyPermission.length === 0 ||
    hasAnyPermission(requiredAnyPermission);

  if (!allowedSingle || !allowedAny) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3 text-brand-earth">
              <ShieldAlert className="h-6 w-6" />
              <CardTitle>Acceso restringido</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed text-brand-ink/80">
              Tu cuenta no cuenta con los permisos necesarios para consultar esta sección. Si
              consideras que necesitas acceso, comunícate con un Superadministrador de Suma Kaugsai.
            </p>
            <div className="flex gap-3">
              <Button asChild variant="default">
                <Link href="/mi-cuenta">Ir a Mi Cuenta</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/">Volver al inicio</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
