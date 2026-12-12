# Manual de Despliegue en Producción — Suma Kaugsai (*"Vivir Bonito"*)
**Sistema Operativo Destino:** Ubuntu Server **26.04.1 LTS**  
**Arquitectura:** Monorepo (`pnpm` + Turborepo) · Backend **NestJS 10** (puerto `4000`) · Frontend **Next.js 14** (puerto `3000`) · Base de Datos **MariaDB** (`3306`) · Proxy Inverso **Nginx** + **SSL (Let's Encrypt)**

---

## 1. Requisitos del Servidor

| Recurso | Mínimo recomendado | Ideal en producción |
| --- | --- | --- |
| **CPU** | 2 vCPU | 4 vCPU |
| **Memoria RAM** | 2 GB (+ 2 GB Swap) | 4 GB o superior |
| **Almacenamiento** | 30 GB SSD | 60+ GB SSD (fotos, comprobantes y backups) |
| **Sistema Operativo** | Ubuntu Server 26.04.1 LTS (64-bit) | Ubuntu Server 26.04.1 LTS actualizado |
| **Red / DNS** | IP pública fija y dominio apuntando (`A` record) | Dominio principal + `www` apuntando a la IP |

> **Nota sobre DNS:** Antes de emitir el certificado SSL (Paso 10), asegúrate de que tu dominio (por ejemplo `tudominio.com` y `www.tudominio.com`) tenga registros tipo **A** apuntando a la IP pública de tu servidor.

---

## 2. Preparación Inicial y Seguridad del Servidor

Conéctate por SSH a tu servidor Ubuntu 26.04.1 LTS y actualiza el sistema:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git unzip build-essential ca-certificates gnupg ufw fail2ban
```

### 2.1. Configurar zona horaria (Colombia)
```bash
sudo timedatectl set-timezone America/Bogota
timedatectl
```

### 2.2. Crear usuario de despliegue (evitar correr la app como `root`)
```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG sudo deploy
```

### 2.3. Configurar Firewall (UFW)
Permite únicamente SSH (`22`), HTTP (`80`) y HTTPS (`443`). Los puertos `3000`, `4000` y `3306` quedarán cerrados al exterior:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
sudo ufw status
```

> *(Opcional si tu servidor tiene 2 GB de RAM)* Crea 2 GB de memoria Swap para evitar que la compilación de Next.js se quede sin memoria:
> ```bash
> sudo fallocate -l 2G /swapfile
> sudo chmod 600 /swapfile
> sudo mkswap /swapfile
> sudo swapon /swapfile
> echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
> ```

---

## 3. Instalación de Dependencias del Sistema

### 3.1. Instalar Node.js 22 LTS y pnpm 9.15.4
El proyecto exige `Node >= 20` y `pnpm@9.15.4`:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # Debe mostrar v22.x.x

sudo corepack enable
sudo corepack prepare pnpm@9.15.4 --activate
pnpm -v   # Debe mostrar 9.15.4
```

### 3.2. Instalar PM2 (gestor de procesos en segundo plano)
```bash
sudo npm install -g pm2
```

### 3.3. Instalar Nginx y Certbot (SSL gratuito)
```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo systemctl enable --now nginx
```

### 3.4. Instalar y asegurar MariaDB
```bash
sudo apt install -y mariadb-server mariadb-client
sudo systemctl enable --now mariadb
sudo mariadb-secure-installation
```
Durante `mariadb-secure-installation`, responde:
- Switch to unix_socket authentication: `Y`
- Remove anonymous users: `Y`
- Disallow root login remotely: `Y`
- Remove test database: `Y`
- Reload privilege tables now: `Y`

---

## 4. Crear la Base de Datos y Usuario Exclusivo en MariaDB

Nunca uses `root` en producción. Crea la base de datos `suma_kaugsai` y un usuario dedicado con una contraseña robusta (reemplaza `CONTRASEÑA_SEGURA_BD`):

```bash
sudo mariadb << 'EOF'
CREATE DATABASE IF NOT EXISTS suma_kaugsai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'suma_app'@'127.0.0.1' IDENTIFIED BY 'CONTRASEÑA_SEGURA_BD';
GRANT ALL PRIVILEGES ON suma_kaugsai.* TO 'suma_app'@'127.0.0.1';
FLUSH PRIVILEGES;
EOF
```

Verifica que MariaDB escuche solo localmente (`127.0.0.1`) en `/etc/mysql/mariadb.conf.d/50-server.cnf` (`bind-address = 127.0.0.1`).

---

## 5. Preparar Directorios de Aplicación y Almacenamiento Persistente

Separamos el código (`/var/www/suma-kaugsai`) de los archivos subidos por los usuarios (`/var/lib/suma-kaugsai/storage`), para que las fotografías y comprobantes nunca se pierdan al actualizar la aplicación:

```bash
sudo mkdir -p /var/www/suma-kaugsai
sudo mkdir -p /var/lib/suma-kaugsai/storage/private/proofs
sudo mkdir -p /var/lib/suma-kaugsai/storage/public
sudo mkdir -p /var/backups/suma-kaugsai

sudo chown -R deploy:deploy /var/www/suma-kaugsai /var/lib/suma-kaugsai /var/backups/suma-kaugsai
sudo chmod 700 /var/lib/suma-kaugsai/storage/private
```

> **Importante:** En el backend (`MediaService`), las fotos públicas (cabañas, malocas, productos, taitas, avatares y logos) se guardan automáticamente en la carpeta hermana `public` de `PRIVATE_STORAGE_PATH`. Al configurar `PRIVATE_STORAGE_PATH=/var/lib/suma-kaugsai/storage/private`, todo quedará organizado en `/var/lib/suma-kaugsai/storage/{private,public}`.

---

## 6. Subir o Clonar el Código Fuente

Cambia al usuario `deploy`:

```bash
sudo su - deploy
```

### Opción A — Desde repositorio Git (recomendado)
```bash
git clone https://github.com/TU_ORG/SUMA-KAUGSAI.git /var/www/suma-kaugsai
cd /var/www/suma-kaugsai
```

### Opción B — Desde tu PC Windows vía `scp` o `rsync`
Si subes los archivos desde tu computador (excluyendo `node_modules`, `.next`, `dist` y `.env` locales):
```powershell
# Ejecutar desde tu PC Windows (PowerShell):
tar --exclude=node_modules --exclude=.next --exclude=dist --exclude=.env --exclude=apps/backend/.env -czf suma-kaugsai.tar.gz -C C:\Users\jjbur\OneDrive\Documentos\PROYECTOS\SUMA-KAUGSAI .
scp suma-kaugsai.tar.gz deploy@IP_DE_TU_SERVIDOR:/tmp/
```
Y en el servidor Ubuntu:
```bash
tar -xzf /tmp/suma-kaugsai.tar.gz -C /var/www/suma-kaugsai
rm /tmp/suma-kaugsai.tar.gz
cd /var/www/suma-kaugsai
```

---

## 7. Configurar Variables de Entorno de Producción

### 7.1. Generar claves criptográficas únicas
Ejecuta estos comandos en el servidor y guarda los resultados de forma segura:

```bash
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 32)"
echo "JWT_REFRESH_SECRET=$(openssl rand -hex 32)"
echo "WEBHOOK_HMAC_SECRET=$(openssl rand -hex 32)"
echo "HEALTH_DATA_KEK_V1=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")"
```

> **⚠️ CRÍTICO — RESPALDA `HEALTH_DATA_KEK_V1`:** Esta clave cifra los tamizajes de salud y las observaciones privadas de los Taitas (AES-256-GCM). **Guárdala en un gestor de contraseñas o bóveda offline.** Si se pierde, los registros cifrados existentes no podrán descifrarse.

### 7.2. Crear `/var/www/suma-kaugsai/.env` y copiarlo a `apps/backend/.env`
Reemplaza `tudominio.com`, `CONTRASEÑA_SEGURA_BD` y las claves generadas arriba:

```bash
cat > /var/www/suma-kaugsai/.env << 'EOF'
NODE_ENV=production

