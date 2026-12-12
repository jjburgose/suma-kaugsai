-- AlterTable
ALTER TABLE `ceremonias` ADD COLUMN `allow_partial_payment` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `min_deposit_percent` INTEGER NOT NULL DEFAULT 100;

-- AlterTable
ALTER TABLE `egresos` ADD COLUMN `ceremonia_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `ingresos` ADD COLUMN `ceremonia_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `reservas` ADD COLUMN `base_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `discount_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `services_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `catalogo_servicios_ceremonia` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `category` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'otro') NOT NULL DEFAULT 'otro',
    `description` TEXT NULL,
    `default_price` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `default_capacity` INTEGER NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `catalogo_servicios_ceremonia_code_key`(`code`),
    INDEX `catalogo_servicios_ceremonia_category_is_active_deleted_at_idx`(`category`, `is_active`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ceremonia_servicios` (
    `id` CHAR(36) NOT NULL,
    `ceremonia_id` CHAR(36) NOT NULL,
    `catalogo_servicio_id` CHAR(36) NULL,
    `name` VARCHAR(150) NOT NULL,
    `category` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'otro') NOT NULL DEFAULT 'otro',
    `description` TEXT NULL,
    `price` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `is_included` BOOLEAN NOT NULL DEFAULT false,
    `is_required` BOOLEAN NOT NULL DEFAULT false,
    `max_capacity` INTEGER NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ceremonia_servicios_ceremonia_id_is_active_sort_order_idx`(`ceremonia_id`, `is_active`, `sort_order`),
    INDEX `ceremonia_servicios_catalogo_servicio_id_idx`(`catalogo_servicio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reserva_servicios` (
    `id` CHAR(36) NOT NULL,
    `reserva_id` CHAR(36) NOT NULL,
    `ceremonia_servicio_id` CHAR(36) NOT NULL,
    `name_snapshot` VARCHAR(150) NOT NULL,
    `category_snapshot` ENUM('hospedaje', 'alimentacion', 'transporte', 'acompanamiento', 'otro') NOT NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `unit_price_snapshot` DECIMAL(14, 2) NOT NULL,
    `line_total` DECIMAL(14, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `reserva_servicios_reserva_id_idx`(`reserva_id`),
    INDEX `reserva_servicios_ceremonia_servicio_id_idx`(`ceremonia_servicio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `egresos_ceremonia_id_idx` ON `egresos`(`ceremonia_id`);

-- CreateIndex
CREATE INDEX `ingresos_ceremonia_id_idx` ON `ingresos`(`ceremonia_id`);

-- AddForeignKey
ALTER TABLE `ceremonia_servicios` ADD CONSTRAINT `ceremonia_servicios_ceremonia_id_fkey` FOREIGN KEY (`ceremonia_id`) REFERENCES `ceremonias`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ceremonia_servicios` ADD CONSTRAINT `ceremonia_servicios_catalogo_servicio_id_fkey` FOREIGN KEY (`catalogo_servicio_id`) REFERENCES `catalogo_servicios_ceremonia`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reserva_servicios` ADD CONSTRAINT `reserva_servicios_reserva_id_fkey` FOREIGN KEY (`reserva_id`) REFERENCES `reservas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reserva_servicios` ADD CONSTRAINT `reserva_servicios_ceremonia_servicio_id_fkey` FOREIGN KEY (`ceremonia_servicio_id`) REFERENCES `ceremonia_servicios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingresos` ADD CONSTRAINT `ingresos_ceremonia_id_fkey` FOREIGN KEY (`ceremonia_id`) REFERENCES `ceremonias`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `egresos` ADD CONSTRAINT `egresos_ceremonia_id_fkey` FOREIGN KEY (`ceremonia_id`) REFERENCES `ceremonias`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
