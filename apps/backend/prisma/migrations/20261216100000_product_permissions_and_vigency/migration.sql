-- AlterTable: productos (permisos heredables, redes sociales, comisión diferencial y vigencia)
ALTER TABLE `productos`
  ADD COLUMN IF NOT EXISTS `expose_store_social_links` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS `special_permissions_active` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS `special_commission_percent` DECIMAL(5, 2) NULL,
  ADD COLUMN IF NOT EXISTS `special_permissions_starts_at` DATETIME(3) NULL,
  ADD COLUMN IF NOT EXISTS `special_permissions_expires_at` DATETIME(3) NULL;

CREATE INDEX IF NOT EXISTS `idx_productos_special_vigency`
  ON `productos`(`special_permissions_active`, `special_permissions_expires_at`);

-- AlterTable: detalle_pedidos (snapshot de comisión diferencial por producto)
ALTER TABLE `detalle_pedidos`
  ADD COLUMN IF NOT EXISTS `commission_percent_snapshot` DECIMAL(5, 2) NULL;

-- CreateTable: solicitudes_permisos_producto
CREATE TABLE IF NOT EXISTS `solicitudes_permisos_producto` (
  `id` CHAR(36) NOT NULL,
  `producto_id` CHAR(36) NOT NULL,
  `tienda_id` CHAR(36) NOT NULL,
  `solicitado_por` CHAR(36) NOT NULL,
  `solicitar_marca` BOOLEAN NOT NULL DEFAULT false,
  `solicitar_contacto` BOOLEAN NOT NULL DEFAULT false,
  `solicitar_direccion` BOOLEAN NOT NULL DEFAULT false,
  `solicitar_redes` BOOLEAN NOT NULL DEFAULT false,
  `solicitar_destacado` BOOLEAN NOT NULL DEFAULT false,
  `justification` TEXT NULL,
  `status` ENUM('pendiente_revision', 'aprobada', 'rechazada', 'expirada', 'revocada') NOT NULL DEFAULT 'pendiente_revision',
  `comision_propuesta_pct` DECIMAL(5, 2) NOT NULL,
  `comision_aprobada_pct` DECIMAL(5, 2) NULL,
  `vigencia_dias` INTEGER NOT NULL DEFAULT 30,
  `starts_at` DATETIME(3) NULL,
  `expires_at` DATETIME(3) NULL,
  `revisado_por` CHAR(36) NULL,
  `revisado_at` DATETIME(3) NULL,
  `notas_revision` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  INDEX `solicitudes_permisos_producto_producto_id_status_idx`(`producto_id`, `status`),
  INDEX `solicitudes_permisos_producto_tienda_id_status_idx`(`tienda_id`, `status`),
  INDEX `solicitudes_permisos_producto_status_created_at_idx`(`status`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKeys
ALTER TABLE `solicitudes_permisos_producto`
  ADD CONSTRAINT `solicitudes_permisos_producto_producto_id_fkey`
    FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `solicitudes_permisos_producto_tienda_id_fkey`
    FOREIGN KEY (`tienda_id`) REFERENCES `tiendas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `solicitudes_permisos_producto_solicitado_por_fkey`
    FOREIGN KEY (`solicitado_por`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `solicitudes_permisos_producto_revisado_por_fkey`
    FOREIGN KEY (`revisado_por`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
