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
git clone https://github.com/jjburgose/suma-kaugsai.git /var/www/suma-kaugsai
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

APP_PUBLIC_URL=https://tudominio.com
EMAIL_PROVIDER=mock
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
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

Configura el servicio de arranque automático en Ubuntu (ejecutar desde tu usuario con `sudo`, por ejemplo `pioxii`, **sin** necesitar clave para `deploy`):
```bash
sudo -u deploy pm2 save
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u deploy --hp /home/deploy
sudo systemctl enable mariadb apache2 pm2-deploy
sudo systemctl is-enabled mariadb apache2 pm2-deploy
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

## 10B. Alternativa: Usar Apache2 como Reverse Proxy (si ya tienes Apache instalado)

Si tu servidor ya tiene **Apache2** escuchando en los puertos `80`/`443`, **no uses Nginx** (entran en conflicto por el mismo puerto). Usa Apache2 directamente:

### 10B.1. Desactivar/quitar Nginx (si lo instalaste y falló al iniciar)
```bash
sudo systemctl stop nginx 2>/dev/null || true
sudo systemctl disable nginx 2>/dev/null || true
sudo apt remove --purge -y nginx nginx-common
sudo apt autoremove -y
```

### 10B.2. Habilitar módulos de Reverse Proxy en Apache2 y permitirlo en UFW
```bash
sudo a2enmod proxy proxy_http proxy_wstunnel headers rewrite ssl
sudo ufw allow 'Apache Full'
```

### 10B.3. Crear VirtualHost `/etc/apache2/sites-available/suma-kaugsai.conf`
Reemplaza `tudominio.com` por tu dominio (o subdominio, p. ej. `sumakaugsai.tudominio.com`):

```bash
sudo tee /etc/apache2/sites-available/suma-kaugsai.conf > /dev/null << 'EOF'
<VirtualHost *:80>
    ServerName tudominio.com
    ServerAlias www.tudominio.com

    ProxyPreserveHost On
    ProxyRequests Off
    ProxyTimeout 60
    LimitRequestBody 10485760

    # Cabeceras de seguridad (camera=(self) permite escáner QR en /admin/eventos-culturales)
    Header always set X-Frame-Options "SAMEORIGIN"
    Header always set X-Content-Type-Options "nosniff"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
    Header always set Permissions-Policy "camera=(self), microphone=(), geolocation=()"

    # Bloquear escaneos de bots a Server Actions (la app no usa Next-Action)
    RewriteEngine On
    RewriteCond %{HTTP:Next-Action} .+
    RewriteRule ^ - [F,L]

    # Backend NestJS (/api/*) — DEBE ir antes que "/"
    ProxyPass /api/ http://127.0.0.1:4000/api/
    ProxyPassReverse /api/ http://127.0.0.1:4000/api/

    # Frontend Next.js (/)
    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/

    ErrorLog ${APACHE_LOG_DIR}/suma-kaugsai-error.log
    CustomLog ${APACHE_LOG_DIR}/suma-kaugsai-access.log combined
