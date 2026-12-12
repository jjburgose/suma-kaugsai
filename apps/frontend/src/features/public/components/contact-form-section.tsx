'use client';

import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Clock, Loader2, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { ApiClientError } from '@/services/api-client';

export function ContactFormSection() {
  const overview = usePublicOverview().data;
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => adminAdvancedApi.submitPublicContact(form),
    onSuccess: () => {
      setSent(true);
      setErrorMsg(null);
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'No fue posible enviar tu mensaje. Verifica los campos.',
      );
    },
  });

  return (
    <section id="contacto" className="bg-brand-sand/35 py-8 sm:py-10">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Contacto y Orientación
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
            Escríbenos a {overview?.siteName ?? 'Suma Kaugsai'}
          </h1>
          <p className="mt-2 text-sm text-brand-ink/75">
            Resolvemos inquietudes sobre preparación ceremonial, servicios de hospedaje, tienda
            cultural y acompañamiento comunitario.
          </p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Canales directos configurados en Admin */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-brand-forest/15 bg-white p-6 shadow-sm">
              <h2 className="font-serif text-2xl font-semibold text-brand-forest">
                Canales de atención
              </h2>
              <ul className="mt-4 space-y-3.5 text-sm text-brand-ink/80">
                {overview?.locationLabel && (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-earth" />
                    <div>
                      <p className="font-medium text-brand-forest">{overview.locationLabel}</p>
                      {overview.contactAddress && (
                        <p className="text-xs text-brand-ink/65">{overview.contactAddress}</p>
                      )}
                    </div>
                  </li>
                )}
                {overview?.contactEmail && (
                  <li className="flex items-center gap-2.5">
                    <Mail className="h-4 w-4 shrink-0 text-brand-moss" />
                    <a
                      href={`mailto:${overview.contactEmail}`}
                      className="text-brand-forest hover:underline"
                    >
                      {overview.contactEmail}
                    </a>
                  </li>
                )}
                {(overview?.contactPhone || overview?.contactWhatsapp) && (
                  <li className="flex items-start gap-2.5">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                    <div>
                      {overview.contactPhone && <p>Tel: {overview.contactPhone}</p>}
                      {overview.contactWhatsapp && (
                        <p className="text-xs text-brand-ink/70">
                          WhatsApp: {overview.contactWhatsapp}
                        </p>
                      )}
                    </div>
                  </li>
                )}
                {overview?.contactHours && (
                  <li className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-ochre" />
                    <p className="text-xs text-brand-ink/75">{overview.contactHours}</p>
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Formulario */}
          <div className="rounded-2xl border border-brand-forest/15 bg-white p-6 shadow-sm sm:p-8 lg:col-span-8">
            {sent ? (
              <div className="space-y-3 py-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
                <p className="font-serif text-2xl font-semibold text-brand-forest">
                  ¡Mensaje recibido!
                </p>
                <p className="text-sm text-brand-ink/75">
                  Gracias por comunicarte con {overview?.siteName ?? 'Suma Kaugsai'}. Nuestro equipo
                  te responderá pronto.
                </p>
                <Button variant="outline" size="sm" onClick={() => setSent(false)}>
                  Enviar otro mensaje
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Nombre completo</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Tu nombre"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Correo electrónico</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="correo@ejemplo.com"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Teléfono / WhatsApp (opcional)</Label>
                    <Input
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Asunto</Label>
                    <Input
                      value={form.subject}
                      onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                      placeholder="Consulta sobre ceremonia o tienda"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Mensaje</Label>
                  <textarea
                    rows={4}
                    value={form.message}
                    onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder="Cuéntanos cómo podemos orientarte..."
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>
                    {mutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-2 h-4 w-4" />
                    )}
                    Enviar mensaje
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
