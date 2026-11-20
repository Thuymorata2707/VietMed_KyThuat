# Feature Inventory — VietMed QA (localhost)

**Snapshot:** 2026-11-19, target FE `http://localhost:5173`, configured local BE `http://localhost:3000/api`.
**Scope note:** Inventory is source-derived from `FE/src/App.tsx`, `FE/src/layouts/AppShell/index.tsx`, `FE/src/config/navigation.tsx`, `BE/src/app.module.ts`, controllers, and `BE/prisma/schema.prisma`. Menu visibility is role-dependent; this session is logged in as System Admin. It is a discovery baseline, not a claim that every route has been exercised.

## Environment and safety

- FE `.env`: API base `http://localhost:3000/api`.
- BE `.env`: MySQL host `127.0.0.1:3306`, database `vietmed_system_mysql` (credentials excluded from this report).
- Initial runtime checks: FE `/` and BE `/api/health` returned HTTP 200; Prisma reported 48 migrations and schema up to date. A shell-sandbox loopback check initially failed, then an approved out-of-sandbox local health check returned `{"status":"ok"}` and read-only Prisma queries completed. FE/BE/DB remained available in the authenticated browser session.
- `.env.production` files exist, but were not used. No production host or database was accessed.
- Working tree had numerous pre-existing FE/BE modifications before QA began; none were changed by QA.

## Discovered application areas

1. Authentication, account settings, role/permission checks.
2. Dashboard and technical statistics.
3. Customers, customer profiles, contacts, engineer assignments.
4. Product industries/business lines, machine models, catalog, components, accessories.
5. Accessory inventory and accessory stock movements.
6. Machines, machine inventory movements, machine accessories, machine engineer assignments.
7. Demo loans, handover, return, preparation, assignments.
8. Service tickets and device-service-ticket intake/return.
9. Repairs, maintenance, assignments, used parts, checklists, work logs.
10. Installations, status/review, assignments and handover document export.
11. Application support cases.
12. Daily work notes/reports, weekly reports, work calendar.
13. Reports: service-ticket overview, technical, installation, engineer, and model reports.
14. Engineer performance and work dispatch/review.
15. Knowledge base, attachments, notifications, audit logs.
16. Users, roles, regions/territories, data import.

## Frontend route map (canonical paths)

| Area | Routes / behavior |
|---|---|
| Access | `/login`, `/account-settings` |
| Overview | `/` |
| Customers | `/customers`, `/customers/new`, `/customers/:id`, `/customers/:id/edit`; legacy customer paths redirect |
| Product catalog | `/product-catalog`, `/product-catalog/industries/:industryId`, `/business-lines`, `/business-lines/manage`, `/business-lines/add-product`, `/business-lines/models/:modelId`, `/product-industries`, `/product-industries/new`, `/product-industries/:id/edit` |
| Machines and warehouse | `/technical-machines`, `/technical-machines/:machineId`, `/technical-machines/:machineId/edit`, `/inventory-movements`, `/accessory-inventory` |
| Work | `/service-tickets`, `/service-tickets/create`, `/repairs/:id/update`, `/maintenance/:id/update`, `/installations`, `/installations/create`, `/installations/:id/update`, `/demo-loans`, `/demo-loans/create`, `/application-support` |
| Engineer operations | `/my-tasks`, `/daily-work`, `/daily-reports`, `/weekly-reports`, `/engineer-performance`, `/technical-statistics` |
| Reports/content | `/reports`, `/knowledge-base` |
| Administration | `/users`, `/roles`, `/regions`, `/data-import` |
| Compatibility redirects | `/repairs`, `/maintenance`, `/machines`, legacy customer paths, unknown paths |

Dynamic CRUD pages are dispatched through `resources` and `adminCrudConfigs` in `FE/src/layouts/AppShell/index.tsx`; actual forms and permitted actions differ by role.

## Local database entities observed in schema

The Prisma schema includes Customer/CustomerContact, ProductIndustry, BusinessLine, MachineModel, MachineComponent, ComponentAccessory, AccessoryStockMovement, Machine/MachineAccessory, MachineInventoryMovement, DemoLoan, DeviceServiceTicket, ApplicationSupportCase, MachineInstallation, Maintenance, Repair, their assignment/history tables, User/Role/Region, work reports/logs, Attachment, AuditLog, Notification and related workflow enums. See `BE/prisma/schema.prisma` for relation and enum definitions.

## UI discovery evidence

- `/accessory-inventory` rendered the accessory catalogue, stock and movement tabs; initial catalogue was empty, then three QA accessories were saved. Accessory 001 stock/movement/CSV workflow was exercised.
- `/` rendered operational KPIs and four work-type chart series. Before QA data creation it showed zero machines and work; existing catalog tables already contained products/models.
- `/customers` initially showed zero customers; after QA submissions it showed five active customers. Customer search returned the matching single row, and the selected customer profile showed linked workflow shortcuts and zero device/work history.
- Customer and technical-statistics report routes were exercised with QA activity; non-empty and no-match Excel exports opened via ExcelJS. Technical-statistics model grouping duplicated a single installation across two aliases (BUG-REP-001). Not every route or viewport has been opened; see `02-test-cases.md` and `07-qa-summary.md` for execution limits.
- Continued localhost coverage exercised demo handover/return (local API), maintenance completion, machine accessory attach/update/remove, five model components through API, and accessory 004/005 creation plus duplicate-code validation. Component and support lifecycle remains unavailable as a complete FE flow under the current role.
- The user-provided `/service-tickets` screenshot confirms a desktop table overlap between a long customer name and the engineer column; tracked as `BUG-UI-001` in the QA bug report.
