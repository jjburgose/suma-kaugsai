-- AlterTable
ALTER TABLE `consentimientos` MODIFY `type` ENUM('terminos_y_privacidad', 'tamizaje_salud', 'comunicaciones_comerciales', 'divulgacion_linaje_taita', 'publicacion_testimonio', 'inscripcion_evento', 'limpia_espiritual') NOT NULL;

-- AlterTable
ALTER TABLE `taitas` ADD COLUMN `cleansing_modalities` JSON NULL,
    ADD COLUMN `cleansing_preparation` TEXT NULL,
    ADD COLUMN `cleansing_summary` TEXT NULL,
    ADD COLUMN `offers_spiritual_cleansings` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `pagos` ADD COLUMN `solicitud_limpieza_id` CHAR(36) NULL;

-- CreateTable
CREATE TABLE `servicios_limpieza_espiritual` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `category` ENUM('individual', 'pareja_familia', 'espacio_hogar', 'distancia', 'otro') NOT NULL DEFAULT 'individual',
    `description` TEXT NOT NULL,
    `preparation_notes` TEXT NULL,
    `duration_minutes` INTEGER NOT NULL DEFAULT 60,
    `modality` ENUM('presencial_maloca', 'domicilio', 'virtual') NOT NULL DEFAULT 'presencial_maloca',
    `pricing_mode` ENUM('tarifa_fija', 'aporte_voluntario', 'por_definir') NOT NULL DEFAULT 'por_definir',
    `price` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `taita_id` CHAR(36) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `is_public` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `servicios_limpieza_espiritual_code_key`(`code`),
    UNIQUE INDEX `servicios_limpieza_espiritual_slug_key`(`slug`),
    INDEX `servicios_limpieza_espiritual_is_active_is_public_sort_orde_idx`(`is_active`, `is_public`, `sort_order`, `deleted_at`),
    INDEX `servicios_limpieza_espiritual_taita_id_idx`(`taita_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `solicitudes_limpieza` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `taita_id` CHAR(36) NOT NULL,
    `servicio_limpieza_id` CHAR(36) NOT NULL,
    `maloca_id` CHAR(36) NULL,
    `consentimiento_id` CHAR(36) NOT NULL,
    `modality` ENUM('presencial_maloca', 'domicilio', 'virtual') NOT NULL DEFAULT 'presencial_maloca',
    `preferred_date` DATE NOT NULL,
    `preferred_time_slot` ENUM('manana', 'tarde', 'noche', 'flexible') NOT NULL DEFAULT 'flexible',
    `scheduled_at` DATETIME(3) NULL,
    `quoted_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `encrypted_intention` LONGTEXT NOT NULL,
    `encrypted_dek` TEXT NOT NULL,
    `iv` VARCHAR(64) NOT NULL,
    `auth_tag` VARCHAR(64) NOT NULL,
    `key_version` VARCHAR(20) NOT NULL DEFAULT 'v1',
    `status` ENUM('solicitada', 'en_valoracion', 'agendada', 'pendiente_pago', 'confirmada', 'reprogramada', 'realizada', 'cancelada') NOT NULL DEFAULT 'solicitada',
    `admin_notes` TEXT NULL,
    `cancellation_reason` TEXT NULL,
    `completed_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `solicitudes_limpieza_code_key`(`code`),
    INDEX `solicitudes_limpieza_taita_id_status_preferred_date_idx`(`taita_id`, `status`, `preferred_date`),
    INDEX `solicitudes_limpieza_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    INDEX `solicitudes_limpieza_servicio_limpieza_id_idx`(`servicio_limpieza_id`),
    INDEX `solicitudes_limpieza_maloca_id_idx`(`maloca_id`),
    INDEX `solicitudes_limpieza_consentimiento_id_idx`(`consentimiento_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notas_taita_limpieza` (
    `id` CHAR(36) NOT NULL,
    `solicitud_limpieza_id` CHAR(36) NOT NULL,
    `taita_id` CHAR(36) NOT NULL,
    `encrypted_note` LONGTEXT NOT NULL,
    `encrypted_dek` TEXT NOT NULL,
    `iv` VARCHAR(64) NOT NULL,
    `auth_tag` VARCHAR(64) NOT NULL,
    `key_version` VARCHAR(20) NOT NULL DEFAULT 'v1',
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `notas_taita_limpieza_solicitud_limpieza_id_taita_id_idx`(`solicitud_limpieza_id`, `taita_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `pagos_solicitud_limpieza_id_idx` ON `pagos`(`solicitud_limpieza_id`);

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_solicitud_limpieza_id_fkey` FOREIGN KEY (`solicitud_limpieza_id`) REFERENCES `solicitudes_limpieza`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `servicios_limpieza_espiritual` ADD CONSTRAINT `servicios_limpieza_espiritual_taita_id_fkey` FOREIGN KEY (`taita_id`) REFERENCES `taitas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `solicitudes_limpieza` ADD CONSTRAINT `solicitudes_limpieza_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `solicitudes_limpieza` ADD CONSTRAINT `solicitudes_limpieza_taita_id_fkey` FOREIGN KEY (`taita_id`) REFERENCES `taitas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `solicitudes_limpieza` ADD CONSTRAINT `solicitudes_limpieza_servicio_limpieza_id_fkey` FOREIGN KEY (`servicio_limpieza_id`) REFERENCES `servicios_limpieza_espiritual`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `solicitudes_limpieza` ADD CONSTRAINT `solicitudes_limpieza_maloca_id_fkey` FOREIGN KEY (`maloca_id`) REFERENCES `malocas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `solicitudes_limpieza` ADD CONSTRAINT `solicitudes_limpieza_consentimiento_id_fkey` FOREIGN KEY (`consentimiento_id`) REFERENCES `consentimientos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `notas_taita_limpieza` ADD CONSTRAINT `notas_taita_limpieza_solicitud_limpieza_id_fkey` FOREIGN KEY (`solicitud_limpieza_id`) REFERENCES `solicitudes_limpieza`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `notas_taita_limpieza` ADD CONSTRAINT `notas_taita_limpieza_taita_id_fkey` FOREIGN KEY (`taita_id`) REFERENCES `taitas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
