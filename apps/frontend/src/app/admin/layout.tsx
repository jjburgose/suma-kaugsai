'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import type { ReactNode } from 'react';
import { AdminShell } from '@/features/admin/components/admin-shell';
import { AuthGuard } from '@/features/auth/components/auth-guard';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.DASHBOARD_ADMIN_READ}>
      <AdminShell>{children}</AdminShell>
    </AuthGuard>
  );
}
