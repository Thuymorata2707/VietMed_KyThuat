import { RepairPriority, RepairStatus } from '@prisma/client';
import { IsIn, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ListRepairsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['dispatch', 'board'])
  view?: 'dispatch' | 'board';

  @IsOptional()
  @IsIn(['active', 'history'])
  queue?: 'active' | 'history';

  @IsOptional()
  @IsIn(['500'])
  dispatchBatchSize?: '500';

  @IsOptional()
  @IsEnum(RepairStatus)
  status?: RepairStatus;

  @IsOptional()
  @IsEnum(RepairPriority)
  priority?: RepairPriority;

  @IsOptional()
  @IsString()
  machineId?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  productIndustryId?: string;

  @IsOptional()
  @IsString()
  engineerId?: string;

  @IsOptional()
  @IsDateString()
  reportedFrom?: string;

  @IsOptional()
  @IsDateString()
  reportedTo?: string;
}
