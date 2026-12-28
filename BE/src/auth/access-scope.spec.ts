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

describe('branch customer territory', () => {
  const admin: RequestUser = {
    id: 'admin',
    email: 'admin@example.test',
    roleId: 'role-admin',
    roleName: 'admin',
    regionId: 'legacy-id',
    regionCode: 'HN',
  };

  it.each(['HN', 'HCM'])(
    'uses the current province assignment for %s',
    (code) => {
      const scope = customerAccessWhere({
        ...admin,
        regionCode: code.toLowerCase(),
      });
      expect(scope).toEqual({
        OR: [
          { provinceRef: { is: { branch: { is: { code } } } } },
          {
            provinceId: null,
            OR: [
              { regionId: admin.regionId },
              {
                AND: [
                  { regionId: null },
                  { importReviewRegionId: admin.regionId },
                ],
              },
            ],
          },
        ],
      });
    },
  );

  it.each(['manager', 'engineer'])('preserves %s access', (roleName) => {
    expect(customerAccessWhere({ ...admin, roleName })).toEqual(
      customerAccessWhere({ ...admin, roleName, regionCode: null }),
    );
  });
});
