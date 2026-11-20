# VietMed QA Summary

**As of:** 2026-11-19. **Target:** FE `http://localhost:5173`, API `http://localhost:3000/api`, local DB `vietmed_system_mysql` at loopback. No production system or data was accessed.

## Results

- **Application areas and functions:** 16 areas discovered; FE source declares 94 routes (including redirects and dynamic resource routes), and BE controllers contain 195 route-handler decorators. These are inventory counts, not 289 unique user functions. See `01-feature-inventory.md`.
- **Test cases:** **53 recorded — PASS 35, FAIL 5, BLOCKED 1, NOT TESTED 12**. PASS/FAIL reflect performed checks and stated evidence limits; API-only and historical snapshot checks are labeled accordingly.
- **Remediation regression checks:** 6 new checks recorded — PASS 4 (machine-state, repair-description and report unit tests, local customer-type migration/schema), NOT TESTED 2 (repair endpoint runtime and visual table check). The original 53-case baseline is preserved above; bug fixes do not erase the historical failures.
- **QA data:** **28 retained rows** and **29 total created including one machine-accessory link later removed**: 5 customers, 1 model, 2 machines, 5 accessories, 3 accessory stock movements, 3 machine inventory movements, 1 demo loan, 1 installation, 1 repair, 1 maintenance, 5 components. Final targeted DB read verified business-record counts and accessory IDs. Full register in `06-qa-test-data.md`.
- **Business workflows:** Customer/profile, catalogue/model, machine/customer, accessory inventory, demo, installation, repair, maintenance, components and machine-accessory CRUD were exercised to varying depth. Demo reached RETURNED by API with refreshed UI/DB confirmation; maintenance reached COMPLETED; component creates were API-only. Application support remains blocked by current role access. State matrices and negative flows remain partial.
- **Report validation:** Refreshed dashboard and November report reconcile 4 activities (installation 1, repair 1, maintenance 1, demo 1), 4 engineer assignments, 2 machines (ACTIVE 2 / INSTALLED 1), and an empty open-work queue; QA differences 0. Customer report shows 4 QA hospital records with matching category counts. Technical statistics has a confirmed per-model alias double count (+1 installation) tracked as BUG-REP-001. Historical Excel/CSV snapshots opened; current post-transition Excel export remains untested; accessory ledger/CSV is 25 units.
- **Integrity:** Final DB reads from the test phase confirmed QA counts and key FKs: 5 customers, 2 machines, 5 accessories, 5 components, 3 accessory stock movements, 3 machine inventory movements, 1 demo, 1 installation, 1 repair, 1 maintenance. Demo return intentionally cleared machine customer FK and restored IN_STOCK. The original repair retains `description=NULL`; the new validation prevents reproducing this through create/update, but this legacy row was not changed. Machine accessory was free-text, unlinked to catalogue and did not change stock.
- **Environment:** FE/BE configs point to loopback (`localhost:5173`, `localhost:3000`, DB `127.0.0.1:3306/vietmed_system_mysql`); initial QA `/api/health` was `ok`. During remediation API localhost stopped responding. Prisma migration deploy and generation succeeded against local `vietmed_system_mysql`; production was not accessed.
- **Fixes:** Five source fixes applied. Focused machine, repair-description and report regression suites passed (14 tests); BE and FE builds passed. Health-center enum migration applied locally. Repair endpoint behavior and service-ticket truncation still need browser/API re-test; CUA could not acquire a browser tab.

## Confirmed baseline defects and remediation

1. **Medium BUG-MACH-001:** customer can be assigned while a machine remains in warehouse `IN_STOCK`; customer/device and stock semantics may conflict.
2. **Medium BUG-CUS-001:** customer type options cannot represent a health center; the test customer had to be stored as OTHER.
3. **Medium BUG-TKT-001:** repair can be assigned/completed without capturing the reported issue; saved description is NULL.
4. **Medium BUG-REP-001:** technical-statistics model rows duplicate an installation across model aliases, although the global total and DB both show one.
5. **Medium BUG-UI-001:** long customer names overflow into the engineer column in the service-ticket work table.

See `05-bug-report.md` for reproduction, evidence, changes, and verification level. All five defects have code changes. Three received direct unit/migration regression checks; the two remaining runtime/visual checks are explicitly NOT TESTED after the fix.

## Coverage and readiness

Coverage is **partial and insufficient to certify the system ready for production use**. Core selected persistence and several workflows are evidenced, but broad role behavior, repair state matrix, support creation, invalid demo scenarios, most negative cases, responsive sizes, large data, comprehensive filters and post-transition exports remain BLOCKED/NOT TESTED. No whole-system readiness PASS is issued.

## Priority next steps

1. Restart local API and confirm repair blank-description requests are rejected, valid requests persist, and existing repair detail/report still renders.
2. Confirm the service-ticket table at 1920×1080, 1440×900, 768×1024 and 390×844; verify title/full value access and no collision.
3. Create/edit a health-center customer through UI/API and verify list, dashboard counts, filters and export after migration.
4. Reconcile technical-statistics model groups against unique installation/machine IDs via API and UI.
5. Confirm the machine/customer state rejection through create and update APIs and assess effects on customer/device reports.
6. Continue E2E coverage for application support under an eligible role, demo invalid cases and role-specific queues; finish report filters/exports, date boundaries, responsive viewport, API negatives and data load.
7. Keep current QA records until report checks are finished; request approval before cleanup.

**Cleanup:** None performed. The 28 retained QA rows remain in the local DB pending report review and the user's approval before deletion.
