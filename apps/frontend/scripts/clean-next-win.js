const fs = require('fs');
const path = require('path');

/**
 * En Windows bajo carpetas sincronizadas con OneDrive, Next.js 14 falla al arrancar `next dev`
 * con `EINVAL: invalid argument, readlink` cuando OneDrive convierte archivos en `.next` en
 * placeholders/reparse points. Limpiar `.next` antes de iniciar `next dev` evita el bloqueo.
 */
if (process.platform === 'win32') {
  const nextDir = path.join(__dirname, '..', '.next');
  if (fs.existsSync(nextDir)) {
    try {
      fs.rmSync(nextDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      // Si algún archivo sigue bloqueado momentáneamente, Next intentará reutilizarlo
    }
  }
}
