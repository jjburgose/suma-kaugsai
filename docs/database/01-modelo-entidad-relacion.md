# FASE 1 — Modelo de Datos y Diagrama Entidad-Relación (MariaDB + Prisma)

**Plataforma:** **Suma Kaugsai** — *"Vivir Bonito"* (valores iniciales configurables en `configuraciones`: `site.name = "Suma Kaugsai"`, `site.motto = "Vivir Bonito"`, `finance.currency = "COP"`, `general.timezone = "America/Bogota"`).  
**Motor:** MariaDB 11.x (`InnoDB`, `utf8mb4_unicode_ci`) · **ORM:** Prisma ORM  
**Convenciones Obligatorias:**
- Identificadores primarios: `CHAR(36)` (UUID v4 o CUID2) para evitar enumeración secuencial (IDOR) en URLs públicas/privadas.
- Montos monetarios: `DECIMAL(14,2)` (nunca `FLOAT` ni `DOUBLE`).
- Timestamps: `created_at` y `updated_at` (`DATETIME(3)`) en todas las entidades; `deleted_at` (`DATETIME(3) NULL`) para eliminación lógica en entidades de negocio.
- Integridad referencial: Claves foráneas explícitas (`ON DELETE RESTRICT` por defecto en registros contables/reservas/auditoría; `CASCADE` solo en tablas pivote o detalles de carrito).

---

## 1. Diagramas Entidad-Relación por Subdominio

### 1.1 Identidad, RBAC, Perfiles, Direcciones y CRM

```mermaid
erDiagram
    usuarios ||--o| perfiles : tiene
    usuarios ||--o{ usuario_roles : posee
    roles ||--o{ usuario_roles : agrupa
    roles ||--o{ rol_permisos : contiene
    permisos ||--o{ rol_permisos : define
    usuarios ||--o{ refresh_tokens : mantiene
    usuarios ||--o{ direcciones : registra
    usuarios ||--o| taitas : perfil_taita
    usuarios ||--o{ notas_crm : recibe
    usuarios ||--o{ consentimientos : otorga

    usuarios {
        char36 id PK
        varchar email UK
        varchar password_hash
        boolean is_active
        boolean email_verified
        datetime last_login_at
        datetime deleted_at
        datetime created_at
        datetime updated_at
    }
    perfiles {
        char36 id PK
        char36 usuario_id FK
        varchar first_name
        varchar last_name
        varchar document_type
        varchar document_number
        varchar phone
        date birth_date
        varchar preferred_channel
        boolean marketing_consent
        datetime created_at
        datetime updated_at
    }
    roles {
        char36 id PK
        varchar code UK
        varchar name
        boolean is_system
        datetime created_at
        datetime updated_at
    }
    permisos {
        char36 id PK
        varchar code UK
        varchar module
        varchar action
        varchar description
    }
    usuario_roles {
        char36 usuario_id PK
        char36 rol_id PK
        datetime assigned_at
    }
    rol_permisos {
        char36 rol_id PK
        char36 permiso_id PK
    }
    refresh_tokens {
        char36 id PK
        char36 usuario_id FK
        char36 family_id
        varchar token_hash UK
        datetime expires_at
        datetime revoked_at
        varchar ip_address
    }
    direcciones {
        char36 id PK
        char36 usuario_id FK
        varchar label
        varchar country
        varchar department
        varchar city
        varchar address_line
        varchar postal_code
        boolean is_default
    }
    notas_crm {
        char36 id PK
        char36 usuario_id FK
        char36 author_id FK
        text content
        datetime created_at
    }
```

---

### 1.2 Ceremonias, Taitas, Reservas y Tamizaje Confidencial de Salud

