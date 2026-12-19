import type { GlobalTariffConfig, StoreVisibilityFlags } from '@suma-kaugsai/shared-types';
import type { PrismaService } from '../prisma/prisma.service';

export const GLOBAL_STORE_VISIBILITY_KEYS = [
  'marketplace.store_default_show_brand_publicly',
  'marketplace.store_default_show_contact_publicly',
  'marketplace.store_default_show_address_publicly',
  'marketplace.store_default_show_social_links_publicly',
] as const;

export const EMPTY_STORE_VISIBILITY: StoreVisibilityFlags = {
  showBrandPublicly: false,
  showContactPublicly: false,
  showAddressPublicly: false,
  showSocialLinksPublicly: false,
};

export function extractGlobalStoreVisibility(
  tariffs?: GlobalTariffConfig | null,
): StoreVisibilityFlags {
  const perms = tariffs?.storeDefaultPermissions;
  if (!perms) {
    return { ...EMPTY_STORE_VISIBILITY };
  }
  return {
    showBrandPublicly: Boolean(perms.showBrandPublicly),
    showContactPublicly: Boolean(perms.showContactPublicly),
    showAddressPublicly: Boolean(perms.showAddressPublicly),
    showSocialLinksPublicly: Boolean(perms.showSocialLinksPublicly),
  };
}

export function mergeEffectiveStoreVisibility(
  globalFlags: StoreVisibilityFlags,
  store?: {
    showBrandPublicly?: boolean | null;
    showContactPublicly?: boolean | null;
    showAddressPublicly?: boolean | null;
    showSocialLinksPublicly?: boolean | null;
  } | null,
): StoreVisibilityFlags {
  return {
    showBrandPublicly: Boolean(globalFlags.showBrandPublicly || store?.showBrandPublicly),
    showContactPublicly: Boolean(globalFlags.showContactPublicly || store?.showContactPublicly),
    showAddressPublicly: Boolean(globalFlags.showAddressPublicly || store?.showAddressPublicly),
    showSocialLinksPublicly: Boolean(
      globalFlags.showSocialLinksPublicly || store?.showSocialLinksPublicly,
    ),
  };
}

const CACHE_TTL_MS = 5_000;
let cachedFlags: StoreVisibilityFlags | null = null;
let cachedExpiresAt = 0;

export function invalidateGlobalStoreVisibilityCache(): void {
  cachedFlags = null;
  cachedExpiresAt = 0;
}

function parseSettingBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  return false;
}

export async function readGlobalStoreVisibility(
  prisma: Pick<PrismaService, 'setting'> | { setting?: { findMany?: PrismaService['setting']['findMany'] } },
  options?: { skipCache?: boolean },
): Promise<StoreVisibilityFlags> {
  const now = Date.now();
  if (!options?.skipCache && cachedFlags && now < cachedExpiresAt) {
    return cachedFlags;
  }

  try {
    if (!prisma.setting?.findMany) {
      return { ...EMPTY_STORE_VISIBILITY };
    }
    const rows = await prisma.setting.findMany({
      where: { key: { in: [...GLOBAL_STORE_VISIBILITY_KEYS] } },
      select: { key: true, value: true },
    });
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const resolved: StoreVisibilityFlags = {
      showBrandPublicly: parseSettingBool(map['marketplace.store_default_show_brand_publicly']),
      showContactPublicly: parseSettingBool(map['marketplace.store_default_show_contact_publicly']),
      showAddressPublicly: parseSettingBool(map['marketplace.store_default_show_address_publicly']),
      showSocialLinksPublicly: parseSettingBool(
        map['marketplace.store_default_show_social_links_publicly'],
      ),
    };
    cachedFlags = resolved;
    cachedExpiresAt = now + CACHE_TTL_MS;
    return resolved;
  } catch {
    return { ...EMPTY_STORE_VISIBILITY };
  }
}
