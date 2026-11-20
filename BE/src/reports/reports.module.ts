import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReportTimingInterceptor, ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportTimingInterceptor],
})
export class ReportsModule {}