```mermaid
erDiagram
    taitas ||--o{ ceremonia_taitas : guia
    ceremonias ||--o{ ceremonia_taitas : asignada_a
    ceremonias ||--o{ reservas : recibe
    usuarios ||--o{ reservas : solicita
    reservas ||--o{ historial_reservas : registra_cambios
    reservas ||--o| tamizajes_salud : vincula_confidencial
    usuarios ||--o{ tamizajes_salud : titular
    consentimientos ||--o{ tamizajes_salud : autoriza
    tamizajes_salud ||--o{ accesos_datos_sensibles : audita_accesos
    usuarios ||--o{ accesos_datos_sensibles : accede
    reservas ||--o{ observaciones_taita : seguimiento

    taitas {
        char36 id PK
        char36 usuario_id FK
        varchar public_name
        text authorized_bio
        text experience
        text lineage
        boolean lineage_consent
        boolean is_public
        datetime deleted_at
    }
    ceremonias {
        char36 id PK
        varchar slug UK
        varchar title
        text description
        datetime start_at
        datetime end_at
        int duration_hours
        varchar location
        int max_capacity
        decimal price
        datetime booking_open_at
        datetime booking_close_at
        varchar status
        datetime deleted_at
    }
    ceremonia_taitas {
        char36 ceremonia_id PK
        char36 taita_id PK
        boolean is_lead
    }
    reservas {
        char36 id PK
        varchar code UK
        char36 ceremonia_id FK
        char36 usuario_id FK
        varchar status
        decimal amount
        int waitlist_position
        datetime payment_due_at
        varchar attendance_status
        datetime deleted_at
    }
    historial_reservas {
        char36 id PK
        char36 reserva_id FK
        varchar previous_status
        varchar new_status
        text justification
        char36 changed_by FK
        datetime created_at
    }
    tamizajes_salud {
        char36 id PK
        char36 reserva_id FK
        char36 usuario_id FK
        char36 consentimiento_id FK
        longtext encrypted_payload
        text encrypted_dek
        varchar iv
        varchar auth_tag
        varchar key_version
        varchar risk_flag
        datetime retention_until
        datetime deleted_at
    }
    consentimientos {
        char36 id PK
        char36 usuario_id FK
        varchar type
        varchar version
        text document_hash
        boolean accepted
        datetime accepted_at
        datetime revoked_at
        varchar ip_address
    }
    accesos_datos_sensibles {
        char36 id PK
        char36 tamizaje_id FK
        char36 usuario_id FK
        varchar action
        boolean granted
        varchar reason
        varchar ip_address
        datetime created_at
    }
    observaciones_taita {
        char36 id PK
        char36 reserva_id FK
        char36 taita_id FK
        longtext encrypted_note
        varchar iv
        varchar auth_tag
        datetime created_at
    }
```

---

### 1.3 Tienda Virtual, Inventario, Carrito, Pedidos y Proveedores

