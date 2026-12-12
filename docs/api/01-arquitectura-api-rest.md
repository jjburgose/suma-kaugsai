# FASE 1 — Arquitectura y Contrato Preliminar de la API REST

**Prefijo base:** `/api` · **Documentación OpenAPI/Swagger:** `/api/docs` (protegida o deshabilitada en producción según configuración)  
**Formato:** `application/json; charset=utf-8`

---

## 1. Convenciones Globales

### 1.1 Respuesta Estándar de Éxito
```json
{
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "timestamp": "2026-12-12T16:30:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 145,
      "totalPages": 8
    }
  }
}
```

### 1.2 Respuesta Estándar de Error (Centralized Exception Filter)
```json
{
  "error": {
    "code": "RESERVATION_CAPACITY_EXCEEDED",
    "message": "No hay cupos disponibles para esta ceremonia.",
    "statusCode": 409,
    "details": [],
    "requestId": "req_01J...",
    "timestamp": "2026-12-12T16:30:00.000Z"
  }
}
```

### 1.3 Paginación, Búsqueda, Filtros y Ordenamiento
Todos los endpoints de listado aceptan:
- `?page=1&limit=20` (máximo `limit=100`, validado con DTO).
- `?search=texto` (búsqueda sanitizada sobre campos permitidos).
- `?sortBy=createdAt&sortOrder=desc` (lista blanca de columnas ordenables para prevenir errores/abuso).
- Filtros específicos por dominio (`status`, `from`, `to`, `categoryId`, `taitaId`, `ceremonyId`).

### 1.4 Seguridad de Transporte y Sesiones
- Access Token en header `Authorization: Bearer <token>` (o cookie `HttpOnly` según flujo).
- Refresh Token exclusivamente en cookie `HttpOnly`, `SameSite=Lax`, `Secure` (producción), ruta restringida `/api/auth`.
- Endpoints sensibles (`/api/health-screenings/*`) responden siempre con `Cache-Control: no-store, no-cache, must-revalidate` y `Pragma: no-cache`.

---

## 2. Mapa de Endpoints por Módulo

