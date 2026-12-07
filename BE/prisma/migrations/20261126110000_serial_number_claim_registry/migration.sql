-- Build the seed first so pre-existing duplicate S/Ns stop the migration before
-- the permanent registry table is created. Resolve the reported duplicates and
-- rerun the migration rather than silently choosing an owner.
CREATE TEMPORARY TABLE `_SerialNumberClaimSeed` (
  `normalizedSerialNumber` VARCHAR(191) NOT NULL,
  `ownerKind` ENUM('MACHINE', 'ACCESSORY', 'INSTALLATION') NOT NULL,
  `ownerId` VARCHAR(191) NOT NULL,
  `installationCode` VARCHAR(191) NULL,
  PRIMARY KEY (`normalizedSerialNumber`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `_SerialNumberClaimSeed` (`normalizedSerialNumber`, `ownerKind`, `ownerId`)
SELECT UPPER(TRIM(`serialNumber`)), 'MACHINE', `id`
FROM `Machine`
WHERE `serialNumber` IS NOT NULL AND TRIM(`serialNumber`) <> '';

INSERT INTO `_SerialNumberClaimSeed` (`normalizedSerialNumber`, `ownerKind`, `ownerId`)
SELECT UPPER(TRIM(`serialNumber`)), 'ACCESSORY', `id`
FROM `MachineAccessory`
WHERE `serialNumber` IS NOT NULL AND TRIM(`serialNumber`) <> '';

-- MySQL cannot reopen a temporary table when it is read from a subquery while
-- also being written to. Keep a snapshot of existing machine/accessory claims
-- for the installation anti-join below.
CREATE TEMPORARY TABLE `_SerialNumberClaimExisting` AS
SELECT `normalizedSerialNumber`
FROM `_SerialNumberClaimSeed`;

INSERT INTO `_SerialNumberClaimSeed` (`normalizedSerialNumber`, `ownerKind`, `ownerId`, `installationCode`)
SELECT
  UPPER(TRIM(`candidate`.`serialNumber`)),
  'INSTALLATION',
  `candidate`.`installationId`,
  `candidate`.`installationCode`
FROM (
  SELECT `installation`.`id` AS `installationId`, `installation`.`code` AS `installationCode`, `device`.`serialNumber`
  FROM `MachineInstallation` AS `installation`
  JOIN JSON_TABLE(
    `installation`.`installedDeviceItems`,
    '$[*]' COLUMNS (`serialNumber` VARCHAR(191) PATH '$.serialNumber' NULL ON EMPTY NULL ON ERROR)
  ) AS `device`
  WHERE `installation`.`status` <> 'CANCELLED'

  UNION ALL

  SELECT `installation`.`id`, `installation`.`code`, `accessory`.`serialNumber`
  FROM `MachineInstallation` AS `installation`
  JOIN JSON_TABLE(
    `installation`.`installedDeviceItems`,
    '$[*]' COLUMNS (`accessories` JSON PATH '$.accessories' NULL ON EMPTY NULL ON ERROR)
  ) AS `device`
  JOIN JSON_TABLE(
    `device`.`accessories`,
    '$[*]' COLUMNS (`serialNumber` VARCHAR(191) PATH '$.serialNumber' NULL ON EMPTY NULL ON ERROR)
  ) AS `accessory`
  WHERE `installation`.`status` <> 'CANCELLED'

  UNION ALL

  SELECT `installation`.`id`, `installation`.`code`, `accessory`.`serialNumber`
  FROM `MachineInstallation` AS `installation`
  JOIN JSON_TABLE(
    `installation`.`accessories`,
    '$[*]' COLUMNS (`serialNumber` VARCHAR(191) PATH '$.serialNumber' NULL ON EMPTY NULL ON ERROR)
  ) AS `accessory`
  WHERE `installation`.`status` <> 'CANCELLED'
) AS `candidate`
WHERE `candidate`.`serialNumber` IS NOT NULL
  AND TRIM(`candidate`.`serialNumber`) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM `_SerialNumberClaimExisting` AS `existing`
    WHERE `existing`.`normalizedSerialNumber` = UPPER(TRIM(`candidate`.`serialNumber`)) COLLATE utf8mb4_unicode_ci
  )
GROUP BY `candidate`.`installationId`, `candidate`.`installationCode`, UPPER(TRIM(`candidate`.`serialNumber`));

CREATE TABLE `SerialNumberClaim` (
  `normalizedSerialNumber` VARCHAR(191) NOT NULL,
  `ownerKind` ENUM('MACHINE', 'ACCESSORY', 'INSTALLATION') NOT NULL,
  `ownerId` VARCHAR(191) NOT NULL,
  `installationCode` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`normalizedSerialNumber`),
  INDEX `SerialNumberClaim_ownerKind_ownerId_idx` (`ownerKind`, `ownerId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `SerialNumberClaim` (`normalizedSerialNumber`, `ownerKind`, `ownerId`, `installationCode`, `createdAt`, `updatedAt`)
SELECT `normalizedSerialNumber`, `ownerKind`, `ownerId`, `installationCode`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `_SerialNumberClaimSeed`;

DROP TEMPORARY TABLE `_SerialNumberClaimSeed`;
DROP TEMPORARY TABLE `_SerialNumberClaimExisting`;
