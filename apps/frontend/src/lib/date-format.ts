const WEEKDAYS_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

function parseSafeDate(value: string | Date): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Evita desfase de 1 día en fechas sin hora (AAAA-MM-DD) por zona horaria UTC
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00` : trimmed;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formatea una fecha en español legible: "Lunes 14 de Diciembre 2026".
 */
export function formatHumanDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = parseSafeDate(value);
  if (!date) return String(value);

  const weekday = WEEKDAYS_ES[date.getDay()];
  const day = date.getDate();
  const month = MONTHS_ES[date.getMonth()];
  const year = date.getFullYear();

  return `${weekday} ${day} de ${month} ${year}`;
}

/**
 * Formatea fecha y hora sin segundos en español legible:
 * "Domingo 20 de Diciembre 2026 · 3:00 p. m."
 */
export function formatHumanDateTime(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = parseSafeDate(value);
  if (!date) return String(value);

  const datePart = formatHumanDate(date);
  const timePart = date.toLocaleTimeString('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return `${datePart} · ${timePart}`;
}