```mermaid
erDiagram
    categorias ||--o{ categorias : subcategoria
    categorias ||--o{ productos : clasifica
    productos ||--o{ producto_imagenes : muestra
    productos ||--o{ variantes_productos : ofrece
    productos ||--o{ inventarios : controla
    variantes_productos ||--o| inventarios : stock_variante
    inventarios ||--o{ movimientos_inventario : kardex
    usuarios ||--o| carritos : activo
    carritos ||--o{ carrito_detalles : contiene
    usuarios ||--o{ pedidos : realiza
    direcciones ||--o{ pedidos : destino
    pedidos ||--o{ detalle_pedidos : compone
    proveedores ||--o{ ordenes_compra : suministra
    ordenes_compra ||--o{ detalle_orden_compra : detalla

    categorias {
        char36 id PK
        char36 parent_id FK
        varchar slug UK
        varchar name
        boolean is_active
        datetime deleted_at
    }
    productos {
        char36 id PK
        char36 categoria_id FK
        varchar slug UK
        varchar sku UK
        varchar reference_code
        varchar name
        decimal price
        decimal promo_price
        decimal weight_grams
        varchar dimensions
        varchar status
        boolean is_featured
        datetime deleted_at
    }
    producto_imagenes {
        char36 id PK
        char36 producto_id FK
        varchar url
        int sort_order
        boolean is_primary
    }
    variantes_productos {
        char36 id PK
        char36 producto_id FK
        varchar sku UK
        varchar name
        json attributes
        decimal price_override
        boolean is_active
    }
    inventarios {
        char36 id PK
        char36 producto_id FK
        char36 variante_id FK
        int stock_actual
        int stock_reservado
        int stock_minimo
        varchar location_code
        datetime updated_at
    }
    movimientos_inventario {
        char36 id PK
        char36 inventario_id FK
        varchar type
        int quantity
        int previous_stock
        int new_stock
        varchar reference_type
        char36 reference_id
        char36 responsible_id FK
        datetime created_at
    }
    carritos {
        char36 id PK
        char36 usuario_id FK
        varchar session_token UK
        varchar coupon_code
        datetime expires_at
    }
    carrito_detalles {
        char36 id PK
        char36 carrito_id FK
        char36 producto_id FK
        char36 variante_id FK
        int quantity
        decimal unit_price
    }
    pedidos {
        char36 id PK
        varchar code UK
        char36 usuario_id FK
        char36 direccion_id FK
        varchar delivery_method
        varchar status
        decimal subtotal
        decimal discount_amount
        decimal shipping_amount
        decimal tax_amount
        decimal total
        varchar tracking_number
        datetime created_at
    }
    detalle_pedidos {
        char36 id PK
        char36 pedido_id FK
        char36 producto_id FK
        char36 variante_id FK
        varchar product_name_snapshot
        int quantity
        decimal unit_price
        decimal line_total
    }
    proveedores {
        char36 id PK
        varchar tax_id UK
        varchar name
        varchar contact_name
        varchar email
        varchar phone
        int rating
        varchar status
        datetime deleted_at
    }
    ordenes_compra {
        char36 id PK
        varchar code UK
        char36 proveedor_id FK
        varchar status
        decimal total_amount
        datetime expected_at
        datetime received_at
    }
    detalle_orden_compra {
        char36 id PK
        char36 orden_compra_id FK
        char36 producto_id FK
        char36 variante_id FK
        int ordered_qty
        int received_qty
        decimal unit_cost
    }
```

---

### 1.4 Pagos, Finanzas, Notificaciones, Auditoría y Configuración

```mermaid
erDiagram
    reservas ||--o{ pagos : paga_reserva
    pedidos ||--o{ pagos : paga_pedido
    pagos ||--o{ transacciones_pasarela : eventos_pasarela
    pagos ||--o{ comprobantes_pago : soportes_manuales
    pagos ||--o| ingresos : genera_ingreso
    categorias_financieras ||--o{ ingresos : clasifica_ing
    categorias_financieras ||--o{ egresos : clasifica_egr
    ordenes_compra ||--o{ egresos : genera_egreso
    plantillas_notificacion ||--o{ notificaciones : instancia
    usuarios ||--o{ notificaciones : destinatario
    usuarios ||--o{ auditoria : actor

    pagos {
        char36 id PK
        varchar reference_code UK
        char36 reserva_id FK
        char36 pedido_id FK
        char36 usuario_id FK
        varchar method
        varchar provider
        varchar status
        decimal amount
        varchar currency
        boolean reconciled
        datetime reconciled_at
        char36 verified_by FK
    }
    transacciones_pasarela {
        char36 id PK
        char36 pago_id FK
        varchar provider
        varchar external_tx_id
        varchar external_event_id
        varchar status
        json raw_payload_sanitized
        boolean signature_verified
        datetime processed_at
    }
    comprobantes_pago {
        char36 id PK
        char36 pago_id FK
        varchar storage_key
        varchar original_name
        varchar mime_type
        int size_bytes
        varchar review_status
        text review_notes
        char36 reviewed_by FK
    }
    categorias_financieras {
        char36 id PK
        varchar type
        varchar code UK
        varchar name
        boolean is_active
    }
    ingresos {
        char36 id PK
        char36 categoria_id FK
        char36 pago_id FK
        varchar source_type
        decimal amount
        varchar currency
        varchar payment_method
        varchar status
        datetime occurred_at
        char36 recorded_by FK
    }
    egresos {
        char36 id PK
        char36 categoria_id FK
        char36 orden_compra_id FK
        char36 proveedor_id FK
        decimal amount
        varchar currency
        varchar payment_method
        varchar status
        datetime due_date
        datetime paid_at
        char36 recorded_by FK
    }
    plantillas_notificacion {
        char36 id PK
        varchar code UK
        varchar channel
        varchar subject
        text body_template
        boolean is_active
    }
    notificaciones {
        char36 id PK
        char36 usuario_id FK
        char36 plantilla_id FK
        varchar channel
        varchar event_type
        varchar status
        varchar recipient_address
        datetime sent_at
        datetime read_at
    }
    auditoria {
        char36 id PK
        char36 usuario_id FK
        varchar module
        varchar action
        varchar entity_name
        char36 entity_id
        varchar outcome
        json before_redacted
        json after_redacted
        varchar ip_address
        datetime created_at
    }
    configuraciones {
        char36 id PK
        varchar key UK
        json value
        varchar group_name
        boolean is_public
        datetime updated_at
    }
```

