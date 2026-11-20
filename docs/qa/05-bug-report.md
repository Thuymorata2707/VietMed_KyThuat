# Bug Report

## Kết quả xử lý ngày 19/11/2026

Các lỗi dưới đây đã được xử lý trong source hiện tại. Mức kiểm chứng khác nhau: unit test/build/migration đã chạy; kiểm tra lại qua giao diện và API localhost đang chờ vì API không phản hồi và CUA không mở được browser tab. Không dọn dữ liệu QA.

## Medium

### BUG-UI-001 — Customer text overflows into the engineer column in the work table

- **Area:** `/service-tickets` → “Công việc trong kỳ” desktop table.
- **Steps:** Open the page at a viewport where the desktop table is shown and display a row with a long, unbroken customer name such as `QA_VIETMED_BENHVIEN_01`.
- **Expected:** Customer text stays within its cell by wrapping, truncating with a discoverable full value, or using a scrollable table layout; engineer text remains separate and readable.
- **Actual:** Customer text extends beyond its fixed-width cell and collides with the adjacent engineer name, as shown in the user's localhost screenshot.
- **Likely cause:** The desktop table uses `table-fixed` and percentage `colgroup` widths, while customer/engineer cells render raw text without a constrained wrapper, `overflow` handling, or truncation. The desktop table switches on at `min-[1600px]`, where the content area can still be narrower than the full window due to the sidebar and page padding.
- **Evidence:** User screenshot of `localhost:5173/service-tickets`, 2026-11-19 15:24; `FE/src/pages/ServiceTicketsPage/index.tsx` around the table markup.
- **Impact:** Customer and assignee details are difficult to distinguish, increasing the chance of misreading a service row.
- **Severity:** Medium. Reproduced in the provided localhost screenshot.
- **Fix:** Bọc nội dung khách hàng và kỹ sư bằng phần tử `truncate` có `title` đầy đủ trong từng cell.
- **Verification:** FE build PASS. Chưa xác nhận trực quan trên browser sau sửa; viewport regression còn chờ.

### BUG-REP-001 — Technical statistics double-count installation across model aliases

- **Area:** `/technical-statistics` model grouping and technical report aggregation.
- **Steps:** Open `/technical-statistics?from=2026-01-01&to=2026-11-19` and inspect the QA model rows.
- **Expected:** One installation record contributes once to model-level totals; aliases must not duplicate a work item across independently displayed groups.
- **Actual:** The same QA installation appears in both `QA VietMed Huyết học 01` and `QA_VIETMED_MAY_HUYET_HOC_01`, each with installation count 1. A machine also appears in both groups: the table shows machine counts 2 + 1, while DB has two unique QA machines. Global technical summary remains correct at one installation, but grouped rows sum to 2 installations and 3 machines.
- **Evidence/source trace:** Browser table; local DB installation ID `cmwn6ux2w000m57m1j1n2x0wh`; `BE/src/reports/reports.service.ts` `expandModelRows()` expands installation model variants before `groupTechnicalRows()` groups by model ID/label.
- **Impact:** Per-model report readers may overstate installations by alias count and miscompare model workload.
- **Severity:** Medium. Reproduced on localhost, 2026-11-19.
- **Fix:** Tổng hợp `byModel` từ mỗi work row canonical một lần; vẫn giữ expanded aliases cho tùy chọn lọc. Bổ sung regression unit test.
- **Verification:** ReportsService spec PASS; BE build PASS. Chưa truy vấn lại API/UI sau sửa do API local không chạy.

### BUG-CUS-001 — Customer type list cannot represent a health center

- **Area:** Customer create form / customer type enum.
- **Steps:** Open `/customers/new`; inspect the “Loại khách hàng” options.
- **Expected:** A type for a health center if this customer segment is supported by the business requirements.
- **Actual:** Options are Bệnh viện, Phòng khám, Phòng xét nghiệm, Đại lý, Trường đại học, Doanh nghiệp, Khác. The QA health-center scenario had to be stored as `OTHER`.
- **Impact:** Customer classification and type-based filtering/reporting cannot distinguish health centers from other customers.
- **Evidence:** UI type dropdown; local `Customer.customerType = OTHER` for `cmwmx3xnf000457m1eg5xge0c`.
- **Reproduction:** Confirmed on localhost, 2026-11-19.
- **Fix:** Thêm `HEALTH_CENTER` vào Prisma enum, form CRUD, nhãn hiển thị, quick customer của Demo, dashboard aggregate, mã khách hàng `TTYT` và nhận diện import. Migration `20261119153000_add_health_center_customer_type` đã áp dụng vào DB local; Prisma Client đã generate.
- **Verification:** Migration deploy PASS; BE/FE build PASS. Chưa tạo/sửa khách hàng qua UI/API sau migration.

