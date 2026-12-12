# FASE 1 — Análisis Funcional, Requerimientos y Casos de Uso

**Proyecto:** Plataforma Integral **Suma Kaugsai** — *"Vivir Bonito"* (Maloca de Sanación Ancestral)  
**Versión:** 1.1 (Diseño Base — Fase 1)  
**Moneda base:** COP (configurable) · **Zona horaria base:** `America/Bogota` (configurable)

---

## 1. Propósito, Alcance y Principios Rectores

La plataforma **Suma Kaugsai** (*"Vivir Bonito"*) unifica en un único ecosistema modular y persistente la presencia pública de la Maloca, la gestión de ceremonias de medicina ancestral con tamizaje confidencial de seguridad, el comercio electrónico de productos tradicionales y artesanales, la administración operativa y financiera, el CRM de participantes, el panel privado para Taitas, las notificaciones y la auditoría integral.

### Principios de Diseño del Dominio
1. **Separación estricta de experiencias:**
   - **Sitio Público:** orientado a visitantes, participantes y compradores. Nunca expone datos operativos, internos ni confidenciales.
   - **Panel Administrativo Central:** orientado a Superadministradores, Administradores y Colaboradores (regido por RBAC granular).
   - **Panel Privado para Taitas:** experiencia simplificada, enfocada únicamente en sus ceremonias asignadas, participantes autorizados, alertas de seguridad estrictamente necesarias y notas privadas.
2. **Segregación absoluta de datos de salud:** Los tamizajes de seguridad tienen ciclo de vida, almacenamiento cifrado, permisos y auditoría independientes del ciclo comercial de reservas, tienda y CRM.
3. **Respeto cultural y postura no médica:** La plataforma nunca presenta las ceremonias como tratamientos médicos ni promete resultados terapéuticos. El tamizaje administrativo es un filtro de seguridad de participación y **no sustituye una valoración médica profesional**. El linaje de los Taitas solo se publica bajo consentimiento explícito registrado.
4. **Cero simulaciones silenciosas:** Todas las operaciones persisten realmente en MariaDB; toda integración externa (pasarelas de pago, WhatsApp, correo SMTP) implementa su arquitectura real con adaptadores desacoplados y modo sandbox/mock explícitamente identificado cuando no existan credenciales productivas.

---

## 2. Actores del Sistema

| Actor | Rol Base | Ámbito de Interacción |
| :--- | :--- | :--- |
| **Visitante** | Anónimo | Sitio público, catálogo, calendario público de ceremonias, contacto. |
| **Participante / Cliente** | `PARTICIPANT` | Cuenta personal, solicitud de reservas, tamizaje propio, pagos, seguimiento, compras en tienda, descarga de comprobantes. |
| **Taita** | `TAITA` | Panel privado de Taitas: agenda asignada, participantes autorizados, consulta acotada de tamizajes de sus ceremonias, observaciones privadas, asistencia. |
| **Colaborador** | `COLLABORATOR` | Panel administrativo acotado: logística, inventario, preparación/envío de pedidos, consulta operativa según permisos asignados. **Sin acceso a tamizajes.** |
| **Administrador** | `ADMIN` | Operación integral: ceremonias, reservas, aprobaciones operativas, tienda, pedidos, pagos, inventario, proveedores, reportes. Acceso a tamizajes solo si cuenta con permiso explícito `health_screenings:read`. |
| **Superadministrador** | `SUPER_ADMIN` | Control total: usuarios, roles, permisos, configuración global, finanzas, integraciones, respaldos y auditoría. |

---

## 3. Requerimientos Funcionales (RF) por Módulo

### M1. Sitio Web Público e Institucional
- **RF-01 Inicio:** Presentación institucional, historia, filosofía, galería, próximas ceremonias activas (desde BD), productos destacados (desde BD), testimonios autorizados (`authorized = true`), FAQ y contacto/ubicación.
- **RF-02 Nosotros y Taitas:** Historia, misión, visión, valores, contexto cultural; perfil de Taitas con biografía autorizada, experiencia, ceremonias asociadas y linaje visible únicamente si `lineage_consent = true`.
- **RF-03 Ceremonias públicas y Preparación:** Calendario interactivo, detalle (fecha, duración, ubicación, cupos disponibles en tiempo real, precio, requisitos, condiciones), guía de preparación, normas de convivencia, riesgos y contraindicaciones, aviso explícito de no-tratamiento médico.
- **RF-04 Contacto:** Formulario persistido en BD con notificación interna/correo, enlace WhatsApp configurable, ubicación y redes.

