import QRCode from 'qrcode';

export async function generateQrDataUrl(content: string, width = 320): Promise<string> {
  return QRCode.toDataURL(content, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1F4037',
      light: '#FFFFFF',
    },
  });
}

export async function downloadQrPosterPng(params: {
  badge?: string;
  title: string;
  subtitle?: string;
  qrValue: string;
  displayCodeOrUrl: string;
  footerNote?: string;
  fileName: string;
}): Promise<void> {
  const width = 900;
  const height = 1140;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#F8F5EF';
  ctx.fillRect(0, 0, width, height);

  // Cabecera verde bosque
  ctx.fillStyle = '#1F4037';
  ctx.fillRect(0, 0, width, 210);
  ctx.fillStyle = '#D49B35';
  ctx.fillRect(0, 202, width, 8);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#E8C574';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('SUMA KAUGSAI · "VIVIR BONITO"', width / 2, 72);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText((params.badge || 'ACCESO RÁPIDO QR').toUpperCase(), width / 2, 134);

  if (params.subtitle) {
    ctx.fillStyle = '#E5E7EB';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(params.subtitle.slice(0, 62), width / 2, 178);
  }

  // Título centrado con salto de línea
  ctx.fillStyle = '#1F4037';
  ctx.font = 'bold 32px Georgia, serif';
  const words = params.title.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > width - 110 && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= 2) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < 2) lines.push(cur);
  lines.forEach((l, i) => ctx.fillText(l, width / 2, 278 + i * 42));

  // Caja blanca + QR real
  const qrSize = 480;
  const qrX = (width - qrSize) / 2;
  const qrY = 365;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#D49B35';
  ctx.lineWidth = 4;
  ctx.fillRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
  ctx.strokeRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);

  const dataUrl = await generateQrDataUrl(params.qrValue, qrSize);
  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
      resolve();
    };
    img.onerror = () => reject(new Error('No se pudo renderizar QR'));
    img.src = dataUrl;
  });

  ctx.fillStyle = '#1F4037';
  ctx.font = 'bold 24px Consolas, "Courier New", monospace';
  ctx.fillText(params.displayCodeOrUrl.slice(0, 56), width / 2, qrY + qrSize + 76);

  ctx.fillStyle = '#4B5563';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    params.footerNote || 'Escanea con la cámara de tu celular para acceder al instante',
    width / 2,
    height - 70,
  );

  const link = document.createElement('a');
  link.download = `${params.fileName}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