### BUG-TKT-001 — Repair ticket can be assigned and completed without a reported issue description

- **Area:** Repair ticket intake and reporting.
- **Steps:** Create a repair ticket for a customer and machine, select an engineer, continue through the wizard, then complete/save it.
- **Expected:** Capture the caller's reported symptoms/incident before assigning a repair so the reason for service is available in ticket details and reports.
- **Actual:** The UI flow allowed creation and completion without an incident description. Local DB row `SC-191126-001` (`cmwn75ri8000s57m1a77ks3nc`) has `description=NULL`; processing notes and resolution are present separately.
- **Impact:** Repair history and exported/report views can lack the original complaint, making the record harder to interpret or audit.
- **Reproduction:** Confirmed on localhost, 2026-11-19. Medium severity based on loss of service context; confirm intended requirement with product owner.
- **Fix:** Mô tả sự cố bắt buộc trên UI và DTO; service từ chối mô tả rỗng/whitespace khi tạo, và chặn gán/hoàn thành nếu không có mô tả hiệu lực.
- **Verification:** Rule unit test với thiếu/rỗng/whitespace/nội dung hợp lệ PASS; BE/FE build PASS. Chưa gửi request âm/dương qua các API sau sửa do API local không phản hồi.

## Low / data completeness observation

The province selector was available and persisted `provinceId=province-01`, but all five QA records have `ward=NULL`; the first ward selector exposed listed options as disabled. Ward selection is optional in the form (records saved successfully), so this is recorded as a limitation/possible UI defect pending a targeted reproduction, not a failed save.

## Medium

### BUG-MACH-001 — Machine can be linked to a customer while still in stock

- **Area:** Machine edit / inventory lifecycle integrity.
- **Steps:** Create a machine in the warehouse; edit it; assign a customer while leaving warehouse status `IN_STOCK`; save.
- **Expected:** The system should either block customer assignment until the delivery/installation lifecycle allows it, or make the intended meaning of customer ownership explicit and keep inventory semantics consistent. The machine profile's completeness checklist itself describes customer assignment “when delivered/installed”.
- **Actual:** Save succeeded. The machine detail showed one linked customer; DB contained `customerId` and `inventoryStatus=IN_STOCK`, with no installation record. Later demo return intentionally cleared `customerId` as the machine was returned to stock; that does not remove the original inconsistent-state reproduction.
- **Impact:** Customer device counts/profiles can include equipment still recorded as warehouse stock, weakening ownership and inventory reports.
- **Evidence:** Machine `cmwmxgd0h000c57m1b0x5msg1` linked to customer `cmwmx0wzm000057m1x3fnhub0`; inventory status `IN_STOCK`; installations `0`.
- **Reproduction:** Confirmed on localhost, 2026-11-19.
- **Fix:** Quy tắc trạng thái dùng chung từ chối `customerId` khi `inventoryStatus=IN_STOCK`, áp dụng cho thao tác tạo/cập nhật đi qua validator.
- **Verification:** Hai machine-state unit test mới và suite liên quan PASS; BE build PASS. Chưa gửi lại thao tác qua API/UI.

## Low / coverage limitation

Other modules, report formulas, negative cases and responsive sizes remain partly NOT TESTED; absence of evidence is not a clean result.

## Follow-up observations (not confirmed defects)

- **Demo return behavior:** source and final DB confirm return intentionally clears the machine's customer FK while retaining the customer on the demo record; the machine becomes available in stock. This is expected lifecycle behavior, not a separate bug.
- **Machine accessory catalogue linkage:** UI allows free-text accessory attachment and quantity edits; the recorded row had `componentAccessoryId=NULL` and did not change the accessory stock ledger. Confirm intended inventory semantics before classifying as a defect.
