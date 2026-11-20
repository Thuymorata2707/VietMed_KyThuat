# Báo cáo tổng hợp QA — VietMed Quản lý phòng kỹ thuật

**Ngày kiểm thử:** 19/11/2026  
**Môi trường:** Frontend `http://localhost:5173`, API `http://localhost:3000/api`, MySQL local `vietmed_system_mysql` tại loopback. Không kiểm thử hoặc ghi dữ liệu production.  
**Trạng thái:** Sau báo cáo QA, người dùng duyệt sửa 5 lỗi đã xác nhận. Các sửa đổi áp dụng trong working tree local; không deploy, không dọn dữ liệu QA và không sửa các dữ liệu QA cũ.

## 1. Kết luận điều hành

Hệ thống có thể thực hiện được các luồng vận hành cốt lõi đã chọn: quản lý khách hàng và thiết bị, nhập/xuất kho phụ kiện, lắp đặt, mượn/trả demo, sửa chữa và bảo trì. Các thao tác QA quan trọng được đối chiếu qua giao diện, API và các bản ghi DB local; số liệu dashboard và báo cáo khách hàng trong kỳ thử nghiệm khớp với bốn hồ sơ QA.

Tuy nhiên, chưa thể đánh giá hệ thống sẵn sàng phát hành toàn diện. QA ban đầu phát hiện **5 lỗi mức Medium**; cả 5 đã được sửa trong source và có các mức kiểm chứng được liệt kê ở mục 5. Một luồng hỗ trợ ứng dụng bị chặn bởi quyền của tài khoản hiện có; 12 ca NOT TESTED thuộc baseline, cùng 2 ca hồi quy runtime/visual sau sửa chưa chạy. Cần hoàn tất các kiểm tra này trước quyết định phát hành.

## 2. Phạm vi và độ bao phủ

| Chỉ số | Kết quả |
|---|---:|
| Khu vực chức năng phát hiện từ source/UI | 16 |
| Route frontend khai báo | 94 |
| Handler API trong controller | 195 |
| Test case đã ghi nhận, gồm 6 ca hồi quy sau sửa | 59 |
| PASS | 39 |
| FAIL | 5 |
| BLOCKED | 1 |
| NOT TESTED | 14 |
| Bản ghi QA còn lại trong DB local | 28 |
| Tổng bản ghi QA đã tạo, gồm 1 liên kết đã xóa trong CRUD test | 29 |

Số route và handler là số lượng khai báo trong source, không đại diện cho số chức năng nghiệp vụ duy nhất. Module hỗ trợ ứng dụng bị BLOCKED do tài khoản System Admin không có form tạo; kiểm thử với tài khoản kỹ sư chuyên môn đủ quyền chưa thực hiện được. Hai ca hồi quy runtime/visual sau sửa chưa chạy được vì API localhost không phản hồi và CUA không cấp browser tab. Coverage ban đầu còn thiếu ma trận trạng thái, negative case demo, một số bộ lọc/xuất báo cáo, phân quyền nhiều vai trò, tải lớn và layout đa kích thước.

## 3. Điểm mạnh đã xác minh

- Môi trường được xác định là local: FE dùng `localhost:3000/api`, BE kết nối MySQL loopback `vietmed_system_mysql`; `/api/health` trả trạng thái `ok`.
- Năm khách hàng QA, model, máy, phụ kiện và linh kiện được lưu với quan hệ chính xác theo các lần Prisma readback đã thực hiện.
- Lịch sử tồn kho phụ kiện QA-001 cộng khớp: `20 + 10 - 5 = 25`; xuất vượt tồn bị chặn, số lượng 0 bị validation từ chối. CSV tồn kho phản ánh 25.
- Luồng demo được bàn giao và trả; DB cuối ghi `RETURNED`, máy trở lại `IN_STOCK`. Luồng trả chủ động xóa khách hàng khỏi máy khi máy trở lại kho và vẫn giữ khách hàng trên phiếu demo.
- Phiếu lắp đặt tạo máy đã lắp; phiếu sửa chữa và bảo trì chuyển sang `COMPLETED`. Các khóa liên kết khách hàng, máy và kỹ sư được đối chiếu cho các hồ sơ đã tạo.
- Dashboard và báo cáo khách hàng tháng 11 khớp bốn hoạt động QA: một lắp đặt, một sửa chữa, một bảo trì và một demo. Dashboard hiển thị bốn hồ sơ theo kỹ sư và không còn việc mở trong phạm vi mẫu QA.
- Báo cáo Excel/CSV lịch sử đã được mở và kiểm tra cấu trúc, header tiếng Việt và một bộ lọc rỗng. Không khẳng định các file này đại diện cho trạng thái sau các giao dịch cuối.

