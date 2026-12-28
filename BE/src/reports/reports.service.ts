import { BadRequestException, Injectable } from '@nestjs/common';
import { ApplicationSupportWorkType, Prisma } from '@prisma/client';
import {
  customerTerritoryWhere,
  customerAccessWhere,
  machineAccessWhere,
  demoLoanAccessWhere,
  deviceServiceTicketAccessWhere,
  installationAccessWhere,
  maintenanceAccessWhere,
  repairAccessWhere,
} from '../auth/access-scope';
import { RequestUser } from '../common/request-user.type';
import { startOfVietnamDay } from '../common/date-only';
import { PrismaService } from '../prisma/prisma.service';

type InstallationGroupRow = {
  id: string;
  label: string;
  count: number;
  customers: number;
  machines: number;
  engineers: number;
  provinces: number;
  lastInstalledAt: Date | null;
};

type InstallationDetailRow = {
  id: string;
  code: string;
  status: string;
  reviewStatus: string;
  installedAt: Date;
  engineerId: string | null;
  engineer: string;
  customerId: string | null;
  customer: string;
  province: string;
  region: string;
  machineId: string | null;
  machineModelId: string | null;
  model: string;
  machineCode: string;
  serialNumber: string;
};

type EngineerFilterOption = {
  id: string;
  email: string;
  fullName: string | null;
  region: {
    id: string;
    name: string;
  } | null;
  engineerProfile: {
    expertiseGroup: string | null;
    photoUrl: string | null;
  } | null;
};

type WorkReportRow = {
  id: string;
  code: string;
  kind:
    | 'installation'
    | 'repair'
    | 'maintenance'
    | 'demo'
    | 'deviceService'
    | 'applicationSupport';
  title: string;
  status: string;
  date: Date;
  activityDate?: Date;
  scheduledDate?: Date | null;
  reviewStatus?: string | null;
  completedAt: Date | null;
  engineerId: string | null;
  engineer: string;
  engineers?: Array<{ id: string; name: string }>;
  customerId: string | null;
  customer: string;
  province: string;
  machineId: string | null;
  machineModelId: string | null;
  model: string;
  productCategory?: string;
  installerName?: string | null;
  dealer?: { id: string; name: string } | null;
  condition?: string | null;
  faultDescription?: string | null;
  repairCost?: string | null;
  source?: string;
  modelVariants?: Array<{ id: string | null; label: string }>;
  machineCode: string;
  serialNumber: string;
  note: string | null;
};

type TechnicalReportGroupRow = {
  id: string;
  label: string;
  total: number;
  installation: number;
  repair: number;
  maintenance: number;
  demo: number;
  deviceService: number;
  applicationSupport: number;
  customers: number;
  machines: number;
  lastWorkedAt: Date | null;
};

type TechnicalEngineerCustomerRow = TechnicalReportGroupRow & {
  province: string;
  latestWork: WorkReportRow | null;
};

type TechnicalEngineerDetailRow = TechnicalReportGroupRow & {
  customersList: TechnicalEngineerCustomerRow[];
  recentWorks: WorkReportRow[];
};

type TechnicalMachineGroupRow = {
  id: string;
  machineCode: string;
  serialNumber: string;
  model: string;
  customer: string;
  customerId: string | null;
  province: string;
  total: number;
  installation: number;
  repair: number;
  maintenance: number;
  demo: number;
  deviceService: number;
  applicationSupport: number;
  lastWorkedAt: Date | null;
};

