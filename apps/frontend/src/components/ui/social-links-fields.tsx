'use client';

import { ExternalLink, Globe, Share2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getSocialPlatformLabel,
  normalizeSocialUrl,
  SOCIAL_LINK_PLATFORMS,
} from '@/lib/contact-links';

interface SocialLinksFieldsProps {
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  title?: string;
  helperText?: string;
  compact?: boolean;
}

export function SocialLinksFields({
  value,
  onChange,
  title = 'Sitio web y redes sociales (opcional)',
  helperText = 'Estos enlaces ayudan a verificar tu identidad cultural. Su visibilidad pública se controla desde la administración de Suma Kaugsai.',
  compact = false,
}: SocialLinksFieldsProps) {
  function handleFieldChange(key: string, nextVal: string) {
    onChange({
      ...value,
      [key]: nextVal,
    });
  }

  return (
    <div className="space-y-2.5 rounded-lg border border-brand-forest/15 bg-brand-sand/20 p-3">
      <div>
        <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-forest">
          <Globe className="h-3.5 w-3.5 text-brand-earth" />
          {title}
        </p>
        {helperText && <p className="mt-0.5 text-[11px] text-brand-ink/65">{helperText}</p>}
      </div>
      <div className={`grid gap-2.5 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
        {SOCIAL_LINK_PLATFORMS.map((platform) => (
          <div
            key={platform.key}
            className={platform.key === 'website' ? 'space-y-1 sm:col-span-2' : 'space-y-1'}
          >
            <Label className="text-xs">{platform.label}</Label>
            <Input
              value={value[platform.key] ?? ''}
              onChange={(e) => handleFieldChange(platform.key, e.target.value)}
              placeholder={platform.placeholder}
              className="h-9 text-xs"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

interface SocialLinksBadgesProps {
  links?: Record<string, string> | null;
  emptyText?: string;
}

export function SocialLinksBadges({ links, emptyText }: SocialLinksBadgesProps) {
  const entries = Object.entries(links ?? {})
    .map(([key, raw]) => ({
      key,
      label: getSocialPlatformLabel(key),
      href: normalizeSocialUrl(key, raw),
      raw,
    }))
    .filter((item): item is { key: string; label: string; href: string; raw: string } =>
      Boolean(item.href),
    );

  if (entries.length === 0) {
    return emptyText ? <p className="text-[11px] text-brand-ink/55">{emptyText}</p> : null;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((item) => (
        <a
          key={item.key}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-brand-forest/20 bg-white px-2.5 py-1 text-[11px] font-medium text-brand-forest transition-colors hover:bg-brand-forest hover:text-white"
        >
          {item.key === 'website' ? (
            <Globe className="h-3 w-3" />
          ) : (
            <Share2 className="h-3 w-3" />
          )}
          {item.label}
          <ExternalLink className="h-2.5 w-2.5 opacity-70" />
        </a>
      ))}
    </div>
  );
}
