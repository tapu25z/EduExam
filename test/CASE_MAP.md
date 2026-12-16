# Mapping mã test case trong báo cáo

| Mã trong DOCX | Suite / trạng thái |
|---|---|
| DN01–DN06, PQ01–PQ02, BM01 | `auth.test.js` (DN01 còn kiểm tra giao diện thủ công) |
| CH01–CH06, CH09–CH11 | `questions.test.js` |
| PQ03 | `data-isolation.test.js` |
| TC01–TC04, MH01–MH02 | `organization-subject.test.js` |
| LOP01–LOP05, SV01–SV04 | `classes.test.js` |
| DE01–DE13 | `exams.test.js` |
| DIEM01–DIEM09, BC01–BC04 | `grading-report.test.js` (DIEM08 còn kiểm tra số dòng thủ công) |
| TK01–TK06, BM03 | `accounts.test.js` |
| CH07–CH08, DE14, P01–P03, BM02, TT01, SD01 | `MANUAL_TESTS.md` |
| DE09 | API danh sách rỗng trong `exams.test.js`; thông báo giao diện trong `MANUAL_TESTS.md` |

Tài liệu có 76 mã: 67 mã có test tự động, 9 mã chỉ kiểm tra thủ công; DN01 và DE09 còn có phần kiểm tra giao diện thủ công. Các mã TK01–TK02 và DIEM03 giữ nguyên kết quả mong đợi theo báo cáo; test có thể fail vì code hiện tại chưa thể hiện đủ QĐ4/QĐ3. CH07 và DE14 được kiểm tra thủ công vì báo cáo chưa chốt kết quả mong đợi. Các điểm lệch vai trò và nghiệp vụ được ghi trong `MANUAL_TESTS.md`.
