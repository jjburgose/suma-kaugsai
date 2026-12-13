'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { storeApi } from '@/features/store/services/store-api';
import { resolveMediaUrl } from '@/lib/media';

export function FloatingCartButton() {
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const overview = usePublicOverview().data;

  const storeHidden = overview?.modulesVisibility?.store === false;
  const isHiddenRoute =
    storeHidden ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/auth') ||
    pathname === '/carrito';

  const cartQuery = useQuery({
    queryKey: ['my', 'cart'],
    queryFn: () => storeApi.getCart(),
    enabled: !isHiddenRoute && status === 'authenticated',
    staleTime: 15_000,
  });

  if (isHiddenRoute) return null;

  const itemsCount = cartQuery.data?.itemsCount ?? 0;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const logoUrl = resolveMediaUrl(overview?.logoUrl) ?? '/images/logo-icon.jpg';

  return (
    <Link
      href="/carrito"
      aria-label={
        itemsCount > 0 ? `Ir a mi carrito (${itemsCount} productos)` : 'Ir a mi carrito'
      }
      className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2.5 rounded-full border border-brand-ochre/60 bg-[#EFE1C6] py-2 pl-2 pr-4 text-xs font-semibold text-brand-forest shadow-lg ring-1 ring-brand-ochre/40 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E7D4B0] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest focus-visible:ring-offset-2 sm:bottom-6 sm:right-6 sm:py-2 sm:pl-2.5 sm:pr-5 sm:text-sm"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-brand-ochre/50 sm:h-8 sm:w-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={siteName} className="h-full w-full object-cover" />
      </span>
      <span>Mi Carrito</span>
      {itemsCount > 0 && (
        <span className="flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-brand-forest px-1.5 text-xs font-bold text-brand-cream shadow-xs">
          {itemsCount}
        </span>
      )}
    </Link>
  );
}
