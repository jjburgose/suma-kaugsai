'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { ServiceCatalogManager } from '@/features/services/components/service-catalog-manager';

export default function AdminCabinServicesPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.CABINS_READ,
        PERMISSIONS.CABINS_READ_OWN,
        PERMISSIONS.CABINS_CREATE,
        PERMISSIONS.CABINS_MANAGE_ALL,
      ]}
    >
      <ServiceCatalogManager
        defaultScope="cabana"
        defaultCategory="comodidades"
        title="Servicios para Cabañas"
        description="Catálogo independiente de comodidades, servicios de naturaleza, alimentación y extras reutilizables en el alquiler de cabañas."
      />
    </AuthGuard>
  );
}
