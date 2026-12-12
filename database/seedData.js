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
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

async function initDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await exec(schemaSql);
  console.log('✅ Khởi tạo các bảng CSDL SQLite thành công!');
}

async function ensureDemoAccountsAndOrg() {
  let adminAcc = await get("SELECT * FROM TaiKhoan WHERE vaiTro = 'admin' ORDER BY accountId ASC LIMIT 1");
  if (!adminAcc) {
    const existingAdminUser = await get("SELECT * FROM TaiKhoan WHERE tenDangNhap = 'admin'");
    if (existingAdminUser) {
      await run("UPDATE TaiKhoan SET vaiTro = 'admin', trangThai = 'active' WHERE accountId = ?", [existingAdminUser.accountId]);
    } else {
      await run(
        'INSERT INTO TaiKhoan (tenDangNhap, matKhauHash, hoTen, vaiTro, trangThai) VALUES (?, ?, ?, ?, ?)',
        ['admin', hashSeedPassword('admin123'), 'Quản trị viên', 'admin', 'active']
      );
    }
    adminAcc = await get("SELECT * FROM TaiKhoan WHERE vaiTro = 'admin' ORDER BY accountId ASC LIMIT 1");
  }

  let managerAcc = await get("SELECT * FROM TaiKhoan WHERE tenDangNhap = 'quanly'");
  if (!managerAcc) {
    await run(
      'INSERT INTO TaiKhoan (tenDangNhap, matKhauHash, hoTen, vaiTro, trangThai) VALUES (?, ?, ?, ?, ?)',
      ['quanly', hashSeedPassword('quanly123'), 'Quản lý đào tạo', 'quanly', 'active']
    );
    managerAcc = await get("SELECT * FROM TaiKhoan WHERE tenDangNhap = 'quanly'");
  }

  let teacherAcc = await get("SELECT * FROM TaiKhoan WHERE tenDangNhap = 'giangvien'");
  if (!teacherAcc) {
    await run(
      'INSERT INTO TaiKhoan (tenDangNhap, matKhauHash, hoTen, vaiTro, trangThai) VALUES (?, ?, ?, ?, ?)',
      ['giangvien', hashSeedPassword('gv123456'), 'Giảng viên', 'giangvien', 'active']
    );
    teacherAcc = await get("SELECT * FROM TaiKhoan WHERE tenDangNhap = 'giangvien'");
  }

  let demoOrg = await get('SELECT * FROM ToChuc WHERE ownerAccountId = ?', [managerAcc.accountId]);
  if (!demoOrg) {
    const existingCode = await get("SELECT * FROM ToChuc WHERE maThamGia = 'UIT2026'");
    const code = existingCode ? `UIT${managerAcc.accountId}` : 'UIT2026';
    await run(
      'INSERT INTO ToChuc (tenToChuc, maThamGia, ownerAccountId, trangThai) VALUES (?, ?, ?, ?)',
      ['Đại học CNTT - Khoa CNPM', code, managerAcc.accountId, 'active']
    );
    demoOrg = await get('SELECT * FROM ToChuc WHERE ownerAccountId = ?', [managerAcc.accountId]);
  }

  // Bảo đảm tất cả giảng viên cũ chưa gắn tổ chức được đưa vào tổ chức mẫu ở trạng thái approved
  const orphanTeachers = await query(`
    SELECT t.accountId
    FROM TaiKhoan t
    LEFT JOIN ThanhVienToChuc tv ON tv.accountId = t.accountId
    WHERE t.vaiTro = 'giangvien' AND tv.accountId IS NULL
  `);
  for (const row of orphanTeachers) {
    await run(
      `INSERT INTO ThanhVienToChuc (accountId, toChucId, trangThai, ngayDuyet)
       VALUES (?, ?, 'approved', CURRENT_TIMESTAMP)`,
      [row.accountId, demoOrg.toChucId]
    );
  }

  return { adminAcc, managerAcc, teacherAcc, demoOrg };
}

