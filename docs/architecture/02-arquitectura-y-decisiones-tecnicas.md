# FASE 1 — Arquitectura del Sistema y Decisiones Técnicas (ADRs)

**Proyecto:** Plataforma Integral **Suma Kaugsai** — *"Vivir Bonito"*  
**Estilo Arquitectónico:** Monolito Modular Orientado a Dominios (Backend NestJS) + Frontend SSR/CSR Desacoplado (Next.js App Router) + Base de Datos Relacional Transaccional (MariaDB) + Reverse Proxy (Nginx).

---

## 1. Arquitectura General (Vista de Contenedores)

```mermaid
flowchart TB
    subgraph Clients["Clientes Web (Navegadores / Móviles)"]
        PUB["Sitio Público\n(Visitantes, Participantes, Tienda)"]
        ADM["Panel Administrativo Central\n(Superadmin, Admin, Colaborador)"]
        TAI["Panel Privado de Taitas\n(Agenda, Participantes, Seguridad)"]
    end

    subgraph Edge["Capa de Borde e Infraestructura"]
        NGINX["Nginx Reverse Proxy\nHTTPS/TLS · Rate Limit · Headers Seguridad"]
    end

    subgraph App["Aplicación (Docker Compose)"]
        FE["Next.js App Router\nReact · TypeScript · Tailwind · shadcn/ui\nTanStack Query · Zustand · Zod"]
        BE["NestJS API Modular\nREST · Swagger · RBAC + ABAC\nPino Logs · Exception Filters"]
    end

    subgraph Data["Persistencia y Almacenamiento"]
        DB[("MariaDB 11 (InnoDB)\nPrisma ORM · DECIMAL(14,2)\nDatos Operativos + Tamizajes Cifrados")]
        STOR["Almacenamiento Privado\n(Comprobantes, Docs, Assets)\nFuera del webroot + Validación MIME"]
        KMS["Gestión de Claves (KEK)\nEnv / KMS Externo (fuera de BD)"]
    end

    subgraph External["Integraciones Externas (Adaptadores Desacoplados)"]
        PAY["Pasarelas de Pago\nWompi · Mercado Pago · Stripe\n(+ Modo Sandbox/Mock)"]
        COMM["Comunicaciones\nSMTP/Email · WhatsApp Business API\n(+ Modo Sandbox/Mock)"]
    end

    PUB --> NGINX
    ADM --> NGINX
    TAI --> NGINX

    NGINX -->|"/"| FE
    NGINX -->|"/api/*"| BE
    FE -->|"REST / Cookies HttpOnly"| BE

    BE --> DB
    BE --> STOR
    BE -.->|"Descifrado en memoria"| KMS
    BE --> PAY
    PAY -->|"Webhooks HMAC + Idempotencia"| NGINX
    BE --> COMM
```

---

## 2. Diagrama de Módulos de Dominio (Backend NestJS)

```mermaid
flowchart LR
    subgraph Core["Núcleo Transversal (Common / Infrastructure)"]
        CONF["Config & Settings"]
        PRISMA["Prisma / MariaDB"]
        CRYPTO["CryptoService\n(AES-256-GCM Envelope)"]
        AUDIT["AuditModule\n(Append-Only + Redacción)"]
        RBAC["Auth & RBAC/ABAC Guards"]
        STORAGE["PrivateStorageService"]
        NOTIF["NotificationsModule\n(Email · WhatsApp · In-App)"]
    end

    subgraph Domains["Módulos de Dominio"]
        AUTH["auth / users / roles"]
        INST["institutional / content\n(FAQ, Testimonios, Contacto)"]
        TAITAS["taitas"]
        CER["ceremonies"]
        RES["reservations"]
        HEALTH["health-screenings\n(Aislado + Auditoría Sensible)"]
        CAT["catalog / products / categories"]
        INV["inventory"]
        CART["cart / orders"]
        PAY["payments / webhooks"]
        FIN["finance\n(Ingresos, Egresos, CxC/CxP)"]
        SUP["suppliers / purchases"]
        CRM["crm / participants"]
        REP["reports / dashboard"]
    end

    RES --> CER
    RES -.->|"Referencia ID únicamente\n(Sin join médico en DTOs)"| HEALTH
    RES --> PAY
    CART --> CAT
    CART --> INV
    CART --> PAY
    SUP --> INV
    SUP --> FIN
    PAY --> FIN
    TAITAS --> CER
    CRM --> RES
    CRM --> CART
    REP --> Domains

    Domains --> RBAC
    Domains --> AUDIT
    Domains --> PRISMA
    HEALTH --> CRYPTO
    PAY --> STORAGE
    Domains --> NOTIF
```

