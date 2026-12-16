'use client';

import { PERMISSIONS, type PermissionCode } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  BedDouble,
  BookOpen,
  Boxes,
  Building2,
  Calendar,
  ChevronDown,
  ClipboardList,
  Contact,
  CreditCard,
  ExternalLink,
  FileText,
  Flame,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Music,
  Package,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { storesApi } from '@/features/stores/services/stores-api';
import { resolveMediaUrl } from '@/lib/media';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  permission?: PermissionCode;
  anyPermissions?: PermissionCode[];
}

interface NavGroup {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  items: NavItem[];
}

const DASHBOARD_ITEM: NavItem = {
  label: 'Dashboard',
  href: '/admin',
  icon: LayoutDashboard,
  permission: PERMISSIONS.DASHBOARD_ADMIN_READ,
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'ceremonias',
    label: 'Ceremonias y Guías',
    icon: Sparkles,
    items: [
      {
        label: 'Malocas',
        href: '/admin/malocas',
        icon: Home,
        anyPermissions: [PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED],
      },
      {
        label: 'Ceremonias',
        href: '/admin/ceremonias',
        icon: Calendar,
        anyPermissions: [PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED],
      },
      {
        label: 'Servicios',
        href: '/admin/ceremonias/servicios',
        icon: Sparkles,
        anyPermissions: [PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_CREATE],
      },
      {
        label: 'Reservas',
        href: '/admin/reservas',
        icon: ClipboardList,
        anyPermissions: [PERMISSIONS.RESERVATIONS_READ, PERMISSIONS.RESERVATIONS_READ_ASSIGNED],
      },
      {
        label: 'Taitas',
        href: '/admin/taitas',
        icon: HeartHandshake,
        permission: PERMISSIONS.TAITAS_READ,
      },
      {
        label: 'Panel del Taita',
        href: '/admin/panel-taita',
        icon: Flame,
        permission: PERMISSIONS.TAITAS_PANEL_ACCESS,
      },
      {
        label: 'Limpias Espirituales',
        href: '/admin/limpias-espirituales',
        icon: Sparkles,
        anyPermissions: [
          PERMISSIONS.CLEANSINGS_READ_ALL,
          PERMISSIONS.CLEANSINGS_MANAGE_ALL,
          PERMISSIONS.CLEANSINGS_SERVICES_MANAGE,
          PERMISSIONS.CLEANSINGS_READ_ASSIGNED,
        ],
      },
    ],
  },
  {
    id: 'cultura',
    label: 'Eventos y Memorias',
    icon: Music,
    items: [
      {
        label: 'Eventos Culturales',
        href: '/admin/eventos-culturales',
        icon: Music,
        anyPermissions: [
          PERMISSIONS.CULTURAL_EVENTS_READ,
          PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
          PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
        ],
      },
      {
        label: 'Memorias Suma Kaugsai',
        href: '/admin/memorias',
        icon: BookOpen,
        anyPermissions: [
          PERMISSIONS.MEMORIES_READ_ADMIN,
          PERMISSIONS.MEMORIES_CREATE,
          PERMISSIONS.MEMORIES_PUBLISH,
        ],
      },
    ],
  },
  {
    id: 'cabanas',
    label: 'Alojamiento y Cabañas',
    icon: BedDouble,
    items: [
      {
        label: 'Cabañas',
        href: '/admin/cabanas',
        icon: BedDouble,
        anyPermissions: [
          PERMISSIONS.CABINS_READ,
          PERMISSIONS.CABINS_READ_OWN,
          PERMISSIONS.CABINS_MANAGE_ALL,
        ],
      },
      {
        label: 'Reservas',
        href: '/admin/cabanas/reservas',
        icon: ClipboardList,
        anyPermissions: [
          PERMISSIONS.CABINS_READ,
          PERMISSIONS.CABINS_READ_OWN,
          PERMISSIONS.CABINS_BOOKINGS_READ_OWN,
          PERMISSIONS.CABINS_MANAGE_ALL,
        ],
      },
      {
        label: 'Entidades Anfitrionas',
        href: '/admin/cabanas/entidades',
        icon: Building2,
        anyPermissions: [
          PERMISSIONS.CABINS_HOSTS_MANAGE,
          PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
          PERMISSIONS.CABINS_HOSTS_UPDATE_OWN,
          PERMISSIONS.CABINS_READ_OWN,
        ],
      },
      {
        label: 'Servicios',
        href: '/admin/cabanas/servicios',
        icon: Sparkles,
        anyPermissions: [
          PERMISSIONS.CABINS_READ,
          PERMISSIONS.CABINS_READ_OWN,
          PERMISSIONS.CABINS_CREATE,
          PERMISSIONS.CABINS_MANAGE_ALL,
        ],
      },
    ],
  },
  {
    id: 'tienda',
    label: 'Tienda e Inventario',
    icon: Store,
    items: [
      {
        label: 'Tiendas y Locales',
        href: '/admin/tiendas',
        icon: Store,
        anyPermissions: [
          PERMISSIONS.STORES_MANAGE_ALL,
          PERMISSIONS.STORES_APPROVE,
          PERMISSIONS.STORES_READ_OWN,
        ],
      },
      {
        label: 'Productos',
        href: '/admin/productos',
        icon: Package,
        anyPermissions: [PERMISSIONS.PRODUCTS_READ, PERMISSIONS.PRODUCTS_READ_OWN],
      },
      {
        label: 'Inventario y Kardex',
        href: '/admin/inventario',
        icon: Boxes,
        anyPermissions: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_READ_OWN],
      },
      {
        label: 'Pedidos',
        href: '/admin/pedidos',
        icon: ShoppingBag,
        anyPermissions: [PERMISSIONS.ORDERS_READ, PERMISSIONS.ORDERS_READ_OWN_STORE],
      },
      {
        label: 'Proveedores y Compras',
        href: '/admin/proveedores',
        icon: Truck,
        anyPermissions: [PERMISSIONS.SUPPLIERS_READ, PERMISSIONS.PURCHASES_READ],
      },
    ],
  },
  {
    id: 'finanzas',
    label: 'Pagos y Finanzas',
    icon: Wallet,
    items: [
      {
        label: 'Pagos y Comprobantes',
        href: '/admin/pagos',
        icon: CreditCard,
        permission: PERMISSIONS.PAYMENTS_READ,
      },
      {
        label: 'Finanzas y Balances',
        href: '/admin/finanzas',
        icon: Wallet,
        anyPermissions: [
          PERMISSIONS.FINANCE_READ,
          PERMISSIONS.PARTNER_FINANCE_MANAGE,
          PERMISSIONS.PARTNER_FINANCE_READ_OWN,
        ],
      },
      {
        label: 'Facturación y Cuentas',
        href: '/admin/facturacion',
        icon: FileText,
        anyPermissions: [
          PERMISSIONS.BILLING_READ_OWN,
          PERMISSIONS.BILLING_MANAGE_OWN,
          PERMISSIONS.BILLING_READ_ALL,
          PERMISSIONS.BILLING_VERIFY,
        ],
      },
    ],
  },
  {
    id: 'comunidad',
    label: 'Comunidad y Sitio',
    icon: Contact,
    items: [
      {
        label: 'CRM Clientes',
        href: '/admin/crm',
        icon: Contact,
        permission: PERMISSIONS.CRM_READ,
      },
      {
        label: 'Reseñas y Calificaciones',
        href: '/admin/resenas',
        icon: Star,
        permission: PERMISSIONS.REVIEWS_MODERATE,
      },
      {
        label: 'Contenido y Contacto',
        href: '/admin/contenido',
        icon: FileText,
        permission: PERMISSIONS.CONTENT_MANAGE,
      },
    ],
  },
  {
    id: 'sistema',
    label: 'Sistema y Seguridad',
    icon: Shield,
    items: [
      {
        label: 'Usuarios',
        href: '/admin/usuarios',
        icon: Users,
        permission: PERMISSIONS.USERS_READ,
      },
      {
        label: 'Roles y Permisos',
        href: '/admin/roles',
        icon: Shield,
        permission: PERMISSIONS.ROLES_READ,
      },
      {
        label: 'Reportes y Auditoría',
        href: '/admin/auditoria',
        icon: BarChart3,
        anyPermissions: [
          PERMISSIONS.REPORTS_READ,
          PERMISSIONS.AUDIT_READ,
          PERMISSIONS.HEALTH_SCREENINGS_AUDIT_READ,
        ],
      },
      {
        label: 'Configuración',
        href: '/admin/configuracion',
        icon: Settings,
        permission: PERMISSIONS.SETTINGS_READ,
      },
    ],
  },
];

