# Business Workflow Testing

## Environment boundary

UI activity used `http://localhost:5173`, API `http://localhost:3000/api`, and loopback MySQL `vietmed_system_mysql`. QA records were created using the UI/API and queried read-only in local Prisma. A brief shell-access restriction was resolved; final health and DB checks succeeded. No production target, direct DB mutation, source change, or cleanup was performed.

## Executed lifecycles

| Workflow | Result | Evidence and limits |
|---|---|---|
| Customer creation and profile | PARTIAL | Five customers created via UI and DB readback; exact search returned one clinic and profile fields matched. Customer edit, contact CRUD, duplicate-code behavior, status filters and deletion were not tested. The center scenario had to be saved as OTHER because no health-center type exists (BUG-CUS-001). |
| Model → machine inventory → customer | PARTIAL / FAIL | Model `cmwmxe6k3000a57m1q551lq7p` and machine `cmwmxgd0h000c57m1b0x5msg1` persisted with their FKs. The machine accepts a customer while `IN_STOCK`; subsequently the demo workflow made it `RESERVED`. The initially inconsistent assignment remains reproducible evidence for BUG-MACH-001. |
| Installation | PASS for create-to-installed path | Created `LD-191126-001` (`cmwn6ux2w000m57m1j1n2x0wh`) as pending, then updated to installed through UI. That action created machine `cmwn74gi6000p57m17aexdm6s` with serial `QA_VIETMED_INSTALL_SN_001`; DB links installation, customer and model, and machine has `inventoryStatus=INSTALLED`, `status=ACTIVE`. Reopen/history and document export were not tested. |
| Repair | PARTIAL / PASS for status update | Created `SC-191126-001` (`cmwn75ri8000s57m1a77ks3nc`) with engineer, customer and installed machine. Processing/result fields were saved; after explicit save DB status is COMPLETED and `completedAt` set. The ticket's `description` is NULL because no issue-report field was captured in the creation/update flow (BUG-TKT-001). Parts/work-log/close-reopen/history were not tested. |
| Demo loan | PASS for basic lifecycle | `DM-2026-0009` (`cmwmzsb7g000j57m1vakctq92`) saved PLANNED, then local authenticated API handover and return both returned 201; refreshed UI showed `Đã thu hồi` and machine `Trong kho`. Final DB confirms RETURNED and `IN_STOCK` with three inventory movements. Source explicitly clears machine `customerId` on return, as part of stock release. Invalid dates and overlapping loans remain untested. |
| Accessory stock/catalogue | PASS for one stock item and five catalogue items | Accessory `cmwmy9fq9000f57m14dth6yzr` ledger +20, +10, -5 reconciles to UI/CSV balance 25; overdraw blocked; zero quantity native validation blocked; negative quantity entry reverted and was cancelled. Four other accessories were saved under the QA model with zero stock movements. |
| Maintenance | PASS for assigned-to-completed path | `BT-191126-001` (`cmwn8dqtz001357m1xuzpk587`) created from UI, assigned, checklist/result saved and completed; Prisma readback confirmed status, completion timestamp and customer/machine/engineer links. Other maintenance states and reopen behavior remain untested. |
| Machine accessory | PASS for attach/update/remove | Free-text item added to installed QA machine, quantity updated from 1 to 2, then relation removed. Prisma confirmed `componentAccessoryId=NULL` and no surviving relation after removal. The operation did not create a catalogue-linked accessory or stock movement; that limitation should be considered in inventory expectations. |
| Machine components | API-only PASS for creation | Five uniquely coded components returned 201 from authenticated local API and were associated with QA model; final DB read confirmed all five codes/FKs. No component creation UI was found, so this is not FE workflow coverage. |
| Accessory catalogue extension | Partial PASS | UI created accessories 004 and 005, search found 005, and edit form saved a note. Duplicate code was rejected. Final DB read confirmed IDs/model FKs; edited note value was not specifically selected for verification. |
| Application support | BLOCKED | Admin UI showed an empty state without create form; source role condition requires a lab-application specialist engineer. No eligible role credentials/session were available. |

## Not executed

No five-state repair matrix, demo invalid-date/overlap scenario, installation DOCX export, role-switch test, repeated-submit/load stress or four-viewport layout matrix was executed. Application-support create/update remains BLOCKED by role scope. These are NOT TESTED/BLOCKED, not assumed working.

## Cross-module consistency

- The installed machine is linked to the QA customer and model; installation points to that machine.
- Demo loan lifecycle reached RETURNED; refreshed UI and final DB show the machine back in `IN_STOCK`. Source intentionally clears machine `customerId` on return while retaining the customer on the demo loan. A transient nested API response included a stale RESERVED snapshot, but persisted state is correct, so no separate bug is confirmed.
- The completed repair is linked to the installed QA machine and customer. Repair completion did not change that machine away from ACTIVE.
- Accessory balance agrees with movement arithmetic only for accessory 001; accessory 002 has zero movements and zero UI balance.
- Final DB readback: customer 5, machines 2, model catalog 81 (1 QA), accessory 5, component 5, accessory movements 3, machine inventory movements 3, demo 1 (RETURNED), installation 1 (INSTALLED), repair 1 (COMPLETED), maintenance 1 (COMPLETED), QA support 0. Both machines ACTIVE; one inventory INSTALLED and one IN_STOCK. Targeted reads confirmed the QA accessory/component model FKs; machine accessory relation table is empty after the UI removal test.

No code/schema changes or direct DB updates were made. QA data remains for report checks; cleanup awaits user approval.
