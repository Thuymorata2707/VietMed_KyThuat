ALTER TABLE `AccessoryStockMovement`
  ADD COLUMN `assignedEngineerId` VARCHAR(191) NULL,
  ADD INDEX `AccessoryStockMovement_assignedEngineerId_idx`(`assignedEngineerId`),
  ADD CONSTRAINT `AccessoryStockMovement_assignedEngineerId_fkey`
    FOREIGN KEY (`assignedEngineerId`) REFERENCES `User`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
