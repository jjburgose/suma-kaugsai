-- CreateTable
CREATE TABLE `usuarios` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `email_verified` BOOLEAN NOT NULL DEFAULT false,
    `failed_login_attempts` INTEGER NOT NULL DEFAULT 0,
    `locked_until` DATETIME(3) NULL,
    `last_login_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_email_key`(`email`),
    INDEX `usuarios_is_active_deleted_at_idx`(`is_active`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `perfiles` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `document_type` VARCHAR(30) NULL,
    `document_number` VARCHAR(50) NULL,
    `phone` VARCHAR(30) NULL,
    `birth_date` DATE NULL,
    `preferred_channel` VARCHAR(30) NOT NULL DEFAULT 'email',
    `marketing_consent` BOOLEAN NOT NULL DEFAULT false,
    `avatar_url` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `perfiles_usuario_id_key`(`usuario_id`),
    INDEX `perfiles_document_number_idx`(`document_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `roles` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_system` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permisos` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(100) NOT NULL,
    `module` VARCHAR(60) NOT NULL,
    `action` VARCHAR(60) NOT NULL,
    `description` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `permisos_code_key`(`code`),
    INDEX `permisos_module_idx`(`module`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usuario_roles` (
    `usuario_id` CHAR(36) NOT NULL,
    `rol_id` CHAR(36) NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `usuario_roles_rol_id_idx`(`rol_id`),
    PRIMARY KEY (`usuario_id`, `rol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rol_permisos` (
    `rol_id` CHAR(36) NOT NULL,
    `permiso_id` CHAR(36) NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `rol_permisos_permiso_id_idx`(`permiso_id`),
    PRIMARY KEY (`rol_id`, `permiso_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `family_id` CHAR(36) NOT NULL,
    `token_hash` VARCHAR(128) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `replaced_by_token_id` CHAR(36) NULL,
    `ip_address` VARCHAR(64) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refresh_tokens_token_hash_key`(`token_hash`),
    INDEX `refresh_tokens_usuario_id_family_id_idx`(`usuario_id`, `family_id`),
    INDEX `refresh_tokens_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tokens_recuperacion` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `token_hash` VARCHAR(128) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tokens_recuperacion_token_hash_key`(`token_hash`),
    INDEX `tokens_recuperacion_usuario_id_expires_at_idx`(`usuario_id`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `direcciones` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `label` VARCHAR(80) NOT NULL,
    `recipient` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `country` VARCHAR(80) NOT NULL DEFAULT 'Colombia',
    `department` VARCHAR(100) NOT NULL,
    `city` VARCHAR(100) NOT NULL,
    `address_line` VARCHAR(255) NOT NULL,
    `reference` VARCHAR(255) NULL,
    `postal_code` VARCHAR(20) NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `direcciones_usuario_id_deleted_at_idx`(`usuario_id`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `taitas` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `public_name` VARCHAR(150) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `photo_url` VARCHAR(500) NULL,
    `authorized_bio` TEXT NULL,
    `trajectory` TEXT NULL,
    `experience` TEXT NULL,
    `lineage` TEXT NULL,
    `lineage_consent` BOOLEAN NOT NULL DEFAULT false,
    `is_public` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `taitas_usuario_id_key`(`usuario_id`),
    UNIQUE INDEX `taitas_slug_key`(`slug`),
    INDEX `taitas_is_public_deleted_at_idx`(`is_public`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ceremonias` (
    `id` CHAR(36) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(500) NULL,
    `description` TEXT NOT NULL,
    `cover_image_url` VARCHAR(500) NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NOT NULL,
    `duration_hours` INTEGER NOT NULL,
    `location` VARCHAR(255) NOT NULL,
    `location_details` TEXT NULL,
    `max_capacity` INTEGER NOT NULL,
    `price` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `requirements` TEXT NULL,
    `preparation_info` TEXT NULL,
    `conditions` TEXT NULL,
    `booking_open_at` DATETIME(3) NOT NULL,
    `booking_close_at` DATETIME(3) NOT NULL,
    `status` ENUM('borrador', 'publicada', 'cerrada', 'completada', 'cancelada', 'archivada') NOT NULL DEFAULT 'borrador',
    `is_featured` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ceremonias_slug_key`(`slug`),
    INDEX `ceremonias_status_start_at_idx`(`status`, `start_at`),
    INDEX `ceremonias_deleted_at_idx`(`deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ceremonia_taitas` (
    `ceremonia_id` CHAR(36) NOT NULL,
    `taita_id` CHAR(36) NOT NULL,
    `is_lead` BOOLEAN NOT NULL DEFAULT false,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ceremonia_taitas_taita_id_idx`(`taita_id`),
    PRIMARY KEY (`ceremonia_id`, `taita_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reservas` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `ceremonia_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `status` ENUM('borrador', 'pendiente_revision', 'en_revision', 'aprobada', 'pendiente_pago', 'confirmada', 'rechazada', 'cancelada', 'lista_espera', 'asistio', 'no_asistio') NOT NULL DEFAULT 'borrador',
    `amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `waitlist_position` INTEGER NULL,
    `payment_due_at` DATETIME(3) NULL,
    `approved_at` DATETIME(3) NULL,
    `confirmed_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `cancellation_note` TEXT NULL,
    `attendance_at` DATETIME(3) NULL,
    `rescheduled_from` CHAR(36) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `reservas_code_key`(`code`),
    INDEX `reservas_ceremonia_id_status_idx`(`ceremonia_id`, `status`),
    INDEX `reservas_usuario_id_ceremonia_id_idx`(`usuario_id`, `ceremonia_id`),
    INDEX `reservas_status_payment_due_at_idx`(`status`, `payment_due_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `historial_reservas` (
    `id` CHAR(36) NOT NULL,
    `reserva_id` CHAR(36) NOT NULL,
    `previous_status` ENUM('borrador', 'pendiente_revision', 'en_revision', 'aprobada', 'pendiente_pago', 'confirmada', 'rechazada', 'cancelada', 'lista_espera', 'asistio', 'no_asistio') NULL,
    `new_status` ENUM('borrador', 'pendiente_revision', 'en_revision', 'aprobada', 'pendiente_pago', 'confirmada', 'rechazada', 'cancelada', 'lista_espera', 'asistio', 'no_asistio') NOT NULL,
    `justification` TEXT NULL,
    `changed_by` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `historial_reservas_reserva_id_created_at_idx`(`reserva_id`, `created_at`),
    INDEX `historial_reservas_changed_by_idx`(`changed_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consentimientos` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `type` ENUM('terminos_y_privacidad', 'tamizaje_salud', 'comunicaciones_comerciales', 'divulgacion_linaje_taita', 'publicacion_testimonio') NOT NULL,
    `version` VARCHAR(30) NOT NULL,
    `document_hash` VARCHAR(128) NOT NULL,
    `accepted` BOOLEAN NOT NULL DEFAULT true,
    `accepted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revoked_at` DATETIME(3) NULL,
    `ip_address` VARCHAR(64) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `consentimientos_usuario_id_type_version_idx`(`usuario_id`, `type`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tamizajes_salud` (
    `id` CHAR(36) NOT NULL,
    `reserva_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `consentimiento_id` CHAR(36) NOT NULL,
    `encrypted_payload` LONGTEXT NULL,
    `encrypted_dek` TEXT NULL,
    `iv` VARCHAR(64) NULL,
    `auth_tag` VARCHAR(64) NULL,
    `key_version` VARCHAR(20) NOT NULL,
    `risk_flag` ENUM('pendiente', 'sin_alertas', 'requiere_aclaracion', 'requiere_valoracion_medica', 'no_apto_temporal') NOT NULL DEFAULT 'pendiente',
    `retention_until` DATETIME(3) NOT NULL,
    `purged_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tamizajes_salud_reserva_id_key`(`reserva_id`),
    INDEX `tamizajes_salud_usuario_id_idx`(`usuario_id`),
    INDEX `tamizajes_salud_consentimiento_id_idx`(`consentimiento_id`),
    INDEX `tamizajes_salud_retention_until_purged_at_idx`(`retention_until`, `purged_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `accesos_datos_sensibles` (
    `id` CHAR(36) NOT NULL,
    `tamizaje_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `action` VARCHAR(50) NOT NULL,
    `granted` BOOLEAN NOT NULL,
    `reason` VARCHAR(255) NULL,
    `ip_address` VARCHAR(64) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `accesos_datos_sensibles_tamizaje_id_created_at_idx`(`tamizaje_id`, `created_at`),
    INDEX `accesos_datos_sensibles_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `observaciones_taita` (
    `id` CHAR(36) NOT NULL,
    `reserva_id` CHAR(36) NOT NULL,
    `taita_id` CHAR(36) NOT NULL,
    `encrypted_note` LONGTEXT NOT NULL,
    `encrypted_dek` TEXT NOT NULL,
    `iv` VARCHAR(64) NOT NULL,
    `auth_tag` VARCHAR(64) NOT NULL,
    `key_version` VARCHAR(20) NOT NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `observaciones_taita_reserva_id_taita_id_idx`(`reserva_id`, `taita_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categorias` (
    `id` CHAR(36) NOT NULL,
    `parent_id` CHAR(36) NULL,
    `slug` VARCHAR(140) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `image_url` VARCHAR(500) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categorias_slug_key`(`slug`),
    INDEX `categorias_parent_id_idx`(`parent_id`),
    INDEX `categorias_is_active_deleted_at_idx`(`is_active`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `productos` (
    `id` CHAR(36) NOT NULL,
    `categoria_id` CHAR(36) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `sku` VARCHAR(80) NOT NULL,
    `reference_code` VARCHAR(80) NULL,
    `name` VARCHAR(200) NOT NULL,
    `short_desc` VARCHAR(500) NULL,
    `description` TEXT NOT NULL,
    `price` DECIMAL(14, 2) NOT NULL,
    `promo_price` DECIMAL(14, 2) NULL,
    `weight_grams` DECIMAL(10, 2) NULL,
    `dimensions` VARCHAR(100) NULL,
    `regulatory_note` VARCHAR(500) NULL,
    `status` ENUM('borrador', 'activo', 'agotado', 'inactivo', 'archivado') NOT NULL DEFAULT 'borrador',
    `is_visible` BOOLEAN NOT NULL DEFAULT true,
    `is_featured` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `productos_slug_key`(`slug`),
    UNIQUE INDEX `productos_sku_key`(`sku`),
    INDEX `productos_categoria_id_status_is_visible_idx`(`categoria_id`, `status`, `is_visible`),
    INDEX `productos_is_featured_deleted_at_idx`(`is_featured`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `producto_imagenes` (
    `id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `alt_text` VARCHAR(200) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `producto_imagenes_producto_id_sort_order_idx`(`producto_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `variantes_productos` (
    `id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `sku` VARCHAR(80) NOT NULL,
    `name` VARCHAR(140) NOT NULL,
    `attributes` JSON NULL,
    `price_override` DECIMAL(14, 2) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `variantes_productos_sku_key`(`sku`),
    INDEX `variantes_productos_producto_id_is_active_idx`(`producto_id`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventarios` (
    `id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `variante_id` CHAR(36) NULL,
    `sku_key` VARCHAR(120) NOT NULL,
    `stock_actual` INTEGER NOT NULL DEFAULT 0,
    `stock_reservado` INTEGER NOT NULL DEFAULT 0,
    `stock_minimo` INTEGER NOT NULL DEFAULT 5,
    `location_code` VARCHAR(60) NOT NULL DEFAULT 'MALOCA-PRINCIPAL',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `inventarios_variante_id_key`(`variante_id`),
    UNIQUE INDEX `inventarios_sku_key_key`(`sku_key`),
    INDEX `inventarios_producto_id_idx`(`producto_id`),
    INDEX `inventarios_stock_actual_stock_minimo_idx`(`stock_actual`, `stock_minimo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `movimientos_inventario` (
    `id` CHAR(36) NOT NULL,
    `inventario_id` CHAR(36) NOT NULL,
    `type` ENUM('entrada_compra', 'entrada_devolucion', 'entrada_ajuste', 'salida_venta', 'salida_ajuste', 'transferencia_entrada', 'transferencia_salida') NOT NULL,
    `quantity` INTEGER NOT NULL,
    `previous_stock` INTEGER NOT NULL,
    `new_stock` INTEGER NOT NULL,
    `reference_type` VARCHAR(50) NULL,
    `reference_id` CHAR(36) NULL,
    `notes` VARCHAR(500) NULL,
    `responsible_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `movimientos_inventario_inventario_id_created_at_idx`(`inventario_id`, `created_at`),
    INDEX `movimientos_inventario_reference_type_reference_id_idx`(`reference_type`, `reference_id`),
    INDEX `movimientos_inventario_responsible_id_idx`(`responsible_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `carritos` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NULL,
    `session_token` VARCHAR(120) NULL,
    `coupon_code` VARCHAR(50) NULL,
    `expires_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `carritos_usuario_id_key`(`usuario_id`),
    UNIQUE INDEX `carritos_session_token_key`(`session_token`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `carrito_detalles` (
    `id` CHAR(36) NOT NULL,
    `carrito_id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `variante_id` CHAR(36) NULL,
    `quantity` INTEGER NOT NULL,
    `unit_price` DECIMAL(14, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `carrito_detalles_carrito_id_idx`(`carrito_id`),
    INDEX `carrito_detalles_producto_id_idx`(`producto_id`),
    INDEX `carrito_detalles_variante_id_idx`(`variante_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedidos` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `direccion_id` CHAR(36) NULL,
    `delivery_method` ENUM('envio_nacional', 'recogida_maloca') NOT NULL,
    `status` ENUM('pendiente', 'pendiente_pago', 'pagado', 'en_preparacion', 'enviado', 'listo_para_recoger', 'entregado', 'cancelado', 'devuelto') NOT NULL DEFAULT 'pendiente',
    `subtotal` DECIMAL(14, 2) NOT NULL,
    `discount_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `shipping_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `tax_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `shipping_carrier` VARCHAR(100) NULL,
    `tracking_number` VARCHAR(120) NULL,
    `customer_notes` TEXT NULL,
    `internal_notes` TEXT NULL,
    `paid_at` DATETIME(3) NULL,
    `shipped_at` DATETIME(3) NULL,
    `delivered_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pedidos_code_key`(`code`),
    INDEX `pedidos_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    INDEX `pedidos_status_created_at_idx`(`status`, `created_at`),
    INDEX `pedidos_direccion_id_idx`(`direccion_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `detalle_pedidos` (
    `id` CHAR(36) NOT NULL,
    `pedido_id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `variante_id` CHAR(36) NULL,
    `product_name_snapshot` VARCHAR(200) NOT NULL,
    `sku_snapshot` VARCHAR(80) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unit_price` DECIMAL(14, 2) NOT NULL,
    `line_total` DECIMAL(14, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `detalle_pedidos_pedido_id_idx`(`pedido_id`),
    INDEX `detalle_pedidos_producto_id_idx`(`producto_id`),
    INDEX `detalle_pedidos_variante_id_idx`(`variante_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pagos` (
    `id` CHAR(36) NOT NULL,
    `reference_code` VARCHAR(60) NOT NULL,
    `reserva_id` CHAR(36) NULL,
    `pedido_id` CHAR(36) NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `method` ENUM('wompi', 'mercado_pago', 'stripe', 'transferencia_bancaria', 'consignacion', 'efectivo', 'sandbox_mock', 'otro') NOT NULL,
    `provider` VARCHAR(50) NULL,
    `status` ENUM('pendiente', 'en_verificacion', 'verificado', 'rechazado', 'cancelado', 'reembolsado') NOT NULL DEFAULT 'pendiente',
    `amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `reconciled` BOOLEAN NOT NULL DEFAULT false,
    `reconciled_at` DATETIME(3) NULL,
    `verified_by` CHAR(36) NULL,
    `verified_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pagos_reference_code_key`(`reference_code`),
    INDEX `pagos_reserva_id_idx`(`reserva_id`),
    INDEX `pagos_pedido_id_idx`(`pedido_id`),
    INDEX `pagos_usuario_id_idx`(`usuario_id`),
    INDEX `pagos_status_reconciled_idx`(`status`, `reconciled`),
    INDEX `pagos_verified_by_idx`(`verified_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `transacciones_pasarela` (
    `id` CHAR(36) NOT NULL,
    `pago_id` CHAR(36) NOT NULL,
    `provider` VARCHAR(50) NOT NULL,
    `external_tx_id` VARCHAR(150) NULL,
    `external_event_id` VARCHAR(150) NOT NULL,
    `status` VARCHAR(60) NOT NULL,
    `raw_payload_sanitized` JSON NULL,
    `signature_verified` BOOLEAN NOT NULL DEFAULT false,
    `processed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `transacciones_pasarela_pago_id_idx`(`pago_id`),
    INDEX `transacciones_pasarela_external_tx_id_idx`(`external_tx_id`),
    UNIQUE INDEX `transacciones_pasarela_provider_external_event_id_key`(`provider`, `external_event_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `comprobantes_pago` (
    `id` CHAR(36) NOT NULL,
    `pago_id` CHAR(36) NOT NULL,
    `storage_key` VARCHAR(255) NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `review_status` ENUM('pendiente', 'aprobado', 'rechazado') NOT NULL DEFAULT 'pendiente',
    `review_notes` TEXT NULL,
    `reviewed_by` CHAR(36) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `comprobantes_pago_pago_id_idx`(`pago_id`),
    INDEX `comprobantes_pago_review_status_idx`(`review_status`),
    INDEX `comprobantes_pago_reviewed_by_idx`(`reviewed_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `proveedores` (
    `id` CHAR(36) NOT NULL,
    `tax_id` VARCHAR(60) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `contact_name` VARCHAR(140) NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(30) NULL,
    `address` VARCHAR(255) NULL,
    `supplied_products` TEXT NULL,
    `rating` INTEGER NULL,
    `status` ENUM('activo', 'inactivo', 'suspendido') NOT NULL DEFAULT 'activo',
    `notes` TEXT NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `proveedores_tax_id_key`(`tax_id`),
    INDEX `proveedores_status_deleted_at_idx`(`status`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ordenes_compra` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `proveedor_id` CHAR(36) NOT NULL,
    `status` ENUM('borrador', 'emitida', 'parcialmente_recibida', 'recibida', 'cancelada') NOT NULL DEFAULT 'borrador',
    `total_amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `expected_at` DATETIME(3) NULL,
    `received_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ordenes_compra_code_key`(`code`),
    INDEX `ordenes_compra_proveedor_id_status_idx`(`proveedor_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `detalle_orden_compra` (
    `id` CHAR(36) NOT NULL,
    `orden_compra_id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `variante_id` CHAR(36) NULL,
    `ordered_qty` INTEGER NOT NULL,
    `received_qty` INTEGER NOT NULL DEFAULT 0,
    `unit_cost` DECIMAL(14, 2) NOT NULL,
    `line_total` DECIMAL(14, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `detalle_orden_compra_orden_compra_id_idx`(`orden_compra_id`),
    INDEX `detalle_orden_compra_producto_id_idx`(`producto_id`),
    INDEX `detalle_orden_compra_variante_id_idx`(`variante_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categorias_financieras` (
    `id` CHAR(36) NOT NULL,
    `type` ENUM('ingreso', 'egreso') NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categorias_financieras_code_key`(`code`),
    INDEX `categorias_financieras_type_is_active_idx`(`type`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ingresos` (
    `id` CHAR(36) NOT NULL,
    `categoria_id` CHAR(36) NOT NULL,
    `pago_id` CHAR(36) NULL,
    `source_type` VARCHAR(50) NOT NULL,
    `concept` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `payment_method` ENUM('wompi', 'mercado_pago', 'stripe', 'transferencia_bancaria', 'consignacion', 'efectivo', 'sandbox_mock', 'otro') NULL,
    `status` ENUM('pendiente', 'pagado', 'parcial', 'anulado') NOT NULL DEFAULT 'pagado',
    `due_date` DATETIME(3) NULL,
    `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `recorded_by` CHAR(36) NOT NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ingresos_pago_id_key`(`pago_id`),
    INDEX `ingresos_occurred_at_categoria_id_idx`(`occurred_at`, `categoria_id`),
    INDEX `ingresos_status_due_date_idx`(`status`, `due_date`),
    INDEX `ingresos_recorded_by_idx`(`recorded_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `egresos` (
    `id` CHAR(36) NOT NULL,
    `categoria_id` CHAR(36) NOT NULL,
    `orden_compra_id` CHAR(36) NULL,
    `proveedor_id` CHAR(36) NULL,
    `concept` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `payment_method` ENUM('wompi', 'mercado_pago', 'stripe', 'transferencia_bancaria', 'consignacion', 'efectivo', 'sandbox_mock', 'otro') NULL,
    `status` ENUM('pendiente', 'pagado', 'parcial', 'anulado') NOT NULL DEFAULT 'pendiente',
    `due_date` DATETIME(3) NULL,
    `paid_at` DATETIME(3) NULL,
    `recorded_by` CHAR(36) NOT NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `egresos_categoria_id_paid_at_idx`(`categoria_id`, `paid_at`),
    INDEX `egresos_status_due_date_idx`(`status`, `due_date`),
    INDEX `egresos_orden_compra_id_idx`(`orden_compra_id`),
    INDEX `egresos_proveedor_id_idx`(`proveedor_id`),
    INDEX `egresos_recorded_by_idx`(`recorded_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notas_crm` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `author_id` CHAR(36) NOT NULL,
    `content` TEXT NOT NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `notas_crm_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    INDEX `notas_crm_author_id_idx`(`author_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `plantillas_notificacion` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(80) NOT NULL,
    `name` VARCHAR(140) NOT NULL,
    `channel` ENUM('email', 'whatsapp', 'interna') NOT NULL,
    `subject` VARCHAR(255) NULL,
    `body_template` TEXT NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `plantillas_notificacion_code_key`(`code`),
    INDEX `plantillas_notificacion_channel_is_active_idx`(`channel`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notificaciones` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NULL,
    `plantilla_id` CHAR(36) NULL,
    `channel` ENUM('email', 'whatsapp', 'interna') NOT NULL,
    `event_type` VARCHAR(80) NOT NULL,
    `status` ENUM('pendiente', 'enviada', 'fallida', 'leida') NOT NULL DEFAULT 'pendiente',
    `recipient_address` VARCHAR(191) NULL,
    `subject` VARCHAR(255) NULL,
    `body_rendered` TEXT NOT NULL,
    `error_message` VARCHAR(500) NULL,
    `sent_at` DATETIME(3) NULL,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `notificaciones_usuario_id_status_created_at_idx`(`usuario_id`, `status`, `created_at`),
    INDEX `notificaciones_plantilla_id_idx`(`plantilla_id`),
    INDEX `notificaciones_event_type_idx`(`event_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auditoria` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NULL,
    `module` VARCHAR(60) NOT NULL,
    `action` VARCHAR(80) NOT NULL,
    `entity_name` VARCHAR(80) NOT NULL,
    `entity_id` VARCHAR(60) NULL,
    `outcome` VARCHAR(30) NOT NULL,
    `before_redacted` JSON NULL,
    `after_redacted` JSON NULL,
    `ip_address` VARCHAR(64) NULL,
    `user_agent` VARCHAR(255) NULL,
    `request_id` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditoria_module_entity_id_idx`(`module`, `entity_id`),
    INDEX `auditoria_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    INDEX `auditoria_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `configuraciones` (
    `id` CHAR(36) NOT NULL,
    `key` VARCHAR(120) NOT NULL,
    `value` JSON NOT NULL,
    `group_name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_public` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `configuraciones_key_key`(`key`),
    INDEX `configuraciones_group_name_is_public_idx`(`group_name`, `is_public`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `testimonios` (
    `id` CHAR(36) NOT NULL,
    `author_name` VARCHAR(140) NOT NULL,
    `location` VARCHAR(120) NULL,
    `content` TEXT NOT NULL,
    `authorized` BOOLEAN NOT NULL DEFAULT false,
    `is_public` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `testimonios_authorized_is_public_idx`(`authorized`, `is_public`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `preguntas_frecuentes` (
    `id` CHAR(36) NOT NULL,
    `category` VARCHAR(80) NOT NULL,
    `question` VARCHAR(300) NOT NULL,
    `answer` TEXT NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_public` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `preguntas_frecuentes_category_is_public_sort_order_idx`(`category`, `is_public`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mensajes_contacto` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(140) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `subject` VARCHAR(200) NOT NULL,
    `message` TEXT NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'nuevo',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `mensajes_contacto_status_created_at_idx`(`status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `perfiles` ADD CONSTRAINT `perfiles_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usuario_roles` ADD CONSTRAINT `usuario_roles_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usuario_roles` ADD CONSTRAINT `usuario_roles_rol_id_fkey` FOREIGN KEY (`rol_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rol_permisos` ADD CONSTRAINT `rol_permisos_rol_id_fkey` FOREIGN KEY (`rol_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `rol_permisos` ADD CONSTRAINT `rol_permisos_permiso_id_fkey` FOREIGN KEY (`permiso_id`) REFERENCES `permisos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tokens_recuperacion` ADD CONSTRAINT `tokens_recuperacion_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `direcciones` ADD CONSTRAINT `direcciones_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `taitas` ADD CONSTRAINT `taitas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ceremonia_taitas` ADD CONSTRAINT `ceremonia_taitas_ceremonia_id_fkey` FOREIGN KEY (`ceremonia_id`) REFERENCES `ceremonias`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ceremonia_taitas` ADD CONSTRAINT `ceremonia_taitas_taita_id_fkey` FOREIGN KEY (`taita_id`) REFERENCES `taitas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas` ADD CONSTRAINT `reservas_ceremonia_id_fkey` FOREIGN KEY (`ceremonia_id`) REFERENCES `ceremonias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas` ADD CONSTRAINT `reservas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `historial_reservas` ADD CONSTRAINT `historial_reservas_reserva_id_fkey` FOREIGN KEY (`reserva_id`) REFERENCES `reservas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `historial_reservas` ADD CONSTRAINT `historial_reservas_changed_by_fkey` FOREIGN KEY (`changed_by`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consentimientos` ADD CONSTRAINT `consentimientos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tamizajes_salud` ADD CONSTRAINT `tamizajes_salud_reserva_id_fkey` FOREIGN KEY (`reserva_id`) REFERENCES `reservas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tamizajes_salud` ADD CONSTRAINT `tamizajes_salud_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tamizajes_salud` ADD CONSTRAINT `tamizajes_salud_consentimiento_id_fkey` FOREIGN KEY (`consentimiento_id`) REFERENCES `consentimientos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `accesos_datos_sensibles` ADD CONSTRAINT `accesos_datos_sensibles_tamizaje_id_fkey` FOREIGN KEY (`tamizaje_id`) REFERENCES `tamizajes_salud`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `accesos_datos_sensibles` ADD CONSTRAINT `accesos_datos_sensibles_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observaciones_taita` ADD CONSTRAINT `observaciones_taita_reserva_id_fkey` FOREIGN KEY (`reserva_id`) REFERENCES `reservas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observaciones_taita` ADD CONSTRAINT `observaciones_taita_taita_id_fkey` FOREIGN KEY (`taita_id`) REFERENCES `taitas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `categorias` ADD CONSTRAINT `categorias_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `categorias`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `productos` ADD CONSTRAINT `productos_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `producto_imagenes` ADD CONSTRAINT `producto_imagenes_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `variantes_productos` ADD CONSTRAINT `variantes_productos_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventarios` ADD CONSTRAINT `inventarios_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventarios` ADD CONSTRAINT `inventarios_variante_id_fkey` FOREIGN KEY (`variante_id`) REFERENCES `variantes_productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientos_inventario` ADD CONSTRAINT `movimientos_inventario_inventario_id_fkey` FOREIGN KEY (`inventario_id`) REFERENCES `inventarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimientos_inventario` ADD CONSTRAINT `movimientos_inventario_responsible_id_fkey` FOREIGN KEY (`responsible_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `carritos` ADD CONSTRAINT `carritos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `carrito_detalles` ADD CONSTRAINT `carrito_detalles_carrito_id_fkey` FOREIGN KEY (`carrito_id`) REFERENCES `carritos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `carrito_detalles` ADD CONSTRAINT `carrito_detalles_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `carrito_detalles` ADD CONSTRAINT `carrito_detalles_variante_id_fkey` FOREIGN KEY (`variante_id`) REFERENCES `variantes_productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_direccion_id_fkey` FOREIGN KEY (`direccion_id`) REFERENCES `direcciones`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `detalle_pedidos` ADD CONSTRAINT `detalle_pedidos_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `detalle_pedidos` ADD CONSTRAINT `detalle_pedidos_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `detalle_pedidos` ADD CONSTRAINT `detalle_pedidos_variante_id_fkey` FOREIGN KEY (`variante_id`) REFERENCES `variantes_productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_reserva_id_fkey` FOREIGN KEY (`reserva_id`) REFERENCES `reservas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_verified_by_fkey` FOREIGN KEY (`verified_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transacciones_pasarela` ADD CONSTRAINT `transacciones_pasarela_pago_id_fkey` FOREIGN KEY (`pago_id`) REFERENCES `pagos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comprobantes_pago` ADD CONSTRAINT `comprobantes_pago_pago_id_fkey` FOREIGN KEY (`pago_id`) REFERENCES `pagos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comprobantes_pago` ADD CONSTRAINT `comprobantes_pago_reviewed_by_fkey` FOREIGN KEY (`reviewed_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordenes_compra` ADD CONSTRAINT `ordenes_compra_proveedor_id_fkey` FOREIGN KEY (`proveedor_id`) REFERENCES `proveedores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `detalle_orden_compra` ADD CONSTRAINT `detalle_orden_compra_orden_compra_id_fkey` FOREIGN KEY (`orden_compra_id`) REFERENCES `ordenes_compra`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `detalle_orden_compra` ADD CONSTRAINT `detalle_orden_compra_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `detalle_orden_compra` ADD CONSTRAINT `detalle_orden_compra_variante_id_fkey` FOREIGN KEY (`variante_id`) REFERENCES `variantes_productos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingresos` ADD CONSTRAINT `ingresos_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias_financieras`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingresos` ADD CONSTRAINT `ingresos_pago_id_fkey` FOREIGN KEY (`pago_id`) REFERENCES `pagos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingresos` ADD CONSTRAINT `ingresos_recorded_by_fkey` FOREIGN KEY (`recorded_by`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `egresos` ADD CONSTRAINT `egresos_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias_financieras`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `egresos` ADD CONSTRAINT `egresos_orden_compra_id_fkey` FOREIGN KEY (`orden_compra_id`) REFERENCES `ordenes_compra`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `egresos` ADD CONSTRAINT `egresos_proveedor_id_fkey` FOREIGN KEY (`proveedor_id`) REFERENCES `proveedores`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `egresos` ADD CONSTRAINT `egresos_recorded_by_fkey` FOREIGN KEY (`recorded_by`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notas_crm` ADD CONSTRAINT `notas_crm_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notas_crm` ADD CONSTRAINT `notas_crm_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notificaciones` ADD CONSTRAINT `notificaciones_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notificaciones` ADD CONSTRAINT `notificaciones_plantilla_id_fkey` FOREIGN KEY (`plantilla_id`) REFERENCES `plantillas_notificacion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auditoria` ADD CONSTRAINT `auditoria_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
