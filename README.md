# Suma Kaugsai — *"Vivir Bonito"*

Plataforma web y móvil integral para la Maloca de sanación ancestral **Suma Kaugsai** (*"Vivir Bonito"*): sitio institucional público con portada configurable y rankings reales, gestión de ceremonias y reservas con control de concurrencia, tamizaje de salud cifrado y aislado, **marketplace multi-tienda artesanal y multi-anfitrión de cabañas** con gobernanza de tarifas/comisiones y servicios mensuales, facturación fiscal y cuentas bancarias cifradas, sistema de calificaciones con moderación jerárquica, notificaciones con campanita en vivo, finanzas, proveedores, CRM, panel privado para Taitas y auditoría.

## Stack Tecnológico
- **Monorepo:** `pnpm` workspaces + Turborepo
- **Backend:** NestJS 10, TypeScript, Prisma ORM 5, MariaDB 11, Pino, Swagger, Helmet, Argon2id, AES-256-GCM
- **Frontend:** Next.js 14 (App Router, `standalone` en Linux), React 18, TypeScript, Tailwind CSS, TanStack Query, Zustand, React Hook Form + Zod
- **Móvil:** React Native + Expo (`apps/mobile`, WebView híbrido con navegación nativa y perfil EAS Build)
- **Infraestructura:** Ubuntu Server 26.04 LTS, Apache2 (Reverse Proxy) / Nginx, PM2, MariaDB, Docker Compose

## Estado Actual del Desarrollo

### Plataforma Base (Fases 1–7 + Malocas, Cabañas y App Móvil)
- **FASE 1–3 (Completadas y verificadas):** Arquitectura, modelo ER, RBAC/ABAC, monorepo, autenticación Argon2id + JWT en memoria + Refresh Token `HttpOnly` rotativo, consentimiento Ley 1581, auditoría de accesos y denegaciones `403`, CRUD de Usuarios/Roles/Permisos (`/admin`, `/admin/usuarios`, `/admin/roles`).
- **FASE 4 (Completada y verificada):** Taitas con consentimiento de linaje, Malocas (`/admin/malocas`), Ceremonias con cupos en tiempo real, Reservas transaccionales con `SELECT ... FOR UPDATE`, máquina de 11 estados y promoción de lista de espera, Tamizaje de Salud segregado y cifrado con AES-256-GCM + política ABAC + crypto-shredding.
- **FASE 5–6 (Completadas y verificadas):** Comercio electrónico e inventario transaccional (`FOR UPDATE`, Kardex, alertas de stock mínimo), servicios ceremoniales configurables, Pagos con comprobantes privados (`storage/private/proofs/`), Webhooks HMAC-SHA256 idempotentes y Finanzas con flujo de caja y balance por ceremonia.
- **FASE 7 (Completada y verificada):** Proveedores y Órdenes de Compra con recepción atómica a Inventario y CxP (`/admin/proveedores`), CRM aislado (`/admin/crm`), Panel Privado del Taita cifrado (`/admin/panel-taita`), Contenido Público (`/admin/contenido`, `/contacto`, `/acerca-de`), Auditoría append-only (`/admin/auditoria`) y Configuración institucional (`/admin/configuracion`).
- **App Móvil Híbrida (`apps/mobile`):** Expo + WebView con identidad visual Suma Kaugsai, navegación nativa, enlaces externos (WhatsApp, teléfono, correo, mapas), pantalla sin conexión y `eas.json` listo para compilación Android/iOS.

