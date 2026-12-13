import type { CeremonyItem } from '@suma-kaugsai/shared-types';
import { resolveMediaUrl } from '@/lib/media';

/**
 * Resuelve la URL de portada para una ceremonia:
 * 1. Usa la imagen cargada durante la configuración de la ceremonia (`coverImageUrl`).
 * 2. Si la ceremonia no tiene imagen propia, toma por defecto la portada de la Maloca vinculada
 *    (o la primera fotografía disponible de la galería de la Maloca).
 */
export function resolveCeremonyImageUrl(
  ceremony: Pick<CeremonyItem, 'coverImageUrl' | 'maloca'>,
): string | null {
  const ceremonyCover = resolveMediaUrl(ceremony.coverImageUrl);
  if (ceremonyCover) return ceremonyCover;

  const malocaCover = resolveMediaUrl(ceremony.maloca?.coverImageUrl);
  if (malocaCover) return malocaCover;

  const malocaGalleryFirst = ceremony.maloca?.galleryUrls
    ?.map((url) => resolveMediaUrl(url))
    .find((url): url is string => Boolean(url));

  return malocaGalleryFirst ?? null;
}