# --- Base de datos MariaDB ---
MARIADB_HOST=127.0.0.1
MARIADB_PORT=3306
MARIADB_DATABASE=suma_kaugsai
MARIADB_USER=suma_app
MARIADB_PASSWORD=CONTRASEÑA_SEGURA_BD
DATABASE_URL="mysql://suma_app:CONTRASEÑA_SEGURA_BD@127.0.0.1:3306/suma_kaugsai"

# --- Backend (NestJS) ---
BACKEND_PORT=4000
API_PREFIX=api
CORS_ORIGINS=https://tudominio.com,https://www.tudominio.com
SWAGGER_ENABLED=false
LOG_LEVEL=info

# --- Autenticación y Sesiones ---
JWT_ACCESS_SECRET=PEGA_AQUI_JWT_ACCESS_SECRET
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=PEGA_AQUI_JWT_REFRESH_SECRET
JWT_REFRESH_EXPIRES_DAYS=14
COOKIE_SECURE=true
COOKIE_SAME_SITE=lax

# --- Webhooks de Pasarela ---
WEBHOOK_HMAC_SECRET=PEGA_AQUI_WEBHOOK_HMAC_SECRET

# --- Cifrado AES-256-GCM (Datos de Salud y Notas de Taita) ---
HEALTH_DATA_KEK_VERSION=v1
HEALTH_DATA_KEK_V1=PEGA_AQUI_HEALTH_DATA_KEK_V1

