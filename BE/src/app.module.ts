import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AccessoryInventoryModule } from './accessory-inventory/accessory-inventory.module';
import { ApplicationSupportModule } from './application-support/application-support.module';
import { AttachmentsModule } from './attachments/attachments.module';
import { AuthModule } from './auth/auth.module';
import { BusinessLinesModule } from './business-lines/business-lines.module';
import { CustomersModule } from './customers/customers.module';
import { AppConfigModule } from './config/app-config.module';
import { DailyWorkNotesModule } from './daily-work-notes/daily-work-notes.module';
import { DailyReportsModule } from './daily-reports/daily-reports.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DemoLoansModule } from './demo-loans/demo-loans.module';
import { DeviceServiceTicketsModule } from './device-service-tickets/device-service-tickets.module';
import { EngineerProfilesModule } from './engineer-profiles/engineer-profiles.module';
import { EngineerChatModule } from './engineer-chat/engineer-chat.module';
import { InventoryMovementsModule } from './inventory-movements/inventory-movements.module';
import { InstallationsModule } from './installations/installations.module';
import { KnowledgeArticlesModule } from './knowledge-articles/knowledge-articles.module';
import { MachineModelsModule } from './machine-models/machine-models.module';
import { MachineComponentsModule } from './machine-components/machine-components.module';
import { MachinesModule } from './machines/machines.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductIndustriesModule } from './product-industries/product-industries.module';
import { RegionsModule } from './regions/regions.module';
import { ReportsModule } from './reports/reports.module';
import { RepairsModule } from './repairs/repairs.module';
import { RolesModule } from './roles/roles.module';
import { UsersModule } from './users/users.module';
import { WeeklyReportsModule } from './weekly-reports/weekly-reports.module';
import { HttpCacheInterceptor } from './common/interceptors/http-cache.interceptor';
import { WorkOperationsModule } from './work-operations/work-operations.module';
import { TerritoriesModule } from './territories/territories.module';
import { DataImportsModule } from './data-imports/data-imports.module';

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'public'),
      exclude: ['/api*'],
      serveStaticOptions: {
        setHeaders(res, file) {
          if (/[-.][a-zA-Z0-9_-]{8}\.(js|css|woff2|png|svg)$/.test(file)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (file.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      },
    }),
    PrismaModule,
    AppConfigModule,
    AccessoryInventoryModule,
    ApplicationSupportModule,
    AuditLogsModule,
    AttachmentsModule,
    AuthModule,
    BusinessLinesModule,
    UsersModule,
    RolesModule,
    RegionsModule,
    TerritoriesModule,
    DataImportsModule,
    CustomersModule,
    DailyWorkNotesModule,
    DailyReportsModule,
    MachinesModule,
    DashboardModule,
    DemoLoansModule,
    DeviceServiceTicketsModule,
    RepairsModule,
    EngineerProfilesModule,
    EngineerChatModule,
    MaintenanceModule,
    NotificationsModule,
    InventoryMovementsModule,
    InstallationsModule,
    KnowledgeArticlesModule,
    MachineModelsModule,
    MachineComponentsModule,
    ProductIndustriesModule,
    WeeklyReportsModule,
    ReportsModule,
    WorkOperationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpCacheInterceptor,
    },
  ],
})
export class AppModule {}
