'use client';

import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface SearchableSelectOption {
  value: string;
  label: string;
  description?: string;
  keywords?: string;
  disabled?: boolean;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  /** Muestra el buscador automáticamente a partir de esta cantidad de opciones (default: 4) */
  searchThreshold?: number;
  alwaysShowSearch?: boolean;
  ariaLabel?: string;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'Selecciona una opción...',
  searchPlaceholder = 'Buscar...',
  emptyText = 'Sin coincidencias.',
  disabled = false,
  className,
  size = 'md',
  searchThreshold = 4,
  alwaysShowSearch = false,
  ariaLabel,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const showSearch = alwaysShowSearch || options.length >= searchThreshold;

  const filteredOptions = useMemo(() => {
    const term = normalizeSearch(query);
    if (!term) return options;
    return options.filter((opt) => {
      const haystack = normalizeSearch(
        `${opt.label} ${opt.description ?? ''} ${opt.keywords ?? ''}`,
      );
      return haystack.includes(term);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    setHighlightedIdx(0);
    if (showSearch) {
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open, showSearch]);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  function selectOption(opt: SearchableSelectOption) {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length,
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length,
      );
      return;
    }
    if (e.key === 'Enter' && filteredOptions[highlightedIdx]) {
      e.preventDefault();
      selectOption(filteredOptions[highlightedIdx]);
    }
  }

  return (
    <div ref={containerRef} className={cn('relative w-full', className)} onKeyDown={handleKeyDown}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-md border border-brand-forest/20 bg-white px-3 text-left transition-colors focus:border-brand-forest focus:outline-none focus:ring-2 focus:ring-brand-forest/20 disabled:cursor-not-allowed disabled:bg-brand-sand/30 disabled:opacity-70',
          size === 'sm' ? 'h-8 text-xs' : 'h-10 text-sm',
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-brand-ink/50')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-brand-ink/50 transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-lg border border-brand-forest/20 bg-white shadow-lg"
        >
          {showSearch && (
            <div className="flex items-center gap-1.5 border-b border-brand-forest/10 bg-brand-sand/25 px-2.5 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-brand-ink/45" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIdx(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs text-brand-ink outline-none placeholder:text-brand-ink/45"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="rounded p-0.5 text-brand-ink/50 hover:bg-brand-sand hover:text-brand-forest"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-brand-ink/55">{emptyText}</p>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => selectOption(opt)}
                    className={cn(
                      'flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors',
                      isHighlighted && 'bg-brand-sand/60',
                      isSelected && 'bg-brand-forest/10 font-semibold text-brand-forest',
                      opt.disabled && 'cursor-not-allowed opacity-45',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{opt.label}</span>
                      {opt.description && (
                        <span className="block truncate text-[11px] font-normal text-brand-ink/60">
                          {opt.description}
                        </span>
                      )}
                    </span>
                    {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-forest" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
