ALTER TABLE `Repair`
ADD COLUMN `scheduledDate` DATETIME(3) NULL;

ALTER TABLE `MachineInstallation`
ADD COLUMN `completedAt` DATETIME(3) NULL;