> **Principio clave de desacoplamiento:** El módulo `health-screenings` **nunca** es importado por `catalog`, `cart`, `orders`, `crm`, `reports` ni `notifications`. Su único vínculo con `reservations` es mediante clave foránea unidireccional (`reservation_id`) y endpoints dedicados protegidos por políticas ABAC independientes.

---

## 3. Estructura del Monorepo

```text
SUMA-KAUGSAI/
├── apps/
│   ├── frontend/                     # Next.js (App Router)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (public)/         # Sitio público: inicio, nosotros, taitas, ceremonias, tienda, contacto
│   │   │   │   ├── (auth)/           # Login, registro, recuperación de contraseña
│   │   │   │   ├── (account)/        # Portal del participante: reservas, tamizaje propio, pedidos, perfil
│   │   │   │   ├── (admin)/          # Panel administrativo central (layout y guard propios)
│   │   │   │   └── (taita)/          # Panel privado exclusivo para Taitas (layout simplificado)
│   │   │   ├── components/           # UI base (shadcn/ui), layouts, patrones visuales amazónicos
│   │   │   ├── features/             # Módulos por dominio (ceremonies, shop, admin, taita, health, finance)
│   │   │   ├── hooks/                # Custom hooks (auth, permissions, queries)
│   │   │   ├── services/             # Clientes HTTP tipados (API client con refresh interceptor)
│   │   │   ├── lib/                  # Utilidades, formateo COP/fechas America/Bogota
│   │   │   ├── schemas/              # Validación formularios (re-export / extensión de shared-validation)
│   │   │   └── types/                # Tipos UI
│   │   └── tests/                    # Pruebas componentes + Playwright E2E
│   └── backend/                      # NestJS (TypeScript)
│       ├── prisma/
│       │   ├── schema.prisma         # Modelo MariaDB normalizado
│       │   ├── migrations/           # Migraciones versionadas
│       │   └── seed.ts               # Seed inicial idempotente (roles, permisos, config COP/Bogota)
│       ├── src/
│       │   ├── common/               # Filters, interceptors, decorators, crypto, logger, pagination
│       │   ├── config/               # Validación estricta de env vars (Zod)
│       │   └── modules/              # Un directorio por dominio:
│       │       └── <modulo>/         # controller, service, repository, dto, entities, guards, policies, tests
│       └── test/                     # Pruebas integración, seguridad, concurrencia
├── packages/
│   ├── shared-types/                 # Enums, interfaces DTO compartidas, códigos de permisos y estados
│   ├── shared-validation/            # Esquemas Zod reutilizables entre Frontend y Backend
│   └── eslint-config/                # Reglas ESLint / Prettier compartidas
├── infrastructure/
│   ├── docker/                       # Dockerfiles multi-stage (frontend, backend) + mariadb init
│   └── nginx/                        # Configuración reverse proxy, TLS, headers de seguridad
├── docs/
│   ├── architecture/                 # ADRs, análisis funcional, RBAC, riesgos y roadmap
│   ├── database/                     # Modelo ER, diccionario de datos, estrategia de backups
│   ├── api/                          # Especificación REST y contratos por módulo
│   └── deployment/                   # Guías de instalación, backups, restauración y operación
├── scripts/                          # Scripts seguros: bootstrap admin, backup cifrado, restore
├── .github/workflows/                # CI/CD GitHub Actions (lint, typecheck, test, build)
├── docker-compose.yml                # Orquestación completa (MariaDB, Backend, Frontend, Nginx)
├── pnpm-workspace.yaml
├── turbo.json
├── .env.example
└── README.md
```

---

## 4. Decisiones de Arquitectura (ADRs)

### ADR-001: Monorepo con pnpm Workspaces + Turborepo
- **Decisión:** Gestionar `apps/` y `packages/` con `pnpm` workspaces y `turbo` para caché de builds y ejecución paralela.
- **Justificación:** Permite compartir `shared-types` (permisos, estados de reserva/pedido, DTOs) y `shared-validation` (Zod) entre Next.js y NestJS sin desincronización, con instalación rápida y determinista.

### ADR-002: Backend NestJS + Prisma ORM + MariaDB 11 (InnoDB)
- **Decisión:** NestJS modular con Prisma ORM apuntando a MariaDB 11 (`utf8mb4_unicode_ci`, motor InnoDB). Todos los montos monetarios usan `@db.Decimal(14, 2)`.
- **Justificación:** NestJS provee inyección de dependencias, Guards, Interceptors, Pipes y Swagger nativos. Prisma garantiza tipado estricto, consultas parametrizadas (prevención SQLi) y migraciones versionadas. `DECIMAL(14,2)` evita errores de punto flotante en contabilidad COP.

