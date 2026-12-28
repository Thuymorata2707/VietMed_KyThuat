import { sequenceCode } from '../common/sequence-code';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CustomerSalesChannel, CustomerStatus, CustomerType, Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { customerAccessWhere, isAdmin, isManager } from '../auth/access-scope';
import { assertPermission, PERMISSIONS } from '../auth/permissions';
import { pickChangedFields } from '../common/audit-changes';
import { PaginatedResult } from '../common/paginated-result.type';
import { RequestUser } from '../common/request-user.type';
import { normalizeCustomerName, normalizePhone } from '../common/normalize-phone';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { ListCustomersQueryDto } from './dto/list-customers-query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async create(dto: CreateCustomerDto, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.CUSTOMER_CREATE);
    if (!dto.name?.trim()) {
      throw new BadRequestException('Customer name is required');
    }
    this.validateCreateCustomer(dto);
    this.assertCanManageCustomerRegion(dto.regionId, actor);
    await this.assertCustomerProvinceAllowed(
      dto.provinceId,
      dto.province,
      actor,
    );
    this.validateOptionalPhone(dto.phone, 'Số điện thoại khách hàng');
    this.validateOptionalPhone(dto.contactPhone, 'Số điện thoại liên hệ');
    const customerType = dto.customerType ?? CustomerType.HOSPITAL;
    const dealerId = dto.dealerId?.trim() || null;
    if (customerType === CustomerType.DISTRIBUTOR && (dealerId || dto.salesChannel)) {
      throw new BadRequestException('A distributor cannot be assigned to another distributor');
    }
    const salesChannel = customerType === CustomerType.DISTRIBUTOR
      ? null
      : dealerId
        ? CustomerSalesChannel.DEALER
        : dto.salesChannel ?? CustomerSalesChannel.DIRECT;
    if (salesChannel === CustomerSalesChannel.DEALER && !dealerId) {
      throw new BadRequestException('Select the distributor that sold to this customer');
    }
    if (salesChannel === CustomerSalesChannel.DIRECT && dealerId) {
      throw new BadRequestException('Direct customers cannot be assigned to a distributor');
    }
    if (dealerId) await this.ensureDealerExists(dealerId);
    if (dto.regionId) await this.ensureRegionExists(dto.regionId);
    await this.ensureCustomerCodeIsAvailable(dto.customerCode);
    const province = await this.ensureProvinceExists(dto.provinceId);
    const engineerIds = this.normalizeEngineerIds([
      ...(dto.engineerIds ?? []),
      ...(dto.primaryEngineerId ? [dto.primaryEngineerId] : []),
    ]);
    await this.ensureEngineersExist(engineerIds);
    const contacts = this.normalizeContacts(dto.contacts, {
      name: dto.contactPerson,
      position: dto.contactPosition,
      phone: dto.contactPhone,
      email: dto.contactEmail,
    });
    const primaryContact = contacts.find((contact) => contact.isPrimary);
    await this.ensureCustomerIdentityIsAvailable(dto.name, dto.phone);

    return this.prisma.$transaction(async (tx) => {
      const customerCode =
        dto.customerCode?.trim() || (await this.generateCustomerCode(tx, dto));
      const created = await tx.customer.create({
        data: {
          customerCode,
          name: dto.name.trim(),
          shortName: dto.shortName?.trim() || null,
          hospitalName: dto.hospitalName?.trim() || null,
          customerType: dto.customerType ?? CustomerType.HOSPITAL,
          status: dto.status ?? CustomerStatus.ACTIVE,
          salesChannel,
          dealerId,
          taxCode: dto.taxCode?.trim() || null,
          email: this.normalizeOptionalEmail(dto.email),
          website: dto.website?.trim() || null,
          phone: normalizePhone(dto.phone),
          contactPerson: primaryContact?.name ?? dto.contactPerson?.trim() ?? null,
          contactPosition: primaryContact?.position ?? dto.contactPosition?.trim() ?? null,
          contactPhone: primaryContact?.phone ?? normalizePhone(dto.contactPhone),
          contactEmail: primaryContact?.email ?? this.normalizeOptionalEmail(dto.contactEmail),
          contacts: contacts.length ? { create: contacts } : undefined,
          province: province?.name || dto.province?.trim() || null,
          provinceId: province?.id || null,
          district: dto.district?.trim() || null,
          locality: dto.locality?.trim() || null,
          ward: dto.ward?.trim() || null,
          address: dto.address?.trim() || null,
          legacyAddress: dto.legacyAddress?.trim() || null,
          fullAddress: this.buildFullAddress(dto, province?.name),
          note: dto.note?.trim() || null,
          // Keep quick-created customers visible to the creating branch's
          // scoped admin/manager even when the quick form omits regionId.
          regionId: dto.regionId || actor?.regionId || null,
          primaryEngineerId: engineerIds[0] || null,
          engineers: engineerIds.length
            ? { connect: engineerIds.map((id) => ({ id })) }
            : undefined,
        },
        include: this.customerListInclude(),
      });

      await this.auditLogsService.create(
        {
          action: 'CREATE',
          entityType: 'Customer',
          entityId: created.id,
          actor,
          metadata: {
            customerCode: created.customerCode,
            name: created.name,
            regionId: created.regionId,
            status: created.status,
            primaryEngineerId: created.primaryEngineerId,
            engineerIds: engineerIds,
          },
        },
        tx,
      );

      return created;
    });
  }

  getOptions(user: RequestUser) {
    assertPermission(user, PERMISSIONS.CUSTOMER_READ);
    return this.prisma.customer.findMany({
      where: this.withAccessScope({}, user),
      select: {
        id: true,
        name: true,
        customerCode: true,
        province: true,
        phone: true,
        contactPerson: true,
        contactPhone: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async findAll(
    query: ListCustomersQueryDto,
    user?: RequestUser,
  ): Promise<PaginatedResult<unknown>> {
    assertPermission(user, PERMISSIONS.CUSTOMER_READ);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.withAccessScope(this.buildFindAllWhere(query), user);

    const [data, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        include: this.customerListInclude(),
        orderBy: {
          createdAt: 'desc',
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return this.toPaginatedResult(data, page, limit, total);
  }

  async getSummary(query: ListCustomersQueryDto, user?: RequestUser) {
    assertPermission(user, PERMISSIONS.CUSTOMER_READ);
    const where = this.withAccessScope(this.buildFindAllWhere(query), user);
    const [statuses, assigned, withMachines] = await Promise.all([
      this.prisma.customer.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.customer.count({
        where: {
          AND: [
            where,
            {
              OR: [
                { primaryEngineerId: { not: null } },
                { engineers: { some: {} } },
              ],
            },
          ],
        },
      }),
      this.prisma.customer.count({
        where: { AND: [where, { machines: { some: {} } }] },
      }),
    ]);

    const total = statuses.reduce((sum, row) => sum + row._count._all, 0);
    const active = statuses.find((row) => row.status === 'ACTIVE')?._count._all ?? 0;
    return { total, active, assigned, withMachines };
  }

  async getProvinceCounts(user?: RequestUser) {
    assertPermission(user, PERMISSIONS.CUSTOMER_READ);
    const accessScope = customerAccessWhere(user);
    const [byProvinceId, byProvinceName, byProvinceIdAndName] =
      await Promise.all([
        this.prisma.customer.groupBy({
          by: ['provinceId'],
          where: { AND: [accessScope, { provinceId: { not: null } }] },
          _count: { _all: true },
        }),
        this.prisma.customer.groupBy({
          by: ['province'],
          where: { AND: [accessScope, { province: { not: null } }] },
          _count: { _all: true },
        }),
        this.prisma.customer.groupBy({
          by: ['provinceId', 'province'],
          where: {
            AND: [
              accessScope,
              { provinceId: { not: null } },
              { province: { not: null } },
            ],
          },
          _count: { _all: true },
        }),
      ]);

    return {
      byProvinceId: byProvinceId.map((row) => ({
        provinceId: row.provinceId,
        count: row._count._all,
      })),
      byProvinceName: byProvinceName.map((row) => ({
        province: row.province,
        count: row._count._all,
      })),
      byProvinceIdAndName: byProvinceIdAndName.map((row) => ({
        provinceId: row.provinceId,
        province: row.province,
        count: row._count._all,
      })),
    };
  }

  async findOne(id: string, user?: RequestUser) {
    assertPermission(user, PERMISSIONS.CUSTOMER_READ);
    const customer = await this.prisma.customer.findFirst({
      where: this.withAccessScope({ id }, user),
      include: {
        ...this.customerListInclude(),
        dealerCustomers: {
          where: customerAccessWhere(user),
          orderBy: [{ name: 'asc' }],
          take: 100,
          select: {
            id: true,
            name: true,
            customerCode: true,
            customerType: true,
            status: true,
            province: true,
            phone: true,
            _count: { select: { machines: true } },
          },
        },
        machines: {
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            machineModel: {
              select: {
                id: true,
                code: true,
                name: true,
                displayName: true,
              },
            },
            demoLoans: {
              orderBy: { plannedHandoverAt: 'desc' },
              select: {
                id: true,
                code: true,
                ticketCode: true,
                status: true,
                plannedHandoverAt: true,
                expectedReturnAt: true,
                handedOverAt: true,
                returnedAt: true,
              },
            },
            primaryEngineer: { select: this.userSummarySelect() },
            installedBy: { select: this.userSummarySelect() },
            repairs: {
              orderBy: { reportedAt: 'desc' },
              take: 30,
              include: {
                engineer: { select: this.userSummarySelect() },
                workLogs: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                },
                usedParts: {
                  orderBy: [{ usedAt: 'asc' }, { createdAt: 'asc' }],
                },
                checklistItems: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                },
              },
            },
            maintenances: {
              orderBy: { scheduledDate: 'desc' },
              take: 30,
              include: {
                engineer: { select: this.userSummarySelect() },
                workLogs: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                },
                usedParts: {
                  orderBy: [{ usedAt: 'asc' }, { createdAt: 'asc' }],
                },
                checklistItems: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                },
              },
            },
            installations: {
              orderBy: { installedAt: 'desc' },
              take: 20,
              include: {
                installedBy: { select: this.userSummarySelect() },
                warrantyCard: true,
                workLogs: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                },
                usedParts: {
                  orderBy: [{ usedAt: 'asc' }, { createdAt: 'asc' }],
                },
                checklistItems: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                },
              },
            },
            inventoryMovements: {
              orderBy: { occurredAt: 'desc' },
              take: 30,
              include: {
                createdBy: { select: this.userSummarySelect() },
                customer: {
                  select: {
                    id: true,
                    name: true,
                    hospitalName: true,
                  },
                },
              },
            },
            accessories: {
              orderBy: { createdAt: 'desc' },
              include: {
                componentAccessory: {
                  include: {
                    component: {
                      select: {
                        id: true,
                        code: true,
                        name: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        repairs: {
          orderBy: { reportedAt: 'desc' },
          take: 50,
          include: {
            engineer: { select: this.userSummarySelect() },
            workLogs: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
            usedParts: {
              orderBy: [{ usedAt: 'asc' }, { createdAt: 'asc' }],
            },
            checklistItems: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
            machine: {
              select: {
                id: true,
                machineCode: true,
                serialNumber: true,
                modelName: true,
              },
            },
          },
        },
        maintenances: {
          orderBy: { scheduledDate: 'desc' },
          take: 50,
          include: {
            engineer: { select: this.userSummarySelect() },
            workLogs: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
            usedParts: {
              orderBy: [{ usedAt: 'asc' }, { createdAt: 'asc' }],
            },
            checklistItems: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
            machine: {
              select: {
                id: true,
                machineCode: true,
                serialNumber: true,
                modelName: true,
              },
            },
          },
        },
        machineInstallations: {
          orderBy: { installedAt: 'desc' },
          take: 50,
          include: {
            installedBy: { select: this.userSummarySelect() },
            warrantyCard: true,
            workLogs: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
            usedParts: {
              orderBy: [{ usedAt: 'asc' }, { createdAt: 'asc' }],
            },
            checklistItems: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
            machine: {
              select: {
                id: true,
                machineCode: true,
                serialNumber: true,
                modelName: true,
              },
            },
            plannedMachineModel: {
              select: {
                id: true,
                code: true,
                name: true,
                displayName: true,
              },
            },
            businessLine: {
              include: {
                productIndustry: true,
              },
            },
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    return {
      ...customer,
      directInstallations: customer.machineInstallations,
      directRepairs: customer.repairs,
      directMaintenances: customer.maintenances,
    };
  }

  async update(id: string, dto: UpdateCustomerDto, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.CUSTOMER_UPDATE);
    const current = await this.findOne(id, actor);
    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Customer name is required');
    }
    if (dto.phone !== undefined) {
      this.validateOptionalPhone(dto.phone, 'Số điện thoại khách hàng');
    }
    if (dto.contactPhone !== undefined) {
      this.validateOptionalPhone(dto.contactPhone, 'Số điện thoại liên hệ');
    }

    if (dto.regionId !== undefined && dto.regionId !== current.regionId) {
      this.assertCanManageCustomerRegion(dto.regionId, actor);
      if (dto.regionId) await this.ensureRegionExists(dto.regionId);
    }

    if (dto.customerCode) {
      await this.ensureCustomerCodeIsAvailable(dto.customerCode, id);
    }

    const province = dto.provinceId === undefined
      ? undefined
      : await this.ensureProvinceExists(dto.provinceId);
    if (dto.provinceId !== undefined || dto.province !== undefined) {
      await this.assertCustomerProvinceAllowed(
        dto.provinceId,
        dto.province,
        actor,
      );
    }

    const nextCustomerType = dto.customerType ?? current.customerType;
    const nextSalesChannel = nextCustomerType === CustomerType.DISTRIBUTOR
      ? null
      : dto.salesChannel ?? (dto.dealerId !== undefined
        ? (dto.dealerId?.trim() ? CustomerSalesChannel.DEALER : CustomerSalesChannel.DIRECT)
        : current.salesChannel);
    const nextDealerId = nextCustomerType === CustomerType.DISTRIBUTOR || nextSalesChannel === CustomerSalesChannel.DIRECT
      ? null
      : dto.dealerId === undefined
        ? current.dealer?.id ?? null
        : dto.dealerId?.trim() || null;
    if (nextCustomerType === CustomerType.DISTRIBUTOR && (dto.dealerId?.trim() || dto.salesChannel)) {
      throw new BadRequestException('A distributor cannot be assigned to another distributor');
    }
    if (nextSalesChannel === CustomerSalesChannel.DEALER && !nextDealerId) {
      throw new BadRequestException('Select the distributor that sold to this customer');
    }
    if (nextSalesChannel === CustomerSalesChannel.DIRECT && nextDealerId) {
      throw new BadRequestException('Direct customers cannot be assigned to a distributor');
    }
    if (nextDealerId) await this.ensureDealerExists(nextDealerId, id);

    const shouldReplaceEngineers =
      dto.engineerIds !== undefined || dto.primaryEngineerId !== undefined;
    const engineerIds = shouldReplaceEngineers
      ? this.normalizeEngineerIds([
          ...(dto.engineerIds ?? []),
          ...(dto.primaryEngineerId ? [dto.primaryEngineerId] : []),
        ])
      : undefined;
    if (engineerIds) await this.ensureEngineersExist(engineerIds);
    const contacts = dto.contacts === undefined
      ? undefined
      : this.normalizeContacts(dto.contacts);
    const primaryContact = contacts?.find((contact) => contact.isPrimary);
    await this.ensureCustomerIdentityIsAvailable(
      dto.name ?? current.name,
      dto.phone === undefined ? current.phone : dto.phone,
      id,
    );

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id },
        data: {
          customerCode:
            dto.customerCode === undefined
              ? undefined
              : dto.customerCode?.trim() || null,
          name: dto.name?.trim(),
          shortName:
            dto.shortName === undefined
              ? undefined
              : dto.shortName?.trim() || null,
          hospitalName:
            dto.hospitalName === undefined
              ? undefined
              : dto.hospitalName?.trim() || null,
          customerType: dto.customerType,
          status: dto.status,
          salesChannel: dto.salesChannel !== undefined || nextCustomerType === CustomerType.DISTRIBUTOR || dto.dealerId !== undefined
            ? nextSalesChannel
            : undefined,
          dealerId: dto.dealerId !== undefined || nextCustomerType === CustomerType.DISTRIBUTOR
            || dto.salesChannel === CustomerSalesChannel.DIRECT
            ? nextDealerId
            : undefined,
          taxCode:
            dto.taxCode === undefined ? undefined : dto.taxCode?.trim() || null,
          email:
            dto.email === undefined
              ? undefined
              : this.normalizeOptionalEmail(dto.email),
          website:
            dto.website === undefined ? undefined : dto.website?.trim() || null,
          phone: dto.phone === undefined ? undefined : normalizePhone(dto.phone),
          contactPerson: contacts !== undefined
            ? primaryContact?.name ?? null
            : dto.contactPerson === undefined ? undefined : dto.contactPerson?.trim() || null,
          contactPosition: contacts !== undefined
            ? primaryContact?.position ?? null
            : dto.contactPosition === undefined ? undefined : dto.contactPosition?.trim() || null,
          contactPhone: contacts !== undefined
            ? primaryContact?.phone ?? null
            : dto.contactPhone === undefined ? undefined : normalizePhone(dto.contactPhone),
          contactEmail: contacts !== undefined
            ? primaryContact?.email ?? null
            : dto.contactEmail === undefined ? undefined : this.normalizeOptionalEmail(dto.contactEmail),
          contacts: contacts === undefined
            ? undefined
            : { deleteMany: {}, create: contacts },
          province:
            province === undefined
              ? dto.province === undefined ? undefined : dto.province?.trim() || null
              : province?.name || null,
          provinceId:
            province === undefined ? undefined : province?.id || null,
          district:
            dto.district === undefined
              ? undefined
              : dto.district?.trim() || null,
          locality:
            dto.locality === undefined
              ? undefined
              : dto.locality?.trim() || null,
          ward: dto.ward === undefined ? undefined : dto.ward?.trim() || null,
          address:
            dto.address === undefined ? undefined : dto.address?.trim() || null,
          legacyAddress:
            dto.legacyAddress === undefined
              ? undefined
              : dto.legacyAddress?.trim() || null,
          fullAddress:
            dto.fullAddress === undefined
              ? undefined
              : dto.fullAddress?.trim() || null,
          note: dto.note === undefined ? undefined : dto.note?.trim() || null,
          regionId: dto.regionId === undefined ? undefined : dto.regionId || null,
          primaryEngineerId:
            engineerIds === undefined
              ? undefined
              : engineerIds[0] || null,
          engineers:
            engineerIds === undefined
              ? undefined
              : { set: engineerIds.map((engineerId) => ({ id: engineerId })) },
        },
        include: this.customerListInclude(),
      });

      await this.auditLogsService.create(
        {
          action: 'UPDATE',
          entityType: 'Customer',
          entityId: id,
          actor,
          changes: pickChangedFields(current, updated, [
            'customerCode',
            'name',
            'shortName',
            'hospitalName',
            'customerType',
            'salesChannel',
            'dealerId',
            'status',
            'taxCode',
            'email',
            'website',
            'phone',
            'contactPerson',
            'contactPosition',
            'contactPhone',
            'contactEmail',
            'province',
            'district',
            'locality',
            'ward',
            'address',
            'legacyAddress',
            'fullAddress',
            'note',
            'regionId',
            'primaryEngineerId',
            'engineers',
          ]),
        },
        tx,
      );

      return updated;
    });
  }

  async remove(id: string, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.CUSTOMER_DELETE);
    const customer = await this.prisma.customer.findFirst({
      where: this.withAccessScope({ id }, actor),
      include: {
        _count: {
          select: {
            machines: true,
            inventoryMovements: true,
            machineInstallations: true,
            demoLoans: true,
            warrantyCards: true,
            repairs: true,
            maintenances: true,
            deviceServiceTickets: true,
            applicationSupportCases: true,
            accessoryStockMovements: true,
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    if (Object.values(customer._count).some((count) => count > 0)) {
      throw new BadRequestException(
        'Cannot delete customer with linked machines or operational history',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.customer.delete({
        where: { id },
      });

      await this.auditLogsService.create(
        {
          action: 'DELETE',
          entityType: 'Customer',
          entityId: id,
          actor,
          metadata: {
            customerCode: customer.customerCode,
            name: customer.name,
            regionId: customer.regionId,
          },
        },
        tx,
      );
    });

    return { deleted: true };
  }

  getTypes() {
    return Object.values(CustomerType);
  }

  getStatuses() {
    return Object.values(CustomerStatus);
  }

  private validateCreateCustomer(dto: CreateCustomerDto) {
    if (!dto.name?.trim()) {
      throw new BadRequestException('name is required');
    }
  }

  private withAccessScope(
    where: Prisma.CustomerWhereInput,
    user?: RequestUser,
  ): Prisma.CustomerWhereInput {
    return {
      AND: [where, customerAccessWhere(user)],
    };
  }

  private assertCanManageCustomerRegion(
    targetRegionId: string | null | undefined,
    actor?: RequestUser,
  ) {
    if (!actor || (!isAdmin(actor) && !isManager(actor))) return;
    if (
      !actor.regionId ||
      (targetRegionId !== undefined && targetRegionId !== actor.regionId)
    ) {
      throw new ForbiddenException(
        'Chỉ được phép quản lý khách hàng trong khu vực được phân quyền.',
      );
    }
    if (targetRegionId === null) {
      throw new ForbiddenException(
        'Không được bỏ gán khu vực của khách hàng.',
      );
    }
  }

  private async assertCustomerProvinceAllowed(
    provinceId: string | null | undefined,
    provinceName: string | null | undefined,
    actor?: RequestUser,
  ) {
    if (!actor || (!isAdmin(actor) && !isManager(actor))) return;
    const branchCode = actor.regionCode?.toUpperCase();
    if (branchCode !== 'HN' && branchCode !== 'HCM') return;
    if (!provinceId?.trim() && !provinceName?.trim()) return;

    const province = provinceId?.trim()
      ? await this.prisma.province.findUnique({
          where: { id: provinceId.trim() },
          select: { branch: { select: { code: true } } },
        })
      : await this.prisma.province.findFirst({
          where: { name: provinceName!.trim() },
          select: { branch: { select: { code: true } } },
        });
    if (province?.branch?.code !== branchCode) {
      throw new ForbiddenException(
        'Tài khoản chỉ được tạo hoặc sửa khách hàng thuộc chi nhánh được phân quyền.',
      );
    }
  }

  private async ensureRegionExists(regionId: string) {
    const region = await this.prisma.region.findUnique({
      where: { id: regionId },
    });

    if (!region) {
      throw new BadRequestException('Region does not exist');
    }
  }

  private async ensureDealerExists(dealerId: string, customerId?: string) {
    if (dealerId === customerId) {
      throw new BadRequestException('A customer cannot be its own distributor');
    }
    const dealer = await this.prisma.customer.findUnique({
      where: { id: dealerId },
      select: { id: true, customerType: true },
    });
    if (!dealer || dealer.customerType !== CustomerType.DISTRIBUTOR) {
      throw new BadRequestException('The selected distributor does not exist');
    }
  }

  private async ensureEngineerExists(userId?: string | null) {
    if (!userId?.trim()) {
      return;
    }

    const user = await this.prisma.user.findFirst({
      where: {
        id: userId.trim(),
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
    });

    if (!user) {
      throw new BadRequestException('Engineer does not exist');
    }
  }

  private normalizeEngineerIds(values: Array<string | null | undefined>) {
    return [...new Set(values.map((value) => value?.trim()).filter(Boolean) as string[])];
  }

  private async ensureEngineersExist(userIds: string[]) {
    await Promise.all(userIds.map((userId) => this.ensureEngineerExists(userId)));
  }

  private async ensureCustomerCodeIsAvailable(
    customerCode?: string | null,
    currentCustomerId?: string,
  ) {
    if (!customerCode?.trim()) {
      return;
    }

    const customer = await this.prisma.customer.findUnique({
      where: {
        customerCode: customerCode.trim(),
      },
    });

    if (customer && customer.id !== currentCustomerId) {
      throw new ConflictException('Customer code already exists');
    }
  }

  private async ensureCustomerIdentityIsAvailable(
    name: string,
    phone: string | null | undefined,
    currentCustomerId?: string,
  ) {
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) return;

    const candidates = await this.prisma.customer.findMany({
      // Legacy rows may store +84 prefixes or punctuation, and names may differ
      // only by accents. Fetch a narrow phone-suffix candidate set, then compare
      // both fields with the same normalizers used by the import checker.
      where: {
        phone: { contains: normalizedPhone.slice(-7) },
      },
      select: { id: true, name: true, phone: true },
    });
    const normalizedName = normalizeCustomerName(name);
    const duplicate = candidates.find(
      (customer) =>
        customer.id !== currentCustomerId &&
        normalizeCustomerName(customer.name) === normalizedName &&
        normalizePhone(customer.phone) === normalizedPhone,
    );
    if (duplicate) {
      throw new ConflictException(
        'Khách hàng đã tồn tại với cùng tên và số điện thoại.',
      );
    }
  }

  private async generateCustomerCode(
    tx: Prisma.TransactionClient,
    dto: CreateCustomerDto,
  ) {
    const region = dto.regionId
      ? await tx.region.findUnique({
          where: { id: dto.regionId },
          select: { code: true },
        })
      : null;
    const prefix = [
      this.customerTypePrefix(dto.customerType),
      this.normalizeCodeSegment(region?.code || dto.province || 'KH'),
    ].join('-');
    return sequenceCode(tx, 'customer', prefix, 3, false);
  }

  private customerTypePrefix(type?: CustomerType) {
    if (type === CustomerType.HOSPITAL) return 'BV';
    if (type === CustomerType.CLINIC) return 'PK';
    if (type === CustomerType.HEALTH_CENTER) return 'TTYT';
    if (type === CustomerType.LAB) return 'XN';
    if (type === CustomerType.DISTRIBUTOR) return 'NPP';
    if (type === CustomerType.UNIVERSITY) return 'DH';
    if (type === CustomerType.COMPANY) return 'CTY';
    return 'KH';
  }

  private normalizeCodeSegment(value: string) {
    const normalized = value
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/Đ/g, 'D')
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-');

    return normalized || 'KH';
  }

  private normalizeOptionalEmail(email?: string | null): string | null {
    return email?.trim().toLowerCase() || null;
  }

  private validateOptionalPhone(value: string | null | undefined, label: string) {
    if (value?.trim() && !normalizePhone(value)) {
      throw new BadRequestException(`${label} phải chứa ít nhất một chữ số.`);
    }
  }

  private buildFindAllWhere(
    query: ListCustomersQueryDto,
  ): Prisma.CustomerWhereInput {
    const search = query.search?.trim();
    const filters: Prisma.CustomerWhereInput[] = [];

    if (query.primaryEngineerId) {
      filters.push({
        OR: [
          { primaryEngineerId: query.primaryEngineerId },
          { engineers: { some: { id: query.primaryEngineerId } } },
        ],
      });
    }

    if (query.branchId) {
      filters.push({ provinceRef: { is: { branchId: query.branchId } } });
    }

    if (query.provinceId || query.province?.trim()) {
      filters.push({
        OR: [
          query.provinceId ? { provinceId: query.provinceId } : undefined,
          query.province?.trim() ? { province: query.province.trim() } : undefined,
        ].filter(Boolean) as Prisma.CustomerWhereInput[],
      });
    }

    if (search) {
      filters.push({
        OR: [
          { customerCode: { contains: search } },
          { name: { contains: search } },
          { shortName: { contains: search } },
          { hospitalName: { contains: search } },
          { phone: { contains: search } },
          { taxCode: { contains: search } },
          { contactPerson: { contains: search } },
          { fullAddress: { contains: search } },
          { dealer: { is: { name: { contains: search } } } },
        ],
      });
    }

    return {
      status: query.status,
      customerType: query.customerType,
      dealerId: query.dealerId,
      regionId: query.regionId,
      provinceId: query.provinceId,
      AND: filters.length ? filters : undefined,
    };
  }

  private toPaginatedResult<T>(
    data: T[],
    page: number,
    limit: number,
    total: number,
  ): PaginatedResult<T> {
    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private buildFullAddress(dto: CreateCustomerDto, provinceName?: string): string | null {
    if (dto.fullAddress?.trim()) {
      return dto.fullAddress.trim();
    }

    const addressParts = [dto.address, dto.locality, dto.ward, dto.district, provinceName || dto.province]
      .map((part) => part?.trim())
      .filter(Boolean);

    return addressParts.length ? addressParts.join(', ') : null;
  }

  private userSummarySelect() {
    return {
      id: true,
      email: true,
      fullName: true,
      phone: true,
    } satisfies Prisma.UserSelect;
  }

  private customerListInclude() {
    return {
      dealer: {
        select: { id: true, name: true, customerCode: true },
      },
      contacts: {
        orderBy: [{ isPrimary: 'desc' as const }, { name: 'asc' as const }],
      },
      region: true,
      provinceRef: { include: { branch: true } },
      primaryEngineer: {
        select: this.userSummarySelect(),
      },
      engineers: {
        select: this.userSummarySelect(),
        orderBy: { fullName: 'asc' },
      },
      _count: {
        select: {
          machines: true,
          machineInstallations: true,
          dealerCustomers: true,
        },
      },
    } satisfies Prisma.CustomerInclude;
  }

  private normalizeContacts(
    contacts: CreateCustomerDto['contacts'],
    fallback?: {
      name?: string | null;
      position?: string | null;
      phone?: string | null;
      email?: string | null;
    },
  ) {
    const source = contacts ?? (fallback && Object.values(fallback).some((value) => value?.trim())
      ? [{ ...fallback, name: fallback.name?.trim() || 'Liên hệ chính', isPrimary: true }]
      : []);
    const normalized = source
      .map((contact) => {
        const name = contact.name.trim();
        const position = contact.position?.trim() || null;
        const phoneText = contact.phone?.trim() || '';
        const email = this.normalizeOptionalEmail(contact.email);
        if (!name && (position || phoneText || email)) {
          throw new BadRequestException(
            'Hãy nhập họ tên cho người liên hệ có thông tin hoặc xóa dòng đó.',
          );
        }
        this.validateOptionalPhone(contact.phone, 'Số điện thoại liên hệ');
        return {
          name,
          position,
          phone: normalizePhone(contact.phone),
          email,
          isPrimary: Boolean(contact.isPrimary),
        };
      })
      .filter((contact) => contact.name);
    if (!normalized.length) return normalized;
    const primaryIndex = Math.max(0, normalized.findIndex((contact) => contact.isPrimary));
    return normalized.map((contact, index) => ({ ...contact, isPrimary: index === primaryIndex }));
  }

  private async ensureProvinceExists(provinceId?: string | null) {
    if (!provinceId?.trim()) return null;
    const province = await this.prisma.province.findUnique({
      where: { id: provinceId.trim() },
      select: { id: true, name: true },
    });
    if (!province) throw new BadRequestException('Province does not exist');
    return province;
  }
}
