import { sequenceCode } from '../common/sequence-code';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MachineInventoryStatus,
  MachineProductCategory,
  MachineStatus,
  OperationalCreatedSource,
  OperationalDataStatus,
  Prisma,
} from '@prisma/client';
import { PaginatedResult } from '../common/paginated-result.type';
import { RequestUser } from '../common/request-user.type';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { isEngineer, machineAccessWhere } from '../auth/access-scope';
import { assertPermission, PERMISSIONS } from '../auth/permissions';
import { pickChangedFields } from '../common/audit-changes';
import { normalizeCodeSegment } from '../common/code-format';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMachineDto } from './dto/create-machine.dto';
import { ListMachinesQueryDto } from './dto/list-machines-query.dto';
import {
  CreateMachineAccessoryDto,
  UpdateMachineAccessoryDto,
} from './dto/machine-accessory.dto';
import {
  UpdateMachineAccessoryItemDto,
  UpdateMachineDto,
} from './dto/update-machine.dto';
import { validateMachineState } from './machine-state.rules';
import {
  assertSerialNumbersAvailable,
  claimAccessorySerialNumber,
  claimMachineSerialNumber,
  releaseAccessorySerialNumber,
  releaseMachineSerialNumber,
} from './serial-number-availability';

@Injectable()
export class MachinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async create(dto: CreateMachineDto, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.MACHINE_CREATE);
    const input = this.applyCreateDefaults(dto, actor);
    this.validateCreateMachine(input);
    const machineModel = await this.ensureMachineModelExists(
      input.machineModelId,
    );
    input.machineCode =
      input.machineCode?.trim() ||
      (await this.generateMachineCode(
        machineModel?.code ??
          machineModel?.name ??
          input.modelName ??
          input.name ??
          'MAY',
      ));
    await this.ensureCustomerExists(input.customerId);
    await this.ensureSerialNumberIsAvailable(input.serialNumber);
    await this.ensureMachineCodeIsAvailable(input.machineCode);
    await this.ensureEngineerExists(input.installedById);
    await this.ensureEngineerExists(input.primaryEngineerId);
    await this.ensureBusinessLineExists(
      machineModel?.businessLineId ?? input.businessLineId,
    );
    const accessoryInputs = await this.prepareAccessoryInputs(
      this.includeModelAccessoryTemplates(input.accessories ?? [], machineModel),
      machineModel?.id ?? null,
    );
    await assertSerialNumbersAvailable(this.prisma, [
      { serialNumber: input.serialNumber, kind: 'máy' },
      ...accessoryInputs.map((accessory) => ({
        serialNumber: accessory.serialNumber,
        kind: 'phụ kiện' as const,
      })),
    ]);

    const status = input.status ?? MachineStatus.ACTIVE;
    const inventoryStatus =
      input.inventoryStatus ?? MachineInventoryStatus.IN_STOCK;
    const reviewFields = this.resolveCreateReviewFields(input, actor);
    const customerId = input.customerId || null;

    validateMachineState(status, inventoryStatus, customerId);

    return this.prisma.$transaction(
      async (tx) => {
        const created = await tx.machine.create({
          data: {
            machineCode: input.machineCode?.trim() || null,
            serialNumber: this.normalizeSerialNumber(input.serialNumber),
            name: input.name?.trim() || null,
            imageUrl: input.imageUrl?.trim() || null,
            modelName:
              machineModel?.name ??
              input.modelName?.trim() ??
              input.name?.trim() ??
              'Chưa xác định',
            version: input.version?.trim() || null,
            manufacturer:
              machineModel?.manufacturer ?? input.manufacturer?.trim() ?? '',
            productCategory:
              machineModel?.productCategory ??
              input.productCategory ??
              MachineProductCategory.OTHER,
            productLine:
              machineModel?.productLine ?? input.productLine?.trim() ?? null,
            status,
            inventoryStatus,
            dataStatus: reviewFields.dataStatus,
            createdSource: reviewFields.createdSource,
            manufacturingDate: this.parseOptionalDate(input.manufacturingDate),
            warehouseImportDate: this.parseOptionalDate(
              input.warehouseImportDate,
            ),
            installDate: this.parseOptionalDate(input.installDate),
            warrantyStartDate: this.parseOptionalDate(input.warrantyStartDate),
            warrantyEndDate: this.parseOptionalDate(input.warrantyEndDate),
            businessLineId:
              machineModel?.businessLineId ?? input.businessLineId ?? null,
            machineModelId: machineModel?.id ?? null,
            customerId,
            installedById: input.installedById || null,
            primaryEngineerId: input.primaryEngineerId || null,
          },
          include: this.defaultInclude(),
        });
        await claimMachineSerialNumber(tx, created.serialNumber, created.id);

        if (accessoryInputs.length) {
          await tx.machineAccessory.createMany({
            data: accessoryInputs.map((accessory) => ({
              ...accessory,
              machineId: created.id,
            })),
          });
          const createdAccessories = await tx.machineAccessory.findMany({
            where: { machineId: created.id, serialNumber: { not: null } },
            select: { id: true, serialNumber: true },
          });
          for (const accessory of createdAccessories) {
            await claimAccessorySerialNumber(tx, accessory.serialNumber, accessory.id);
          }
        }
        await this.refreshMachineAccessoriesSnapshot(tx, created.id);

        await this.auditLogsService.create(
          {
            action: 'CREATE',
            entityType: 'Machine',
            entityId: created.id,
            actor,
            metadata: {
              machineCode: created.machineCode,
              serialNumber: created.serialNumber,
              customerId: created.customerId,
              status: created.status,
              inventoryStatus: created.inventoryStatus,
              dataStatus: created.dataStatus,
              createdSource: created.createdSource,
            },
          },
          tx,
        );

        return tx.machine.findUnique({
          where: { id: created.id },
          include: {
            ...this.defaultInclude(),
            accessories: this.machineAccessoriesRelationInclude(),
          },
        });
      },
      { timeout: 20_000 },
    );
  }

  getOptions(user: RequestUser) {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    return this.prisma.machine.findMany({
      where: this.withAccessScope({}, user),
      select: {
        id: true,
        machineCode: true,
        serialNumber: true,
        modelName: true,
        name: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async findAll(
    query: ListMachinesQueryDto,
    user?: RequestUser,
  ): Promise<PaginatedResult<unknown>> {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = this.withAccessScope(this.buildFindAllWhere(query), user);

    if (query.countOnly === '1') {
      const total = await this.prisma.machine.count({ where });
      return this.toPaginatedResult([], page, limit, total);
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.machine.findMany({
        where,
        include: {
          ...this.defaultInclude(),
          accessories: this.machineAccessoriesRelationInclude(),
        },
        orderBy:
          query.inventoryStatus === MachineInventoryStatus.INSTALLED
            ? [{ installDate: 'desc' }, { createdAt: 'desc' }]
            : { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.machine.count({ where }),
    ]);

    return this.toPaginatedResult(data, page, limit, total);
  }

  async getCatalogOverview(user: RequestUser) {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    const industryFields = {
      id: true, code: true, name: true, expertiseGroup: true, status: true,
    } as const;
    const [industries, businessLines, models, groups] = await Promise.all([
      this.prisma.productIndustry.findMany({
        select: industryFields,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.businessLine.findMany({
        select: {
          id: true, code: true, name: true, imageUrl: true, manufacturer: true,
          productCategory: true, countryOfOrigin: true, note: true,
          productIndustry: { select: industryFields },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.machineModel.findMany({
        select: {
          id: true, code: true, name: true, displayName: true, status: true,
          businessLineId: true, manufacturer: true, countryOfOrigin: true,
          productCategory: true, productLine: true, note: true,
        },
        orderBy: [{ businessLine: { name: 'asc' } }, { name: 'asc' }],
      }),
      this.prisma.machine.groupBy({
        by: ['machineModelId', 'inventoryStatus'],
        where: this.withAccessScope({ machineModelId: { not: null } }, user),
        _count: { _all: true },
      }),
    ]);

    const lines = new Map(businessLines.map((line) => [line.id, line]));
    const stockByModel = Object.fromEntries(
      models.map(({ id }) => [id, { inStock: 0, total: 0 }]),
    );
    for (const group of groups) {
      if (!group.machineModelId) continue;
      const stock = stockByModel[group.machineModelId];
      if (!stock) continue;
      stock.total += group._count._all;
      if (group.inventoryStatus === MachineInventoryStatus.IN_STOCK) {
        stock.inStock += group._count._all;
      }
    }
    return {
      industries,
      businessLines,
      models: models.map((model) => ({
        ...model,
        businessLine: lines.get(model.businessLineId),
      })),
      stockByModel,
    };
  }

  async getInventorySummary(user?: RequestUser) {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    const where = this.withAccessScope({}, user);
    const groups = await this.prisma.machine.groupBy({
      by: ['inventoryStatus', 'status'],
      where,
      _count: { _all: true },
    });
    const counts: Partial<Record<MachineInventoryStatus, number>> = {};
    let total = 0;
    let returnedRepairing = 0;
    for (const { inventoryStatus, status, _count } of groups) {
      total += _count._all;
      counts[inventoryStatus] = (counts[inventoryStatus] ?? 0) + _count._all;
      if (inventoryStatus === MachineInventoryStatus.RETURNED && status === MachineStatus.REPAIRING) {
        returnedRepairing += _count._all;
      }
    }
    return {
      total,
      byInventoryStatus: counts,
      returnedRepairing,
    };
  }

  async findOne(id: string, user?: RequestUser) {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    const machine = await this.prisma.machine.findFirst({
      where: this.withAccessScope({ id }, user),
      include: {
        ...this.defaultInclude(),
        repairs: {
          include: {
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            customer: true,
            usedParts: {
              orderBy: { usedAt: 'desc' as const },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
        maintenances: {
          include: {
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            customer: true,
            usedParts: {
              orderBy: { usedAt: 'desc' as const },
            },
          },
          orderBy: {
            scheduledDate: 'desc',
          },
        },
        inventoryMovements: {
          include: {
            customer: true,
            createdBy: {
              select: {
                id: true,
                email: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            occurredAt: 'desc',
          },
        },
        deviceServiceTickets: {
          include: {
            customer: true,
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            usedParts: {
              orderBy: { usedAt: 'desc' as const },
            },
          },
          orderBy: {
            receivedAt: 'desc',
          },
        },
        applicationSupportCases: {
          include: {
            customer: true,
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
          },
          orderBy: {
            supportedAt: 'desc',
          },
        },
        installations: {
          include: {
            customer: true,
            businessLine: true,
            installedBy: {
              select: {
                id: true,
                email: true,
                fullName: true,
                phone: true,
              },
            },
            warrantyCard: true,
          },
          orderBy: {
            installedAt: 'desc',
          },
        },
        demoLoans: {
          include: {
            customer: { select: { id: true, name: true, hospitalName: true } },
            engineer: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { plannedHandoverAt: 'desc' },
        },
        warrantyCards: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        accessories: this.machineAccessoriesRelationInclude(),
      },
    });

    if (!machine) {
      throw new NotFoundException('Machine not found');
    }

    return machine;
  }

  async findBySerialNumber(serialNumber: string, user?: RequestUser) {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    const machine = await this.prisma.machine.findFirst({
      where: this.withAccessScope(
        {
          serialNumber: this.normalizeSerialNumber(serialNumber),
        },
        user,
      ),
      include: {
        ...this.defaultInclude(),
        repairs: {
          include: {
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            customer: true,
            usedParts: {
              orderBy: { usedAt: 'desc' as const },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
        maintenances: {
          include: {
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            customer: true,
            usedParts: {
              orderBy: { usedAt: 'desc' as const },
            },
          },
          orderBy: {
            scheduledDate: 'desc',
          },
        },
        inventoryMovements: {
          include: {
            customer: true,
            createdBy: {
              select: {
                id: true,
                email: true,
                fullName: true,
              },
            },
          },
          orderBy: {
            occurredAt: 'desc',
          },
        },
        deviceServiceTickets: {
          include: {
            customer: true,
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            usedParts: {
              orderBy: { usedAt: 'desc' as const },
            },
          },
          orderBy: {
            receivedAt: 'desc',
          },
        },
        applicationSupportCases: {
          include: {
            customer: true,
            engineer: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
          },
          orderBy: {
            supportedAt: 'desc',
          },
        },
        installations: {
          include: {
            customer: true,
            businessLine: true,
            installedBy: {
              select: {
                id: true,
                email: true,
                fullName: true,
                phone: true,
              },
            },
            warrantyCard: true,
          },
          orderBy: {
            installedAt: 'desc',
          },
        },
        warrantyCards: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        accessories: this.machineAccessoriesRelationInclude(),
      },
    });

    if (!machine) {
      throw new NotFoundException('Machine not found');
    }

    return machine;
  }

  async findAccessories(machineId: string, user?: RequestUser) {
    assertPermission(user, PERMISSIONS.MACHINE_READ);
    await this.ensureMachineCanBeRead(machineId, user);

    return this.prisma.machineAccessory.findMany({
      where: { machineId },
      include: this.machineAccessoriesInclude(),
      orderBy: [{ name: 'asc' }, { serialNumber: 'asc' }],
    });
  }

  async createAccessory(
    machineId: string,
    dto: CreateMachineAccessoryDto,
    actor?: RequestUser,
  ) {
    assertPermission(actor, PERMISSIONS.MACHINE_UPDATE);
    const machine = await this.ensureMachineCanBeRead(machineId, actor);
    const [accessoryInput] = await this.prepareAccessoryInputs(
      [dto],
      machine.machineModelId,
    );

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.machineAccessory.create({
        data: {
          ...accessoryInput,
          machineId,
        },
        include: this.machineAccessoriesInclude(),
      });
      await claimAccessorySerialNumber(tx, created.serialNumber, created.id);
      await this.refreshMachineAccessoriesSnapshot(tx, machineId);

      await this.auditLogsService.create(
        {
          action: 'ADD_ACCESSORY',
          entityType: 'Machine',
          entityId: machineId,
          actor,
          metadata: {
            accessoryId: created.id,
            name: created.name,
            serialNumber: created.serialNumber,
          },
        },
        tx,
      );

      return created;
    });
  }

  async updateAccessory(
    machineId: string,
    accessoryId: string,
    dto: UpdateMachineAccessoryDto,
    actor?: RequestUser,
  ) {
    assertPermission(actor, PERMISSIONS.MACHINE_UPDATE);
    const machine = await this.ensureMachineCanBeRead(machineId, actor);
    const current = await this.prisma.machineAccessory.findFirst({
      where: { id: accessoryId, machineId },
      include: this.machineAccessoriesInclude(),
    });

    if (!current) {
      throw new NotFoundException('Machine accessory not found');
    }

    const componentAccessory =
      dto.componentAccessoryId === undefined
        ? undefined
        : await this.ensureComponentAccessoryBelongsToModel(
            dto.componentAccessoryId,
            machine.machineModelId,
          );

    const nextSerialNumber =
      dto.serialNumber === undefined
        ? undefined
        : this.normalizeOptionalSerialNumber(dto.serialNumber);

    if (nextSerialNumber) {
      await this.ensureAccessorySerialNumberIsAvailable(
        nextSerialNumber,
        accessoryId,
      );
    }

    const nextName =
      dto.name?.trim() ||
      componentAccessory?.name ||
      (dto.componentAccessoryId === null ? current.name : undefined);

    if (dto.componentAccessoryId === null && !nextName?.trim()) {
      throw new BadRequestException('Accessory name is required');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.machineAccessory.update({
        where: { id: accessoryId },
        data: {
          componentAccessoryId:
            dto.componentAccessoryId === undefined
              ? undefined
              : (componentAccessory?.id ?? null),
          code:
            dto.code === undefined
              ? componentAccessory?.code
              : dto.code?.trim() || null,
          name: nextName,
          serialNumber: nextSerialNumber,
          description:
            dto.description === undefined
              ? undefined
              : dto.description?.trim() || null,
          note: dto.note === undefined ? undefined : dto.note?.trim() || null,
        },
        include: this.machineAccessoriesInclude(),
      });
      if (current.serialNumber !== updated.serialNumber) {
        await releaseAccessorySerialNumber(tx, current.serialNumber, current.id);
        await claimAccessorySerialNumber(tx, updated.serialNumber, updated.id);
      }
      await this.refreshMachineAccessoriesSnapshot(tx, machineId);

      await this.auditLogsService.create(
        {
          action: 'UPDATE_ACCESSORY',
          entityType: 'Machine',
          entityId: machineId,
          actor,
          changes: pickChangedFields(current, updated, [
            'componentAccessoryId',
            'code',
            'name',
            'serialNumber',
            'description',
            'note',
          ]),
        },
        tx,
      );

      return updated;
    });
  }

  async removeAccessory(
    machineId: string,
    accessoryId: string,
    actor?: RequestUser,
  ) {
    assertPermission(actor, PERMISSIONS.MACHINE_UPDATE);
    await this.ensureMachineCanBeRead(machineId, actor);
    const accessory = await this.prisma.machineAccessory.findFirst({
      where: { id: accessoryId, machineId },
    });

    if (!accessory) {
      throw new NotFoundException('Machine accessory not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.machineAccessory.delete({ where: { id: accessoryId } });
      await releaseAccessorySerialNumber(tx, accessory.serialNumber, accessory.id);
      await this.refreshMachineAccessoriesSnapshot(tx, machineId);

      await this.auditLogsService.create(
        {
          action: 'REMOVE_ACCESSORY',
          entityType: 'Machine',
          entityId: machineId,
          actor,
          metadata: {
            accessoryId,
            name: accessory.name,
            serialNumber: accessory.serialNumber,
          },
        },
        tx,
      );
    });

    return { deleted: true };
  }

  async update(id: string, dto: UpdateMachineDto, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.MACHINE_UPDATE);
    const currentMachine = await this.findOne(id, actor);
    const machineModel =
      dto.machineModelId === undefined
        ? undefined
        : await this.ensureMachineModelExists(dto.machineModelId);

    if (dto.customerId) {
      await this.ensureCustomerExists(dto.customerId);
    }

    if (dto.serialNumber) {
      await this.ensureSerialNumberIsAvailable(dto.serialNumber, id);
    }

    if (dto.installedById) {
      await this.ensureEngineerExists(dto.installedById);
    }

    if (dto.primaryEngineerId) {
      await this.ensureEngineerExists(dto.primaryEngineerId);
    }

    const nextBusinessLineId =
      machineModel?.businessLineId ??
      (dto.machineModelId === null ? dto.businessLineId : undefined) ??
      dto.businessLineId;

    if (nextBusinessLineId) {
      await this.ensureBusinessLineExists(nextBusinessLineId);
    }

    const nextInstallDate =
      dto.installDate === undefined
        ? undefined
        : this.parseOptionalDate(dto.installDate);
    const nextWarrantyStartDate =
      dto.warrantyStartDate === undefined
        ? undefined
        : this.parseOptionalDate(dto.warrantyStartDate);
    const nextWarrantyEndDate =
      dto.warrantyEndDate === undefined
        ? undefined
        : this.parseOptionalDate(dto.warrantyEndDate);
    const effectiveWarrantyStartDate =
      nextWarrantyStartDate === undefined
        ? currentMachine.warrantyStartDate
        : nextWarrantyStartDate;
    const effectiveWarrantyEndDate =
      nextWarrantyEndDate === undefined
        ? currentMachine.warrantyEndDate
        : nextWarrantyEndDate;

    if (
      effectiveWarrantyStartDate &&
      effectiveWarrantyEndDate &&
      effectiveWarrantyEndDate < effectiveWarrantyStartDate
    ) {
      throw new BadRequestException(
        'warrantyEndDate must be after warrantyStartDate',
      );
    }

    validateMachineState(
      dto.status ?? currentMachine.status,
      dto.inventoryStatus ?? currentMachine.inventoryStatus,
      dto.customerId === undefined ? currentMachine.customerId : dto.customerId,
    );

    const machineModelChanged =
      dto.machineModelId !== undefined &&
      (machineModel?.id ?? null) !== currentMachine.machineModelId;
    const machineModelForAccessories =
      dto.machineModelId === undefined && dto.accessories !== undefined && currentMachine.machineModelId
        ? await this.ensureMachineModelExists(currentMachine.machineModelId)
        : machineModel ?? null;
    const accessoriesToSync =
      dto.accessories !== undefined
        ? dto.machineModelId === null
          ? dto.accessories.map((accessory) => ({ ...accessory, componentAccessoryId: null }))
          : this.includeModelAccessoryTemplates(dto.accessories, machineModelForAccessories)
        : machineModelChanged
          ? machineModelForAccessories
            ? this.includeModelAccessoryTemplates(
                currentMachine.accessories.map((accessory) => ({
                  id: accessory.id,
                  componentAccessoryId: accessory.componentAccessoryId,
                  code: accessory.code,
                  name: accessory.name,
                  quantity: accessory.quantity,
                  serialNumber: accessory.serialNumber,
                  description: accessory.description,
                  note: accessory.note,
                })),
                machineModelForAccessories,
              )
            : currentMachine.accessories.map((accessory) => ({
                id: accessory.id,
                componentAccessoryId: null,
                code: accessory.code,
                name: accessory.name,
                quantity: accessory.quantity,
                serialNumber: accessory.serialNumber,
                description: accessory.description,
                note: accessory.note,
              }))
          : undefined;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.machine.update({
        where: { id },
        data: {
          machineCode: undefined,
          serialNumber: dto.serialNumber
            ? this.normalizeSerialNumber(dto.serialNumber)
            : undefined,
          name: dto.name === undefined ? undefined : dto.name?.trim() || null,
          imageUrl:
            dto.imageUrl === undefined
              ? undefined
              : dto.imageUrl?.trim() || null,
          modelName: machineModel?.name ?? dto.modelName?.trim(),
          version:
            dto.version === undefined ? undefined : dto.version?.trim() || null,
          manufacturer: machineModel?.manufacturer ?? dto.manufacturer?.trim(),
          productCategory: machineModel?.productCategory ?? dto.productCategory,
          productLine: machineModel
            ? machineModel.productLine
            : dto.productLine === undefined
              ? undefined
              : dto.productLine?.trim() || null,
          status: dto.status,
          inventoryStatus: dto.inventoryStatus,
          demoCategory: dto.demoCategory,
          dataStatus: dto.dataStatus,
          createdSource: dto.createdSource,
          manufacturingDate:
            dto.manufacturingDate === undefined
              ? undefined
              : this.parseOptionalDate(dto.manufacturingDate),
          warehouseImportDate:
            dto.warehouseImportDate === undefined
              ? undefined
              : this.parseOptionalDate(dto.warehouseImportDate),
          installDate: nextInstallDate,
          warrantyStartDate: nextWarrantyStartDate,
          warrantyEndDate: nextWarrantyEndDate,
          businessLineId: machineModel
            ? machineModel.businessLineId
            : dto.businessLineId === undefined
              ? undefined
              : dto.businessLineId || null,
          machineModelId:
            dto.machineModelId === undefined
              ? undefined
              : (machineModel?.id ?? null),
          customerId: dto.customerId,
          installedById:
            dto.installedById === undefined
              ? undefined
              : dto.installedById || null,
          primaryEngineerId:
            dto.primaryEngineerId === undefined
              ? undefined
              : dto.primaryEngineerId || null,
        },
        include: this.defaultInclude(),
      });
      if (currentMachine.serialNumber !== updated.serialNumber) {
        await releaseMachineSerialNumber(tx, currentMachine.serialNumber, id);
        await claimMachineSerialNumber(tx, updated.serialNumber, id);
      }

      if (accessoriesToSync !== undefined) {
        await this.syncMachineAccessories(
          tx,
          id,
          updated.machineModelId,
          accessoriesToSync,
        );
        await this.refreshMachineAccessoriesSnapshot(tx, id);
      }

      if (
        dto.warrantyStartDate !== undefined ||
        dto.warrantyEndDate !== undefined
      ) {
        await this.syncLatestInstallationWarrantyCard(tx, id, updated, actor);
      }

      await this.auditLogsService.create(
        {
          action: 'UPDATE',
          entityType: 'Machine',
          entityId: id,
          actor,
          changes: pickChangedFields(currentMachine, updated, [
            'machineCode',
            'serialNumber',
            'name',
            'imageUrl',
            'modelName',
            'version',
            'manufacturer',
            'productCategory',
            'productLine',
            'status',
            'inventoryStatus',
            'demoCategory',
            'dataStatus',
            'createdSource',
            'customerId',
            'businessLineId',
            'machineModelId',
            'installedById',
            'primaryEngineerId',
            'installDate',
            'warrantyStartDate',
            'warrantyEndDate',
          ]),
          metadata:
            accessoriesToSync === undefined
              ? undefined
              : {
                  accessoriesCount: accessoriesToSync.length,
                },
        },
        tx,
      );

      return tx.machine.findUnique({
        where: { id },
        include: {
          ...this.defaultInclude(),
          accessories: this.machineAccessoriesRelationInclude(),
        },
      });
    });
  }

  async setStatus(id: string, status: MachineStatus, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.MACHINE_STATUS_UPDATE);
    const machine = await this.findOne(id, actor);
    validateMachineState(status, machine.inventoryStatus, machine.customerId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.machine.update({
        where: { id },
        data: { status },
        include: this.defaultInclude(),
      });

      await this.auditLogsService.create(
        {
          action: 'STATUS_CHANGE',
          entityType: 'Machine',
          entityId: id,
          actor,
          changes: {
            status: {
              from: machine.status,
              to: updated.status,
            },
          },
        },
        tx,
      );

      return updated;
    });
  }

  async remove(id: string, actor?: RequestUser) {
    assertPermission(actor, PERMISSIONS.MACHINE_DELETE);
    const machine = await this.prisma.machine.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            repairs: true,
            maintenances: true,
            deviceServiceTickets: true,
            inventoryMovements: true,
            installations: true,
            demoLoans: true,
            warrantyCards: true,
            accessories: true,
            applicationSupportCases: true,
            accessoryStockMovements: true,
          },
        },
      },
    });

    if (!machine) {
      throw new NotFoundException('Machine not found');
    }

    if (Object.values(machine._count).some((count) => count > 0)) {
      throw new BadRequestException(
        'Cannot delete machine with linked accessories or operational history',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.machine.delete({
        where: { id },
      });
      await releaseMachineSerialNumber(tx, machine.serialNumber, machine.id);

      await this.auditLogsService.create(
        {
          action: 'DELETE',
          entityType: 'Machine',
          entityId: id,
          actor,
          metadata: {
            machineCode: machine.machineCode,
            serialNumber: machine.serialNumber,
          },
        },
        tx,
      );
    });

    return { deleted: true };
  }

  getStatuses() {
    return Object.values(MachineStatus);
  }

  getProductCategories() {
    return Object.values(MachineProductCategory);
  }

  getInventoryStatuses() {
    return Object.values(MachineInventoryStatus);
  }

  previewCode(source?: string) {
    return this.generateMachineCode(source || 'MAY', true);
  }

  private validateCreateMachine(dto: CreateMachineDto) {
    if (
      !dto.serialNumber?.trim() ||
      (!dto.machineModelId && !dto.modelName?.trim() && !dto.name?.trim())
    ) {
      throw new BadRequestException(
        'serialNumber and modelName are required unless machineModelId is provided',
      );
    }
  }

  private async ensureCustomerExists(customerId?: string | null) {
    if (!customerId) {
      return;
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      throw new BadRequestException('Customer does not exist');
    }
  }

  private async ensureSerialNumberIsAvailable(
    serialNumber: string,
    currentMachineId?: string,
  ) {
    const currentMachine = currentMachineId
      ? await this.prisma.machine.findUnique({
          where: { id: currentMachineId },
          select: { serialNumber: true },
        })
      : null;
    await assertSerialNumbersAvailable(this.prisma, [
      {
        serialNumber: this.normalizeSerialNumber(serialNumber),
        kind: 'máy',
        allowedMachineId: currentMachineId,
        ignoreLinkedReservations: Boolean(
          currentMachineId &&
            currentMachine?.serialNumber === this.normalizeSerialNumber(serialNumber),
        ),
      },
    ]);
  }

  private async ensureMachineCodeIsAvailable(
    machineCode?: string | null,
    currentMachineId?: string,
  ) {
    if (!machineCode?.trim()) {
      return;
    }

    const machine = await this.prisma.machine.findUnique({
      where: {
        machineCode: machineCode.trim(),
      },
    });

    if (machine && machine.id !== currentMachineId) {
      throw new ConflictException('Machine code already exists');
    }
  }

  private async generateMachineCode(source: string, preview = false) {
    const prefix = this.normalizeMachineCodePrefix(source);
    return sequenceCode(this.prisma, 'machine', prefix, 3, preview);
  }

  private normalizeMachineCodePrefix(value: string) {
    return normalizeCodeSegment(value, 'MAY');
  }

  private async ensureEngineerExists(engineerId?: string | null) {
    if (!engineerId) {
      return;
    }

    const engineer = await this.prisma.user.findUnique({
      where: { id: engineerId },
      include: {
        role: true,
      },
    });

    if (!engineer || engineer.status !== 'ACTIVE') {
      throw new BadRequestException('Engineer does not exist or is inactive');
    }

    if (engineer.role.name !== 'engineer' && engineer.role.name !== 'admin') {
      throw new BadRequestException('Assigned user must be an engineer');
    }
  }

  private async ensureBusinessLineExists(businessLineId?: string | null) {
    if (!businessLineId) {
      return;
    }

    const businessLine = await this.prisma.businessLine.findUnique({
      where: { id: businessLineId },
    });

    if (!businessLine) {
      throw new BadRequestException('Business line does not exist');
    }
  }

  private async ensureMachineModelExists(machineModelId?: string | null) {
    if (!machineModelId) {
      return null;
    }

    const machineModel = await this.prisma.machineModel.findUnique({
      where: { id: machineModelId },
      include: {
        businessLine: true,
        components: {
          include: {
            ComponentAccessory: {
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            },
          },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
      },
    });

    if (!machineModel) {
      throw new BadRequestException('Machine model does not exist');
    }

    if (machineModel.status !== 'ACTIVE') {
      throw new BadRequestException('Machine model is inactive');
    }

    return machineModel;
  }

  private async ensureMachineCanBeRead(id: string, user?: RequestUser) {
    const machine = await this.prisma.machine.findFirst({
      where: this.withAccessScope({ id }, user),
      select: {
        id: true,
        machineModelId: true,
      },
    });

    if (!machine) {
      throw new NotFoundException('Machine not found');
    }

    return machine;
  }

  private async prepareAccessoryInputs(
    accessories: CreateMachineAccessoryDto[],
    machineModelId: string | null,
  ): Promise<Array<Omit<Prisma.MachineAccessoryCreateManyInput, 'machineId'>>> {
    const prepared: Array<
      Omit<Prisma.MachineAccessoryCreateManyInput, 'machineId'>
    > = [];

    for (const accessory of accessories) {
      const componentAccessory =
        await this.ensureComponentAccessoryBelongsToModel(
          accessory.componentAccessoryId,
          machineModelId,
        );
      const serialNumber = this.normalizeOptionalSerialNumber(
        accessory.serialNumber,
      );

      const name = accessory.name?.trim() || componentAccessory?.name;

      if (!name) {
        throw new BadRequestException('Accessory name is required');
      }

      prepared.push({
        componentAccessoryId: componentAccessory?.id ?? null,
        code: accessory.code?.trim() || componentAccessory?.code || null,
        name,
        quantity: Math.max(
          1,
          Number(accessory.quantity ?? componentAccessory?.quantity ?? 1) || 1,
        ),
        serialNumber,
        description: accessory.description?.trim() || null,
        note: accessory.note?.trim() || null,
      });
    }

    return prepared;
  }

  private includeModelAccessoryTemplates<
    T extends CreateMachineAccessoryDto | UpdateMachineAccessoryItemDto,
  >(
    accessories: T[],
    machineModel: Awaited<ReturnType<MachinesService['ensureMachineModelExists']>>,
  ): T[] {
    if (!machineModel) return accessories;

    const templates = machineModel.components.flatMap(
      (component) => component.ComponentAccessory,
    );
    const normalized = accessories.map((accessory) => {
      const accessoryText = [accessory.componentAccessoryId, accessory.code, accessory.name]
        .filter(Boolean)
        .map((value) => String(value).trim().toLowerCase());
      const template = templates.find((candidate) =>
        accessoryText.some((value) =>
          [candidate.id, candidate.code, candidate.name]
            .some((candidateValue) => candidateValue.trim().toLowerCase() === value),
        ),
      );

      if (!template) {
        return machineModel.id
          ? ({ ...accessory, componentAccessoryId: null } as T)
          : accessory;
      }

      return {
        ...accessory,
        componentAccessoryId: template.id,
        code: accessory.code?.trim() || template.code,
        name: accessory.name?.trim() || template.name,
        quantity: accessory.quantity ?? template.quantity,
      } as T;
    });
    const linkedTemplateIds = new Set(
      normalized.map((accessory) => accessory.componentAccessoryId).filter(Boolean),
    );
    const missingTemplates = templates
      .filter((template) => template.status === 'ACTIVE' && !linkedTemplateIds.has(template.id))
      .map((template) => ({
        componentAccessoryId: template.id,
        code: template.code,
        name: template.name,
        quantity: template.quantity,
      }) as T);

    return [...normalized, ...missingTemplates];
  }

  async syncMachineAccessories(
    tx: Prisma.TransactionClient,
    machineId: string,
    machineModelId: string | null,
    accessories: UpdateMachineAccessoryItemDto[],
    options: {
      installationId?: string;
      installationCode?: string;
      ignoreAccessoryClaims?: boolean;
    } = {},
  ) {
    if (machineModelId) {
      const machineModel = await tx.machineModel.findUnique({
        where: { id: machineModelId },
        include: {
          businessLine: true,
          components: {
            include: {
              ComponentAccessory: {
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
              },
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          },
        },
      });
      accessories = this.includeModelAccessoryTemplates(accessories, machineModel);
    }

    const machine = await tx.machine.findUnique({
      where: { id: machineId },
      select: { serialNumber: true },
    });
    const currentAccessories = await tx.machineAccessory.findMany({
      where: { machineId },
    });
    const currentById = new Map(
      currentAccessories.map((accessory) => [accessory.id, accessory]),
    );
    await assertSerialNumbersAvailable(tx, [
      {
        serialNumber: machine?.serialNumber,
        kind: 'máy',
        allowedMachineId: machineId,
        ignoreLinkedReservations: Boolean(machine?.serialNumber),
      },
      ...accessories.map((accessory) => ({
        serialNumber: accessory.serialNumber,
        kind: 'phụ kiện' as const,
        accessoryId: 'id' in accessory ? accessory.id : undefined,
        parentMachineId: machineId,
        ignoreLinkedReservations: Boolean(
          'id' in accessory &&
            currentById.get(accessory.id)?.serialNumber === accessory.serialNumber,
        ),
      })),
    ], options);
    const nextIds = new Set(
      accessories
        .map((accessory) => ('id' in accessory ? accessory.id : undefined))
        .filter((id): id is string => Boolean(id)),
    );

    const accessoriesToDelete = currentAccessories.filter(
      (accessory) => !nextIds.has(accessory.id),
    );

    if (accessoriesToDelete.length) {
      for (const accessory of accessoriesToDelete) {
        await releaseAccessorySerialNumber(tx, accessory.serialNumber, accessory.id);
      }
      await tx.machineAccessory.deleteMany({
        where: {
          machineId,
          id: {
            in: accessoriesToDelete.map((accessory) => accessory.id),
          },
        },
      });
    }

    for (const accessory of accessories) {
      const accessoryId = 'id' in accessory ? accessory.id : undefined;

      if (!accessoryId) {
        const [preparedAccessory] = await this.prepareAccessoryInputs(
          [accessory],
          machineModelId,
        );

        const createdAccessory = await tx.machineAccessory.create({
          data: {
            ...preparedAccessory,
            machineId,
          },
        });
        await claimAccessorySerialNumber(
          tx,
          createdAccessory.serialNumber,
          createdAccessory.id,
          options.installationId,
          { ignoreAccessoryClaims: options.ignoreAccessoryClaims },
        );
        continue;
      }

      const current = currentById.get(accessoryId);
      if (!current) {
        throw new BadRequestException(
          'Machine accessory does not belong to this machine',
        );
      }

      const componentAccessory =
        accessory.componentAccessoryId === undefined
          ? undefined
          : await this.ensureComponentAccessoryBelongsToModel(
              accessory.componentAccessoryId,
              machineModelId,
            );

      const nextSerialNumber =
        accessory.serialNumber === undefined
          ? undefined
          : this.normalizeOptionalSerialNumber(accessory.serialNumber);

      const nextName =
        accessory.name?.trim() ||
        componentAccessory?.name ||
        (accessory.componentAccessoryId === undefined
          ? current.name
          : undefined);

      if (!nextName?.trim()) {
        throw new BadRequestException('Accessory name is required');
      }

      await tx.machineAccessory.update({
        where: { id: accessoryId },
        data: {
          componentAccessoryId:
            accessory.componentAccessoryId === undefined
              ? undefined
              : (componentAccessory?.id ?? null),
          code:
            accessory.code === undefined
              ? componentAccessory?.code
              : accessory.code?.trim() || null,
          name: nextName,
          quantity:
            accessory.quantity === undefined
              ? undefined
              : Math.max(1, Number(accessory.quantity ?? 1) || 1),
          serialNumber: nextSerialNumber,
          description:
            accessory.description === undefined
              ? undefined
              : accessory.description?.trim() || null,
          note:
            accessory.note === undefined
              ? undefined
              : accessory.note?.trim() || null,
        },
      });
      if (nextSerialNumber !== undefined && current.serialNumber !== nextSerialNumber) {
        await releaseAccessorySerialNumber(tx, current.serialNumber, current.id);
        await claimAccessorySerialNumber(
          tx,
          nextSerialNumber,
          current.id,
          options.installationId,
          { ignoreAccessoryClaims: options.ignoreAccessoryClaims },
        );
      }
    }
  }

  async ensureMachineAccessoryTemplates(
    tx: Prisma.TransactionClient,
    machineId: string,
    machineModelId: string | null,
  ) {
    if (!machineModelId) return;

    const [machineModel, existingAccessories] = await Promise.all([
      tx.machineModel.findUnique({
        where: { id: machineModelId },
        include: {
          businessLine: true,
          components: {
            include: {
              ComponentAccessory: {
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
              },
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          },
        },
      }),
      tx.machineAccessory.findMany({ where: { machineId } }),
    ]);
    if (!machineModel) return;
    const normalizedAccessories = this.includeModelAccessoryTemplates(
      existingAccessories.map((accessory) => ({
        id: accessory.id,
        componentAccessoryId: accessory.componentAccessoryId,
        code: accessory.code,
        name: accessory.name,
        quantity: accessory.quantity,
        serialNumber: accessory.serialNumber,
        description: accessory.description,
        note: accessory.note,
      })),
      machineModel,
    );
    await this.syncMachineAccessories(
      tx,
      machineId,
      machineModelId,
      normalizedAccessories,
    );
    await this.refreshMachineAccessoriesSnapshot(tx, machineId);
  }

  async refreshMachineAccessoriesSnapshot(
    tx: Prisma.TransactionClient,
    machineId: string,
  ) {
    const accessories = await tx.machineAccessory.findMany({
      where: { machineId },
      orderBy: [{ name: 'asc' }, { serialNumber: 'asc' }],
      select: {
        id: true,
        componentAccessoryId: true,
        code: true,
        name: true,
        quantity: true,
        serialNumber: true,
        description: true,
        note: true,
      },
    });

    await tx.machine.update({
      where: { id: machineId },
      data: {
        accessoriesSnapshot: accessories.map((accessory) => ({
          id: accessory.id,
          componentAccessoryId: accessory.componentAccessoryId,
          code: accessory.code,
          name: accessory.name,
          serialNumber: accessory.serialNumber,
          description: accessory.description,
          note: accessory.note,
        })) as Prisma.InputJsonValue,
      },
    });
  }

  private async syncLatestInstallationWarrantyCard(
    tx: Prisma.TransactionClient,
    machineId: string,
    machine: {
      customerId?: string | null;
      installDate?: Date | null;
      warrantyStartDate?: Date | null;
      warrantyEndDate?: Date | null;
    },
    actor?: RequestUser,
  ) {
    const latestInstallation = await tx.machineInstallation.findFirst({
      where: { machineId },
      include: { warrantyCard: true },
      orderBy: { installedAt: 'desc' },
    });

    if (!latestInstallation) return;

    if (!machine.warrantyEndDate) {
      if (latestInstallation.warrantyCard) {
        await tx.warrantyCard.delete({
          where: { installationId: latestInstallation.id },
        });
      }
      return;
    }

    const startDate =
      machine.warrantyStartDate ??
      latestInstallation.warrantyCard?.startDate ??
      machine.installDate ??
      latestInstallation.installedAt;

    if (machine.warrantyEndDate < startDate) {
      throw new BadRequestException(
        'warrantyEndDate must be after warrantyStartDate',
      );
    }

    if (latestInstallation.warrantyCard) {
      await tx.warrantyCard.update({
        where: { installationId: latestInstallation.id },
        data: {
          machineId,
          customerId: machine.customerId ?? latestInstallation.customerId,
          startDate,
          endDate: machine.warrantyEndDate,
        },
      });
      return;
    }

    await tx.warrantyCard.create({
      data: {
        code: await this.generateWarrantyCode(tx),
        installationId: latestInstallation.id,
        machineId,
        customerId: machine.customerId ?? latestInstallation.customerId,
        issuedAt: new Date(),
        startDate,
        endDate: machine.warrantyEndDate,
        issuedById: actor?.id || null,
        issuedByEmail: actor?.email || null,
      },
    });
  }

  private async generateWarrantyCode(
    tx: Prisma.TransactionClient,
  ): Promise<string> {
    const prefix = this.getDailyCodePrefix('WAR');
    return sequenceCode(tx, 'warranty', prefix, 4, false);
  }

  private getDailyCodePrefix(prefix: string) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${prefix}-${year}${month}${day}`;
  }

  private async ensureComponentAccessoryBelongsToModel(
    componentAccessoryId?: string | null,
    machineModelId?: string | null,
  ) {
    if (!componentAccessoryId) {
      return null;
    }

    const componentAccessory = await this.prisma.componentAccessory.findUnique({
      where: { id: componentAccessoryId },
    });

    if (!componentAccessory) {
      throw new BadRequestException('Component accessory does not exist');
    }

    if (
      machineModelId &&
      componentAccessory.machineModelId !== machineModelId
    ) {
      throw new BadRequestException(
        'Component accessory does not belong to this machine model',
      );
    }

    return componentAccessory;
  }

  private async ensureAccessorySerialNumberIsAvailable(
    serialNumber: string,
    currentAccessoryId?: string,
  ) {
    const currentAccessory = currentAccessoryId
      ? await this.prisma.machineAccessory.findUnique({
          where: { id: currentAccessoryId },
          select: { machineId: true, serialNumber: true },
        })
      : null;
    await assertSerialNumbersAvailable(this.prisma, [
      {
        serialNumber,
        kind: 'phụ kiện',
        accessoryId: currentAccessoryId,
        parentMachineId: currentAccessory?.machineId,
        ignoreLinkedReservations: Boolean(
          currentAccessoryId && currentAccessory?.serialNumber === serialNumber,
        ),
      },
    ]);
  }

  private normalizeSerialNumber(serialNumber: string): string {
    return serialNumber.toUpperCase().trim();
  }

  private applyCreateDefaults(
    dto: CreateMachineDto,
    actor?: RequestUser,
  ): CreateMachineDto {
    if (!isEngineer(actor)) {
      return dto;
    }

    return {
      ...dto,
      primaryEngineerId: dto.primaryEngineerId || actor.id,
      installedById: dto.installedById || undefined,
    };
  }

  private resolveCreateReviewFields(
    dto: CreateMachineDto,
    actor?: RequestUser,
  ) {
    if (isEngineer(actor)) {
      return {
        dataStatus: OperationalDataStatus.PENDING_REVIEW,
        createdSource: OperationalCreatedSource.ENGINEER,
      };
    }

    if (dto.dataStatus || dto.createdSource) {
      return {
        dataStatus: dto.dataStatus ?? OperationalDataStatus.VERIFIED,
        createdSource: dto.createdSource ?? OperationalCreatedSource.ADMIN,
      };
    }

    return {
      dataStatus: OperationalDataStatus.VERIFIED,
      createdSource: OperationalCreatedSource.ADMIN,
    };
  }

  private normalizeOptionalSerialNumber(serialNumber?: string | null) {
    return serialNumber?.trim()
      ? this.normalizeSerialNumber(serialNumber)
      : null;
  }

  private buildFindAllWhere(
    query: ListMachinesQueryDto,
  ): Prisma.MachineWhereInput {
    const search = query.search?.trim();

    const filters: Prisma.MachineWhereInput[] = [];

    if (search) {
      filters.push({
        OR: [
          { machineCode: { contains: search } },
          { serialNumber: { contains: search } },
          { name: { contains: search } },
          { imageUrl: { contains: search } },
          { modelName: { contains: search } },
          { manufacturer: { contains: search } },
          {
            customer: {
              name: { contains: search },
            },
          },
        ],
      });
    }

    if (query.engineerId) {
      filters.push({
        OR: [
          { installedById: query.engineerId },
          { primaryEngineerId: query.engineerId },
          { customer: { primaryEngineerId: query.engineerId } },
          { customer: { engineers: { some: { id: query.engineerId } } } },
        ],
      });
    }

    if (query.demoEligible === '1') {
      filters.push({
        demoPreparationStatus: { not: 'REQUIRED' },
        OR: [
          { inventoryStatus: 'IN_STOCK', status: 'ACTIVE' },
          { inventoryStatus: 'RETURNED', status: 'REPAIRING' },
        ],
      });
    }
    const inventoryStatuses = query.inventoryStatuses
      ?.split(',')
      .map((value) => value.trim())
      .filter((value): value is MachineInventoryStatus =>
        Object.values(MachineInventoryStatus).includes(value as MachineInventoryStatus),
      );

    if (query.inventoryStatuses && !inventoryStatuses?.length) {
      throw new BadRequestException('At least one valid inventory status is required');
    }

    if (inventoryStatuses?.length) {
      filters.push({ inventoryStatus: { in: inventoryStatuses } });
    }

    return {
      status: query.status,
      inventoryStatus: query.inventoryStatus,
      dataStatus: query.dataStatus,
      createdSource: query.createdSource,
      productCategory: query.productCategory,
      customerId: query.customerId,
      businessLineId: query.businessLineId,
      machineModelId: query.machineModelId,
      AND: filters.length ? filters : undefined,
    };
  }

  private withAccessScope(
    where: Prisma.MachineWhereInput,
    user?: RequestUser,
  ): Prisma.MachineWhereInput {
    return {
      AND: [where, machineAccessWhere(user)],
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

  private parseOptionalDate(value?: string | null): Date | null {
    if (!value) {
      return null;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid installDate');
    }

    return date;
  }

  private defaultInclude() {
    return {
      customer: {
        include: {
          region: true,
        },
      },
      businessLine: {
        include: {
          productIndustry: true,
        },
      },
      machineModel: true,
      installedBy: {
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          role: true,
          region: true,
          engineerProfile: true,
        },
      },
      primaryEngineer: {
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          role: true,
          region: true,
          engineerProfile: true,
        },
      },
      engineerAssignments: {
        include: { engineer: { select: { id: true, fullName: true, email: true } } },
        orderBy: [{ isPrimary: 'desc' as const }, { assignedAt: 'asc' as const }],
      },
      _count: {
        select: {
          accessories: true,
        },
      },
    };
  }

  private machineAccessoriesInclude() {
    return {
      componentAccessory: {
        include: {
          component: {
            include: {
              machineModel: true,
            },
          },
        },
      },
    };
  }

  private machineAccessoriesRelationInclude() {
    return {
      include: this.machineAccessoriesInclude(),
      orderBy: [{ name: 'asc' as const }, { serialNumber: 'asc' as const }],
    };
  }
}
