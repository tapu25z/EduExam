# Kế hoạch nâng cấp hệ thống EduExam: Phân quyền 3 vai trò & Đa tổ chức (Multi-tenant)

## 1. Tổng quan mục tiêu & Kiến trúc phân quyền

Nâng cấp hệ thống **EduExam** từ mô hình 2 vai trò (`admin`, `giangvien`) sang mô hình **3 vai trò (`admin`, `quanly`, `giangvien`) + Đa tổ chức (Multi-tenant)** với ranh giới trách nhiệm rõ ràng:

1. **Admin (`admin`) — Duy nhất 1 tài khoản trong toàn hệ thống**:
   * Thuần quản trị hệ thống: quản lý tài khoản (`quanly` / `giangvien`), khóa/mở khóa, đặt lại mật khẩu, quản lý danh sách **Tổ chức** (xem chi tiết, khóa/mở khóa tổ chức), và xem **Dashboard tổng quan toàn hệ thống**.
   * Không trực tiếp tham gia nghiệp vụ giảng dạy/khảo thí (ẩn toàn bộ tab Câu hỏi, Đề thi, Chấm thi, Tra cứu, Lớp học, Môn học, Báo cáo cá nhân).
   * Không cho phép tự đăng ký hoặc tạo thêm tài khoản `admin` thứ hai.

2. **Quản lý (`quanly`) — Quản lý học vụ & 1 Tổ chức riêng biệt**:
   * Tự đăng ký tài khoản, chọn vai trò `quanly` ở bước onboarding, và tạo **1 Tổ chức (Trường/Khoa)** riêng của mình (quan hệ 1-1).
   * Hệ thống sinh **mã tham gia (`maThamGia`)** cho tổ chức; Quản lý có thể sao chép hoặc tạo lại mã mới.
   * **Duyệt / Từ chối / Gỡ** các tài khoản Giảng viên gửi yêu cầu tham gia vào tổ chức.
   * Quản lý danh mục **Môn học** riêng của tổ chức, quản lý **Lớp học & Sinh viên** (kèm phân công Giảng viên phụ trách lớp), giám sát (chỉ đọc) toàn bộ **Đề thi & Bảng điểm**, và lập **Báo cáo tổng hợp năm học** của toàn tổ chức.
   * Không trực tiếp soạn câu hỏi, ra đề thi hay nhập điểm chấm thi.

3. **Giảng viên (`giangvien`) — Chuyên môn khảo thí trong 1 Tổ chức**:
   * Tự đăng ký tài khoản, chọn vai trò `giangvien` ở bước onboarding, nhập `maThamGia` của một tổ chức để gửi yêu cầu gia nhập và chờ Quản lý duyệt.
   * Khi ở trạng thái chưa có tổ chức / đang chờ duyệt (`pending`) / bị từ chối (`rejected`), bị chặn truy cập các tính năng và API nghiệp vụ; giao diện hiển thị màn hình onboarding/chờ duyệt.
   * Sau khi được duyệt (`approved`), Giảng viên thực hiện chuyên môn khảo thí theo đúng các quy định nghiệp vụ (**QĐ1, QĐ2, QĐ3**): soạn Câu hỏi, soạn Đề thi (theo danh mục Môn học của tổ chức), Chấm thi trên **các lớp được Quản lý phân công**, Tra cứu đề thi, xem Lớp được phân công (chỉ đọc) và lập Báo cáo cá nhân.

---

## 2. Thiết kế Cơ sở dữ liệu (`database/schema.sql` & `database/seedData.js`)

### 2.1. Bảng `TaiKhoan`
* Mở rộng ràng buộc cột `vaiTro`:
  * `vaiTro TEXT NOT NULL CHECK (vaiTro IN ('admin', 'quanly', 'giangvien', 'pending')) DEFAULT 'pending'`
* Tài khoản tự đăng ký mới khởi tạo với `vaiTro = 'pending'` và `trangThai = 'active'`.
* Đảm bảo **chỉ có duy nhất 1 tài khoản `admin`** trong toàn hệ thống (ràng buộc ở tầng API và seed/migration).