type MutableGroup = {
  id: string;
  label: string;
  count: number;
  customers: Set<string>;
  machines: Set<string>;
  engineers: Set<string>;
  provinces: Set<string>;
  lastInstalledAt: Date | null;
};

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async searchTechnicalEntities(user: RequestUser, rawSearch: string) {
    const search = rawSearch.trim().slice(0, 80);
    if (search.length < 2) return { customers: [], models: [] };
    const normalized = search.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
    const searchTerms = [...new Set([
      search,
      ...(normalized.startsWith('xcu') ? ['X-CUBE'] : []),
      ...(normalized.startsWith('xcube') ? ['X-CUBE'] : []),
    ])];
    const modelSearch = searchTerms.flatMap((term) => [
      { code: { contains: term } },
      { name: { contains: term } },
      { displayName: { contains: term } },
      { manufacturer: { contains: term } },
    ]);

    const models = await this.prisma.machineModel.findMany({
      where: { OR: modelSearch },
      select: {
        id: true,
        code: true,
        name: true,
        displayName: true,
        manufacturer: true,
      },
      orderBy: [{ name: 'asc' }, { code: 'asc' }],
      take: 10,
    });

    const [directCustomers, modelCustomers] = await Promise.all([
      this.prisma.customer.findMany({
        where: {
          AND: [
            customerAccessWhere(user),
            {
              OR: [
                { name: { contains: search } },
                { shortName: { contains: search } },
                { customerCode: { contains: search } },
                { hospitalName: { contains: search } },
              ],
            },
          ],
        },
        select: {
          id: true,
          name: true,
          shortName: true,
          customerCode: true,
          province: true,
          _count: { select: { machines: true } },
        },
        orderBy: { name: 'asc' },
        take: 8,
      }),
      models.length
        ? this.prisma.customer.findMany({
            where: {
              AND: [
                customerAccessWhere(user),
                {
                  machines: {
                    some: {
                      OR: [
                        { machineModelId: { in: models.map((model) => model.id) } },
                        ...searchTerms.map((term) => ({ modelName: { contains: term } })),
                        ...searchTerms.map((term) => ({ machineModel: { is: { code: { contains: term } } } })),
                        ...searchTerms.map((term) => ({ machineModel: { is: { name: { contains: term } } } })),
                        ...searchTerms.map((term) => ({ machineModel: { is: { displayName: { contains: term } } } })),
                      ],
                    },
                  },
                },
              ],
            },
            select: {
              id: true,
              name: true,
              shortName: true,
              customerCode: true,
              province: true,
              machines: {
                where: {
                  OR: [
                    { machineModelId: { in: models.map((model) => model.id) } },
                    ...searchTerms.map((term) => ({ modelName: { contains: term } })),
                    ...searchTerms.map((term) => ({ machineModel: { is: { code: { contains: term } } } })),
                    ...searchTerms.map((term) => ({ machineModel: { is: { name: { contains: term } } } })),
                    ...searchTerms.map((term) => ({ machineModel: { is: { displayName: { contains: term } } } })),
                  ],
                },
                select: { id: true, machineModelId: true, modelName: true, machineModel: { select: { name: true, displayName: true, code: true } } },
                take: 1,
              },
              _count: { select: { machines: true } },
            },
            orderBy: { name: 'asc' },
            take: 8,
          })
        : Promise.resolve([]),
    ]);

    const customers = new Map<string, {
      id: string;
      name: string;
      shortName: string | null;
      customerCode: string | null;
      province: string | null;
      _count: { machines: number };
      matchedModel?: string;
    }>();
    for (const customer of modelCustomers) {
      const linkedMachine = customer.machines[0];
      const matchedModel = models.find((model) => model.id === linkedMachine?.machineModelId);
      customers.set(customer.id, {
        ...customer,
        matchedModel: matchedModel?.displayName || matchedModel?.name || linkedMachine?.machineModel?.displayName || linkedMachine?.machineModel?.name || linkedMachine?.machineModel?.code || linkedMachine?.modelName || search,
      });
    }
    for (const customer of directCustomers) {
      if (!customers.has(customer.id)) customers.set(customer.id, customer);
    }

    return {
      models: models.slice(0, 6).map((model) => ({
        id: model.id,
        label: model.displayName || model.name,
        detail: [model.code, model.manufacturer].filter(Boolean).join(' · '),
      })),
      customers: [...customers.values()].slice(0, 8).map((customer) => ({
        id: customer.id,
        label: customer.shortName || customer.name,
        detail: [customer.customerCode, customer.province, customer.matchedModel ? `Đang sử dụng ${customer.matchedModel}` : `${customer._count.machines} thiết bị`]
          .filter(Boolean)
          .join(' · '),
      })),
    };
  }

  async getServiceTicketOverview(user: RequestUser) {
    const [repairs, maintenances, installations, demos, deviceServices] =
      await Promise.all([
        this.prisma.repair.count({ where: repairAccessWhere(user) }),
        this.prisma.maintenance.count({ where: maintenanceAccessWhere(user) }),
        this.prisma.machineInstallation.count({
          where: installationAccessWhere(user),
        }),
        this.prisma.demoLoan.count({ where: demoLoanAccessWhere(user) }),
        this.prisma.deviceServiceTicket.count({
          where: deviceServiceTicketAccessWhere(user),
        }),
      ]);

    return {
      repairs,
      maintenance: maintenances,
      installations,
      demo: demos,
      'device-service': deviceServices,
    };
  }

  async customerFleet(
    user: RequestUser,
    customerId?: string,
    province?: string,
    model?: string,
  ) {
    const machines: Prisma.MachineWhereInput = {
      AND: [
        machineAccessWhere(user),
        { inventoryStatus: 'INSTALLED', status: { not: 'INACTIVE' } },
        ...(model ? [{ OR: [
          { machineModelId: model }, { modelName: model },
          { machineModel: { is: { OR: [{ code: model }, { name: model }, { displayName: model }] } } },
        ] }] : []),
      ],
    };
    const customers = await this.prisma.customer.findMany({
      where: {
        AND: [
          customerAccessWhere(user),
          ...(customerId ? [{ OR: [{ id: customerId }, { name: customerId }, { shortName: customerId }] }] : []),
          ...(province ? [{ province }] : []),
        ],
      },
      select: {
        id: true, name: true, province: true, contactPerson: true,
        contactPhone: true, phone: true,
        primaryEngineer: { select: { fullName: true } },
        _count: { select: { machines: { where: machines } } },
      },
    });
    return customers.map(({ _count, primaryEngineer, contactPhone, phone, ...item }) => ({
      ...item, installed: _count.machines, engineer: primaryEngineer?.fullName,
      phone: contactPhone || phone,
    }));
  }

  async getTechnicalReport(
    user: RequestUser,
    query: Record<string, string | undefined> = {},
  ) {
    const period = this.resolvePeriod(query);
    const byCompletion = query.basis === 'completed';
    const core: WorkReportRow['kind'][] = ['installation', 'repair', 'maintenance', 'demo'];
    const extra: WorkReportRow['kind'][] = ['deviceService', 'applicationSupport'];
    const scope = query.scope;
    const register = query.view === 'register';
    const care = query.view === 'customers';
    const workspace = query.view === 'workspace' || care;
    const includes = (kind: WorkReportRow['kind']) => {
      if (scope === 'statistics') return kind === 'repair' || kind === 'maintenance' || kind === 'installation';
      if (scope === 'core') return core.includes(kind);
      if (scope === 'extra') return extra.includes(kind);
      return !scope || scope === 'all' || scope === kind;
    };
    const range = { gte: period.start, lt: period.end };
    const engineerId = query.engineerId?.trim();
    const customerId = query.customerId?.trim();
    const machineModelId = query.machineModelId?.trim();
    const province = query.province?.trim();
    const customerKey = customerId ? decodeURIComponent(customerId) : undefined;
    const modelKey = machineModelId ? decodeURIComponent(machineModelId) : undefined;
    const customerFilter = customerKey
      ? {
          OR: [
            { customerId: customerKey },
            { customer: { is: { name: { equals: customerKey } } } },
            { customer: { is: { shortName: { equals: customerKey } } } },
          ],
        }
      : {};
    const provinceFilter = province
      ? { customer: { is: { province: { equals: province } } } }
      : {};
    const machineModelFilter = modelKey
      ? {
          machine: {
            is: {
              OR: [
                { machineModelId: modelKey },
                { modelName: { equals: modelKey } },
                {
                  machineModel: {
                    is: {
                      OR: [
                        { id: modelKey },
                        { name: { equals: modelKey } },
                        { displayName: { equals: modelKey } },
                        { code: { equals: modelKey } },
                      ],
                    },
                  },
                },
              ],
            },
          },
        }
      : {};
    const modelRelationFilter = modelKey
      ? {
          OR: [{ modelName: { equals: modelKey } }, machineModelFilter],
        }
      : {};
    const supportModelFilter = modelKey
      ? {
          OR: [
            { machineModelId: modelKey },
            {
              machineModel: {
                is: {
                  OR: [
                    { id: modelKey },
                    { name: { equals: modelKey } },
                    { displayName: { equals: modelKey } },
                    { code: { equals: modelKey } },
                  ],
                },
              },
            },
            machineModelFilter,
          ],
        }
      : {};

    const [
      installations,
      repairs,
      deviceServiceTickets,
      maintenances,
      demos,
      supportCases,
      engineers,
    ] = await Promise.all([
      !includes('installation') ? [] : this.prisma.machineInstallation.findMany({
        where: {
          AND: [
            installationAccessWhere(user),
            byCompletion ? { status: 'INSTALLED', OR: [{ completedAt: range }, { completedAt: null, installedAt: range }] } : { installedAt: range },
            engineerId
              ? {
                  OR: [
                    { installedById: engineerId },
                    { assignments: { some: { engineerId } } },
                  ],
                }
              : {},
            customerFilter,
            provinceFilter,
            modelKey
              ? {
                  OR: [
                    { plannedMachineModelId: modelKey },
                    { plannedModelName: { equals: modelKey } },
                    { installedDeviceItems: { array_contains: { model: modelKey } } },
                    { installedDeviceItems: { array_contains: { itemName: modelKey } } },
                    {
                      machine: {
                        is: {
                          OR: [
                            { machineModelId: modelKey },
                            { modelName: { equals: modelKey } },
                            {
                              machineModel: {
                                is: {
                                  OR: [
                                    { id: modelKey },
                                    { name: { equals: modelKey } },
                                    { displayName: { equals: modelKey } },
                                    { code: { equals: modelKey } },
                                  ],
                                },
                              },
                            },
                          ],
                        },
                      },
                    },
                  ],
                }
              : {},
          ],
        },
        orderBy: { installedAt: 'desc' },
        select: this.installationWorkSelect(),
      }),
      !includes('repair') ? [] : this.prisma.repair.findMany({
        where: {
          AND: [
            repairAccessWhere(user),
            byCompletion ? { status: 'COMPLETED', completedAt: range } : { reportedAt: range },
            engineerId
              ? {
                  OR: [
                    { engineerId },
                    { assignments: { some: { engineerId } } },
                  ],
                }
              : {},
            customerFilter,
            provinceFilter,
            modelRelationFilter,
          ],
        },
        orderBy: { reportedAt: 'desc' },
        select: this.repairWorkSelect(),
      }),
      !includes('deviceService') ? [] : this.prisma.deviceServiceTicket.findMany({
        where: {
          AND: [
            deviceServiceTicketAccessWhere(user),
            byCompletion ? { status: 'RETURNED', returnedAt: range } : { receivedAt: range },
            engineerId ? { engineerId } : {},
            customerFilter,
            provinceFilter,
            modelRelationFilter,
          ],
        },
        orderBy: { receivedAt: 'desc' },
        select: this.deviceServiceTicketWorkSelect(),
      }),
      !includes('maintenance') ? [] : this.prisma.maintenance.findMany({
        where: {
          AND: [
            maintenanceAccessWhere(user),
            byCompletion ? { status: 'COMPLETED', completedAt: range } : { scheduledDate: range },
            engineerId
              ? {
                  OR: [
                    { engineerId },
                    { assignments: { some: { engineerId } } },
                  ],
                }
              : {},
            customerFilter,
            provinceFilter,
            modelRelationFilter,
          ],
        },
        orderBy: { scheduledDate: 'desc' },
        select: this.maintenanceWorkSelect(),
      }),
      !includes('demo') ? [] : this.prisma.demoLoan.findMany({
        where: {
          AND: [
            demoLoanAccessWhere(user),
            byCompletion ? { status: 'RETURNED', returnedAt: range } : { plannedHandoverAt: range },
            engineerId ? { OR: [{ engineerId }, { assignments: { some: { engineerId } } }] } : {},
            customerFilter,
            provinceFilter,
            machineModelFilter,
          ],
        },
        orderBy: { plannedHandoverAt: 'desc' },
        select: this.demoLoanWorkSelect(),
      }),
      !includes('applicationSupport') ? [] : this.prisma.applicationSupportCase.findMany({
        where: {
          AND: [
            this.applicationSupportAccessWhere(user),
            byCompletion ? { status: 'RESOLVED', supportedAt: range } : { supportedAt: range },
            engineerId ? { engineerId } : {},
            customerFilter,
            provinceFilter,
            supportModelFilter,
          ],
        },
        orderBy: { supportedAt: 'desc' },
        select: this.applicationSupportWorkSelect(),
      }),
      register ? [] : this.findEngineerFilterOptions(),
    ]);

    const allRows = this.mergeSortedWorkRows([
      installations.map((item) => this.installationToWorkRow(item)),
      repairs.map((item) => this.repairToWorkRow(item)),
      deviceServiceTickets.map((item) =>
        this.deviceServiceTicketToWorkRow(item),
      ),
      maintenances.map((item) => this.maintenanceToWorkRow(item)),
      demos.map((item) => this.demoLoanToWorkRow(item)),
      supportCases.map((item) => this.applicationSupportToWorkRow(item)),
    ]);

    const rows = allRows.filter(
      (row) => (!care || row.status !== 'CANCELLED') && this.matchesModel(row, machineModelId),
    ).map((row) => {
      if (byCompletion && row.completedAt) {
        row.activityDate = row.date;
        row.date = row.completedAt;
      }
      if (!machineModelId || row.kind !== 'installation') return row;
      const decoded = decodeURIComponent(machineModelId);
      const matchingModel = row.modelVariants?.find((model) => model.id === decoded || model.label === decoded);
      return matchingModel ? { ...row, machineModelId: matchingModel.id, model: matchingModel.label } : row;
    });

    if (byCompletion) rows.sort((a, b) => b.date.getTime() - a.date.getTime());
    // The workspace searches remotely and needs only the selected labels.
    const includeCustomers = !register && (!workspace || Boolean(customerId));
    const includeModels = !register && (!workspace || Boolean(machineModelId));
    const options = {
      customers: !includeCustomers ? [] : this.buildDistinctOptions(allRows, (row) => ({
        id: row.customerId || row.customer,
        label: row.customer,
      })),
      models: !includeModels ? [] : this.buildDistinctOptions(this.expandModelRows(allRows), (row) => ({
        id: row.machineModelId || row.model,
        label: row.model,
      })),
      provinces: register ? [] : this.buildDistinctOptions(allRows, (row) => ({
        id: row.province,
        label: row.province,
      })),
    };
    const summary = this.summarizeTechnicalRows(rows);
    const filters = {
      from: this.formatDateInput(period.start),
      to: this.formatDateInput(new Date(period.end.getTime() - 1)),
      engineers,
      ...options,
    };
    // Both consumers group or filter the ticket rows locally.
    if (register || scope === 'statistics') {
      return {
        filters, summary, rows,
        byEngineer: [], engineerDetails: [], byCustomer: [],
        byMachine: [], byModel: [], byProvince: [],
      };
    }

    return {
      filters,
      summary,
      ...(care ? { fleet: await this.customerFleet(user, customerKey, province, modelKey) } : {}),
      byEngineer: this.groupTechnicalRows(
        rows.flatMap((row) => {
          const participants = this.workRowEngineers(row);
          return participants.length
            ? participants.map((participant) => ({
                ...row,
                engineerId: participant.id,
                engineer: participant.name,
              }))
            : [{ ...row, engineerId: null, engineer: 'Chưa phân công' }];
        }),
        (row) => row.engineerId || row.engineer || 'Chưa phân công',
        (row) => row.engineer || 'Chưa phân công',
      ),
      engineerDetails: workspace ? [] : this.buildTechnicalEngineerDetails(rows),
      byCustomer: this.groupTechnicalRows(
        rows,
        (row) => row.customerId || row.customer || 'unknown-customer',
        (row) => row.customer || 'Chưa có khách hàng',
      ),
      byMachine: this.buildTechnicalMachineGroups(rows),
      byModel: this.groupTechnicalRows(
        rows,
        (row) => row.machineModelId || row.model || 'unknown-model',
        (row) => row.model || 'Chưa có model',
      ),
      byProvince: workspace ? [] : this.groupTechnicalRows(
        rows,
        (row) => row.province || 'unknown-province',
        (row) => row.province || 'Chưa có tỉnh',
      ),
      rows,
    };
  }

  private matchesCustomer(row: WorkReportRow, customerId?: string) {
    if (!customerId) return true;
    return row.customerId === customerId || row.customer === customerId;
  }

  private matchesModel(row: WorkReportRow, modelKey?: string) {
    if (!modelKey) return true;
    const decoded = decodeURIComponent(modelKey);
    return row.machineModelId === decoded || row.model === decoded ||
      Boolean(row.modelVariants?.some((model) => model.id === decoded || model.label === decoded));
  }

  private expandModelRows(rows: WorkReportRow[]): WorkReportRow[] {
    return rows.flatMap((row) => {
      if (row.kind !== 'installation' || !row.modelVariants?.length) return [row];
      const uniqueModels = new Map<string, { id: string | null; label: string }>();
      for (const model of row.modelVariants) {
        const key = model.label.trim().toLocaleLowerCase('vi');
        if (!key) continue;
        const existing = uniqueModels.get(key);
        uniqueModels.set(key, existing ? { id: existing.id || model.id, label: existing.label } : model);
      }
      return uniqueModels.size
        ? [...uniqueModels.values()].map((model) => ({ ...row, machineModelId: model.id, model: model.label }))
        : [row];
    });
  }

  private matchesProvince(row: WorkReportRow, province?: string) {
    if (!province) return true;
    return row.province === province;
  }

  private summarizeTechnicalRows(rows: WorkReportRow[]) {
    const summary = {
      total: rows.length,
      installations: 0,
      repairs: 0,
      maintenances: 0,
      demos: 0,
      applicationSupport: 0,
      deviceServiceTickets: 0,
      customers: 0,
      machines: 0,
      engineers: 0,
      provinces: 0,
    };
    const customers = new Set<string>();
    const machines = new Set<string>();
    const engineers = new Set<string>();
    const provinces = new Set<string>();

    for (const row of rows) {
      switch (row.kind) {
        case 'installation':
          summary.installations += 1;
          break;
        case 'repair':
          summary.repairs += 1;
          break;
        case 'maintenance':
          summary.maintenances += 1;
          break;
        case 'demo':
          summary.demos += 1;
          break;
        case 'applicationSupport':
          summary.applicationSupport += 1;
          break;
        case 'deviceService':
          summary.deviceServiceTickets += 1;
          break;
      }

      const customerKey = this.customerKey(row);
      if (customerKey) customers.add(customerKey);
      const machineKey = this.machineKey(row);
      if (machineKey) machines.add(machineKey);
      for (const engineer of this.workRowEngineers(row)) engineers.add(engineer.id);
      const provinceKey = this.provinceKey(row);
      if (provinceKey) provinces.add(provinceKey);
    }

    summary.customers = customers.size;
    summary.machines = machines.size;
    summary.engineers = engineers.size;
    summary.provinces = provinces.size;
    return summary;
  }

  private mergeSortedWorkRows(groups: WorkReportRow[][]): WorkReportRow[] {
    const positions = groups.map(() => 0);
    const total = groups.reduce((count, group) => count + group.length, 0);
    const merged: WorkReportRow[] = [];

    while (merged.length < total) {
      let selectedGroup = -1;
      let selectedDate = Number.NEGATIVE_INFINITY;

      for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
        const candidate = groups[groupIndex][positions[groupIndex]];
        if (!candidate) continue;

        const candidateDate = candidate.date.getTime();
        if (candidateDate > selectedDate) {
          selectedGroup = groupIndex;
          selectedDate = candidateDate;
        }
      }

      if (selectedGroup < 0) break;
      merged.push(groups[selectedGroup][positions[selectedGroup]]);
      positions[selectedGroup] += 1;
    }

    return merged;
  }

  private buildDistinctOptions(
    rows: WorkReportRow[],
    optionFor: (row: WorkReportRow) => {
      id: string | null;
      label: string | null;
    },
  ): Array<{ id: string; label: string }> {
    const map = new Map<string, string>();

    for (const row of rows) {
      const { id, label } = optionFor(row);
      const key = id || label;
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, label || 'Chưa có dữ liệu');
      }
    }

    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((first, second) => first.label.localeCompare(second.label, 'vi'));
  }

  async getInstallationReport(
    user: RequestUser,
    query: Record<string, string | undefined> = {},
  ) {
    const period = this.resolvePeriod(query);
    const engineerId = query.engineerId?.trim();
    const customerId = query.customerId?.trim();
    const machineModelId = query.machineModelId?.trim();
    const province = query.province?.trim();

    const where: Prisma.MachineInstallationWhereInput = {
      AND: [
        installationAccessWhere(user),
        { installedAt: { gte: period.start, lt: period.end } },
        engineerId
          ? {
              OR: [
                { installedById: engineerId },
                { assignments: { some: { engineerId } } },
              ],
            }
          : {},
        customerId ? { customerId } : {},
        province
          ? {
              customer: {
                province: {
                  contains: province,
                },
              },
            }
          : {},
        machineModelId
          ? await this.buildInstallationModelFilter(machineModelId)
          : {},
      ],
    };

    const [installations, engineers] = await Promise.all([
      this.prisma.machineInstallation.findMany({
        where,
        orderBy: { installedAt: 'desc' },
        select: {
          id: true,
          code: true,
          status: true,
          reviewStatus: true,
          installedAt: true,
          installedById: true,
          installedBy: {
            select: {
              id: true,
              email: true,
              fullName: true,
            },
          },
          customerId: true,
          customer: {
            select: {
              id: true,
              name: true,
              shortName: true,
              province: true,
              region: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          plannedMachineModelId: true,
          plannedModelName: true,
          plannedMachineModel: {
            select: {
              id: true,
              name: true,
              displayName: true,
              code: true,
            },
          },
          machineId: true,
          machine: {
            select: {
              id: true,
              machineCode: true,
              serialNumber: true,
              modelName: true,
              machineModelId: true,
              machineModel: {
                select: {
                  id: true,
                  name: true,
                  displayName: true,
                  code: true,
                },
              },
            },
          },
        },
      }),
      this.findEngineerFilterOptions(),
    ]);

    const rows: InstallationDetailRow[] = installations.map((item) => ({
      id: item.id,
      code: item.code,
      status: item.status,
      reviewStatus: item.reviewStatus,
      installedAt: item.installedAt,
      engineerId: item.installedById,
      engineer: this.personName(
        item.installedBy?.fullName,
        item.installedBy?.email,
      ),
      customerId: item.customerId,
      customer:
        item.customer?.shortName || item.customer?.name || 'Chưa có khách hàng',
      province: item.customer?.province || 'Chưa có tỉnh',
      region: item.customer?.region?.name || 'Chưa có vùng',
      machineId: item.machineId,
      machineModelId:
        item.plannedMachineModelId || item.machine?.machineModelId || null,
      model: this.modelName(item),
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || '-',
    }));

    const uniqueCustomers = new Set(
      installations.map((item) => item.customerId).filter(Boolean),
    );
    const uniqueMachines = new Set(
      installations.map((item) => item.machineId).filter(Boolean),
    );
    const uniqueEngineers = new Set(
      installations
        .map((item) => item.installedById)
        .filter(Boolean),
    );
    const uniqueProvinces = new Set(
      installations.map((item) => item.customer?.province).filter(Boolean),
    );

    return {
      filters: {
        from: this.formatDateInput(period.start),
        to: this.formatDateInput(new Date(period.end.getTime() - 1)),
        engineers,
      },
      summary: {
        totalInstallations: installations.length,
        totalMachines: uniqueMachines.size,
        totalCustomers: uniqueCustomers.size,
        totalEngineers: uniqueEngineers.size,
        totalProvinces: uniqueProvinces.size,
      },
      byEngineer: this.groupInstallations(installations, (item) => ({
        id: item.installedById || 'unassigned',
        label: this.personName(
          item.installedBy?.fullName,
          item.installedBy?.email,
        ),
      })),
      byCustomer: this.groupInstallations(installations, (item) => ({
        id: item.customerId || 'unknown-customer',
        label:
          item.customer?.shortName ||
          item.customer?.name ||
          'Chưa có khách hàng',
      })),
      byModel: this.groupInstallations(installations, (item) => ({
        id:
          item.plannedMachineModelId ||
          item.machine?.machineModelId ||
          item.plannedModelName ||
          item.machine?.modelName ||
          'unknown-model',
        label: this.modelName(item),
      })),
      byProvince: this.groupInstallations(installations, (item) => ({
        id: item.customer?.province || 'unknown-province',
        label: item.customer?.province || 'Chưa có tỉnh',
      })),
      rows,
    };
  }

  async getEngineerReport(
    user: RequestUser,
    engineerId: string,
    query: Record<string, string | undefined> = {},
  ) {
    const period = this.resolvePeriod(query);
    const [engineer, installations, repairs, maintenances, assignedCustomers] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: engineerId },
          select: {
            id: true,
            email: true,
            fullName: true,
            region: { select: { id: true, name: true } },
            engineerProfile: {
              select: {
                employeeCode: true,
                position: true,
                department: true,
                expertiseGroup: true,
              },
            },
          },
        }),
        this.prisma.machineInstallation.findMany({
          where: {
            AND: [
              installationAccessWhere(user),
              {
                OR: [
                  { installedById: engineerId },
                  { assignments: { some: { engineerId } } },
                ],
              },
              { installedAt: { gte: period.start, lt: period.end } },
            ],
          },
          orderBy: { installedAt: 'desc' },
          select: this.installationWorkSelect(),
        }),
        this.prisma.repair.findMany({
          where: {
            AND: [
              repairAccessWhere(user),
              {
                OR: [
                  { engineerId },
                  { assignments: { some: { engineerId } } },
                ],
              },
              { reportedAt: { gte: period.start, lt: period.end } },
            ],
          },
          orderBy: { reportedAt: 'desc' },
          select: this.repairWorkSelect(),
        }),
        this.prisma.maintenance.findMany({
          where: {
            AND: [
              maintenanceAccessWhere(user),
              {
                OR: [
                  { engineerId },
                  { assignments: { some: { engineerId } } },
                ],
              },
              { scheduledDate: { gte: period.start, lt: period.end } },
            ],
          },
          orderBy: { scheduledDate: 'desc' },
          select: this.maintenanceWorkSelect(),
        }),
        this.prisma.customer.findMany({
          where: {
            AND: [
              customerAccessWhere(user),
              {
                OR: [
                  { primaryEngineerId: engineerId },
                  { engineers: { some: { id: engineerId } } },
                ],
              },
            ],
          },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            shortName: true,
            province: true,
            region: { select: { name: true } },
            _count: {
              select: {
                machines: true,
                repairs: true,
                maintenances: true,
                machineInstallations: true,
              },
            },
          },
        }),
      ]);

    const workRows = [
      ...installations.map((item) => this.installationToWorkRow(item)),
      ...repairs.map((item) => this.repairToWorkRow(item)),
      ...maintenances.map((item) => this.maintenanceToWorkRow(item)),
    ].sort((first, second) => second.date.getTime() - first.date.getTime());
    const customers = this.groupWorkByCustomer(workRows, []);
    const assignedCustomerRows = assignedCustomers.map((customer) => ({
      id: customer.id,
      label: customer.shortName || customer.name,
      province: customer.province || customer.region?.name || 'Chưa có tỉnh',
    }));
    const machines = this.groupWorkByMachine(workRows);
    const customerCount = new Set(
      workRows.map((row) => this.customerKey(row)).filter(Boolean),
    ).size;
    const machineCount = new Set(
      workRows.map((row) => this.machineKey(row)).filter(Boolean),
    ).size;

    return {
      filters: {
        from: this.formatDateInput(period.start),
        to: this.formatDateInput(new Date(period.end.getTime() - 1)),
      },
      engineer: engineer
        ? {
            id: engineer.id,
            name: this.personName(engineer.fullName, engineer.email),
            email: engineer.email,
            region: engineer.region?.name || null,
            profile: engineer.engineerProfile,
          }
        : {
            id: engineerId,
            name: 'Kỹ sư không còn trong hệ thống',
            email: null,
            region: null,
            profile: null,
          },
      summary: {
        installations: installations.length,
        repairs: repairs.length,
        maintenances: maintenances.length,
        customers: customerCount,
        machines: machineCount,
        assignedCustomers: assignedCustomers.length,
      },
      customers,
      assignedCustomers: assignedCustomerRows,
      machines,
      workRows,
    };
  }

  private findEngineerFilterOptions(): Promise<EngineerFilterOption[]> {
    return this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          {
            role: {
              name: {
                equals: 'engineer',
              },
            },
          },
          {
            engineerProfile: {
              isNot: null,
            },
          },
        ],
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        region: {
          select: {
            id: true,
            name: true,
          },
        },
        engineerProfile: {
          select: {
            expertiseGroup: true,
            photoUrl: true,
          },
        },
      },
      orderBy: {
        fullName: 'asc',
      },
    });
  }

  async getModelReport(
    user: RequestUser,
    modelKey: string,
    query: Record<string, string | undefined> = {},
  ) {
    const period = this.resolvePeriod(query);
    const decodedModelKey = decodeURIComponent(modelKey);
    const model = await this.prisma.machineModel.findFirst({
      where: {
        OR: [
          { id: decodedModelKey },
          { name: decodedModelKey },
          { displayName: decodedModelKey },
          { code: decodedModelKey },
        ],
      },
      select: {
        id: true,
        code: true,
        name: true,
        displayName: true,
        manufacturer: true,
        businessLine: {
          select: {
            name: true,
            productIndustry: { select: { name: true } },
          },
        },
      },
    });
    const modelNames = [
      model?.id,
      model?.name,
      model?.displayName,
      model?.code,
      decodedModelKey,
    ]
      .filter(Boolean)
      .map((value) => String(value));
    const modelWhere = {
      OR: [
        { plannedMachineModelId: model?.id || decodedModelKey },
        { plannedModelName: { in: modelNames } },
        { machine: { machineModelId: model?.id || decodedModelKey } },
        { machine: { modelName: { in: modelNames } } },
      ],
    };
    const machineModelWhere = {
      OR: [
        { machine: { machineModelId: model?.id || decodedModelKey } },
        { machine: { modelName: { in: modelNames } } },
        { modelName: { in: modelNames } },
      ],
    };
    const [installations, repairs, maintenances, demos] = await Promise.all([
      this.prisma.machineInstallation.findMany({
        where: {
          AND: [
            installationAccessWhere(user),
            modelWhere,
            { installedAt: { gte: period.start, lt: period.end } },
          ],
        },
        orderBy: { installedAt: 'desc' },
        select: this.installationWorkSelect(),
      }),
      this.prisma.repair.findMany({
        where: {
          AND: [
            repairAccessWhere(user),
            machineModelWhere,
            { reportedAt: { gte: period.start, lt: period.end } },
          ],
        },
        orderBy: { reportedAt: 'desc' },
        select: this.repairWorkSelect(),
      }),
      this.prisma.maintenance.findMany({
        where: {
          AND: [
            maintenanceAccessWhere(user),
            machineModelWhere,
            { scheduledDate: { gte: period.start, lt: period.end } },
          ],
        },
        orderBy: { scheduledDate: 'desc' },
        select: this.maintenanceWorkSelect(),
      }),
      this.prisma.demoLoan.findMany({
        where: {
          AND: [
            demoLoanAccessWhere(user),
            { plannedHandoverAt: { gte: period.start, lt: period.end } },
            { machine: { is: { OR: [{ machineModelId: model?.id || decodedModelKey }, { modelName: { in: modelNames } }] } } },
          ],
        },
        orderBy: { plannedHandoverAt: 'desc' },
        select: this.demoLoanWorkSelect(),
      }),
    ]);

    const workRows = [
      ...installations.map((item) => this.installationToWorkRow(item)),
      ...repairs.map((item) => this.repairToWorkRow(item)),
      ...maintenances.map((item) => this.maintenanceToWorkRow(item)),
      ...demos.map((item) => this.demoLoanToWorkRow(item)),
    ].sort((first, second) => second.date.getTime() - first.date.getTime());
    const machines = this.groupWorkByMachine(workRows);
    const customers = this.groupWorkByCustomer(workRows, []);

    return {
      filters: {
        from: this.formatDateInput(period.start),
        to: this.formatDateInput(new Date(period.end.getTime() - 1)),
      },
      model: {
        id: model?.id || decodedModelKey,
        name: model?.displayName || model?.name || decodedModelKey,
        code: model?.code || null,
        manufacturer: model?.manufacturer || null,
        businessLine: model?.businessLine?.name || null,
        productIndustry: model?.businessLine?.productIndustry?.name || null,
      },
      summary: {
        installations: installations.length,
        repairs: repairs.length,
        maintenances: maintenances.length,
        demos: demos.length,
        customers: customers.length,
        machines: machines.length,
      },
      machines,
      customers,
      workRows,
    };
  }

  private groupInstallations<
    T extends {
      id: string;
      installedAt: Date;
      installedById?: string | null;
      customerId?: string | null;
      machineId?: string | null;
      customer?: { province?: string | null } | null;
    },
  >(
    installations: T[],
    keyFor: (item: T) => { id: string; label: string },
  ): InstallationGroupRow[] {
    const groups = new Map<string, MutableGroup>();

    for (const item of installations) {
      const key = keyFor(item);
      const current = groups.get(key.id) ?? {
        id: key.id,
        label: key.label,
        count: 0,
        customers: new Set<string>(),
        machines: new Set<string>(),
        engineers: new Set<string>(),
        provinces: new Set<string>(),
        lastInstalledAt: null,
      };

      current.count += 1;
      if (item.customerId) current.customers.add(item.customerId);
      if (item.machineId) current.machines.add(item.machineId);
      if (item.installedById) current.engineers.add(item.installedById);
      if (item.customer?.province) current.provinces.add(item.customer.province);
      current.lastInstalledAt =
        !current.lastInstalledAt || item.installedAt > current.lastInstalledAt
          ? item.installedAt
          : current.lastInstalledAt;
      groups.set(key.id, current);
    }

    return [...groups.values()]
      .map((item) => ({
        id: item.id,
        label: item.label,
        count: item.count,
        customers: item.customers.size,
        machines: item.machines.size,
        engineers: item.engineers.size,
        provinces: item.provinces.size,
        lastInstalledAt: item.lastInstalledAt,
      }))
      .sort(
        (first, second) =>
          second.count - first.count ||
          first.label.localeCompare(second.label, 'vi'),
      );
  }

  private resolvePeriod(query: Record<string, string | undefined>) {
    const now = new Date();
    const today = startOfVietnamDay(now);
    const defaultStart = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1),
    );
    const defaultEnd = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
    );
    const start = query.from
      ? this.parseDate(query.from, 'from')
      : defaultStart;
    const end = query.to
      ? this.addDays(this.parseDate(query.to, 'to'), 1)
      : defaultEnd;

    if (end <= start) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }

    const maximumEnd = new Date(start);
    maximumEnd.setUTCFullYear(maximumEnd.getUTCFullYear() + 10);
    if (end > maximumEnd) {
      throw new BadRequestException(
        'Khoảng thời gian báo cáo tối đa là 10 năm',
      );
    }

    return { start, end };
  }

  private async buildInstallationModelFilter(
    modelKey: string,
  ): Promise<Prisma.MachineInstallationWhereInput> {
    const decodedModelKey = decodeURIComponent(modelKey);
    const model = await this.prisma.machineModel.findFirst({
      where: {
        OR: [
          { id: decodedModelKey },
          { name: decodedModelKey },
          { displayName: decodedModelKey },
          { code: decodedModelKey },
        ],
      },
      select: {
        id: true,
        name: true,
        displayName: true,
        code: true,
      },
    });
    const modelNames = [
      model?.name,
      model?.displayName,
      model?.code,
      decodedModelKey,
    ]
      .filter(Boolean)
      .map((value) => String(value));
    const resolvedId = model?.id || decodedModelKey;

    return {
      OR: [
        { plannedMachineModelId: resolvedId },
        { plannedModelName: { in: modelNames } },
        { machine: { machineModelId: resolvedId } },
        { machine: { modelName: { in: modelNames } } },
        { machine: { machineModel: { name: { in: modelNames } } } },
        { machine: { machineModel: { displayName: { in: modelNames } } } },
        { machine: { machineModel: { code: { in: modelNames } } } },
      ],
    };
  }

  private parseDate(value: string, field: string) {
    const date = new Date(`${value}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`Ngày ${field} không hợp lệ`);
    }

    return date;
  }

  private addDays(date: Date, days: number) {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + days);
    return next;
  }

  private formatDateInput(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  private personName(fullName?: string | null, email?: string | null) {
    return fullName || email || 'Chưa phân công';
  }

  private assignedEngineerNames(
    assignments: Array<{ engineer: { id: string; fullName: string | null; email: string | null } }> | undefined,
    fallback?: { id?: string | null; fullName?: string | null; email?: string | null } | null,
  ) {
    const participants = this.assignedEngineerParticipants(assignments, fallback);
    return participants.map(({ name }) => name).join(', ') || 'Chưa phân công';
  }

  private assignedEngineerParticipants(
    assignments: Array<{ engineer: { id: string; fullName: string | null; email: string | null } }> | undefined,
    fallback?: { id?: string | null; fullName?: string | null; email?: string | null } | null,
  ) {
    const participants = (assignments || [])
      .map(({ engineer }) => ({
        id: engineer.id,
        name: this.personName(engineer.fullName, engineer.email),
      }))
      .filter((engineer) => Boolean(engineer.id));
    if (fallback?.id) {
      participants.unshift({
        id: fallback.id,
        name: this.personName(fallback.fullName, fallback.email),
      });
    }
    return [...new Map(participants.map((engineer) => [engineer.id, engineer])).values()];
  }

  private modelName(item: {
    plannedModelName?: string | null;
    plannedMachineModel?: {
      name?: string | null;
      displayName?: string | null;
      code?: string | null;
    } | null;
    machine?: {
      modelName?: string | null;
      machineModel?: {
        name?: string | null;
        displayName?: string | null;
        code?: string | null;
      } | null;
    } | null;
  }) {
    return (
      item.plannedMachineModel?.displayName ||
      item.plannedMachineModel?.name ||
      item.plannedModelName ||
      item.machine?.machineModel?.displayName ||
      item.machine?.machineModel?.name ||
      item.machine?.modelName ||
      'Chưa có model'
    );
  }

  private installationWorkSelect() {
    return {
      id: true,
      code: true,
      status: true,
      reviewStatus: true,
      completedAt: true,
      installedAt: true,
      handoverInstallerName: true,
      legacySourceSheet: true,
      legacySourceRow: true,
      installedById: true,
      installedBy: { select: { id: true, email: true, fullName: true } },
      assignments: { select: { engineer: { select: { id: true, email: true, fullName: true } } } },
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
          shortName: true,
          province: true,
          dealer: { select: { id: true, name: true } },
          region: { select: { name: true } },
        },
      },
      plannedMachineModelId: true,
      installedDeviceItems: true,
      plannedModelName: true,
      plannedMachineModel: {
        select: { id: true, name: true, displayName: true, code: true, productCategory: true },
      },
      machineId: true,
      machine: {
        select: {
          id: true,
          machineCode: true,
          productCategory: true,
          serialNumber: true,
          modelName: true,
          machineModelId: true,
          machineModel: {
            select: { id: true, name: true, displayName: true, code: true, productCategory: true },
          },
        },
      },
      note: true,
    } satisfies Prisma.MachineInstallationSelect;
  }

  private repairWorkSelect() {
    return {
      id: true,
      code: true,
      title: true,
      status: true,
      reportedAt: true,
      scheduledDate: true,
      reviewStatus: true,
      completedAt: true,
      engineerId: true,
      engineer: { select: { id: true, email: true, fullName: true } },
      assignments: { select: { engineer: { select: { id: true, email: true, fullName: true } } } },
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
          shortName: true,
          province: true,
          region: { select: { name: true } },
        },
      },
      machineId: true,
      machine: {
        select: {
          id: true,
          machineCode: true,
          serialNumber: true,
          modelName: true,
          machineModelId: true,
          machineModel: {
            select: { id: true, name: true, displayName: true, code: true },
          },
          customer: {
            select: { id: true, name: true, shortName: true, province: true },
          },
        },
      },
      modelName: true,
      serialNumber: true,
      resultNote: true,
      repairMethod: true,
      conditionAssessment: true,
      preliminaryCause: true,
      totalRepairCost: true,
      description: true,
    } satisfies Prisma.RepairSelect;
  }

  private deviceServiceTicketWorkSelect() {
    return {
      id: true,
      receiveCode: true,
      returnCode: true,
      status: true,
      receivedAt: true,
      returnedAt: true,
      engineerId: true,
      engineer: { select: { id: true, email: true, fullName: true } },
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
          shortName: true,
          province: true,
          region: { select: { name: true } },
        },
      },
      machineId: true,
      machine: {
        select: {
          id: true,
          machineCode: true,
          serialNumber: true,
          modelName: true,
          machineModelId: true,
          machineModel: {
            select: { id: true, name: true, displayName: true, code: true },
          },
          customer: {
            select: { id: true, name: true, shortName: true, province: true },
          },
        },
      },
      deviceName: true,
      modelName: true,
      serialNumber: true,
      repairMethod: true,
      resultNote: true,
      preliminaryCause: true,
    } satisfies Prisma.DeviceServiceTicketSelect;
  }

  private maintenanceWorkSelect() {
    return {
      id: true,
      code: true,
      title: true,
      status: true,
      scheduledDate: true,
      reviewStatus: true,
      completedAt: true,
      engineerId: true,
      engineer: { select: { id: true, email: true, fullName: true } },
      assignments: { select: { engineer: { select: { id: true, email: true, fullName: true } } } },
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
          shortName: true,
          province: true,
          region: { select: { name: true } },
        },
      },
      machineId: true,
      machine: {
        select: {
          id: true,
          machineCode: true,
          serialNumber: true,
          modelName: true,
          machineModelId: true,
          machineModel: {
            select: { id: true, name: true, displayName: true, code: true },
          },
          customer: {
            select: { id: true, name: true, shortName: true, province: true },
          },
        },
      },
      modelName: true,
      serialNumber: true,
      resultNote: true,
      description: true,
    } satisfies Prisma.MaintenanceSelect;
  }

  private demoLoanWorkSelect() {
    return {
      id: true,
      code: true,
      status: true,
      plannedHandoverAt: true,
      returnedAt: true,
      purpose: true,
      returnNote: true,
      assignments: { select: { engineer: { select: { id: true, email: true, fullName: true } } } },
      engineerId: true,
      engineer: { select: { id: true, email: true, fullName: true } },
      customerId: true,
      customer: {
        select: {
          id: true,
          name: true,
          shortName: true,
          province: true,
          region: { select: { name: true } },
        },
      },
      machineId: true,
      machine: {
        select: {
          id: true,
          machineCode: true,
          serialNumber: true,
          modelName: true,
          machineModelId: true,
          machineModel: {
            select: { id: true, name: true, displayName: true, code: true },
          },
        },
      },
    } satisfies Prisma.DemoLoanSelect;
  }

  private applicationSupportWorkSelect() {
    return {
      id: true,
      title: true,
      status: true,
      workType: true,
      supportedAt: true,
      resolution: true,
      issueDescription: true,
      engineerId: true,
      engineer: { select: { id: true, email: true, fullName: true } },
      customerId: true,
      customerName: true,
      machineText: true,
      customer: {
        select: {
          id: true,
          name: true,
          shortName: true,
          province: true,
          region: { select: { name: true } },
        },
      },
      machineId: true,
      machineModelId: true,
      machineModel: {
        select: { id: true, name: true, displayName: true, code: true },
      },
      machine: {
        select: {
          id: true,
          machineCode: true,
          serialNumber: true,
          modelName: true,
          machineModelId: true,
          machineModel: {
            select: { id: true, name: true, displayName: true, code: true },
          },
        },
      },
    } satisfies Prisma.ApplicationSupportCaseSelect;
  }

  private installationToWorkRow(
    item: Prisma.MachineInstallationGetPayload<{
      select: ReturnType<ReportsService['installationWorkSelect']>;
    }>,
  ): WorkReportRow {
    return {
      id: item.id,
      code: item.code,
      kind: 'installation',
      title: 'Lắp đặt máy',
      status: item.status,
      date: item.installedAt,
      productCategory: item.machine?.productCategory ?? item.plannedMachineModel?.productCategory ?? item.machine?.machineModel?.productCategory,
      installerName: item.handoverInstallerName,
      dealer: item.customer?.dealer,
      source: item.legacySourceSheet ? [item.legacySourceSheet, item.legacySourceRow].filter(Boolean).join(' · dòng ') : undefined,
      completedAt: item.status === 'INSTALLED' ? item.completedAt ?? item.installedAt : null,
      reviewStatus: item.reviewStatus,
      engineerId: item.installedById,
      engineers: this.assignedEngineerParticipants(item.assignments, item.installedBy),
      engineer: this.assignedEngineerNames(item.assignments, item.installedBy),
      customerId: item.customerId,
      customer:
        item.customer?.shortName || item.customer?.name || 'Chưa có khách hàng',
      province: item.customer?.province || 'Chưa có tỉnh',
      machineId: item.machineId,
      machineModelId:
        item.plannedMachineModelId || item.machine?.machineModelId || null,
      model: this.modelName(item),
      modelVariants: [
        {
          id: item.plannedMachineModelId || item.machine?.machineModelId || null,
          label: this.modelName(item),
        },
        ...(Array.isArray(item.installedDeviceItems)
          ? item.installedDeviceItems.flatMap((value) => {
              if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
              const device = value as { model?: unknown; itemName?: unknown };
              const label = typeof device.model === 'string' && device.model.trim()
                ? device.model.trim()
                : typeof device.itemName === 'string' ? device.itemName.trim() : '';
              return label ? [{ id: null, label }] : [];
            })
          : []),
      ],
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || '-',
      note: item.note,
    };
  }

  private repairToWorkRow(
    item: Prisma.RepairGetPayload<{
      select: ReturnType<ReportsService['repairWorkSelect']>;
    }>,
  ): WorkReportRow {
    return {
      id: item.id,
      code: item.code,
      kind: 'repair',
      title: item.title || 'Sửa chữa',
      status: item.status,
      date: item.reportedAt,
      condition: item.conditionAssessment,
      faultDescription: [item.description, item.preliminaryCause].filter(Boolean).join(' '),
      repairCost: item.totalRepairCost,
      scheduledDate: item.scheduledDate,
      reviewStatus: item.reviewStatus,
      completedAt: item.completedAt,
      engineerId: item.engineerId,
      engineers: this.assignedEngineerParticipants(item.assignments, item.engineer),
      engineer: this.assignedEngineerNames(item.assignments, item.engineer),
      customerId: item.customerId || item.machine?.customer?.id || null,
      customer:
        item.customer?.shortName ||
        item.customer?.name ||
        item.machine?.customer?.shortName ||
        item.machine?.customer?.name ||
        'Chưa có khách hàng',
      province:
        item.customer?.province ||
        item.machine?.customer?.province ||
        'Chưa có tỉnh',
      machineId: item.machineId,
      machineModelId: item.machine?.machineModelId || null,
      model:
        item.machine?.machineModel?.displayName ||
        item.machine?.machineModel?.name ||
        item.machine?.modelName ||
        item.modelName ||
        'Chưa có model',
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || item.serialNumber || '-',
      note: item.repairMethod || item.resultNote || item.description,
    };
  }

  private deviceServiceTicketToWorkRow(
    item: Prisma.DeviceServiceTicketGetPayload<{
      select: ReturnType<ReportsService['deviceServiceTicketWorkSelect']>;
    }>,
  ): WorkReportRow {
    return {
      id: item.id,
      code: item.returnCode || item.receiveCode,
      kind: 'deviceService',
      title:
        item.status === 'RETURNED'
          ? 'Trả thiết bị sau sửa'
          : 'Nhận thiết bị sửa chữa',
      status: item.status,
      date: item.receivedAt,
      completedAt: item.returnedAt,
      engineerId: item.engineerId,
      engineer: this.personName(item.engineer?.fullName, item.engineer?.email),
      customerId: item.customerId || item.machine?.customer?.id || null,
      customer:
        item.customer?.shortName ||
        item.customer?.name ||
        item.machine?.customer?.shortName ||
        item.machine?.customer?.name ||
        'Chưa có khách hàng',
      province:
        item.customer?.province ||
        item.machine?.customer?.province ||
        'Chưa có tỉnh',
      machineId: item.machineId,
      machineModelId: item.machine?.machineModelId || null,
      model:
        item.machine?.machineModel?.displayName ||
        item.machine?.machineModel?.name ||
        item.machine?.modelName ||
        item.modelName ||
        item.deviceName ||
        'Chưa có model',
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || item.serialNumber || '-',
      note: item.resultNote || item.repairMethod || item.preliminaryCause,
    };
  }

  private maintenanceToWorkRow(
    item: Prisma.MaintenanceGetPayload<{
      select: ReturnType<ReportsService['maintenanceWorkSelect']>;
    }>,
  ): WorkReportRow {
    return {
      id: item.id,
      code: item.code,
      kind: 'maintenance',
      title: item.title || 'Bảo trì',
      status: item.status,
      date: item.scheduledDate,
      scheduledDate: item.scheduledDate,
      reviewStatus: item.reviewStatus,
      completedAt: item.completedAt,
      engineerId: item.engineerId,
      engineers: this.assignedEngineerParticipants(item.assignments, item.engineer),
      engineer: this.assignedEngineerNames(item.assignments, item.engineer),
      customerId: item.customerId || item.machine?.customer?.id || null,
      customer:
        item.customer?.shortName ||
        item.customer?.name ||
        item.machine?.customer?.shortName ||
        item.machine?.customer?.name ||
        'Chưa có khách hàng',
      province:
        item.customer?.province ||
        item.machine?.customer?.province ||
        'Chưa có tỉnh',
      machineId: item.machineId,
      machineModelId: item.machine?.machineModelId || null,
      model:
        item.machine?.machineModel?.displayName ||
        item.machine?.machineModel?.name ||
        item.machine?.modelName ||
        item.modelName ||
        'Chưa có model',
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || item.serialNumber || '-',
      note: item.resultNote || item.description,
    };
  }

  private demoLoanToWorkRow(
    item: Prisma.DemoLoanGetPayload<{
      select: ReturnType<ReportsService['demoLoanWorkSelect']>;
    }>,
  ): WorkReportRow {
    return {
      id: item.id,
      code: item.code,
      kind: 'demo',
      title: 'Demo / dùng thử',
      status: item.status,
      date: item.plannedHandoverAt,
      scheduledDate: item.plannedHandoverAt,
      completedAt: item.returnedAt,
      engineerId: item.engineerId,
      engineers: this.assignedEngineerParticipants(item.assignments, item.engineer),
      engineer: this.assignedEngineerNames(item.assignments, item.engineer),
      customerId: item.customerId,
      customer:
        item.customer?.shortName || item.customer?.name || 'Chưa có khách hàng',
      province: item.customer?.province || 'Chưa có tỉnh',
      machineId: item.machineId,
      machineModelId: item.machine?.machineModelId || null,
      model:
        item.machine?.machineModel?.displayName ||
        item.machine?.machineModel?.name ||
        item.machine?.modelName ||
        'Chưa có model',
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || '-',
      note: item.returnNote || item.purpose,
    };
  }

  private applicationSupportToWorkRow(
    item: Prisma.ApplicationSupportCaseGetPayload<{
      select: ReturnType<ReportsService['applicationSupportWorkSelect']>;
    }>,
  ): WorkReportRow {
    return {
      id: item.id,
      code: `APP-${item.id.slice(-6).toUpperCase()}`,
      kind: 'applicationSupport',
      title: `${applicationSupportWorkTypeLabel(item.workType)}${item.title ? `: ${item.title}` : ''}`,
      status: item.status,
      date: item.supportedAt,
      completedAt: item.status === 'RESOLVED' ? item.supportedAt : null,
      engineerId: item.engineerId,
      engineer: this.personName(item.engineer?.fullName, item.engineer?.email),
      customerId: item.customerId,
      customer:
        item.customer?.shortName ||
        item.customer?.name ||
        item.customerName ||
        'Chưa có khách hàng',
      province: item.customer?.province || 'Chưa có tỉnh',
      machineId: item.machineId,
      machineModelId:
        item.machineModelId || item.machine?.machineModelId || null,
      model:
        item.machineModel?.displayName ||
        item.machineModel?.name ||
        item.machine?.machineModel?.displayName ||
        item.machine?.machineModel?.name ||
        item.machine?.modelName ||
        item.machineText ||
        'App xét nghiệm',
      machineCode: item.machine?.machineCode || '-',
      serialNumber: item.machine?.serialNumber || '-',
      note: item.resolution || item.issueDescription,
    };
  }

  private groupTechnicalRows(
    rows: WorkReportRow[],
    idFor: (row: WorkReportRow) => string,
    labelFor: (row: WorkReportRow) => string,
  ): TechnicalReportGroupRow[] {
    const groups = new Map<
      string,
      {
        id: string;
        label: string;
        total: number;
        installation: number;
        repair: number;
        maintenance: number;
        demo: number;
        deviceService: number;
        applicationSupport: number;
        customers: Set<string>;
        machines: Set<string>;
        lastWorkedAt: Date | null;
      }
    >();

    for (const row of rows) {
      const id = idFor(row) || '__missing__';
      const current = groups.get(id) ?? {
        id,
        label: labelFor(row) || 'Chưa có dữ liệu',
        total: 0,
        installation: 0,
        repair: 0,
        maintenance: 0,
        demo: 0,
        deviceService: 0,
        applicationSupport: 0,
        customers: new Set<string>(),
        machines: new Set<string>(),
        lastWorkedAt: null,
      };
      current.total += 1;
      if (row.kind === 'installation') current.installation += 1;
      if (row.kind === 'repair') current.repair += 1;
      if (row.kind === 'maintenance') current.maintenance += 1;
      if (row.kind === 'demo') current.demo += 1;
      if (row.kind === 'deviceService') current.deviceService += 1;
      if (row.kind === 'applicationSupport') current.applicationSupport += 1;
      const customerKey = this.customerKey(row);
      const machineKey = this.machineKey(row);
      if (customerKey) current.customers.add(customerKey);
      if (machineKey) current.machines.add(machineKey);
      current.lastWorkedAt =
        !current.lastWorkedAt || row.date > current.lastWorkedAt
          ? row.date
          : current.lastWorkedAt;
      groups.set(id, current);
    }

    return [...groups.values()]
      .map((item) => ({
        id: item.id,
        label: item.label,
        total: item.total,
        installation: item.installation,
        repair: item.repair,
        maintenance: item.maintenance,
        demo: item.demo,
        deviceService: item.deviceService,
        applicationSupport: item.applicationSupport,
        customers: item.customers.size,
        machines: item.machines.size,
        lastWorkedAt: item.lastWorkedAt,
      }))
      .sort(
        (first, second) =>
          second.total - first.total ||
          first.label.localeCompare(second.label, 'vi'),
      );
  }

  private buildTechnicalMachineGroups(
    rows: WorkReportRow[],
  ): TechnicalMachineGroupRow[] {
    const groups = new Map<
      string,
      {
        id: string;
        machineCode: string;
        serialNumber: string;
        model: string;
        customer: string;
        customerId: string | null;
        province: string;
        total: number;
        installation: number;
        repair: number;
        maintenance: number;
        demo: number;
        deviceService: number;
        applicationSupport: number;
        lastWorkedAt: Date | null;
      }
    >();

    for (const row of rows) {
      const id = this.machineKey(row) || '__no_machine__';
      const current = groups.get(id) ?? {
        id,
        machineCode: this.machineKey(row)
          ? this.machineGroupLabel(row)
          : 'Chưa có máy liên kết',
        serialNumber: row.serialNumber,
        model: row.model,
        customer: row.customer,
        customerId: row.customerId,
        province: row.province,
        total: 0,
        installation: 0,
        repair: 0,
        maintenance: 0,
        demo: 0,
        deviceService: 0,
        applicationSupport: 0,
        lastWorkedAt: null,
      };
      current.total += 1;
      if (row.kind === 'installation') current.installation += 1;
      if (row.kind === 'repair') current.repair += 1;
      if (row.kind === 'maintenance') current.maintenance += 1;
      if (row.kind === 'demo') current.demo += 1;
      if (row.kind === 'deviceService') current.deviceService += 1;
      if (row.kind === 'applicationSupport') current.applicationSupport += 1;
      current.lastWorkedAt =
        !current.lastWorkedAt || row.date > current.lastWorkedAt
          ? row.date
          : current.lastWorkedAt;
      groups.set(id, current);
    }

    return [...groups.values()].sort(
      (first, second) =>
        second.total - first.total ||
        (second.lastWorkedAt?.getTime() ?? 0) -
          (first.lastWorkedAt?.getTime() ?? 0),
    );
  }

  private machineGroupLabel(row: WorkReportRow) {
    if (row.machineCode && row.machineCode !== '-') return row.machineCode;
    if (row.serialNumber && row.serialNumber !== '-') return row.serialNumber;
    return 'Chưa có máy';
  }

  private machineKey(row: WorkReportRow) {
    if (row.machineId) return `m:${row.machineId}`;
    if (row.serialNumber && row.serialNumber !== '-')
      return `s:${row.serialNumber}`;
    if (row.machineCode && row.machineCode !== '-')
      return `c:${row.machineCode}`;
    return null;
  }

  private customerKey(row: WorkReportRow) {
    if (row.customerId) return row.customerId;
    return row.customer && row.customer !== 'Chưa có khách hàng'
      ? row.customer
      : null;
  }

  private provinceKey(row: WorkReportRow) {
    return row.province && row.province !== 'Chưa có tỉnh'
      ? row.province
      : null;
  }

  private workRowEngineers(row: WorkReportRow) {
    if (row.engineers?.length) return row.engineers;
    if (row.engineerId && row.engineer && row.engineer !== 'Chưa phân công') {
      return [{ id: row.engineerId, name: row.engineer }];
    }
    return [];
  }

  private buildTechnicalEngineerDetails(
    rows: WorkReportRow[],
  ): TechnicalEngineerDetailRow[] {
    const engineerGroups = new Map<
      string,
      {
        id: string;
        label: string;
        total: number;
        installation: number;
        repair: number;
        maintenance: number;
        demo: number;
        deviceService: number;
        applicationSupport: number;
        customers: Set<string>;
        machines: Set<string>;
        lastWorkedAt: Date | null;
        allRows: WorkReportRow[];
      }
    >();
    const customerGroupsByEngineer = new Map<
      string,
      Map<
        string,
        {
          id: string;
          label: string;
          province: string;
          total: number;
          installation: number;
          repair: number;
          maintenance: number;
          demo: number;
          deviceService: number;
          applicationSupport: number;
          customers: Set<string>;
          machines: Set<string>;
          lastWorkedAt: Date | null;
          latestWork: WorkReportRow | null;
        }
      >
    >();

    for (const row of rows) {
      const participants = this.workRowEngineers(row);
      const engineerParticipants = participants.length
        ? participants
        : [{ id: 'unassigned', name: row.engineer || 'Chưa phân công' }];
      for (const participant of engineerParticipants) {
        const engineerKey = participant.id;
        const engineer = engineerGroups.get(engineerKey) ?? {
          id: engineerKey,
          label: participant.name || 'Chưa phân công',
          total: 0,
          installation: 0,
          repair: 0,
          maintenance: 0,
          demo: 0,
          deviceService: 0,
          applicationSupport: 0,
          customers: new Set<string>(),
          machines: new Set<string>(),
          lastWorkedAt: null,
          allRows: [],
        };

        this.addTechnicalRowToAggregate(engineer, row);
        engineer.allRows.push(row);
        engineerGroups.set(engineerKey, engineer);

        const customerKey = this.customerKey(row) || '__no_customer__';
        const customersForEngineer =
          customerGroupsByEngineer.get(engineerKey) ??
          new Map<
            string,
            {
              id: string;
              label: string;
              province: string;
              total: number;
              installation: number;
              repair: number;
              maintenance: number;
              demo: number;
              deviceService: number;
              applicationSupport: number;
              customers: Set<string>;
              machines: Set<string>;
              lastWorkedAt: Date | null;
              latestWork: WorkReportRow | null;
            }
          >();
        const customer = customersForEngineer.get(customerKey) ?? {
          id: customerKey,
          label: row.customer || 'Chưa có khách hàng',
          province: row.province || 'Chưa có tỉnh',
          total: 0,
          installation: 0,
          repair: 0,
          maintenance: 0,
          demo: 0,
          deviceService: 0,
          applicationSupport: 0,
          customers: new Set<string>(),
          machines: new Set<string>(),
          lastWorkedAt: null,
          latestWork: null,
        };

        this.addTechnicalRowToAggregate(customer, row);
        customer.latestWork =
          !customer.latestWork || row.date > customer.latestWork.date
            ? row
            : customer.latestWork;
        customersForEngineer.set(customerKey, customer);
        customerGroupsByEngineer.set(engineerKey, customersForEngineer);
      }
    }

    return [...engineerGroups.values()]
      .map((engineer) => ({
        id: engineer.id,
        label: engineer.label,
        total: engineer.total,
        installation: engineer.installation,
        repair: engineer.repair,
        maintenance: engineer.maintenance,
        demo: engineer.demo,
        deviceService: engineer.deviceService,
        applicationSupport: engineer.applicationSupport,
        customers: engineer.customers.size,
        machines: engineer.machines.size,
        lastWorkedAt: engineer.lastWorkedAt,
        customersList: [
          ...(customerGroupsByEngineer.get(engineer.id)?.values() ?? []),
        ]
          .map((customer) => ({
            id: customer.id,
            label: customer.label,
            province: customer.province,
            total: customer.total,
            installation: customer.installation,
            repair: customer.repair,
            maintenance: customer.maintenance,
            demo: customer.demo,
            deviceService: customer.deviceService,
            applicationSupport: customer.applicationSupport,
            customers: customer.customers.size,
            machines: customer.machines.size,
            lastWorkedAt: customer.lastWorkedAt,
            latestWork: customer.latestWork,
          }))
          .sort(
            (first, second) =>
              second.total - first.total ||
              first.label.localeCompare(second.label, 'vi'),
          ),
        recentWorks: engineer.allRows
          .sort((first, second) => second.date.getTime() - first.date.getTime())
          .slice(0, 8),
      }))
      .sort(
        (first, second) =>
          second.total - first.total ||
          first.label.localeCompare(second.label, 'vi'),
      );
  }

  private addTechnicalRowToAggregate(
    aggregate: {
      total: number;
      installation: number;
      repair: number;
      maintenance: number;
      demo: number;
      deviceService: number;
      applicationSupport: number;
      customers: Set<string>;
      machines: Set<string>;
      lastWorkedAt: Date | null;
    },
    row: WorkReportRow,
  ) {
    aggregate.total += 1;
    if (row.kind === 'installation') aggregate.installation += 1;
    if (row.kind === 'repair') aggregate.repair += 1;
    if (row.kind === 'maintenance') aggregate.maintenance += 1;
    if (row.kind === 'demo') aggregate.demo += 1;
    if (row.kind === 'deviceService') aggregate.deviceService += 1;
    if (row.kind === 'applicationSupport') aggregate.applicationSupport += 1;
    const customerKey = this.customerKey(row);
    const machineKey = this.machineKey(row);
    if (customerKey) aggregate.customers.add(customerKey);
    if (machineKey) aggregate.machines.add(machineKey);
    aggregate.lastWorkedAt =
      !aggregate.lastWorkedAt || row.date > aggregate.lastWorkedAt
        ? row.date
        : aggregate.lastWorkedAt;
  }

  private applicationSupportAccessWhere(
    user: RequestUser,
  ): Prisma.ApplicationSupportCaseWhereInput {
    if (user.roleName === 'admin' || user.roleName === 'manager') {
      return {
        OR: [
          { customer: customerTerritoryWhere(user) },
          { machine: { customer: customerTerritoryWhere(user) } },
          {
            AND: [
              { customerId: null },
              { OR: [{ machineId: null }, { machine: { customerId: null } }] },
              { engineer: { regionId: user.regionId } },
            ],
          },
        ],
      };
    }

    return { engineerId: user.id };
  }

  private groupWorkByCustomer(
    workRows: WorkReportRow[],
    assignedCustomers: Array<{
      id: string;
      name: string;
      shortName?: string | null;
      province?: string | null;
      region?: { name: string } | null;
      _count?: {
        machines: number;
        repairs: number;
        maintenances: number;
        machineInstallations: number;
      };
    }>,
  ) {
    const groups = new Map<
      string,
      {
        id: string;
        label: string;
        province: string;
        installations: number;
        repairs: number;
        maintenances: number;
        demos: number;
        machines: Set<string>;
        lastWorkedAt: Date | null;
        assigned: boolean;
      }
    >();

    for (const customer of assignedCustomers) {
      groups.set(customer.id, {
        id: customer.id,
        label: customer.shortName || customer.name,
        province: customer.province || customer.region?.name || 'Chưa có tỉnh',
        installations: 0,
        repairs: 0,
        maintenances: 0,
        demos: 0,
        machines: new Set<string>(),
        lastWorkedAt: null,
        assigned: true,
      });
    }

    for (const row of workRows) {
      const id = row.customerId || row.customer;
      const current = groups.get(id) ?? {
        id,
        label: row.customer,
        province: row.province,
        installations: 0,
        repairs: 0,
        maintenances: 0,
        demos: 0,
        machines: new Set<string>(),
        lastWorkedAt: null,
        assigned: false,
      };
      if (row.kind === 'installation') current.installations += 1;
      if (row.kind === 'repair') current.repairs += 1;
      if (row.kind === 'maintenance') current.maintenances += 1;
      if (row.kind === 'demo') current.demos += 1;
      const machineKey = this.machineKey(row);
      if (machineKey) current.machines.add(machineKey);
      current.lastWorkedAt =
        !current.lastWorkedAt || row.date > current.lastWorkedAt
          ? row.date
          : current.lastWorkedAt;
      groups.set(id, current);
    }

    return [...groups.values()]
      .map((item) => ({
        id: item.id,
        label: item.label,
        province: item.province,
        installations: item.installations,
        repairs: item.repairs,
        maintenances: item.maintenances,
        demos: item.demos,
        machines: item.machines.size,
        lastWorkedAt: item.lastWorkedAt,
        assigned: item.assigned,
      }))
      .sort((first, second) => {
        const firstTotal =
          first.installations + first.repairs + first.maintenances + first.demos;
        const secondTotal =
          second.installations + second.repairs + second.maintenances + second.demos;
        return (
          secondTotal - firstTotal ||
          first.label.localeCompare(second.label, 'vi')
        );
      });
  }

  private groupWorkByMachine(workRows: WorkReportRow[]) {
    const groups = new Map<
      string,
      {
        id: string;
        label: string;
        serialNumber: string;
        model: string;
        customerId: string | null;
        customer: string;
        province: string;
        installations: number;
        repairs: number;
        maintenances: number;
        demos: number;
        lastWorkedAt: Date | null;
        notes: string[];
      }
    >();

    for (const row of workRows) {
      const id = this.machineKey(row) || '__no_machine__';
      const current = groups.get(id) ?? {
        id,
        label: this.machineKey(row)
          ? row.machineCode !== '-'
            ? row.machineCode
            : row.serialNumber
          : 'Chưa có máy liên kết',
        serialNumber: row.serialNumber,
        model: row.model,
        customerId: row.customerId,
        customer: row.customer,
        province: row.province,
        installations: 0,
        repairs: 0,
        maintenances: 0,
        demos: 0,
        lastWorkedAt: null,
        notes: [],
      };
      if (row.kind === 'installation') current.installations += 1;
      if (row.kind === 'repair') current.repairs += 1;
      if (row.kind === 'maintenance') current.maintenances += 1;
      if (row.kind === 'demo') current.demos += 1;
      if (row.note) current.notes.push(row.note);
      current.lastWorkedAt =
        !current.lastWorkedAt || row.date > current.lastWorkedAt
          ? row.date
          : current.lastWorkedAt;
      groups.set(id, current);
    }

    return [...groups.values()]
      .map((item) => ({
        ...item,
        notes: item.notes.slice(0, 3),
      }))
      .sort(
        (first, second) =>
          (second.lastWorkedAt?.getTime() ?? 0) -
          (first.lastWorkedAt?.getTime() ?? 0),
      );
  }
}

function applicationSupportWorkTypeLabel(value: ApplicationSupportWorkType) {
  const labels: Record<ApplicationSupportWorkType, string> = {
    APP_SUPPORT: 'Ứng dụng xét nghiệm',
    REAGENT_SETUP: 'Cài hóa chất',
    QC_CALIBRATION: 'QC/Calib',
    LIS_HIS: 'LIS/HIS',
    TRAINING: 'Đào tạo',
    FOLLOW_UP: 'Theo dõi ứng dụng',
    OTHER: 'Hỗ trợ khác',
  };
  return labels[value] ?? value;
}