### Actualización Marketplace Multi-Tienda Artesanal y Multi-Anfitrión de Cabañas (Fases 1–6 — Completadas y Desplegadas)
- **Marketplace Fase 1 — Esquema, Registro Multi-Perfil y Seed:** 2 nuevas migraciones Prisma (`20261213151200_add_marketplace_multistore_billing_tariffs_reviews` y `20261213173000_add_social_links_and_visibility_controls`), **121 permisos y 7 roles** (incl. `STORE_ADMIN` y `CABIN_ADMIN`), registro con selección de perfil (*Participante*, *Tienda Artesanal*, *Anfitrión de Cabañas* o combinado), divulgación transparente de comisiones y servicios mensuales opcionales, y activación de perfil aliado desde `/mi-cuenta`.
- **Marketplace Fase 2 — Gobernanza, Tarifas y Multi-Unidad:** Panel global de tarifas por venta/reserva y catálogo de servicios mensuales (`/admin/configuracion` → *Tarifas y Servicios*), aprobación cultural y gobernanza individual por tienda (`/admin/tiendas`) y entidad de cabañas (`/admin/cabanas/entidades`) con tarifas personalizadas, matriz de capacidades, contacto rápido + **WhatsApp Web** en revisión, redes sociales con permisos de visibilidad y selector multi-unidad en `AdminShell`.
- **Marketplace Fase 3 — Facturación Fiscal, Cuentas Bancarias y Finanzas de Aliados:** Módulo `/admin/facturacion` con perfiles fiscales (RUT/Cámara de Comercio privados), cuentas bancarias cifradas con **AES-256-GCM**, verificación documental y libro auxiliar idempotente (`PartnerLedgerEntry` + `PartnerMonthlyCharge`) visible en `/admin/finanzas` (*Balances del Marketplace*).
- **Marketplace Fase 4 — Operación Multi-Tienda y Privacidad Condicional:** Aislamiento ABAC por tienda/anfitrión en productos, inventario, pedidos y cabañas; carrito agrupado por tienda artesanal (`/carrito`) y checkout atómico multi-tienda (`POST /orders/checkout-multi`) con recaudo centralizado en Suma Kaugsai; overrides de visibilidad de marca/contacto/dirección/redes por ítem y por entidad.
- **Marketplace Fase 5 — Página Principal Configurable, Rankings Reales y Calificaciones:**
  - Portada `/` gobernada desde `/admin/configuracion` (*Página Principal*: modo *Mostrar todo* vs *Personalizado*, límites, ordenamiento y visibilidad de tienda) destacando primero **Productos Más Vendidos** y **Cabañas Más Alquiladas**, además de próximas ceremonias, tiendas destacadas, comunidad y convocatoria de aliados.
  - Sistema de **Calificaciones y Reseñas verificadas** (1–5 ★) para productos y cabañas con moderación jerárquica (*override de tienda/cabaña → política global automática o revisión manual*), pestaña *Moderación de Reseñas* en `/admin/configuracion`, bandeja unificada `/admin/resenas` y recálculo automático de promedios solo sobre reseñas aprobadas.
- **Marketplace Fase 6 — Vitrinas Públicas Condicionadas, Onboarding del Aliado y Validación Integral:**
  - Vitrinas públicas condicionadas por servicio (`/tiendas`, `/tiendas/[slug]` y `/cabanas/anfitriones/[slug]`) visibles únicamente para entidades aprobadas con marca pública habilitada, respetando estrictamente la privacidad de contactos, direcciones y redes.
  - **Checklist de Activación** con barra de progreso y tarjeta **Mi Plan y Tarifas** en `/admin` para aliados (`STORE_ADMIN` / `CABIN_ADMIN`).
  - Pruebas de seguridad, aislamiento ABAC, privacidad de vitrinas y exactitud financiera (**8/8 suites unitarias, 36/36 pruebas aprobadas**).
