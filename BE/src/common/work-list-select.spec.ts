import {
  installationListSelect,
  maintenanceListSelect,
  repairListSelect,
} from './work-list-select';
import { UsersService } from '../users/users.service';
import { MachinesService } from '../machines/machines.service';

const actor = {
  id: 'a',
  email: 'a@example.invalid',
  roleId: 'r',
  roleName: 'admin',
  regionId: 'north',
};

describe('work list performance', () => {
  it.each([repairListSelect, maintenanceListSelect, installationListSelect])(
    'keeps co-assignees and avoids loading unrelated records for dispatch (%#)',
    (select) => {
      const row = select('dispatch');
      expect(row.assignments.select.engineer.select).toEqual({
        id: true,
        email: true,
        fullName: true,
      });
      expect(row.machine.select.businessLine).toBe(false);
      expect(row.machine.select.customer.select.name).toBe(true);
      expect(row).not.toHaveProperty('usedParts');
      expect(select('board').machine.select.businessLine).toBeTruthy();
    },
  );

  it('keeps the region and active filters in the lightweight picker', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const users = new UsersService(
      { user: { findMany } } as never,
      {} as never,
    );
    await users.technicalOptions(actor);
    expect(findMany.mock.calls[0][0]).toMatchObject({
      where: {
        status: 'ACTIVE',
        AND: [{ regionId: 'north' }, { OR: expect.any(Array) }],
      },
    });
    expect(findMany.mock.calls[0][0].select).toEqual({
      id: true,
      email: true,
      fullName: true,
    });
    await users.technicalOptions({ ...actor, roleName: 'engineer' });
    expect(findMany.mock.calls[1][0].where.AND[0]).toEqual({ id: actor.id });
  });

  it('counts pending machines with the same scope without fetching a machine', async () => {
    const count = jest.fn().mockResolvedValue(17);
    const machines = new MachinesService(
      { machine: { count } } as never,
      {} as never,
    );
    const result = await machines.findAll(
      { countOnly: '1', dataStatus: 'PENDING_REVIEW', limit: 1 },
      actor,
    );
    expect(result.data).toEqual([]);
    expect(result.meta.total).toBe(17);
    expect(JSON.stringify(count.mock.calls[0][0].where)).toContain(
      'PENDING_REVIEW',
    );
  });
});
