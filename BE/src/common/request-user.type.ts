export type RequestUser = {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
  regionId: string;
  regionCode?: string | null;
  expertiseGroup?: string | null;
  expertiseGroups?: string[];
};
