-- CreateTable: tokens_verificacion_correo (enlace 1 clic + código OTP de 6 dígitos con hash SHA-256)
CREATE TABLE IF NOT EXISTS `tokens_verificacion_correo` (
  `id` CHAR(36) NOT NULL,
  `usuario_id` CHAR(36) NOT NULL,
  `token_hash` VARCHAR(128) NOT NULL,
  `otp_hash` VARCHAR(128) NOT NULL,
  `otp_attempts` INTEGER NOT NULL DEFAULT 0,
  `max_attempts` INTEGER NOT NULL DEFAULT 5,
  `expires_at` DATETIME(3) NOT NULL,
  `used_at` DATETIME(3) NULL,
  `ip_address` VARCHAR(64) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `tokens_verificacion_correo_token_hash_key`(`token_hash`),
  INDEX `tokens_verificacion_correo_usuario_id_expires_at_idx`(`usuario_id`, `expires_at`),
  INDEX `tokens_verificacion_correo_usuario_id_used_at_created_at_idx`(`usuario_id`, `used_at`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `tokens_verificacion_correo`
  ADD CONSTRAINT `tokens_verificacion_correo_usuario_id_fkey`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
