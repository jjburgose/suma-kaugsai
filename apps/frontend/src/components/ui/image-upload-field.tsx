'use client';

import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { resolveMediaUrl, uploadMediaImage, type MediaCategory } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

interface ImageUploadFieldProps {
  label: string;
  category: MediaCategory;
  value: string | null | undefined;
  onChange: (nextUrl: string) => void;
  shape?: 'circle' | 'landscape';
  helperText?: string;
}

export function ImageUploadField({
  label,
  category,
  value,
  onChange,
  shape = 'landscape',
  helperText = 'Formatos JPEG, PNG o WebP (máx. 5 MB).',
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = resolveMediaUrl(value);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded = await uploadMediaImage(file, category);
      onChange(uploaded.url);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Error al subir la imagen.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={
            shape === 'circle'
              ? 'flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-brand-forest/20 bg-brand-sand/50'
              : 'flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-brand-forest/20 bg-brand-sand/50'
          }
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={label}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus className="h-6 w-6 text-brand-forest/40" />
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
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
              {previewUrl ? 'Cambiar imagen' : 'Subir imagen'}
            </Button>

            {previewUrl && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onChange('')}
                className="text-red-700 hover:bg-red-50"
              >
                <Trash2 className="mr-1 h-4 w-4" />
                Quitar
              </Button>
            )}
          </div>
          <p className="text-xs text-brand-ink/60">{helperText}</p>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </div>
      </div>
    </div>
  );
}
