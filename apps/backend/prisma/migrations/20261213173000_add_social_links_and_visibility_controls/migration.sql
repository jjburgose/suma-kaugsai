-- Add social links and admin-configurable public visibility flags
ALTER TABLE `perfiles`
  ADD COLUMN `social_links` JSON NULL;

ALTER TABLE `malocas`
  ADD COLUMN `contact_whatsapp` VARCHAR(40) NULL,
  ADD COLUMN `social_links` JSON NULL,
  ADD COLUMN `show_social_links_publicly` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `entidades_cabanas`
  ADD COLUMN `show_social_links_publicly` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `tiendas`
  ADD COLUMN `show_social_links_publicly` BOOLEAN NOT NULL DEFAULT false;
