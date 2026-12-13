# Suma Kaugsai — *"Vivir Bonito"*

Plataforma web integral para la Maloca de sanación ancestral **Suma Kaugsai** (*"Vivir Bonito"*): sitio institucional público, gestión de ceremonias y reservas con control de concurrencia, tamizaje de salud cifrado y aislado, tienda virtual con inventario transaccional, finanzas, proveedores, CRM, panel privado para Taitas, notificaciones y auditoría.

## Stack Tecnológico
- **Monorepo:** `pnpm` workspaces + Turborepo
- **Backend:** NestJS, TypeScript, Prisma ORM, MariaDB 11, Pino, Swagger, Helmet, Argon2id, AES-256-GCM
- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Zustand, React Hook Form + Zod
- **Infraestructura:** Docker, Docker Compose, Nginx

## Estado Actual del Desarrollo
- **FASE 1 (Aprobada):** Análisis funcional, arquitectura, ADRs, RBAC/ABAC, modelo ER (45 modelos Prisma), contratos API y marco normativo en [`docs/`](./docs).
- **FASE 2 (Verificada):** Monorepo, paquetes compartidos, esquema completo Prisma/MariaDB (`20261212172127_init`), seed idempotente, bootstrap seguro de Superadministrador, NestJS base (`/api/health`, `/api/docs`), Next.js con identidad **Suma Kaugsai — Vivir Bonito**, Docker Compose y Nginx.
- **FASE 3 (Completada y verificada):** Autenticación real (Argon2id, JWT en memoria + Refresh Token `HttpOnly` con rotación y detección de reutilización, bloqueo temporal, recuperación de contraseña y consentimiento Ley 1581), Guards RBAC globales con auditoría de denegaciones `403`, CRUD de Usuarios/Roles/Permisos, Sitio Público inicial, `/mi-cuenta` y Panel Administrativo base (`/admin`, `/admin/usuarios`, `/admin/roles`).
- **FASE 4 (Completada y verificada):** Taitas (con consentimiento expreso de linaje), Ceremonias con cupos en tiempo real, Reservas transaccionales con `SELECT ... FOR UPDATE`, máquina de 11 estados y promoción automática de lista de espera, Tamizaje de Salud segregado con cifrado AES-256-GCM + política ABAC + `accesos_datos_sensibles` + crypto-shredding, Notificaciones base con filtro anti-datos médicos y vistas públicas y administrativas (`/ceremonias`, `/ceremonias/[slug]`, `/taitas`, `/mi-cuenta`, `/admin/taitas`, `/admin/ceremonias`, `/admin/reservas`).
- **FASE 5 (Completada y verificada):** Comercio Electrónico e Inventario Transaccional: Categorías, Productos con imágenes y variantes, Inventario con bloqueo `FOR UPDATE`, alertas de stock mínimo, transferencias y Kardex, Carrito persistente, Checkout atómico y Pedidos en 9 estados con reversión idempotente de stock al cancelar/devolver (`/tienda`, `/tienda/[slug]`, `/carrito`, `/admin/productos`, `/admin/inventario`, `/admin/pedidos`).
- **FASE 6 + Servicios Ceremoniales (Completada y verificada):** Catálogo global reutilizable de servicios ceremoniales (`/api/ceremony-services/catalog`) + servicios configurables por ceremonia (incluidos, opcionales u obligatorios con precio y cupo `FOR UPDATE`) + anticipos parciales; Pagos con comprobantes privados (`storage/private/proofs/`, magic bytes PDF/JPEG/PNG/WebP y descarga autenticada `attachment` + `no-store`), Webhooks HMAC-SHA256 idempotentes (`UNIQUE(provider, external_event_id)`), política `PaymentReconciliationPolicy`, Finanzas con flujo de caja real, **Balance por Ceremonia** (`Ingresos - Egresos`) y exportación CSV UTF-8 BOM anti-inyección de fórmulas (`/admin/pagos`, `/admin/finanzas`, `/admin/ceremonias`, `/ceremonias/[slug]`, `/mi-cuenta`).
- **FASE 7 (Completada y verificada):** Administración Avanzada: Proveedores y Órdenes de Compra con recepción atómica a Inventario (`FOR UPDATE` + Kardex `entrada_compra`) y generación automática de Egreso/CxP (`/admin/proveedores`), CRM comercial estrictamente aislado de datos de salud (`/admin/crm`), Panel Privado del Taita con aislamiento ABAC por ceremonia y observaciones privadas cifradas con AES-256-GCM + AAD (`/admin/panel-taita`), Gestión de Contenido Público (Testimonios autorizados, FAQs y Bandeja/Formulario de Contacto en `/admin/contenido`, `/contacto` y `/acerca-de`), Reportes reales + Auditoría append-only + Accesos a datos sensibles (`/admin/auditoria`) y Configuración General e Identidad Corporativa dinámica (`/admin/configuracion`).
- **Módulos de Malocas y Alquiler de Cabañas (Completados y verificados):** Gestión de Malocas con galerías fotográficas e integración al formulario compacto de ceremonias (`/admin/malocas`); Marketplace y gestión de Cabañas (`/cabanas`, `/cabanas/[slug]`, `/admin/cabanas`) con Entidades Anfitrionas vinculadas a usuarios, nuevo rol **`CABIN_ADMIN`** con aislamiento ABAC estricto (puede crear, editar y cambiar disponibilidad/inactivar sus cabañas, sin permiso de eliminación), catálogo clasificado de servicios por ámbito (`ceremonia | cabana | ambos`), privacidad estricta de dirección y contacto hasta confirmar el pago (con ingreso automático `ING_CABANAS`), y calificaciones verificadas 1–5 ★.
- **App Móvil Híbrida (`apps/mobile`):** Aplicación **React Native + Expo** para Android e iOS que embebe la plataforma web con ícono/splash oficiales de Suma Kaugsai, navegación nativa (botón Atrás Android y pull-to-refresh), enlaces externos a WhatsApp/teléfono/correo/mapas, pantalla nativa sin conexión y perfil `eas.json` para generar `.apk` instalable y paquetes de tienda.

