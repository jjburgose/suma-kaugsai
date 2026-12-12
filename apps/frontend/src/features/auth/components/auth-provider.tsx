'use client';

import { useEffect, type ReactNode } from 'react';
import { refreshSessionRequest } from '@/services/api-client';
import { useAuthStore } from '../store/auth-store';

export function AuthProvider({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const setLoading = useAuthStore((s) => s.setLoading);

  useEffect(() => {
    if (status !== 'idle') return;
    setLoading();
    void refreshSessionRequest();
  }, [status, setLoading]);

  return <>{children}</>;
}
