'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { type RefObject, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';

export function usePublicPageState<T>(
  items: T[],
  pageSize: number = DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
) {
  const safePageSize = Math.max(1, Math.round(pageSize || DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE));
  const [page, setPage] = useState(1);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * safePageSize;

  const paginatedItems = useMemo(
    () => items.slice(startIndex, startIndex + safePageSize),
    [items, startIndex, safePageSize],
  );

  return {
    page: safePage,
    setPage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex,
    paginatedItems,
  };
}

interface PublicPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  compact?: boolean;
  scrollTargetRef?: RefObject<HTMLElement | null>;
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function PublicPagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = 'elementos',
  compact = false,
  scrollTargetRef,
}: PublicPaginationProps) {
  if (totalItems <= 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = buildPageNumbers(safePage, safeTotalPages);

  function goToPage(nextPage: number) {
    const clamped = Math.min(Math.max(1, nextPage), safeTotalPages);
    if (clamped === safePage) return;
    onPageChange(clamped);
    if (scrollTargetRef?.current) {
      scrollTargetRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <nav
      aria-label={`Paginación de ${itemLabel}`}
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-brand-forest/10 text-xs text-brand-ink/70 ${
        compact ? 'mt-6 pt-4' : 'mt-8 pt-5'
      }`}
    >
      <p>
        Mostrando <strong className="text-brand-forest">{startItem}</strong>–
        <strong className="text-brand-forest">{endItem}</strong> de{' '}
        <strong className="text-brand-forest">{totalItems}</strong> {itemLabel}
        <span className="ml-2 text-brand-ink/50">
          · Página {safePage} de {safeTotalPages}
        </span>
      </p>

      <div className="flex items-center gap-1">
        {safeTotalPages > 2 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={safePage <= 1}
            onClick={() => goToPage(1)}
            aria-label="Primera página"
            className="h-8 w-8 p-0"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={safePage <= 1}
          onClick={() => goToPage(safePage - 1)}
          aria-label="Página anterior"
          className="h-8 gap-1 px-2.5 text-xs"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Anterior</span>
        </Button>

        {pageNumbers.map((item, idx) =>
          item === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 text-brand-ink/45">
              …
            </span>
          ) : (
            <Button
              key={item}
              type="button"
              size="sm"
              variant={item === safePage ? 'default' : 'outline'}
              onClick={() => goToPage(item)}
              aria-current={item === safePage ? 'page' : undefined}
              className="h-8 min-w-[2rem] px-2 text-xs"
            >
              {item}
            </Button>
          ),
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={safePage >= safeTotalPages}
          onClick={() => goToPage(safePage + 1)}
          aria-label="Página siguiente"
          className="h-8 gap-1 px-2.5 text-xs"
        >
          <span className="hidden sm:inline">Siguiente</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>

        {safeTotalPages > 2 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={safePage >= safeTotalPages}
            onClick={() => goToPage(safeTotalPages)}
            aria-label="Última página"
            className="h-8 w-8 p-0"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </nav>
  );
}
