'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Camera,
  ExternalLink,
  Headphones,
  Loader2,
  MapPin,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { memoriesApi } from '@/features/memories/services/memories-api';
import { formatHumanDate } from '@/lib/date-format';
import { resolveMediaUrl } from '@/lib/media';

export default function MemoryDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';

  const memoryQuery = useQuery({
    queryKey: ['public', 'memories', 'detail', slug],
    queryFn: () => memoriesApi.getPublicBySlug(slug),
    enabled: Boolean(slug),
  });

  const m = memoryQuery.data;

  const uploadedPhotos = (m?.mediaItems ?? [])
    .filter((i) => i.kind === 'uploaded_image')
    .map((i) => resolveMediaUrl(i.embedUrl) ?? i.embedUrl)
    .filter(Boolean);

  const flickrItems = (m?.mediaItems ?? []).filter((i) => i.kind === 'flickr_embed');
  const youtubeItems = (m?.mediaItems ?? []).filter((i) => i.kind === 'youtube_video');
  const soundcloudItems = (m?.mediaItems ?? []).filter((i) => i.kind === 'soundcloud_audio');

  const sourceHref = m?.sourceSlug
    ? m.sourceType === 'ceremonia'
      ? `/ceremonias/${m.sourceSlug}`
      : `/eventos-culturales/${m.sourceSlug}`
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
        <div className="mb-6">
          <Link
            href="/memorias"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a Memorias
          </Link>
        </div>

        {memoryQuery.isLoading ? (
          <div className="flex items-center gap-2 py-16 text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando memoria...
          </div>
        ) : !m ? (
          <Alert variant="error">No encontramos esta memoria o aún no está publicada.</Alert>
        ) : (
          <article className="space-y-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={m.sourceType === 'ceremonia' ? 'earth' : 'ochre'}>
                  {m.sourceType === 'ceremonia'
                    ? 'Memoria de Ceremonia'
                    : 'Memoria de Evento Cultural'}
                </Badge>
                {m.eventDate && (
                  <span className="inline-flex items-center gap-1 text-xs text-brand-ink/70">
                    <Calendar className="h-3.5 w-3.5 text-brand-earth" />
                    {formatHumanDate(m.eventDate)}
                  </span>
                )}
                {m.sourceLocation && (
                  <span className="inline-flex items-center gap-1 text-xs text-brand-ink/70">
                    <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                    {m.sourceLocation}
                  </span>
                )}
              </div>

              <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
                {m.title}
              </h1>

              {m.summary && <p className="text-base text-brand-ink/80">{m.summary}</p>}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-forest/15 bg-white/90 px-4 py-3 text-xs">
                <span>
                  Encuentro vinculado:{' '}
                  <strong className="text-brand-forest">{m.sourceTitle}</strong>
                </span>
                {sourceHref && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={sourceHref} className="gap-1.5">
                      Ver ficha del encuentro
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            {m.coverImageUrl && (
              <div className="overflow-hidden rounded-2xl border border-brand-forest/15 bg-white shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(m.coverImageUrl) ?? m.coverImageUrl}
                  alt={m.title}
                  className="max-h-[460px] w-full object-cover"
                />
              </div>
            )}

            <Card>
              <CardContent className="whitespace-pre-line py-7 text-base leading-relaxed text-brand-ink/85">
                {m.storyContent}
              </CardContent>
            </Card>

            {/* Galería local con Lightbox */}
            {uploadedPhotos.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl text-brand-forest">
                    <Camera className="h-5 w-5 text-brand-earth" />
                    Galería Fotográfica ({uploadedPhotos.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ImageGalleryViewer images={uploadedPhotos} title={m.title} />
                </CardContent>
              </Card>
            )}

            {/* Fotos / Álbumes incrustados de Flickr */}
            {flickrItems.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl text-brand-forest">
                    <Camera className="h-5 w-5 text-brand-earth" />
                    Álbumes y Fotografías en Flickr ({flickrItems.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {flickrItems.map((item) => {
                    const isDirectStatic = item.embedUrl.includes('live.staticflickr.com');
                    return (
                      <div key={item.id} className="space-y-2">
                        {item.title && (
                          <p className="font-medium text-brand-forest">{item.title}</p>
                        )}
                        {isDirectStatic ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.embedUrl}
                            alt={item.title || m.title}
                            className="max-h-[540px] w-full rounded-xl object-contain bg-brand-sand/30"
                          />
                        ) : item.embedUrl.includes('/player') ? (
                          <div className="aspect-video w-full overflow-hidden rounded-xl border border-brand-forest/15 bg-black">
                            <iframe
                              src={item.embedUrl}
                              title={item.title || 'Galería Flickr'}
                              className="h-full w-full"
                              loading="lazy"
                              referrerPolicy="strict-origin-when-cross-origin"
                              allowFullScreen
                            />
                          </div>
                        ) : (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest underline"
                          >
                            Ver álbum en Flickr <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                        {item.caption && (
                          <p className="text-xs text-brand-ink/70">{item.caption}</p>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {/* Videos incrustados de YouTube */}
            {youtubeItems.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl text-brand-forest">
                    <Video className="h-5 w-5 text-brand-earth" />
                    Videos en YouTube ({youtubeItems.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-6 md:grid-cols-2">
                  {youtubeItems.map((item) => (
                    <div key={item.id} className="space-y-2">
                      <div className="aspect-video w-full overflow-hidden rounded-xl border border-brand-forest/15 bg-black">
                        <iframe
                          src={item.embedUrl}
                          title={item.title || 'Video YouTube'}
                          className="h-full w-full"
                          loading="lazy"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                      {item.title && (
                        <p className="text-sm font-semibold text-brand-forest">{item.title}</p>
                      )}
                      {item.caption && <p className="text-xs text-brand-ink/70">{item.caption}</p>}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Audios incrustados de SoundCloud */}
            {soundcloudItems.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl text-brand-forest">
                    <Headphones className="h-5 w-5 text-brand-earth" />
                    Cantos y Audios en SoundCloud ({soundcloudItems.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {soundcloudItems.map((item) => (
                    <div key={item.id} className="space-y-1.5">
                      {item.title && (
                        <p className="text-sm font-semibold text-brand-forest">{item.title}</p>
                      )}
                      <iframe
                        src={item.embedUrl}
                        title={item.title || 'Audio SoundCloud'}
                        className="h-44 w-full rounded-xl border border-brand-forest/15"
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allow="autoplay"
                      />
                      {item.caption && <p className="text-xs text-brand-ink/70">{item.caption}</p>}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </article>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
