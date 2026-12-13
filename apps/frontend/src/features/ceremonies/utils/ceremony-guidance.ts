export type CeremonyGuidanceCategory =
  | 'preparation'
  | 'requirements'
  | 'conditions'
  | 'malocaAmenities';

export interface CeremonyGuidancePresetItem {
  id: string;
  text: string;
  isDefault: boolean;
}

export interface CeremonyGuidanceCatalog {
  preparation: CeremonyGuidancePresetItem[];
  requirements: CeremonyGuidancePresetItem[];
  conditions: CeremonyGuidancePresetItem[];
  malocaAmenities: CeremonyGuidancePresetItem[];
}

export const CEREMONY_GUIDANCE_SETTING_KEY = 'ceremonies.guidance_catalog';

export const DEFAULT_CEREMONY_GUIDANCE_CATALOG: CeremonyGuidanceCatalog = {
  preparation: [
    {
      id: 'prep-dieta',
      text: 'Mantener alimentación liviana 3 días antes (evitar carnes rojas, embutidos, lácteos pesados y fritos).',
      isDefault: true,
    },
    {
      id: 'prep-alcohol',
      text: 'Evitar alcohol y sustancias psicoactivas al menos 72 horas antes de la ceremonia.',
      isDefault: true,
    },
    {
      id: 'prep-ropa',
      text: 'Traer ropa abrigada y cómoda, linterna pequeña, manta o sleeping y termo de agua.',
      isDefault: true,
    },
    {
      id: 'prep-energia',
      text: 'Evitar relaciones sexuales 24 a 48 horas antes del encuentro para cuidar la energía personal.',
      isDefault: false,
    },
    {
      id: 'prep-calzado',
      text: 'Llevar repelente natural y calzado cerrado apto para terreno rural.',
      isDefault: false,
    },
  ],
  requirements: [
    {
      id: 'req-tamizaje',
      text: 'Completar el tamizaje confidencial de salud antes de confirmar la reserva.',
      isDefault: true,
    },
    {
      id: 'req-edad',
      text: 'Ser mayor de edad (o asistir con autorización y acompañamiento de un acudiente).',
      isDefault: true,
    },
    {
      id: 'req-medicamentos',
      text: 'Informar oportunamente cualquier medicamento, alergia o antecedente relevante.',
      isDefault: true,
    },
    {
      id: 'req-puntualidad',
      text: 'Llegar al menos 30 minutos antes del inicio para el registro y orientación previa.',
      isDefault: false,
    },
  ],
  conditions: [
    {
      id: 'cond-confirmacion',
      text: 'La reserva se confirma únicamente tras validación del tamizaje y pago verificado en Suma Kaugsai.',
      isDefault: true,
    },
    {
      id: 'cond-respeto',
      text: 'Mantener respeto, silencio y cuidado por el espacio sagrado y los demás participantes.',
      isDefault: true,
    },
    {
      id: 'cond-celulares',
      text: 'No usar teléfonos, cámaras ni realizar grabaciones durante el desarrollo de la ceremonia.',
      isDefault: true,
    },
    {
      id: 'cond-cancelacion',
      text: 'Cancelaciones o reprogramaciones deben notificarse con al menos 48 horas de anticipación.',
      isDefault: false,
    },
  ],
  malocaAmenities: [
    { id: 'amen-hamacas', text: 'Zona de hamacas', isDefault: true },
    { id: 'amen-banos', text: 'Baños ecológicos', isDefault: true },
    { id: 'amen-cocina', text: 'Cocina de dieta', isDefault: true },
    { id: 'amen-jardin', text: 'Jardín de descanso', isDefault: true },
    { id: 'amen-fogon', text: 'Fogón central', isDefault: false },
    { id: 'amen-duchas', text: 'Duchas con agua caliente', isDefault: false },
    { id: 'amen-parqueadero', text: 'Parqueadero privado', isDefault: false },
    { id: 'amen-sendero', text: 'Sendero natural', isDefault: false },
    { id: 'amen-cabanas', text: 'Cabañas privadas de descanso', isDefault: false },
  ],
};