---

## 2. Resumen de Entidades, Índices y Restricciones Clave

Se contemplan **43 entidades normalizadas** (las 38 obligatorias del requerimiento + 5 tablas de soporte esencial: `refresh_tokens`, `observaciones_taita`, `notas_crm`, `testimonios`, `preguntas_frecuentes`/`mensajes_contacto`):

| Entidad | Índices / Restricciones Críticas | Justificación |
| :--- | :--- | :--- |
| `usuarios` | `UNIQUE(email)`, `INDEX(is_active, deleted_at)` | Login rápido y prevención de cuentas duplicadas. |
| `refresh_tokens` | `UNIQUE(token_hash)`, `INDEX(usuario_id, family_id)` | Rotación y revocación inmediata de familias de sesión comprometidas. |
| `ceremonias` | `UNIQUE(slug)`, `INDEX(status, start_at)` | Búsqueda rápida en calendario público y filtros por fecha. |
| `reservas` | `UNIQUE(code)`, `INDEX(ceremonia_id, status)`, `INDEX(usuario_id, ceremonia_id)` | Conteo rápido de cupos bajo bloqueo `FOR UPDATE` y prevención de duplicados activos. |
| `tamizajes_salud` | `UNIQUE(reserva_id)`, `INDEX(usuario_id)`, `INDEX(retention_until)` | Relación 1:1 con reserva; consultas acotadas y purga por retención legal. |
| `accesos_datos_sensibles` | `INDEX(tamizaje_id, created_at)`, `INDEX(usuario_id, created_at)` | Trazabilidad obligatoria de toda consulta o intento de acceso a salud. |
| `productos` / `variantes_productos` | `UNIQUE(slug)`, `UNIQUE(sku)`, `INDEX(categoria_id, status)` | Catálogo SEO, búsqueda por SKU y filtrado eficiente. |
| `inventarios` | `UNIQUE(producto_id, variante_id)`, `INDEX(stock_actual, stock_minimo)` | Un registro único de stock por SKU vendible y alertas de stock mínimo. |
| `movimientos_inventario` | `INDEX(inventario_id, created_at)`, `INDEX(reference_type, reference_id)` | Kardex auditable e idempotente por pedido u orden de compra. |
| `pagos` | `UNIQUE(reference_code)`, `INDEX(reserva_id)`, `INDEX(pedido_id)`, `INDEX(status, reconciled)` | Conciliación contable y validación rápida de pagos pendientes. |
| `transacciones_pasarela` | `UNIQUE(provider, external_event_id)`, `INDEX(external_tx_id)` | **Idempotencia estricta** frente a reintentos de webhooks. |
| `ingresos` / `egresos` | `INDEX(occurred_at, categoria_id)`, `INDEX(status, due_date)` | Flujo de caja, reportes por periodo y control de CxC / CxP. |
| `auditoria` | `INDEX(module, entity_id)`, `INDEX(usuario_id, created_at)` | Investigación forense y reportes de actividad administrativa. |