async function migrateDatabase() {
  const hasColumn = async (table, column) =>
    (await query(`PRAGMA table_info(${table})`)).some((row) => row.name === column);

  // 1. Rebuild TaiKhoan nếu CHECK constraint chưa hỗ trợ 'quanly' / 'pending', giữ nguyên email, soDienThoai, avatarData
  const taiKhoanMaster = await get("SELECT sql FROM sqlite_master WHERE type='table' AND name='TaiKhoan'");
  if (taiKhoanMaster && !taiKhoanMaster.sql.includes("'quanly'")) {
    const hasEmail = await hasColumn('TaiKhoan', 'email');
    const hasPhone = await hasColumn('TaiKhoan', 'soDienThoai');
    const hasAvatar = await hasColumn('TaiKhoan', 'avatarData');
    await exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;
      CREATE TABLE TaiKhoan_new (
        accountId INTEGER PRIMARY KEY AUTOINCREMENT,
        tenDangNhap TEXT NOT NULL UNIQUE,
        matKhauHash TEXT NOT NULL,
        hoTen TEXT NOT NULL,
        email TEXT,
        soDienThoai TEXT,
        avatarData TEXT,
        vaiTro TEXT NOT NULL CHECK (vaiTro IN ('admin', 'quanly', 'giangvien', 'pending')) DEFAULT 'pending',
        trangThai TEXT NOT NULL CHECK (trangThai IN ('active', 'disabled')) DEFAULT 'active',
        ngayTao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO TaiKhoan_new (accountId, tenDangNhap, matKhauHash, hoTen, email, soDienThoai, avatarData, vaiTro, trangThai, ngayTao)
      SELECT accountId, tenDangNhap, matKhauHash, hoTen,
             ${hasEmail ? 'email' : 'NULL'},
             ${hasPhone ? 'soDienThoai' : 'NULL'},
             ${hasAvatar ? 'avatarData' : 'NULL'},
             vaiTro, trangThai, ngayTao
      FROM TaiKhoan;
      DROP TABLE TaiKhoan;
      ALTER TABLE TaiKhoan_new RENAME TO TaiKhoan;
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
  }

  // Bảo đảm 3 cột hồ sơ tồn tại nếu TaiKhoan có schema cũ hơn
  for (const [table, column, type] of [
    ['TaiKhoan', 'email', 'TEXT'],
    ['TaiKhoan', 'soDienThoai', 'TEXT'],
    ['TaiKhoan', 'avatarData', 'TEXT']
  ]) {
    if (!(await hasColumn(table, column))) {
      await exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }

  // 2. Tạo ToChuc, ThanhVienToChuc, Lop_GiangVien nếu chưa có
  await exec(`
    CREATE TABLE IF NOT EXISTS ToChuc (
      toChucId INTEGER PRIMARY KEY AUTOINCREMENT,
      tenToChuc TEXT NOT NULL,
      maThamGia TEXT NOT NULL UNIQUE,
      ownerAccountId INTEGER NOT NULL UNIQUE,
      trangThai TEXT NOT NULL CHECK (trangThai IN ('active', 'locked')) DEFAULT 'active',
      ngayTao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (ownerAccountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE RESTRICT
    );
    CREATE TABLE IF NOT EXISTS ThanhVienToChuc (
      accountId INTEGER PRIMARY KEY,
      toChucId INTEGER NOT NULL,
      trangThai TEXT NOT NULL CHECK (trangThai IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
      ngayGui TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ngayDuyet TEXT,
      FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE CASCADE,
      FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS Lop_GiangVien (
      maLop VARCHAR(20) NOT NULL,
      accountId INTEGER NOT NULL,
      ngayPhanCong TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (maLop, accountId),
      FOREIGN KEY (maLop) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE CASCADE,
      FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE CASCADE
    );
  `);

  const { teacherAcc, demoOrg } = await ensureDemoAccountsAndOrg();

  // 3. Bổ sung các cột cũ nếu DB từ giai đoạn rất sớm
  for (const [table, column, type] of [
    ['CauHoi', 'dapAn', "TEXT NOT NULL DEFAULT ''"],
    ['CauHoi', 'accountId', 'INTEGER'],
    ['DeThi', 'accountId', 'INTEGER'],
    ['Lop', 'accountId', 'INTEGER'],
    ['DeThi_CauHoi', 'diemToiDa', 'REAL NOT NULL DEFAULT 0']
  ]) {
    if (!(await hasColumn(table, column))) {
      await exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }

  await run('UPDATE CauHoi SET accountId = ? WHERE accountId IS NULL', [teacherAcc.accountId]);
  await run('UPDATE DeThi SET accountId = ? WHERE accountId IS NULL', [teacherAcc.accountId]);
  await run('UPDATE Lop SET accountId = ? WHERE accountId IS NULL', [teacherAcc.accountId]);

  // 4. Rebuild MonHoc, CauHoi, DeThi, Lop sang mô hình gắn toChucId
  const needsOrgMigration =
    !(await hasColumn('MonHoc', 'toChucId')) ||
    !(await hasColumn('CauHoi', 'toChucId')) ||
    !(await hasColumn('DeThi', 'toChucId')) ||
    !(await hasColumn('Lop', 'toChucId'));

  if (needsOrgMigration) {
    const orgId = Number(demoOrg.toChucId);
    const monHasOrg = await hasColumn('MonHoc', 'toChucId');
    const cauHoiHasOrg = await hasColumn('CauHoi', 'toChucId');
    const deThiHasOrg = await hasColumn('DeThi', 'toChucId');
    const lopHasOrg = await hasColumn('Lop', 'toChucId');

    await exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;

      CREATE TABLE MonHoc_new (
        toChucId INTEGER NOT NULL,
        maMon VARCHAR(20) NOT NULL,
        tenMon VARCHAR(100) NOT NULL,
        PRIMARY KEY (toChucId, maMon),
        FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE
      );
      INSERT INTO MonHoc_new (toChucId, maMon, tenMon)
      SELECT ${monHasOrg ? 'COALESCE(toChucId, ' + orgId + ')' : orgId}, maMon, tenMon FROM MonHoc;
      DROP TABLE MonHoc;
      ALTER TABLE MonHoc_new RENAME TO MonHoc;

      CREATE TABLE CauHoi_new (
        maCauHoi VARCHAR(20) PRIMARY KEY,
        toChucId INTEGER NOT NULL,
        maMon VARCHAR(20) NOT NULL,
        doKho VARCHAR(20) NOT NULL CHECK (doKho IN ('Dễ', 'Trung Bình', 'Phức Tạp', 'Khó')),
        noiDung TEXT NOT NULL,
        dapAn TEXT NOT NULL DEFAULT '',
        accountId INTEGER NOT NULL,
        FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE,
        FOREIGN KEY (toChucId, maMon) REFERENCES MonHoc(toChucId, maMon) ON UPDATE CASCADE ON DELETE RESTRICT,
        FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE RESTRICT
      );
      INSERT INTO CauHoi_new (maCauHoi, toChucId, maMon, doKho, noiDung, dapAn, accountId)
      SELECT maCauHoi, ${cauHoiHasOrg ? 'COALESCE(toChucId, ' + orgId + ')' : orgId}, maMon, doKho, noiDung, COALESCE(dapAn, ''), COALESCE(accountId, ${teacherAcc.accountId}) FROM CauHoi;
      DROP TABLE CauHoi;
      ALTER TABLE CauHoi_new RENAME TO CauHoi;

      CREATE TABLE DeThi_new (
        maDe VARCHAR(20) PRIMARY KEY,
        toChucId INTEGER NOT NULL,
        maMon VARCHAR(20) NOT NULL,
        hocKy VARCHAR(20) NOT NULL,
        namHoc VARCHAR(20) NOT NULL,
        ngayThi DATE NOT NULL,
        thoiLuong INTEGER NOT NULL CHECK (thoiLuong >= 30 AND thoiLuong <= 180),
        accountId INTEGER NOT NULL,
        FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE,
        FOREIGN KEY (toChucId, maMon) REFERENCES MonHoc(toChucId, maMon) ON UPDATE CASCADE ON DELETE RESTRICT,
        FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE RESTRICT
      );
      INSERT INTO DeThi_new (maDe, toChucId, maMon, hocKy, namHoc, ngayThi, thoiLuong, accountId)
      SELECT maDe, ${deThiHasOrg ? 'COALESCE(toChucId, ' + orgId + ')' : orgId}, maMon, hocKy, namHoc, ngayThi, thoiLuong, COALESCE(accountId, ${teacherAcc.accountId}) FROM DeThi;
      DROP TABLE DeThi;
      ALTER TABLE DeThi_new RENAME TO DeThi;

      CREATE TABLE Lop_new (
        maLop VARCHAR(20) PRIMARY KEY,
        tenLop VARCHAR(100) NOT NULL,
        toChucId INTEGER NOT NULL,
        accountId INTEGER,
        FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE,
        FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE SET NULL
      );
      INSERT INTO Lop_new (maLop, tenLop, toChucId, accountId)
      SELECT maLop, tenLop, ${lopHasOrg ? 'COALESCE(toChucId, ' + orgId + ')' : orgId}, accountId FROM Lop;
      DROP TABLE Lop;
      ALTER TABLE Lop_new RENAME TO Lop;

      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
  }

  if (!(await hasColumn('CauHoi', 'ngayTao'))) {
    await exec('ALTER TABLE CauHoi ADD COLUMN ngayTao TEXT');
  }
  await run("UPDATE CauHoi SET ngayTao = CURRENT_TIMESTAMP WHERE ngayTao IS NULL OR ngayTao = ''");

  if (!(await hasColumn('DeThi', 'maLop'))) {
    await exec('ALTER TABLE DeThi ADD COLUMN maLop VARCHAR(20) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE SET NULL');
  }

  await exec(`
    CREATE TABLE IF NOT EXISTS DeThi_Lop (
      maDe VARCHAR(20) NOT NULL,
      maLop VARCHAR(20) NOT NULL,
      PRIMARY KEY (maDe, maLop),
      FOREIGN KEY (maDe) REFERENCES DeThi(maDe) ON UPDATE CASCADE ON DELETE CASCADE,
      FOREIGN KEY (maLop) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE CASCADE
    )
  `);
  await run(`
    UPDATE DeThi
    SET maLop = (
      SELECT MIN(sv.maLop)
      FROM KetQuaThi k
      JOIN SinhVien sv ON sv.mssv = k.mssv
      WHERE k.maDe = DeThi.maDe
    )
    WHERE maLop IS NULL
      AND (
        SELECT COUNT(DISTINCT sv.maLop)
        FROM KetQuaThi k
        JOIN SinhVien sv ON sv.mssv = k.mssv
        WHERE k.maDe = DeThi.maDe
      ) = 1
  `);

  await run(`
    INSERT OR IGNORE INTO DeThi_Lop (maDe, maLop)
    SELECT maDe, maLop FROM DeThi WHERE maLop IS NOT NULL AND maLop <> ''
  `);
  await run(`
    INSERT OR IGNORE INTO DeThi_Lop (maDe, maLop)
    SELECT DISTINCT k.maDe, sv.maLop
    FROM KetQuaThi k
    JOIN SinhVien sv ON sv.mssv = k.mssv
  `);

  // 5. Đồng bộ phân công cũ từ Lop.accountId sang Lop_GiangVien (chỉ chèn nếu chưa có bản ghi Lop_GiangVien nào cho lớp đó)
  await run(`
    INSERT OR IGNORE INTO Lop_GiangVien (maLop, accountId)
    SELECT l.maLop, l.accountId
    FROM Lop l
    WHERE l.accountId IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM Lop_GiangVien lg WHERE lg.maLop = l.maLop)
  `);

  // 6. Bảo đảm các đề thi cũ có diemToiDa hợp lệ (tổng = 10)
  const zeroPointExams = await query(`
    SELECT dtch.maDe, COUNT(*) AS n
    FROM DeThi_CauHoi dtch
    JOIN DeThi dt ON dt.maDe = dtch.maDe
    WHERE dtch.diemToiDa = 0
    GROUP BY dtch.maDe
  `);
  for (const row of zeroPointExams) {
    const questions = await query('SELECT maCauHoi FROM DeThi_CauHoi WHERE maDe = ? ORDER BY maCauHoi', [row.maDe]);
    const each = Math.floor((10 / questions.length) * 2) / 2;
    let remaining = 10;
    for (let i = 0; i < questions.length; i++) {
      const score = i === questions.length - 1 ? remaining : each;
      remaining -= score;
      await run('UPDATE DeThi_CauHoi SET diemToiDa = ? WHERE maDe = ? AND maCauHoi = ?', [score, row.maDe, questions[i].maCauHoi]);
    }
  }

  await run("UPDATE CauHoi SET dapAn = 'Đáp án chuẩn theo giáo trình môn học.' WHERE TRIM(COALESCE(dapAn, '')) = ''");

  await exec(`
    CREATE INDEX IF NOT EXISTS idx_cauhoi_org_acc ON CauHoi(toChucId, accountId);
    CREATE INDEX IF NOT EXISTS idx_dethi_org_acc ON DeThi(toChucId, accountId);
    CREATE INDEX IF NOT EXISTS idx_lop_org_acc ON Lop(toChucId, accountId);
    CREATE INDEX IF NOT EXISTS idx_lop_gv_acc ON Lop_GiangVien(accountId);
    CREATE INDEX IF NOT EXISTS idx_tv_org ON ThanhVienToChuc(toChucId, trangThai);
  `);
}

async function seedDatabase(force = false) {
  await initDatabase();
  await migrateDatabase();

  const countRow = await query('SELECT COUNT(*) as count FROM MonHoc');
  if (countRow[0].count > 0 && !force) {
    console.log('ℹ️ CSDL đã có dữ liệu mẫu, không cần nạp lại.');
    return;
  }

  const { teacherAcc, demoOrg } = await ensureDemoAccountsAndOrg();
  const orgId = demoOrg.toChucId;
  const teacherId = teacherAcc.accountId;

  if (force) {
    console.log('🔄 Đang xóa sạch và nạp lại dữ liệu mẫu...');
    await exec(`
      DELETE FROM KetQuaThi;
      DELETE FROM DeThi_CauHoi;
      DELETE FROM DeThi;
      DELETE FROM CauHoi;
      DELETE FROM SinhVien;
      DELETE FROM Lop_GiangVien;
      DELETE FROM Lop;
      DELETE FROM MonHoc;
    `);
  }

  for (const m of DEFAULT_SUBJECTS) {
    await run('INSERT INTO MonHoc (toChucId, maMon, tenMon) VALUES (?, ?, ?)', [orgId, m.maMon, m.tenMon]);
  }

  const lops = [
    { maLop: 'SE104.R13', tenLop: 'Nhập môn CNPM - Lớp R13' },
    { maLop: 'IT001.N11', tenLop: 'Nhập môn Lập trình - Lớp N11' },
    { maLop: 'IT002.O12', tenLop: 'OOP - Lớp O12' },
    { maLop: 'IT003.P11', tenLop: 'CTDL & GT - Lớp P11' }
  ];
  for (const l of lops) {
    await run('INSERT INTO Lop (maLop, tenLop, toChucId, accountId) VALUES (?, ?, ?, ?)', [l.maLop, l.tenLop, orgId, teacherId]);
    await run('INSERT INTO Lop_GiangVien (maLop, accountId) VALUES (?, ?)', [l.maLop, teacherId]);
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
    await run('INSERT INTO SinhVien (mssv, maLop, hoTen) VALUES (?, ?, ?)', [sv.mssv, sv.maLop, sv.hoTen]);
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
      'INSERT INTO CauHoi (maCauHoi, toChucId, maMon, doKho, noiDung, dapAn, accountId, ngayTao) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)',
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
      'INSERT INTO DeThi (maDe, toChucId, maMon, hocKy, namHoc, maLop, ngayThi, thoiLuong, accountId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [dt.maDe, orgId, dt.maMon, dt.hocKy, dt.namHoc, dt.maLop, dt.ngayThi, dt.thoiLuong, teacherId]
    );
    await run('INSERT OR IGNORE INTO DeThi_Lop (maDe, maLop) VALUES (?, ?)', [dt.maDe, dt.maLop]);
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
    await run('INSERT INTO DeThi_CauHoi (maDe, maCauHoi, diemToiDa) VALUES (?, ?, ?)', [link.maDe, link.maCauHoi, link.diemToiDa]);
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
      'INSERT INTO KetQuaThi (maDe, mssv, diemSo, diemChu, ghiChu) VALUES (?, ?, ?, ?, ?)',
      [kq.maDe, kq.mssv, kq.diemSo, kq.diemChu, kq.ghiChu]
    );
  }

  console.log('✅ Đã nạp thành công bộ dữ liệu mẫu đa tổ chức, 3 vai trò & nhiều GV/lớp!');
}

module.exports = {
  DEFAULT_SUBJECTS,
  initDatabase,
  migrateDatabase,
  seedDatabase
};
