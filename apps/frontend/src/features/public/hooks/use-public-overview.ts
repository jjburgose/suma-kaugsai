'use client';

import type { PublicOverview } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiRequest } from '@/services/api-client';

export function usePublicOverview() {
  const query = useQuery({
    queryKey: ['public', 'overview'],
    queryFn: () => apiRequest<PublicOverview>('/public/overview', { skipAuth: true }),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (query.data?.siteName) {
      document.title = query.data.siteMotto
        ? `${query.data.siteName} — ${query.data.siteMotto}`
        : query.data.siteName;
    }
  }, [query.data?.siteName, query.data?.siteMotto]);

  return query;
}