## 4. Lỗi quan sát được trong baseline QA trước khi sửa

- Thống kê theo model phân nhóm một bản ghi lắp đặt và một máy dưới nhiều nhãn model; cộng các hàng theo model cho kết quả cao hơn dữ liệu duy nhất trong DB.
- Máy có thể được gán khách hàng trong khi vẫn mang trạng thái tồn kho `IN_STOCK`, làm mờ ý nghĩa giữa hàng tồn và thiết bị thuộc khách hàng.
- Phiếu sửa chữa có thể được phân công và hoàn tất mà không lưu mô tả sự cố ban đầu (`description=NULL`).
- Danh mục loại khách hàng không có loại “Trung tâm y tế”; dữ liệu mẫu tương ứng phải lưu dưới `OTHER`.
- Tên khách hàng dài bị tràn sang cột kỹ sư trên bảng “Công việc trong kỳ” của trang Phiếu kỹ thuật.
- Form gắn phụ kiện vào máy hiện cho phép nhập tên tự do; liên kết tạo ra không có `componentAccessoryId` và không làm thay đổi tồn kho catalogue. Cần xác nhận quy tắc nghiệp vụ mong muốn.
- Mẫu QA nhỏ, không kiểm chứng tải lớn, tất cả bộ lọc kết hợp, biên ngày, đủ vai trò, hay tất cả loại file xuất. Mức sẵn sàng dưới đây chỉ dựa trên phạm vi đã thực hiện.

## 5. Kết quả sửa lỗi đã được duyệt

| ID / Mức độ | Thay đổi | Kiểm chứng sau sửa |
|---|---|---|
| BUG-MACH-001 / Medium | Validator từ chối máy `IN_STOCK` có `customerId`, dùng chung cho create/update. | Unit regression PASS; BE build PASS. API/UI retest chưa chạy. |
| BUG-CUS-001 / Medium | Thêm `HEALTH_CENTER` vào Prisma, migration, CRUD, nhãn, form Demo, import, mã khách `TTYT` và dashboard. | Migration deploy vào DB local PASS; Prisma generate và BE/FE build PASS. UI/API round-trip chưa chạy. |
| BUG-TKT-001 / Medium | Bắt buộc mô tả sự cố ở UI/DTO/service; chặn tạo trống và chuyển trạng thái cần kỹ sư nếu thiếu mô tả. | BE/FE build PASS. Chưa gửi request âm/dương qua API sau sửa. |
| BUG-REP-001 / Medium | Báo cáo `byModel` nhóm từng work row canonical một lần; aliases còn dùng cho tùy chọn lọc. | Regression unit test PASS; BE build PASS. API/UI reconciliation chưa chạy. |
| BUG-UI-001 / Medium | Cột khách hàng và kỹ sư truncate trong cell, giá trị đầy đủ có `title`. | FE build PASS. Kiểm tra trực quan các viewport chưa chạy. |

Đợt hồi quy gồm 6 ca: 4 PASS (machine-state, repair-description, report unit regression và migration/schema), 2 NOT TESTED (repair endpoint runtime và UI viewport). 5 FAIL trong baseline 53 ca được giữ làm lịch sử; trạng thái xử lý hiện tại ở `05-bug-report.md`.

## 6. Lỗi đã xác nhận và cách xử lý

