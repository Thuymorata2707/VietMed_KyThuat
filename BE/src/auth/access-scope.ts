import { Prisma } from '@prisma/client';
import { RequestUser } from '../common/request-user.type';
import { normalizeRoleName } from './permissions';

export function isAdmin(user?: RequestUser): boolean {
  return normalizeRoleName(user?.roleName) === 'admin';
}

export function isManager(user?: RequestUser): boolean {
  return normalizeRoleName(user?.roleName) === 'manager';
}

export function isEngineer(user?: RequestUser): boolean {
  return normalizeRoleName(user?.roleName) === 'engineer';
}

// A branch administers its assigned provinces. Only records without a
// province keep their legacy region or import-review ownership.
export function customerTerritoryWhere(
  user: RequestUser,
  legacy: Prisma.CustomerWhereInput = { regionId: user.regionId },
): Prisma.CustomerWhereInput {
  const code = user.regionCode?.trim().toUpperCase();
  if (!isAdmin(user) || (code !== 'HN' && code !== 'HCM')) return legacy;

  return {
    OR: [
      { provinceRef: { is: { branch: { is: { code } } } } },
      { provinceId: null, ...legacy },
    ],
  };
}

export function machineAccessWhere(
  user?: RequestUser,
): Prisma.MachineWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return {
      OR: [
        { customer: customerTerritoryWhere(user) },
        { installedBy: { regionId: user.regionId } },
        { primaryEngineer: { regionId: user.regionId } },
        {
          installations: {
            some: { installedBy: { regionId: user.regionId } },
          },
        },
        {
          AND: [
            { customerId: null },
            {
              OR: [
                { importReviewRegionId: user.regionId },
                { installedBy: { regionId: user.regionId } },
                { primaryEngineer: { regionId: user.regionId } },
              ],
            },
          ],
        },
      ],
    };
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { installedById: user.id },
        { primaryEngineerId: user.id },
        { customer: { primaryEngineerId: user.id } },
        { customer: { engineers: { some: { id: user.id } } } },
        { repairs: { some: { engineerId: user.id } } },
        { maintenances: { some: { engineerId: user.id } } },
        { installations: { some: { installedById: user.id } } },
        { demoLoans: { some: { engineerId: user.id } } },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function customerAccessWhere(
  user?: RequestUser,
): Prisma.CustomerWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return customerTerritoryWhere(user, {
      OR: [
        { regionId: user.regionId },
        { AND: [{ regionId: null }, { importReviewRegionId: user.regionId }] },
      ],
    });
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { primaryEngineerId: user.id },
        { engineers: { some: { id: user.id } } },
        { demoLoans: { some: { engineerId: user.id } } },
        {
          machines: {
            some: machineAccessWhere(user),
          },
        },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function repairAccessWhere(user?: RequestUser): Prisma.RepairWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return {
      OR: [
        { customer: customerAccessWhere(user) },
        { machine: { customer: customerAccessWhere(user) } },
        {
          AND: [
            { customerId: null },
            { OR: [{ machineId: null }, { machine: { customerId: null } }] },
            {
              OR: [
                { engineer: { regionId: user.regionId } },
                {
                  assignments: {
                    some: { engineer: { regionId: user.regionId } },
                  },
                },
                { createdBy: { regionId: user.regionId } },
              ],
            },
          ],
        },
      ],
    };
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { engineerId: user.id },
        { assignments: { some: { engineerId: user.id } } },
        { customer: { primaryEngineerId: user.id } },
        { customer: { engineers: { some: { id: user.id } } } },
        { machine: { customer: { primaryEngineerId: user.id } } },
        { machine: { customer: { engineers: { some: { id: user.id } } } } },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function maintenanceAccessWhere(
  user?: RequestUser,
): Prisma.MaintenanceWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return {
      OR: [
        { customer: customerAccessWhere(user) },
        { machine: { customer: customerAccessWhere(user) } },
        {
          AND: [
            { customerId: null },
            { OR: [{ machineId: null }, { machine: { customerId: null } }] },
            {
              OR: [
                { engineer: { regionId: user.regionId } },
                {
                  assignments: {
                    some: { engineer: { regionId: user.regionId } },
                  },
                },
              ],
            },
          ],
        },
      ],
    };
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { engineerId: user.id },
        { assignments: { some: { engineerId: user.id } } },
        { customer: { primaryEngineerId: user.id } },
        { customer: { engineers: { some: { id: user.id } } } },
        { machine: { customer: { primaryEngineerId: user.id } } },
        { machine: { customer: { engineers: { some: { id: user.id } } } } },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function installationAccessWhere(
  user?: RequestUser,
): Prisma.MachineInstallationWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return {
      OR: [{ customer: customerAccessWhere(user) }],
    };
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { installedById: user.id },
        { assignments: { some: { engineerId: user.id } } },
        { customer: { primaryEngineerId: user.id } },
        { customer: { engineers: { some: { id: user.id } } } },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function demoLoanAccessWhere(
  user?: RequestUser,
): Prisma.DemoLoanWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return { customer: customerTerritoryWhere(user) };
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { engineerId: user.id },
        { assignments: { some: { engineerId: user.id } } },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function deviceServiceTicketAccessWhere(
  user?: RequestUser,
): Prisma.DeviceServiceTicketWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return {
      OR: [
        { customer: customerTerritoryWhere(user) },
        { machine: { customer: customerTerritoryWhere(user) } },
        {
          AND: [
            { customerId: null },
            { OR: [{ machineId: null }, { machine: { customerId: null } }] },
            {
              OR: [
                { engineer: { regionId: user.regionId } },
                { createdBy: { regionId: user.regionId } },
              ],
            },
          ],
        },
      ],
    };
  }

  if (isEngineer(user)) {
    return {
      OR: [
        { engineerId: user.id },
        { createdById: user.id },
        { customer: { primaryEngineerId: user.id } },
        { customer: { engineers: { some: { id: user.id } } } },
        { machine: { customer: { primaryEngineerId: user.id } } },
        { machine: { customer: { engineers: { some: { id: user.id } } } } },
      ],
    };
  }

  return { id: '__no_access__' };
}

export function inventoryMovementAccessWhere(
  user?: RequestUser,
): Prisma.MachineInventoryMovementWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return {
      OR: [
        { customer: customerTerritoryWhere(user) },
        { machine: { customer: customerTerritoryWhere(user) } },
        {
          AND: [
            { customerId: null },
            { machine: { customerId: null } },
            { createdBy: { regionId: user.regionId } },
          ],
        },
      ],
    };
  }

  if (isEngineer(user)) {
    return {
      OR: [{ createdById: user.id }, { machine: machineAccessWhere(user) }],
    };
  }

  return { id: '__no_access__' };
}

export function userAccessWhere(user?: RequestUser): Prisma.UserWhereInput {
  if (!user) {
    return {};
  }

  if (isAdmin(user) || isManager(user)) {
    return { regionId: user.regionId };
  }

  if (isEngineer(user)) {
    return { id: user.id };
  }

  return { id: '__no_access__' };
}
