# Các ca không kiểm chứng đúng bằng Jest/Supertest

Các suite tự động đều mock lớp database. Không ca nào nạp `server.js`, gọi `seedDatabase` hoặc kết nối `.env`/Neon. Những ca dưới đây cần chạy trên trình duyệt, môi trường tải hoặc PostgreSQL kiểm thử riêng.

| Mã | Nội dung cần làm | Vì sao cần làm thủ công / công cụ đề xuất |
|---|---|---|
| DN01 | Đăng nhập tài khoản từng vai trò và xác minh giao diện/điều hướng phù hợp với vai trò đó. | Jest/Supertest kiểm tra được API và thông tin vai trò, không xác minh màn hình thực tế. |
| CH08 | Mở biểu mẫu tạo câu hỏi, xem mã gợi ý, xóa mã rồi lưu. | Kiểm tra hành vi DOM trên trình duyệt; dùng Playwright nếu muốn tự động hóa giao diện. |
| CH07 | Chuẩn bị câu hỏi đã thuộc đề, thử sửa và ghi lại phản hồi cùng dữ liệu trước/sau. | Báo cáo chưa kết luận có được sửa câu hỏi đã dùng hay không; chưa thể chấm pass/fail trước khi nhóm thống nhất. |
| DE14 | Chuẩn bị đề đã chấm, thử sửa và ghi lại phản hồi cùng dữ liệu trước/sau. | Báo cáo chưa kết luận có được sửa đề đã chấm hay không; chưa thể chấm pass/fail trước khi nhóm thống nhất. |
| DE09 | Tra cứu mã đề không tồn tại và kiểm tra danh sách rỗng cùng thông báo trên giao diện. | API có thể xác minh trả danh sách rỗng; thông báo hiển thị là kiểm tra giao diện. |
| DIEM08 | Lưu điểm cho một sinh viên, cập nhật điểm và kiểm tra database chỉ còn một kết quả cho cặp mã đề/MSSV. | Jest xác minh API dùng thao tác upsert; database kiểm thử riêng mới xác minh được constraint và số dòng thực tế. |
| P01 | Đo thời gian lưu câu hỏi, lưu kết quả, lưu đề, tra cứu và lập báo cáo theo ngưỡng trong báo cáo. | Cần database có quy mô dữ liệu xác định; Jest với mock không đo thời gian truy vấn thực tế. |
| P02 | Tăng số người dùng đăng nhập và tra cứu đồng thời, ghi tỷ lệ lỗi và thời gian đáp ứng. | Dùng k6/Artillery với môi trường thử biệt lập và số lượng người dùng đã thống nhất. |
| P03 | Gửi đồng thời hai lần tạo cùng mã câu hỏi, xác minh chỉ một bản ghi tồn tại. | Cần kiểm tra constraint và cạnh tranh giao dịch trên PostgreSQL kiểm thử riêng; mock không kiểm tra khóa/unique ở DB. |
| BM02 | Gửi 31 request đăng nhập trong 15 phút từ cùng IP, xác minh giới hạn request. | Rate limiter được gắn tại `server.js`; không nạp file này trong suite để tránh khởi tạo DB. Dùng môi trường staging/test, không chạy trên production. |
| TT01 | Thực hiện luồng chính trên Chrome, Edge và Firefox. | Kiểm tra giao diện/rendering cần trình duyệt; ghi phiên bản trình duyệt và kết quả. |
| SD01 | Nhập thiếu dữ liệu trên form và đánh giá thông báo có rõ, chỉ đúng trường cần sửa không. | Cần người kiểm thử quan sát giao diện; có thể bổ sung Playwright cho phần xác nhận nội dung. |

## Ca cần nhóm xác nhận yêu cầu

- CH07 và DE14: báo cáo chưa kết luận việc có được sửa câu hỏi/đề đã dùng hoặc đã chấm hay không. Chạy thủ công để ghi nhận phản hồi và dữ liệu; chưa gán kết quả đạt/trượt cho tới khi nhóm chốt yêu cầu.
- LOP01–LOP05, SV01–SV04 và DE13: báo cáo mô tả giảng viên quản lý lớp, trong khi code hiện yêu cầu vai trò quản lý ở một số thao tác.
- TK01–TK02: QĐ4 yêu cầu gắn mã giảng viên, nhưng API/tables hiện tại chưa thể hiện trường này. Test giữ yêu cầu từ báo cáo và có thể thất bại để chỉ ra khoảng trống.
- DIEM03: QĐ3 yêu cầu điểm là bội số 0,5; code hiện chỉ kiểm tra khoảng 0–10. Test API giữ kết quả mong đợi từ QĐ3.
