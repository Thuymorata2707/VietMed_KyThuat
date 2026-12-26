import {
  MachineInventoryStatus,
  MachineProductCategory,
  MachineStatus,
  OperationalCreatedSource,
  OperationalDataStatus,
} from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ListMachinesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['1'])
  countOnly?: '1';

  @IsOptional()
  @IsIn(['1'])
  demoEligible?: '1';

  @IsOptional()
  @IsEnum(MachineStatus)
  status?: MachineStatus;

  @IsOptional()
  @IsEnum(MachineInventoryStatus)
  inventoryStatus?: MachineInventoryStatus;

  @IsOptional()
  @IsString()
  inventoryStatuses?: string;

  @IsOptional()
  @IsEnum(MachineProductCategory)
  productCategory?: MachineProductCategory;

  @IsOptional()
  @IsEnum(OperationalDataStatus)
  dataStatus?: OperationalDataStatus;

  @IsOptional()
  @IsEnum(OperationalCreatedSource)
  createdSource?: OperationalCreatedSource;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  businessLineId?: string;

  @IsOptional()
  @IsString()
  machineModelId?: string;

  @IsOptional()
  @IsString()
  engineerId?: string;
}
