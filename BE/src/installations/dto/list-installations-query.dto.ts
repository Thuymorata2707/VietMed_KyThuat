import { InstallationStatus } from '@prisma/client';
import { IsIn, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ListInstallationsQueryDto extends PaginationQueryDto {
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
  @IsEnum(InstallationStatus)
  status?: InstallationStatus;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  machineId?: string;

  @IsOptional()
  @IsString()
  businessLineId?: string;

  @IsOptional()
  @IsString()
  productIndustryId?: string;

  @IsOptional()
  @IsString()
  installedById?: string;

  @IsOptional()
  @IsDateString()
  installedFrom?: string;

  @IsOptional()
  @IsDateString()
  installedTo?: string;
}