- **Mejoras Transversales de UX, Operación y Privacidad:**
  - Selects con buscador (`SearchableSelect`), paginación y exportación nativa a Excel `.xlsx` configurable por permiso (`tables:export_excel`) y por capacidad de tienda/entidad en todas las tablas administrativas.
  - **Mi Cuenta (`/mi-cuenta`)** reorganizado con menú vertical interno (*Resumen, Reservas y Tamizaje, Alquiler de Cabañas, Pedidos, Notificaciones, Datos y Preferencias, Vender o Alquilar*), modal de **Detalle de Pedido** (`GET /orders/:id` disponible también en `/admin/pedidos`) y accesos directos a paneles especiales según permisos.
  - **Notificaciones con campanita desplegable** para todos los usuarios autenticados (en sitio público y panel admin), con badge numérico puro de no leídos y navegación directa a la vista correspondiente al hacer clic.
  - **Ceremonias y Malocas mejoradas:**
    - Portada principal y catálogo de ceremonias con respaldo automático en la fotografía de la Maloca cuando la ceremonia no tiene imagen propia.
    - **Visor profesional de galería horizontal + Lightbox a tamaño real (1:1)** (`ImageGalleryViewer`) en la ficha de Maloca anfitriona (`/ceremonias/[slug]`).
    - **Catálogo global en `/admin/configuracion` → *Ceremonias y Malocas*** (`ceremonies.guidance_catalog`) para **Guía de preparación, Requisitos, Condiciones y Comodidades de Malocas**, con ítems predeterminados precargables y edición/adición individual por ceremonia o Maloca.
    - **Gestión avanzada de Malocas (`/admin/malocas`):** nueva migración (`20261213221500_add_maloca_taita_and_lineage`) con **Taita vinculado** (precargado automáticamente al crear ceremonias) y **Linaje o cabildo** opcionales, pestaña dedicada para **Sitio Web y Redes**, tono visual opaco en Malocas inactivas, pestaña **Eliminadas** con **Restaurar Maloca** (`POST /malocas/:id/restore`) y protección contra eliminación (`409 Conflict`) cuando tiene ceremonias vigentes/en borrador.
  - **Tiendas, Cabañas y Privacidad estricta:**
    - Pestaña **4. Permisos y Servicios** dentro del modal de Crear/Editar tienda (`/admin/tiendas`) heredando tarifas y servicios mensuales de la configuración global con cálculo en vivo de mensualidad adicional.
    - Pestaña *Fotografías* al final del modal de Cabañas (`/admin/cabanas`), encabezado limpio sin franja diagonal (`woven-divider`) en todo el sitio.
    - Enmascaramiento estricto de marca en compras personales (`scope=mine` en pedidos) y en cabañas públicas cuando `showBrandPublicly=false`.
  - **Paginación global del sitio público y visibilidad por servicio:**
    - Pestaña **Paginación** en `/admin/configuracion` (`pagination.*`, predeterminado **6 elementos por página**, rango 1–48) con valor global y ajuste opcional por sección aplicado a **Página Principal** (`/`), **Ceremonias** (`/ceremonias`), **Cabañas** (`/cabanas`), **Taitas** (`/taitas`), **Tienda Artesanal** (`/tienda`, paginación real del lado servidor) y **Tiendas Artesanales** (`/tiendas`).
    - Controles de visibilidad por servicio en `/admin/configuracion` → **Página Principal** (*Modo Personalizado*) para mostrar u ocultar **Ceremonias**, **Cabañas**, **Taitas** y **Tienda Artesanal** de forma sincronizada en la barra de navegación, menú móvil, botones del Hero, botón flotante del carrito, pilares/bloques de portada (incluyendo el nuevo bloque paginado **Nuestros Taitas**) y pie de página.
    - Buscadores en tiempo real (insensibles a tildes) para **Taitas/Guías** y **Ceremonias** (en la página principal, `/taitas` y `/ceremonias` con filtro de cupos disponibles) y botón de cierre de sesión en la barra superior del panel administrativo.
  - Menú superior con íconos y terminología unificada como **Tienda Artesanal** / **Tiendas Artesanales**.
  - Script de datos de prueba `pnpm db:seed:demo` (6 elementos de prueba por servicio).

