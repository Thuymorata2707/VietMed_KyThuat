CREATE TABLE `EngineerChatMessage` (
  `id` VARCHAR(191) NOT NULL,
  `content` VARCHAR(2000) NOT NULL,
  `senderId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `EngineerChatMessage_createdAt_idx` (`createdAt`),
  INDEX `EngineerChatMessage_senderId_createdAt_idx` (`senderId`, `createdAt`),
  CONSTRAINT `EngineerChatMessage_senderId_fkey`
    FOREIGN KEY (`senderId`) REFERENCES `User` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
