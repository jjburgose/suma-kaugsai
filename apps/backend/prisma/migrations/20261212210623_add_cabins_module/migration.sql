-- DropIndex
DROP INDEX `catalogo_servicios_ceremonia_category_is_active_deleted_at_idx` ON `catalogo_servicios_ceremonia`;

-- AlterTable
ALTER TABLE `catalogo_servicios_ceremonia` ADD COLUMN `scope` ENUM('ceremonia', 'cabana', 'ambos') NOT NULL DEFAULT 'ambos',
    MODIFY `category` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'comodidades', 'naturaleza', 'otro') NOT NULL DEFAULT 'otro';

-- AlterTable
ALTER TABLE `ceremonia_servicios` MODIFY `category` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'comodidades', 'naturaleza', 'otro') NOT NULL DEFAULT 'otro';

-- AlterTable
ALTER TABLE `pagos` ADD COLUMN `reserva_cabana_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `reserva_servicios` MODIFY `category_snapshot` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'comodidades', 'naturaleza', 'otro') NOT NULL;

-- CreateTable
CREATE TABLE `entidades_cabanas` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `short_desc` VARCHAR(500) NULL,
    `description` TEXT NULL,
    `city` VARCHAR(120) NOT NULL,
    `department` VARCHAR(120) NULL,
    `tax_id` VARCHAR(60) NULL,
    `contact_email` VARCHAR(191) NULL,
    `contact_phone` VARCHAR(40) NULL,
    `contact_whatsapp` VARCHAR(40) NULL,
    `exact_address` TEXT NULL,
    `logo_url` VARCHAR(500) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `entidades_cabanas_slug_key`(`slug`),
    INDEX `entidades_cabanas_usuario_id_idx`(`usuario_id`),
    INDEX `entidades_cabanas_city_is_active_deleted_at_idx`(`city`, `is_active`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabanas` (
    `id` CHAR(36) NOT NULL,
    `entidad_id` CHAR(36) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `city` VARCHAR(120) NOT NULL,
    `department` VARCHAR(120) NULL,
    `approx_location` VARCHAR(255) NOT NULL,
    `exact_address` TEXT NOT NULL,
    `arrival_instructions` TEXT NULL,
    `short_desc` VARCHAR(500) NULL,
    `description` TEXT NOT NULL,
    `max_guests` INTEGER NOT NULL DEFAULT 2,
    `bedrooms` INTEGER NOT NULL DEFAULT 1,
    `beds` INTEGER NOT NULL DEFAULT 1,
    `bathrooms` INTEGER NOT NULL DEFAULT 1,
    `price_per_night` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `availability_status` ENUM('disponible', 'ocupada', 'no_disponible', 'inactiva') NOT NULL DEFAULT 'disponible',
    `cover_image_url` VARCHAR(500) NULL,
    `gallery_urls` JSON NULL,
    `rating_avg` DECIMAL(3, 2) NOT NULL DEFAULT 0,
    `rating_count` INTEGER NOT NULL DEFAULT 0,
    `is_public` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabanas_slug_key`(`slug`),
    INDEX `cabanas_entidad_id_availability_status_deleted_at_idx`(`entidad_id`, `availability_status`, `deleted_at`),
    INDEX `cabanas_city_availability_status_is_public_idx`(`city`, `availability_status`, `is_public`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabana_servicios` (
    `id` CHAR(36) NOT NULL,
    `cabana_id` CHAR(36) NOT NULL,
    `catalogo_servicio_id` CHAR(36) NULL,
    `name` VARCHAR(150) NOT NULL,
    `category` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'comodidades', 'naturaleza', 'otro') NOT NULL DEFAULT 'comodidades',
    `description` TEXT NULL,
    `price` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `is_included` BOOLEAN NOT NULL DEFAULT true,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `cabana_servicios_cabana_id_is_active_sort_order_idx`(`cabana_id`, `is_active`, `sort_order`),
    INDEX `cabana_servicios_catalogo_servicio_id_idx`(`catalogo_servicio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reservas_cabanas` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `cabana_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `check_in` DATE NOT NULL,
    `check_out` DATE NOT NULL,
    `nights` INTEGER NOT NULL,
    `guests` INTEGER NOT NULL DEFAULT 2,
    `base_amount` DECIMAL(14, 2) NOT NULL,
    `services_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `selected_services_snapshot` JSON NULL,
    `status` ENUM('pendiente_pago', 'confirmada', 'completada', 'cancelada') NOT NULL DEFAULT 'pendiente_pago',
    `guest_notes` TEXT NULL,
    `confirmed_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `reservas_cabanas_code_key`(`code`),
    INDEX `reservas_cabanas_cabana_id_status_check_in_check_out_idx`(`cabana_id`, `status`, `check_in`, `check_out`),
    INDEX `reservas_cabanas_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `resenas_cabanas` (
    `id` CHAR(36) NOT NULL,
    `cabana_id` CHAR(36) NOT NULL,
    `reserva_cabana_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NOT NULL,
    `is_public` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `resenas_cabanas_reserva_cabana_id_key`(`reserva_cabana_id`),
    INDEX `resenas_cabanas_cabana_id_is_public_created_at_idx`(`cabana_id`, `is_public`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `catalogo_servicios_ceremonia_category_scope_is_active_delete_idx` ON `catalogo_servicios_ceremonia`(`category`, `scope`, `is_active`, `deleted_at`);

-- CreateIndex
CREATE INDEX `pagos_reserva_cabana_id_idx` ON `pagos`(`reserva_cabana_id`);

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_reserva_cabana_id_fkey` FOREIGN KEY (`reserva_cabana_id`) REFERENCES `reservas_cabanas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `entidades_cabanas` ADD CONSTRAINT `entidades_cabanas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabanas` ADD CONSTRAINT `cabanas_entidad_id_fkey` FOREIGN KEY (`entidad_id`) REFERENCES `entidades_cabanas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabana_servicios` ADD CONSTRAINT `cabana_servicios_cabana_id_fkey` FOREIGN KEY (`cabana_id`) REFERENCES `cabanas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabana_servicios` ADD CONSTRAINT `cabana_servicios_catalogo_servicio_id_fkey` FOREIGN KEY (`catalogo_servicio_id`) REFERENCES `catalogo_servicios_ceremonia`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas_cabanas` ADD CONSTRAINT `reservas_cabanas_cabana_id_fkey` FOREIGN KEY (`cabana_id`) REFERENCES `cabanas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas_cabanas` ADD CONSTRAINT `reservas_cabanas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_cabanas` ADD CONSTRAINT `resenas_cabanas_cabana_id_fkey` FOREIGN KEY (`cabana_id`) REFERENCES `cabanas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_cabanas` ADD CONSTRAINT `resenas_cabanas_reserva_cabana_id_fkey` FOREIGN KEY (`reserva_cabana_id`) REFERENCES `reservas_cabanas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_cabanas` ADD CONSTRAINT `resenas_cabanas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
