-- AlterTable
ALTER TABLE `consentimientos` MODIFY `type` ENUM('terminos_y_privacidad', 'tamizaje_salud', 'comunicaciones_comerciales', 'divulgacion_linaje_taita', 'publicacion_testimonio', 'inscripcion_evento') NOT NULL;

-- AlterTable
ALTER TABLE `servicios_adicionales_plataforma` MODIFY `scope` ENUM('tienda', 'cabana', 'ambos', 'evento_cultural', 'todos') NOT NULL DEFAULT 'ambos';

-- AlterTable
ALTER TABLE `suscripciones_servicios_aliados` MODIFY `entity_type` ENUM('tienda', 'cabana_host', 'organizador_eventos') NOT NULL,
    ADD COLUMN `organizador_cultural_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `libro_comisiones_aliados` MODIFY `entity_type` ENUM('tienda', 'cabana_host', 'organizador_eventos') NOT NULL,
    ADD COLUMN `inscripcion_evento_id` CHAR(36) NULL,
    ADD COLUMN `organizador_cultural_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `cargos_mensuales_aliados` MODIFY `entity_type` ENUM('tienda', 'cabana_host', 'organizador_eventos') NOT NULL,
    ADD COLUMN `organizador_cultural_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `pagos` ADD COLUMN `inscripcion_evento_id` CHAR(36) NULL;

-- CreateTable
CREATE TABLE `categorias_eventos_culturales` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `name` VARCHAR(140) NOT NULL,
    `description` TEXT NULL,
    `icon_name` VARCHAR(60) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categorias_eventos_culturales_code_key`(`code`),
    UNIQUE INDEX `categorias_eventos_culturales_slug_key`(`slug`),
    INDEX `categorias_eventos_culturales_is_active_sort_order_deleted_a_idx`(`is_active`, `sort_order`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `organizadores_culturales` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `perfil_facturacion_id` CHAR(36) NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `short_desc` VARCHAR(500) NULL,
    `description` TEXT NULL,
    `cultural_focus` TEXT NULL,
    `logo_url` VARCHAR(500) NULL,
    `cover_image_url` VARCHAR(500) NULL,
    `city` VARCHAR(120) NOT NULL,
    `department` VARCHAR(120) NULL,
    `contact_email` VARCHAR(191) NULL,
    `contact_phone` VARCHAR(40) NULL,
    `contact_whatsapp` VARCHAR(40) NULL,
    `social_links` JSON NULL,
    `is_official` BOOLEAN NOT NULL DEFAULT false,
    `approval_status` ENUM('borrador', 'pendiente_revision', 'aprobada', 'rechazada', 'suspendida') NOT NULL DEFAULT 'pendiente_revision',
    `approval_notes` TEXT NULL,
    `approved_by` CHAR(36) NULL,
    `approved_at` DATETIME(3) NULL,
    `use_global_commission` BOOLEAN NOT NULL DEFAULT true,
    `commission_percent` DECIMAL(5, 2) NULL,
    `fixed_fee_amount` DECIMAL(14, 2) NULL,
    `publication_fee_override` DECIMAL(14, 2) NULL,
    `tariff_notes` TEXT NULL,
    `show_brand_publicly` BOOLEAN NOT NULL DEFAULT false,
    `show_contact_publicly` BOOLEAN NOT NULL DEFAULT false,
    `show_social_links_publicly` BOOLEAN NOT NULL DEFAULT false,
    `capabilities` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `organizadores_culturales_slug_key`(`slug`),
    INDEX `organizadores_culturales_usuario_id_deleted_at_idx`(`usuario_id`, `deleted_at`),
    INDEX `organizadores_culturales_perfil_facturacion_id_idx`(`perfil_facturacion_id`),
    INDEX `organizadores_culturales_approval_status_is_active_deleted_a_idx`(`approval_status`, `is_active`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `eventos_culturales` (
    `id` CHAR(36) NOT NULL,
    `organizador_id` CHAR(36) NOT NULL,
    `categoria_id` CHAR(36) NOT NULL,
    `maloca_id` CHAR(36) NULL,
    `slug` VARCHAR(180) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(500) NULL,
    `description` TEXT NOT NULL,
    `cover_image_url` VARCHAR(500) NULL,
    `gallery_urls` JSON NULL,
    `modality` ENUM('presencial', 'virtual', 'hibrido') NOT NULL DEFAULT 'presencial',
    `city` VARCHAR(120) NOT NULL,
    `department` VARCHAR(120) NULL,
    `location_name` VARCHAR(200) NOT NULL,
    `address_details` TEXT NULL,
    `stream_url` VARCHAR(500) NULL,
    `start_at` DATETIME(3) NOT NULL,
    `end_at` DATETIME(3) NOT NULL,
    `is_free` BOOLEAN NOT NULL DEFAULT true,
    `price` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `max_capacity` INTEGER NULL,
    `registration_mode` ENUM('informativo', 'abierta_sin_registro', 'solo_registrados') NOT NULL DEFAULT 'abierta_sin_registro',
    `requirements` TEXT NULL,
    `approval_status` ENUM('borrador', 'pendiente_revision', 'aprobada', 'rechazada', 'suspendida') NOT NULL DEFAULT 'pendiente_revision',
    `approval_notes` TEXT NULL,
    `approved_by` CHAR(36) NULL,
    `approved_at` DATETIME(3) NULL,
    `status` ENUM('borrador', 'publicado', 'cerrado', 'completado', 'cancelado') NOT NULL DEFAULT 'borrador',
    `is_featured` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `eventos_culturales_slug_key`(`slug`),
    INDEX `eventos_culturales_organizador_id_status_deleted_at_idx`(`organizador_id`, `status`, `deleted_at`),
    INDEX `eventos_culturales_categoria_id_status_approval_status_idx`(`categoria_id`, `status`, `approval_status`),
    INDEX `eventos_culturales_status_approval_status_start_at_idx`(`status`, `approval_status`, `start_at`),
    INDEX `eventos_culturales_maloca_id_idx`(`maloca_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inscripciones_eventos` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `evento_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NULL,
    `guest_full_name` VARCHAR(160) NOT NULL,
    `guest_email` VARCHAR(191) NOT NULL,
    `guest_phone` VARCHAR(40) NULL,
    `attendees_count` INTEGER NOT NULL DEFAULT 1,
    `unit_price` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `notes` TEXT NULL,
    `consent_accepted` BOOLEAN NOT NULL DEFAULT true,
    `consent_accepted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `consent_ip` VARCHAR(64) NULL,
    `status` ENUM('pendiente_pago', 'confirmada', 'lista_espera', 'asistio', 'cancelada') NOT NULL DEFAULT 'confirmada',
    `checked_in_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `inscripciones_eventos_code_key`(`code`),
    INDEX `inscripciones_eventos_evento_id_status_idx`(`evento_id`, `status`),
    INDEX `inscripciones_eventos_evento_id_guest_email_idx`(`evento_id`, `guest_email`),
    INDEX `inscripciones_eventos_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `pagos_inscripcion_evento_id_idx` ON `pagos`(`inscripcion_evento_id`);
CREATE INDEX `suscripciones_servicios_aliados_organizador_cultural_id_stat_idx` ON `suscripciones_servicios_aliados`(`organizador_cultural_id`, `status`);
CREATE INDEX `libro_comisiones_aliados_organizador_cultural_id_settlement__idx` ON `libro_comisiones_aliados`(`organizador_cultural_id`, `settlement_status`, `created_at`);
CREATE INDEX `libro_comisiones_aliados_inscripcion_evento_id_idx` ON `libro_comisiones_aliados`(`inscripcion_evento_id`);
CREATE INDEX `cargos_mensuales_aliados_organizador_cultural_id_billing_per_idx` ON `cargos_mensuales_aliados`(`organizador_cultural_id`, `billing_period`, `status`);

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_inscripcion_evento_id_fkey` FOREIGN KEY (`inscripcion_evento_id`) REFERENCES `inscripciones_eventos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `suscripciones_servicios_aliados` ADD CONSTRAINT `suscripciones_servicios_aliados_organizador_cultural_id_fkey` FOREIGN KEY (`organizador_cultural_id`) REFERENCES `organizadores_culturales`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_organizador_cultural_id_fkey` FOREIGN KEY (`organizador_cultural_id`) REFERENCES `organizadores_culturales`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_inscripcion_evento_id_fkey` FOREIGN KEY (`inscripcion_evento_id`) REFERENCES `inscripciones_eventos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `cargos_mensuales_aliados` ADD CONSTRAINT `cargos_mensuales_aliados_organizador_cultural_id_fkey` FOREIGN KEY (`organizador_cultural_id`) REFERENCES `organizadores_culturales`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `organizadores_culturales` ADD CONSTRAINT `organizadores_culturales_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `organizadores_culturales` ADD CONSTRAINT `organizadores_culturales_perfil_facturacion_id_fkey` FOREIGN KEY (`perfil_facturacion_id`) REFERENCES `perfiles_facturacion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `organizadores_culturales` ADD CONSTRAINT `organizadores_culturales_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `eventos_culturales` ADD CONSTRAINT `eventos_culturales_organizador_id_fkey` FOREIGN KEY (`organizador_id`) REFERENCES `organizadores_culturales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `eventos_culturales` ADD CONSTRAINT `eventos_culturales_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias_eventos_culturales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `eventos_culturales` ADD CONSTRAINT `eventos_culturales_maloca_id_fkey` FOREIGN KEY (`maloca_id`) REFERENCES `malocas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `eventos_culturales` ADD CONSTRAINT `eventos_culturales_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `inscripciones_eventos` ADD CONSTRAINT `inscripciones_eventos_evento_id_fkey` FOREIGN KEY (`evento_id`) REFERENCES `eventos_culturales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `inscripciones_eventos` ADD CONSTRAINT `inscripciones_eventos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