---

## 3. Justificación de Relaciones Principales

1. **`usuarios` ↔ `roles` ↔ `permisos` (N:M doble):** Permite asignar múltiples roles a un usuario (ej. un Taita que también sea Administrador) y modificar permisos por rol sin alterar código fuente.
2. **`ceremonias` ↔ `taitas` (`ceremonia_taitas`, N:M):** Una ceremonia puede ser guiada por varios Taitas y un Taita guía múltiples ceremonias. Además sirve como ancla de seguridad para la política ABAC de tamizajes.
3. **`reservas` 1:1 `tamizajes_salud` (Separación Lógica):** Aunque se vinculan por `reserva_id`, `tamizajes_salud` vive en una tabla independiente con payload cifrado (AES-256-GCM) y nunca se selecciona en consultas Prisma de `reservas` o `usuarios`.
4. **`productos` 1:N `variantes_productos` → `inventarios`:** Soporta tanto productos simples (`variante_id IS NULL`) como productos con variantes (tallas, gramajes, aromas), manteniendo control transaccional unificado de stock y kardex.
5. **`pagos` → `transacciones_pasarela` (1:N) y `comprobantes_pago` (1:N):** Permite múltiples intentos de pasarela o reenvío de comprobante si uno previo fue rechazado, preservando el historial completo sin sobrescribir evidencia.
6. **`pagos` 1:1 `ingresos` y `ordenes_compra` 1:N `egresos`:** Conecta la operación comercial con la contabilidad financiera real (incluyendo pagos parciales a proveedores en `egresos`), evitando registros duplicados y facilitando el flujo de caja.

---

## 4. Estrategia de Cifrado de Datos Sensibles y Gestión de Claves

1. **Separación de llaves:** La llave maestra (`HEALTH_DATA_KEK_V1`, 32 bytes base64) **nunca se guarda en MariaDB ni en el repositorio**. En desarrollo se provee por `.env` local; en producción se inyecta desde un gestor de secretos (AWS KMS / GCP KMS / HashiCorp Vault / Docker Secrets).
2. **Cifrado autenticado (Envelope Encryption):**
   - Al guardar `tamizajes_salud`, se genera una DEK aleatoria por registro.
   - `encrypted_payload = AES-256-GCM(DEK, JSON(campos_medicos), iv, aad=reserva_id)`.
   - `encrypted_dek = AES-256-GCM(KEK_Vn, DEK, iv_kek)`.
   - El uso de `aad = reserva_id` vincula criptográficamente el texto cifrado a su reserva, impidiendo intercambio de registros en BD.
3. **Rotación y Retención:**
   - Un comando CLI seguro (`scripts/rotate-kek.ts`) podrá re-cifrar solo `encrypted_dek` de `v1` a `v2` sin re-cifrar payloads.
   - Un job programado evalúa `retention_until`: al cumplirse el plazo legal/configurado, sobrescribe `encrypted_payload` y `encrypted_dek` con `NULL` (*crypto-shredding*), conservando únicamente el rastro estadístico/legal no identificable si es requerido.

---

## 5. Estrategia de Respaldos (Backups)

- **Respaldo diario automatizado (`mariadb-dump --single-transaction --routines --triggers`):** Consistente sin bloquear tablas InnoDB.
- **Cifrado del respaldo en tránsito/reposo:** Compresión `gzip` + cifrado simétrico/asimétrico (`age` o `gpg` / `openssl enc -aes-256-cbc -pbkdf2`) con clave independiente antes de subir a almacenamiento externo off-site.
- **Retención GFS:** 7 diarios, 4 semanales, 12 mensuales, con prueba trimestral de restauración documentada en `docs/deployment/`.