</VirtualHost>
EOF
```

### 10B.4. Activar el sitio y recargar Apache2
```bash
sudo a2ensite suma-kaugsai.conf
sudo apache2ctl configtest
sudo systemctl reload apache2
```

### 10B.5. Acceso temporal por IP pública en puerto `8080` (sin afectar otros sitios en puerto `80`)
Si tu servidor ya aloja otros sitios en Apache2 y el DNS de `sumakaugsai.nexuscloud.com.co` aún no se ha propagado, puedes habilitar temporalmente el puerto `8080`:

```bash
sudo ufw allow 8080/tcp
grep -q "Listen 8080" /etc/apache2/ports.conf || echo "Listen 8080" | sudo tee -a /etc/apache2/ports.conf
```
Agrega un bloque `<VirtualHost *:8080>` con los mismos `ProxyPass /api/` y `ProxyPass /` en `/etc/apache2/sites-available/sumakaugsai.nexuscloud.com.co.conf`, ajusta temporalmente en `.env`, `apps/backend/.env` y `apps/frontend/.env.production`:
```env
CORS_ORIGINS=http://IP_PUBLICA:8080,https://sumakaugsai.nexuscloud.com.co
COOKIE_SECURE=false
NEXT_PUBLIC_API_URL=http://IP_PUBLICA:8080/api
```
Recompila el frontend, copia `static`/`public` al `standalone` y ejecuta `pm2 reload ecosystem.config.cjs`.

### 10B.6. Activar HTTPS gratuito con Certbot para Apache (cuando el DNS resuelva)
> **Nota importante sobre DNS en cPanel (Zone Editor):** crea el registro `A` de `sumakaugsai.nexuscloud.com.co.` dentro de la **zona del dominio principal** (`nexuscloud.com.co`), NO como una zona DNS independiente del subdominio. Antes de correr Certbot, verifica que los servidores DNS autoritativos ya respondan tu IP:
> ```bash
> dig +short nexuscloud.com.co NS
> dig @8.8.8.8 +short sumakaugsai.nexuscloud.com.co A
> ```

```bash
sudo apt install -y certbot python3-certbot-apache
sudo certbot --apache -d sumakaugsai.nexuscloud.com.co --redirect
```

Luego agrega `RequestHeader set X-Forwarded-Proto "https"` dentro del bloque `<VirtualHost *:443>` generado por Certbot y recarga Apache2:
```bash
sudo sed -i '/ProxyPreserveHost On/a \    RequestHeader set X-Forwarded-Proto "https"' /etc/apache2/sites-available/sumakaugsai.nexuscloud.com.co-le-ssl.conf
sudo apache2ctl configtest
sudo systemctl reload apache2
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

## 13. Cómo Actualizar la Aplicación en el Futuro (Script Automatizado)

El repositorio incluye el script reutilizable [`scripts/deploy-update.sh`](../scripts/deploy-update.sh), instalado en el servidor como `/usr/local/bin/update-suma-kaugsai.sh`.

### Opción recomendada (1 solo comando)

Conectado por SSH como `pioxii` (el script cambia automáticamente al usuario `deploy`):
```bash
sudo /usr/local/bin/update-suma-kaugsai.sh
```

O directamente como usuario `deploy`:
```bash
/usr/local/bin/update-suma-kaugsai.sh
```

**¿Qué automatiza el script?**
1. Bloqueo con `flock` para evitar dos despliegues simultáneos y verificación de que no existan cambios rastreados sin commitear.
2. `git fetch` + `git pull --ff-only origin main` mostrando el resumen de commits aplicados.
3. `pnpm install --frozen-lockfile` y compilación de `@suma-kaugsai/shared-types` y `@suma-kaugsai/shared-validation`.
4. `pnpm db:generate`, `pnpm db:migrate:deploy` y `pnpm db:seed` (idempotente).
5. Compilación de backend NestJS y frontend Next.js + limpieza y copia segura de `.next/static` y `public` al bundle `standalone`.
6. `pm2 reload ecosystem.config.cjs --update-env` + `pm2 save` + verificación local de salud (`127.0.0.1:4000/api/health` y `127.0.0.1:3000/`).

**Opciones útiles del script:**
- `--skip-seed`: omite el seed si solo subiste cambios de UI.
- `--skip-install`: omite `pnpm install` si no cambió `pnpm-lock.yaml`.
- `--skip-frontend`: despliegue rápido solo de backend.
- `--branch <rama>`: despliega una rama distinta a `main`.
- Si alguna vez se actualiza el propio script en Git, sincroniza la copia instalada con:
  ```bash
  sudo install -m 755 /var/www/suma-kaugsai/scripts/deploy-update.sh /usr/local/bin/update-suma-kaugsai.sh
  ```

### Procedimiento manual de referencia (si necesitas ejecutar paso a paso)