# --- Almacenamiento Privado y Público ---
PRIVATE_STORAGE_PATH=/var/lib/suma-kaugsai/storage/private
MAX_UPLOAD_SIZE_MB=5

# --- Frontend (Next.js) ---
FRONTEND_PORT=3000
NEXT_PUBLIC_API_URL=https://tudominio.com/api
NEXT_PUBLIC_SITE_NAME="Suma Kaugsai"
NEXT_PUBLIC_SITE_MOTTO="Vivir Bonito"

# --- Integraciones (actualizar cuando contrates pasarela/SMTP/WhatsApp) ---
PAYMENT_GATEWAY_MODE=sandbox
WOMPI_PUBLIC_KEY=
WOMPI_PRIVATE_KEY=
WOMPI_EVENTS_SECRET=
MERCADOPAGO_ACCESS_TOKEN=
MERCADOPAGO_WEBHOOK_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

EMAIL_PROVIDER=mock
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM="Suma Kaugsai <no-reply@tudominio.com>"

WHATSAPP_PROVIDER=mock
WHATSAPP_API_URL=
WHATSAPP_API_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
EOF

chmod 600 /var/www/suma-kaugsai/.env
cp /var/www/suma-kaugsai/.env /var/www/suma-kaugsai/apps/backend/.env
chmod 600 /var/www/suma-kaugsai/apps/backend/.env
```

> **Nota si pruebas inicialmente por IP sin HTTPS:** temporalmente usa `COOKIE_SECURE=false`, `CORS_ORIGINS=http://IP_DEL_SERVIDOR` y `NEXT_PUBLIC_API_URL=http://IP_DEL_SERVIDOR/api`. Al activar HTTPS con Certbot, vuelve a poner `COOKIE_SECURE=true` y `https://tudominio.com` y recompila el frontend.

### 7.3. Crear `/var/www/suma-kaugsai/apps/frontend/.env.production`
Next.js incrusta las variables `NEXT_PUBLIC_*` durante `next build`:

```bash
cat > /var/www/suma-kaugsai/apps/frontend/.env.production << 'EOF'
NEXT_PUBLIC_API_URL=https://tudominio.com/api
NEXT_PUBLIC_SITE_NAME="Suma Kaugsai"
NEXT_PUBLIC_SITE_MOTTO="Vivir Bonito"
EOF
```

---

## 8. Instalar Dependencias, Migrar BD, Seed y Compilar

Ejecuta en `/var/www/suma-kaugsai` (como usuario `deploy`):

```bash
cd /var/www/suma-kaugsai

# 1. Instalar dependencias del monorepo
pnpm install --frozen-lockfile

# 2. Compilar paquetes compartidos
pnpm --filter @suma-kaugsai/shared-types build
pnpm --filter @suma-kaugsai/shared-validation build

# 3. Generar cliente Prisma y aplicar TODAS las migraciones en modo producción
pnpm db:generate
pnpm db:migrate:deploy

# 4. Cargar permisos, roles (incl. CABIN_ADMIN), categorías y servicios base
pnpm db:seed

# 5. Crear el Superadministrador inicial (usa una contraseña fuerte)
BOOTSTRAP_ADMIN_EMAIL="admin@tudominio.com" \
BOOTSTRAP_ADMIN_PASSWORD="TuPasswordSuperSegura2026!" \
BOOTSTRAP_ADMIN_FIRST_NAME="Jhon" \
BOOTSTRAP_ADMIN_LAST_NAME="Burgos" \
pnpm db:bootstrap-admin

# 6. Compilar Backend y Frontend en modo producción
pnpm --filter @suma-kaugsai/backend build
pnpm --filter @suma-kaugsai/frontend build

# 7. Copiar archivos estáticos requeridos por el modo standalone de Next.js en Linux
cp -r apps/frontend/.next/static apps/frontend/.next/standalone/apps/frontend/.next/static
cp -r apps/frontend/public apps/frontend/.next/standalone/apps/frontend/public
```

> **Importante:** Las variables `BOOTSTRAP_ADMIN_*` solo se pasan puntualmente en ese comando y **no** deben quedar guardadas en `.env`.

---

## 9. Configurar Ejecución Continua con PM2