function findGroupIdForPath(pathname: string): string | null {
  for (const group of NAV_GROUPS) {
    if (group.items.some((item) => pathname.startsWith(item.href))) {
      return group.id;
    }
  }
  return null;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openGroupId, setOpenGroupId] = useState<string | null>(
    () => findGroupIdForPath(pathname) ?? 'ceremonias',
  );

  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const clearSession = useAuthStore((s) => s.clearSession);

  const activeStoreId = useAdminWorkspaceStore((s) => s.activeStoreId);
  const setActiveStoreId = useAdminWorkspaceStore((s) => s.setActiveStoreId);
  const activeCabinHostId = useAdminWorkspaceStore((s) => s.activeCabinHostId);
  const setActiveCabinHostId = useAdminWorkspaceStore((s) => s.setActiveCabinHostId);

  const canSeeStores = hasAnyPermission([
    PERMISSIONS.STORES_READ_OWN,
    PERMISSIONS.STORES_MANAGE_ALL,
    PERMISSIONS.STORES_APPROVE,
  ]);
  const canSeeCabinHosts = hasAnyPermission([
    PERMISSIONS.CABINS_READ_OWN,
    PERMISSIONS.CABINS_HOSTS_MANAGE,
    PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
  ]);

  const storesContextQuery = useQuery({
    queryKey: ['admin', 'stores'],
    queryFn: () => storesApi.listAdminStores(),
    enabled: Boolean(user) && canSeeStores,
    staleTime: 30_000,
  });

  const hostsContextQuery = useQuery({
    queryKey: ['admin', 'cabin-hosts'],
    queryFn: () => cabinsApi.listHosts(true),
    enabled: Boolean(user) && canSeeCabinHosts,
    staleTime: 30_000,
  });

  const workspaceStores = storesContextQuery.data ?? [];
  const workspaceCabinHosts = hostsContextQuery.data ?? [];
  const showWorkspaceBar = workspaceStores.length > 1 || workspaceCabinHosts.length > 1;

  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const logoUrl = resolveMediaUrl(overview?.logoUrl) ?? '/images/logo-icon.jpg';

  useEffect(() => {
    const matched = findGroupIdForPath(pathname);
    if (matched) {
      setOpenGroupId(matched);
    }
  }, [pathname]);

  function canSeeItem(item: NavItem): boolean {
    if (item.permission && !hasPermission(item.permission)) return false;
    if (item.anyPermissions && !hasAnyPermission(item.anyPermissions)) return false;
    return true;
  }

  const showDashboard = canSeeItem(DASHBOARD_ITEM);
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(canSeeItem),
  })).filter((group) => group.items.length > 0);

  async function handleLogout() {
    try {
      await authApi.logout();
    } finally {
      clearSession();
      router.push('/auth/login');
    }
  }

  function toggleGroup(groupId: string) {
    setOpenGroupId((prev) => (prev === groupId ? null : groupId));
  }

  const sidebarContent = (
    <div className="flex min-h-full flex-col bg-brand-forest text-brand-cream">
      <div className="flex items-center justify-between border-b border-brand-cream/15 px-5 py-4">
        <Link href="/admin" className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-brand-cream/25">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={siteName} className="h-full w-full object-cover" />
            ) : (
              <Leaf className="h-4 w-4 text-brand-ochre" />
            )}
          </span>
          <div>
            <p className="font-serif text-xl font-semibold leading-none">{siteName}</p>
            <p className="text-[10px] uppercase tracking-[0.2em] text-brand-sand/75">
              Panel Administrativo
            </p>
          </div>
        </Link>
        <button
          type="button"
          className="rounded-md p-1 text-brand-sand/80 hover:bg-brand-cream/10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Cerrar menú"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="space-y-1.5 px-3 py-4" aria-label="Menú administrativo">
        {showDashboard && (
          <Link
            href={DASHBOARD_ITEM.href}
            onClick={() => setSidebarOpen(false)}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              pathname === '/admin'
                ? 'bg-brand-ochre/20 text-white ring-1 ring-brand-ochre/40'
                : 'text-brand-sand/85 hover:bg-brand-cream/10 hover:text-white',
            )}
          >
            <LayoutDashboard className="h-4 w-4 text-brand-ochre" />
            {DASHBOARD_ITEM.label}
          </Link>
        )}

        <div className="my-2 border-t border-brand-cream/10" />

        {visibleGroups.map((group) => {
          const GroupIcon = group.icon;
          const isOpen = openGroupId === group.id;
          const hasActiveChild = group.items.some((item) => pathname.startsWith(item.href));

          return (
            <div
              key={group.id}
              className={cn(
                'rounded-lg transition-colors',
                isOpen ? 'bg-brand-cream/[0.06]' : 'bg-transparent',
              )}
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={isOpen}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.12em] transition-colors',
                  hasActiveChild
                    ? 'text-brand-ochre'
                    : isOpen
                      ? 'text-white'
                      : 'text-brand-sand/80 hover:bg-brand-cream/10 hover:text-white',
                )}
              >
                <span className="flex items-center gap-2">
                  <GroupIcon className="h-4 w-4 shrink-0" />
                  <span>{group.label}</span>
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 transition-transform duration-200',
                    isOpen ? 'rotate-180' : 'rotate-0',
                  )}
                />
              </button>

              {isOpen && (
                <div className="space-y-0.5 px-2 pb-2 pt-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const hasMoreSpecificSibling = group.items.some(
                      (other) =>
                        other.href !== item.href &&
                        other.href.startsWith(`${item.href}/`) &&
                        (pathname === other.href || pathname.startsWith(`${other.href}/`)),
                    );
                    const isActive =
                      !hasMoreSpecificSibling &&
                      (pathname === item.href || pathname.startsWith(`${item.href}/`));

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={cn(
                          'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-brand-cream/15 text-white shadow-sm'
                            : 'text-brand-sand/80 hover:bg-brand-cream/10 hover:text-white',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-brand-ochre' : 'text-brand-sand/70',
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="mt-2 border-t border-brand-cream/15 p-4">
        {user && (
          <div className="mb-3 rounded-lg bg-brand-cream/10 p-3">
            <p className="truncate text-sm font-medium text-white">
              {user.profile
                ? `${user.profile.firstName} ${user.profile.lastName}`
                : user.email}
            </p>
            <p className="truncate text-xs text-brand-sand/75">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {user.roles.map((r) => (
                <Badge
                  key={r.id}
                  className="border-brand-ochre/40 bg-brand-ochre/20 text-[10px] text-brand-cream"
                >
                  {r.code}
                </Badge>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="flex-1 justify-start text-brand-sand/90 hover:bg-brand-cream/10 hover:text-white"
          >
            <Link href="/">
              <ExternalLink className="mr-2 h-4 w-4" />
              Sitio público
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="text-brand-sand/90 hover:bg-brand-cream/10 hover:text-white"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-brand-cream">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto bg-brand-forest lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSidebarOpen(false);
          }}
        >
          <div className="h-full w-64 overflow-y-auto bg-brand-forest shadow-xl">
            {sidebarContent}
          </div>
          <div className="flex-1 bg-brand-ink/40" />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-brand-forest/15 bg-white/95 px-4 py-2.5 backdrop-blur-sm lg:px-8">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-2 text-brand-forest hover:bg-brand-sand lg:hidden"
              aria-label="Abrir navegación"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="font-serif text-lg font-semibold text-brand-forest lg:text-base">
              {siteName} · Panel de Gestión
            </p>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <Button asChild variant="ghost" size="sm" className="hidden text-xs sm:inline-flex">
              <Link href="/mi-cuenta">Mi Cuenta</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="text-brand-forest hover:bg-brand-sand hover:text-brand-earth"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {showWorkspaceBar && (
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-brand-forest/15 bg-white/90 px-4 py-2.5 text-xs shadow-sm">
              <span className="font-semibold uppercase tracking-wider text-brand-earth">
                Contexto multi-unidad:
              </span>
              {workspaceStores.length > 1 && (
                <div className="flex items-center gap-1.5 text-brand-forest">
                  <Store className="h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                  <span className="font-medium">Tienda:</span>
                  <div className="w-56">
                    <SearchableSelect
                      size="sm"
                      value={activeStoreId}
                      onChange={setActiveStoreId}
                      searchPlaceholder="Buscar tienda..."
                      options={[
                        { value: 'all', label: `Todas (${workspaceStores.length})` },
                        ...workspaceStores.map((s) => ({
                          value: s.id,
                          label: s.name,
                          description: s.city,
                        })),
                      ]}
                    />
                  </div>
                </div>
              )}
              {workspaceCabinHosts.length > 1 && (
                <div className="flex items-center gap-1.5 text-brand-forest">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-brand-moss" />
                  <span className="font-medium">Entidad cabañas:</span>
                  <div className="w-56">
                    <SearchableSelect
                      size="sm"
                      value={activeCabinHostId}
                      onChange={setActiveCabinHostId}
                      searchPlaceholder="Buscar entidad..."
                      options={[
                        { value: 'all', label: `Todas (${workspaceCabinHosts.length})` },
                        ...workspaceCabinHosts.map((h) => ({
                          value: h.id,
                          label: h.name,
                          description: h.city,
                        })),
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