### 2.1 Autenticación (`/api/auth`)
| Método | Ruta | Auth | Permiso | Descripción y Validaciones |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/auth/register` | Pública | — | Registro de participante. Valida email único, política de contraseña fuerte (min 10 chars, complejidad) y aceptación de términos. Rate-limited. |
| `POST` | `/api/auth/login` | Pública | — | Verifica credenciales (Argon2id), bloqueo temporal tras intentos fallidos, emite Access + Refresh cookie rotativa. |
| `POST` | `/api/auth/refresh` | Cookie | — | Rota Refresh Token; si detecta reutilización de token revocado, invalida toda la familia de sesión. |
| `POST` | `/api/auth/logout` | JWT | — | Revoca el Refresh Token actual y limpia cookie. |
| `POST` | `/api/auth/forgot-password` | Pública | — | Respuesta uniforme (anti-enumeración). Genera token temporal hasheado con expiración de 30 min. |
| `POST` | `/api/auth/reset-password` | Pública | — | Valida token temporal, actualiza hash Argon2id y revoca todas las sesiones activas del usuario. |
| `GET` | `/api/auth/me` | JWT | — | Retorna usuario actual, perfil básico, roles y lista efectiva de permisos (sin datos médicos). |

### 2.2 Usuarios, Roles y Permisos (`/api/users`, `/api/roles`)
| Método | Ruta | Auth | Permiso | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `GET` | `/api/users` | JWT | `users:read` | Listado paginado con búsqueda, filtro por rol/estado. **Nunca retorna tamizajes.** |
| `GET` | `/api/users/:id` | JWT | `users:read` | Detalle comercial/operativo del usuario. |
| `POST` | `/api/users` | JWT | `users:create` | Creación administrativa con asignación inicial de roles. |
| `PATCH` | `/api/users/:id` | JWT | `users:update` | Actualización de datos y estado activo. |
| `DELETE` | `/api/users/:id` | JWT | `users:delete` | Eliminación lógica (`deleted_at`) + revocación de tokens. |
| `GET/POST/PATCH` | `/api/roles`, `/api/roles/:id/permissions` | JWT | `roles:read` / `roles:manage` | Administración dinámica de roles y asignación de permisos. |

### 2.3 Taitas (`/api/taitas`)
| Método | Ruta | Auth | Permiso | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `GET` | `/api/taitas/public` | Pública | — | Listado público de Taitas activos; oculta `lineage` si `lineage_consent === false`. |
| `GET/POST/PATCH/DELETE` | `/api/taitas`, `/api/taitas/:id` | JWT | `taitas:*` | CRUD administrativo y gestión de consentimiento de linaje. |
| `GET` | `/api/taitas/me/dashboard` | JWT | `taitas:panel_access` | Agenda asignada, ceremonias próximas y resumen operativo del Taita autenticado. |
| `POST/GET` | `/api/taitas/me/reservations/:reservationId/notes` | JWT | `taita_notes:*_assigned` | Observaciones privadas cifradas del Taita sobre una reserva de su ceremonia asignada. |

### 2.4 Ceremonias (`/api/ceremonies`)
| Método | Ruta | Auth | Permiso | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `GET` | `/api/ceremonies/public` | Pública | — | Calendario público con cupos disponibles calculados en tiempo real. |
| `GET` | `/api/ceremonies` | JWT | `ceremonies:read` o `read_assigned` | Listado administrativo (o filtrado a asignadas para Taitas). |
| `GET` | `/api/ceremonies/:id` | Mixta | Pública (si publicada) / JWT | Detalle de ceremonia, Taitas asignados y disponibilidad. |
| `POST/PATCH/DELETE` | `/api/ceremonies`, `/api/ceremonies/:id` | JWT | `ceremonies:create/update/delete` | CRUD, asignación de Taitas y archivado lógico. |
| `PATCH` | `/api/ceremonies/:id/publish` | JWT | `ceremonies:publish` | Publicar/despublicar ceremonia validando campos mínimos requeridos. |

### 2.5 Reservas (`/api/reservations`)
| Método | Ruta | Auth | Permiso | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `GET` | `/api/reservations` | JWT | `reservations:read` / `read_assigned` / `read_own` | Filtrado automático por alcance del actor. **Nunca incluye payload médico.** |
| `POST` | `/api/reservations` | JWT | `reservations:create` | Transacción con `FOR UPDATE` sobre ceremonia; valida ventana, duplicados y cupos (o lista de espera). |
| `GET` | `/api/reservations/:id` | JWT | Alcance + Ownership/Assignment | Detalle de reserva, historial de estados y estado del pago (solo indicador booleano `hasHealthScreening`). |
| `PATCH` | `/api/reservations/:id/status` | JWT | `reservations:update` | Transición validada por máquina de estados con registro en `historial_reservas`. |
| `POST` | `/api/reservations/:id/approve` | JWT | `reservations:approve` | Aprueba con justificación obligatoria y habilita `pendiente_pago` con fecha límite. |
| `POST` | `/api/reservations/:id/reject` | JWT | `reservations:reject` | Rechaza con justificación, libera cupo y dispara promoción de lista de espera. |
| `POST` | `/api/reservations/:id/cancel` | JWT | `reservations:cancel` o propia | Aplica política de cancelación, libera cupo y registra solicitud de devolución si aplica. |
| `PATCH` | `/api/reservations/:id/attendance` | JWT | `reservations:attendance` | Registra `asistio` o `no_asistio` (Admin o Taita asignado). |

### 2.6 Tamizajes de Salud — Módulo Segregado (`/api/health-screenings`)
| Método | Ruta | Auth | Permiso + Policy | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/health-screenings` | JWT | `health_screenings:create_own` + Ownership | Registra consentimiento versionado y cifra payload médico (AES-256-GCM) asociado a la reserva del usuario. |
| `GET` | `/api/health-screenings/:reservationId` | JWT | `read_own` / `read_assigned` / `read_all` + `HealthScreeningAccessPolicy` | Descifra en memoria según política estricta, exige y guarda registro en `accesos_datos_sensibles`. `Cache-Control: no-store`. |
| `PATCH` | `/api/health-screenings/:id` | JWT | `health_screenings:update_review` + Policy | Actualiza indicador de riesgo (`risk_flag`) o notas de protocolo de seguridad; audita acceso. |
| `POST` | `/api/health-screenings/:id/revoke-consent` | JWT | Ownership / `manage_retention` | Permite retiro de consentimiento y agenda anonimización/eliminación conforme a normativa. |

