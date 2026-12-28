import { DashboardService } from './dashboard.service';

describe('DashboardService.getSummary', () => {
  it('derives dashboard status totals from grouped queries', async () => {
    const count = jest.fn().mockResolvedValue(1);
    const groupByFor = (values: Record<string, string>) =>
      jest.fn(({ by }: { by: string[] }) => {
        return Promise.resolve([{
          ...Object.fromEntries(by.map((field) => [field, values[field] ?? 'ACTIVE'])),
          _count: { _all: 1, machineId: values.status === 'PENDING' ? 0 : 1 },
        }]);
      });
    const prisma = {
      customer: {
        count,
        groupBy: groupByFor({ customerType: 'OTHER' }),
      },
      businessLine: { count, groupBy: groupByFor({}) },
      machineInventoryMovement: { count },
      machine: {
        count,
        groupBy: groupByFor({
          inventoryStatus: 'RETURNED',
          productCategory: 'OTHER',
          dataStatus: 'PENDING_REVIEW',
        }),
      },
      user: { count },
      repair: { count, groupBy: groupByFor({ status: 'PENDING' }) },
      maintenance: { count, groupBy: groupByFor({ status: 'SCHEDULED' }) },
      machineInstallation: { count },
      demoLoan: { count },
      deviceServiceTicket: { count },
    };
    const service = new DashboardService(prisma as never);

    const summary = await service.getSummary();
    expect(
      prisma.machine.groupBy.mock.calls.some(
        ([query]) => query.by.includes('inventoryStatus'),
      ),
    ).toBe(true);
    expect(summary.returnedMachines).toBe(
      summary.machineInventoryStatusCounts.RETURNED,
    );
    expect(summary.openInstallations).toBe(1);
    expect(summary.openDemoLoans).toBe(1);
    expect(summary.openDeviceServiceTickets).toBe(1);
    expect(summary.openMaintenances).toBe(1);
    expect(summary.openTicketsWithoutMachine).toBe(1);
    expect(prisma.repair.groupBy).toHaveBeenCalledTimes(1);
    expect(prisma.maintenance.groupBy).toHaveBeenCalledTimes(1);
    expect(summary.unverifiedMachines).toBe(1);
    expect(summary.pendingReviewMachines).toBe(1);
    expect(
      prisma.machine.groupBy.mock.calls.some(
        ([query]) => query.by.includes('dataStatus'),
      ),
    ).toBe(true);
    expect(prisma.machineInstallation.count).toHaveBeenCalledWith({
      where: { AND: [{}, { status: 'PENDING' }] },
    });
    expect(prisma.demoLoan.count).toHaveBeenCalledWith({
      where: {
        AND: [{}, { status: { in: ['PLANNED', 'HANDED_OVER', 'OVERDUE'] } }],
      },
    });
  });
});

describe('DashboardService technical statistics', () => {
  it('omits industry joins only for the compact workload chart', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new DashboardService({
      user: { findMany }, repair: { findMany }, maintenance: { findMany },
      machineInstallation: { findMany }, demoLoan: { findMany },
    } as never);
    const user = { id: 'admin', roleName: 'admin' } as never;
    const query = { compact: '1', from: '2026-12-01', to: '2026-12-31' };
    const result = await service.getTechnicalStatistics(user, { ...query, view: 'workload' });
    expect(result.byIndustry).toEqual([]);
    const selections = () => findMany.mock.calls.map(([args]) => args.select);
    expect(selections().filter((select) => select.machine?.select?.businessLine === false)).toHaveLength(3);
    expect(selections()).toContainEqual(expect.objectContaining({
      machine: false, plannedMachineModel: false, businessLine: false,
    }));
    findMany.mockClear();
    await service.getTechnicalStatistics(user, query);
    expect(selections().filter((select) => select.machine?.select?.businessLine)).toHaveLength(4);
  });

  it('counts overdue work for every participant and excludes cancellations from completion rates', async () => {
    const engineers = ['a', 'b'].map((id) => ({ id, fullName: id, email: id }));
    const task = {
      scheduledDate: new Date('2020-01-01T00:00:00Z'),
      engineerId: 'a',
      assignments: [{ engineerId: 'a' }, { engineerId: 'b' }],
    };
    const prisma = {
      user: { findMany: async () => engineers },
      maintenance: { findMany: async () =>
        ['SCHEDULED', 'COMPLETED', 'CANCELLED'].map((status) => ({ ...task, status })) },
    };
    const service = new DashboardService(prisma as never);
    const result = await service.getTechnicalStatistics(
      { id: 'admin', roleName: 'admin', regionId: 'r' } as never,
      { from: '2020-01-01', to: '2020-01-31', workType: 'maintenance', compact: '1' },
    );
    expect(result.summary).toMatchObject({ total: 3, overdue: 1, completionRate: 50, cancelled: 1 });
    expect(result.byEngineer).toHaveLength(2);
    for (const engineer of result.byEngineer) {
      expect(engineer).toMatchObject({ total: 3, overdue: 1, completionRate: 50 });
    }
  });
});