| Ưu tiên | ID / Mức độ | Lỗi baseline | Cách đã sửa | Tiêu chí xác nhận sau sửa |
|---|---|---|---|---|
| P1 | BUG-REP-001 / Medium | Thống kê theo model hiển thị cùng một lượt lắp đặt ở hai alias. | Đã đổi nhóm `byModel` sang rows canonical; alias vẫn có trong filter options. | Unit regression PASS; cần đối chiếu API/UI với ID duy nhất sau khi API được khởi động. |
| P1 | BUG-TKT-001 / Medium | Phiếu sửa chữa hoàn tất dù thiếu mô tả sự cố. | Đã bắt buộc mô tả ở UI/DTO/service và chặn chuyển trạng thái nếu thiếu. | Build PASS; cần gửi API/UI request trống và hợp lệ, kiểm tra DB/detail/export. |
| P1 | BUG-MACH-001 / Medium | Máy có khách hàng trong khi `IN_STOCK`. | Đã thêm ràng buộc loại trừ `customerId` khi `IN_STOCK`. | Unit test PASS; cần kiểm tra create/update API và báo cáo khách hàng/thiết bị. |
| P2 | BUG-UI-001 / Medium | Tên khách hàng dài chồng lên kỹ sư. | Đã áp dụng truncate trong cell cùng full value qua `title`. | FE build PASS; cần kiểm tra trực quan ở bốn viewport. |
| P2 | BUG-CUS-001 / Medium | Không thể phân loại trung tâm y tế. | Đã thêm enum và migration local cùng lựa chọn/nhãn/import/dashboard. | Migration và build PASS; cần tạo/sửa/lọc/xuất record bằng API/UI. |

Chi tiết tái hiện, bằng chứng và mức kiểm chứng sau sửa nằm trong [`05-bug-report.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/05-bug-report.md>).

## 7. Các quan sát cần quyết định nghiệp vụ

1. Xác nhận phụ kiện tự do gắn với máy có cần liên kết catalogue và trừ tồn kho không.
2. Cấp hoặc chỉ định tài khoản kỹ sư chuyên môn để kiểm thử đầy đủ hỗ trợ ứng dụng và quyền theo vai trò.

## 8. Đề nghị kế hoạch hồi quy

1. Khởi động lại API local và chạy hai ca hồi quy còn thiếu: mô tả phiếu sửa chữa và bảng tại bốn viewport.
2. Kiểm tra tạo/sửa/lọc/xuất khách hàng trung tâm y tế và đối chiếu Dashboard sau migration.
3. Đối chiếu nhóm model với ID phiếu/máy duy nhất qua API/DB.
4. Kiểm tra ràng buộc máy/khách hàng qua create/update API/UI.
5. Hoàn tất các ca chưa chạy: state matrix, demo invalid/overlap, duplicate/invalid FK, phân quyền, double-submit, API errors, dữ liệu lớn, bộ lọc và export.
6. Chỉ dọn 28 bản ghi QA còn lại sau khi người dùng duyệt.

## 9. Đánh giá sẵn sàng

**Đánh giá: Chưa đủ bằng chứng để kết luận sẵn sàng phát hành.** Năm lỗi đã có sửa đổi trong source; unit test liên quan và build FE/BE thành công, migration loại khách hàng đã áp dụng trên DB local. Hai kiểm chứng runtime/visual sau sửa chưa thực hiện, 12 test case ban đầu còn NOT TESTED và một luồng bị chặn. Cần hoàn tất hồi quy local trước quyết định phát hành.

## Tài liệu QA nguồn

- [`01-feature-inventory.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/01-feature-inventory.md>)
- [`02-test-cases.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/02-test-cases.md>)
- [`03-business-workflow-testing.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/03-business-workflow-testing.md>)
- [`04-report-validation.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/04-report-validation.md>)
- [`05-bug-report.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/05-bug-report.md>)
- [`06-qa-test-data.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/06-qa-test-data.md>)
- [`07-qa-summary.md`](</Users/tuanvietmedhn/Documents/VietMed_KyThuat/docs/qa/07-qa-summary.md>)
