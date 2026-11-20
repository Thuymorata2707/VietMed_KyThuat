import { RequestUser } from '../common/request-user.type';
import { customerAccessWhere } from './access-scope';

describe('customerAccessWhere', () => {
  it('keeps legacy unscoped customers visible when branch tickets or assets are assigned to the branch', () => {
    const admin: RequestUser = {
      id: 'admin-1',
      email: 'admin@example.test',
      roleId: 'role-admin',
      roleName: 'admin',
      regionId: 'region-1',
    };

    expect(customerAccessWhere(admin)).toEqual({
      OR: [
        { importReviewRegionId: 'region-1' },
        { regionId: 'region-1' },
        {
          regionId: null,
          OR: [
            { machines: { some: expect.any(Object) } },
            { machineInstallations: { some: expect.any(Object) } },
            { repairs: { some: { engineer: { regionId: 'region-1' } } } },
            { maintenances: { some: { engineer: { regionId: 'region-1' } } } },
          ],
        },
      ],
    });
  });
});
