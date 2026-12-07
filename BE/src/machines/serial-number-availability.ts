import { ConflictException } from '@nestjs/common';
import { Prisma, SerialNumberOwnerKind } from '@prisma/client';

type SerialNumberDb = Pick<Prisma.TransactionClient, 'serialNumberClaim'>;

export type SerialNumberCandidate = {
  serialNumber?: string | null;
  kind: 'máy' | 'phụ kiện';
  allowedMachineId?: string | null;
  parentMachineId?: string | null;
  accessoryId?: string | null;
  /** Kept for existing callers; ownership is now resolved by the registry. */
  ignoreLinkedReservations?: boolean;
};

type SerialNumberOwner = {
  ownerKind: SerialNumberOwnerKind;
  ownerId: string;
  installationCode?: string | null;
};

function serialConflict(serial: string, owner: SerialNumberOwner) {
  if (owner.ownerKind === SerialNumberOwnerKind.INSTALLATION) {
    return new ConflictException(
      `S/N ${serial} đang được giữ trong phiếu lắp đặt ${owner.installationCode || owner.ownerId}`,
    );
  }

  const label = owner.ownerKind === SerialNumberOwnerKind.MACHINE ? 'máy' : 'phụ kiện';
  return new ConflictException(`S/N ${serial} đã được sử dụng cho một ${label} khác`);
}

export async function assertSerialNumbersAvailable(
  db: SerialNumberDb,
  candidates: SerialNumberCandidate[],
  options: {
    installationId?: string;
    installationCode?: string;
    ignoreAccessoryClaims?: boolean;
  } = {},
) {
  const normalized = candidates
    .map((candidate) => ({
      ...candidate,
      serial: normalizeSerialNumber(candidate.serialNumber),
    }))
    .filter((candidate): candidate is typeof candidate & { serial: string } => Boolean(candidate.serial));
  const seen = new Set<string>();

  for (const candidate of normalized) {
    if (seen.has(candidate.serial)) {
      throw new ConflictException(`S/N ${candidate.serial} bị trùng trong dữ liệu vừa nhập`);
    }
    seen.add(candidate.serial);
  }

  if (!seen.size) return;

  const claims = await db.serialNumberClaim.findMany({
    where: { normalizedSerialNumber: { in: [...seen] } },
  });
  const claimsBySerial = new Map(claims.map((claim) => [claim.normalizedSerialNumber, claim]));

  for (const candidate of normalized) {
    const claim = claimsBySerial.get(candidate.serial);
    if (!claim) continue;

    const isSameMachine = claim.ownerKind === SerialNumberOwnerKind.MACHINE &&
      candidate.allowedMachineId === claim.ownerId;
    const isSameAccessory = claim.ownerKind === SerialNumberOwnerKind.ACCESSORY &&
      candidate.accessoryId === claim.ownerId;
    const isSameInstallation = claim.ownerKind === SerialNumberOwnerKind.INSTALLATION &&
      options.installationId === claim.ownerId;
    const isIgnoredAccessoryClaim = options.ignoreAccessoryClaims &&
      claim.ownerKind === SerialNumberOwnerKind.ACCESSORY;
    if (isSameMachine || isSameAccessory || isSameInstallation || isIgnoredAccessoryClaim) continue;

    throw serialConflict(candidate.serial, claim);
  }
}

/**
 * Reserve new serials for an installation while releasing serials removed from
 * its draft. The unique key in the database makes simultaneous claims atomic.
 */
export async function replaceInstallationSerialClaims(
  db: SerialNumberDb,
  installation: { id: string; code: string },
  candidates: SerialNumberCandidate[],
  options: { ignoreAccessoryClaims?: boolean } = {},
) {
  await assertSerialNumbersAvailable(db, candidates, {
    installationId: installation.id,
    ignoreAccessoryClaims: options.ignoreAccessoryClaims,
  });
  const serials = [...new Set(candidates
    .filter((candidate) => !candidate.allowedMachineId && !candidate.accessoryId)
    .map((candidate) => normalizeSerialNumber(candidate.serialNumber))
    .filter(Boolean))];

  for (const serial of serials) {
    await claimSerialNumber(db, serial, {
      ownerKind: SerialNumberOwnerKind.INSTALLATION,
      ownerId: installation.id,
      installationCode: installation.code,
    }, undefined, { ignoreAccessoryClaims: options.ignoreAccessoryClaims });
  }

  await db.serialNumberClaim.deleteMany({
    where: {
      ownerKind: SerialNumberOwnerKind.INSTALLATION,
      ownerId: installation.id,
      ...(serials.length ? { normalizedSerialNumber: { notIn: serials } } : {}),
    },
  });
}

