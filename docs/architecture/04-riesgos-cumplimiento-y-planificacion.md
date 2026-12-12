# FASE 1 — Matriz de Riesgos, Cumplimiento Normativo y Planificación (Fases 1–9)

---

## 1. Matriz de Riesgos Técnicos, de Seguridad y Operativos

| ID | Riesgo | Probabilidad | Impacto | Estrategia de Mitigación Concreta |
| :--- | :--- | :---: | :---: | :--- |
| **R-01** | **Filtración o acceso indebido a datos de tamizaje de salud** | Media | Crítico | Cifrado AES-256-GCM con KEK fuera de BD, separación lógica de endpoints, políticas ABAC + `accesos_datos_sensibles`, `Cache-Control: no-store`, cero almacenamiento en `localStorage`, redacción en logs y prohibición de exportación masiva. |
| **R-02** | **Sobreventa de cupos en ceremonias bajo alta concurrencia** | Media | Alto | Bloqueo pesimista (`SELECT ... FOR UPDATE`) sobre la fila de la ceremonia dentro de transacción ACID en MariaDB + validación de duplicados + prueba automatizada de concurrencia. |
| **R-03** | **Descuento duplicado o stock negativo en inventario** | Media | Alto | Bloqueo `FOR UPDATE` sobre `inventarios`, verificación atómica + creación de `movimientos_inventario` en la misma transacción e idempotencia por `pedido_id`. |
| **R-04** | **Procesamiento duplicado o suplantación de webhooks de pago** | Media | Crítico | Validación criptográfica HMAC sobre `rawBody`, restricción `UNIQUE(provider, external_event_id)` en `transacciones_pasarela` y máquina de estados que impide confirmar pagos ya finalizados. |
| **R-05** | **Modificación no autorizada de pagos conciliados o auditoría** | Baja | Crítico | Permiso exclusivo `payments:modify_reconciled` + justificación obligatoria; tabla `auditoria` append-only sin endpoints de edición/borrado. |
| **R-06** | **Carga de archivos maliciosos en comprobantes de pago** | Media | Alto | Almacenamiento fuera del webroot, validación de extensión + MIME + magic bytes, renombrado UUIDv4, descarga autenticada con `Content-Disposition: attachment` y hook para escaneo antivirus (ClamAV). |
| **R-07** | **Escalación de privilegios por confiar en validaciones de UI** | Media | Crítico | Guards RBAC + Policies ABAC obligatorios en 100% de endpoints privados en NestJS + suite de pruebas negativas de autorización. |
| **R-08** | **Exposición accidental de datos médicos en correos o WhatsApp** | Media | Crítico | Motor de plantillas con lista blanca estricta de variables comerciales (`reserva_codigo`, `fecha`, `ceremonia`) y filtro programático que rechaza cualquier clave o dato del módulo de salud. |
| **R-09** | **Pérdida de llave KEK de cifrado de tamizajes** | Baja | Crítico | Gestión externa con respaldo seguro cifrado en bóveda de secretos y versión `key_version` para rotación controlada. |
| **R-10** | **Riesgo legal por presentar ceremonias como actos médicos o comercializar productos regulados sin soporte** | Alta | Crítico | Redacción no-médica en todo el sitio, advertencia obligatoria en tamizajes, trazabilidad de consentimiento y checklist legal obligatorio antes de salir a producción (ver Sección 2). |

---

## 2. Análisis de Cumplimiento Normativo (Colombia)

> **Advertencia legal:** El consentimiento digital por sí solo **no** resuelve todas las obligaciones jurídicas. La arquitectura tecnológica provee los controles técnicos exigidos, pero la operación productiva debe ser validada por asesoría legal especializada en Colombia.