### ADR-003: Frontend Next.js App Router + Tailwind + shadcn/ui + TanStack Query + Zustand
- **Decisión:** Separar rutas mediante Route Groups de App Router: `(public)`, `(auth)`, `(account)`, `(admin)` y `(taita)`. Estado de servidor gestionado con TanStack Query; estado cliente mínimo (carrito anónimo, UI) con Zustand; formularios con React Hook Form + Zod.
- **Justificación:** Aislamiento visual y de layouts por experiencia; SEO óptimo en el sitio público y la tienda; cero almacenamiento de datos sensibles o médicos en `localStorage` o estado persistido en cliente.

### ADR-004: Autenticación JWT + Refresh Token con Rotación y Revocación
- **Decisión:**
  - Contraseñas hasheadas con **Argon2id** (`argon2`).
  - Access Token JWT de corta duración (15 min) con `sub`, `jti` y versión de sesión (sin guardar listas gigantes ni datos sensibles en el payload).
  - Refresh Token opaco de 7–30 días almacenado hasheado (SHA-256) en tabla `refresh_tokens`, entregado en cookie `HttpOnly`, `Secure` (en HTTPS), `SameSite=Lax` (o `Strict` en rutas críticas), con **rotación obligatoria** y **detección de reutilización** (si un token rotado se vuelve a usar, se revoca toda la familia de tokens de esa sesión).
- **Justificación:** Mitiga robo de tokens vía XSS (cookies `HttpOnly`), impide sesiones zombis y permite revocación inmediata ante cambio de contraseña o compromiso de cuenta.

### ADR-005: Autorización Híbrida RBAC + ABAC
- **Decisión:**
  - **RBAC granular** por permisos `recurso:accion` almacenados en BD (`roles`, `permisos`, `rol_permisos`, `usuario_roles`). Los endpoints se decoran con `@RequirePermissions('ceremonies:create')`, nunca con chequeos rígidos por nombre de rol.
  - **ABAC (Policies)** para reglas contextuales: propiedad de recurso (un participante solo ve sus propias reservas/tamizajes), asignación de Taita (`ceremonia_taitas`) y ventana temporal de acceso a salud.
- **Justificación:** Cumple principio de mínimo privilegio y permite crear nuevos roles personalizados sin tocar código.

### ADR-006: Cifrado de Datos Sensibles de Salud (Envelope Encryption)
- **Decisión:** Los campos médicos de `tamizajes_salud` se cifran en capa de aplicación antes de persistirse en MariaDB usando **AES-256-GCM** con **Envelope Encryption**:
  - Una **KEK (Key Encryption Key)** de 256 bits reside **fuera de la base de datos** (variable de entorno segura / AWS KMS / HashiCorp Vault en producción), con identificador de versión (`key_version`, ej. `v1`) para soportar rotación sin pérdida.
  - Por cada tamizaje se genera una **DEK (Data Encryption Key)** aleatoria de 256 bits, que cifra el payload JSON de salud (con IV aleatorio de 96 bits y AuthTag de 128 bits para integridad autenticada). La DEK se cifra con la KEK y se almacena junto al registro (`encrypted_dek`, `iv`, `auth_tag`, `key_version`).
- **Justificación:** Incluso ante una filtración de respaldo SQL o acceso directo a MariaDB, los datos de salud son ilegibles sin la KEK externa. Además, permite rotación controlada de KEK y anonimización/eliminación criptográfica (crypto-shredding) bajo solicitud legal (Ley 1581/2012).

### ADR-007: Control de Concurrencia en Cupos e Inventario
- **Decisión:**
  - En reservas: transacción Prisma (`$transaction`) ejecutando `SELECT id, max_capacity FROM ceremonias WHERE id = ? FOR UPDATE` antes de contar las reservas en estados que consumen cupo (`pendiente_revision`, `en_revision`, `aprobada`, `pendiente_pago`, `confirmada`, `asistio`) e insertar la nueva reserva.
  - Se refuerza con prevención de duplicados por participante/ceremonia activa.
  - En inventario: `SELECT id, stock_actual FROM inventarios WHERE id = ? FOR UPDATE` antes de validar disponibilidad y descontar stock + insertar fila en `movimientos_inventario` dentro de la misma transacción.
- **Justificación:** Garantiza consistencia fuerte bajo alta concurrencia (p. ej., dos usuarios compitiendo por el último cupo o la última unidad de stock) sin race conditions.

