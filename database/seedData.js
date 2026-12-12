const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { exec, run, query, get } = require('./db');

const DEFAULT_SUBJECTS = [
  { maMon: 'IT001', tenMon: 'Nhập môn lập trình' },
  { maMon: 'IT002', tenMon: 'Lập trình hướng đối tượng' },
  { maMon: 'IT003', tenMon: 'Cấu trúc dữ liệu và giải thuật' },
  { maMon: 'SE104', tenMon: 'Nhập môn công nghệ phần mềm' }
];

function hashSeedPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(password), salt, 64).toString('hex')}`;
}

async function initDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await exec(schemaSql);
  console.log('✅ Khởi tạo các bảng CSDL PostgreSQL thành công!');
}

async function ensureDemoAccountsAndOrg() {
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const managerPassword = process.env.MANAGER_PASSWORD || 'quanly123';
  const teacherPassword = process.env.TEACHER_PASSWORD || 'gv123456';

  let adminAcc = await get(`SELECT * FROM "TaiKhoan" WHERE "vaiTro" = 'admin' ORDER BY "accountId" ASC LIMIT 1`);
  if (!adminAcc) {
    const existingAdminUser = await get(`SELECT * FROM "TaiKhoan" WHERE "tenDangNhap" = 'admin'`);
    if (existingAdminUser) {
      await run(`UPDATE "TaiKhoan" SET "vaiTro" = 'admin', "trangThai" = 'active' WHERE "accountId" = ?`, [
        existingAdminUser.accountId
      ]);
    } else {
      await run(
        `INSERT INTO "TaiKhoan" ("tenDangNhap", "matKhauHash", "hoTen", "vaiTro", "trangThai") VALUES (?, ?, ?, ?, ?)`,
        ['admin', hashSeedPassword(adminPassword), 'Quản trị viên', 'admin', 'active']
      );
    }
    adminAcc = await get(`SELECT * FROM "TaiKhoan" WHERE "vaiTro" = 'admin' ORDER BY "accountId" ASC LIMIT 1`);
  }

  let managerAcc = await get(`SELECT * FROM "TaiKhoan" WHERE "tenDangNhap" = 'quanly'`);
  if (!managerAcc) {
    await run(
      `INSERT INTO "TaiKhoan" ("tenDangNhap", "matKhauHash", "hoTen", "vaiTro", "trangThai") VALUES (?, ?, ?, ?, ?)`,
      ['quanly', hashSeedPassword(managerPassword), 'Quản lý đào tạo', 'quanly', 'active']
    );
    managerAcc = await get(`SELECT * FROM "TaiKhoan" WHERE "tenDangNhap" = 'quanly'`);
  }

  let teacherAcc = await get(`SELECT * FROM "TaiKhoan" WHERE "tenDangNhap" = 'giangvien'`);
  if (!teacherAcc) {
    await run(
      `INSERT INTO "TaiKhoan" ("tenDangNhap", "matKhauHash", "hoTen", "vaiTro", "trangThai") VALUES (?, ?, ?, ?, ?)`,
      ['giangvien', hashSeedPassword(teacherPassword), 'Giảng viên', 'giangvien', 'active']
    );
    teacherAcc = await get(`SELECT * FROM "TaiKhoan" WHERE "tenDangNhap" = 'giangvien'`);
  }

  let demoOrg = await get(`SELECT * FROM "ToChuc" WHERE "ownerAccountId" = ?`, [managerAcc.accountId]);
  if (!demoOrg) {
    const existingCode = await get(`SELECT * FROM "ToChuc" WHERE "maThamGia" = 'UIT2026'`);
    const code = existingCode ? `UIT${managerAcc.accountId}` : 'UIT2026';
    await run(
      `INSERT INTO "ToChuc" ("tenToChuc", "maThamGia", "ownerAccountId", "trangThai") VALUES (?, ?, ?, ?)`,
      ['Trường đại học Công nghệ Thông tin - ĐHQG.HCM', code, managerAcc.accountId, 'active']
    );
    demoOrg = await get(`SELECT * FROM "ToChuc" WHERE "ownerAccountId" = ?`, [managerAcc.accountId]);
  }

  // Bảo đảm tất cả giảng viên chưa gắn tổ chức được đưa vào tổ chức mẫu ở trạng thái approved
  const orphanTeachers = await query(`
    SELECT t."accountId"
    FROM "TaiKhoan" t
    LEFT JOIN "ThanhVienToChuc" tv ON tv."accountId" = t."accountId"
    WHERE t."vaiTro" = 'giangvien' AND tv."accountId" IS NULL
  `);
  for (const row of orphanTeachers) {
    await run(
      `INSERT INTO "ThanhVienToChuc" ("accountId", "toChucId", "trangThai", "ngayDuyet")
       VALUES (?, ?, 'approved', CURRENT_TIMESTAMP)
       ON CONFLICT ("accountId") DO NOTHING`,
      [row.accountId, demoOrg.toChucId]
    );
  }

  return { adminAcc, managerAcc, teacherAcc, demoOrg };
}

async function migrateDatabase() {
  // Bảo đảm các cột bổ sung luôn tồn tại trên PostgreSQL
  await exec(`
    ALTER TABLE "TaiKhoan" ADD COLUMN IF NOT EXISTS "email" TEXT;
    ALTER TABLE "TaiKhoan" ADD COLUMN IF NOT EXISTS "soDienThoai" TEXT;
    ALTER TABLE "TaiKhoan" ADD COLUMN IF NOT EXISTS "avatarData" TEXT;
    ALTER TABLE "CauHoi" ADD COLUMN IF NOT EXISTS "ngayTao" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
    ALTER TABLE "DeThi" ADD COLUMN IF NOT EXISTS "maLop" VARCHAR(20) REFERENCES "Lop"("maLop") ON UPDATE CASCADE ON DELETE SET NULL;
  `);

  await ensureDemoAccountsAndOrg();

  // Đồng bộ bảng liên kết DeThi_Lop & Lop_GiangVien nếu có dữ liệu cũ
  await run(`
    INSERT INTO "DeThi_Lop" ("maDe", "maLop")
    SELECT "maDe", "maLop" FROM "DeThi" WHERE "maLop" IS NOT NULL AND "maLop" <> ''
    ON CONFLICT ("maDe", "maLop") DO NOTHING
  `);
  await run(`
    INSERT INTO "DeThi_Lop" ("maDe", "maLop")
    SELECT DISTINCT k."maDe", sv."maLop"
    FROM "KetQuaThi" k
    JOIN "SinhVien" sv ON sv."mssv" = k."mssv"
    ON CONFLICT ("maDe", "maLop") DO NOTHING
  `);
  await run(`
    INSERT INTO "Lop_GiangVien" ("maLop", "accountId")
    SELECT l."maLop", l."accountId"
    FROM "Lop" l
    WHERE l."accountId" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop")
    ON CONFLICT ("maLop", "accountId") DO NOTHING
  `);

  // Dọn các phiên đăng nhập đã hết hạn khi khởi động
  await run(`DELETE FROM "PhienDangNhap" WHERE "expiresAt" < ?`, [Date.now()]);
}

async function seedDatabase(force = false) {
  await initDatabase();
  await migrateDatabase();

  const countRow = await query(`SELECT COUNT(*) AS count FROM "MonHoc"`);
  if (countRow[0].count > 0 && !force) {
    console.log('ℹ️ CSDL PostgreSQL đã có dữ liệu mẫu, không cần nạp lại.');
    return;
  }

  const { teacherAcc, demoOrg } = await ensureDemoAccountsAndOrg();
  const orgId = demoOrg.toChucId;
  const teacherId = teacherAcc.accountId;

  if (force) {
    console.log('🔄 Đang xóa sạch và nạp lại dữ liệu mẫu...');
    await exec(`
      DELETE FROM "KetQuaThi";
      DELETE FROM "DeThi_CauHoi";
      DELETE FROM "DeThi_Lop";
      DELETE FROM "DeThi";
      DELETE FROM "CauHoi";
      DELETE FROM "SinhVien";
      DELETE FROM "Lop_GiangVien";
      DELETE FROM "Lop";
      DELETE FROM "MonHoc";
    `);
  }

  for (const m of DEFAULT_SUBJECTS) {
    await run(`INSERT INTO "MonHoc" ("toChucId", "maMon", "tenMon") VALUES (?, ?, ?) ON CONFLICT DO NOTHING`, [
      orgId,
      m.maMon,
      m.tenMon
    ]);
  }

  const lops = [
    { maLop: 'SE104.R13', tenLop: 'Nhập môn CNPM - Lớp R13' },
    { maLop: 'IT001.N11', tenLop: 'Nhập môn Lập trình - Lớp N11' },
    { maLop: 'IT002.O12', tenLop: 'OOP - Lớp O12' },
    { maLop: 'IT003.P11', tenLop: 'CTDL & GT - Lớp P11' }
  ];
  for (const l of lops) {
    await run(`INSERT INTO "Lop" ("maLop", "tenLop", "toChucId", "accountId") VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`, [
      l.maLop,
      l.tenLop,
      orgId,
      teacherId
    ]);
    await run(`INSERT INTO "Lop_GiangVien" ("maLop", "accountId") VALUES (?, ?) ON CONFLICT DO NOTHING`, [
      l.maLop,
      teacherId
    ]);
  }

  const sinhViens = [
    { mssv: '24521589', maLop: 'SE104.R13', hoTen: 'Bùi Huỳnh Tây' },
    { mssv: '24521703', maLop: 'SE104.R13', hoTen: 'Phạm Ngọc Phú Thịnh' },
    { mssv: '24520669', maLop: 'SE104.R13', hoTen: 'Lê Quang Huy' },
    { mssv: '24520112', maLop: 'SE104.R13', hoTen: 'Trần Bảo An' },
    { mssv: '24520334', maLop: 'SE104.R13', hoTen: 'Nguyễn Hoàng Dũng' },
    { mssv: '24520556', maLop: 'SE104.R13', hoTen: 'Võ Thuỳ Trang' },
    { mssv: '24520778', maLop: 'SE104.R13', hoTen: 'Đỗ Minh Khang' },
    { mssv: '24520990', maLop: 'SE104.R13', hoTen: 'Vũ Thị Mai Anh' },

    { mssv: '24521001', maLop: 'IT001.N11', hoTen: 'Nguyễn Văn An' },
    { mssv: '24521002', maLop: 'IT001.N11', hoTen: 'Lê Thị Bích' },
    { mssv: '24521003', maLop: 'IT001.N11', hoTen: 'Trần Minh Chiến' },
    { mssv: '24521004', maLop: 'IT001.N11', hoTen: 'Phạm Quỳnh Dao' },
    { mssv: '24521005', maLop: 'IT001.N11', hoTen: 'Hoàng Quốc Đạt' },

    { mssv: '24522001', maLop: 'IT002.O12', hoTen: 'Đinh Tiến Dũng' },
    { mssv: '24522002', maLop: 'IT002.O12', hoTen: 'Mai Phương Hoa' },
    { mssv: '24522003', maLop: 'IT002.O12', hoTen: 'Phan Hữu Lộc' },
    { mssv: '24522004', maLop: 'IT002.O12', hoTen: 'Ngô Thanh Tùng' },

    { mssv: '24523001', maLop: 'IT003.P11', hoTen: 'Vũ Hải Yến' },
    { mssv: '24523002', maLop: 'IT003.P11', hoTen: 'Bùi Công Minh' },
    { mssv: '24523003', maLop: 'IT003.P11', hoTen: 'Trịnh Lan Anh' }
  ];
  for (const sv of sinhViens) {
    await run(`INSERT INTO "SinhVien" ("mssv", "maLop", "hoTen") VALUES (?, ?, ?) ON CONFLICT DO NOTHING`, [
      sv.mssv,
      sv.maLop,
      sv.hoTen
    ]);
  }

  const cauHois = [
    { maCauHoi: 'CH_SE104_01', maMon: 'SE104', doKho: 'Dễ', noiDung: 'Trình bày khái niệm vòng đời phát triển phần mềm (SDLC) và nêu các giai đoạn cơ bản.', dapAn: 'SDLC gồm các giai đoạn: Khởi tạo, Phân tích yêu cầu, Thiết kế, Cài đặt, Kiểm thử, Triển khai và Bảo trì.' },
    { maCauHoi: 'CH_SE104_02', maMon: 'SE104', doKho: 'Trung Bình', noiDung: 'Phân biệt sự khác nhau giữa biểu đồ Use Case và biểu đồ hoạt động (Activity Diagram).', dapAn: 'Use Case mô tả tương tác giữa tác nhân và hệ thống ở mức chức năng; Activity Diagram mô tả luồng công việc và rẽ nhánh xử lý.' },
    { maCauHoi: 'CH_SE104_03', maMon: 'SE104', doKho: 'Phức Tạp', noiDung: 'Vẽ biểu đồ lớp phân tích cho bài toán Quản lý bán hàng có áp dụng mẫu thiết kế Factory Pattern.', dapAn: 'Gồm Product, ConcreteProduct, Creator/Factory và các lớp nghiệp vụ DonHang, KhachHang, SanPham.' },
    { maCauHoi: 'CH_SE104_04', maMon: 'SE104', doKho: 'Khó', noiDung: 'Thiết kế kiến trúc vi dịch vụ (Microservices) chịu tải cao và giải thích cơ chế giải quyết xung đột dữ liệu.', dapAn: 'Dùng API Gateway, Message Broker, Saga Pattern để đảm bảo tính nhất quán cuối cùng (Eventual Consistency).' },
    { maCauHoi: 'CH_SE104_05', maMon: 'SE104', doKho: 'Dễ', noiDung: 'Nêu các nguyên tắc cơ bản trong kiểm thử phần mềm Black-box và White-box. (Câu hỏi chưa đưa vào đề)', dapAn: 'Black-box kiểm thử theo đặc tả đầu vào/đầu ra; White-box kiểm thử phủ nhánh, phủ câu lệnh dựa trên mã nguồn.' },
    { maCauHoi: 'CH_SE104_06', maMon: 'SE104', doKho: 'Trung Bình', noiDung: 'Giải thích quy tắc SOLID trong thiết kế phần mềm hướng đối tượng kèm ví dụ minh họa. (Câu hỏi chưa đưa vào đề)', dapAn: '5 nguyên lý: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.' },

    { maCauHoi: 'CH_IT001_01', maMon: 'IT001', doKho: 'Dễ', noiDung: 'Viết chương trình C++ tính tổng các số chẵn từ 1 đến N nhập từ bàn phím.', dapAn: 'Dùng vòng lặp for i từ 2 đến N bước nhảy 2 hoặc kiểm tra i % 2 == 0 để cộng dồn.' },
    { maCauHoi: 'CH_IT001_02', maMon: 'IT001', doKho: 'Trung Bình', noiDung: 'Viết hàm đệ quy tìm ước số chung lớn nhất (UCLN) của hai số nguyên dương a và b.', dapAn: 'Thuật toán Euclid: if (b == 0) return a; return ucln(b, a % b);' },
    { maCauHoi: 'CH_IT001_03', maMon: 'IT001', doKho: 'Phức Tạp', noiDung: 'Nhập mảng số nguyên một chiều. Hãy đếm số lượng phần tử là số nguyên tố.', dapAn: 'Viết hàm isPrime(x) kiểm tra chia hết từ 2 đến sqrt(x) và duyệt mảng đếm.' },
    { maCauHoi: 'CH_IT001_04', maMon: 'IT001', doKho: 'Khó', noiDung: 'Thao tác với mảng 2 chiều: tìm đường đi có tổng lớn nhất từ góc trên-trái xuống góc dưới-phải.', dapAn: 'Quy hoạch động dp[i][j] = a[i][j] + max(dp[i-1][j], dp[i][j-1]).' },
    { maCauHoi: 'CH_IT001_05', maMon: 'IT001', doKho: 'Dễ', noiDung: 'Giải thích cú pháp và cách sử dụng con trỏ cơ bản trong C/C++. (Chưa đưa vào đề)', dapAn: 'Khai báo int *p = &x; toán tử & lấy địa chỉ và * truy xuất giá trị tại địa chỉ.' },

    { maCauHoi: 'CH_IT002_01', maMon: 'IT002', doKho: 'Dễ', noiDung: 'Nêu 4 tính chất cơ bản của lập trình hướng đối tượng (Đóng gói, Kế thừa, Đa hình, Trừu tượng).', dapAn: 'Trình bày định nghĩa và ý nghĩa của Encapsulation, Inheritance, Polymorphism, Abstraction.' },
    { maCauHoi: 'CH_IT002_02', maMon: 'IT002', doKho: 'Trung Bình', noiDung: 'Viết lớp PhanSo với các phương thức nạp chồng toán tử cộng, trừ, nhân, chia (+, -, *, /).', dapAn: 'Định nghĩa operator+, operator-, operator*, operator/ và chuẩn hóa rút gọn bằng UCLN.' },
    { maCauHoi: 'CH_IT002_03', maMon: 'IT002', doKho: 'Khó', noiDung: 'Thiết kế hệ thống lớp kế thừa NhanVien, NhanVienSanXuat, NhanVienVanPhong sử dụng phương thức thuần ảo.', dapAn: 'Lớp cơ sở NhanVien có virtual double tinhLuong() = 0; và virtual destructor.' },
    { maCauHoi: 'CH_IT002_04', maMon: 'IT002', doKho: 'Phức Tạp', noiDung: 'Trình bày cách sử dụng Smart Pointers (unique_ptr, shared_ptr) trong C++. (Chưa đưa vào đề)', dapAn: 'unique_ptr quản lý sở hữu duy nhất; shared_ptr dùng reference counting tự giải phóng bộ nhớ.' },

    { maCauHoi: 'CH_IT003_01', maMon: 'IT003', doKho: 'Dễ', noiDung: 'Trình bày giải thuật tìm kiếm nhị phân (Binary Search) và đánh giá độ phức tạp thời gian O(log n).', dapAn: 'Chia đôi mảng đã sắp xếp qua chỉ số left, right, mid; mỗi bước giảm không gian tìm kiếm một nửa.' },
    { maCauHoi: 'CH_IT003_02', maMon: 'IT003', doKho: 'Trung Bình', noiDung: 'Cài đặt thao tác thêm và xóa một nút trên Cây nhị phân tìm kiếm (Binary Search Tree).', dapAn: 'Xử lý 3 trường hợp xóa: nút lá, nút 1 con, nút 2 con (thay bằng phần tử nhỏ nhất cây con phải).' },
    { maCauHoi: 'CH_IT003_03', maMon: 'IT003', doKho: 'Khó', noiDung: 'Cài đặt thuật toán Dijkstra tìm đường đi ngắn nhất trên đồ thị có trọng số không âm.', dapAn: 'Sử dụng hàng đợi ưu tiên (min-heap) cập nhật mảng khoảng cách dist[] theo cạnh kề.' },
    { maCauHoi: 'CH_IT003_04', maMon: 'IT003', doKho: 'Phức Tạp', noiDung: 'So sánh giải thuật Quick Sort và Merge Sort về độ phức tạp bộ nhớ và độ ổn định. (Chưa đưa vào đề)', dapAn: 'Merge Sort ổn định, O(n log n) mọi trường hợp nhưng tốn O(n) bộ nhớ; Quick Sort tại chỗ O(log n) stack.' }
  ];
  for (const ch of cauHois) {
    await run(
      `INSERT INTO "CauHoi" ("maCauHoi", "toChucId", "maMon", "doKho", "noiDung", "dapAn", "accountId", "ngayTao")
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING`,
      [ch.maCauHoi, orgId, ch.maMon, ch.doKho, ch.noiDung, ch.dapAn, teacherId]
    );
  }

  const deThis = [
    { maDe: 'SE104_K1_2425', maMon: 'SE104', maLop: 'SE104.R13', hocKy: 'Học kỳ 1', namHoc: '2024-2025', ngayThi: '2024-12-15', thoiLuong: 90 },
    { maDe: 'SE104_K2_2425', maMon: 'SE104', maLop: 'SE104.R13', hocKy: 'Học kỳ 2', namHoc: '2024-2025', ngayThi: '2025-05-20', thoiLuong: 60 },
    { maDe: 'IT001_K1_2425', maMon: 'IT001', maLop: 'IT001.N11', hocKy: 'Học kỳ 1', namHoc: '2024-2025', ngayThi: '2024-12-18', thoiLuong: 90 },
    { maDe: 'IT002_K1_2425', maMon: 'IT002', maLop: 'IT002.O12', hocKy: 'Học kỳ 1', namHoc: '2024-2025', ngayThi: '2024-12-20', thoiLuong: 75 },
    { maDe: 'IT003_K1_2425', maMon: 'IT003', maLop: 'IT003.P11', hocKy: 'Học kỳ 1', namHoc: '2024-2025', ngayThi: '2024-12-22', thoiLuong: 90 },
    { maDe: 'SE104_K1_2324', maMon: 'SE104', maLop: 'SE104.R13', hocKy: 'Học kỳ 1', namHoc: '2023-2024', ngayThi: '2023-12-14', thoiLuong: 90 },
    { maDe: 'IT001_K1_2324', maMon: 'IT001', maLop: 'IT001.N11', hocKy: 'Học kỳ 1', namHoc: '2023-2024', ngayThi: '2023-12-16', thoiLuong: 60 }
  ];
  for (const dt of deThis) {
    await run(
      `INSERT INTO "DeThi" ("maDe", "toChucId", "maMon", "hocKy", "namHoc", "maLop", "ngayThi", "thoiLuong", "accountId")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      [dt.maDe, orgId, dt.maMon, dt.hocKy, dt.namHoc, dt.maLop, dt.ngayThi, dt.thoiLuong, teacherId]
    );
    await run(`INSERT INTO "DeThi_Lop" ("maDe", "maLop") VALUES (?, ?) ON CONFLICT DO NOTHING`, [dt.maDe, dt.maLop]);
  }

  const deThiCauHois = [
    { maDe: 'SE104_K1_2425', maCauHoi: 'CH_SE104_01', diemToiDa: 3.0 },
    { maDe: 'SE104_K1_2425', maCauHoi: 'CH_SE104_02', diemToiDa: 3.5 },
    { maDe: 'SE104_K1_2425', maCauHoi: 'CH_SE104_03', diemToiDa: 3.5 },

    { maDe: 'SE104_K2_2425', maCauHoi: 'CH_SE104_01', diemToiDa: 5.0 },
    { maDe: 'SE104_K2_2425', maCauHoi: 'CH_SE104_04', diemToiDa: 5.0 },

    { maDe: 'IT001_K1_2425', maCauHoi: 'CH_IT001_01', diemToiDa: 3.0 },
    { maDe: 'IT001_K1_2425', maCauHoi: 'CH_IT001_02', diemToiDa: 3.5 },
    { maDe: 'IT001_K1_2425', maCauHoi: 'CH_IT001_03', diemToiDa: 3.5 },

    { maDe: 'IT002_K1_2425', maCauHoi: 'CH_IT002_01', diemToiDa: 3.0 },
    { maDe: 'IT002_K1_2425', maCauHoi: 'CH_IT002_02', diemToiDa: 3.5 },
    { maDe: 'IT002_K1_2425', maCauHoi: 'CH_IT002_03', diemToiDa: 3.5 },

    { maDe: 'IT003_K1_2425', maCauHoi: 'CH_IT003_01', diemToiDa: 3.0 },
    { maDe: 'IT003_K1_2425', maCauHoi: 'CH_IT003_02', diemToiDa: 3.5 },
    { maDe: 'IT003_K1_2425', maCauHoi: 'CH_IT003_03', diemToiDa: 3.5 },

    { maDe: 'SE104_K1_2324', maCauHoi: 'CH_SE104_01', diemToiDa: 5.0 },
    { maDe: 'SE104_K1_2324', maCauHoi: 'CH_SE104_02', diemToiDa: 5.0 },

    { maDe: 'IT001_K1_2324', maCauHoi: 'CH_IT001_01', diemToiDa: 5.0 },
    { maDe: 'IT001_K1_2324', maCauHoi: 'CH_IT001_02', diemToiDa: 5.0 }
  ];
  for (const link of deThiCauHois) {
    await run(`INSERT INTO "DeThi_CauHoi" ("maDe", "maCauHoi", "diemToiDa") VALUES (?, ?, ?) ON CONFLICT DO NOTHING`, [
      link.maDe,
      link.maCauHoi,
      link.diemToiDa
    ]);
  }

  const ketQuas = [
    { maDe: 'SE104_K1_2425', mssv: '24521589', diemSo: 9.5, diemChu: 'A', ghiChu: 'Làm bài xuất sắc, biểu đồ rõ ràng' },
    { maDe: 'SE104_K1_2425', mssv: '24521703', diemSo: 9.0, diemChu: 'A', ghiChu: 'Trả lời đúng trọng tâm' },
    { maDe: 'SE104_K1_2425', mssv: '24520669', diemSo: 8.5, diemChu: 'B', ghiChu: 'Bài làm tốt, trình bày đẹp' },
    { maDe: 'SE104_K1_2425', mssv: '24520112', diemSo: 7.5, diemChu: 'C', ghiChu: 'Đạt yêu cầu' },
    { maDe: 'SE104_K1_2425', mssv: '24520334', diemSo: 6.5, diemChu: 'D', ghiChu: 'Cần bổ sung phần phân tích' },
    { maDe: 'SE104_K1_2425', mssv: '24520556', diemSo: 5.5, diemChu: 'E', ghiChu: 'Thiếu một số sơ đồ Use Case' },
    { maDe: 'SE104_K1_2425', mssv: '24520778', diemSo: 4.5, diemChu: 'F', ghiChu: 'Chưa đạt yêu cầu tối thiểu' },
    { maDe: 'SE104_K1_2425', mssv: '24520990', diemSo: 8.0, diemChu: 'B', ghiChu: 'Khá tốt' },

    { maDe: 'IT001_K1_2425', mssv: '24521001', diemSo: 9.0, diemChu: 'A', ghiChu: 'Code sạch, chạy đúng test case' },
    { maDe: 'IT001_K1_2425', mssv: '24521002', diemSo: 8.0, diemChu: 'B', ghiChu: 'Tốt' },
    { maDe: 'IT001_K1_2425', mssv: '24521003', diemSo: 7.0, diemChu: 'C', ghiChu: 'Khá' },

    { maDe: 'IT002_K1_2425', mssv: '24522001', diemSo: 9.5, diemChu: 'A', ghiChu: 'Thiết kế class hướng đối tượng rất chuẩn' },
    { maDe: 'IT002_K1_2425', mssv: '24522002', diemSo: 8.5, diemChu: 'B', ghiChu: 'Bài làm tốt' },

    { maDe: 'IT003_K1_2425', mssv: '24523001', diemSo: 8.0, diemChu: 'B', ghiChu: 'Giải thuật tối ưu' },
    { maDe: 'IT003_K1_2425', mssv: '24523002', diemSo: 6.0, diemChu: 'D', ghiChu: 'Cần chú ý trường hợp biên' },

    { maDe: 'SE104_K1_2324', mssv: '24521589', diemSo: 9.0, diemChu: 'A', ghiChu: 'Năm học cũ 2023-2024' },
    { maDe: 'IT001_K1_2324', mssv: '24521001', diemSo: 8.5, diemChu: 'B', ghiChu: 'Năm học cũ 2023-2024' }
  ];
  for (const kq of ketQuas) {
    await run(
      `INSERT INTO "KetQuaThi" ("maDe", "mssv", "diemSo", "diemChu", "ghiChu") VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      [kq.maDe, kq.mssv, kq.diemSo, kq.diemChu, kq.ghiChu]
    );
  }

  console.log('✅ Đã nạp thành công bộ dữ liệu mẫu đa tổ chức, 3 vai trò & nhiều GV/lớp lên PostgreSQL!');
}

module.exports = {
  DEFAULT_SUBJECTS,
  initDatabase,
  migrateDatabase,
  seedDatabase
};