### 2.7 Tienda, Inventario, Carrito y Pedidos (`/api/products`, `/api/inventory`, `/api/cart`, `/api/orders`)
| Método | Ruta | Auth | Permiso | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `GET` | `/api/products`, `/api/products/:id` | Pública / JWT | — / `products:read` | Catálogo público con filtros (categoría, precio, destacados, búsqueda) y vista admin. |
| `POST/PATCH/DELETE` | `/api/products`, `/api/categories` | JWT | `products:*`, `categories:manage` | CRUD completo de productos, imágenes, variantes y categorías. |
| `GET/POST` | `/api/inventory`, `/api/inventory/movements` | JWT | `inventory:read`, `inventory:adjust/transfer` | Stock actual, alertas de mínimo y movimientos transaccionales con `FOR UPDATE`. |
| `GET/POST/PATCH/DELETE` | `/api/cart`, `/api/cart/items` | Mixta | — | Carrito persistente, cálculo de subtotales, cupones y envío. |
| `POST/GET/PATCH` | `/api/orders`, `/api/orders/:id`, `/api/orders/:id/status` | JWT | `orders:*` | Checkout transaccional con descuento atómico de inventario y máquina de 9 estados. |

### 2.8 Pagos, Webhooks y Finanzas (`/api/payments`, `/api/webhooks`, `/api/finance`)
| Método | Ruta | Auth | Permiso | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/payments` | JWT | `payments:create_own` | Inicia pago (pasarela o método manual) para una reserva aprobada o pedido. |
| `POST` | `/api/payments/:id/proof` | JWT | `payments:upload_proof_own` | Sube comprobante (validación MIME/magic bytes, almacenamiento privado). |
| `GET` | `/api/payments/:id/proof/:proofId` | JWT | `payments:read` o Ownership | Descarga controlada de comprobante privado. |
| `POST` | `/api/payments/:id/verify` | JWT | `payments:verify` | Aprobación/rechazo administrativo de pago manual; dispara confirmación e ingreso contable. |
| `POST` | `/api/payments/:id/reconcile` | JWT | `payments:reconcile` | Marca pago como conciliado (bloquea ediciones sin `payments:modify_reconciled`). |
| `POST` | `/api/webhooks/:provider` | Firma HMAC | Verificación criptográfica | Procesamiento idempotente (`UNIQUE(provider, external_event_id)`) de Wompi, Mercado Pago, Stripe o Sandbox. |
| `GET/POST/PATCH` | `/api/finance/incomes`, `/api/finance/expenses`, `/api/finance/cashflow` | JWT | `finance:*` | Gestión contable, CxC/CxP, flujo de caja y exportación Excel/PDF. |

### 2.9 Proveedores, CRM, Reportes, Notificaciones, Auditoría y Configuración
- `/api/suppliers` y `/api/purchase-orders` (`POST .../receive` actualiza inventario y genera egreso/CxP).
- `/api/crm/participants` y `/api/crm/participants/:id/notes` (estrictamente sin datos médicos).
- `/api/notifications`, `/api/notification-templates` (plantillas editables con validación anti-datos médicos).
- `/api/reports/*` y `/api/dashboard/summary` (indicadores reales agregados desde MariaDB).
- `/api/audit` y `/api/audit/sensitive-access` (solo lectura, `audit:read` / `health_screenings:audit_read`).
- `/api/settings` (`GET /api/settings/public` para branding/moneda/políticas públicas; `PATCH /api/settings` para `settings:manage`).
- `/api/public/content` (testimonios autorizados, FAQ, formulario de contacto).

---

## 3. Códigos de Error Estandarizados

| HTTP | Código Ejemplo | Escenario |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Payload inválido (Zod / ValidationPipe). |
| `401` | `UNAUTHORIZED` / `TOKEN_EXPIRED` | Ausencia o invalidez de JWT. |
| `403` | `FORBIDDEN_PERMISSION` / `FORBIDDEN_POLICY` | Falta permiso RBAC o violación de política ABAC (registrado en auditoría). |
| `404` | `RESOURCE_NOT_FOUND` | Entidad inexistente o sin acceso autorizado. |
| `409` | `CAPACITY_EXCEEDED` / `DUPLICATE_RESERVATION` / `INSUFFICIENT_STOCK` / `INVALID_STATE_TRANSITION` | Regla de negocio o conflicto de concurrencia. |
| `422` | `PAYMENT_ALREADY_RECONCILED` / `CONSENT_REQUIRED` | Entidad no procesable por precondición de negocio. |
| `429` | `RATE_LIMIT_EXCEEDED` | Protección contra fuerza bruta / abuso. |
| `500` | `INTERNAL_SERVER_ERROR` | Error inesperado (sin exponer stack trace ni detalles SQL en producción). |
