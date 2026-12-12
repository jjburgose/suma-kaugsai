'use client';

import { createHealthScreeningSchema } from '@suma-kaugsai/shared-validation';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { ApiClientError } from '@/services/api-client';
import { ceremoniesApi } from '../services/ceremonies-api';

interface HealthScreeningFormModalProps {
  open: boolean;
  onClose: () => void;
  reservationId: string;
  reservationCode: string;
  onSuccess: () => void;
}

export function HealthScreeningFormModal({
  open,
  onClose,
  reservationId,
  reservationCode,
  onSuccess,
}: HealthScreeningFormModalProps) {
  const [form, setForm] = useState({
    medicalHistory: '',
    allergies: '',
    medications: '',
    conditions: '',
    safetyFactors: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    voluntaryNotes: '',
    acceptedHealthConsent: false,
    acknowledgedNonMedicalNotice: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createHealthScreeningSchema.safeParse({
      ...form,
      reservationId,
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join(' · '));
      return;
    }

    setSubmitting(true);
    try {
      await ceremoniesApi.createHealthScreening(parsed.data);
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'No fue posible guardar el tamizaje confidencial.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tamizaje Confidencial de Seguridad"
      description={`Reserva ${reservationCode} · Información cifrada con AES-256-GCM y acceso estrictamente auditado.`}
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert variant="info">
          <div className="space-y-1 text-xs">
            <p className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4" />
              Aviso obligatorio (No constituye acto médico)
            </p>
            <p>
              Este formulario es un filtro preventivo de seguridad para tu participación en la
              ceremonia y <strong>no reemplaza una valoración médica profesional</strong>. Tus datos
              viajan y se almacenan cifrados en un módulo aislado de CRM, tienda y notificaciones.
            </p>
          </div>
        </Alert>

        {error && <Alert variant="error">{error}</Alert>}

        <div className="space-y-1.5">
          <Label>Antecedentes relevantes de salud (indica &quot;Ninguno&quot; si no aplica)</Label>
          <textarea
            rows={2}
            value={form.medicalHistory}
            onChange={(e) => setForm((f) => ({ ...f, medicalHistory: e.target.value }))}
            className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/50"
            placeholder="Cirugías recientes, antecedentes cardiovasculares, psicológicos, etc."
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Alergias conocidas</Label>
            <Input
              value={form.allergies}
              onChange={(e) => setForm((f) => ({ ...f, allergies: e.target.value }))}
              placeholder='Ej: Ninguna / Polen / Penicilina'
            />
          </div>
          <div className="space-y-1.5">
            <Label>Medicamentos actuales</Label>
            <Input
              value={form.medications}
              onChange={(e) => setForm((f) => ({ ...f, medications: e.target.value }))}
              placeholder='Ej: Ninguno / Nombre y dosis'
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Condiciones declaradas</Label>
            <Input
              value={form.conditions}
              onChange={(e) => setForm((f) => ({ ...f, conditions: e.target.value }))}
              placeholder='Ej: Ninguna / Hipertensión controlada'
            />
          </div>
          <div className="space-y-1.5">
            <Label>Factores adicionales de seguridad</Label>
            <Input
              value={form.safetyFactors}
              onChange={(e) => setForm((f) => ({ ...f, safetyFactors: e.target.value }))}
              placeholder='Ej: Ninguno / Embarazo / Dieta especial'
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Contacto de emergencia (Nombre)</Label>
            <Input
              value={form.emergencyContactName}
              onChange={(e) => setForm((f) => ({ ...f, emergencyContactName: e.target.value }))}
              placeholder="Nombre completo"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Contacto de emergencia (Teléfono)</Label>
            <Input
              value={form.emergencyContactPhone}
              onChange={(e) => setForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))}
              placeholder="+57 300 000 0000"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Notas voluntarias para el equipo cuidador (opcional)</Label>
          <textarea
            rows={2}
            value={form.voluntaryNotes}
            onChange={(e) => setForm((f) => ({ ...f, voluntaryNotes: e.target.value }))}
            className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/50"
          />
        </div>

        <div className="space-y-2.5 rounded-lg border border-brand-forest/15 bg-brand-sand/40 p-4 text-xs">
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={form.acceptedHealthConsent}
              onChange={(e) => setForm((f) => ({ ...f, acceptedHealthConsent: e.target.checked }))}
              className="mt-0.5 h-4 w-4 accent-brand-forest"
            />
            <span>
              <strong>Consentimiento expreso para datos sensibles (Ley 1581 de 2012):</strong>{' '}
              Autorizo el tratamiento confidencial y cifrado de esta información exclusivamente para
              la revisión de seguridad de mi participación en esta ceremonia.
            </span>
          </label>

          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={form.acknowledgedNonMedicalNotice}
              onChange={(e) =>
                setForm((f) => ({ ...f, acknowledgedNonMedicalNotice: e.target.checked }))
              }
              className="mt-0.5 h-4 w-4 accent-brand-forest"
            />
            <span>
              Comprendo que las ceremonias ancestrales son espacios espirituales y culturales y que
              este tamizaje <strong>no sustituye una valoración médica profesional</strong>.
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Guardar tamizaje cifrado
          </Button>
        </div>
      </form>
    </Modal>
  );
}
