'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { ServiceCatalogManager } from '@/features/services/components/service-catalog-manager';

export default function AdminCeremonyServicesPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_CREATE]}
    >
      <ServiceCatalogManager
        defaultScope="ceremonia"
        defaultCategory="hospedaje"
        title="Servicios para Ceremonias"
        description="Catálogo independiente de hospedajes, alimentación, transporte y acompañamientos reutilizables en tus ceremonias."
      />
    </AuthGuard>
  );
}