### M2. Autenticación, Usuarios y RBAC
- **RF-05 Cuenta y Sesiones:** Registro, inicio de sesión, recuperación y restablecimiento seguro de contraseña, refresco con rotación de refresh tokens y revocación de sesiones individuales o globales.
- **RF-06 RBAC Extensible:** Gestión de usuarios, roles y permisos granulares (`módulo:acción`), permitiendo asignar o revocar permisos por rol sin acoplarse al nombre del rol.

### M3. Ceremonias y Reservas
- **RF-07 Administración de Ceremonias:** CRUD completo, archivado/eliminación lógica, publicación/despublicación, asignación múltiple de Taitas, fechas/horarios, duración, capacidad máxima, precio, ubicación, requisitos y ventana de apertura/cierre de inscripciones.
- **RF-08 Flujo de Reservas Transaccional:** Verificación atómica de cupos (prevención de sobreventa y duplicados), código único de reserva, lista de espera automática cuando no hay cupos, cancelación según política, reprogramación, registro de asistencia, historial inmutable de cambios de estado y recordatorios.
- **RF-09 Máquina de Estados:** Control estricto de los 11 estados definidos (`borrador` → `pendiente_revision` → `en_revision` → `aprobada` → `pendiente_pago` → `confirmada` → `asistio` / `no_asistio`, además de `lista_espera`, `rechazada`, `cancelada`).

### M4. Tamizaje de Salud y Confidencialidad
- **RF-10 Formulario Confidencial:** Campos configurables (antecedentes relevantes, alergias, medicamentos, condiciones declaradas, factores de seguridad, contacto de emergencia, notas voluntarias) y aviso obligatorio de que no reemplaza valoración médica.
- **RF-11 Consentimiento Versionado:** Registro de aceptación del consentimiento informado con versión, timestamp, IP/user-agent y opción de revocación/retiro cuando aplique.
- **RF-12 Aislamiento y Trazabilidad:** Cifrado en reposo (AES-256-GCM), endpoints independientes, registro obligatorio en `accesos_datos_sensibles` por cada lectura o modificación, prohibición de exportación masiva y política de retención/anonimización.

### M5. Tienda Virtual e Inventario
- **RF-13 Catálogo y Productos:** CRUD de productos, categorías configurables, imágenes múltiples, variantes (talla, presentación, peso), SKU, código de referencia, precio regular/promocional, dimensiones, estado y visibilidad.
- **RF-14 Inventario Transaccional:** Entradas, salidas, ajustes, devoluciones, transferencias, kardex completo con responsable, alertas de stock mínimo y descuento atómico al confirmar/pagar pedido.
- **RF-15 Carrito y Pedidos:** Carrito persistente (usuario autenticado y sesión), cálculo de subtotales, descuentos autorizados y costo de envío (envío nacional o recogida en la Maloca), checkout, 9 estados de pedido, seguimiento, historial y comprobantes.

### M6. Pagos y Gestión Financiera
- **RF-16 Arquitectura de Pagos:** Adaptadores desacoplados para Wompi, Mercado Pago, Stripe y pagos manuales (transferencia, consignación, efectivo). Carga y validación administrativa de comprobantes para pagos manuales; webhooks firmados con idempotencia para pasarelas.
- **RF-17 Contabilidad Administrativa:** Registro de ingresos (ceremonias, tienda, otros) y egresos (operativos, proveedores, servicios, transporte, mantenimiento, otros), categorías financieras, conciliación bancaria/pagos, cuentas por cobrar/pagar, flujo de caja y exportación a Excel/PDF.

### M7. Proveedores y Compras
- **RF-18 Gestión de Proveedores y Órdenes:** CRUD de proveedores (identificación fiscal, contacto, productos suministrados, calificación/estado), órdenes de compra, recepción parcial/total de mercancía (que dispara entrada automática en inventario), costos y generación de cuentas por pagar.

### M8. CRM y Gestión de Participantes
- **RF-19 Perfil 360° Comercial (Sin Datos Médicos):** Historial de reservas, asistencias, compras, direcciones, preferencias de comunicación, consentimiento de marketing independiente, notas administrativas no médicas y segmentación autorizada.

### M9. Panel Privado para Taitas
- **RF-20 Operación del Taita:** Agenda de ceremonias asignadas, listado de participantes con estado de reserva, consulta acotada de información de seguridad (solo durante la ventana autorizada de sus ceremonias), observaciones privadas por participante/ceremonia, registro de asistencia e historial.

