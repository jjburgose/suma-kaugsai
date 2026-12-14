import { BadRequestException, Injectable } from '@nestjs/common';
import type { MemoryMediaKind } from '@suma-kaugsai/shared-types';

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const DANGEROUS_PATTERN = /<|>|javascript:|data:|vbscript:|onerror=|onload=/i;

export interface ValidatedMediaEmbed {
  sourceUrl: string;
  embedUrl: string;
  thumbnailUrl: string | null;
}

/**
 * Valida y normaliza estrictamente las URLs multimedia de Memorias
 * contra una lista blanca de dominios oficiales (prevención XSS).
 * Jamás acepta HTML o etiquetas <iframe> arbitrarias.
 */
@Injectable()
export class MediaEmbedValidatorService {
  validateAndNormalize(
    kind: MemoryMediaKind,
    rawUrl: string,
    rawThumbnailUrl?: string | null,
  ): ValidatedMediaEmbed {
    const trimmed = (rawUrl ?? '').trim();
    if (!trimmed || DANGEROUS_PATTERN.test(trimmed)) {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_URL',
        message: 'La URL multimedia contiene caracteres o esquemas no permitidos.',
      });
    }

    const safeThumb = rawThumbnailUrl?.trim() ? this.validateImageUrl(rawThumbnailUrl.trim()) : null;

    switch (kind) {
      case 'uploaded_image': {
        const cleanImg = this.validateImageUrl(trimmed);
        return { sourceUrl: cleanImg, embedUrl: cleanImg, thumbnailUrl: safeThumb ?? cleanImg };
      }
      case 'youtube_video':
        return this.validateYouTube(trimmed, safeThumb);
      case 'soundcloud_audio':
        return this.validateSoundCloud(trimmed, safeThumb);
      case 'flickr_embed':
        return this.validateFlickr(trimmed, safeThumb);
      default:
        throw new BadRequestException({
          code: 'UNSUPPORTED_MEDIA_KIND',
          message: `Tipo de medio no soportado: ${String(kind)}`,
        });
    }
  }

  private validateImageUrl(url: string): string {
    if (DANGEROUS_PATTERN.test(url)) {
      throw new BadRequestException({
        code: 'INVALID_IMAGE_URL',
        message: 'URL de imagen insegura o inválida.',
      });
    }
    if (url.startsWith('/api/media/') || url.startsWith('/uploads/') || url.startsWith('/images/')) {
      return url;
    }
    const parsed = this.parseHttpsUrl(url, 'La imagen debe usar una ruta local válida o HTTPS.');
    return parsed.toString();
  }

  private validateYouTube(rawUrl: string, safeThumb: string | null): ValidatedMediaEmbed {
    const parsed = this.parseHttpsUrl(rawUrl, 'Ingresa una URL HTTPS válida de YouTube.');
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'www.youtube-nocookie.com',
    ]);
    if (!allowedHosts.has(host)) {
      throw new BadRequestException({
        code: 'INVALID_YOUTUBE_HOST',
        message: 'Solo se permiten enlaces oficiales de YouTube (youtube.com o youtu.be).',
      });
    }

    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/').filter(Boolean)[1] ?? null;
    }

    if (!videoId || !YOUTUBE_ID_REGEX.test(videoId)) {
      throw new BadRequestException({
        code: 'INVALID_YOUTUBE_VIDEO_ID',
        message: 'No se pudo identificar un ID válido de video en la URL de YouTube.',
      });
    }

    return {
      sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      thumbnailUrl: safeThumb ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  }

  private validateSoundCloud(rawUrl: string, safeThumb: string | null): ValidatedMediaEmbed {
    const parsed = this.parseHttpsUrl(rawUrl, 'Ingresa una URL HTTPS válida de SoundCloud.');
    const host = parsed.hostname.toLowerCase();

    let canonicalTrackUrl: string;
    if (host === 'w.soundcloud.com' && parsed.pathname.startsWith('/player')) {
      const inner = parsed.searchParams.get('url');
      if (!inner) {
        throw new BadRequestException({
          code: 'INVALID_SOUNDCLOUD_URL',
          message: 'La URL del reproductor de SoundCloud no contiene una pista válida.',
        });
      }
      const innerParsed = this.parseHttpsUrl(inner, 'La pista de SoundCloud debe ser HTTPS.');
      const innerHost = innerParsed.hostname.toLowerCase();
      if (
        innerHost !== 'soundcloud.com' &&
        innerHost !== 'www.soundcloud.com' &&
        innerHost !== 'api.soundcloud.com'
      ) {
        throw new BadRequestException({
          code: 'INVALID_SOUNDCLOUD_HOST',
          message: 'Solo se permiten audios alojados en soundcloud.com.',
        });
      }
      canonicalTrackUrl = innerParsed.toString();
    } else if (
      host === 'soundcloud.com' ||
      host === 'www.soundcloud.com' ||
      host === 'm.soundcloud.com'
    ) {
      if (parsed.pathname.split('/').filter(Boolean).length < 2) {
        throw new BadRequestException({
          code: 'INVALID_SOUNDCLOUD_PATH',
          message: 'Ingresa el enlace completo de una pista o lista de reproducción de SoundCloud.',
        });
      }
      canonicalTrackUrl = `https://soundcloud.com${parsed.pathname}`;
    } else {
      throw new BadRequestException({
        code: 'INVALID_SOUNDCLOUD_HOST',
        message: 'Solo se permiten enlaces oficiales de SoundCloud (soundcloud.com).',
      });
    }

    const embedUrl = `https://w.soundcloud.com/player/?url=${encodeURIComponent(canonicalTrackUrl)}&color=%232d4a36&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=true`;
    return {
      sourceUrl: canonicalTrackUrl,
      embedUrl,
      thumbnailUrl: safeThumb,
    };
  }

  private validateFlickr(rawUrl: string, safeThumb: string | null): ValidatedMediaEmbed {
    const parsed = this.parseHttpsUrl(rawUrl, 'Ingresa una URL HTTPS válida de Flickr.');
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'flickr.com',
      'www.flickr.com',
      'flic.kr',
      'live.staticflickr.com',
    ]);
    if (!allowedHosts.has(host)) {
      throw new BadRequestException({
        code: 'INVALID_FLICKR_HOST',
        message: 'Solo se permiten fotografías o álbumes oficiales de Flickr.',
      });
    }

    // Imagen directa de CDN oficial de Flickr
    if (host === 'live.staticflickr.com') {
      const clean = parsed.toString();
      return {
        sourceUrl: clean,
        embedUrl: clean,
        thumbnailUrl: safeThumb ?? clean,
      };
    }

    // Álbum o foto en flickr.com/photos/... -> normalizar a reproductor embed oficial
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (
      (host === 'flickr.com' || host === 'www.flickr.com') &&
      cleanPath.startsWith('/photos/')
    ) {
      const embedPath = cleanPath.endsWith('/player') ? cleanPath : `${cleanPath}/player`;
      return {
        sourceUrl: `https://www.flickr.com${cleanPath.replace(/\/player$/, '')}`,
        embedUrl: `https://www.flickr.com${embedPath}`,
        thumbnailUrl: safeThumb,
      };
    }

    // Enlace corto flic.kr
    return {
      sourceUrl: parsed.toString(),
      embedUrl: parsed.toString(),
      thumbnailUrl: safeThumb,
    };
  }

  private parseHttpsUrl(raw: string, errorMessage: string): URL {
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new BadRequestException({ code: 'INVALID_URL_FORMAT', message: errorMessage });
    }
    if (parsed.protocol !== 'https:') {
      throw new BadRequestException({ code: 'HTTPS_REQUIRED', message: errorMessage });
    }
    return parsed;
  }
}
