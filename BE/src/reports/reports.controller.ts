import { CallHandler, Controller, ExecutionContext, Get, Injectable, Logger, NestInterceptor, Param, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { Observable, finalize } from 'rxjs';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { assertPermission, PERMISSIONS } from '../auth/permissions';
import { RequestUser } from '../common/request-user.type';
import { ReportsService } from './reports.service';

@Injectable()
export class ReportTimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('ReportTiming');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{
      method: string;
      route?: { path?: string };
      path?: string;
    }>();
    const route = request.route?.path ?? request.path ?? 'unknown';
    const startedAt = Date.now();
    return next.handle().pipe(
      finalize(() => {
        this.logger.log(`${request.method} ${route} finished in ${Date.now() - startedAt}ms`);
      }),
    );
  }
}

@UseGuards(JwtAuthGuard)
@UseInterceptors(ReportTimingInterceptor)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('service-ticket-overview')
  getServiceTicketOverview(@CurrentUser() user: RequestUser) {
    assertPermission(user, PERMISSIONS.INSTALLATION_READ);
    assertPermission(user, PERMISSIONS.REPAIR_READ);
    assertPermission(user, PERMISSIONS.MAINTENANCE_READ);
    assertPermission(user, PERMISSIONS.DEMO_LOAN_READ);
    return this.reportsService.getServiceTicketOverview(user);
  }

  @Get('technical/search-options')
  searchTechnicalEntities(
    @CurrentUser() user: RequestUser,
    @Query('search') search = '',
  ) {
    assertPermission(user, PERMISSIONS.INSTALLATION_READ);
    assertPermission(user, PERMISSIONS.REPAIR_READ);
    assertPermission(user, PERMISSIONS.MAINTENANCE_READ);
    assertPermission(user, PERMISSIONS.DEMO_LOAN_READ);
    return this.reportsService.searchTechnicalEntities(user, search);
  }

  @Get('technical')
  getTechnicalReport(
    @CurrentUser() user: RequestUser,
    @Query() query: Record<string, string | undefined>,
  ) {
    assertPermission(user, PERMISSIONS.INSTALLATION_READ);
    assertPermission(user, PERMISSIONS.REPAIR_READ);
    assertPermission(user, PERMISSIONS.MAINTENANCE_READ);
    assertPermission(user, PERMISSIONS.DEMO_LOAN_READ);
    if (query.view === 'customers') {
      assertPermission(user, PERMISSIONS.CUSTOMER_READ);
      assertPermission(user, PERMISSIONS.MACHINE_READ);
    }
    return this.reportsService.getTechnicalReport(user, query);
  }

  @Get('installations')
  getInstallationReport(
    @CurrentUser() user: RequestUser,
    @Query() query: Record<string, string | undefined>,
  ) {
    assertPermission(user, PERMISSIONS.INSTALLATION_READ);
    return this.reportsService.getInstallationReport(user, query);
  }

  @Get('engineers/:engineerId')
  getEngineerReport(
    @CurrentUser() user: RequestUser,
    @Param('engineerId') engineerId: string,
    @Query() query: Record<string, string | undefined>,
  ) {
    assertPermission(user, PERMISSIONS.INSTALLATION_READ);
    assertPermission(user, PERMISSIONS.REPAIR_READ);
    assertPermission(user, PERMISSIONS.MAINTENANCE_READ);
    return this.reportsService.getEngineerReport(user, engineerId, query);
  }

  @Get('models/:modelKey')
  getModelReport(
    @CurrentUser() user: RequestUser,
    @Param('modelKey') modelKey: string,
    @Query() query: Record<string, string | undefined>,
  ) {
    assertPermission(user, PERMISSIONS.INSTALLATION_READ);
    assertPermission(user, PERMISSIONS.REPAIR_READ);
    assertPermission(user, PERMISSIONS.MAINTENANCE_READ);
    return this.reportsService.getModelReport(user, modelKey, query);
  }
}
