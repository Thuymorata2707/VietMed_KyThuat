import { MachinesService } from './machines.service';
import { machineAccessWhere } from '../auth/access-scope';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuditLogsService } from '../audit-logs/audit-logs.service';

it.each(['admin', 'engineer'])(
  'counts catalog machines in the %s scope',
  async (roleName) => {
    const user = {
      id: 'u',
      email: 'u@example.test',
      roleId: 'r',
      roleName,
      regionId: 'hn',
      regionCode: 'HN',
    };
    const groupBy = jest.fn().mockResolvedValue([
      { machineModelId: 'a', inventoryStatus: 'IN_STOCK', _count: { _all: 3 } },
      {
        machineModelId: 'a',
        inventoryStatus: 'INSTALLED',
        _count: { _all: 5 },
      },
    ]);
    const prisma = {
      machine: { groupBy },
      machineModel: {
        findMany: async () => [{ id: 'a', businessLineId: 'l' }, { id: 'b' }],
      },
      productIndustry: { findMany: async () => [] },
      businessLine: { findMany: async () => [{ id: 'l' }] },
    };
    const result = await new MachinesService(
      prisma as unknown as PrismaService,
      {} as AuditLogsService,
    ).getCatalogOverview(user);
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [{ machineModelId: { not: null } }, machineAccessWhere(user)],
        },
      }),
    );
    expect(result.stockByModel).toEqual({
      a: { total: 8, inStock: 3 },
      b: { total: 0, inStock: 0 },
    });
    expect(result.models[0].businessLine?.id).toBe('l');
  },
);