### 2.2. Bảng mới `ToChuc` (Quan hệ 1-1 với Quản lý)
| Cột | Kiểu & Ràng buộc | Mô tả |
| :--- | :--- | :--- |
| `toChucId` | `INTEGER PRIMARY KEY AUTOINCREMENT` | ID tổ chức |
| `tenToChuc` | `TEXT NOT NULL` | Tên trường / khoa / tổ chức |
| `maThamGia` | `TEXT NOT NULL UNIQUE` | Mã tham gia duy nhất để Giảng viên gửi yêu cầu |
| `ownerAccountId` | `INTEGER NOT NULL UNIQUE` | `FOREIGN KEY` tới `TaiKhoan(accountId)` (mỗi Quản lý sở hữu tối đa 1 tổ chức) |
| `trangThai` | `TEXT NOT NULL CHECK (trangThai IN ('active', 'locked')) DEFAULT 'active'` | Trạng thái tổ chức (Admin có thể khóa/mở khóa) |
| `ngayTao` | `TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP` | Ngày khởi tạo |

### 2.3. Bảng mới `ThanhVienToChuc` (Quan hệ 1-1 giữa Giảng viên và Tổ chức)
| Cột | Kiểu & Ràng buộc | Mô tả |
| :--- | :--- | :--- |
| `accountId` | `INTEGER PRIMARY KEY` | `FOREIGN KEY` tới `TaiKhoan(accountId)` (mỗi GV chỉ gắn với 1 tổ chức tại một thời điểm) |
| `toChucId` | `INTEGER NOT NULL` | `FOREIGN KEY` tới `ToChuc(toChucId)` |
| `trangThai` | `TEXT NOT NULL CHECK (trangThai IN ('pending', 'approved', 'rejected')) DEFAULT 'pending'` | Trạng thái phê duyệt của Quản lý |
| `ngayGui` | `TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm gửi yêu cầu |
| `ngayDuyet` | `TEXT` | Thời điểm Quản lý duyệt / từ chối |

### 2.4. Phân lập dữ liệu các bảng nghiệp vụ theo `toChucId`
* **`MonHoc`**:
  * Thêm cột `toChucId INTEGER NOT NULL`, đặt khóa chính kép `PRIMARY KEY (toChucId, maMon)` để mỗi Tổ chức quản lý danh mục môn học độc lập (không trùng mã môn giữa các tổ chức).
  * Cập nhật khóa ngoại ở `CauHoi(toChucId, maMon)` và `DeThi(toChucId, maMon)` tham chiếu về `MonHoc(toChucId, maMon)`.
* **`CauHoi`**:
  * Thêm cột `toChucId INTEGER NOT NULL` (`accountId` là Giảng viên sở hữu câu hỏi).
* **`DeThi`**:
  * Thêm cột `toChucId INTEGER NOT NULL` (`accountId` là Giảng viên sở hữu đề thi).
* **`Lop`**:
  * Thêm cột `toChucId INTEGER NOT NULL`.
  * Cột `accountId` đóng vai trò **Giảng viên được Quản lý phân công phụ trách lớp** (có thể `NULL` nếu chưa phân công).

### 2.5. Chiến lược Migration (`seedData.js`) & Dữ liệu mẫu
* **Migration an toàn cho `database.sqlite` hiện có**:
  * Tự động rebuild bảng `TaiKhoan`, `MonHoc`, `CauHoi`, `DeThi`, `Lop` (bật `PRAGMA foreign_keys = OFF` trong transaction khi migrate, sau đó bật lại) để bảo toàn dữ liệu cũ mà không làm gãy khóa ngoại.
* **Tài khoản demo & Tổ chức mẫu**:
  * `admin` (mật khẩu `admin123`, `vaiTro = 'admin'`) — tài khoản Quản trị viên duy nhất.
  * `quanly` (mật khẩu `quanly123`, `vaiTro = 'quanly'`) — chủ sở hữu tổ chức mẫu **"Đại học CNTT - Khoa CNPM"** với `maThamGia = 'UIT2026'`.
  * `giangvien` (mật khẩu `gv123456`, `vaiTro = 'giangvien'`) — thành viên `approved` thuộc tổ chức mẫu, sở hữu bộ dữ liệu mẫu câu hỏi/đề thi/điểm và được phân công các lớp mẫu.

---

## 3. Luồng Xác thực, Chọn Role & Gia nhập Tổ chức

```
[Đăng ký (POST /api/auth/register)]
        │ (tạo user với vaiTro = 'pending', tự động cấp token)
        ▼
