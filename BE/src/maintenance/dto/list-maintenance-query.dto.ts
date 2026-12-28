import { MaintenanceStatus, MaintenanceType } from '@prisma/client';
import { IsIn, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ListMaintenanceQueryDto extends PaginationQueryDto {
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
  @IsEnum(MaintenanceStatus)
  status?: MaintenanceStatus;

  @IsOptional()
  @IsEnum(MaintenanceType)
  type?: MaintenanceType;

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
  scheduledFrom?: string;

  @IsOptional()
  @IsDateString()
  scheduledTo?: string;
}
