'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Mail, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { ApiClientError } from '@/services/api-client';

function AdminContentPageInner() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'testimonials' | 'faqs' | 'messages'>('testimonials');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Testimonio modal
  const [tModal, setTModal] = useState(false);
  const [tForm, setTForm] = useState({
    authorName: '',
    location: '',
    content: '',
    authorized: true,
    isPublic: true,
  });

  // FAQ modal
  const [fModal, setFModal] = useState(false);
  const [fForm, setFForm] = useState({
    category: 'Ceremonias',
    question: '',
    answer: '',
    isPublic: true,
  });

  const testimonialsQuery = useQuery({
    queryKey: ['admin', 'content', 'testimonials'],
    queryFn: () => adminAdvancedApi.listTestimonials(),
  });
  const faqsQuery = useQuery({
    queryKey: ['admin', 'content', 'faqs'],
    queryFn: () => adminAdvancedApi.listFaqs(),
  });
  const messagesQuery = useQuery({
    queryKey: ['admin', 'content', 'messages'],
    queryFn: () => adminAdvancedApi.listContactMessages(),
  });

  const createTestimonialMutation = useMutation({
    mutationFn: () => adminAdvancedApi.createTestimonial({ ...tForm, sortOrder: 0 }),
    onSuccess: () => {
      setTModal(false);
      setTForm({ authorName: '', location: '', content: '', authorized: true, isPublic: true });
      setFeedback({ type: 'success', message: 'Testimonio guardado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content', 'testimonials'] });
    },
    onError: (err) =>
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      }),
  });

  const deleteTestimonialMutation = useMutation({
    mutationFn: (id: string) => adminAdvancedApi.deleteTestimonial(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content', 'testimonials'] });
    },
  });

  const createFaqMutation = useMutation({
    mutationFn: () => adminAdvancedApi.createFaq({ ...fForm, sortOrder: 0 }),
    onSuccess: () => {
      setFModal(false);
      setFForm({ category: 'Ceremonias', question: '', answer: '', isPublic: true });
      setFeedback({ type: 'success', message: 'Pregunta frecuente publicada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content', 'faqs'] });
    },
    onError: (err) =>
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      }),
  });

  const deleteFaqMutation = useMutation({
    mutationFn: (id: string) => adminAdvancedApi.deleteFaq(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content', 'faqs'] });
    },
  });

  const updateMsgStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'nuevo' | 'en_proceso' | 'respondido' | 'archivado' }) =>
      adminAdvancedApi.updateContactMessageStatus(id, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content', 'messages'] });
    },
  });

  const testimonials = testimonialsQuery.data ?? [];
  const faqs = faqsQuery.data ?? [];
  const messages = messagesQuery.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Sitio Institucional
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Contenido Público y Contacto
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Administra testimonios con autorización expresa, preguntas frecuentes y mensajes
            recibidos del público.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'testimonials' && (
            <Button onClick={() => setTModal(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo testimonio
            </Button>
          )}
          {tab === 'faqs' && (
            <Button onClick={() => setFModal(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nueva FAQ
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15">
        {(
          [
            ['testimonials', `Testimonios (${testimonials.length})`],
            ['faqs', `Preguntas Frecuentes (${faqs.length})`],
            ['messages', `Mensajes de Contacto (${messages.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === k
                ? 'border-brand-forest text-brand-forest'
                : 'border-transparent text-brand-ink/65'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {tab === 'testimonials' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Testimonios</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {testimonials.map((t) => (
              <div
                key={t.id}
                className="flex items-start justify-between gap-4 rounded-lg border border-brand-forest/15 bg-white p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-brand-forest">{t.authorName}</p>
                    {t.location && <span className="text-xs text-brand-ink/60">· {t.location}</span>}
                    <Badge variant={t.authorized && t.isPublic ? 'success' : 'muted'}>
                      {t.authorized && t.isPublic ? 'Publicado' : 'Privado / Pendiente'}
                    </Badge>
                  </div>
                  <p className="text-sm text-brand-ink/80">{t.content}</p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-700 hover:bg-red-50"
                  onClick={() => deleteTestimonialMutation.mutate(t.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'faqs' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Preguntas Frecuentes (FAQ)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {faqs.map((f) => (
              <div
                key={f.id}
                className="flex items-start justify-between gap-4 rounded-lg border border-brand-forest/15 bg-white p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="muted">{f.category}</Badge>
                    <p className="font-semibold text-brand-forest">{f.question}</p>
                  </div>
                  <p className="text-sm text-brand-ink/80">{f.answer}</p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-700 hover:bg-red-50"
                  onClick={() => deleteFaqMutation.mutate(f.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'messages' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Mail className="h-5 w-5 text-brand-forest" />
              Bandeja de Contacto
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {messages.length === 0 ? (
              <p className="py-4 text-sm text-brand-ink/65">No hay mensajes de contacto aún.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-brand-forest">{m.subject}</p>
                      <Badge variant={m.status === 'nuevo' ? 'ochre' : 'success'}>
                        {m.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-brand-ink/65">
                      {m.name} ({m.email}
                      {m.phone ? ` · ${m.phone}` : ''}) ·{' '}
                      {new Date(m.createdAt).toLocaleString('es-CO')}
                    </p>
                    <p className="text-sm text-brand-ink/85">{m.message}</p>
                  </div>
                  <select
                    value={m.status}
                    onChange={(e) =>
                      updateMsgStatusMutation.mutate({
                        id: m.id,
                        status: e.target.value as 'nuevo' | 'en_proceso' | 'respondido' | 'archivado',
                      })
                    }
                    className="h-8 rounded-md border border-brand-forest/20 bg-white px-2 text-xs"
                  >
                    <option value="nuevo">Nuevo</option>
                    <option value="en_proceso">En proceso</option>
                    <option value="respondido">Respondido</option>
                    <option value="archivado">Archivado</option>
                  </select>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal Testimonio */}
      <Modal open={tModal} onClose={() => setTModal(false)} title="Nuevo testimonio">
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Autor / Participante</Label>
            <Input
              value={tForm.authorName}
              onChange={(e) => setTForm((f) => ({ ...f, authorName: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Ciudad / Origen (opcional)</Label>
            <Input
              value={tForm.location}
              onChange={(e) => setTForm((f) => ({ ...f, location: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Testimonio (enfoque cultural y espiritual, no médico)</Label>
            <textarea
              rows={3}
              value={tForm.content}
              onChange={(e) => setTForm((f) => ({ ...f, content: e.target.value }))}
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={tForm.authorized}
              onChange={(e) => setTForm((f) => ({ ...f, authorized: e.target.checked }))}
              className="accent-brand-forest"
            />
            Cuenta con autorización expresa del autor para publicación
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTModal(false)}>
              Cancelar
            </Button>
            <Button
              disabled={createTestimonialMutation.isPending}
              onClick={() => createTestimonialMutation.mutate()}
            >
              {createTestimonialMutation.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Guardar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal FAQ */}
      <Modal open={fModal} onClose={() => setFModal(false)} title="Nueva pregunta frecuente">
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Categoría</Label>
            <Input
              value={fForm.category}
              onChange={(e) => setFForm((f) => ({ ...f, category: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Pregunta</Label>
            <Input
              value={fForm.question}
              onChange={(e) => setFForm((f) => ({ ...f, question: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Respuesta</Label>
            <textarea
              rows={3}
              value={fForm.answer}
              onChange={(e) => setFForm((f) => ({ ...f, answer: e.target.value }))}
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFModal(false)}>
              Cancelar
            </Button>
            <Button disabled={createFaqMutation.isPending} onClick={() => createFaqMutation.mutate()}>
              {createFaqMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Publicar FAQ
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminContentPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.CONTENT_MANAGE}>
      <AdminContentPageInner />
    </AuthGuard>
  );
}