Crea el archivo `/var/www/suma-kaugsai/ecosystem.config.cjs`:

```bash
cat > /var/www/suma-kaugsai/ecosystem.config.cjs << 'EOF'
module.exports = {
  apps: [
    {
      name: 'suma-kaugsai-backend',
      cwd: '/var/www/suma-kaugsai/apps/backend',
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '700M',
      env: {
        NODE_ENV: 'production',
        BACKEND_PORT: 4000,
      },
    },
    {
      name: 'suma-kaugsai-frontend',
      cwd: '/var/www/suma-kaugsai/apps/frontend/.next/standalone/apps/frontend',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '700M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        HOSTNAME: '127.0.0.1',
      },
    },
  ],
};
EOF
```

Inicia ambos servicios y configura arranque automático al reiniciar Ubuntu:

```bash
pm2 start /var/www/suma-kaugsai/ecosystem.config.cjs
pm2 save
pm2 status
```

Configura el servicio de arranque del sistema (ejecuta el comando `sudo env PATH=...` que te imprimirá `pm2 startup`):
```bash
pm2 startup systemd -u deploy --hp /home/deploy
```

Verifica localmente que ambos respondan antes de pasar a Nginx:
```bash
curl -s http://127.0.0.1:4000/api/health
curl -I http://127.0.0.1:3000
```

---

## 10. Configurar Nginx como Reverse Proxy y Activar HTTPS (Certbot)

Sal del usuario `deploy` (`exit`) o usa `sudo`.

### 10.1. Crear archivo de sitio `/etc/nginx/sites-available/suma-kaugsai`
Reemplaza `tudominio.com` por tu dominio real (o usa `_` si temporalmente accederás por IP):

```bash
sudo tee /etc/nginx/sites-available/suma-kaugsai > /dev/null << 'EOF'
limit_req_zone $binary_remote_addr zone=sk_api_limit:10m rate=20r/s;
limit_req_zone $binary_remote_addr zone=sk_auth_limit:10m rate=10r/m;

server {
    listen 80;
    listen [::]:80;
    server_name tudominio.com www.tudominio.com;

    server_tokens off;
    client_max_body_size 10m;

    # Cabeceras de seguridad
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

    # Rate limit más estricto en autenticación
    location /api/auth/ {
        limit_req zone=sk_auth_limit burst=15 nodelay;
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # API NestJS (incluye /api/media/public/* y /api/payments/*)
    location /api/ {
        limit_req zone=sk_api_limit burst=40 nodelay;
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # Frontend Next.js
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
```

### 10.2. Activar sitio y validar Nginx
```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -sf /etc/nginx/sites-available/suma-kaugsai /etc/nginx/sites-enabled/suma-kaugsai
sudo nginx -t
sudo systemctl reload nginx
```

### 10.3. Emitir certificado SSL gratuito con Let's Encrypt
```bash
sudo certbot --nginx -d tudominio.com -d www.tudominio.com --redirect
```
Verifica la renovación automática:
```bash
sudo certbot renew --dry-run
```

---

## 11. Opción Alternativa: Despliegue con Docker Compose

Si prefieres ejecutar todo en contenedores en tu Ubuntu Server 26.04.1 LTS en lugar de instalación nativa:

1. Instala Docker Engine + Docker Compose plugin:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker deploy
   ```
2. En `docker-compose.yml`, asegúrate de persistir **ambos** directorios de almacenamiento (`storage/private` y `storage/public`) montando el volumen padre `/app/storage`:
   ```yaml
   volumes:
     - app_storage:/app/storage
   ```
3. Configura `.env` en la raíz del proyecto y levanta el stack:
   ```bash
   docker compose up -d --build
   docker compose exec backend pnpm prisma:migrate:deploy
   docker compose exec backend pnpm prisma:seed
   docker compose exec -e BOOTSTRAP_ADMIN_EMAIL="admin@tudominio.com" \
     -e BOOTSTRAP_ADMIN_PASSWORD="TuPasswordSuperSegura2026!" \
     backend pnpm bootstrap:admin
   ```
4. Coloca Nginx + Certbot en el host apuntando al puerto del contenedor (o monta los certificados SSL en Nginx del contenedor).

---

## 12. Backups Automáticos Diarios (Base de Datos + Archivos)

Crea el script `/usr/local/bin/backup-suma-kaugsai.sh`:

```bash
sudo tee /usr/local/bin/backup-suma-kaugsai.sh > /dev/null << 'EOF'
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/suma-kaugsai"
DATE=$(date +%Y-%m-%d_%H-%M)
DB_USER="suma_app"
DB_PASS="CONTRASEÑA_SEGURA_BD"
DB_NAME="suma_kaugsai"

