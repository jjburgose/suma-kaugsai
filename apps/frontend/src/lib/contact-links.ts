export const SOCIAL_LINK_PLATFORMS = [
  { key: 'website', label: 'Página web', placeholder: 'https://mi-sitio.com' },
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/usuario o @usuario' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/pagina' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@usuario o @usuario' },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@canal' },
] as const;

export type SocialLinkKey = (typeof SOCIAL_LINK_PLATFORMS)[number]['key'];

/**
 * Construye un enlace seguro para abrir WhatsApp Web / App con mensaje opcional prellenado.
 * Si el número tiene 10 dígitos locales de Colombia (3XXXXXXXXX), antepone código 57.
 */
export function buildWhatsAppWebUrl(
  rawPhone?: string | null,
  message?: string,
): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.length === 10 && digits.startsWith('3')) {
    digits = `57${digits}`;
  }
  const params = new URLSearchParams({ phone: digits });
  if (message?.trim()) {
    params.set('text', message.trim());
  }
  return `https://api.whatsapp.com/send?${params.toString()}`;
}

/**
 * Normaliza un enlace web o @handle de red social garantizando protocolo http/https seguro.
 */
export function normalizeSocialUrl(key: string, rawValue?: string | null): string | null {
  const val = rawValue?.trim();
  if (!val) return null;

  if (/^https?:\/\//i.test(val)) {
    return val;
  }

  if (val.startsWith('@')) {
    const handle = val.slice(1).trim();
    if (!handle) return null;
    switch (key) {
      case 'instagram':
        return `https://instagram.com/${handle}`;
      case 'tiktok':
        return `https://tiktok.com/@${handle}`;
      case 'youtube':
        return `https://youtube.com/@${handle}`;
      case 'facebook':
        return `https://facebook.com/${handle}`;
      default:
        return null;
    }
  }

  // Si es un dominio sin protocolo (ej: www.misitio.com) y sin esquemas peligrosos
  if (!val.includes(':') && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val)) {
    return `https://${val}`;
  }

  return null;
}

export function cleanSocialLinksMap(
  links?: Record<string, string> | null,
): Record<string, string> {
  if (!links) return {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(links)) {
    const trimmed = val?.trim();
    if (trimmed) out[key] = trimmed;
  }
  return out;
}

export function getSocialPlatformLabel(key: string): string {
  const found = SOCIAL_LINK_PLATFORMS.find((p) => p.key === key);
  if (found) return found.label;
  return key.charAt(0).toUpperCase() + key.slice(1);
}