### Expansión de Servicios Culturales, Limpias Espirituales y Memorias (Fases 1–5 — Completadas)
- **Fase 1 — Terminología "Cliente", Cabecera 2 Niveles y Gobernanza Modular:** Renombrado visible de *Participante* a **Cliente** en todo el sistema (`PARTICIPANT` conservado internamente), rediseño de `SiteHeader` en **2 niveles** (nivel institucional + franja dedicada con los **7 servicios 100% visibles** sin ocultar opciones), sincronización con `SiteFooter`, portada `/`, `modulesVisibility` y `pagination` en `/admin/configuracion`, más **24 permisos granulares nuevos** y rol `EVENT_ORGANIZER` (*Organizador Cultural*).
- **Fase 2 — Eventos Culturales (`20261214110000_add_cultural_events_module`):** Catálogo curado de categorías culturales (música tradicional, talleres, danza, círculos de palabra, mingas, ferias/cine), perfiles `CulturalOrganizer` con aprobación cultural, tarifas/servicios adicionales (`AddonScope.evento_cultural`, `PartnerEntityType.organizador_eventos`) y activación desde `/mi-cuenta`; inscripciones **abiertas sin necesidad de registro** (`FOR UPDATE`, anti-duplicado, honeypot, rate-limit y auto-vínculo por correo), `/eventos-culturales`, `/eventos-culturales/[slug]` y `/admin/eventos-culturales`.
- **Fase 3 — Limpiezas Espirituales (`20261214120000_add_spiritual_cleansings_module`):** Catálogo de tipos de limpia, habilitación por Taita (`offersSpiritualCleansings`), solicitud con **selección obligatoria del Taita**, motivo/intención y notas privadas del Taita cifradas con **AES-256-GCM** (`HealthCryptoService`) + consentimiento Ley 1581, `/limpias-espirituales`, `/admin/limpias-espirituales`, acceso desde `/admin/panel-taita` y seguimiento en `/mi-cuenta`.
- **Fase 4 — Memorias de Suma Kaugsai (`20261214130000_add_memories_module`):** Memorias vinculadas estrictamente (XOR) a una **Ceremonia** o a un **Evento Cultural**; la vista pública `/memorias` lista únicamente encuentros que tienen memorias publicadas; soporte multimedia con **fotos locales (lightbox 1:1)** e incrustaciones validadas anti-XSS de **Flickr**, **YouTube (`youtube-nocookie`)** y **SoundCloud**; gestión exclusiva para **Administradores, Colaboradores y Taitas** en `/admin/memorias`.
- **Fase 5 — Validación Integral:** **11/11 suites unitarias (49/49 pruebas aprobadas)**, `typecheck` en `backend`, `frontend` y `mobile` y `ESLint` en verde.

### Mejoras Operativas, Códigos QR y Permisos Jerárquicos de Productos (Completadas)
- **Códigos QR Reales y Control de Ingreso/Entrega:**
  - Tickets PNG y PDF de **Eventos Culturales** con código QR real (`SUMA:EVT:<CODE>`, sin datos sensibles ni médicos), confirmaciones en vivo en `/eventos-culturales/[slug]` y `/mi-cuenta`, y **check-in por QR** (`POST /cultural-events/admin/:id/check-in-qr`) con escáner por cámara o lector USB/manual.
  - Códigos QR de llegada a Maloca para reservas confirmadas de **Ceremonias** (`SUMA:RES:<CODE>`), QR de recogida en Maloca para pedidos (`SUMA:ORD:<CODE>`) y descarga de **afiches QR** en `/admin/eventos-culturales` y `/admin/memorias`.
- **Panel Operativo de Eventos Culturales y Limpias Espirituales:**
  - KPIs en vivo (*Activos, Finalizados, Inscritos, Confirmados, Asistieron, Cancelados*), pestañas *Activos* / *Finalizados*, buscador, paginación, exportación Excel `.xlsx`, impresión limpia de listados de asistentes, cancelación/reactivación de asistencias y datos de contacto destacados.
  - Tarjetas de **Limpias Espirituales** en `/admin/limpias-espirituales` y `/mi-cuenta` con franja destacada inferior del Taita asignado y enlaces clicables de teléfono y correo.
