'use client';

import { Plus, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CeremonyGuidancePresetItem } from '@/features/ceremonies/utils/ceremony-guidance';

interface CeremonyGuidanceFieldProps {
  label: string;
  helperText?: string;
  placeholder: string;
  items: string[];
  presets: CeremonyGuidancePresetItem[];
  onChange: (nextItems: string[]) => void;
}

export function CeremonyGuidanceField({
  label,
  helperText,
  placeholder,
  items,
  presets,
  onChange,
}: CeremonyGuidanceFieldProps) {
  const [customDraft, setCustomDraft] = useState('');

  const selectedNormalized = new Set(items.map((text) => text.trim().toLowerCase()));
  const availablePresets = presets.filter(
    (preset) => !selectedNormalized.has(preset.text.trim().toLowerCase()),
  );
  const missingDefaults = presets.filter(
    (preset) => preset.isDefault && !selectedNormalized.has(preset.text.trim().toLowerCase()),
  );

  function addText(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (selectedNormalized.has(trimmed.toLowerCase())) return;
    onChange([...items, trimmed]);
  }

  function addCustom() {
    if (!customDraft.trim()) return;
    addText(customDraft);
    setCustomDraft('');
  }

  function loadDefaults() {
    if (missingDefaults.length === 0) return;
    onChange([...items, ...missingDefaults.map((p) => p.text)]);
  }

  function updateItem(index: number, nextValue: string) {
    onChange(items.map((item, idx) => (idx === index ? nextValue : item)));
  }

  function removeItem(index: number) {
    onChange(items.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-2 rounded-lg border border-brand-forest/15 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-brand-forest">
            {label}{' '}
            <span className="font-normal text-brand-ink/55">({items.length})</span>
          </Label>
          {helperText && <p className="text-[11px] text-brand-ink/60">{helperText}</p>}
        </div>
        {missingDefaults.length > 0 && (
          <button
            type="button"
            onClick={loadDefaults}
            className="inline-flex items-center gap-1 rounded-md border border-brand-forest/20 bg-brand-sand/40 px-2 py-1 text-[11px] font-medium text-brand-forest transition-colors hover:bg-brand-sand"
          >
            <RotateCcw className="h-3 w-3" />
            Cargar predeterminados ({missingDefaults.length})
          </button>
        )}
      </div>

      {/* Ítems activos en esta ceremonia */}
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-brand-forest/15 bg-brand-sand/20 px-3 py-2 text-xs text-brand-ink/60">
          Sin ítems seleccionados para esta ceremonia. Puedes elegir del catálogo global o agregar
          uno propio.
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.map((item, index) => (
            <div
              key={`item-${index}`}
              className="flex items-center gap-1.5 rounded-md border border-brand-forest/15 bg-brand-cream/40 px-2 py-1"
            >
              <span className="text-xs font-bold text-brand-earth">•</span>
              <input
                type="text"
                value={item}
                onChange={(e) => updateItem(index, e.target.value)}
                aria-label={`${label} ítem ${index + 1}`}
                className="min-w-0 flex-1 bg-transparent px-1 py-0.5 text-xs text-brand-ink focus:rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-brand-forest/40"
              />
              <button
                type="button"
                onClick={() => removeItem(index)}
                aria-label="Quitar ítem de esta ceremonia"
                title="Quitar de esta ceremonia"
                className="shrink-0 rounded p-1 text-brand-ink/55 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Opciones rápidas del catálogo global que no están agregadas todavía */}
      {availablePresets.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-medium text-brand-ink/60">
            Agregar desde configuración global:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {availablePresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => addText(preset.text)}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand-forest/20 bg-brand-sand/30 px-2.5 py-1 text-left text-[11px] text-brand-forest transition-colors hover:border-brand-forest/40 hover:bg-brand-sand/70"
                title={preset.text}
              >
                <Plus className="h-3 w-3 shrink-0 text-brand-earth" />
                <span className="truncate">{preset.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Agregar punto personalizado solo para esta ceremonia */}
      <div className="flex items-center gap-2 pt-1">
        <Input
          value={customDraft}
          onChange={(e) => setCustomDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder={placeholder}
          className="h-8 flex-1 text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!customDraft.trim()}
          onClick={addCustom}
          className="h-8 px-2.5 text-xs"
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Agregar
        </Button>
      </div>
    </div>
  );
}