### ADR-008: Pasarelas de Pago Desacopladas e Idempotencia de Webhooks
- **Decisión:** Definir interfaz `PaymentGatewayAdapter` con implementaciones para `WompiAdapter`, `MercadoPagoAdapter`, `StripeAdapter`, `ManualPaymentAdapter` y `SandboxMockAdapter`.
  - Todo webhook exige validación criptográfica de firma HMAC/cabecera del proveedor usando el cuerpo crudo (`rawBody`).
  - Se aplica restricción `UNIQUE(provider, external_event_id)` en `transacciones_pasarela` para garantizar **idempotencia** estricta ante reintentos.
  - Nunca se reciben, procesan ni guardan PAN completos ni CVV (tokenización / checkout hospedado por la pasarela).
- **Justificación:** Cumple PCI-DSS SAQ-A, evita cobros o confirmaciones duplicadas y permite activar/desactivar pasarelas desde la configuración sin reescribir el dominio financiero.

### ADR-009: Almacenamiento Privado de Documentos y Comprobantes
- **Decisión:** Los comprobantes de pago y archivos privados se almacenan fuera del directorio público (volumen Docker privado o bucket S3 privado en producción), con nombres UUIDv4 generados por servidor, validación estricta de extensión + MIME + magic bytes, límite de tamaño (ej. 5 MB) y descarga únicamente mediante endpoint autenticado con validación de permisos (`GET /api/payments/:id/proof/:proofId`) con cabeceras `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`. Se deja hook/servicio preparado para escaneo ClamAV.
- **Justificación:** Evita ejecución de archivos maliciosos (RCE/XSS almacenado) y acceso público por URL predecible.

### ADR-010: Auditoría Inmutable y Redacción Automática
- **Decisión:** Interceptor y servicio `AuditService` que registra acciones críticas en tabla `auditoria` (append-only a nivel de aplicación, sin endpoints `PATCH`/`DELETE`). Antes de serializar `before_data` / `after_data`, un sanitizador elimina o redacta recursivamente claves sensibles (`password`, `token`, `secret`, `medical*`, `allergies`, `medications`, `encrypted_payload`, `encrypted_dek`).
- **Justificación:** Cumple trazabilidad forense sin convertir la tabla de auditoría o los logs en una fuga secundaria de datos médicos o credenciales.

---

## 5. Identidad Visual y Sistema de Diseño — Suma Kaugsai (*"Vivir Bonito"*)

- **Nombre institucional de la plataforma:** **Suma Kaugsai**
- **Lema oficial:** *"Vivir Bonito"* (presente en el encabezado institucional, sección de inicio, pie de página, correos transaccionales y configuración editable desde el panel administrativo).
- **Inspiración:** Naturaleza, armonía comunitaria y tradición ancestral del Putumayo y la Amazonía.

| Token / Concepto | Valor Propuesto | Uso |
| :--- | :--- | :--- |
| **Verde Bosque Profundo** (`--brand-forest`) | `#1E3A2F` | Encabezados principales, acciones primarias, anclaje institucional |
| **Verde Hoja / Selva** (`--brand-moss`) | `#3A5A40` | Hover, acentos secundarios, badges positivos |
| **Tierra / Barro Cocido** (`--brand-earth`) | `#8C5A3C` | Acentos cálidos, enlaces destacados, CTAs secundarios |
| **Ocre / Semilla** (`--brand-ochre`) | `#C88A3B` | Alertas suaves, énfasis artesanal, estrellas |
| **Crema / Algodón Natural** (`--bg-cream`) | `#F7F4ED` | Fondo principal del sitio público (calidez y serenidad) |
| **Arena / Piedra** (`--bg-sand`) | `#EAE3D2` | Tarjetas suaves, divisores y bloques de contenido |
| **Carbón Vegetal** (`--text-ink`) | `#1F2421` | Texto principal (alto contraste WCAG AAA sobre crema) |
| **Tipografía Display** | `Cormorant Garamond` o `Fraunces` | Títulos editoriales en el sitio público (serenidad y respeto) |
| **Tipografía UI / Cuerpo** | `Plus Jakarta Sans` o `Inter` | Lectura fluida, tablas administrativas y formularios |
| **Motivos Gráficos** | Patrones geométricos sutiles inspirados en cestería/tejido natural (SVG minimalistas con baja opacidad) | Separadores discretos sin apropiación de iconografía ritual sagrada |

- **Panel Administrativo:** Fondo neutro claro (`#F8F9F7`) con sidebar verde bosque profundo, foco en densidad legible, filtros claros y badges semánticos de estado.
- **Panel de Taitas:** Interfaz calmada, espaciosa, sin menús financieros ni de inventario, priorizando la agenda ceremonial y los avisos de seguridad de sus participantes.
