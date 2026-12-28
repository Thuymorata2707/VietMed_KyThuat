import { ReportsService } from './reports.service';

describe('ReportsService report aggregates', () => {
  const service = new ReportsService({} as never);

  it('returns scoped ticket counts without loading ticket rows', async () => {
    const prisma = {
      repair: { count: jest.fn().mockResolvedValue(2) },
      maintenance: { count: jest.fn().mockResolvedValue(3) },
      machineInstallation: { count: jest.fn().mockResolvedValue(5) },
      demoLoan: { count: jest.fn().mockResolvedValue(7) },
      deviceServiceTicket: { count: jest.fn().mockResolvedValue(11) },
    };
    const reports = new ReportsService(prisma as never);
    const user = {
      id: 'admin-1',
      email: 'admin@example.com',
      roleId: 'role-admin',
      roleName: 'admin',
      regionId: 'region-1',
      expertiseGroup: null,
      expertiseGroups: [],
    };

    await expect(reports.getServiceTicketOverview(user)).resolves.toEqual({
      repairs: 2,
      maintenance: 3,
      installations: 5,
      demo: 7,
      'device-service': 11,
    });
    expect(prisma.repair.count).toHaveBeenCalledTimes(1);
    expect(prisma.maintenance.count).toHaveBeenCalledTimes(1);
    expect(prisma.machineInstallation.count).toHaveBeenCalledTimes(1);
    expect(prisma.demoLoan.count).toHaveBeenCalledTimes(1);
    expect(prisma.deviceServiceTicket.count).toHaveBeenCalledTimes(1);
    expect(prisma.demoLoan.count).toHaveBeenCalledWith({
      where: { customer: { regionId: user.regionId } },
    });
    for (const model of [prisma.repair, prisma.maintenance, prisma.machineInstallation, prisma.deviceServiceTicket]) {
      expect(model.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ OR: expect.any(Array) }),
      });
    }
  });

  it('does not count missing installation relations as real entities', () => {
    const rows = [
      {
        id: 'i-1',
        installedAt: new Date('2026-09-01T00:00:00Z'),
        customerId: null,
        machineId: null,
        installedById: null,
        customer: { province: null },
      },
      {
        id: 'i-2',
        installedAt: new Date('2026-09-02T00:00:00Z'),
        customerId: 'c-1',
        machineId: 'm-1',
        installedById: 'u-1',
        customer: { province: 'Hà Nội' },
      },
    ];

    const grouped = (service as any).groupInstallations(
      rows,
      () => ({ id: 'all', label: 'Tất cả' }),
    );

    expect(grouped[0]).toMatchObject({
      count: 2,
      customers: 1,
      machines: 1,
      engineers: 1,
      provinces: 1,
    });
  });

  it('keeps unlinked work in an explicit non-machine bucket', () => {
    const rows = [
      { id: 'r-1', kind: 'repair', date: new Date(), machineId: null, serialNumber: '-', machineCode: '-', customerId: null, customer: 'Chưa có khách hàng', province: 'Chưa có tỉnh' },
      { id: 'r-2', kind: 'repair', date: new Date(), machineId: null, serialNumber: '-', machineCode: '-', customerId: null, customer: 'Chưa có khách hàng', province: 'Chưa có tỉnh' },
    ];

    const groups = (service as any).buildTechnicalMachineGroups(rows);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      id: '__no_machine__',
      machineCode: 'Chưa có máy liên kết',
      total: 2,
    });
  });

  it('counts a work row once when it has multiple model aliases', () => {
    const rows = [
      {
        id: 'installation-1',
        kind: 'installation',
        machineModelId: 'model-1',
        model: 'Canonical model',
        modelVariants: [
          { id: 'model-1', label: 'Canonical model' },
          { id: null, label: 'Imported alias' },
        ],
      },
    ];

    const groups = (service as any).groupTechnicalRows(
      rows,
      (row: { machineModelId?: string; model?: string }) =>
        row.machineModelId || row.model || 'unknown-model',
      (row: { model?: string }) => row.model || 'Chưa có model',
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: 'model-1', total: 1, installation: 1 });
  });

  it('classifies device receive/return tickets separately from repairs', () => {
    const row = (service as any).deviceServiceTicketToWorkRow({
      id: 'ds-1',
      code: 'DS-001',
      status: 'RECEIVED',
      receivedAt: new Date('2026-09-01T00:00:00Z'),
      customer: null,
      machine: null,
      engineer: null,
    });

    expect(row.kind).toBe('deviceService');
  });
});

describe('Technical report date and participant filters', () => {
  it('filters returned demos by return date and includes collaborating engineers once', async () => {
    const empty = { findMany: async () => [] };
    const engineer = { id: 'a', fullName: 'A' };
    const demoLoan = { findMany: jest.fn().mockResolvedValue([{
      id: 'demo', status: 'RETURNED', engineer, engineerId: 'a',
      plannedHandoverAt: new Date('2026-11-20'), returnedAt: new Date('2026-12-02'),
      assignments: [{ engineer }, { engineer: { id: 'b', fullName: 'B' } }],
    }]) };
    const service = new ReportsService({
      repair: empty, maintenance: empty, user: empty, applicationSupportCase: empty,
      deviceServiceTicket: empty, machineInstallation: empty, demoLoan,
    } as never);
    const result = await service.getTechnicalReport(
      { id: 'admin', roleName: 'admin', regionId: 'r' } as never,
      { from: '2026-12-01', to: '2026-12-31', engineerId: 'b', basis: 'completed' },
    );
    expect(demoLoan.findMany.mock.calls[0][0].where.AND).toEqual(expect.arrayContaining([
      { status: 'RETURNED', returnedAt: expect.any(Object) },
      { OR: [{ engineerId: 'b' }, { assignments: { some: { engineerId: 'b' } } }] },
    ]));
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].date).toEqual(new Date('2026-12-02'));
    expect(result.byEngineer.map((row) => row.id).sort()).toEqual(['a', 'b']);
  });
});