## Instalación y Ejecución Local (Desarrollo)

### 1. Requisitos previos
- Node.js >= 20 LTS
- `pnpm` >= 9 (`corepack enable`)
- MariaDB 10.6+ / 11.x local (o Docker Desktop)

### 2. Configurar variables de entorno
Copia `.env.example` a `.env` y a `apps/backend/.env` (ambos ignorados por git) y completa tus credenciales locales.

### 3. Crear la base de datos `suma_kaugsai` en MariaDB
```sql
CREATE DATABASE IF NOT EXISTS suma_kaugsai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 4. Instalar dependencias, generar Prisma, migrar y ejecutar seed
```powershell
pnpm install
pnpm --filter @suma-kaugsai/shared-types build
pnpm --filter @suma-kaugsai/shared-validation build
pnpm db:generate
pnpm db:migrate -- --name init
pnpm db:seed
```

### 5. Crear Superadministrador inicial de forma segura (opcional en Fase 2, requerido en Fase 3)
Define temporalmente `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` en tu entorno y ejecuta:
```powershell
pnpm db:bootstrap-admin
```

### 6. Ejecutar en desarrollo
```powershell
pnpm dev
```
- Frontend: `http://localhost:3000`
- Backend Healthcheck: `http://localhost:4000/api/health`
- Swagger / OpenAPI: `http://localhost:4000/api/docs`

### 7. Ejecutar pruebas
```powershell
pnpm --filter @suma-kaugsai/backend test
```

## Ejecución con Docker Compose
```powershell
docker compose up --build
```
- Acceso vía Nginx: `http://localhost` (API en `http://localhost/api/health`)
