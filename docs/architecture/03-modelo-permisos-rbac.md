# FASE 1 — Modelo de Permisos (RBAC Granular + Políticas ABAC)

**Principio rector:** Los permisos se evalúan por capacidad (`modulo:accion`), no por el nombre del rol. La verificación es **obligatoria en el Backend** (Guards + Policies) y **reflejada en el Frontend** únicamente para mejorar la experiencia de usuario. Ocultar controles en la interfaz jamás se considera una medida de seguridad.

---

## 1. Catálogo de Permisos por Módulo

| Módulo | Códigos de Permiso (`modulo:accion`) | Descripción |
| :--- | :--- | :--- |
| **Usuarios y Roles** | `users:read`, `users:create`, `users:update`, `users:delete`, `roles:read`, `roles:manage`, `permissions:read` | Administración de cuentas, asignación de roles y matriz de permisos. |
| **Taitas** | `taitas:read`, `taitas:create`, `taitas:update`, `taitas:delete`, `taitas:panel_access` | Gestión de perfiles de Taitas y acceso al panel privado de Taitas. |
| **Ceremonias** | `ceremonies:read`, `ceremonies:create`, `ceremonies:update`, `ceremonies:delete`, `ceremonies:publish`, `ceremonies:read_assigned` | Administración de ceremonias, publicación y consulta de agenda asignada. |
| **Reservas** | `reservations:read`, `reservations:create`, `reservations:update`, `reservations:review`, `reservations:approve`, `reservations:reject`, `reservations:cancel`, `reservations:attendance`, `reservations:read_own`, `reservations:read_assigned` | Flujo completo de reservas, aprobaciones, cancelaciones y registro de asistencia. |
| **Tamizajes de Salud (Sensible)** | `health_screenings:create_own`, `health_screenings:read_own`, `health_screenings:read_assigned`, `health_screenings:read_all`, `health_screenings:update_review`, `health_screenings:manage_retention`, `health_screenings:audit_read` | **Permisos segregados.** Ningún permiso general de usuarios o reservas otorga acceso a tamizajes. |
| **Observaciones de Taita** | `taita_notes:create_assigned`, `taita_notes:read_assigned`, `taita_notes:update_own` | Notas privadas de seguimiento ceremonial vinculadas a ceremonias asignadas. |
| **Productos y Categorías** | `products:read`, `products:create`, `products:update`, `products:delete`, `categories:manage` | Catálogo de la tienda virtual, variantes e imágenes. |
| **Inventario** | `inventory:read`, `inventory:adjust`, `inventory:transfer`, `inventory:movements_read` | Control de stock, entradas, salidas, ajustes y kardex. |
| **Pedidos** | `orders:read`, `orders:update_status`, `orders:cancel`, `orders:refund`, `orders:read_own`, `orders:create_own` | Gestión y seguimiento de pedidos de la tienda. |
| **Pagos** | `payments:read`, `payments:create_own`, `payments:upload_proof_own`, `payments:verify`, `payments:reconcile`, `payments:modify_reconciled` | Validación manual, conciliación y modificación excepcional de pagos conciliados. |
| **Finanzas** | `finance:read`, `finance:incomes_manage`, `finance:expenses_manage`, `finance:receivables_manage`, `finance:payables_manage`, `finance:export` | Contabilidad operativa, flujo de caja y exportación financiera. |
| **Proveedores y Compras** | `suppliers:read`, `suppliers:manage`, `purchases:read`, `purchases:manage`, `purchases:receive` | Proveedores, órdenes de compra y recepción de mercancía. |
| **CRM y Participantes** | `crm:read`, `crm:notes_manage`, `crm:segments_read`, `crm:communications_manage` | Perfil comercial del participante (aislado de datos médicos). |
| **Notificaciones** | `notifications:read_own`, `notifications:templates_manage`, `notifications:send_manual` | Centro de notificaciones y plantillas editables. |
| **Contenido Institucional** | `content:manage` | Testimonios autorizados, FAQ, páginas institucionales y mensajes de contacto. |
| **Reportes y Dashboard** | `dashboard:admin_read`, `reports:read`, `reports:export` | Indicadores operativos y reportes (excluye exportación de salud). |
| **Auditoría** | `audit:read`, `audit:export` | Consulta de logs de auditoría y accesos a datos sensibles. |
| **Configuración y Sistema** | `settings:read`, `settings:manage`, `integrations:manage`, `backups:manage` | Configuración global, pasarelas, seguridad y respaldos. |

---

## 2. Matriz Inicial de Roles vs. Capacidades

> **Nota:** Esta matriz define el *seed* inicial. Un `SUPER_ADMIN` podrá ajustar permisos por rol o crear nuevos roles desde el panel administrativo.