### 2.1 Protección de Datos Personales y Datos Sensibles (Ley 1581 de 2012 y Decreto 1074 de 2015)
- **Datos sensibles (Art. 5 y 6, Ley 1581/2012):** Los antecedentes de salud son datos sensibles de especial protección. El sistema implementa:
  - Autorización previa, expresa e informada con control de versiones (`consentimientos`) y evidencia auditable (fecha, versión, hash del texto, IP).
  - Finalidad estrictamente diferenciada: el consentimiento para el tamizaje de seguridad está separado del consentimiento para comunicaciones comerciales (`marketing_consent`).
  - **Prohibición técnica:** Ninguna consulta de CRM, segmentación o marketing tiene acceso a `tamizajes_salud`.
  - Derechos ARCO / Habeas Data (conocer, actualizar, rectificar y suprimir/revocar autorización cuando proceda legalmente) soportados mediante flujo de retiro de consentimiento y política de retención/crypto-shredding.
  - Preparación para inscripción/actualización ante el **RNBD** (Registro Nacional de Bases de Datos de la SIC) si la entidad alcanza los umbrales legales de activos o naturaleza jurídica aplicables.

### 2.2 Comercio Electrónico y Protección al Consumidor (Ley 1480 de 2011)
- Identificación clara del responsable/comercio, canales de PQRS y contacto visible en el sitio público.
- Precios totales en COP (con impuestos y costos de envío transparentes antes de pagar).
- Flujos preparados para **derecho de retracto** (5 días hábiles en ventas a distancia para productos que apliquen), reversión del pago y políticas claras de devolución/cancelación de pedidos y reservas.

### 2.3 Obligaciones Tributarias y Contables (DIAN)
- Registro estructurado de ingresos, impuestos aplicables (`tax_amount` configurable) y comprobantes internos de pago.
- **Pendiente regulatorio para producción:** Si la persona jurídica o natural que opera la Maloca está obligada a expedir **Factura Electrónica de Venta** o **Documento Equivalente Electrónico** ante la DIAN, se deberá conectar un proveedor tecnológico autorizado mediante adaptador dedicado (el sistema ya prepara los campos fiscales de clientes, proveedores, impuestos y consecutivos).

### 2.4 Productos Tradicionales y Ceremonias de Medicina Ancestral
- **No medicalización:** Ningún contenido público o privado puede presentar las ceremonias como tratamiento médico, diagnóstico ni cura terapéutica. El tamizaje incluye advertencia explícita y protocolo de remisión a valoración médica profesional en casos de riesgo.
- **Comercialización de plantas y productos tradicionales:** La venta al público de productos de consumo humano, cosméticos, fitoterapéuticos o preparados derivados de plantas puede requerir registros sanitarios (**INVIMA**), permisos ambientales/aprovechamiento (**MADS** / Corporaciones Autónomas) o restricciones de comercio según su naturaleza. La plataforma soporta metadatos de regulación/restricción por producto, pero el catálogo publicado debe revisarse legalmente antes de habilitar venta masiva.
- **Respeto cultural y consentimiento de Taitas:** El linaje y biografía de cada Taita requieren autorización explícita registrada (`lineage_consent`, `is_public`), evitando apropiación indebida de símbolos sagrados en la identidad visual.

---

## 3. Planificación Incremental de Ejecución (Fases 1 a 9)

