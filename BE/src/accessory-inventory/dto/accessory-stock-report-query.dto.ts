import { IsDateString, IsIn, IsOptional } from 'class-validator';

export class AccessoryStockReportQueryDto {
  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;

  @IsOptional()
  @IsIn(['day', 'month', 'year'])
  groupBy?: 'day' | 'month' | 'year';
}
