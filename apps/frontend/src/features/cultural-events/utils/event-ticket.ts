import type {
  CulturalEventPublicItem,
  CulturalEventRegistrationItem,
} from '@suma-kaugsai/shared-types';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { formatHumanDateTime } from '@/lib/date-format';
import { generateQrDataUrl } from '@/lib/qr-code';

const MODALITY_LABELS: Record<string, string> = {
  presencial: 'Presencial',
  virtual: 'Virtual',
  hibrido: 'Híbrido (Presencial y Virtual)',
};

const STATUS_LABELS: Record<string, string> = {
  confirmada: 'CONFIRMADA',
  pendiente_pago: 'PENDIENTE DE PAGO',
  lista_espera: 'LISTA DE ESPERA',
  asistio: 'ASISTENCIA REGISTRADA',
  cancelada: 'CANCELADA',
};

export interface EventTicketData {
  code: string;
  status: string;
  eventTitle: string;
  categoryName: string;
  modality: string;
  startAt: string;
  endAt?: string | null;
  locationName: string;
  city: string;
  department?: string | null;
  addressDetails?: string | null;
  streamUrl?: string | null;
  organizerName: string;
  organizerWhatsapp?: string | null;
  guestFullName: string;
  guestEmail: string;
  guestPhone?: string | null;
  attendeesCount: number;
  isFree: boolean;
  totalAmount: number;
  requirements?: string | null;
  notes?: string | null;
}

