'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const siteMotto = overview?.siteMotto ?? 'Vivir Bonito';
  const logoUrl = resolveMediaUrl(overview?.logoUrl) ?? '/images/logo-icon.jpg';

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <div className="woven-divider" aria-hidden="true" />
      <header className="px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-brand-forest/15">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoUrl} alt={siteName} className="h-full w-full object-cover" />
            </span>
            <div>
              <p className="font-serif text-xl font-semibold leading-none text-brand-forest">
                {siteName}
              </p>
              <p className="text-[10px] uppercase tracking-[0.22em] text-brand-earth">
                {siteMotto}
              </p>
            </div>
          </Link>
          <Link href="/" className="text-sm font-medium text-brand-forest hover:underline">
            Volver al inicio
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
