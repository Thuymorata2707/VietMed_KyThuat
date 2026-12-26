import { RequestUser } from '../common/request-user.type';
import { customerAccessWhere } from './access-scope';

describe('customerAccessWhere', () => {
  it('limits branch access to its own customers and its unassigned import queue', () => {
    const admin: RequestUser = {
      id: 'admin-1',
      email: 'admin@example.test',
      roleId: 'role-admin',
      roleName: 'admin',
      regionId: 'region-1',
    };

    expect(customerAccessWhere(admin)).toEqual({
      OR: [
        { regionId: 'region-1' },
        { AND: [{ regionId: null }, { importReviewRegionId: 'region-1' }] },
      ],
    });
  });
});
