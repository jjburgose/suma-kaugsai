'use client';

import {
  PERMISSIONS,
  type CabinHostAdminItem,
  type CulturalOrganizerItem,
  type StoreAdminItem,
} from '@suma-kaugsai/shared-types';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { useAuthStore } from '@/features/auth/store/auth-store';

export type ExportEntityScope = 'any' | 'store' | 'cabin_host' | 'cultural_organizer';

/**
 * Evalúa si el usuario actual puede exportar tablas a Excel (.xlsx),
 * respetando tanto el permiso RBAC configurable en `/admin/roles`
 * (`tables:export_excel`) como las capacidades individuales por tienda
 * o entidad de cabañas configuradas por el Admin de Suma Kaugsai.
 */
export function useCanExportExcel(scope: ExportEntityScope = 'any'): boolean {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeStoreId = useAdminWorkspaceStore((s) => s.activeStoreId);
  const activeCabinHostId = useAdminWorkspaceStore((s) => s.activeCabinHostId);
  const queryClient = useQueryClient();

  if (hasPermission(PERMISSIONS.TABLES_EXPORT_EXCEL)) {
    return true;
  }

  const cachedStores =
    queryClient.getQueryData<StoreAdminItem[]>(['admin', 'stores']) ??
    queryClient.getQueryData<StoreAdminItem[]>(['admin', 'stores', 'switcher']) ??
    [];
  const cachedHosts =
    queryClient.getQueryData<CabinHostAdminItem[]>(['admin', 'cabin-hosts']) ??
    queryClient.getQueryData<CabinHostAdminItem[]>(['admin', 'cabin-hosts', 'switcher']) ??
    [];
  const cachedOrganizers =
    queryClient.getQueryData<CulturalOrganizerItem[]>(['admin', 'cultural-organizers']) ?? [];

  const storeAllows = () => {
    if (cachedStores.length === 0) return false;
    if (activeStoreId !== 'all') {
      const active = cachedStores.find((s) => s.id === activeStoreId);
      return Boolean(active?.capabilities?.canExportExcel);
    }
    return cachedStores.some((s) => Boolean(s.capabilities?.canExportExcel));
  };

  const hostAllows = () => {
    if (cachedHosts.length === 0) return false;
    if (activeCabinHostId !== 'all') {
      const active = cachedHosts.find((h) => h.id === activeCabinHostId);
      return Boolean(active?.capabilities?.canExportExcel);
    }
    return cachedHosts.some((h) => Boolean(h.capabilities?.canExportExcel));
  };

  const organizerAllows = () =>
    cachedOrganizers.some((org) => Boolean(org.capabilities?.canExportExcel));

  if (scope === 'store') return storeAllows();
  if (scope === 'cabin_host') return hostAllows();
  if (scope === 'cultural_organizer') return organizerAllows();
  return storeAllows() || hostAllows() || organizerAllows();
}

export function useClientPagination<T>(items: T[], defaultPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  function handlePageSizeChange(nextSize: number) {
    setPageSize(nextSize);
    setPage(1);
  }

  return {
    page,
    setPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    total,
    totalPages,
    paginatedItems,
  };
}
