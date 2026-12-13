'use client';

import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export interface GalleryImageItem {
  src: string;
  alt?: string;
}

interface ImageGalleryViewerProps {
  images: Array<string | GalleryImageItem>;
  title?: string;
  className?: string;
  thumbnailHeightClassName?: string;
}

export function ImageGalleryViewer({
  images,
  title = 'Galería fotográfica',
  className,
  thumbnailHeightClassName = 'h-36 sm:h-40',
}: ImageGalleryViewerProps) {
  const normalizedImages: GalleryImageItem[] = images
    .map((item, idx) =>
      typeof item === 'string'
        ? { src: item, alt: `${title} — foto ${idx + 1}` }
        : { src: item.src, alt: item.alt || `${title} — foto ${idx + 1}` },
    )
    .filter((item) => Boolean(item.src));

  const stripRef = useRef<HTMLDivElement | null>(null);
  const lightboxThumbsRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [actualSize, setActualSize] = useState(false);

  const total = normalizedImages.length;

  const updateScrollState = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = stripRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => updateScrollState());
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateScrollState, total]);

  const scrollStrip = (direction: 'prev' | 'next') => {
    const el = stripRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.8));
    el.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: 'smooth',
    });
  };

  const openLightbox = (index: number) => {
    setActualSize(false);
    setActiveIndex(index);
  };

  const closeLightbox = useCallback(() => {
    setActiveIndex(null);
    setActualSize(false);
  }, []);

  const showPrev = useCallback(() => {
    setActualSize(false);
    setActiveIndex((prev) => {
      if (prev === null || total <= 1) return prev;
      return (prev - 1 + total) % total;
    });
  }, [total]);

  const showNext = useCallback(() => {
    setActualSize(false);
    setActiveIndex((prev) => {
      if (prev === null || total <= 1) return prev;
      return (prev + 1) % total;
    });
  }, [total]);

  // Navegación por teclado y bloqueo de scroll del fondo mientras el lightbox está abierto
  useEffect(() => {
    if (activeIndex === null) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLightbox();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        showPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        showNext();
      } else if (e.key === '+' || e.key === '=' || e.key.toLowerCase() === 'z') {
        setActualSize((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeIndex, closeLightbox, showPrev, showNext]);

  // Centrar la miniatura activa en la tira inferior del lightbox
  useEffect(() => {
    if (activeIndex === null) return;
    const container = lightboxThumbsRef.current;
    if (!container) return;
    const activeThumb = container.children[activeIndex] as HTMLElement | undefined;
    activeThumb?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIndex]);

  if (total === 0) return null;

  const currentImage = activeIndex !== null ? normalizedImages[activeIndex] : null;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="group/gallery relative">
        {/* Tira horizontal de imágenes */}
        <div
          ref={stripRef}
          onScroll={updateScrollState}
          className="flex flex-nowrap gap-3 overflow-x-auto scroll-smooth snap-x snap-mandatory py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {normalizedImages.map((img, index) => (
            <button
              key={`${img.src}-${index}`}
              type="button"
              onClick={() => openLightbox(index)}
              aria-label={`Ampliar imagen ${index + 1} de ${total}`}
              className={cn(
                'group relative shrink-0 snap-start overflow-hidden rounded-xl border border-brand-forest/15 bg-brand-sand/30 text-left shadow-sm transition-all hover:border-brand-forest/35 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest',
                total === 1
                  ? 'w-full sm:w-2/3'
                  : total === 2
                    ? 'w-[78%] sm:w-[calc((100%-0.75rem)/2)]'
                    : 'w-[76%] sm:w-[calc((100%-1.5rem)/3)]',
                thumbnailHeightClassName,
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.src}
                alt={img.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
              <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-brand-ink/75 px-2.5 py-1 text-[11px] font-medium text-brand-cream opacity-0 shadow-sm backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
                <Maximize2 className="h-3 w-3" />
                Ampliar
              </span>
            </button>
          ))}
        </div>

        {/* Flecha izquierda */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollStrip('prev')}
            aria-label="Desplazar imágenes hacia la izquierda"
            className="absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-brand-forest/15 bg-white/95 text-brand-forest shadow-md backdrop-blur-sm transition-all hover:scale-105 hover:bg-brand-forest hover:text-brand-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {/* Flecha derecha */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollStrip('next')}
            aria-label="Desplazar imágenes hacia la derecha"
            className="absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-brand-forest/15 bg-white/95 text-brand-forest shadow-md backdrop-blur-sm transition-all hover:scale-105 hover:bg-brand-forest hover:text-brand-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-brand-ink/60">
        <span>
          {total} {total === 1 ? 'fotografía' : 'fotografías'} · Haz clic en cualquier imagen para
          verla en tamaño real
        </span>
        {(canScrollLeft || canScrollRight) && (
          <span className="hidden items-center gap-1 sm:inline-flex">
            <button
              type="button"
              onClick={() => scrollStrip('prev')}
              disabled={!canScrollLeft}
              aria-label="Anterior en la fila"
              className="rounded-md border border-brand-forest/15 bg-white p-1 text-brand-forest transition-colors hover:bg-brand-sand/50 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollStrip('next')}
              disabled={!canScrollRight}
              aria-label="Siguiente en la fila"
              className="rounded-md border border-brand-forest/15 bg-white p-1 text-brand-forest transition-colors hover:bg-brand-sand/50 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </span>
        )}
      </div>

      {/* Lightbox modal en pantalla completa */}
      {currentImage &&
        activeIndex !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Visor de imágenes: ${title}`}
            className="fixed inset-0 z-50 flex flex-col bg-black/90 text-brand-cream backdrop-blur-md"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeLightbox();
            }}
          >
            {/* Barra superior */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/40 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <p className="truncate font-serif text-base font-semibold text-brand-cream sm:text-lg">
                  {title}
                </p>
                <p className="text-xs text-brand-cream/65">
                  Imagen {activeIndex + 1} de {total} ·{' '}
                  {actualSize ? 'Tamaño real (1:1)' : 'Ajustada a pantalla'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setActualSize((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-brand-cream transition-colors hover:bg-white/20"
                  title={actualSize ? 'Ajustar a pantalla' : 'Ver en tamaño real'}
                >
                  {actualSize ? (
                    <>
                      <ZoomOut className="h-4 w-4" />
                      <span className="hidden sm:inline">Ajustar</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="h-4 w-4" />
                      <span className="hidden sm:inline">Tamaño real</span>
                    </>
                  )}
                </button>

                <a
                  href={currentImage.src}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-brand-cream transition-colors hover:bg-white/20"
                  title="Abrir imagen original en nueva pestaña"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span className="hidden md:inline">Original</span>
                </a>

                <button
                  type="button"
                  onClick={closeLightbox}
                  aria-label="Cerrar visor"
                  className="rounded-lg border border-white/15 bg-white/10 p-1.5 text-brand-cream transition-colors hover:bg-white/25"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Escenario principal */}
            <div
              className={cn(
                'relative flex-1',
                actualSize
                  ? 'overflow-auto p-4 sm:p-8'
                  : 'flex items-center justify-center overflow-hidden p-4 sm:p-8',
              )}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeLightbox();
              }}
              onTouchStart={(e) => {
                if (actualSize) return;
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (actualSize || touchStartXRef.current === null) return;
                const endX = e.changedTouches[0]?.clientX;
                if (typeof endX === 'number') {
                  const diff = endX - touchStartXRef.current;
                  if (Math.abs(diff) > 45) {
                    if (diff < 0) showNext();
                    else showPrev();
                  }
                }
                touchStartXRef.current = null;
              }}
            >
              {total > 1 && (
                <>
                  <button
                    type="button"
                    onClick={showPrev}
                    aria-label="Imagen anterior"
                    className="fixed left-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg backdrop-blur-sm transition-all hover:scale-105 hover:bg-white/20 sm:left-6"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={showNext}
                    aria-label="Imagen siguiente"
                    className="fixed right-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg backdrop-blur-sm transition-all hover:scale-105 hover:bg-white/20 sm:right-6"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}

              <div
                className={cn(
                  actualSize
                    ? 'mx-auto flex min-h-full w-fit items-center justify-center'
                    : 'flex max-h-full max-w-full items-center justify-center',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentImage.src}
                  alt={currentImage.alt}
                  onClick={() => setActualSize((v) => !v)}
                  title={
                    actualSize
                      ? 'Haz clic para ajustar a la pantalla'
                      : 'Haz clic para ver en tamaño real (1:1)'
                  }
                  className={cn(
                    'select-none rounded-lg shadow-2xl transition-all',
                    actualSize
                      ? 'h-auto w-auto max-w-none cursor-zoom-out'
                      : 'max-h-[74dvh] max-w-[90vw] cursor-zoom-in object-contain sm:max-w-[82vw]',
                  )}
                />
              </div>
            </div>

            {/* Tira de miniaturas inferior */}
            {total > 1 && (
              <div className="border-t border-white/10 bg-black/50 px-4 py-3">
                <div
                  ref={lightboxThumbsRef}
                  className="mx-auto flex max-w-3xl flex-nowrap items-center justify-start gap-2 overflow-x-auto sm:justify-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {normalizedImages.map((img, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`thumb-${img.src}-${idx}`}
                        type="button"
                        onClick={() => {
                          setActualSize(false);
                          setActiveIndex(idx);
                        }}
                        aria-label={`Ver imagen ${idx + 1}`}
                        aria-current={isActive ? 'true' : undefined}
                        className={cn(
                          'h-12 w-16 shrink-0 overflow-hidden rounded-md border transition-all',
                          isActive
                            ? 'scale-105 border-brand-gold opacity-100 ring-2 ring-brand-gold'
                            : 'border-white/15 opacity-55 hover:opacity-90',
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.src}
                          alt={img.alt}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