- **Permisos Jerárquicos Global → Tienda → Producto (`20261216100000_product_permissions_and_vigency`):**
  - **Propagación global en vivo** de visibilidad pública (`Marca`, `Teléfono/WhatsApp`, `Dirección` y `Redes`) desde `/admin/configuracion` (*Tarifas y Permisos*) hacia todas las tiendas, vitrinas, portada, carrito, pedidos y productos, más plantilla de capacidades iniciales y botón **"Sincronizar tiendas existentes"** (`dryRun` + protección automática de tienda oficial, tiendas con planes mensuales activos y tarifas personalizadas).
  - Herencia automática Global → Tienda → Producto con bloqueo visual (**`Activo global`** / **`Heredado tienda`**) y blindaje anti-doble cobro tanto en solicitudes del vendedor como en creación/edición directa del administrador en `/admin/productos`, **comisión diferencial por línea (`OrderItem`)** liquidada en `PartnerLedgerEntry`, **vigencia estándar de 30 días** con desactivación automática y extensión/revocación manual.
  - Validación completa: **14/14 suites unitarias (80/80 pruebas aprobadas)**, `ESLint` (`--max-warnings=0`), `typecheck` en `backend`, `frontend` y `mobile`, `next lint` y `nest build` en verde.
- **Pagos, Comprobantes Privados y Módulos Independientes de Cabañas (Completadas y Desplegadas):**
  - Visibilidad completa de pagos registrados y comprobantes privados cargados en **Mi Cuenta** (bloque inline `TargetPaymentsBox` en Ceremonias, Cabañas, Pedidos y nueva sección **Pagos y Comprobantes** con vista previa modal PDF/imagen `ProofPreviewModal`, descarga autenticada y carga de soporte sobre pagos pendientes/rechazados sin duplicar registros).
  - Columnas y acciones directas de **Pagos y Comprobante** en `/admin/pagos`, `/admin/reservas`, `/admin/pedidos` y `/admin/cabanas/reservas` con vista previa de documentos y aprobación/rechazo inmediato (`QuickVerifyPaymentModal`).
  - Consistencia `scope=mine` en `/mi-cuenta` para `GET /api/reservations`, `GET /api/cabins/bookings`, `GET /api/orders` y `GET /api/payments`, evitando mezcla con registros de otros clientes cuando opera un administrador.
  - Menú **Alojamiento y Cabañas** desacoplado en rutas independientes ordenadas: **Cabañas** (`/admin/cabanas`), **Reservas** (`/admin/cabanas/reservas`), **Entidades Anfitrionas** (`/admin/cabanas/entidades`) y **Servicios** (`/admin/cabanas/servicios`), además de alertas explícitas de error en `/admin/productos`.
- **Correo Transaccional SMTP y Verificación Híbrida de Correo (`20261219130000_add_email_verification_tokens`):**
  - Servicio global `MailModule` / `MailService` con transporte SMTP real (`nodemailer`, soporte STARTTLS/SSL), **configuración híbrida en caliente** (parámetros no secretos editables desde `/admin/configuracion?tab=email` con presets de Resend/Brevo/SES/Google Workspace, validación anti-SSRF y respaldo automático en `.env`, reservando únicamente la clave secreta `SMTP_PASSWORD` en el `.env` del servidor) y modo seguro `mock`, conectado a notificaciones (`NotificationsService`), recuperación de contraseña (`forgotPassword`), verificación híbrida e invitaciones de equipo interno (`POST /users/:id/send-invitation`).
  - Tabla `EmailVerificationToken` (`tokens_verificacion_correo`) almacenando únicamente hashes **SHA-256** del enlace 1 clic y del código **OTP de 6 dígitos** (ideal para app móvil/WebView), con expiración configurable, enfriamiento de 60s y bloqueo tras 5 intentos fallidos.
  - Política global `auth.email_verification_mode` (`opcional | progresiva | estricta`) gestionable en `/admin/configuracion` → **Correo y Verificación** junto con formulario de transporte SMTP (`PATCH`/`DELETE /settings/mail-config`), diagnóstico (`GET /settings/mail-status`) y correo de prueba (`POST /settings/mail-test`).
  - Guard declarativo `EmailVerificationGuard` (`@RequireVerifiedEmail`) y verificación obligatoria de cuenta aliada al aprobar tiendas, entidades de cabañas y organizadores culturales en modos `progresiva`/`estricta`, más pantalla `/auth/verify-email` y banner inline con OTP en `/mi-cuenta` y `/admin`.
