# Report and Dashboard Validation

## Dashboard — refreshed with QA operations

At `localhost:5173/`, period `01/01/2026–19/11/2026`, the refreshed dashboard shows **4 activities**: installation 1, repair 1, maintenance 1, demo 1. Engineer workload shows Nguyễn Việt Hải with 4. The November report also shows 4 activity rows on 19/11. Targeted Prisma readback confirms one QA row in each category and final completion/return states; QA-scope difference is 0. The dashboard open-work queue is 0 after demo return and the completed repair, maintenance and installation. This validates the QA sample, not all roles or global totals.

Open-work queue categories display repair 0, maintenance 0, installation 0, demo 0, device receipt/return 0. DB confirms repair COMPLETED, maintenance COMPLETED, installation INSTALLED and demo RETURNED. The empty open queue matches these QA states. This is a scoped reconciliation and does not validate all role/region scopes or date-boundary cases.

Asset cards show 2 machines, 2 active, 0 in maintenance/repair/inactive, and 2/2 verified. DB has two machines with status ACTIVE: one IN_STOCK and one INSTALLED. Installed-inventory KPI shows 1, matching the single `inventoryStatus=INSTALLED` record. Machine operational status and inventory status are separate concepts.

## Other reports and exports

| Metric/report | UI observed | Local DB ground truth | Difference | Status |
|---|---:|---:|---:|---|
| QA customers | 5 | 5 QA customer rows | 0 | PASS for QA sample only |
| QA machine inventory | 2; ACTIVE 2; INSTALLED 1 | 2 machines, status ACTIVE 2, inventory INSTALLED 1, IN_STOCK 1 | 0 | PASS for observed Dashboard metrics |
| Activity in current year (QA sample) | 4; installation 1, repair 1, maintenance 1, demo 1 | Installation 1, Repair 1, Maintenance 1, DemoLoan 1 | 0 | PASS for observed QA rows |
| Open-work queue (QA sample) | 0 open | Demo RETURNED; repair COMPLETED; maintenance COMPLETED; installation INSTALLED | 0 | PASS for observed QA rows |
| Monthly report, 1–30 Nov before final transitions | Summary 2 works; customer activity 1, machine activity 1, engineer 1 | Then-current installation pending + demo planned = 2 | 0 | PASS for that snapshot |
| Customer monthly report | QA hospital: 2 works (installation + demo) | Then-current DB had 1 installation + 1 demo | 0 | PASS for that snapshot |
| Customer filter with QA clinic | 0 activities | No QA operational rows linked to clinic | 0 | PASS for filter scenario |
| Technical stats by model | Two rows for QA model aliases; both show installation 1; machine counts are 2 and 1 | DB has one QA model, two unique machines and one installation | Grouped installation total 2 vs DB 1 (+1); grouped machine total 3 vs DB 2 (+1) | FAIL — BUG-REP-001 |
| Customer report | QA hospital row shows 4 total: installation 1, repair 1, maintenance 1, demo 1; 1 customer / 2 activity-linked machines | QA DB has four associated work rows; customer has installed-machine and demo history | 0 for work counts | PASS for tested customer/date filter |
| Accessory inventory | QA item 001 stock 25 | Movement deltas +20 +10 -5 = 25 | 0 | PASS for one item |

The technical-statistics table has two rows for one QA model: `QA VietMed Huyết học 01` and `QA_VIETMED_MAY_HUYET_HOC_01`. The API grouping path expands an installation across model variants, then groups by model ID/label; it also repeats a machine across those alias groups. Global totals remain correct (1 installation, 2 unique machines), but grouped rows sum to 2 installations and 3 machines. This is a confirmed grouped-report double count (BUG-REP-001). The customer report was refreshed separately: QA hospital shows four work items (one each installation, repair, maintenance and demo) matching QA records.

## Excel / CSV exports

- The non-empty summary workbook `/private/tmp/QA_VIETMED_report_nonempty_2026-11.xlsx` opened with ExcelJS: sheet `Bao cao`, 6 rows, 11 columns, title/date/header plus 2 detail rows. Rows reflected the UI/DB snapshot at export time (pending installation + planned demo; export occurred before installation finalized and repair ticket was created).
- The filtered empty workbook `/private/tmp/QA_VIETMED_report_filtered_empty.xlsx` opened with ExcelJS: 4 rows, 11 columns and no detail rows. An engineer filter with no matching records was honored.
- The accessory CSV `/private/tmp/kho-phu-kien-2026-11-19.csv` had UTF-8 BOM and Vietnamese headers; its QA item quantity 25 matched UI and ledger.
- Export after subsequent ticket transitions, all report types, exact date-boundary filtering, large result pagination, PDF/DOCX outputs, and Excel numeric/date cell formats were not tested. Vietnamese values were present in headers; full encoding fidelity for non-empty Vietnamese detail cells was not exhaustively validated.

## Limitations

The database contains 81 machine models (one QA model) and five QA customers; final DB readback verified the QA rows. The high-level report and customer view reconcile for the tested date window. Technical-statistics per-model grouping demonstrably duplicates the installation across aliases. Role/region access, all combined filters, date boundaries and post-transition Excel export remain NOT TESTED. No unsupported report is marked PASS.