export async function claimMachineSerialNumber(
  db: SerialNumberDb,
  serialNumber: string | null | undefined,
  machineId: string,
  installationId?: string,
  options: { ignoreAccessoryClaims?: boolean } = {},
) {
  return claimSerialNumber(db, normalizeSerialNumber(serialNumber), {
    ownerKind: SerialNumberOwnerKind.MACHINE,
    ownerId: machineId,
  }, installationId, options);
}

export async function claimAccessorySerialNumber(
  db: SerialNumberDb,
  serialNumber: string | null | undefined,
  accessoryId: string,
  installationId?: string,
  options: { ignoreAccessoryClaims?: boolean } = {},
) {
  return claimSerialNumber(db, normalizeSerialNumber(serialNumber), {
    ownerKind: SerialNumberOwnerKind.ACCESSORY,
    ownerId: accessoryId,
  }, installationId, options);
}

export async function releaseMachineSerialNumber(
  db: SerialNumberDb,
  serialNumber: string | null | undefined,
  machineId: string,
) {
  return releaseSerialNumber(db, serialNumber, SerialNumberOwnerKind.MACHINE, machineId);
}

export async function releaseAccessorySerialNumber(
  db: SerialNumberDb,
  serialNumber: string | null | undefined,
  accessoryId: string,
) {
  return releaseSerialNumber(db, serialNumber, SerialNumberOwnerKind.ACCESSORY, accessoryId);
}

async function releaseSerialNumber(
  db: SerialNumberDb,
  serialNumber: string | null | undefined,
  ownerKind: SerialNumberOwnerKind,
  ownerId: string,
) {
  const serial = normalizeSerialNumber(serialNumber);
  if (!serial) return;
  await db.serialNumberClaim.deleteMany({
    where: { normalizedSerialNumber: serial, ownerKind, ownerId },
  });
}

async function claimSerialNumber(
  db: SerialNumberDb,
  serial: string,
  owner: SerialNumberOwner,
  allowedInstallationId?: string,
  options: { ignoreAccessoryClaims?: boolean } = {},
) {
  if (!serial) return;

  const current = await db.serialNumberClaim.findUnique({
    where: { normalizedSerialNumber: serial },
  });
  if (current) {
    if (current.ownerKind === owner.ownerKind && current.ownerId === owner.ownerId) return;
    if (
      allowedInstallationId &&
      current.ownerKind === SerialNumberOwnerKind.INSTALLATION &&
      current.ownerId === allowedInstallationId
    ) {
      await db.serialNumberClaim.update({
        where: { normalizedSerialNumber: serial },
        data: {
          ownerKind: owner.ownerKind,
          ownerId: owner.ownerId,
          installationCode: null,
        },
      });
      return;
    }
    if (options.ignoreAccessoryClaims && current.ownerKind === SerialNumberOwnerKind.ACCESSORY) {
      await db.serialNumberClaim.update({
        where: { normalizedSerialNumber: serial },
        data: {
          ownerKind: owner.ownerKind,
          ownerId: owner.ownerId,
          installationCode: null,
        },
      });
      return;
    }
    throw serialConflict(serial, current);
  }

  try {
    await db.serialNumberClaim.create({
      data: {
        normalizedSerialNumber: serial,
        ownerKind: owner.ownerKind,
        ownerId: owner.ownerId,
        installationCode: owner.installationCode ?? null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(`S/N ${serial} vừa được một hồ sơ khác sử dụng`);
    }
    throw error;
  }
}

export function normalizeSerialNumber(value?: unknown) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}
