import { ConflictException } from '@nestjs/common';
import { Prisma, SerialNumberOwnerKind } from '@prisma/client';
import {
  assertSerialNumbersAvailable,
  claimAccessorySerialNumber,
  claimMachineSerialNumber,
  replaceInstallationSerialClaims,
} from './serial-number-availability';

function createRegistryDb() {
  const claims = new Map<string, {
    normalizedSerialNumber: string;
    ownerKind: SerialNumberOwnerKind;
    ownerId: string;
    installationCode: string | null;
  }>();
  const serialNumberClaim = {
    findMany: jest.fn(async ({ where }: { where: { normalizedSerialNumber: { in: string[] } } }) =>
      where.normalizedSerialNumber.in.flatMap((serial) => claims.get(serial) ?? []),
    ),
    findUnique: jest.fn(async ({ where }: { where: { normalizedSerialNumber: string } }) =>
      claims.get(where.normalizedSerialNumber) ?? null,
    ),
    create: jest.fn(async ({ data }: { data: { normalizedSerialNumber: string; ownerKind: SerialNumberOwnerKind; ownerId: string; installationCode?: string | null } }) => {
      if (claims.has(data.normalizedSerialNumber)) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        });
      }
      const claim = { ...data, installationCode: data.installationCode ?? null };
      claims.set(data.normalizedSerialNumber, claim);
      return claim;
    }),
    update: jest.fn(async ({ where, data }: { where: { normalizedSerialNumber: string }; data: Partial<{ ownerKind: SerialNumberOwnerKind; ownerId: string; installationCode: string | null }> }) => {
      const current = claims.get(where.normalizedSerialNumber);
      if (!current) throw new Error('claim not found');
      const updated = { ...current, ...data };
      claims.set(where.normalizedSerialNumber, updated);
      return updated;
    }),
    deleteMany: jest.fn(async ({ where }: { where: { ownerKind: SerialNumberOwnerKind; ownerId: string; normalizedSerialNumber?: { notIn: string[] } } }) => {
      let count = 0;
      for (const [serial, claim] of claims) {
        if (claim.ownerKind !== where.ownerKind || claim.ownerId !== where.ownerId) continue;
        if (where.normalizedSerialNumber?.notIn.includes(serial)) continue;
        claims.delete(serial);
        count += 1;
      }
      return { count };
    }),
  };
  return { db: { serialNumberClaim } as never, claims, serialNumberClaim };
}

describe('serial number claims', () => {
  it('normalizes serials and allows the machine that owns the claim', async () => {
    const { db, claims } = createRegistryDb();
    claims.set('DEWQ-01', {
      normalizedSerialNumber: 'DEWQ-01',
      ownerKind: SerialNumberOwnerKind.MACHINE,
      ownerId: 'machine-1',
      installationCode: null,
    });

    await expect(assertSerialNumbersAvailable(db, [{
      serialNumber: ' dewq-01 ',
      kind: 'máy',
      allowedMachineId: 'machine-1',
    }])).resolves.toBeUndefined();
    await expect(assertSerialNumbersAvailable(db, [{
      serialNumber: 'dewq-01',
      kind: 'máy',
    }])).rejects.toThrow('S/N DEWQ-01 đã được sử dụng');
  });

  it('allows only the installation that currently holds a reservation', async () => {
    const { db, claims } = createRegistryDb();
    claims.set('RESERVED-1', {
      normalizedSerialNumber: 'RESERVED-1',
      ownerKind: SerialNumberOwnerKind.INSTALLATION,
      ownerId: 'installation-1',
      installationCode: 'LD-001',
    });

    await expect(assertSerialNumbersAvailable(db, [{ serialNumber: 'RESERVED-1', kind: 'máy' }], {
      installationId: 'installation-1',
    })).resolves.toBeUndefined();
    await expect(assertSerialNumbersAvailable(db, [{ serialNumber: 'RESERVED-1', kind: 'máy' }], {
      installationId: 'installation-2',
    })).rejects.toThrow('đang được giữ trong phiếu lắp đặt LD-001');
  });

  it('rejects two simultaneous claims for the same normalized serial', async () => {
    const { db, claims } = createRegistryDb();
    const results = await Promise.allSettled([
      claimMachineSerialNumber(db, 'race-01', 'machine-1'),
      claimAccessorySerialNumber(db, ' RACE-01 ', 'accessory-1'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(claims.get('RACE-01')?.ownerId).toMatch(/^(machine|accessory)-1$/);
  });

  it('releases removed installation reservations and retains the remaining serials', async () => {
    const { db, claims } = createRegistryDb();
    await replaceInstallationSerialClaims(db, { id: 'installation-1', code: 'LD-001' }, [
      { serialNumber: 'KEEP-01', kind: 'máy' },
      { serialNumber: 'DROP-01', kind: 'phụ kiện' },
    ]);

    await replaceInstallationSerialClaims(db, { id: 'installation-1', code: 'LD-001' }, [
      { serialNumber: 'keep-01', kind: 'máy' },
    ]);

    expect(claims.has('KEEP-01')).toBe(true);
    expect(claims.has('DROP-01')).toBe(false);
  });
});