| Módulo / Capacidad | `SUPER_ADMIN` | `ADMIN` | `TAITA` | `COLLABORATOR` | `PARTICIPANT` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Sitio Público & Cuenta Propia | Sí | Sí | Sí | Sí | Sí |
| Usuarios, Roles y Permisos | Total | Solo lectura usuarios | No | No | Solo perfil propio |
| Taitas (CRUD) | Total | Total | Solo perfil propio + Panel Taita | Lectura básica | Lectura pública |
| Ceremonias | Total | Total | Solo asignadas (`read_assigned`) | Lectura operativa | Lectura públicas |
| Reservas | Total | Total (revisión/aprobación/asistencia) | Solo ceremonias asignadas + asistencia | Lectura operativa (según permiso) | Propias (`create`, `read_own`, `cancel` propia) |
| **Tamizajes de Salud** | `read_all`, `manage_retention`, `audit_read` (auditado) | Solo si tiene permiso explícito de revisión (auditado) | **Solo participantes de ceremonias asignadas y en ventana autorizada** (auditado, sin exportación) | **DENEGADO SIEMPRE** | **Solo propio** (`create_own`, `read_own`) |
| Observaciones Privadas Taita | Lectura auditoría (opcional) | No (privadas del Taita) | Crear/leer propias en ceremonias asignadas | No | No |
| Tienda (Productos / Categorías) | Total | Total | No | Lectura / edición según permiso | Lectura pública |
| Inventario | Total | Total | No | Entradas/salidas/lectura | No |
| Pedidos | Total | Total | No | Alistamiento/envío (`update_status`) | Propios (`create_own`, `read_own`) |
| Pagos (Validación y Conciliación) | Total + `modify_reconciled` | Validar/Conciliar (NO modificar conciliados) | No | No | Propios + subir comprobante |
| Finanzas (Ingresos/Egresos/Flujo) | Total | Lectura + registro operativo | No | No | No |
| Proveedores y Compras | Total | Total | No | Recepción mercancía | No |
| CRM (Sin datos de salud) | Total | Total | No | Lectura operativa básica | Preferencias propias |
| Reportes y Dashboard Admin | Total | Operativos y ventas | Dashboard propio de Taita | Parcial según permisos | No |
| Auditoría y Configuración Global | Total | Lectura configuración básica | No | No | No |

---

## 3. Políticas ABAC (Reglas Contextuales Obligatorias en Backend)

Además del `PermissionsGuard` (que valida que el usuario posee el permiso requerido en `rol_permisos`), los servicios sensibles aplican **Policy Guards** con validación contra base de datos:

1. **`HealthScreeningAccessPolicy` (Crítica):**
   - **Participante (`read_own`):** Permitido únicamente si `tamizaje.usuario_id === req.user.id`.
   - **Taita (`read_assigned`):** Permitido únicamente si:
     1. Existe registro activo en `ceremonia_taitas` vinculando `taita.usuario_id === req.user.id` con `reserva.ceremonia_id`.
     2. La reserva se encuentra en un estado revisable/activo (`pendiente_revision`, `en_revision`, `aprobada`, `pendiente_pago`, `confirmada`, `asistio`).
     3. La fecha actual está dentro de la **ventana autorizada** configurada (`ceremonia.fecha_inicio - ventana_previa_dias` hasta `ceremonia.fecha_fin + ventana_posterior_dias`, por defecto 30 días antes y 7 días después).
   - **Personal de tienda / Colaborador:** Bloqueo explícito a nivel de policy incluso si por error se asignara un rol mixto sin revisión de seguridad; nunca hay exportación masiva (`GET /api/health-screenings` sin filtro de reserva/ID no devuelve payloads descifrados).
   - **Efecto obligatorio:** Toda lectura exitosa o denegada inserta un evento en `accesos_datos_sensibles` (`usuario_id`, `tamizaje_id`, `accion`, `autorizado`, `motivo`, `ip`, `user_agent`, `created_at`).

2. **`PaymentReconciliationPolicy`:**
   - Una vez que un pago tiene `reconciled = true`, cualquier intento de modificación o anulación requiere el permiso exclusivo `payments:modify_reconciled`, una justificación textual obligatoria y genera un registro de auditoría de severidad alta.

3. **`CeremonyAssignmentPolicy`:**
   - Un Taita nunca puede consultar el listado de participantes, registrar asistencia ni crear observaciones de una ceremonia en la que no esté explícitamente asignado en `ceremonia_taitas`.

4. **`OwnershipPolicy`:**
   - Endpoints de usuario final (`/api/reservations/:id`, `/api/orders/:id`, `/api/payments/:id/proof`) validan `entity.usuario_id === req.user.id` cuando el usuario no posee el permiso administrativo de lectura global.

---

## 4. Flujo de Verificación en Cada Petición HTTP

```mermaid
sequenceDiagram
    participant C as Cliente (Next.js)
    participant A as JwtAuthGuard
    participant P as PermissionsGuard (RBAC)
    participant B as PolicyGuard (ABAC)
    participant S as DomainService
    participant AU as Audit / SensitiveAccessLog

    C->>A: Request + AccessToken
    A->>A: Valida firma JWT, expiración y estado activo del usuario
    A->>P: Adjunta req.user
    P->>P: Verifica permisos efectivos en BD/caché corta vs @RequirePermissions
    P->>B: Si pasa RBAC, evalúa política contextual
    B->>B: Verifica propiedad / asignación Taita / ventana temporal
    alt Denegado
        B->>AU: Registra intento no autorizado (403)
        B-->>C: 403 Forbidden
    else Autorizado
        B->>S: Ejecuta lógica de negocio
        S->>AU: Registra auditoría / acceso sensible (con redacción)
        S-->>C: 200/201 Respuesta filtrada por DTO
    end
```