describe('Technical report scopes', () => {
  it.each([
    ['statistics', ['machineInstallation', 'maintenance', 'repair']],
    ['extra', ['applicationSupportCase', 'deviceServiceTicket']],
    ['maintenance', ['maintenance']],
    ['core', ['demoLoan', 'machineInstallation', 'maintenance', 'repair']],
  ] as const)('queries only the selected sources for %s', async (scope, expected) => {
    const calls: string[] = [];
    const models = ['demoLoan', 'machineInstallation', 'maintenance', 'repair', 'applicationSupportCase', 'deviceServiceTicket'];
    const service = new ReportsService({
      ...Object.fromEntries(models.map((model) => [model, {
        findMany: async () => { calls.push(model); return []; },
      }])),
      user: { findMany: async () => [] },
    } as never);
    await service.getTechnicalReport({ id: 'admin', roleName: 'admin' } as never, {
      from: '2026-12-01', to: '2026-12-31', scope,
    });
    expect(calls.sort()).toEqual(expected);
  });
});

it('uses installation category from the imported machine and retains repair evidence for statistics', async () => {
  const empty = { findMany: async () => [] };
  const date = new Date('2026-12-01');
  const service = new ReportsService({
    user: empty, maintenance: empty,
    machineInstallation: { findMany: async () => [{
      id: 'i', code: 'I1', installedAt: date, status: 'INSTALLED',
      machine: { productCategory: 'X_RAY', machineModel: { productCategory: 'OTHER' } },
      customer: { dealer: { id: 'd', name: 'Đại lý' } },
      legacySourceSheet: 'Máy', legacySourceRow: 10, handoverInstallerName: 'A và B',
    }] },
    repair: { findMany: async () => [{
      id: 'r', code: 'R1', reportedAt: date, status: 'COMPLETED',
      conditionAssessment: 'Lỗi nguồn', totalRepairCost: '1.500.000', description: 'Hỏng pin',
    }] },
  } as never);
  const result = await service.getTechnicalReport({ id: 'admin', roleName: 'admin' } as never, {
    scope: 'statistics', from: '2026-12-01', to: '2026-12-31',
  });
  expect(result.rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ productCategory: 'X_RAY', source: 'Máy · dòng 10', installerName: 'A và B', dealer: { id: 'd', name: 'Đại lý' } }),
    expect.objectContaining({ repairCost: '1.500.000', condition: 'Lỗi nguồn', faultDescription: 'Hỏng pin' }),
  ]));
});

describe('Technical report response sizes', () => {
  const user = { id: 'admin', roleName: 'admin' } as never;
  const query = { scope: 'repair', from: '2026-12-01', to: '2026-12-31' };

  it('keeps ticket data and grouping while skipping unused details for web clients', async () => {
    const engineers = jest.fn().mockResolvedValue([{ id: 'a', fullName: 'An' }]);
    const service = new ReportsService({
      user: { findMany: engineers },
      repair: { findMany: async () => [{
        id: 'r', code: 'R1', reportedAt: new Date('2026-12-02'), status: 'COMPLETED',
        engineerId: 'a', engineer: { id: 'a', fullName: 'An' },
        customerId: 'c', customer: { name: 'Bệnh viện A', province: 'Hà Nội' },
        machineId: 'm', machine: { machineModelId: 'model', modelName: 'X' },
      }] },
    } as never);
    const full = await service.getTechnicalReport(user, query);
    expect(full.engineerDetails).toHaveLength(1);
    expect(full.byProvince).toHaveLength(1);
    const workspace = await service.getTechnicalReport(user, { ...query, view: 'workspace' });
    expect(workspace).toEqual({
      ...full, engineerDetails: [], byProvince: [],
      filters: { ...full.filters, customers: [], models: [] },
    });
    const filtered = await service.getTechnicalReport(user, {
      ...query, view: 'workspace', customerId: 'c', machineModelId: 'model',
    });
    expect(filtered.filters).toEqual(full.filters);
    engineers.mockClear();
    const register = await service.getTechnicalReport(user, { ...query, view: 'register' });
    expect(register.rows).toEqual(full.rows);
    expect(register.summary).toEqual(full.summary);
    expect(register.byMachine).toEqual([]);
    expect(register.byEngineer).toEqual([]);
    expect(engineers).not.toHaveBeenCalled();
  });
});

it('counts installed machines independently of tickets within customer and machine access', async () => {
  const findMany = jest.fn().mockResolvedValue([
    { id: 'a', name: 'PK A', _count: { machines: 3 }, phone: '123', primaryEngineer: null },
  ]);
  const service = new ReportsService({ customer: { findMany } } as never);
  const user = { id: 'e', roleName: 'engineer' } as never;
  expect(await service.customerFleet(user, 'a', 'Hà Nội', 'M')).toEqual([
    expect.objectContaining({ id: 'a', installed: 3, phone: '123' }),
  ]);
  const { where, select } = findMany.mock.calls[0][0];
  expect(where.AND[0].OR).toContainEqual({ primaryEngineerId: 'e' });
  expect(where.AND).toContainEqual({ province: 'Hà Nội' });
  const filters = select._count.select.machines.where.AND;
  expect(filters[0].OR).toContainEqual({ installedById: 'e' });
  expect(filters[1]).toEqual({ inventoryStatus: 'INSTALLED', status: { not: 'INACTIVE' } });
  expect(filters[2].OR).toContainEqual({ machineModelId: 'M' });
});
