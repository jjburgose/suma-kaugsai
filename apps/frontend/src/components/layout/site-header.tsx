'use client';

import {
  BedDouble,
  BookOpen,
  Calendar,
  Flame,
  HeartHandshake,
  Home,
  Info,
  Leaf,
  LogOut,
  Mail,
  Menu,
  Music,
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

const INSTITUTIONAL_LINKS = [
  { label: 'Inicio', href: '/', exact: true, icon: Home },
  { label: 'Acerca de', href: '/acerca-de', exact: false, icon: Info },
  { label: 'Contacto', href: '/contacto', exact: false, icon: Mail },
] as const;

const SERVICE_NAV_LINKS = [
  {
    label: 'Tienda Virtual',
    href: '/tienda',
    exact: false,
    icon: Store,
    moduleKey: 'store' as const,
  },
  {
    label: 'Cabañas',
    href: '/cabanas',
    exact: false,
    icon: BedDouble,
    moduleKey: 'cabins' as const,
  },
  {
    label: 'Eventos Culturales',
    href: '/eventos-culturales',
    exact: false,
    icon: Music,
    moduleKey: 'culturalEvents' as const,
  },
  {
    label: 'Ceremonias',
    href: '/ceremonias',
    exact: false,
    icon: Calendar,
    moduleKey: 'ceremonies' as const,
  },
  {
    label: 'Limpias Espirituales',
    href: '/limpias-espirituales',
    exact: false,
    icon: Flame,
    moduleKey: 'spiritualCleansings' as const,
  },
  {
    label: 'Taitas',
    href: '/taitas',
    exact: false,
    icon: HeartHandshake,
    moduleKey: 'taitas' as const,
  },
  {
    label: 'Memorias',
    href: '/memorias',
    exact: false,
    icon: BookOpen,
    moduleKey: 'memories' as const,
  },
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
  const visibleServiceLinks = SERVICE_NAV_LINKS.filter((item) =>
    modules ? modules[item.moduleKey] !== false : true,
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
      {/* Nivel 1: Identidad, enlaces institucionales discretos y cuenta */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-2.5">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-brand-forest/15 shadow-sm">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={siteName} className="h-full w-full object-cover" />
            ) : (
              <Leaf className="h-5 w-5 text-brand-forest" />
            )}
          </span>
          <div>
            <p className="font-serif text-xl font-semibold leading-none text-brand-forest sm:text-2xl">
              {siteName}
            </p>
            <p className="text-[10px] uppercase tracking-[0.22em] text-brand-earth sm:text-[11px]">
              {siteMotto}
            </p>
          </div>
        </Link>

        <div className="hidden items-center gap-5 lg:flex">
          <nav
            className="flex items-center gap-1 border-r border-brand-forest/15 pr-4 text-xs font-medium"
            aria-label="Navegación institucional"
          >
            {INSTITUTIONAL_LINKS.map((item) => {
              const active = isLinkActive(item.href, item.exact);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 transition-colors',
                    active
                      ? 'bg-brand-forest/10 font-semibold text-brand-forest'
                      : 'text-brand-ink/70 hover:bg-brand-sand/50 hover:text-brand-forest',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-brand-forest/70" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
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

      {/* Nivel 2: Franja dedicada de servicios — 100% visibles sin desplegables */}
      {visibleServiceLinks.length > 0 && (
        <div className="hidden border-t border-brand-forest/10 bg-brand-sand/35 lg:block">
          <nav
            className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-1.5 px-6 py-2 text-sm font-medium"
            aria-label="Servicios de Suma Kaugsai"
          >
            {visibleServiceLinks.map((item) => {
              const active = isLinkActive(item.href, item.exact);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 transition-all',
                    active
                      ? 'bg-brand-forest text-brand-cream shadow-xs font-semibold'
                      : 'text-brand-forest/85 hover:bg-white/80 hover:text-brand-forest hover:shadow-2xs',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-brand-ochre' : 'text-brand-earth',
                    )}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {/* Menú móvil */}
      {mobileOpen && (
        <div className="max-h-[82vh] overflow-y-auto border-t border-brand-forest/15 bg-brand-cream px-6 py-4 lg:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-brand-ink">
            {visibleServiceLinks.length > 0 && (
              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                  Servicios y Experiencias
                </p>
                {visibleServiceLinks.map((item) => {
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
                          ? 'bg-brand-forest font-semibold text-brand-cream'
                          : 'text-brand-ink/85 hover:bg-brand-sand/50',
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          active ? 'text-brand-ochre' : 'text-brand-earth',
                        )}
                      />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            )}

            <div className="space-y-1 border-t border-brand-forest/10 pt-3">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                Institucional
              </p>
              {INSTITUTIONAL_LINKS.map((item) => {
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
                    <Icon className="h-4 w-4 shrink-0 text-brand-forest/70" />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            <div className="mt-1 flex flex-col gap-2 border-t border-brand-forest/15 pt-3">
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
