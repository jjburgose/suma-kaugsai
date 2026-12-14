-- CreateTable
CREATE TABLE `memorias` (
    `id` CHAR(36) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `source_type` ENUM('ceremonia', 'evento_cultural') NOT NULL,
    `ceremonia_id` CHAR(36) NULL,
    `evento_cultural_id` CHAR(36) NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` VARCHAR(500) NULL,
    `story_content` TEXT NOT NULL,
    `event_date` DATE NULL,
    `cover_image_url` VARCHAR(500) NULL,
    `status` ENUM('borrador', 'publicada', 'archivada') NOT NULL DEFAULT 'borrador',
    `is_featured` BOOLEAN NOT NULL DEFAULT false,
    `autor_usuario_id` CHAR(36) NOT NULL,
    `published_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `memorias_slug_key`(`slug`),
    INDEX `memorias_source_type_status_published_at_idx`(`source_type`, `status`, `published_at`),
    INDEX `memorias_ceremonia_id_status_deleted_at_idx`(`ceremonia_id`, `status`, `deleted_at`),
    INDEX `memorias_evento_cultural_id_status_deleted_at_idx`(`evento_cultural_id`, `status`, `deleted_at`),
    INDEX `memorias_autor_usuario_id_idx`(`autor_usuario_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `memoria_medios` (
    `id` CHAR(36) NOT NULL,
    `memoria_id` CHAR(36) NOT NULL,
    `kind` ENUM('uploaded_image', 'flickr_embed', 'youtube_video', 'soundcloud_audio') NOT NULL,
    `title` VARCHAR(180) NULL,
    `caption` VARCHAR(500) NULL,
    `source_url` VARCHAR(1000) NOT NULL,
    `embed_url` VARCHAR(1000) NOT NULL,
    `thumbnail_url` VARCHAR(500) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `memoria_medios_memoria_id_sort_order_idx`(`memoria_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `memorias` ADD CONSTRAINT `memorias_ceremonia_id_fkey` FOREIGN KEY (`ceremonia_id`) REFERENCES `ceremonias`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `memorias` ADD CONSTRAINT `memorias_evento_cultural_id_fkey` FOREIGN KEY (`evento_cultural_id`) REFERENCES `eventos_culturales`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `memorias` ADD CONSTRAINT `memorias_autor_usuario_id_fkey` FOREIGN KEY (`autor_usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `memoria_medios` ADD CONSTRAINT `memoria_medios_memoria_id_fkey` FOREIGN KEY (`memoria_id`) REFERENCES `memorias`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