- **Fase 8 — Calidad, Pruebas E2E (Playwright), CI/CD y Despliegue Automatizado (Completada):**
  - ESLint real con TypeScript en backend (`apps/backend/.eslintrc.cjs`, `--max-warnings=0`, 0 errores / 0 advertencias).
  - Suite E2E con **Playwright** (`apps/frontend/playwright.config.ts`, `apps/frontend/e2e/public-smoke.spec.ts` y `auth-and-security.spec.ts`, **18 pruebas**: humo de todas las rutas públicas, verificación de privacidad R-01 sin JWT/salud en `localStorage`, healthcheck API, formularios auth + verificación híbrida OTP/enlace y bloqueo RBAC por rol).
  - Pipeline **CI/CD en GitHub Actions** (`.github/workflows/ci.yml`) con 3 jobs automatizados: `quality-and-unit` (lint, typecheck, unitarias y build de backend/frontend/móvil), `backend-integration` (7 suites contra MariaDB 11.4 real) y `e2e-playwright` (ejecución punta a punta sobre el stack compilado).
  - Script reutilizable de actualización en producción (`scripts/deploy-update.sh`, instalado en el servidor en `/usr/local/bin/update-suma-kaugsai.sh`) que automatiza `git pull --ff-only`, instalación, compilación de paquetes/backend/frontend, migraciones Prisma, seed idempotente, sincronización `standalone`, `pm2 reload --update-env` y verificación local de salud.

### Estado de Producción
- **Dominio oficial HTTPS:** `https://sumakaugsai.nexuscloud.com.co` (`200 OK`, certificado Let's Encrypt válido hasta **2027-03-13**) · API Health: `https://sumakaugsai.nexuscloud.com.co/api/health`.
- **Servidor activo:** Ubuntu Server 26.04.1 LTS (`185.240.88.10`, IP interna `192.168.101.2`, `/var/www/suma-kaugsai`) con **Apache2 (`:443`) + PM2 (`pm2-deploy`) + MariaDB** (**12 migraciones Prisma acumuladas en `main`**, **145 permisos**, **8 roles**, `COOKIE_SECURE=true` y `CORS_ORIGINS` en HTTPS).
- **Actualización rápida en servidor:** ejecutar `sudo /usr/local/bin/update-suma-kaugsai.sh` (o `/usr/local/bin/update-suma-kaugsai.sh` como `deploy`). Ver guía completa y lista de cierre en [`docs/MANUAL-DESPLIEGUE-UBUNTU-26.04.md`](./docs/MANUAL-DESPLIEGUE-UBUNTU-26.04.md).

## Instalación y Ejecución Local (Desarrollo)

### 1. Requisitos previos
- Node.js >= 20 LTS (recomendado 22 LTS)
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
pnpm db:migrate:deploy
pnpm db:seed
# Opcional en desarrollo: cargar 6 elementos de prueba por servicio
pnpm db:seed:demo
```

### 5. Crear Superadministrador inicial de forma segura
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
# Pruebas unitarias backend (sin requerir BD)
pnpm test:unit

# Pruebas de integración, concurrencia y seguridad contra MariaDB
pnpm test:integration

# Pruebas E2E Playwright (requiere frontend y backend corriendo o E2E_BASE_URL)
pnpm --filter @suma-kaugsai/frontend exec playwright install chromium
pnpm test:e2e

# Verificación de tipos y lint en todo el monorepo
pnpm --filter @suma-kaugsai/backend lint
pnpm --filter @suma-kaugsai/backend typecheck
pnpm --filter @suma-kaugsai/frontend typecheck
pnpm --filter @suma-kaugsai/frontend lint
pnpm --filter @suma-kaugsai/mobile typecheck
```

## Ejecución con Docker Compose
```powershell
docker compose up --build
```
- Acceso vía Nginx: `http://localhost` (API en `http://localhost/api/health`)