| Fase | Nombre | Alcance Principal | Criterio de Verificación |
| :---: | :--- | :--- | :--- |
| **1** | **Análisis y Arquitectura** *(Actual)* | Análisis funcional, casos de uso, arquitectura, ADRs, RBAC/ABAC, modelo ER, contratos API, riesgos y marco legal. | Aprobación del usuario sobre la arquitectura antes de escribir código. |
| **2** | **Infraestructura y Configuración** | Monorepo (`pnpm` + `turbo`), Next.js, NestJS, Prisma + esquema completo MariaDB, Docker Compose, Nginx base, `.env.example`, migraciones y seed inicial. | `docker compose up` levanta MariaDB, Backend (`/api/health`, `/api/docs`) y Frontend; migraciones y seed ejecutan sin errores. |
| **3** | **Autenticación y Administración Base** | Argon2id, JWT + Refresh rotation/revocation, recuperación de contraseña, RBAC dinámico, CRUD Usuarios/Roles/Permisos, Sitio Público inicial y shell del Panel Admin + Dashboard base. | Login/registro/refresh/logout reales en BD; bloqueo 403 en backend verificado con tests. |
| **4** | **Ceremonias, Reservas y Tamizaje** | CRUD Ceremonias, Taitas, Calendario público, Reservas con bloqueo `FOR UPDATE` y máquina de 11 estados, Lista de espera, Tamizaje AES-256-GCM + ABAC + `accesos_datos_sensibles`, Notificaciones base. | Prueba de concurrencia (último cupo) y pruebas negativas de acceso a tamizajes en verde. |
| **5** | **Comercio Electrónico e Inventario** | Productos, Categorías, Variantes, Imágenes, Inventario transaccional (`FOR UPDATE` + kardex + stock mínimo), Carrito persistente, Checkout y Pedidos (9 estados). | Compra real descuenta stock atómicamente y cancelación revierte stock. |
| **6** | **Pagos y Finanzas** | Adaptadores de pago (Wompi, Mercado Pago, Stripe, Sandbox/Mock), pagos manuales + comprobantes privados, Webhooks HMAC idempotentes, Conciliación, Ingresos, Egresos, CxC/CxP, Flujo de caja y Exportación Excel/PDF. | Webhook duplicado ignorado; pago conciliado bloqueado sin permiso especial; ingreso contable creado automáticamente. |
| **7** | **Administración Avanzada** | Proveedores, Órdenes de compra + recepción a inventario, CRM comercial aislado de salud, Panel Privado completo de Taitas, Reportes reales, Auditoría consultable y Configuración General. | Todos los módulos del panel administrativo y panel Taita operativos con datos reales de MariaDB. |
| **8** | **Calidad y Seguridad** | Pruebas unitarias, integración, seguridad/permisos, concurrencia, pagos y E2E con Playwright; auditoría OWASP, optimización de consultas e índices, documentación OpenAPI completa. | Suite completa (unit + integration + concurrency + security + E2E) ejecutando y pasando. |
| **9** | **Despliegue y Operación** | Dockerfiles multi-stage de producción, Nginx con HTTPS/TLS, entornos `dev`/`staging`/`prod`, CI/CD GitHub Actions, scripts de backup cifrado y restauración, bootstrap seguro de Superadmin y Manual de Operación. | Entorno containerizado completo operativo, backup/restore verificado y manuales entregados. |

---

## 4. Mapa de Pruebas Críticas Obligatorias (Definido desde Fase 1)

1. **Concurrencia de cupos:** 10 solicitudes simultáneas por el último cupo de una ceremonia → exactamente 1 obtiene reserva activa y las demás pasan a `lista_espera` o `409 CAPACITY_EXCEEDED`.
2. **Aislamiento de tamizaje entre usuarios:** Participante B solicita `GET /api/health-screenings/:reservationIdDeA` → `403 Forbidden` + evento registrado en `accesos_datos_sensibles`.
3. **Aislamiento entre Taitas:** Taita B intenta ver participantes o tamizajes de ceremonia asignada solo a Taita A → `403 Forbidden`.
4. **Aislamiento de personal de tienda/colaborador:** Colaborador intenta acceder a cualquier ruta de `/api/health-screenings/*` → `403 Forbidden`.
5. **Integridad del flujo de reserva:** Intento de pasar una reserva a `confirmada` sin aprobación previa o sin pago verificado → `409 INVALID_STATE_TRANSITION`.
6. **Protección de pagos conciliados:** Administrador sin `payments:modify_reconciled` intenta editar un pago conciliado → `403 Forbidden` / `422`.
7. **Concurrencia de inventario:** Dos checkouts simultáneos por la última unidad de un SKU → exactamente 1 compra exitosa, stock final = `0` (nunca negativo), sin descuentos duplicados.
8. **Idempotencia de webhooks:** Envío duplicado del mismo `external_event_id` firmado → primer envío procesa y confirma pago/ingreso; segundo envío responde `200 OK (idempotent)` sin duplicar ingreso ni cambiar estado.