```bash
sudo su - deploy
cd /var/www/suma-kaugsai

git pull --ff-only origin main
pnpm install --frozen-lockfile
pnpm --filter @suma-kaugsai/shared-types build
pnpm --filter @suma-kaugsai/shared-validation build
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
# Opcional: cargar o actualizar los 6 datos de prueba idempotentes por servicio (usar clave fuerte)
# DEMO_SEED_PASSWORD='TuPasswordDemoFuerte2026!' pnpm db:seed:demo

pnpm --filter @suma-kaugsai/backend build
pnpm --filter @suma-kaugsai/frontend build
rm -rf apps/frontend/.next/standalone/apps/frontend/.next/static
cp -r apps/frontend/.next/static apps/frontend/.next/standalone/apps/frontend/.next/static
rm -rf apps/frontend/.next/standalone/apps/frontend/public
cp -r apps/frontend/public apps/frontend/.next/standalone/apps/frontend/public

pm2 reload ecosystem.config.cjs --update-env
pm2 save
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
| **Login dice `INVALID_CREDENTIALS` tras `bootstrap-admin`** | La contraseña contenía caracteres especiales (`*`, `$`, `!`) entre comillas dobles en Bash, o el usuario ya existía con otra contraseña (`bootstrap-admin` no sobrescribe claves existentes) | Usa **comillas simples** (`'...'`) al pasar `BOOTSTRAP_ADMIN_PASSWORD`, o actualiza el hash Argon2id desde `/var/www/suma-kaugsai/apps/backend` con `PrismaClient` + `@node-rs/argon2`. |
| **Certbot falla con `NXDOMAIN`** | El registro `A` del subdominio no existe en la zona padre (`nexuscloud.com.co`) o se creó en una zona separada en cPanel | Verifica con `dig +short nexuscloud.com.co NS` y crea el registro `A` dentro de **Manage Zone → `nexuscloud.com.co`**. |
| **Ver logs en tiempo real** | Diagnóstico general | `pm2 logs suma-kaugsai-backend --lines 100` o `pm2 logs suma-kaugsai-frontend --lines 100`. |

---

## 16. Datos de Conexión SSH y Estado Actual del Servidor de Producción

> **Fecha de última actualización del repositorio:** 21 de diciembre de 2026  
> **Estado general:** En línea y verificado sobre **HTTPS** en **`https://sumakaugsai.nexuscloud.com.co`** (`HTTP/1.1 200 OK` y `/api/health` con `database: "connected"`).

### A. Ficha de Conexión SSH y Rutas del Servidor (para próximos despliegues)

