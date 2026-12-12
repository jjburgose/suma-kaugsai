-- AlterTable
ALTER TABLE `ceremonias` ADD COLUMN `maloca_id` CHAR(36) NULL;

-- CreateTable
CREATE TABLE `malocas` (
    `id` CHAR(36) NOT NULL,
    `slug` VARCHAR(160) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `short_desc` VARCHAR(400) NULL,
    `description` TEXT NOT NULL,
    `location` VARCHAR(255) NOT NULL,
    `address_details` TEXT NULL,
    `max_capacity` INTEGER NOT NULL DEFAULT 20,
    `amenities` TEXT NULL,
    `cover_image_url` VARCHAR(500) NULL,
    `gallery_urls` JSON NULL,
    `map_url` VARCHAR(500) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `is_public` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `malocas_slug_key`(`slug`),
    INDEX `malocas_is_active_is_public_deleted_at_idx`(`is_active`, `is_public`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ceremonias_maloca_id_idx` ON `ceremonias`(`maloca_id`);

-- AddForeignKey
ALTER TABLE `ceremonias` ADD CONSTRAINT `ceremonias_maloca_id_fkey` FOREIGN KEY (`maloca_id`) REFERENCES `malocas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
