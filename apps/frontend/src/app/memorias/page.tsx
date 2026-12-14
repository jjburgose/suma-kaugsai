'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Camera,
  Headphones,
  Loader2,
  MapPin,
  Music,
  Search,
  Video,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { memoriesApi } from '@/features/memories/services/memories-api';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

export default function MemoriesPage() {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'ceremonia' | 'evento_cultural'>('all');
  const [search, setSearch] = useState('');

  const overviewQuery = usePublicOverview();
  const pageSize =
    overviewQuery.data?.pagination?.memoriesPageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const memoriesQuery = useQuery({
    queryKey: ['public', 'memories', sourceFilter],
    queryFn: () =>
      memoriesApi.listPublic({
        sourceType: sourceFilter === 'all' ? undefined : sourceFilter,
      }),
    staleTime: 60_000,
  });

  const filtered = useMemo(() => {
    const list = memoriesQuery.data ?? [];
    const term = search
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!term) return list;
    return list.filter((m) =>
      [m.title, m.summary ?? '', m.storyContent, m.sourceTitle, m.sourceLocation ?? '']
        .join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(term),
    );
  }, [memoriesQuery.data, search]);

  const pagination = usePublicPageState(filtered, pageSize);

  useEffect(() => {
    pagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFilter, search, pageSize]);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="mb-8 max-w-3xl space-y-2">
          <Badge variant="ochre" className="uppercase tracking-wider">
            Archivo Vivo de Suma Kaugsai
          </Badge>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
            Memorias
          </h1>
          <p className="text-sm leading-relaxed text-brand-ink/75">
            Crónicas, fotografías, videos y cantos compartidos de las{' '}
            <strong>ceremonias y eventos culturales</strong> de Suma Kaugsai que cuentan con
            memorias publicadas.
          </p>
        </div>

        {/* Filtros */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-forest/15 bg-white/90 p-4 shadow-xs">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'Todas las Memorias'],
                ['ceremonia', 'De Ceremonias'],
                ['evento_cultural', 'De Eventos Culturales'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSourceFilter(key)}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                  sourceFilter === key
                    ? 'bg-brand-forest text-brand-cream'
                    : 'bg-brand-sand/50 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-forest/50" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar memoria, ceremonia o evento..."
              className="pl-9 pr-8"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-ink/40 hover:text-brand-forest"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {memoriesQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando memorias de Suma Kaugsai...
          </div>
        ) : pagination.paginatedItems.length === 0 ? (
          <Card className="border-dashed border-brand-forest/25 bg-white/80">
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <BookOpen className="h-10 w-10 text-brand-earth/70" />
              <p className="font-serif text-xl font-semibold text-brand-forest">
                Aún no hay memorias publicadas en esta vista
              </p>
              <p className="max-w-md text-sm text-brand-ink/70">
                Aquí aparecen únicamente las ceremonias y eventos culturales que ya cuentan con
                fotografías, videos, audios o crónicas publicadas por Suma Kaugsai.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {pagination.paginatedItems.map((m) => {
                const cover = resolveMediaUrl(m.coverImageUrl);
                const totalPhotos = m.mediaCounts.photos + m.mediaCounts.flickr;
                return (
                  <Card
                    key={m.id}
                    className="flex flex-col overflow-hidden border-brand-forest/15 bg-white transition-shadow hover:shadow-md"
                  >
                    <div className="relative h-48 w-full bg-brand-sand/50">
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cover} alt={m.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-brand-forest/40">
                          <BookOpen className="h-12 w-12" />
                        </div>
                      )}
                      <div className="absolute left-3 top-3">
                        <Badge variant={m.sourceType === 'ceremonia' ? 'earth' : 'ochre'}>
                          {m.sourceType === 'ceremonia' ? 'Ceremonia' : 'Evento Cultural'}
                        </Badge>
                      </div>
                    </div>

                    <CardHeader className="pb-2">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-brand-earth">
                        {m.sourceType === 'ceremonia' ? (
                          <Calendar className="h-3.5 w-3.5" />
                        ) : (
                          <Music className="h-3.5 w-3.5" />
                        )}
                        <span className="truncate">{m.sourceTitle}</span>
                      </p>
                      <CardTitle className="line-clamp-2 text-xl text-brand-forest">
                        {m.title}
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="flex-1 space-y-3 text-sm text-brand-ink/75">
                      <p className="line-clamp-3">{m.summary || m.storyContent}</p>
                      {m.sourceLocation && (
                        <p className="flex items-center gap-1.5 text-xs text-brand-ink/65">
                          <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                          {m.sourceLocation}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-brand-forest">
                        {totalPhotos > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-sand/50 px-2.5 py-0.5">
                            <Camera className="h-3 w-3" /> {totalPhotos} foto(s)
                          </span>
                        )}
                        {m.mediaCounts.videos > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-sand/50 px-2.5 py-0.5">
                            <Video className="h-3 w-3" /> {m.mediaCounts.videos} video(s)
                          </span>
                        )}
                        {m.mediaCounts.audios > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-sand/50 px-2.5 py-0.5">
                            <Headphones className="h-3 w-3" /> {m.mediaCounts.audios} audio(s)
                          </span>
                        )}
                      </div>
                    </CardContent>

                    <div className="border-t border-brand-forest/10 px-6 pb-5 pt-3">
                      <Button asChild size="sm" className="w-full">
                        <Link href={`/memorias/${m.slug}`} className="gap-1.5">
                          Explorar memoria
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="mt-8">
              <PublicPagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                itemLabel="memorias"
                onPageChange={pagination.setPage}
              />
            </div>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
