ALTER TABLE `AccessoryStockMovement`
  ADD COLUMN `purpose` ENUM('PURCHASE', 'SALE', 'WARRANTY_REPLACEMENT', 'SERVICE_USE', 'OTHER') NOT NULL DEFAULT 'OTHER',
  ADD COLUMN `supplierName` VARCHAR(191) NULL,
  ADD COLUMN `externalReference` VARCHAR(191) NULL,
  ADD INDEX `AccessoryStockMovement_purpose_idx`(`purpose`);
