-- Add optional linked Taita and lineage/cabildo fields to malocas
ALTER TABLE `malocas`
  ADD COLUMN `taita_id` CHAR(36) NULL,
  ADD COLUMN `lineage_or_cabildo` VARCHAR(255) NULL;

CREATE INDEX `malocas_taita_id_idx` ON `malocas`(`taita_id`);

ALTER TABLE `malocas`
  ADD CONSTRAINT `malocas_taita_id_fkey`
  FOREIGN KEY (`taita_id`) REFERENCES `taitas`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
