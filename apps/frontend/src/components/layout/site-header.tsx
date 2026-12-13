'use client';

import {
  BedDouble,
  Calendar,
  HeartHandshake,
  Home,
  Info,
  Leaf,
  LogOut,
  Mail,
  Menu,
  Store,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';
import { cn } from '@/lib/utils';

const PUBLIC_NAV_LINKS = [
  { label: 'Inicio', href: '/', exact: true, icon: Home, moduleKey: null },
  { label: 'Ceremonias', href: '/ceremonias', exact: false, icon: Calendar, moduleKey: 'ceremonies' },
  { label: 'Cabañas', href: '/cabanas', exact: false, icon: BedDouble, moduleKey: 'cabins' },
  { label: 'Taitas', href: '/taitas', exact: false, icon: HeartHandshake, moduleKey: 'taitas' },
  { label: 'Tienda Artesanal', href: '/tienda', exact: false, icon: Store, moduleKey: 'store' },
  { label: 'Contacto', href: '/contacto', exact: false, icon: Mail, moduleKey: null },
  { label: 'Acerca de', href: '/acerca-de', exact: false, icon: Info, moduleKey: null },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  const overviewQuery = usePublicOverview();
  const siteName = overviewQuery.data?.siteName ?? 'Suma Kaugsai';
  const siteMotto = overviewQuery.data?.siteMotto ?? 'Vivir Bonito';
  const logoUrl = resolveMediaUrl(overviewQuery.data?.logoUrl) ?? '/images/logo-icon.jpg';
  const modules = overviewQuery.data?.modulesVisibility;
  const visibleNavLinks = PUBLIC_NAV_LINKS.filter((item) =>
    item.moduleKey ? (modules ? modules[item.moduleKey] : true) : true,
  );

  function isLinkActive(href: string, exact: boolean): boolean {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function handleLogout() {
    try {
      await authApi.logout();
    } catch {
      // Limpia estado local incluso si el token ya expiró
    } finally {
      clearSession();
      router.push('/');
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-brand-forest/15 bg-brand-cream/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-brand-forest/15 shadow-sm">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={siteName} className="h-full w-full object-cover" />
            ) : (
              <Leaf className="h-5 w-5 text-brand-forest" />
            )}
          </span>
          <div>
            <p className="font-serif text-2xl font-semibold leading-none text-brand-forest">
              {siteName}
            </p>
            <p className="text-[11px] uppercase tracking-[0.22em] text-brand-earth">
              {siteMotto}
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 text-sm font-medium lg:flex" aria-label="Navegación principal">
          {visibleNavLinks.map((item) => {
            const active = isLinkActive(item.href, item.exact);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 transition-all',
                  active
                    ? 'bg-brand-ochre/20 font-semibold text-brand-forest ring-1 ring-brand-ochre/50'
                    : 'text-brand-ink/75 hover:bg-brand-sand/60 hover:text-brand-forest',
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    active ? 'text-brand-earth' : 'text-brand-forest/70',
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {status === 'authenticated' && user ? (
            <>
              <NotificationBell />
              <Button
                asChild
                variant="ghost"
                size="sm"
                className={cn(
                  'whitespace-nowrap',
                  pathname.startsWith('/mi-cuenta') &&
                    'bg-brand-ochre/20 font-semibold text-brand-forest ring-1 ring-brand-ochre/50',
                )}
              >
                <Link href="/mi-cuenta" className="gap-1.5">
                  <User className="h-4 w-4" />
                  {user.profile?.firstName || user.email}
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout} title="Cerrar sesión">
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/auth/login">Ingresar</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/auth/register">Crear cuenta</Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 lg:hidden">
          <NotificationBell />
          <button
            type="button"
            className="rounded-md p-2 text-brand-forest"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Abrir menú"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-brand-forest/15 bg-brand-cream px-6 py-4 lg:hidden">
          <div className="flex flex-col gap-1.5 text-sm font-medium text-brand-ink">
            {visibleNavLinks.map((item) => {
              const active = isLinkActive(item.href, item.exact);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 transition-colors',
                    active
                      ? 'bg-brand-ochre/20 font-semibold text-brand-forest ring-1 ring-brand-ochre/50'
                      : 'text-brand-ink/80 hover:bg-brand-sand/50',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-brand-earth' : 'text-brand-forest/70',
                    )}
                  />
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 flex flex-col gap-2 border-t border-brand-forest/15 pt-3">
              {status === 'authenticated' && user ? (
                <>
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/mi-cuenta" onClick={() => setMobileOpen(false)}>
                      Mi Cuenta ({user.profile?.firstName || user.email})
                    </Link>
                  </Button>
                  <Button variant="earth" size="sm" onClick={handleLogout}>
                    Cerrar sesión
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/auth/login" onClick={() => setMobileOpen(false)}>
                      Ingresar
                    </Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/auth/register" onClick={() => setMobileOpen(false)}>
                      Crear cuenta
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