### M10. Notificaciones, Reportes, Auditoría y Configuración
- **RF-21 Notificaciones Multicanal:** Plantillas editables desde el panel, canales Correo, WhatsApp (adaptador) y Notificaciones internas; bloqueo programático de campos médicos en payloads de notificación.
- **RF-22 Reportes y Analítica:** Dashboard en tiempo real y reportes filtrables (reservas/mes, asistencia, ocupación, ingresos/egresos, ventas, top productos, inventario, pagos pendientes, cancelaciones, actividad administrativa).
- **RF-23 Auditoría:** Registro de quién, qué, dónde, cuándo, resultado y snapshot antes/después con redacción automática de datos sensibles.
- **RF-24 Configuración General:** Parámetros institucionales, moneda, zona horaria, impuestos, métodos de pago, políticas (reservas, cancelación, envío), inventario, seguridad e integraciones.

---

## 4. Casos de Uso Críticos

### UC-01: Solicitud de Reserva con Tamizaje y Control de Cupos
1. El participante autenticado selecciona una ceremonia publicada dentro de la ventana de inscripción.
2. El sistema consulta disponibilidad real (`capacidad_maxima - cupos_ocupados`).
3. El participante acepta términos, política de privacidad y consentimiento informado (versión vigente) y completa el tamizaje confidencial.
4. En una transacción de base de datos con bloqueo pesimista sobre la ceremonia:
   - Se verifica que el usuario no tenga ya una reserva activa para esa misma ceremonia.
   - Si hay cupo, se crea la reserva en `pendiente_revision` con código único (`RES-YYYYMMDD-XXXX`) y se guarda el tamizaje cifrado en `tamizajes_salud`.
   - Si no hay cupo, se ofrece/registra en estado `lista_espera`.
5. Se registra auditoría, historial de reserva y notificación (sin contenido médico) al participante y al equipo revisor.

### UC-02: Revisión, Aprobación y Pago de Reserva
1. Un Administrador autorizado o Taita asignado accede al detalle de la reserva y, si tiene permiso `health_screenings:read` + política vigente, consulta el tamizaje (evento auditado en `accesos_datos_sensibles`).
2. Registra decisión (`aprobar` o `rechazar`) con justificación obligatoria. Nota visible: la aprobación operativa no constituye aval médico; si hay alerta de salud, el protocolo exige valoración médica externa previa.
3. Al aprobarse, la reserva pasa a `aprobada` → `pendiente_pago` con fecha límite de pago, habilitando pago por pasarela o carga de comprobante manual.
4. Cuando el webhook verificado confirma el pago (o el Administrador valida el comprobante manual), el pago queda `verificado`, se genera el registro en `ingresos`, la reserva transiciona a `confirmada` y se envía comprobante y guía de preparación.

### UC-03: Compra en Tienda con Actualización Atómica de Inventario
1. El usuario agrega productos/variantes al carrito y selecciona envío nacional o recogida en la Maloca.
2. Al confirmar checkout, dentro de una transacción con bloqueo de filas en `inventarios`:
   - Se valida stock suficiente para cada ítem.
   - Se reserva/descuenta stock generando `movimientos_inventario` (`salida_venta`).
   - Se crea el pedido (`pendiente_pago`) y el intento de pago.
3. Si el pago es confirmado (webhook idempotente o validación manual), el pedido pasa a `pagado` y se contabiliza en `ingresos`. Si el pago expira o se cancela, se revierte el inventario (`entrada_devolucion_cancelacion`).

### UC-04: Consulta Segura de Tamizaje por Taita
1. El Taita inicia sesión y entra a su Panel Privado.
2. Selecciona una ceremonia donde figura en `ceremonia_taitas`.
3. Al abrir la ficha de seguridad de un participante autorizado, el Policy Guard verifica:
   - Permiso `health_screenings:read_assigned`.
   - Relación activa en `ceremonia_taitas`.
   - Ventana temporal autorizada (ej. desde aprobación hasta N días post-ceremonia, configurable).
4. El servicio descifra solo los campos de seguridad necesarios en memoria, inserta un registro obligatorio en `accesos_datos_sensibles` y entrega la respuesta con `Cache-Control: no-store`.

---

## 5. Máquinas de Estado Formales

### 5.1 Estados de Reserva (11 estados)

