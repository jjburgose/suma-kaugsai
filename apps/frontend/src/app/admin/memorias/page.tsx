'use client';

import {
  PERMISSIONS,
  type MemoryItem,
  type MemoryMediaKind,
  type MemorySourceType,
  type MemoryStatus,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Camera,
  Edit3,
  Headphones,
  Loader2,
  Plus,
  QrCode,
  Trash2,
  Video,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { QrShareModal } from '@/components/ui/qr-code-card';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { memoriesApi } from '@/features/memories/services/memories-api';
import { uploadMediaImage } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

interface MediaDraftItem {
  kind: MemoryMediaKind;
  title: string;
  caption: string;
  sourceUrl: string;
}

function AdminMemoriesContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.MEMORIES_CREATE);
  const canPublish = hasPermission(PERMISSIONS.MEMORIES_PUBLISH);
  const canDelete = hasPermission(PERMISSIONS.MEMORIES_DELETE);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'relato' | 'portada' | 'multimedia'>('relato');
  const [editing, setEditing] = useState<MemoryItem | null>(null);
  const [qrMemory, setQrMemory] = useState<MemoryItem | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [form, setForm] = useState({
    sourceType: 'ceremonia' as MemorySourceType,
    ceremonyId: '',
    culturalEventId: '',
    title: '',
    summary: '',
    storyContent: '',
    eventDate: '',
    coverImageUrl: '',
    status: 'borrador' as MemoryStatus,
    isFeatured: false,
  });
  const [mediaItems, setMediaItems] = useState<MediaDraftItem[]>([]);
  const [newEmbedKind, setNewEmbedKind] = useState<Exclude<MemoryMediaKind, 'uploaded_image'>>(
    'youtube_video',
  );
  const [newEmbedUrl, setNewEmbedUrl] = useState('');
  const [newEmbedTitle, setNewEmbedTitle] = useState('');

  const memoriesQuery = useQuery({
    queryKey: ['admin', 'memories'],
    queryFn: () => memoriesApi.listAdmin(),
  });

  const sourcesQuery = useQuery({
    queryKey: ['admin', 'memories', 'sources'],
    queryFn: () => memoriesApi.listLinkableSources(),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const normalizedMedia = mediaItems.map((m, idx) => ({
        kind: m.kind,
        title: m.title,
        caption: m.caption,
        sourceUrl: m.sourceUrl,
        sortOrder: idx,
      }));
      if (editing) {
        return memoriesApi.update(editing.id, {
          title: form.title,
          summary: form.summary,
          storyContent: form.storyContent,
          eventDate: form.eventDate || null,
          coverImageUrl: form.coverImageUrl,
          status: form.status,
          isFeatured: form.isFeatured,
          mediaItems: normalizedMedia,
        });
      }
      return memoriesApi.create({
        sourceType: form.sourceType,
        ceremonyId: form.sourceType === 'ceremonia' ? form.ceremonyId : null,
        culturalEventId: form.sourceType === 'evento_cultural' ? form.culturalEventId : null,
        title: form.title,
        summary: form.summary,
        storyContent: form.storyContent,
        eventDate: form.eventDate || null,
        coverImageUrl: form.coverImageUrl,
        status: canPublish ? form.status : 'borrador',
        isFeatured: form.isFeatured,
        mediaItems: normalizedMedia,
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFeedback({ type: 'success', message: 'Memoria guardada correctamente.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'memories'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'memories'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => memoriesApi.remove(id),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Memoria archivada y eliminada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'memories'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'memories'] });
    },
  });

  function openNew() {
    setEditing(null);
    setForm({
      sourceType: 'ceremonia',
      ceremonyId: sourcesQuery.data?.ceremonies[0]?.id ?? '',
      culturalEventId: sourcesQuery.data?.culturalEvents[0]?.id ?? '',
      title: '',
      summary: '',
      storyContent: '',
      eventDate: new Date().toISOString().slice(0, 10),
      coverImageUrl: '',
      status: canPublish ? 'publicada' : 'borrador',
      isFeatured: false,
    });
    setMediaItems([]);
    setModalTab('relato');
    setModalOpen(true);
  }

  function openEdit(m: MemoryItem) {
    setEditing(m);
    setForm({
      sourceType: m.sourceType,
      ceremonyId: m.ceremonyId ?? '',
      culturalEventId: m.culturalEventId ?? '',
      title: m.title,
      summary: m.summary ?? '',
      storyContent: m.storyContent,
      eventDate: m.eventDate ?? '',
      coverImageUrl: m.coverImageUrl ?? '',
      status: m.status,
      isFeatured: m.isFeatured,
    });
    setMediaItems(
      m.mediaItems.map((i) => ({
        kind: i.kind,
        title: i.title ?? '',
        caption: i.caption ?? '',
        sourceUrl: i.sourceUrl,
      })),
    );
    setModalTab('relato');
    setModalOpen(true);
  }

  async function handleUploadGalleryPhoto(file: File | undefined) {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const res = await uploadMediaImage(file, 'memories');
      setMediaItems((prev) => [
        ...prev,
        {
          kind: 'uploaded_image',
          title: file.name.replace(/\.[^.]+$/, ''),
          caption: '',
          sourceUrl: res.url,
        },
      ]);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    } finally {
      setUploadingPhoto(false);
    }
  }

  function handleAddEmbed() {
    if (!newEmbedUrl.trim()) return;
    setMediaItems((prev) => [
      ...prev,
      {
        kind: newEmbedKind,
        title: newEmbedTitle.trim(),
        caption: '',
        sourceUrl: newEmbedUrl.trim(),
      },
    ]);
    setNewEmbedUrl('');
    setNewEmbedTitle('');
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-semibold text-brand-forest">
              Memorias de Suma Kaugsai
            </h1>
            <p className="text-sm text-brand-ink/70">
              Archivo multimedia vinculado a Ceremonias y Eventos Culturales (fotos locales, Flickr,
              YouTube y SoundCloud). Solo accesible para Administradores, Colaboradores y Taitas.
            </p>
          </div>
          {canCreate && (
            <Button onClick={openNew}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nueva Memoria
            </Button>
          )}
        </div>

        {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

        <Card>
          <CardContent className="pt-6">
            {memoriesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando memorias...
              </div>
            ) : (memoriesQuery.data?.length ?? 0) === 0 ? (
              <div className="py-10 text-center text-sm text-brand-ink/70">
                <BookOpen className="mx-auto mb-2 h-8 w-8 text-brand-earth/60" />
                Aún no se han cargado memorias. Crea la primera vinculándola a una Ceremonia o
                Evento Cultural.
              </div>
            ) : (
              <div className="space-y-3">
                {memoriesQuery.data?.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-forest/15 bg-white p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={m.sourceType === 'ceremonia' ? 'earth' : 'ochre'}>
                          {m.sourceType === 'ceremonia' ? 'Ceremonia' : 'Evento Cultural'}
                        </Badge>
                        <Badge
                          variant={
                            m.status === 'publicada'
                              ? 'success'
                              : m.status === 'archivada'
                                ? 'muted'
                                : 'ochre'
                          }
                        >
                          {m.status}
                        </Badge>
                        <span className="text-xs text-brand-ink/60">{m.sourceTitle}</span>
                      </div>
                      <p className="font-serif text-lg font-semibold text-brand-forest">
                        {m.title}
                      </p>
                      <p className="text-xs text-brand-ink/65">
                        Autor: {m.authorName} · {m.mediaCounts.photos} fotos locales ·{' '}
                        {m.mediaCounts.flickr} Flickr · {m.mediaCounts.videos} YouTube ·{' '}
                        {m.mediaCounts.audios} SoundCloud
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {m.status === 'publicada' && (
                        <Button
                          size="sm"
                          variant="outline"
                          title="Afiche QR para compartir esta memoria"
                          onClick={() => setQrMemory(m)}
                        >
                          <QrCode className="h-4 w-4 text-brand-forest" />
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => openEdit(m)}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => deleteMutation.mutate(m.id)}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Memoria' : 'Nueva Memoria de Suma Kaugsai'}
        description="Organiza el relato, la fotografía de portada y los enlaces multimedia por pestañas."
        maxWidthClassName="max-w-3xl"
      >
        <form
          className="space-y-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2.5">
            {(
              [
                ['relato', '1. Encuentro y Relato'],
                ['portada', '2. Portada y Fotos Locales'],
                ['multimedia', `3. Flickr / YouTube / SoundCloud (${mediaItems.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModalTab(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  modalTab === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {modalTab === 'relato' && (
            <div className="space-y-3.5">
              {!editing && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Vinculada a *</Label>
                    <select
                      className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                      value={form.sourceType}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, sourceType: e.target.value as MemorySourceType }))
                      }
                    >
                      <option value="ceremonia">Ceremonia</option>
                      <option value="evento_cultural">Evento Cultural</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>
                      {form.sourceType === 'ceremonia' ? 'Ceremonia *' : 'Evento Cultural *'}
                    </Label>
                    {form.sourceType === 'ceremonia' ? (
                      <select
                        required
                        className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                        value={form.ceremonyId}
                        onChange={(e) => setForm((f) => ({ ...f, ceremonyId: e.target.value }))}
                      >
                        <option value="">Selecciona ceremonia...</option>
                        {sourcesQuery.data?.ceremonies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title} ({c.date.slice(0, 10)})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        required
                        className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                        value={form.culturalEventId}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, culturalEventId: e.target.value }))
                        }
                      >
                        <option value="">Selecciona evento cultural...</option>
                        {sourcesQuery.data?.culturalEvents.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.title} ({ev.date.slice(0, 10)})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label>Título de la memoria *</Label>
                <Input
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Fecha del encuentro</Label>
                  <Input
                    type="date"
                    value={form.eventDate}
                    onChange={(e) => setForm((f) => ({ ...f, eventDate: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Estado</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={form.status}
                    disabled={!canPublish}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as MemoryStatus }))
                    }
                  >
                    <option value="borrador">Borrador</option>
                    {canPublish && <option value="publicada">Publicada</option>}
                    {canPublish && <option value="archivada">Archivada</option>}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Resumen</Label>
                <Input
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                />
              </div>

              <div className="space-y-1">
                <Label>Crónica / Relato *</Label>
                <textarea
                  required
                  rows={5}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                  value={form.storyContent}
                  onChange={(e) => setForm((f) => ({ ...f, storyContent: e.target.value }))}
                />
              </div>
            </div>
          )}

          {modalTab === 'portada' && (
            <div className="space-y-4">
              <ImageUploadField
                label="Foto de portada"
                category="memories"
                value={form.coverImageUrl}
                onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
              />

              <div className="space-y-2 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                  Galería de fotos cargadas directamente
                </p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand-forest/25 bg-white px-3 py-2 text-xs font-medium text-brand-forest hover:bg-brand-sand/40">
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingPhoto ? 'Subiendo foto...' : 'Subir foto local a la galería'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => void handleUploadGalleryPhoto(e.target.files?.[0])}
                  />
                </label>
                <div className="space-y-1.5 pt-1">
                  {mediaItems
                    .map((item, idx) => ({ item, idx }))
                    .filter(({ item }) => item.kind === 'uploaded_image')
                    .map(({ item, idx }) => (
                      <div
                        key={`${item.sourceUrl}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <Camera className="h-3.5 w-3.5 shrink-0 text-brand-forest" />
                          {item.title || item.sourceUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMediaItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:underline"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {modalTab === 'multimedia' && (
            <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                Incrustar fotos de Flickr, videos de YouTube o audios de SoundCloud
              </p>

              <div className="grid gap-2 sm:grid-cols-12">
                <select
                  className="rounded-lg border border-brand-forest/20 bg-white px-2 py-2 text-xs sm:col-span-3"
                  value={newEmbedKind}
                  onChange={(e) =>
                    setNewEmbedKind(e.target.value as Exclude<MemoryMediaKind, 'uploaded_image'>)
                  }
                >
                  <option value="youtube_video">YouTube</option>
                  <option value="flickr_embed">Flickr</option>
                  <option value="soundcloud_audio">SoundCloud</option>
                </select>
                <Input
                  className="text-xs sm:col-span-4"
                  placeholder="Título opcional"
                  value={newEmbedTitle}
                  onChange={(e) => setNewEmbedTitle(e.target.value)}
                />
                <Input
                  className="text-xs sm:col-span-4"
                  placeholder="Pega la URL HTTPS..."
                  value={newEmbedUrl}
                  onChange={(e) => setNewEmbedUrl(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="sm:col-span-1"
                  onClick={handleAddEmbed}
                >
                  +
                </Button>
              </div>

              {mediaItems.length === 0 ? (
                <p className="text-xs text-brand-ink/65">
                  Aún no has agregado fotos locales ni enlaces externos a esta memoria.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {mediaItems.map((item, idx) => (
                    <div
                      key={`${item.sourceUrl}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {item.kind === 'youtube_video' ? (
                          <Video className="h-3.5 w-3.5 shrink-0 text-red-600" />
                        ) : item.kind === 'soundcloud_audio' ? (
                          <Headphones className="h-3.5 w-3.5 shrink-0 text-orange-600" />
                        ) : (
                          <Camera className="h-3.5 w-3.5 shrink-0 text-brand-forest" />
                        )}
                        <span className="truncate font-medium">
                          {item.title || item.sourceUrl}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMediaItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-600 hover:underline"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Guardar Memoria
            </Button>
          </div>
        </form>
      </Modal>

      {qrMemory && (
        <QrShareModal
          open={Boolean(qrMemory)}
          onClose={() => setQrMemory(null)}
          badge="Memorias Suma Kaugsai"
          title={qrMemory.title}
          subtitle={`${qrMemory.sourceType === 'ceremonia' ? 'Ceremonia' : 'Evento Cultural'} · ${qrMemory.sourceTitle}`}
          qrValue={
            typeof window !== 'undefined'
              ? `${window.location.origin}/memorias/${qrMemory.slug}`
              : `/memorias/${qrMemory.slug}`
          }
          displayCodeOrUrl={
            typeof window !== 'undefined'
              ? `${window.location.origin}/memorias/${qrMemory.slug}`
              : `/memorias/${qrMemory.slug}`
          }
          footerNote="Escanea con tu celular para revivir fotos, videos y audios de esta memoria"
          fileName={`QR-Memoria-${qrMemory.slug}`}
        />
      )}
    </>
  );
}

export default function AdminMemoriesPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.MEMORIES_READ_ADMIN,
        PERMISSIONS.MEMORIES_CREATE,
        PERMISSIONS.MEMORIES_PUBLISH,
      ]}
    >
      <AdminMemoriesContent />
    </AuthGuard>
  );
}
