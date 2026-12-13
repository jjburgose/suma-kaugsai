'use client';

import { PERMISSIONS, type MalocaItem } from '@suma-kaugsai/shared-types';
import { createMalocaSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  ExternalLink,
  Home,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SocialLinksFields } from '@/components/ui/social-links-fields';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { cleanSocialLinksMap } from '@/lib/contact-links';
import { resolveMediaUrl, uploadMediaImage } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function AdminMalocasContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.CEREMONIES_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.CEREMONIES_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.CEREMONIES_DELETE);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'info' | 'media'>('info');
  const [editing, setEditing] = useState<MalocaItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  const [form, setForm] = useState({
    name: '',
    shortDesc: '',
    description: '',
    location: '',
    addressDetails: '',
    maxCapacity: 20,
    amenities: '',
    coverImageUrl: '',
    galleryUrls: [] as string[],
    mapUrl: '',
    contactWhatsapp: '',
    socialLinks: {} as Record<string, string>,
    showSocialLinksPublicly: false,
    isActive: true,
    isPublic: true,
  });

  const malocasQuery = useQuery({
    queryKey: ['admin', 'malocas'],
    queryFn: () => ceremoniesApi.listAdminMalocas(true),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        maxCapacity: Number(form.maxCapacity),
        socialLinks: cleanSocialLinksMap(form.socialLinks),
      };
      if (editing) {
        return ceremoniesApi.updateMaloca(editing.id, payload);
      }
      const parsed = createMalocaSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return ceremoniesApi.createMaloca(parsed.data);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing
          ? 'Maloca actualizada correctamente.'
          : 'Maloca creada y disponible para usar en nuevas ceremonias.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'malocas'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ceremoniesApi.deleteMaloca(id),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'malocas'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setModalTab('info');
    setForm({
      name: '',
      shortDesc: '',
      description: '',
      location: 'Valle de Sibundoy · Putumayo',
      addressDetails: '',
      maxCapacity: 20,
      amenities: 'Zona de hamacas, Baños ecológicos, Cocina de dieta, Jardín de descanso',
      coverImageUrl: '',
      galleryUrls: [],
      mapUrl: '',
      contactWhatsapp: '',
      socialLinks: {},
      showSocialLinksPublicly: false,
      isActive: true,
      isPublic: true,
    });
    setModalOpen(true);
  }

  function openEdit(m: MalocaItem) {
    setEditing(m);
    setFormError(null);
    setModalTab('info');
    setForm({
      name: m.name,
      shortDesc: m.shortDesc ?? '',
      description: m.description,
      location: m.location,
      addressDetails: m.addressDetails ?? '',
      maxCapacity: m.maxCapacity,
      amenities: m.amenities ?? '',
      coverImageUrl: m.coverImageUrl ?? '',
      galleryUrls: m.galleryUrls ?? [],
      mapUrl: m.mapUrl ?? '',
      contactWhatsapp: m.contactWhatsapp ?? '',
      socialLinks: { ...(m.socialLinks ?? {}) },
      showSocialLinksPublicly: Boolean(m.showSocialLinksPublicly),
      isActive: m.isActive,
      isPublic: m.isPublic,
    });
    setModalOpen(true);
  }

  async function handleGalleryUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadingGallery(true);
    setFormError(null);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 6)) {
        const res = await uploadMediaImage(file, 'malocas');
        uploadedUrls.push(res.url);
      }
      setForm((f) => ({
        ...f,
        coverImageUrl: f.coverImageUrl || uploadedUrls[0] || '',
        galleryUrls: Array.from(new Set([...f.galleryUrls, ...uploadedUrls])).slice(0, 12),
      }));
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'No fue posible subir una o más fotografías.',
      );
    } finally {
      setUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }

  const malocas = useMemo(() => malocasQuery.data ?? [], [malocasQuery.data]);

  const filteredMalocas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return malocas.filter((m) => {
      if (statusFilter === 'active' && !m.isActive) return false;
      if (statusFilter === 'inactive' && m.isActive) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q) ||
        (m.shortDesc ?? '').toLowerCase().includes(q) ||
        (m.amenities ?? '').toLowerCase().includes(q)
      );
    });
  }, [malocas, search, statusFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Espacios Ceremoniales
          </p>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-4xl">
            Malocas y Sedes
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Crea y administra tus Malocas con fotografías, capacidad, ubicación y comodidades para
            reutilizarlas directamente al crear ceremonias.
          </p>
        </div>

        {canCreate && (
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" />
            Nueva Maloca
          </Button>
        )}
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Buscador y filtro de Malocas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-forest/15 bg-white p-3.5 shadow-xs">
        <p className="text-sm font-medium text-brand-forest">
          Malocas registradas ({filteredMalocas.length}
          {filteredMalocas.length !== malocas.length ? ` de ${malocas.length}` : ''})
        </p>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar Maloca, lugar o comodidades..."
              className="h-9 pl-8 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
            }
            className="h-9 rounded-md border border-brand-forest/20 bg-white px-2.5 text-xs text-brand-forest"
          >
            <option value="all">Todas</option>
            <option value="active">Activas</option>
            <option value="inactive">Inactivas</option>
          </select>
        </div>
      </div>

      {malocasQuery.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando Malocas...
        </div>
      ) : filteredMalocas.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Home className="mx-auto h-10 w-10 text-brand-forest/30" />
            <p className="mt-3 font-serif text-2xl font-semibold text-brand-forest">
              {malocas.length === 0
                ? 'Aún no has registrado Malocas'
                : 'No encontramos Malocas con ese filtro'}
            </p>
            <p className="mt-1 text-sm text-brand-ink/65">
              {malocas.length === 0
                ? 'Registra tu primera Maloca con sus fotografías y capacidad para seleccionarla al crear ceremonias.'
                : 'Prueba ajustando el texto de búsqueda o cambiando el estado.'}
            </p>
            {malocas.length === 0 && canCreate && (
              <Button onClick={openCreate} className="mt-4">
                <Plus className="mr-1.5 h-4 w-4" />
                Crear primera Maloca
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredMalocas.map((m) => {
            const cover = resolveMediaUrl(m.coverImageUrl ?? m.galleryUrls[0]);
            return (
              <Card key={m.id} className="flex flex-col overflow-hidden border-brand-forest/15">
                <div className="relative flex h-44 items-center justify-center overflow-hidden bg-brand-sand/45">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt={m.name} className="h-full w-full object-cover" />
                  ) : (
                    <Home className="h-12 w-12 text-brand-forest/30" />
                  )}
                  {m.galleryUrls.length > 0 && (
                    <span className="absolute bottom-2 right-2 rounded-full bg-brand-ink/70 px-2.5 py-0.5 text-[11px] font-medium text-white">
                      {m.galleryUrls.length} foto(s)
                    </span>
                  )}
                </div>

                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={m.isActive ? 'success' : 'muted'}>
                      {m.isActive ? 'Activa' : 'Inactiva'}
                    </Badge>
                    <span className="text-xs text-brand-ink/60">
                      {m.ceremoniesCount} ceremonia(s)
                    </span>
                  </div>
                  <CardTitle className="pt-1 text-2xl">{m.name}</CardTitle>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between space-y-3 text-xs text-brand-ink/75">
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 font-medium text-brand-forest">
                      <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                      {m.location}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-brand-moss" />
                      Capacidad sugerida: {m.maxCapacity} personas
                    </p>
                    {m.shortDesc && <p className="line-clamp-2">{m.shortDesc}</p>}
                    {m.mapUrl && (
                      <a
                        href={m.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-brand-forest hover:underline"
                      >
                        Ver en mapa <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1 border-t border-brand-forest/10 pt-3">
                    {canUpdate && (
                      <Button variant="outline" size="sm" onClick={() => openEdit(m)}>
                        <Edit3 className="mr-1 h-3.5 w-3.5" />
                        Editar
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-700 hover:bg-red-50"
                        onClick={() => deleteMutation.mutate(m.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal compacto por 2 secciones */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar Maloca · ${editing.name}` : 'Nueva Maloca'}
        description="Completa los datos por sección para reutilizar este espacio al crear ceremonias."
        maxWidthClassName="max-w-3xl"
      >
        <div className="space-y-4">
          {/* Navegación por secciones */}
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2">
            <button
              type="button"
              onClick={() => setModalTab('info')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                modalTab === 'info'
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
              }`}
            >
              1. Información y Ubicación
            </button>
            <button
              type="button"
              onClick={() => setModalTab('media')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                modalTab === 'media'
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
              }`}
            >
              2. Fotografías y Comodidades ({form.galleryUrls.length})
            </button>
          </div>

          {formError && <Alert variant="error">{formError}</Alert>}

          {modalTab === 'info' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <Label>Nombre de la Maloca</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Maloca Principal Valle de Sibundoy"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Capacidad sugerida</Label>
                  <Input
                    type="number"
                    min={1}
                    value={form.maxCapacity}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, maxCapacity: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Lugar / Municipio</Label>
                  <Input
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="Sibundoy, Putumayo"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Enlace Google Maps (opcional)</Label>
                  <Input
                    value={form.mapUrl}
                    onChange={(e) => setForm((f) => ({ ...f, mapUrl: e.target.value }))}
                    placeholder="https://maps.google.com/..."
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Resumen corto (opcional)</Label>
                  <Input
                    value={form.shortDesc}
                    onChange={(e) => setForm((f) => ({ ...f, shortDesc: e.target.value }))}
                    placeholder="Espacio tradicional rodeado de bosque andino-amazónico"
                  />
                </div>
                <div className="space-y-1">
                  <Label>WhatsApp de coordinación (opcional)</Label>
                  <Input
                    value={form.contactWhatsapp}
                    onChange={(e) => setForm((f) => ({ ...f, contactWhatsapp: e.target.value }))}
                    placeholder="+57 300 000 0000"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Descripción del espacio</Label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Indicaciones de llegada / Dirección</Label>
                  <textarea
                    rows={3}
                    value={form.addressDetails}
                    onChange={(e) => setForm((f) => ({ ...f, addressDetails: e.target.value }))}
                    placeholder="Vereda, punto de encuentro o referencia de acceso"
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <SocialLinksFields
                compact
                title="Sitio web y redes sociales de la Maloca (opcional)"
                helperText="Controla abajo si estos enlaces son públicos o solo para referencia administrativa."
                value={form.socialLinks}
                onChange={(socialLinks) => setForm((f) => ({ ...f, socialLinks }))}
              />

              <div className="flex flex-wrap gap-6 pt-1 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                    className="accent-brand-forest"
                  />
                  Maloca activa (disponible para ceremonias)
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isPublic}
                    onChange={(e) => setForm((f) => ({ ...f, isPublic: e.target.checked }))}
                    className="accent-brand-forest"
                  />
                  Mostrar fotografías y ficha en ceremonias públicas
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.showSocialLinksPublicly}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, showSocialLinksPublicly: e.target.checked }))
                    }
                    className="accent-brand-forest"
                  />
                  Mostrar web, WhatsApp y redes sociales públicamente
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <ImageUploadField
                  label="Fotografía principal (portada)"
                  category="malocas"
                  shape="landscape"
                  value={form.coverImageUrl}
                  onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
                />

                <div className="space-y-2">
                  <Label>Comodidades / Amenidades del espacio</Label>
                  <textarea
                    rows={4}
                    value={form.amenities}
                    onChange={(e) => setForm((f) => ({ ...f, amenities: e.target.value }))}
                    placeholder="Ej: Hamacas, Cabañas privadas, Baños ecológicos, Cocina de dieta, Fogón central"
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                  <p className="text-[11px] text-brand-ink/60">
                    Separa cada comodidad con coma para mostrarla como etiquetas limpias.
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-brand-forest/15 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Galería de fotografías ({form.galleryUrls.length}/12)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingGallery}
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    {uploadingGallery ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Agregar fotos
                  </Button>
                  <input
                    ref={galleryInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleGalleryUpload}
                  />
                </div>

                {form.galleryUrls.length === 0 ? (
                  <p className="py-2 text-xs text-brand-ink/60">
                    Puedes subir varias fotografías de la Maloca, cabañas, entorno natural o áreas de
                    descanso.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {form.galleryUrls.map((url) => {
                      const src = resolveMediaUrl(url);
                      return (
                        <div
                          key={url}
                          className="group relative h-20 overflow-hidden rounded-md border border-brand-forest/15 bg-brand-sand/30"
                        >
                          {src && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={src} alt="Maloca" className="h-full w-full object-cover" />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                galleryUrls: f.galleryUrls.filter((u) => u !== url),
                              }))
                            }
                            aria-label="Quitar foto"
                            className="absolute right-1 top-1 rounded-full bg-red-700/90 p-0.5 text-white hover:bg-red-800"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Pie de navegación del modal */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <div className="flex items-center gap-2">
              {modalTab === 'info' ? (
                <Button type="button" variant="outline" onClick={() => setModalTab('media')}>
                  Siguiente: Fotos →
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={() => setModalTab('info')}>
                  ← Anterior
                </Button>
              )}
              <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar Maloca
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminMalocasPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED]}
    >
      <AdminMalocasContent />
    </AuthGuard>
  );
}
