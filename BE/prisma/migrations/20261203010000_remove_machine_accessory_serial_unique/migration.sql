DROP INDEX `MachineAccessory_serialNumber_key` ON `MachineAccessory`;

CREATE INDEX `MachineAccessory_serialNumber_idx` ON `MachineAccessory`(`serialNumber`);