export function buildEventTicketData(
  registration: CulturalEventRegistrationItem,
  event?: CulturalEventPublicItem | null,
): EventTicketData {
  return {
    code: registration.code,
    status: registration.status,
    eventTitle: event?.title ?? registration.eventTitle,
    categoryName: event?.category.name ?? 'Evento Cultural',
    modality: event?.modality ?? 'presencial',
    startAt: event?.startAt ?? registration.eventStartAt,
    endAt: event?.endAt ?? null,
    locationName: event?.locationName ?? 'Suma Kaugsai',
    city: event?.city ?? 'Putumayo',
    department: event?.department ?? null,
    addressDetails: event?.addressDetails ?? null,
    streamUrl: event?.streamUrl ?? null,
    organizerName: event?.organizer.name ?? 'Agenda Cultural Suma Kaugsai',
    organizerWhatsapp: event?.organizer.contactWhatsapp ?? null,
    guestFullName: registration.guestFullName,
    guestEmail: registration.guestEmail,
    guestPhone: registration.guestPhone,
    attendeesCount: registration.attendeesCount,
    isFree: event ? event.isFree : registration.totalAmount <= 0,
    totalAmount: registration.totalAmount,
    requirements: event?.requirements ?? null,
    notes: registration.notes,
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Genera y descarga un ticket PNG de alta resolución con la identidad de Suma Kaugsai,
 * código QR real de verificación al ingreso y toda la información del evento.
 */
export async function downloadEventTicketPng(data: EventTicketData): Promise<void> {
  const width = 1080;
  const height = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Fondo exterior crema cálido
  ctx.fillStyle = '#F3EFE6';
  ctx.fillRect(0, 0, width, height);

  // Tarjeta principal del ticket
  const padX = 56;
  const cardX = padX;
  const cardY = 48;
  const cardW = width - padX * 2;
  const cardH = height - 96;

  ctx.save();
  ctx.shadowColor = 'rgba(28, 56, 42, 0.14)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Cabecera verde bosque
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 250, 32);
  ctx.clip();
  ctx.fillStyle = '#1F4037';
  ctx.fillRect(cardX, cardY, cardW, 250);
  // Borde inferior ocre
  ctx.fillStyle = '#D49B35';
  ctx.fillRect(cardX, cardY + 240, cardW, 10);
  ctx.restore();
  // Cuadrar esquinas inferiores de cabecera
  ctx.fillStyle = '#1F4037';
  ctx.fillRect(cardX, cardY + 200, cardW, 40);
  ctx.fillStyle = '#D49B35';
  ctx.fillRect(cardX, cardY + 240, cardW, 8);

  // Textos de cabecera
  const innerX = cardX + 52;
  const innerW = cardW - 104;

  ctx.fillStyle = '#E8C574';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('SUMA KAUGSAI · "VIVIR BONITO"', innerX, cardY + 62);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('TICKET DE ENTRADA', innerX, cardY + 118);

  // Insignia categoría y estado
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  drawRoundedRect(ctx, innerX, cardY + 148, Math.min(480, innerW - 240), 46, 23);
  ctx.fill();
  ctx.fillStyle = '#F8F5EF';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.categoryName.slice(0, 36), innerX + 20, cardY + 178);

  const statusText = STATUS_LABELS[data.status] ?? data.status.toUpperCase();
  const statusBg = data.status === 'confirmada' || data.status === 'asistio' ? '#16A34A' : '#D97706';
  const statusW = 240;
  drawRoundedRect(ctx, cardX + cardW - 52 - statusW, cardY + 148, statusW, 46, 23);
  ctx.fillStyle = statusBg;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(statusText, cardX + cardW - 52 - statusW / 2, cardY + 177);
  ctx.textAlign = 'left';

  // Título del evento
  let y = cardY + 305;
  ctx.fillStyle = '#1F4037';
  ctx.font = 'bold 34px Georgia, serif';
  const titleLines = wrapCanvasText(ctx, data.eventTitle, innerW, 3);
  for (const line of titleLines) {
    ctx.fillText(line, innerX, y);
    y += 44;
  }

  y += 12;

  // Bloque Fecha y Lugar
  const boxY = y;
  drawRoundedRect(ctx, innerX, boxY, innerW, 255, 20);
  ctx.fillStyle = '#F8F5EF';
  ctx.fill();
  ctx.strokeStyle = 'rgba(31, 64, 55, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let by = boxY + 40;
  ctx.fillStyle = '#8C5E3C';
  ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('FECHA Y HORARIO', innerX + 28, by);
  by += 32;
  ctx.fillStyle = '#1F2937';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Inicio: ${formatHumanDateTime(data.startAt)}`, innerX + 28, by);
  if (data.endAt) {
    by += 30;
    ctx.fillStyle = '#4B5563';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Fin: ${formatHumanDateTime(data.endAt)}`, innerX + 28, by);
  }

  by += 44;
  ctx.fillStyle = '#8C5E3C';
  ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('LUGAR Y MODALIDAD', innerX + 28, by);
  by += 32;
  ctx.fillStyle = '#1F2937';
  ctx.font = '600 21px system-ui, -apple-system, sans-serif';
  const placeText = `${MODALITY_LABELS[data.modality] ?? data.modality} · ${data.locationName} (${data.city}${data.department ? `, ${data.department}` : ''})`;
  const placeLines = wrapCanvasText(ctx, placeText, innerW - 56, 2);
  for (const pl of placeLines) {
    ctx.fillText(pl, innerX + 28, by);
    by += 28;
  }
  if (data.addressDetails) {
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 18px system-ui, -apple-system, sans-serif';
    const addrLines = wrapCanvasText(ctx, data.addressDetails, innerW - 56, 1);
    ctx.fillText(addrLines[0] ?? '', innerX + 28, by + 2);
  }

  y = boxY + 295;

  // Datos del asistente y aporte (2 columnas)
  const colW = (innerW - 30) / 2;
  const drawField = (x: number, fy: number, label: string, val: string) => {
    ctx.fillStyle = '#8C5E3C';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), x, fy);
    ctx.fillStyle = '#1F2937';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    const wrapped = wrapCanvasText(ctx, val, colW, 2);
    wrapped.forEach((l, i) => ctx.fillText(l, x, fy + 30 + i * 26));
  };

  drawField(innerX, y, 'Asistente titular', data.guestFullName);
  drawField(innerX + colW + 30, y, 'Cupos y aporte', `${data.attendeesCount} cupo(s) · ${data.isFree ? 'Gratuito' : formatCurrencyCOP(data.totalAmount)}`);
  y += 92;

  drawField(innerX, y, 'Correo de registro', data.guestEmail);
  drawField(
    innerX + colW + 30,
    y,
    'Organiza',
    data.organizerWhatsapp ? `${data.organizerName} (${data.organizerWhatsapp})` : data.organizerName,
  );
  y += 92;

  if (data.requirements) {
    ctx.fillStyle = '#8C5E3C';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('RECOMENDACIONES Y REQUISITOS', innerX, y);
    y += 28;
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 19px system-ui, -apple-system, sans-serif';
    const reqLines = wrapCanvasText(ctx, data.requirements, innerW, 3);
    for (const rl of reqLines) {
      ctx.fillText(rl, innerX, y);
      y += 26;
    }
  }

  // Línea perforada divisoria de ticket con muescas laterales
  const tearY = cardY + cardH - 332;
  ctx.save();
  ctx.strokeStyle = 'rgba(31, 64, 55, 0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX + 34, tearY);
  ctx.lineTo(cardX + cardW - 34, tearY);
  ctx.stroke();
  ctx.restore();

  // Muescas circulares izquierda y derecha
  ctx.fillStyle = '#F3EFE6';
  ctx.beginPath();
  ctx.arc(cardX, tearY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, tearY, 26, 0, Math.PI * 2);
  ctx.fill();

  // Sección inferior: Código de confirmación + Código QR real de ingreso
  const codeBoxY = tearY + 34;
  const codeBoxH = 220;
  drawRoundedRect(ctx, innerX, codeBoxY, innerW, codeBoxH, 20);
  ctx.fillStyle = '#F8F5EF';
  ctx.fill();
  ctx.strokeStyle = '#D49B35';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const qrSize = 180;
  const qrX = innerX + innerW - qrSize - 24;
  const qrY = codeBoxY + (codeBoxH - qrSize) / 2;

  // Fondo blanco con borde fino para garantizar lectura óptima del QR
  drawRoundedRect(ctx, qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = 'rgba(31, 64, 55, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  try {
    const qrDataUrl = await generateQrDataUrl(`SUMA:EVT:${data.code}`, qrSize * 2);
    await new Promise<void>((resolve, reject) => {
      const qrImg = new Image();
      qrImg.onload = () => {
        ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
        resolve();
      };
      qrImg.onerror = () => reject(new Error('QR load error'));
      qrImg.src = qrDataUrl;
    });
  } catch {
    // Si falla el render del QR, el código impreso sigue siendo válido
  }

  const textCenterX = innerX + (innerW - qrSize - 44) / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C5E3C';
  ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('CÓDIGO QR Y CONFIRMACIÓN DE INGRESO', textCenterX, codeBoxY + 56);

  ctx.fillStyle = '#1F4037';
  ctx.font = 'bold 40px Consolas, "Courier New", monospace';
  ctx.fillText(data.code, textCenterX, codeBoxY + 118);

  ctx.fillStyle = '#4B5563';
  ctx.font = '500 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Presenta este QR al llegar para validar tu asistencia al instante',
    textCenterX,
    codeBoxY + 164,
  );

  ctx.fillStyle = '#6B7280';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Suma Kaugsai — Agenda Cultural Viva · Presenta este ticket desde tu celular o impreso',
    width / 2,
    cardY + cardH - 32,
  );
  ctx.textAlign = 'left';

  const link = document.createElement('a');
  link.download = `Ticket-${data.code}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Abre una vista limpia lista para imprimir o guardar como PDF del ticket con código QR real.
 */
export async function printEventTicketPdf(data: EventTicketData): Promise<void> {
  let qrDataUrl = '';
  try {
    qrDataUrl = await generateQrDataUrl(`SUMA:EVT:${data.code}`, 280);
  } catch {
    qrDataUrl = '';
  }

  const win = window.open('', '_blank', 'width=820,height=960');
  if (!win) return;

  const statusText = STATUS_LABELS[data.status] ?? data.status.toUpperCase();
  const priceText = data.isFree ? 'Gratuito' : formatCurrencyCOP(data.totalAmount);
  const place = `${MODALITY_LABELS[data.modality] ?? data.modality} · ${data.locationName} (${data.city}${data.department ? `, ${data.department}` : ''})`;

  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Ticket ${escapeHtml(data.code)} — Suma Kaugsai</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #f3efe6; color: #1f2937; margin: 0; padding: 28px; }
    .ticket { max-width: 680px; margin: 0 auto; background: #fff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(31,64,55,0.14); border: 1px solid rgba(31,64,55,0.15); }
    .header { background: #1f4037; color: #fff; padding: 24px 32px; border-bottom: 5px solid #d49b35; }
    .brand { font-size: 12px; letter-spacing: 0.18em; color: #e8c574; font-weight: 700; text-transform: uppercase; }
    .header h1 { margin: 6px 0 10px; font-family: Georgia, serif; font-size: 26px; }
    .badges { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; background: rgba(255,255,255,0.18); color: #fff; }
    .badge-status { background: #16a34a; }
    .body { padding: 26px 32px; }
    .title { font-family: Georgia, serif; font-size: 24px; color: #1f4037; margin: 0 0 16px; }
    .box { background: #f8f5ef; border: 1px solid rgba(31,64,55,0.12); border-radius: 14px; padding: 16px 20px; margin-bottom: 18px; }
    .label { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8c5e3c; text-transform: uppercase; margin-bottom: 4px; }
    .val { font-size: 14px; font-weight: 600; color: #1f2937; margin: 0 0 6px; }
    .sub { font-size: 13px; color: #4b5563; margin: 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    .tear { border-top: 2px dashed rgba(31,64,55,0.28); margin: 22px 0; }
    .code-box { display: flex; align-items: center; justify-content: space-between; gap: 20px; background: #f8f5ef; border: 2px solid #d49b35; border-radius: 14px; padding: 16px 22px; }
    .code-info { flex: 1; text-align: left; }
    .code { font-family: Consolas, monospace; font-size: 26px; font-weight: 800; color: #1f4037; letter-spacing: 0.05em; margin: 6px 0; }
    .qr-wrap { background: #fff; padding: 8px; border-radius: 10px; border: 1px solid rgba(31,64,55,0.15); }
    .qr-wrap img { display: block; width: 132px; height: 132px; }
    .footer { text-align: center; font-size: 12px; color: #6b7280; margin-top: 16px; }
    @media print { body { background: #fff; padding: 0; } .ticket { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="header">
      <div class="brand">Suma Kaugsai · "Vivir Bonito"</div>
      <h1>Ticket de Entrada</h1>
      <div class="badges">
        <span class="badge">${escapeHtml(data.categoryName)}</span>
        <span class="badge badge-status">${escapeHtml(statusText)}</span>
      </div>
    </div>
    <div class="body">
      <h2 class="title">${escapeHtml(data.eventTitle)}</h2>
      <div class="box">
        <div class="label">Fecha y horario</div>
        <p class="val">Inicio: ${escapeHtml(formatHumanDateTime(data.startAt))}</p>
        ${data.endAt ? `<p class="sub">Fin: ${escapeHtml(formatHumanDateTime(data.endAt))}</p>` : ''}
        <div class="label" style="margin-top:14px;">Lugar y modalidad</div>
        <p class="val">${escapeHtml(place)}</p>
        ${data.addressDetails ? `<p class="sub">${escapeHtml(data.addressDetails)}</p>` : ''}
      </div>
      <div class="grid">
        <div>
          <div class="label">Asistente titular</div>
          <p class="val">${escapeHtml(data.guestFullName)}</p>
          <p class="sub">${escapeHtml(data.guestEmail)}${data.guestPhone ? ` · ${escapeHtml(data.guestPhone)}` : ''}</p>
        </div>
        <div>
          <div class="label">Cupos y aporte</div>
          <p class="val">${data.attendeesCount} cupo(s) · ${escapeHtml(priceText)}</p>
          <p class="sub">Organiza: ${escapeHtml(data.organizerName)}</p>
        </div>
      </div>
      ${
        data.requirements
          ? `<div class="box"><div class="label">Recomendaciones y requisitos</div><p class="sub">${escapeHtml(data.requirements)}</p></div>`
          : ''
      }
      <div class="tear"></div>
      <div class="code-box">
        <div class="code-info">
          <div class="label">Código QR y confirmación (presentar al ingreso)</div>
          <div class="code">${escapeHtml(data.code)}</div>
          <p class="sub">Escanea este QR en el ingreso para registrar tu asistencia al instante.</p>
        </div>
        ${qrDataUrl ? `<div class="qr-wrap"><img src="${qrDataUrl}" alt="QR ${escapeHtml(data.code)}" /></div>` : ''}
      </div>
      <p class="footer">Suma Kaugsai — Agenda Cultural Viva · Presenta este ticket desde tu celular o impreso.</p>
    </div>
  </div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