function sanitizePresetList(
  raw: unknown,
  fallback: CeremonyGuidancePresetItem[],
  prefix: string,
): CeremonyGuidancePresetItem[] {
  if (!Array.isArray(raw)) return fallback.map((item) => ({ ...item }));
  const seen = new Set<string>();
  const result: CeremonyGuidancePresetItem[] = [];

  raw.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const text = typeof rec.text === 'string' ? rec.text.trim() : '';
    if (!text) return;
    const normalizedKey = text.toLowerCase();
    if (seen.has(normalizedKey)) return;
    seen.add(normalizedKey);

    const id =
      typeof rec.id === 'string' && rec.id.trim().length > 0
        ? rec.id.trim()
        : `${prefix}-${idx + 1}`;
    result.push({
      id,
      text,
      isDefault: Boolean(rec.isDefault),
    });
  });

  return result;
}

/**
 * Normaliza el valor JSON almacenado en `ceremonies.guidance_catalog`.
 * Si aún no ha sido guardado en base de datos, devuelve los valores base sugeridos.
 */
export function normalizeCeremonyGuidanceCatalog(raw: unknown): CeremonyGuidanceCatalog {
  if (!raw || typeof raw !== 'object') {
    return {
      preparation: DEFAULT_CEREMONY_GUIDANCE_CATALOG.preparation.map((i) => ({ ...i })),
      requirements: DEFAULT_CEREMONY_GUIDANCE_CATALOG.requirements.map((i) => ({ ...i })),
      conditions: DEFAULT_CEREMONY_GUIDANCE_CATALOG.conditions.map((i) => ({ ...i })),
      malocaAmenities: DEFAULT_CEREMONY_GUIDANCE_CATALOG.malocaAmenities.map((i) => ({ ...i })),
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    preparation: sanitizePresetList(
      obj.preparation,
      DEFAULT_CEREMONY_GUIDANCE_CATALOG.preparation,
      'prep',
    ),
    requirements: sanitizePresetList(
      obj.requirements,
      DEFAULT_CEREMONY_GUIDANCE_CATALOG.requirements,
      'req',
    ),
    conditions: sanitizePresetList(
      obj.conditions,
      DEFAULT_CEREMONY_GUIDANCE_CATALOG.conditions,
      'cond',
    ),
    malocaAmenities: sanitizePresetList(
      obj.malocaAmenities,
      DEFAULT_CEREMONY_GUIDANCE_CATALOG.malocaAmenities,
      'amen',
    ),
  };
}

/**
 * Devuelve los textos predeterminados (`isDefault === true`) de una categoría.
 */
export function getDefaultGuidanceItems(
  catalog: CeremonyGuidanceCatalog,
  category: CeremonyGuidanceCategory,
): string[] {
  return catalog[category].filter((item) => item.isDefault).map((item) => item.text);
}

/**
 * Convierte el texto persistido en BD (`preparationInfo`, `requirements`, `conditions`)
 * a una lista limpia de ítems, preservando compatibilidad con textos planos existentes.
 */
export function parseGuidanceTextToItems(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[•\-*]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 0);
}

/**
 * Serializa una lista de ítems a texto con viñetas limpio para guardar en los campos
 * `preparationInfo`, `requirements` y `conditions` de la ceremonia.
 */
export function serializeGuidanceItemsToText(items: string[]): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of items) {
    const text = raw.replace(/^\s*(?:[•\-*])\s*/, '').trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(`• ${text}`);
  }

  return cleaned.join('\n');
}

/**
 * Convierte la cadena de comodidades de una Maloca (separada por comas, puntos medios o saltos)
 * a una lista limpia de etiquetas editables.
 */
export function parseAmenitiesTextToItems(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[,·\r\n]+/)
    .map((item) => item.replace(/^\s*[•\-*]\s*/, '').replace(/\.$/, '').trim())
    .filter((item) => item.length > 0);
}

/**
 * Serializa la lista de comodidades de una Maloca al formato separado por comas compatible con BD.
 */
export function serializeAmenitiesItemsToText(items: string[]): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of items) {
    const text = raw.replace(/^\s*[•\-*]\s*/, '').trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(text);
  }

  return cleaned.join(', ');
}