```mermaid
stateDiagram-v2
    [*] --> borrador
    borrador --> pendiente_revision : enviar_solicitud
    borrador --> lista_espera : sin_cupo
    borrador --> cancelada : cancelar_usuario

    lista_espera --> pendiente_revision : liberar_cupo
    lista_espera --> cancelada : cancelar

    pendiente_revision --> en_revision : asignar_revisor
    pendiente_revision --> cancelada : cancelar

    en_revision --> aprobada : aprobar_con_justificacion
    en_revision --> rechazada : rechazar_con_justificacion
    en_revision --> cancelada : cancelar

    aprobada --> pendiente_pago : habilitar_pago
    aprobada --> cancelada : cancelar

    pendiente_pago --> confirmada : pago_verificado
    pendiente_pago --> cancelada : expirar_o_cancelar

    confirmada --> asistio : registrar_asistencia
    confirmada --> no_asistio : registrar_inasistencia
    confirmada --> cancelada : cancelar_con_politica

    rechazada --> [*]
    cancelada --> [*]
    asistio --> [*]
    no_asistio --> [*]
```

**Reglas invariantes de Reserva:**
- Ninguna reserva puede llegar a `confirmada` sin haber pasado por `aprobada` y tener un pago en estado `verificado` por el monto total (o exención auditada por `SUPER_ADMIN`).
- Los estados que **consumen cupo activo** son: `pendiente_revision`, `en_revision`, `aprobada`, `pendiente_pago`, `confirmada`, `asistio`.
- Al pasar a `rechazada` o `cancelada`, se libera el cupo y el sistema notifica/promueve ordenadamente al siguiente registro en `lista_espera`.

### 5.2 Estados de Pedido (9 estados)

```mermaid
stateDiagram-v2
    [*] --> pendiente
    pendiente --> pendiente_pago : iniciar_checkout
    pendiente --> cancelado : cancelar

    pendiente_pago --> pagado : pago_verificado
    pendiente_pago --> cancelado : expirar_o_cancelar

    pagado --> en_preparacion : iniciar_alistamiento
    pagado --> cancelado : cancelar_y_reembolsar

    en_preparacion --> enviado : despachar_envio_nacional
    en_preparacion --> listo_para_recoger : habilitar_recogida_maloca

    enviado --> entregado : confirmar_entrega
    enviado --> devuelto : registrar_devolucion

    listo_para_recoger --> entregado : confirmar_entrega_en_maloca
    listo_para_recoger --> devuelto : no_reclamado_o_devuelto

    entregado --> devuelto : devolucion_autorizada
    cancelado --> [*]
    devuelto --> [*]
```

---

## 6. Requerimientos No Funcionales (RNF)

| Categoría | Requerimiento | Objetivo Verificable |
| :--- | :--- | :--- |
| **Seguridad** | OWASP Top 10, Argon2id, JWT + Refresh rotation, Helmet, CORS estricto, Rate limiting, AES-256-GCM en tamizajes | 0 exposiciones de datos médicos en endpoints generales, logs o `localStorage`; pruebas de autorización negativas al 100%. |
| **Integridad y Concurrencia** | Transacciones ACID en MariaDB (InnoDB) con `FOR UPDATE` | 0 sobreventas de cupos e inventario bajo pruebas de concurrencia paralela. |
| **Rendimiento** | Índices compuestos, paginación cursor/offset acotada, caché de lectura pública (TanStack Query / headers HTTP) | Respuestas API P95 < 300ms en operaciones CRUD estándar. |
| **Observabilidad** | Logs JSON estructurados (Pino) con `requestId` y redacción automática de secretos/salud; healthchecks `/health` | Trazabilidad punta a punta sin fuga de PII/PHI. |
| **Accesibilidad y UX** | WCAG 2.1 AA, diseño responsive mobile-first, contraste adecuado en tonos tierra/bosque/crema | Navegación por teclado, etiquetas ARIA y formularios accesibles. |
| **Mantenibilidad** | Monorepo TypeScript estricto, paquetes compartidos de validación/tipos, OpenAPI/Swagger, pruebas unitarias/integración/E2E | Pipeline CI en GitHub Actions con lint, typecheck, build y tests. |
| **Cumplimiento Legal** | Ley 1581/2012, Decreto 1074/2015, Ley 1480/2011, normativa tributaria DIAN | Consentimiento versionado, derecho de acceso/supresión, trazabilidad de accesos y avisos legales claros. |
