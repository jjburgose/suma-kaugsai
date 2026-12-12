'use client';

import { PERMISSIONS, type TaitaAdminItem } from '@suma-kaugsai/shared-types';
import { createTaitaSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Eye, EyeOff, Loader2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { adminApi } from '@/features/admin/services/admin-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function AdminTaitasContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.TAITAS_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.TAITAS_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.TAITAS_DELETE);
  const canReadUsers = hasPermission(PERMISSIONS.USERS_READ);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaitaAdminItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    userId: '',
    publicName: '',
    photoUrl: '',
    authorizedBio: '',
    trajectory: '',
    experience: '',
    lineage: '',
    lineageConsent: false,
    isPublic: false,
  });

  const taitasQuery = useQuery({
    queryKey: ['admin', 'taitas'],
    queryFn: () => ceremoniesApi.listAdminTaitas(),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', 'for-taita'],
    queryFn: () => adminApi.listUsers({ page: 1, limit: 100 }),
    enabled: canReadUsers && modalOpen && !editing,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return ceremoniesApi.updateTaita(editing.id, {
          publicName: form.publicName,
          photoUrl: form.photoUrl,
          authorizedBio: form.authorizedBio,
          trajectory: form.trajectory,
          experience: form.experience,
          lineage: form.lineage,
          lineageConsent: form.lineageConsent,
          isPublic: form.isPublic,
        });
      }
      const parsed = createTaitaSchema.safeParse(form);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return ceremoniesApi.createTaita(parsed.data);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing ? 'Perfil de Taita actualizado.' : 'Perfil de Taita registrado.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'taitas'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ceremoniesApi.deleteTaita(id),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'taitas'] });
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
    setForm({
      userId: '',
      publicName: '',
      photoUrl: '',
      authorizedBio: '',
      trajectory: '',
      experience: '',
      lineage: '',
      lineageConsent: false,
      isPublic: false,
    });
    setModalOpen(true);
  }

  function openEdit(t: TaitaAdminItem) {
    setEditing(t);
    setFormError(null);
    setForm({
      userId: t.userId,
      publicName: t.publicName,
      photoUrl: t.photoUrl ?? '',
      authorizedBio: t.authorizedBio ?? '',
      trajectory: t.trajectory ?? '',
      experience: t.experience ?? '',
      lineage: t.lineage ?? '',
      lineageConsent: t.lineageConsent,
      isPublic: t.isPublic,
    });
    setModalOpen(true);
  }

  const taitas = taitasQuery.data ?? [];
  const availableUsers = usersQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Gestión Ceremonial
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Taitas</h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Perfiles de guías ceremoniales con control expreso de consentimiento de linaje y
            visibilidad pública.
          </p>
        </div>

        {canCreate && (
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" />
            Registrar Taita
          </Button>
        )}
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Taitas registrados ({taitas.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {taitasQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando Taitas...
            </div>
          ) : taitas.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              Aún no hay Taitas registrados. Crea un perfil para asignarlo a ceremonias.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Nombre público</th>
                    <th className="py-3 pr-4">Cuenta vinculada</th>
                    <th className="py-3 pr-4">Linaje / Consentimiento</th>
                    <th className="py-3 pr-4">Visibilidad</th>
                    <th className="py-3 pr-4">Ceremonias</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {taitas.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-sand text-xs font-semibold text-brand-forest">
                            {resolveMediaUrl(t.photoUrl) ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={resolveMediaUrl(t.photoUrl)!}
                                alt={t.publicName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              t.publicName[0]?.toUpperCase()
                            )}
                          </span>
                          <div>
                            <p className="font-medium text-brand-forest">{t.publicName}</p>
                            <p className="font-mono text-xs text-brand-ink/55">{t.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/75">{t.userEmail}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={t.lineageConsent ? 'success' : 'muted'}>
                          {t.lineageConsent ? 'Linaje autorizado' : 'Linaje oculto'}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={t.isPublic ? 'default' : 'ochre'} className="gap-1">
                          {t.isPublic ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                          {t.isPublic ? 'Público' : 'Privado'}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs">{t.ceremoniesCount}</td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1">
                          {canUpdate && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(t)}>
                              <Edit3 className="h-4 w-4" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteMutation.mutate(t.id)}
                              className="text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar perfil de Taita' : 'Registrar Taita'}
        description="El linaje solo se mostrará públicamente si el Taita otorga consentimiento expreso."
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          {!editing && (
            <div className="space-y-1">
              <Label>Usuario del sistema a vincular</Label>
              <select
                value={form.userId}
                onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
                className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="">Selecciona un usuario...</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.profile ? `${u.profile.firstName} ${u.profile.lastName}` : u.email} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <ImageUploadField
            label="Fotografía autorizada del Taita (opcional)"
            category="taitas"
            shape="circle"
            value={form.photoUrl}
            onChange={(url) => setForm((f) => ({ ...f, photoUrl: url }))}
          />

          <div className="space-y-1">
            <Label>Nombre público</Label>
            <Input
              value={form.publicName}
              onChange={(e) => setForm((f) => ({ ...f, publicName: e.target.value }))}
              placeholder="Ej: Taita Querubín"
            />
          </div>

          <div className="space-y-1">
            <Label>Biografía autorizada</Label>
            <textarea
              rows={3}
              value={form.authorizedBio}
              onChange={(e) => setForm((f) => ({ ...f, authorizedBio: e.target.value }))}
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Trayectoria</Label>
              <Input
                value={form.trajectory}
                onChange={(e) => setForm((f) => ({ ...f, trajectory: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Linaje</Label>
              <Input
                value={form.lineage}
                onChange={(e) => setForm((f) => ({ ...f, lineage: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg bg-brand-sand/40 p-3 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.lineageConsent}
                onChange={(e) => setForm((f) => ({ ...f, lineageConsent: e.target.checked }))}
                className="accent-brand-forest"
              />
              <span>Cuenta con autorización expresa para divulgar linaje</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm((f) => ({ ...f, isPublic: e.target.checked }))}
                className="accent-brand-forest"
              />
              <span>Mostrar perfil en el sitio público</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminTaitasPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.TAITAS_READ}>
      <AdminTaitasContent />
    </AuthGuard>
  );
}
