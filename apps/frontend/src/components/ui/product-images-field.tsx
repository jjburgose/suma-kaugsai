'use client';

import { ImagePlus, Loader2, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { resolveMediaUrl, uploadMediaImage } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

export interface ProductImageDraft {
  url: string;
  altText?: string;
  sortOrder: number;
  isPrimary: boolean;
}

interface ProductImagesFieldProps {
  value: ProductImageDraft[];
  onChange: (next: ProductImageDraft[]) => void;
}

export function ProductImagesField({ value, onChange }: ProductImagesFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setError(null);
    setUploading(true);
    try {
      const nextList = [...value];
      for (const file of files) {
        const uploaded = await uploadMediaImage(file, 'products');
        nextList.push({
          url: uploaded.url,
          altText: file.name.replace(/\.[^.]+$/, ''),
          sortOrder: nextList.length,
          isPrimary: nextList.length === 0,
        });
      }
      onChange(nextList);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al subir una imagen.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function setPrimary(index: number) {
    onChange(
      value.map((img, idx) => ({
        ...img,
        isPrimary: idx === index,
      })),
    );
  }

  function removeAt(index: number) {
    const filtered = value.filter((_, idx) => idx !== index);
    if (filtered.length > 0 && !filtered.some((img) => img.isPrimary)) {
      filtered[0] = { ...filtered[0], isPrimary: true };
    }
    onChange(filtered.map((img, idx) => ({ ...img, sortOrder: idx })));
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <Label>Imágenes del producto ({value.length})</Label>
        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFilesChange}
            className="hidden"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="mr-1.5 h-4 w-4" />
            )}
            Agregar imágenes
          </Button>
        </div>
      </div>

      {error && <p className="text-xs text-red-700">{error}</p>}

      {value.length === 0 ? (
        <div className="rounded-lg border border-dashed border-brand-forest/25 bg-brand-sand/30 p-4 text-center text-xs text-brand-ink/60">
          Sube una o varias fotos del producto (JPEG, PNG o WebP, máx. 5 MB c/u). La imagen marcada
          con estrella será la portada en la tienda.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {value.map((img, idx) => {
            const src = resolveMediaUrl(img.url);
            return (
              <div
                key={`${img.url}-${idx}`}
                className="group relative overflow-hidden rounded-lg border border-brand-forest/20 bg-white"
              >
                <div className="h-24 w-full bg-brand-sand/40">
                  {src && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={src}
                      alt={img.altText || `Imagen ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="flex items-center justify-between bg-brand-cream/90 px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setPrimary(idx)}
                    title="Marcar como portada"
                    className={`flex items-center gap-1 text-[10px] font-medium ${
                      img.isPrimary ? 'text-brand-ochre' : 'text-brand-ink/55 hover:text-brand-forest'
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${img.isPrimary ? 'fill-current' : ''}`} />
                    {img.isPrimary ? 'Portada' : 'Usar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAt(idx)}
                    title="Eliminar imagen"
                    className="text-red-700 hover:text-red-900"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