| Parámetro | Valor |
| --- | --- |
| **Dominio público (HTTPS)** | `https://sumakaugsai.nexuscloud.com.co` |
| **API Healthcheck** | `https://sumakaugsai.nexuscloud.com.co/api/health` |
| **IP pública (SSH)** | `185.240.88.10` (puerto `22`) |
| **IP interna (LAN del servidor)** | `192.168.101.2` (hostname `pioxiiweb`) |
| **Sistema operativo** | Ubuntu Server `26.04.1 LTS` |
| **Usuario SSH** | `pioxii` |
| **Autenticación SSH** | Llave privada Ed25519 en formato PuTTY (`PuttyPrivEdDsaKey.ppk`) — *conservar fuera de Git* |
| **Escalamiento administrativo** | `sudo -i` (contraseña `sudo` de `pioxii` almacenada de forma privada fuera del repositorio) |
| **Usuario de ejecución de la app** | `deploy` (`sudo su - deploy`) |
| **Ruta del proyecto** | `/var/www/suma-kaugsai` (rama `main`) |
| **Almacenamiento de archivos** | `/var/lib/suma-kaugsai/storage` (`public/` y `private/`) |
| **Procesos PM2 (`pm2-deploy`)** | `suma-kaugsai-backend` (`:4000`) y `suma-kaugsai-frontend` (`:3000`) |
| **VirtualHost Apache HTTP / temporal** | `/etc/apache2/sites-available/sumakaugsai.nexuscloud.com.co.conf` |
| **VirtualHost Apache HTTPS (`:443`)** | `/etc/apache2/sites-available/sumakaugsai.nexuscloud.com.co-le-ssl.conf` |
| **Certificado SSL (Let's Encrypt)** | `/etc/letsencrypt/live/sumakaugsai.nexuscloud.com.co/{fullchain.pem,privkey.pem}` |
| **Vigencia actual del certificado SSL** | Hasta **2027-03-13** (emitido por desafío manual **DNS-01** con cuenta Certbot `64bcfb3e7b68f3ae68cf32e724d2eb97`) |
| **Logs Apache** | `/var/log/apache2/suma-kaugsai-error.log` y `suma-kaugsai-access.log` |
| **Script de actualización rápida** | `/usr/local/bin/update-suma-kaugsai.sh` (versionado en `scripts/deploy-update.sh`) |
| **Base de datos** | MariaDB local (`127.0.0.1:3306`, BD `suma_kaugsai`, **12 migraciones Prisma en `main`**) |

**Conexión rápida desde Windows (PuTTY o terminal OpenSSH):**
- **Con PuTTY:** Host `pioxii@185.240.88.10`, puerto `22`, *Connection → SSH → Auth → Credentials → Private key file*: seleccionar `PuttyPrivEdDsaKey.ppk`.
- **Una vez dentro del servidor, para desplegar cambios nuevos desde `origin/main` en 1 comando:**
  ```bash
  sudo /usr/local/bin/update-suma-kaugsai.sh
  ```
  *(Ejecuta automáticamente todo el flujo bajo el usuario `deploy`: `git pull --ff-only`, `pnpm install`, compilación de paquetes/backend/frontend, migraciones Prisma, seed idempotente, sincronización `standalone`, `pm2 reload --update-env`, `pm2 save` y verificación local de salud).*

### B. Estado de Infraestructura, Dominio y Seguridad

La aplicación incluye el **Marketplace Multi-Tienda Artesanal y Cabañas** (con secciones independientes para `/admin/cabanas`, `/admin/cabanas/reservas`, `/admin/cabanas/entidades` y `/admin/cabanas/servicios`), la **expansión de Eventos Culturales, Limpias Espirituales y Memorias**, **códigos QR reales y check-in**, historial y previsualización de **pagos y comprobantes privados** en `/mi-cuenta` y paneles administrativos (`scope=mine` en consultas personales), el sistema **Global → Tienda → Producto de permisos especiales con vigencia automática de 30 días y comisión diferencial por ítem** (con propagación global en vivo y bloqueo visual sin doble cobro), pestaña dedicada de **Imágenes** en modales de tiendas/entidades, y el **motor de correo transaccional SMTP híbrido (formulario en caliente + `SMTP_PASSWORD` exclusivo en `.env`) + verificación híbrida (OTP 6 dígitos + enlace 1 clic) por tipo de usuario** (**12 migraciones Prisma**, 145 permisos, 8 roles, 14/14 suites y 80/80 pruebas unitarias aprobadas), con arranque automático (`mariadb`, `apache2`, `pm2-deploy`):

- [x] **Pipeline CI/CD en GitHub Actions y Calidad (Fase 8):** configurado `.github/workflows/ci.yml` (ESLint real `--max-warnings=0` en backend, typecheck y lint frontend/móvil, 14 suites unitarias / 80 pruebas, 7 suites de integración contra MariaDB 11.4 y 18 pruebas E2E con Playwright).
- [x] **Script automatizado de actualización en producción:** `scripts/deploy-update.sh` instalado en `/usr/local/bin/update-suma-kaugsai.sh` (ejecuta despliegues seguros bajo el usuario `deploy`).
- [x] **Registro DNS `A`** de `sumakaugsai.nexuscloud.com.co` apuntando a `185.240.88.10` verificado globalmente.
- [x] **Certificado HTTPS Let's Encrypt emitido** y activo en `/etc/apache2/sites-available/sumakaugsai.nexuscloud.com.co-le-ssl.conf` (`:443`, `RequestHeader set X-Forwarded-Proto "https"` y cabeceras de seguridad).
- [x] **Variables de entorno en HTTPS** (`CORS_ORIGINS=https://sumakaugsai.nexuscloud.com.co`, `COOKIE_SECURE=true`, `NEXT_PUBLIC_API_URL=https://sumakaugsai.nexuscloud.com.co/api`), frontend recompilado y PM2 recargado.
- [ ] **Renovación automática SSL / Puerto 80 del router:** Actualmente el router/ONT intercepta el puerto externo `80` (`Boa/0.93.15`), por lo que el certificado se emitió por DNS-01 y **no** se renovará automáticamente. Antes del **2027-03-13**, redirigir el puerto `80 → 192.168.101.2:80` en el router y ejecutar `sudo certbot --apache -d sumakaugsai.nexuscloud.com.co` (recomendado también para el resto de dominios del servidor), o renovar manualmente vía DNS-01.
- [x] **Redirección de puerto `8080` → HTTPS (`301`):** `<VirtualHost *:8080>` en `sumakaugsai.nexuscloud.com.co.conf` redirige permanentemente a `https://sumakaugsai.nexuscloud.com.co/` para mantener compatibilidad automática con APKs instalados previamente (evitando bloqueos CORS/cookies de HTTP → HTTPS). Se puede cerrar el puerto `8080` cuando todos los dispositivos migren al APK `1.0.1+`.
- [ ] **Activar backups automáticos diarios** (Paso 12: script `/usr/local/bin/backup-suma-kaugsai.sh` + `crontab`) y respaldar en lugar seguro externo la clave **`HEALTH_DATA_KEK_V1`** (que cifra tamizajes de salud, notas privadas de Taitas y números de cuentas bancarias de aliados).
- [ ] **Rotar contraseñas temporales y llaves de despliegue** cuando finalicen las pruebas y socialización.

### C. Integraciones Comerciales y Operativas Pendientes para Lanzamiento Comercial
- [ ] **Pasarela de pagos en línea (Wompi / Mercado Pago / Stripe):** completar afiliación comercial, cambiar `PAYMENT_GATEWAY_MODE=production`, cargar las llaves productivas en `.env` / `apps/backend/.env`, configurar la URL del webhook (`https://sumakaugsai.nexuscloud.com.co/api/webhooks/<proveedor>`) y reiniciar el backend.
- [ ] **Liquidaciones y dispersión de pagos a aliados:** activar el flujo bancario de giros a partir de los balances netos ya calculados en `/admin/finanzas` y las cuentas verificadas en `/admin/facturacion`.
- [ ] **Correo transaccional real (SMTP — credenciales de producción):** el transporte `nodemailer`, el formulario de configuración en caliente y el envío de prueba ya están integrados (`/admin/configuracion?tab=email` → **Correo y Verificación**). Solo resta crear la cuenta de correo oficial (ej. `no-reply@sumakaugsai.nexuscloud.com.co`) con proveedor transaccional (Resend, Brevo, Amazon SES o Google Workspace) y registros DNS **SPF, DKIM y DMARC**, guardar únicamente la clave secreta `SMTP_PASSWORD` en `apps/backend/.env` (y recargar PM2), completar host/puerto/usuario/remitente desde el formulario del panel (o mediante `.env`), probar el envío y cambiar `auth.email_verification_mode` a `progresiva` o `estricta`.
- [x] **Verificación de correo electrónico por tipo de usuario:** implementada tabla `EmailVerificationToken` (hashes SHA-256, TTL configurable, cooldown 60s y límite de 5 intentos), correo híbrido (**código OTP de 6 dígitos** para app móvil/WebView + **enlace de 1 clic** para web), parámetro global `auth.email_verification_mode` (`opcional | progresiva | estricta`) en `/admin/configuracion` → **Correo y Verificación**, bloqueo declarativo (`EmailVerificationGuard`) en acciones transaccionales de Clientes y operación/aprobación de Aliados, más invitaciones por enlace para roles internos en `/admin/usuarios`. *(Opcional futuro: OAuth2 de Google para Clientes.)*
- [ ] **WhatsApp Business API (opcional):** configurar `WHATSAPP_PROVIDER`, `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID`.
- [ ] **Validación legal y carga de contenidos definitivos:** revisar textos de privacidad Ley 1581 y políticas de cancelación/reembolso; configurar visibilidad de portada y moderación de reseñas en `/admin/configuracion`, cargar logos y fotografías definitivas de Malocas, Taitas, Ceremonias, Cabañas/Entidades Anfitrionas y Tiendas Artesanales.
