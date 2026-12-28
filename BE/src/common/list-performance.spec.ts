import { customerAccessWhere, machineAccessWhere } from '../auth/access-scope';
import { CustomersService } from '../customers/customers.service';
import { MachinesService } from '../machines/machines.service';

const user = {
  id: 'u', email: 'a@example.test', roleId: 'r', roleName: 'engineer',
  regionId: 'hn', regionCode: 'HN',
};

it('uses the same access predicates for lightweight pickers as for lists', async () => {
  const customer = { findMany: jest.fn() };
  const machine = { findMany: jest.fn() };
  const prisma = { customer, machine };
  await new CustomersService(prisma as never, {} as never).getOptions(user);
  await new MachinesService(prisma as never, {} as never).getOptions(user);
  expect(customer.findMany.mock.calls[0][0].where).toEqual({ AND: [{}, customerAccessWhere(user)] });
  expect(machine.findMany.mock.calls[0][0].where).toEqual({ AND: [{}, machineAccessWhere(user)] });
  expect(customer.findMany.mock.calls[0][0].select).not.toHaveProperty('machines');
  expect(machine.findMany.mock.calls[0][0].select).not.toHaveProperty('imageUrl');
});

it('combines machine statuses without double counting returned machines', async () => {
  const groupBy = jest.fn().mockResolvedValue([
    { inventoryStatus: 'RETURNED', status: 'REPAIRING', _count: { _all: 2 } },
    { inventoryStatus: 'RETURNED', status: 'ACTIVE', _count: { _all: 4 } },
    { inventoryStatus: 'INSTALLED', status: 'REPAIRING', _count: { _all: 3 } },
  ]);
  const service = new MachinesService({ machine: { groupBy } } as never, {} as never);
  expect(await service.getInventorySummary(user)).toEqual({
    total: 9, returnedRepairing: 2, byInventoryStatus: { RETURNED: 6, INSTALLED: 3 },
  });
});