mkdir -p "$BACKUP_DIR"

# 1. Respaldo consistente de MariaDB
mariadb-dump --single-transaction --routines --triggers -h 127.0.0.1 -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" \
  | gzip > "$BACKUP_DIR/db_${DATE}.sql.gz"

# 2. Respaldo de fotos públicas y comprobantes privados
tar -czf "$BACKUP_DIR/storage_${DATE}.tar.gz" -C /var/lib/suma-kaugsai storage

# 3. Retener los últimos 14 días
find "$BACKUP_DIR" -type f -mtime +14 -delete
EOF

sudo chmod 700 /usr/local/bin/backup-suma-kaugsai.sh
```

Prográmalo todos los días a las 2:30 a. m. en el `crontab` de root:
```bash
(sudo crontab -l 2>/dev/null; echo "30 2 * * * /usr/local/bin/backup-suma-kaugsai.sh") | sudo crontab -
```

> **Recomendación adicional:** Sincroniza `/var/backups/suma-kaugsai` periódicamente hacia almacenamiento externo (p. ej. `rclone` a S3 / Backblaze / otro servidor) y mantén tu `HEALTH_DATA_KEK_V1` respaldada por separado.

---

## 13. Cómo Actualizar la Aplicación en el Futuro

Cada vez que subas cambios nuevos al servidor:

```bash
sudo su - deploy
cd /var/www/suma-kaugsai

git pull origin main
pnpm install --frozen-lockfile
pnpm --filter @suma-kaugsai/shared-types build
pnpm --filter @suma-kaugsai/shared-validation build
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed

pnpm --filter @suma-kaugsai/backend build
pnpm --filter @suma-kaugsai/frontend build
cp -r apps/frontend/.next/static apps/frontend/.next/standalone/apps/frontend/.next/static
cp -r apps/frontend/public apps/frontend/.next/standalone/apps/frontend/public

pm2 reload ecosystem.config.cjs
pm2 status
```

---

## 14. Lista de Verificación Post-Despliegue

- [ ] `https://tudominio.com/api/health` responde `{"data":{"status":"ok","database":"connected",...}}`
- [ ] `https://tudominio.com` carga con candado HTTPS válido y los logos de **Suma Kaugsai — Vivir Bonito**
- [ ] Inicio de sesión en `/auth/login` con el Superadministrador creado funciona y mantiene sesión al recargar (`F5`)
- [ ] Subida de una imagen de prueba (en `/admin/configuracion`, `/admin/malocas` o `/admin/cabanas`) se guarda en `/var/lib/suma-kaugsai/storage/public` y se visualiza correctamente
- [ ] `pm2 logs` no muestra errores de conexión a MariaDB ni errores de CORS
- [ ] Backup manual probado ejecutando `sudo /usr/local/bin/backup-suma-kaugsai.sh` y revisando `ls -lh /var/backups/suma-kaugsai`

---

## 15. Solución Rápida de Problemas Comunes

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| **La sesión se cierra al recargar (`F5`)** | `COOKIE_SECURE=true` pero estás entrando por `http://` (sin SSL) | Activa HTTPS con Certbot o pon temporalmente `COOKIE_SECURE=false` en `.env` y reinicia backend (`pm2 restart suma-kaugsai-backend`). |
| **Error `CORS` en consola del navegador** | El dominio en `CORS_ORIGINS` no coincide exactamente (ej. `www` o `https`) | Incluye ambos orígenes (`https://tudominio.com,https://www.tudominio.com`) en `.env` y `apps/backend/.env`, luego reinicia backend. |
| **Imágenes o CSS no cargan en Next.js** | Faltó copiar `.next/static` y `public` al directorio `standalone` | Ejecuta los dos comandos `cp -r` del Paso 8.7 y reinicia `suma-kaugsai-frontend`. |
| **Error `413 Request Entity Too Large` al subir fotos/comprobantes** | Límite por defecto de Nginx (1 MB) | Verifica `client_max_body_size 10m;` en `/etc/nginx/sites-available/suma-kaugsai` y recarga Nginx (`sudo systemctl reload nginx`). |
| **Error de permisos al subir imágenes** | La carpeta `/var/lib/suma-kaugsai/storage` pertenece a `root` | Ejecuta `sudo chown -R deploy:deploy /var/lib/suma-kaugsai`. |
| **Ver logs en tiempo real** | Diagnóstico general | `pm2 logs suma-kaugsai-backend --lines 100` o `pm2 logs suma-kaugsai-frontend --lines 100`. |
