import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccessoryStockMovementPurpose,
  AccessoryStockMovementType,
  Prisma,
} from '@prisma/client';
import { assertPermission, PERMISSIONS } from '../auth/permissions';
import { PaginatedResult } from '../common/paginated-result.type';
import { RequestUser } from '../common/request-user.type';
import { generateAccessoryStockMovementCode } from '../common/accessory-stock';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccessoryStockMovementDto } from './dto/create-accessory-stock-movement.dto';
import { AccessoryStockReportQueryDto } from './dto/accessory-stock-report-query.dto';
import { ListAccessoryInventoryQueryDto } from './dto/list-accessory-inventory-query.dto';
import { ListAccessoryStockMovementsQueryDto } from './dto/list-accessory-stock-movements-query.dto';

@Injectable()
export class AccessoryInventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async findStock(
    query: ListAccessoryInventoryQueryDto,
    user?: RequestUser,
  ): Promise<PaginatedResult<unknown>> {
    assertPermission(user, PERMISSIONS.INVENTORY_READ);
    const page = query.page ?? 1;
    const limit = query.limit ?? 100;
    const search = query.search?.trim();
    const where: Prisma.ComponentAccessoryWhereInput = {
      machineModelId: query.machineModelId || undefined,
      componentId: query.componentId || undefined,
      OR: search
        ? [
            { code: { contains: search } },
            { name: { contains: search } },
            { machineModel: { code: { contains: search } } },
            { machineModel: { name: { contains: search } } },
            { machineModel: { displayName: { contains: search } } },
            { component: { name: { contains: search } } },
          ]
        : undefined,
    };

    const [accessories, total] = await this.prisma.$transaction([
      this.prisma.componentAccessory.findMany({
        where,
        include: {
          machineModel: { include: { businessLine: true } },
          component: true,
          stockMovements: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              createdAt: true,
              type: true,
              quantityDelta: true,
              unitCost: true,
            },
          },
        },
        orderBy: [
          { machineModel: { name: 'asc' } },
          { component: { name: 'asc' } },
          { sortOrder: 'asc' },
          { name: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.componentAccessory.count({ where }),
    ]);

    return {
      data: accessories.map((accessory) => {
        const currentStock = accessory.stockMovements.reduce(
          (sum, movement) => sum + Number(movement.quantityDelta),
          0,
        );
        const costState = calculateWeightedAverageCost(
          accessory.stockMovements,
          Number(accessory.unitCost || 0),
        );
        const stockValue = costState.stockValue;
        return {
          ...accessory,
          currentStock,
          stockValue,
          unitCost: costState.averageCost,
          stockMovements: undefined,
        };
      }),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findMovements(
    query: ListAccessoryStockMovementsQueryDto,
    user?: RequestUser,
  ): Promise<PaginatedResult<unknown>> {
    assertPermission(user, PERMISSIONS.INVENTORY_READ);
    const page = query.page ?? 1;
    const limit = query.limit ?? 100;
    const search = query.search?.trim();
    const dateRange = this.resolveDateRange(query.from, query.to);
    const where: Prisma.AccessoryStockMovementWhereInput = {
      componentAccessoryId: query.componentAccessoryId || undefined,
      machineId: query.machineId || undefined,
      type: query.type,
      purpose: query.purpose,
      occurredAt: dateRange,
      OR: search
        ? [
            { code: { contains: search } },
            { serialNumber: { contains: search } },
            { reason: { contains: search } },
            { note: { contains: search } },
            { componentAccessory: { name: { contains: search } } },
            { componentAccessory: { code: { contains: search } } },
            { machine: { serialNumber: { contains: search } } },
            { machine: { machineCode: { contains: search } } },
            { customer: { name: { contains: search } } },
          ]
        : undefined,
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.accessoryStockMovement.findMany({
        where,
        include: this.movementInclude(),
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.accessoryStockMovement.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getMovementReport(
    query: AccessoryStockReportQueryDto,
    user?: RequestUser,
  ) {
    assertPermission(user, PERMISSIONS.INVENTORY_READ);
    const dateRange = this.resolveDateRange(query.from, query.to);
    if (!dateRange?.gte || !dateRange.lt) {
      throw new BadRequestException('A valid report date range is required');
    }
    const movements = await this.prisma.accessoryStockMovement.findMany({
      where: { occurredAt: dateRange },
      select: {
        type: true,
        purpose: true,
        quantityDelta: true,
        totalCost: true,
        totalPrice: true,
        occurredAt: true,
        componentAccessory: {
          select: { id: true, code: true, name: true, unit: true },
        },
      },
      orderBy: { occurredAt: 'asc' },
    });

    const groupBy = query.groupBy || 'day';
    const summary = emptyAccessoryMovementSummary();
    const periods = new Map<string, AccessoryMovementPeriodSummary>();
    const accessories = new Map<string, AccessoryMovementAccessorySummary>();

    for (const movement of movements) {
      const quantity = Math.abs(Number(movement.quantityDelta));
      const quantityDelta = Number(movement.quantityDelta);
      const cost = Number(movement.totalCost || 0);
      const revenue = Number(movement.totalPrice || 0);
      const period = formatReportPeriod(movement.occurredAt, groupBy);
      const periodSummary = periods.get(period) || emptyAccessoryMovementPeriod(period);
      const accessory = accessories.get(movement.componentAccessory.id) || {
        id: movement.componentAccessory.id,
        code: movement.componentAccessory.code,
        name: movement.componentAccessory.name,
        unit: movement.componentAccessory.unit || 'cái',
        importedQuantity: 0,
        exportedQuantity: 0,
        salesRevenue: 0,
        warrantyCost: 0,
      };

      summary.movementCount += 1;
      periodSummary.movementCount += 1;
      if (movement.type === AccessoryStockMovementType.IMPORT) {
        summary.importedQuantity += quantity;
        summary.importedCost += cost;
        periodSummary.importedQuantity += quantity;
        periodSummary.importedCost += cost;
        accessory.importedQuantity += quantity;
      } else if (movement.type === AccessoryStockMovementType.EXPORT) {
        summary.exportedQuantity += quantity;
        periodSummary.exportedQuantity += quantity;
        accessory.exportedQuantity += quantity;
        if (movement.purpose === AccessoryStockMovementPurpose.SALE) {
          summary.soldQuantity += quantity;
          summary.salesRevenue += revenue;
          summary.salesCost += cost;
          periodSummary.soldQuantity += quantity;
          periodSummary.salesRevenue += revenue;
          periodSummary.salesCost += cost;
          accessory.salesRevenue += revenue;
        } else if (movement.purpose === AccessoryStockMovementPurpose.WARRANTY_REPLACEMENT) {
          summary.warrantyQuantity += quantity;
          summary.warrantyCost += cost;
          periodSummary.warrantyQuantity += quantity;
          periodSummary.warrantyCost += cost;
          accessory.warrantyCost += cost;
        } else if (movement.purpose === AccessoryStockMovementPurpose.SERVICE_USE) {
          summary.serviceUseQuantity += quantity;
          summary.serviceUseCost += cost;
          periodSummary.serviceUseQuantity += quantity;
          periodSummary.serviceUseCost += cost;
        } else {
          summary.otherExportQuantity += quantity;
          summary.otherExportCost += cost;
          periodSummary.otherExportQuantity += quantity;
          periodSummary.otherExportCost += cost;
        }
      } else {
        summary.adjustmentDelta += quantityDelta;
        periodSummary.adjustmentDelta += quantityDelta;
      }

      periods.set(period, periodSummary);
      accessories.set(accessory.id, accessory);
    }

    summary.grossProfit = summary.salesRevenue - summary.salesCost;
    const timeline = [...periods.values()].map((period) => ({
      ...period,
      grossProfit: period.salesRevenue - period.salesCost,
    }));
    const byAccessory = [...accessories.values()]
      .sort((a, b) => b.exportedQuantity - a.exportedQuantity)
      .slice(0, 10);

    return { from: query.from, to: query.to, groupBy, summary, timeline, byAccessory };
  }

  async createMovement(
    dto: CreateAccessoryStockMovementDto,
    user?: RequestUser,
  ) {
    assertPermission(user, PERMISSIONS.INVENTORY_CREATE);
    const accessory = await this.prisma.componentAccessory.findUnique({
      where: { id: dto.componentAccessoryId },
    });
    if (!accessory) throw new NotFoundException('Accessory not found');
    if (accessory.status !== 'ACTIVE') {
      throw new BadRequestException(
        'Cannot create movement for an inactive accessory',
      );
    }

    const occurredAt = this.parseDate(dto.occurredAt) ?? new Date();
    const quantityDelta = this.resolveQuantityDelta(dto);
    const quantityAbs = Math.abs(quantityDelta);
    if (dto.serialNumber?.trim() && quantityAbs !== 1) {
      throw new BadRequestException(
        'An accessory movement with an S/N must contain exactly one item',
      );
    }
    const purpose = dto.purpose || defaultMovementPurpose(dto.type);
    if (
      dto.type === AccessoryStockMovementType.EXPORT &&
      purpose === AccessoryStockMovementPurpose.WARRANTY_REPLACEMENT &&
      !dto.machineId
    ) {
      throw new BadRequestException(
        'A machine must be selected for a warranty replacement export',
      );
    }
    const requiresEngineer =
      dto.type === AccessoryStockMovementType.EXPORT &&
      purpose !== AccessoryStockMovementPurpose.OTHER;
    if (requiresEngineer && !dto.assignedEngineerId) {
      throw new BadRequestException(
        'An engineer must be assigned to this accessory export',
      );
    }
    const assignedEngineer = dto.assignedEngineerId
      ? await this.prisma.user.findUnique({
          where: { id: dto.assignedEngineerId },
          select: {
            id: true,
            status: true,
            role: { select: { name: true } },
            engineerProfile: { select: { userId: true } },
          },
        })
      : null;
    if (dto.assignedEngineerId && !assignedEngineer) {
      throw new BadRequestException('Assigned engineer does not exist');
    }
    if (
      assignedEngineer &&
      (assignedEngineer.status !== 'ACTIVE' ||
        (!assignedEngineer.engineerProfile &&
          !['engineer', 'kỹ sư', 'ky su'].includes(
            assignedEngineer.role.name.toLowerCase().trim(),
          )))
    ) {
      throw new BadRequestException(
        'Select an active engineer for accessory export assignment',
      );
    }

    const machine = dto.machineId
      ? await this.prisma.machine.findUnique({
          where: { id: dto.machineId },
          select: { id: true, machineModelId: true, customerId: true },
        })
      : null;
    if (dto.machineId && !machine) {
      throw new BadRequestException('Machine does not exist');
    }
    if (machine && machine.machineModelId !== accessory.machineModelId) {
      throw new BadRequestException(
        'Accessory does not belong to the selected machine model',
      );
    }
    if (machine && dto.customerId && machine.customerId !== dto.customerId) {
      throw new BadRequestException(
        'Customer does not belong to the selected machine',
      );
    }

    const movements = await this.prisma.accessoryStockMovement.findMany({
      where: { componentAccessoryId: accessory.id },
      select: { quantityDelta: true, serialNumber: true },
    });
    const currentStock = movements.reduce(
      (sum, movement) => sum + Number(movement.quantityDelta),
      0,
    );
    if (quantityDelta < 0 && currentStock < quantityAbs) {
      throw new BadRequestException(
        `Insufficient stock. Current stock: ${currentStock}`,
      );
    }
    if (
      dto.serialNumber?.trim() &&
      dto.type === AccessoryStockMovementType.EXPORT
    ) {
      const serial = dto.serialNumber!.trim();
      const serialStock = movements
        .filter((movement) => movement.serialNumber === serial)
        .reduce((sum, movement) => sum + Number(movement.quantityDelta), 0);
      if (serialStock < 1) {
        throw new BadRequestException(
          'This S/N is not available in stock',
        );
      }
    }
    const requestedUnitCost = dto.unitCost;
    const unitPrice =
      purpose === AccessoryStockMovementPurpose.WARRANTY_REPLACEMENT ||
      purpose === AccessoryStockMovementPurpose.SERVICE_USE
        ? 0
        : dto.unitPrice ?? Number(accessory.salePrice || 0);

    return this.prisma.$transaction(async (tx) => {
      const currentMovements = await tx.accessoryStockMovement.findMany({
        where: { componentAccessoryId: accessory.id },
        select: { type: true, quantityDelta: true, unitCost: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      const costState = calculateWeightedAverageCost(
        currentMovements,
        Number(accessory.unitCost || 0),
      );
      const unitCost =
        dto.type === AccessoryStockMovementType.IMPORT || quantityDelta > 0
          ? requestedUnitCost ?? costState.averageCost
          : costState.averageCost;
      const movement = await tx.accessoryStockMovement.create({
        data: {
          code: await generateAccessoryStockMovementCode(this.prisma, occurredAt),
          type: dto.type,
          purpose,
          componentAccessoryId: dto.componentAccessoryId,
          quantityDelta,
          unit: dto.unit?.trim() || accessory.unit || 'cái',
          serialNumber: dto.serialNumber?.trim() || null,
          unitCost,
          unitPrice,
          totalCost: quantityAbs * unitCost,
          totalPrice: quantityAbs * unitPrice,
          reason: dto.reason?.trim() || this.defaultReason(dto.type, purpose),
          note: dto.note?.trim() || null,
          supplierName: dto.supplierName?.trim() || null,
          externalReference: dto.externalReference?.trim() || null,
          occurredAt,
          machineId: dto.machineId || null,
          customerId: dto.customerId || machine?.customerId || null,
          createdById: user?.id || null,
          assignedEngineerId: assignedEngineer?.id || null,
        },
        include: this.movementInclude(),
      });
      const updatedStock = costState.quantity + quantityDelta;
      const updatedAverage =
        updatedStock > 0
          ? (costState.stockValue + quantityDelta * unitCost) / updatedStock
          : unitCost;
      await tx.componentAccessory.update({
        where: { id: accessory.id },
        data: { unitCost: Math.max(0, updatedAverage) },
      });
      return movement;
    });
  }

  getMovementTypes() {
    return Object.values(AccessoryStockMovementType);
  }

  private movementInclude() {
    return {
      componentAccessory: {
        include: {
          machineModel: { include: { businessLine: true } },
          component: true,
        },
      },
      machine: { include: { customer: true, machineModel: true } },
      customer: true,
      repair: { select: { id: true, code: true, title: true } },
      maintenance: { select: { id: true, code: true, title: true } },
      deviceServiceTicket: {
        select: {
          id: true,
          receiveCode: true,
          returnCode: true,
          deviceName: true,
          modelName: true,
        },
      },
      createdBy: { select: { id: true, fullName: true, email: true } },
      assignedEngineer: { select: { id: true, fullName: true, email: true } },
    };
  }

  private resolveQuantityDelta(dto: CreateAccessoryStockMovementDto) {
    if (dto.type === AccessoryStockMovementType.IMPORT) {
      return Number(dto.quantity || 0);
    }
    if (dto.type === AccessoryStockMovementType.EXPORT) {
      return -Number(dto.quantity || 0);
    }
    const delta = Number(dto.quantityDelta || 0);
    if (!delta)
      throw new BadRequestException(
        'Adjustment delta must be different from 0',
      );
    return delta;
  }

  private defaultReason(
    type: AccessoryStockMovementType,
    purpose: AccessoryStockMovementPurpose,
  ) {
    if (type === AccessoryStockMovementType.IMPORT) return 'Nhập kho phụ kiện';
    if (type === AccessoryStockMovementType.EXPORT) {
      if (purpose === AccessoryStockMovementPurpose.SALE) return 'Xuất bán phụ kiện';
      if (purpose === AccessoryStockMovementPurpose.WARRANTY_REPLACEMENT) return 'Xuất thay thế bảo hành';
      if (purpose === AccessoryStockMovementPurpose.SERVICE_USE) return 'Xuất dùng sửa chữa/bảo trì';
      return 'Xuất kho phụ kiện';
    }
    return 'Điều chỉnh tồn kho phụ kiện';
  }

  private resolveDateRange(from?: string, to?: string) {
    const gte = this.parseDate(from);
    const lt = this.parseDate(to);
    if (from && to && gte && lt && gte > lt) {
      throw new BadRequestException('The start date must be before the end date');
    }
    if (lt) lt.setUTCDate(lt.getUTCDate() + 1);
    return gte || lt ? { gte, lt } : undefined;
  }

  private parseDate(value?: string) {
    if (!value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
      throw new BadRequestException('Invalid date');
    return date;
  }
}

type AccessoryMovementSummary = {
  movementCount: number;
  importedQuantity: number;
  importedCost: number;
  exportedQuantity: number;
  soldQuantity: number;
  salesRevenue: number;
  salesCost: number;
  grossProfit: number;
  warrantyQuantity: number;
  warrantyCost: number;
  serviceUseQuantity: number;
  serviceUseCost: number;
  otherExportQuantity: number;
  otherExportCost: number;
  adjustmentDelta: number;
};

type AccessoryMovementPeriodSummary = AccessoryMovementSummary & { period: string };

type AccessoryMovementAccessorySummary = {
  id: string;
  code: string;
  name: string;
  unit: string;
  importedQuantity: number;
  exportedQuantity: number;
  salesRevenue: number;
  warrantyCost: number;
};

function emptyAccessoryMovementSummary(): AccessoryMovementSummary {
  return {
    movementCount: 0,
    importedQuantity: 0,
    importedCost: 0,
    exportedQuantity: 0,
    soldQuantity: 0,
    salesRevenue: 0,
    salesCost: 0,
    grossProfit: 0,
    warrantyQuantity: 0,
    warrantyCost: 0,
    serviceUseQuantity: 0,
    serviceUseCost: 0,
    otherExportQuantity: 0,
    otherExportCost: 0,
    adjustmentDelta: 0,
  };
}

function emptyAccessoryMovementPeriod(period: string): AccessoryMovementPeriodSummary {
  return { ...emptyAccessoryMovementSummary(), period };
}

function formatReportPeriod(date: Date, groupBy: 'day' | 'month' | 'year') {
  const value = date.toISOString();
  if (groupBy === 'year') return value.slice(0, 4);
  if (groupBy === 'month') return value.slice(0, 7);
  return value.slice(0, 10);
}

function defaultMovementPurpose(type: AccessoryStockMovementType) {
  if (type === AccessoryStockMovementType.IMPORT) {
    return AccessoryStockMovementPurpose.PURCHASE;
  }
  return AccessoryStockMovementPurpose.OTHER;
}

type AccessoryCostMovement = {
  type: AccessoryStockMovementType;
  quantityDelta: number | Prisma.Decimal;
  unitCost: number | Prisma.Decimal | null;
  createdAt?: Date;
  id?: string;
};

function calculateWeightedAverageCost(
  movements: AccessoryCostMovement[],
  fallbackUnitCost: number,
) {
  let quantity = 0;
  let stockValue = 0;
  for (const movement of movements) {
    const delta = Number(movement.quantityDelta);
    const unitCost = Number(movement.unitCost ?? fallbackUnitCost);
    if (delta > 0) {
      stockValue += delta * unitCost;
      quantity += delta;
    } else if (delta < 0) {
      const averageCost = quantity > 0 ? stockValue / quantity : unitCost;
      const removedQuantity = Math.min(quantity, Math.abs(delta));
      stockValue = Math.max(0, stockValue - removedQuantity * averageCost);
      quantity += delta;
      if (quantity < 0) {
        stockValue = 0;
        quantity = 0;
      }
    }
  }
  return {
    quantity,
    stockValue,
    averageCost: quantity > 0 ? stockValue / quantity : fallbackUnitCost,
  };
}
