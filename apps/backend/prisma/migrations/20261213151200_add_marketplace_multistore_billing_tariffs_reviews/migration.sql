-- AlterTable
ALTER TABLE `productos` ADD COLUMN `expose_store_address` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `expose_store_name` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `expose_store_phone` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `rating_avg` DECIMAL(3, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `rating_count` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `tienda_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `inventarios` ADD COLUMN `tienda_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `pedidos` ADD COLUMN `checkout_group_code` VARCHAR(50) NULL,
    ADD COLUMN `tienda_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `entidades_cabanas` ADD COLUMN `approval_notes` TEXT NULL,
    ADD COLUMN `approval_status` ENUM('borrador', 'pendiente_revision', 'aprobada', 'rechazada', 'suspendida') NOT NULL DEFAULT 'aprobada',
    ADD COLUMN `approved_at` DATETIME(3) NULL,
    ADD COLUMN `approved_by` CHAR(36) NULL,
    ADD COLUMN `capabilities` JSON NULL,
    ADD COLUMN `check_in_time` VARCHAR(20) NULL,
    ADD COLUMN `check_out_time` VARCHAR(20) NULL,
    ADD COLUMN `commission_percent` DECIMAL(5, 2) NULL,
    ADD COLUMN `cover_image_url` VARCHAR(500) NULL,
    ADD COLUMN `cultural_focus` TEXT NULL,
    ADD COLUMN `fixed_fee_amount` DECIMAL(14, 2) NULL,
    ADD COLUMN `payout_metadata` JSON NULL,
    ADD COLUMN `perfil_facturacion_id` CHAR(36) NULL,
    ADD COLUMN `policies` TEXT NULL,
    ADD COLUMN `show_address_publicly` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `show_brand_publicly` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `show_contact_publicly` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `social_links` JSON NULL,
    ADD COLUMN `tariff_notes` TEXT NULL,
    ADD COLUMN `use_global_commission` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `cabanas` ADD COLUMN `expose_host_address` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `expose_host_phone` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `review_moderation_mode` ENUM('heredar_global', 'automatica', 'revision_manual') NOT NULL DEFAULT 'heredar_global';

-- AlterTable
ALTER TABLE `resenas_cabanas` ADD COLUMN `moderated_at` DATETIME(3) NULL,
    ADD COLUMN `moderated_by` CHAR(36) NULL,
    ADD COLUMN `moderation_notes` TEXT NULL,
    ADD COLUMN `moderation_status` ENUM('pendiente_revision', 'aprobada', 'rechazada', 'oculta') NOT NULL DEFAULT 'aprobada';

-- CreateTable
CREATE TABLE `perfiles_facturacion` (
    `id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `person_type` ENUM('natural', 'juridica') NOT NULL DEFAULT 'natural',
    `document_type` VARCHAR(30) NOT NULL,
    `document_number` VARCHAR(50) NOT NULL,
    `verification_digit` VARCHAR(5) NULL,
    `legal_name` VARCHAR(200) NOT NULL,
    `tax_regime` ENUM('no_responsable_iva', 'responsable_iva', 'regimen_simple', 'gran_contribuyente') NOT NULL DEFAULT 'no_responsable_iva',
    `ciiu_code` VARCHAR(20) NULL,
    `billing_email` VARCHAR(191) NOT NULL,
    `billing_phone` VARCHAR(40) NULL,
    `fiscal_address` VARCHAR(255) NOT NULL,
    `city` VARCHAR(120) NOT NULL,
    `department` VARCHAR(120) NULL,
    `rut_storage_key` VARCHAR(255) NULL,
    `chamber_storage_key` VARCHAR(255) NULL,
    `verification_status` ENUM('incompleto', 'pendiente_revision', 'verificado', 'rechazado') NOT NULL DEFAULT 'incompleto',
    `verification_notes` TEXT NULL,
    `verified_by` CHAR(36) NULL,
    `verified_at` DATETIME(3) NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `perfiles_facturacion_usuario_id_deleted_at_idx`(`usuario_id`, `deleted_at`),
    INDEX `perfiles_facturacion_verification_status_idx`(`verification_status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cuentas_bancarias` (
    `id` CHAR(36) NOT NULL,
    `perfil_facturacion_id` CHAR(36) NOT NULL,
    `bank_name` VARCHAR(120) NOT NULL,
    `account_type` ENUM('ahorros', 'corriente', 'billetera_digital') NOT NULL DEFAULT 'ahorros',
    `encrypted_account_number` TEXT NOT NULL,
    `encrypted_dek` TEXT NULL,
    `iv` VARCHAR(64) NULL,
    `auth_tag` VARCHAR(64) NULL,
    `key_version` VARCHAR(20) NOT NULL DEFAULT 'v1',
    `account_last4` VARCHAR(8) NOT NULL,
    `holder_name` VARCHAR(180) NOT NULL,
    `holder_document_type` VARCHAR(30) NOT NULL,
    `holder_document_number` VARCHAR(50) NOT NULL,
    `interbank_key` VARCHAR(120) NULL,
    `certificate_storage_key` VARCHAR(255) NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `verification_status` ENUM('incompleto', 'pendiente_revision', 'verificado', 'rechazado') NOT NULL DEFAULT 'pendiente_revision',
    `verification_notes` TEXT NULL,
    `verified_by` CHAR(36) NULL,
    `verified_at` DATETIME(3) NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `cuentas_bancarias_perfil_facturacion_id_deleted_at_idx`(`perfil_facturacion_id`, `deleted_at`),
    INDEX `cuentas_bancarias_verification_status_idx`(`verification_status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tiendas` (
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
    `address` TEXT NULL,
    `contact_email` VARCHAR(191) NULL,
    `contact_phone` VARCHAR(40) NULL,
    `contact_whatsapp` VARCHAR(40) NULL,
    `business_hours` VARCHAR(255) NULL,
    `social_links` JSON NULL,
    `shipping_policy` TEXT NULL,
    `return_policy` TEXT NULL,
    `allows_national_shipping` BOOLEAN NOT NULL DEFAULT true,
    `allows_local_pickup` BOOLEAN NOT NULL DEFAULT false,
    `default_shipping_fee` DECIMAL(14, 2) NOT NULL DEFAULT 18000,
    `is_official` BOOLEAN NOT NULL DEFAULT false,
    `approval_status` ENUM('borrador', 'pendiente_revision', 'aprobada', 'rechazada', 'suspendida') NOT NULL DEFAULT 'pendiente_revision',
    `approval_notes` TEXT NULL,
    `approved_by` CHAR(36) NULL,
    `approved_at` DATETIME(3) NULL,
    `use_global_commission` BOOLEAN NOT NULL DEFAULT true,
    `commission_percent` DECIMAL(5, 2) NULL,
    `fixed_fee_amount` DECIMAL(14, 2) NULL,
    `tariff_notes` TEXT NULL,
    `show_brand_publicly` BOOLEAN NOT NULL DEFAULT false,
    `show_contact_publicly` BOOLEAN NOT NULL DEFAULT false,
    `show_address_publicly` BOOLEAN NOT NULL DEFAULT false,
    `capabilities` JSON NULL,
    `review_moderation_mode` ENUM('heredar_global', 'automatica', 'revision_manual') NOT NULL DEFAULT 'heredar_global',
    `payout_metadata` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tiendas_slug_key`(`slug`),
    INDEX `tiendas_usuario_id_deleted_at_idx`(`usuario_id`, `deleted_at`),
    INDEX `tiendas_perfil_facturacion_id_idx`(`perfil_facturacion_id`),
    INDEX `tiendas_approval_status_is_active_deleted_at_idx`(`approval_status`, `is_active`, `deleted_at`),
    INDEX `tiendas_city_is_active_deleted_at_idx`(`city`, `is_active`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `servicios_adicionales_plataforma` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(60) NOT NULL,
    `feature_key` VARCHAR(80) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `scope` ENUM('tienda', 'cabana', 'ambos') NOT NULL DEFAULT 'ambos',
    `monthly_price` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `servicios_adicionales_plataforma_code_key`(`code`),
    INDEX `servicios_adicionales_plataforma_scope_is_active_sort_order_idx`(`scope`, `is_active`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `suscripciones_servicios_aliados` (
    `id` CHAR(36) NOT NULL,
    `servicio_adicional_id` CHAR(36) NOT NULL,
    `entity_type` ENUM('tienda', 'cabana_host') NOT NULL,
    `tienda_id` CHAR(36) NULL,
    `entidad_cabana_id` CHAR(36) NULL,
    `status` ENUM('solicitado', 'activo', 'pausado', 'cancelado', 'rechazado') NOT NULL DEFAULT 'solicitado',
    `use_global_price` BOOLEAN NOT NULL DEFAULT true,
    `custom_monthly_price` DECIMAL(14, 2) NULL,
    `billing_day_of_month` INTEGER NOT NULL DEFAULT 1,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `approved_by` CHAR(36) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `suscripciones_servicios_aliados_tienda_id_status_idx`(`tienda_id`, `status`),
    INDEX `suscripciones_servicios_aliados_entidad_cabana_id_status_idx`(`entidad_cabana_id`, `status`),
    INDEX `suscripciones_servicios_aliados_servicio_adicional_id_status_idx`(`servicio_adicional_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `libro_comisiones_aliados` (
    `id` CHAR(36) NOT NULL,
    `entity_type` ENUM('tienda', 'cabana_host') NOT NULL,
    `tienda_id` CHAR(36) NULL,
    `entidad_cabana_id` CHAR(36) NULL,
    `pago_id` CHAR(36) NULL,
    `pedido_id` CHAR(36) NULL,
    `reserva_cabana_id` CHAR(36) NULL,
    `gross_amount` DECIMAL(14, 2) NOT NULL,
    `commission_percent_snapshot` DECIMAL(5, 2) NOT NULL,
    `fixed_fee_snapshot` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `platform_fee_amount` DECIMAL(14, 2) NOT NULL,
    `net_partner_amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `settlement_status` ENUM('pendiente_liquidacion', 'incluido_en_corte', 'girado', 'anulado') NOT NULL DEFAULT 'pendiente_liquidacion',
    `settled_at` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `libro_comisiones_aliados_tienda_id_settlement_status_created_idx`(`tienda_id`, `settlement_status`, `created_at`),
    INDEX `libro_comisiones_aliados_entidad_cabana_id_settlement_status_idx`(`entidad_cabana_id`, `settlement_status`, `created_at`),
    INDEX `libro_comisiones_aliados_pago_id_idx`(`pago_id`),
    INDEX `libro_comisiones_aliados_pedido_id_idx`(`pedido_id`),
    INDEX `libro_comisiones_aliados_reserva_cabana_id_idx`(`reserva_cabana_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cargos_mensuales_aliados` (
    `id` CHAR(36) NOT NULL,
    `entity_type` ENUM('tienda', 'cabana_host') NOT NULL,
    `tienda_id` CHAR(36) NULL,
    `entidad_cabana_id` CHAR(36) NULL,
    `suscripcion_id` CHAR(36) NULL,
    `billing_period` VARCHAR(7) NOT NULL,
    `concept` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'COP',
    `status` ENUM('pendiente', 'pagado', 'descontado_de_liquidacion', 'anulado') NOT NULL DEFAULT 'pendiente',
    `due_date` DATETIME(3) NULL,
    `paid_at` DATETIME(3) NULL,
    `ingreso_id` CHAR(36) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `cargos_mensuales_aliados_tienda_id_billing_period_status_idx`(`tienda_id`, `billing_period`, `status`),
    INDEX `cargos_mensuales_aliados_entidad_cabana_id_billing_period_st_idx`(`entidad_cabana_id`, `billing_period`, `status`),
    INDEX `cargos_mensuales_aliados_billing_period_status_idx`(`billing_period`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `resenas_productos` (
    `id` CHAR(36) NOT NULL,
    `producto_id` CHAR(36) NOT NULL,
    `pedido_id` CHAR(36) NOT NULL,
    `detalle_pedido_id` CHAR(36) NOT NULL,
    `usuario_id` CHAR(36) NOT NULL,
    `rating` INTEGER NOT NULL,
    `title` VARCHAR(140) NULL,
    `comment` TEXT NOT NULL,
    `moderation_status` ENUM('pendiente_revision', 'aprobada', 'rechazada', 'oculta') NOT NULL DEFAULT 'pendiente_revision',
    `moderation_notes` TEXT NULL,
    `moderated_by` CHAR(36) NULL,
    `moderated_at` DATETIME(3) NULL,
    `is_public` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `resenas_productos_detalle_pedido_id_key`(`detalle_pedido_id`),
    INDEX `resenas_productos_producto_id_moderation_status_is_public_cr_idx`(`producto_id`, `moderation_status`, `is_public`, `created_at`),
    INDEX `resenas_productos_usuario_id_created_at_idx`(`usuario_id`, `created_at`),
    INDEX `resenas_productos_pedido_id_idx`(`pedido_id`),
    INDEX `resenas_productos_moderated_by_idx`(`moderated_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `productos_tienda_id_status_is_visible_idx` ON `productos`(`tienda_id`, `status`, `is_visible`);

-- CreateIndex
CREATE INDEX `inventarios_tienda_id_idx` ON `inventarios`(`tienda_id`);

-- CreateIndex
CREATE INDEX `pedidos_tienda_id_status_created_at_idx` ON `pedidos`(`tienda_id`, `status`, `created_at`);

-- CreateIndex
CREATE INDEX `pedidos_checkout_group_code_idx` ON `pedidos`(`checkout_group_code`);

-- CreateIndex
CREATE INDEX `entidades_cabanas_perfil_facturacion_id_idx` ON `entidades_cabanas`(`perfil_facturacion_id`);

-- CreateIndex
CREATE INDEX `entidades_cabanas_approval_status_is_active_deleted_at_idx` ON `entidades_cabanas`(`approval_status`, `is_active`, `deleted_at`);

-- CreateIndex
CREATE INDEX `resenas_cabanas_cabana_id_moderation_status_is_public_create_idx` ON `resenas_cabanas`(`cabana_id`, `moderation_status`, `is_public`, `created_at`);

-- DropIndex (después de crear el nuevo índice que respalda la FK cabana_id en MySQL)
DROP INDEX `resenas_cabanas_cabana_id_is_public_created_at_idx` ON `resenas_cabanas`;

-- CreateIndex
CREATE INDEX `resenas_cabanas_moderated_by_idx` ON `resenas_cabanas`(`moderated_by`);

-- AddForeignKey
ALTER TABLE `productos` ADD CONSTRAINT `productos_tienda_id_fkey` FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventarios` ADD CONSTRAINT `inventarios_tienda_id_fkey` FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_tienda_id_fkey` FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `entidades_cabanas` ADD CONSTRAINT `entidades_cabanas_perfil_facturacion_id_fkey` FOREIGN KEY (`perfil_facturacion_id`) REFERENCES `perfiles_facturacion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `entidades_cabanas` ADD CONSTRAINT `entidades_cabanas_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_cabanas` ADD CONSTRAINT `resenas_cabanas_moderated_by_fkey` FOREIGN KEY (`moderated_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `perfiles_facturacion` ADD CONSTRAINT `perfiles_facturacion_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `perfiles_facturacion` ADD CONSTRAINT `perfiles_facturacion_verified_by_fkey` FOREIGN KEY (`verified_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cuentas_bancarias` ADD CONSTRAINT `cuentas_bancarias_perfil_facturacion_id_fkey` FOREIGN KEY (`perfil_facturacion_id`) REFERENCES `perfiles_facturacion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cuentas_bancarias` ADD CONSTRAINT `cuentas_bancarias_verified_by_fkey` FOREIGN KEY (`verified_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tiendas` ADD CONSTRAINT `tiendas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tiendas` ADD CONSTRAINT `tiendas_perfil_facturacion_id_fkey` FOREIGN KEY (`perfil_facturacion_id`) REFERENCES `perfiles_facturacion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tiendas` ADD CONSTRAINT `tiendas_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `suscripciones_servicios_aliados` ADD CONSTRAINT `suscripciones_servicios_aliados_servicio_adicional_id_fkey` FOREIGN KEY (`servicio_adicional_id`) REFERENCES `servicios_adicionales_plataforma`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `suscripciones_servicios_aliados` ADD CONSTRAINT `suscripciones_servicios_aliados_tienda_id_fkey` FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `suscripciones_servicios_aliados` ADD CONSTRAINT `suscripciones_servicios_aliados_entidad_cabana_id_fkey` FOREIGN KEY (`entidad_cabana_id`) REFERENCES `entidades_cabanas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `suscripciones_servicios_aliados` ADD CONSTRAINT `suscripciones_servicios_aliados_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_tienda_id_fkey` FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_entidad_cabana_id_fkey` FOREIGN KEY (`entidad_cabana_id`) REFERENCES `entidades_cabanas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_pago_id_fkey` FOREIGN KEY (`pago_id`) REFERENCES `pagos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `libro_comisiones_aliados` ADD CONSTRAINT `libro_comisiones_aliados_reserva_cabana_id_fkey` FOREIGN KEY (`reserva_cabana_id`) REFERENCES `reservas_cabanas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cargos_mensuales_aliados` ADD CONSTRAINT `cargos_mensuales_aliados_tienda_id_fkey` FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cargos_mensuales_aliados` ADD CONSTRAINT `cargos_mensuales_aliados_entidad_cabana_id_fkey` FOREIGN KEY (`entidad_cabana_id`) REFERENCES `entidades_cabanas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cargos_mensuales_aliados` ADD CONSTRAINT `cargos_mensuales_aliados_suscripcion_id_fkey` FOREIGN KEY (`suscripcion_id`) REFERENCES `suscripciones_servicios_aliados`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cargos_mensuales_aliados` ADD CONSTRAINT `cargos_mensuales_aliados_ingreso_id_fkey` FOREIGN KEY (`ingreso_id`) REFERENCES `ingresos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_productos` ADD CONSTRAINT `resenas_productos_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_productos` ADD CONSTRAINT `resenas_productos_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_productos` ADD CONSTRAINT `resenas_productos_detalle_pedido_id_fkey` FOREIGN KEY (`detalle_pedido_id`) REFERENCES `detalle_pedidos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_productos` ADD CONSTRAINT `resenas_productos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `resenas_productos` ADD CONSTRAINT `resenas_productos_moderated_by_fkey` FOREIGN KEY (`moderated_by`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
