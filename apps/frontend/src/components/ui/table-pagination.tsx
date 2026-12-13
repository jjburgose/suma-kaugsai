'use client';

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { type ExportEntityScope, useCanExportExcel } from '@/hooks/use-table-tools';
import { downloadExcelFile, type ExcelColumn } from '@/lib/excel-export';

interface TableExportButtonProps<T> {
  fileName: string;
  sheetName: string;
  columns: Array<ExcelColumn<T>>;
  /** Filas ya cargadas o función asíncrona para traer todos los registros filtrados */
  rows?: T[];
  fetchRows?: () => Promise<T[]>;
  entityScope?: ExportEntityScope;
  label?: string;
  disabled?: boolean;
}

export function TableExportButton<T>({
  fileName,
  sheetName,
  columns,
  rows,
  fetchRows,
  entityScope = 'any',
  label = 'Exportar Excel',
  disabled = false,
}: TableExportButtonProps<T>) {
  const canExport = useCanExportExcel(entityScope);
  const [exporting, setExporting] = useState(false);

  if (!canExport) return null;

  async function handleExport() {
    try {
      setExporting(true);
      const data = fetchRows ? await fetchRows() : (rows ?? []);
      downloadExcelFile({
        fileName,
        sheetName,
        columns,
        rows: data,
      });
    } finally {
      setExporting(false);
    }
  }

  const isEmpty = !fetchRows && (!rows || rows.length === 0);

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={disabled || exporting || isEmpty}
      onClick={() => void handleExport()}
      className="gap-1.5 border-emerald-700/30 text-emerald-800 hover:bg-emerald-50 hover:text-emerald-900"
    >
      {exporting ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <FileSpreadsheet className="h-4 w-4" />
      )}
      {exporting ? 'Exportando...' : label}
    </Button>
  );
}

interface TablePaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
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

export function TablePagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemLabel = 'registros',
}: TablePaginationProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = buildPageNumbers(safePage, safeTotalPages);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-brand-forest/10 pt-4 text-xs text-brand-ink/70">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Mostrando <strong className="text-brand-forest">{startItem}</strong>–
          <strong className="text-brand-forest">{endItem}</strong> de{' '}
          <strong className="text-brand-forest">{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span>Filas:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 rounded-md border border-brand-forest/20 bg-white px-2 text-xs text-brand-forest"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          aria-label="Primera página"
          className="h-8 w-8 p-0"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Página anterior"
          className="h-8 w-8 p-0"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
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
              onClick={() => onPageChange(item)}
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
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Página siguiente"
          className="h-8 w-8 p-0"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safeTotalPages)}
          aria-label="Última página"
          className="h-8 w-8 p-0"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