[Bước Chọn Role (POST /api/auth/select-role)]
   ├── Chọn 'quanly' ──► Chưa có ToChuc? ──► [Màn hình Tạo Tổ chức (POST /api/to-chuc)]
   │                                                │ (tạo tổ chức + tùy chọn khởi tạo 4 môn mẫu)
   │                                                ▼
   │                                         [Vào giao diện Quản lý + nhận maThamGia]
   │
   └── Chọn 'giangvien' ──► [Màn hình Nhập mã tham gia (POST /api/to-chuc/tham-gia)]
                                 │
                    ┌────────────┴────────────┐
                    ▼                         ▼
           [pending: Chờ duyệt]      [rejected: Bị từ chối]
     (Kiểm tra lại / Hủy yêu cầu)    (Nhập mã tổ chức khác)
                    │
         (Quản lý Accept -> 'approved')
                    ▼
          [Vào giao diện Giảng viên]
```

### Middleware phân quyền (`middleware_auth.js`)
1. `requireAuth`:
   * Xác thực Bearer token trong session store.
   * Truy vấn trạng thái mới nhất của tài khoản từ DB; nếu bị khóa (`trangThai === 'disabled'`) thì thu hồi session và trả về `401/403`.
   * Đính kèm thông tin `req.user` gồm: `accountId`, `tenDangNhap`, `hoTen`, `vaiTro`, `toChuc` (`toChucId`, `tenToChuc`, `maThamGia`, `trangThaiToChuc`, `trangThaiThanhVien`).
2. `requireRole(...roles)`:
   * Chặn với mã `403` nếu `req.user.vaiTro` không thuộc danh sách cho phép.
3. `requireApprovedOrg`:
   * Đối với `quanly`: phải đã tạo tổ chức và `trangThaiToChuc === 'active'` (nếu bị Admin khóa thì chặn và trả thông báo rõ ràng).
   * Đối với `giangvien`: phải có bản ghi `ThanhVienToChuc` ở trạng thái `approved` và tổ chức đang `active`.

---

## 4. Ma trận Phân quyền & API chi tiết theo Role

### 4.1. Vai trò Admin (`admin`)
* **Tab hiển thị**: `Tổng quan hệ thống`, `Tài khoản`, `Tổ chức`.
* **Ẩn hoàn toàn**: `Câu hỏi`, `Đề thi`, `Chấm thi`, `Tra cứu`, `Lớp học`, `Môn học`, `Báo cáo`.
* **API mới (`routes/admin.js` & cập nhật `accountsRouter` trong `middleware_auth.js`)**:
  * `GET /api/admin/dashboard`: Thống kê toàn hệ thống (tổng tài khoản theo role, tổng tổ chức hoạt động/bị khóa, tổng lớp, câu hỏi, đề thi, bài chấm).
  * `GET /api/accounts`: Lấy danh sách toàn bộ tài khoản (`quanly`, `giangvien`, `pending`, trừ mật khẩu hash; hỗ trợ lọc theo vai trò/trạng thái).
  * `POST /api/accounts`: Tạo mới tài khoản `quanly` hoặc `giangvien` (từ chối nếu cố tạo `admin`).
  * `PUT /api/accounts/:id`: Sửa họ tên, khóa/mở khóa (`active` / `disabled`), đặt lại mật khẩu mới (tự động thu hồi các session cũ; không cho tự khóa tài khoản `admin` duy nhất).
  * `GET /api/admin/to-chuc`: Xem danh sách toàn bộ tổ chức kèm thông tin chủ sở hữu, số giảng viên đã duyệt/chờ duyệt, số lớp, số đề thi.
  * `PUT /api/admin/to-chuc/:id/trang-thai`: Khóa hoặc mở khóa tổ chức (`active` / `locked`).

### 4.2. Vai trò Quản lý (`quanly`)
* **Tab hiển thị**: `Tổng quan Tổ chức`, `Giảng viên (Thành viên)`, `Môn học`, `Lớp học & Sinh viên`, `Tra cứu & Giám sát đề thi`, `Báo cáo Tổ chức`.
* **Ẩn hoàn toàn**: `Câu hỏi`, `Đề thi` (tab tạo/sửa đề), `Chấm thi` (nhập điểm), `Tài khoản` (Admin).
* **API (`routes/toChuc.js`, `routes/monHoc.js`, `routes/lop.js`, `routes/deThi.js`, `routes/baoCao.js`, `routes/metadata.js`)**:
  * **Tổ chức & Thành viên (`routes/toChuc.js`)**:
    * `POST /api/to-chuc`: Tạo tổ chức mới cho tài khoản `quanly` (kèm tùy chọn khởi tạo 4 môn học mẫu).
    * `GET /api/to-chuc/me`: Xem thông tin tổ chức hiện tại & `maThamGia`.
    * `PUT /api/to-chuc/me`: Đổi tên tổ chức.
    * `POST /api/to-chuc/tao-lai-ma`: Sinh lại `maThamGia` mới.
    * `GET /api/to-chuc/thanh-vien`: Danh sách Giảng viên `pending`, `approved`, `rejected`.
    * `PUT /api/to-chuc/thanh-vien/:accountId`: Duyệt (`approved`) hoặc Từ chối (`rejected`).
    * `DELETE /api/to-chuc/thanh-vien/:accountId`: Gỡ giảng viên khỏi tổ chức (nếu đang được phân công lớp thì gỡ phân công hoặc báo ràng buộc).
  * **Môn học (`routes/monHoc.js`)**:
    * `GET /api/mon-hoc`: Lấy danh sách môn học thuộc tổ chức.
    * `POST /api/mon-hoc`: Thêm môn học mới (`maMon`, `tenMon`).
    * `PUT /api/mon-hoc/:maMon`: Cập nhật tên môn học.
    * `DELETE /api/mon-hoc/:maMon`: Xóa môn học (chặn nếu đã có câu hỏi hoặc đề thi thuộc môn đó).
  * **Lớp học & Sinh viên (`routes/lop.js`)**:
    * Toàn quyền CRUD Lớp học và Sinh viên trong tổ chức (giữ nguyên **QĐ5**: không xóa lớp/sinh viên đã có kết quả chấm thi).
    * `PUT /api/lop/:maLop/phan-cong`: Phân công / thay đổi Giảng viên (`accountId` đã `approved` trong tổ chức) phụ trách lớp.
  * **Giám sát Đề thi & Điểm (`routes/deThi.js`, `routes/chamThi.js`)**:
    * `GET /api/de-thi` & `GET /api/de-thi/:maDe`: Xem toàn bộ đề thi trong tổ chức (kèm tên GV ra đề, lọc theo môn, học kỳ, năm học, giảng viên, từ khóa).
    * `GET /api/cham-thi/ket-qua-lop` (chỉ đọc cho Quản lý): Xem bảng điểm đã chấm của từng đề thi theo lớp trong tổ chức.
    * Chặn mọi thao tác `POST/PUT/DELETE` trên `/api/cau-hoi`, `/api/de-thi`, `/api/cham-thi` đối với role `quanly` (`403`).
  * **Báo cáo Tổ chức (`routes/baoCao.js`)**:
    * Thống kê tổng hợp toàn bộ đề thi và bài chấm trong tổ chức theo năm học (có tùy chọn lọc theo từng Giảng viên).

### 4.3. Vai trò Giảng viên (`giangvien` đã được duyệt vào 1 tổ chức)
* **Tab hiển thị**: `Tổng quan cá nhân`, `Câu hỏi`, `Đề thi`, `Chấm thi`, `Tra cứu`, `Lớp được phân công`, `Báo cáo cá nhân`.
* **Quyền hạn API**:
  * **Câu hỏi (`routes/cauHoi.js`)**: CRUD câu hỏi của riêng mình trong phạm vi `toChucId` và `MonHoc` của tổ chức (giữ nguyên **QĐ1**).
  * **Đề thi (`routes/deThi.js`)**: CRUD đề thi của riêng mình trong phạm vi `toChucId` (giữ nguyên **QĐ2**: 1–5 câu cùng môn, 30–180 phút, tổng điểm = 10, bước 0,5; khóa sửa/xóa khi đã chấm).
  * **Chấm thi (`routes/chamThi.js`)**: Xem danh sách sinh viên & nhập/sửa/xóa điểm chỉ với **đề thi của mình** và **các lớp được Quản lý phân công cho mình** (giữ nguyên **QĐ3** & quy đổi điểm chữ A–F).
  * **Tra cứu (`routes/deThi.js`)**: Tra cứu & xem trước đề thi của mình trong tổ chức.
  * **Lớp học (`routes/lop.js`)**: Chỉ xem (`GET /api/lop`, `GET /api/lop/:maLop/sinh-vien`) các lớp được phân công; chặn `POST/PUT/DELETE` (`403`).
  * **Báo cáo (`routes/baoCao.js`)**: Lập báo cáo thống kê năm học cho dữ liệu đề thi và bài chấm của cá nhân.
  * **Onboarding (`routes/toChuc.js`)**: `POST /api/to-chuc/tham-gia` (gửi yêu cầu bằng `maThamGia`), `DELETE /api/to-chuc/tham-gia` (hủy yêu cầu chờ duyệt / rời tổ chức).

---

## 5. Thiết kế Giao diện Frontend (`public/`)

1. **Màn hình đăng nhập / đăng ký (`public/login.html` & `public/js/app.js`)**:
   * Cập nhật thông tin hướng dẫn/demo cho đủ 3 tài khoản: `admin`, `quanly`, `giangvien`.
   * Sau khi đăng ký (`POST /api/auth/register`), chuyển vào `/app` để thực hiện bước onboarding chọn role.
2. **Màn hình Onboarding (`public/index.html` & `public/js/uc08_toChuc.js`)**:
   * **Khi `vaiTro === 'pending'`**: Hiển thị 2 thẻ lựa chọn vai trò trực quan (**Quản lý tổ chức** vs **Giảng viên**), mô tả quyền hạn rõ ràng trước khi xác nhận.
   * **Khi `vaiTro === 'quanly'` chưa có tổ chức**: Form tạo Tổ chức mới (Tên tổ chức + checkbox *"Khởi tạo sẵn 4 môn học mẫu"*).
   * **Khi `vaiTro === 'giangvien'` chưa được duyệt**: Form nhập `maThamGia`, thẻ trạng thái chờ duyệt (`pending`) kèm nút *Kiểm tra trạng thái* / *Hủy yêu cầu*, hoặc thông báo bị từ chối cho phép gửi mã mới; hiển thị thông báo rõ nếu tổ chức đang bị Admin khóa.
3. **Điều hướng Sidebar & Mobile Bottom Nav theo Role (`public/index.html` & `public/js/app.js`)**:
   * Sử dụng thuộc tính phân quyền `data-roles="admin"`, `data-roles="quanly"`, `data-roles="giangvien"` để hiển thị đúng menu và dashboard cho từng vai trò.
   * **Dashboard (`view-dashboard`)**: Tùy biến thẻ số liệu và *Thao tác nhanh* theo đúng vai trò đang đăng nhập.
4. **Module giao diện mới & cập nhật**:
   * **Mới — `public/js/uc08_toChuc.js`**:
     * Xử lý luồng onboarding (chọn role, tạo tổ chức, xin gia nhập).
     * Tab **Thành viên / Tổ chức** cho Quản lý (hiển thị & copy `maThamGia`, tạo lại mã, duyệt/từ chối yêu cầu, gỡ GV).
     * Tab **Tổ chức** cho Admin (xem danh sách các trường/tổ chức, thống kê nhanh, khóa/mở khóa tổ chức).
   * **Mới — `public/js/uc09_monHoc.js`**:
     * Tab **Môn học** cho Quản lý (thêm, sửa, xóa môn học của tổ chức).
   * **Cập nhật `public/js/uc06_taiKhoan.js`**:
     * Hiển thị cả tài khoản `quanly` và `giangvien` (kèm cột Vai trò, Tổ chức, bộ lọc theo vai trò) và cho phép Admin tạo tài khoản thuộc 1 trong 2 role này.
   * **Cập nhật `public/js/uc07_lopHoc.js`**:
     * Với `quanly`: Đầy đủ nút Tạo lớp, Sửa, Xóa, Quản lý sinh viên + **Dropdown phân công Giảng viên phụ trách lớp**.
     * Với `giangvien`: Ẩn các nút tạo/sửa/xóa lớp và thêm/xóa sinh viên; hiển thị chế độ chỉ đọc cho các lớp được phân công.
   * **Cập nhật `public/js/uc04_traCuu.js` & `public/js/uc05_baoCao.js`**:
     * Hỗ trợ `quanly` xem cột *Giảng viên*, bộ lọc theo Giảng viên, và xem bảng điểm lớp (chỉ đọc) từ màn hình tra cứu/giám sát.

---

## 6. Danh sách Tệp dự kiến tạo mới / chỉnh sửa

### Backend
* **Chỉnh sửa**:
  * `database/schema.sql`
  * `database/seedData.js`
  * `middleware_auth.js`
  * `server.js`
  * `routes/cauHoi.js`
  * `routes/deThi.js`
  * `routes/chamThi.js`
  * `routes/lop.js`
  * `routes/baoCao.js`
  * `routes/metadata.js`
* **Tạo mới**:
  * `routes/toChuc.js`
  * `routes/monHoc.js`
  * `routes/admin.js`

### Frontend
* **Chỉnh sửa**:
  * `public/login.html`
  * `public/index.html`
  * `public/js/app.js`
  * `public/js/uc04_traCuu.js`
  * `public/js/uc05_baoCao.js`
  * `public/js/uc06_taiKhoan.js`
  * `public/js/uc07_lopHoc.js`
* **Tạo mới**:
  * `public/js/uc08_toChuc.js`
  * `public/js/uc09_monHoc.js`

---

## 7. Kế hoạch Kiểm thử & Xác minh (Verification)

Sau khi triển khai, chạy script kiểm thử API tự động trên bản sao dữ liệu / server test để xác minh toàn bộ các kịch bản sau:

1. **Xác thực & Onboarding**:
   * Tự đăng ký tài khoản mới -> kiểm tra `vaiTro = 'pending'` -> chặn các API nghiệp vụ.
   * Chọn role `admin` bị từ chối (`403/400`); không cho tạo thêm `admin` thứ 2.
   * Tài khoản chọn `quanly` -> tạo tổ chức mới -> nhận `maThamGia` -> khởi tạo môn học thành công.
   * Tài khoản chọn `giangvien` -> bị chặn khi chưa gia nhập tổ chức -> nhập sai mã báo lỗi -> nhập đúng `maThamGia` chuyển sang `pending` -> vẫn bị chặn nghiệp vụ -> Quản lý duyệt (`approved`) -> truy cập được nghiệp vụ.
2. **Ma trận phân quyền & Quy tắc nghiệp vụ**:
   * `admin` gọi API tạo câu hỏi/đề thi/chấm thi -> trả về `403`.
   * `quanly` gọi API tạo câu hỏi/đề thi/chấm thi -> trả về `403`; CRUD Môn học, Lớp học, Sinh viên, phân công GV, xem đề thi, xem điểm và lập báo cáo tổ chức -> thành công.
   * `giangvien` gọi API CRUD Môn học hoặc CRUD Lớp học/Sinh viên -> trả về `403`; tạo câu hỏi (QĐ1), đề thi (QĐ2), chấm điểm (QĐ3) cho lớp được phân công -> thành công; chấm điểm cho lớp không được phân công -> bị từ chối.
3. **Cô lập dữ liệu đa tổ chức (Multi-tenant isolation)**:
   * Tạo Tổ chức B với Quản lý B và Giảng viên B: xác minh Quản lý A không thấy được lớp, môn, đề thi hay thành viên của Tổ chức B và ngược lại.
   * Admin khóa Tổ chức B -> Quản lý B và Giảng viên B bị chặn truy cập nghiệp vụ.
4. **Kiểm tra giao diện trực tiếp**:
   * Kiểm tra không có lỗi console/syntax JS trên cả 3 vai trò khi chuyển tab trên desktop & mobile.
