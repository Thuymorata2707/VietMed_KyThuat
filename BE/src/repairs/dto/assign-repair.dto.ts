import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AssignRepairDto {
  @IsString()
  @IsNotEmpty()
  engineerId!: string;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string | null;

  @IsOptional()
  @IsDateString()
  completedAt?: string | null;
}
