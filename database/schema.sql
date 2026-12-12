-- SCHEMA CƠ SỞ DỮ LIỆU ĐỒ ÁN SE104 - NHÓM 30
-- Lược đồ vận hành ứng dụng EduExam (RBAC 3 vai trò, Đa tổ chức, Hồ sơ cá nhân & Nhiều GV / 1 Lớp)

-- Tài khoản hệ thống (admin duy nhất, quản lý tổ chức, giảng viên, hoặc pending chưa chọn role)
CREATE TABLE IF NOT EXISTS TaiKhoan (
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

-- Tổ chức / Trường học (mỗi Quản lý tạo và sở hữu tối đa 1 tổ chức)
CREATE TABLE IF NOT EXISTS ToChuc (
    toChucId INTEGER PRIMARY KEY AUTOINCREMENT,
    tenToChuc TEXT NOT NULL,
    maThamGia TEXT NOT NULL UNIQUE,
    ownerAccountId INTEGER NOT NULL UNIQUE,
    trangThai TEXT NOT NULL CHECK (trangThai IN ('active', 'locked')) DEFAULT 'active',
    ngayTao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ownerAccountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- Thành viên Giảng viên trong Tổ chức (quan hệ 1-1: mỗi Giảng viên thuộc 1 tổ chức tại một thời điểm)
CREATE TABLE IF NOT EXISTS ThanhVienToChuc (
    accountId INTEGER PRIMARY KEY,
    toChucId INTEGER NOT NULL,
    trangThai TEXT NOT NULL CHECK (trangThai IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
    ngayGui TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ngayDuyet TEXT,
    FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 1. Bảng Môn Học (MonHoc) - Thuộc riêng từng Tổ chức
CREATE TABLE IF NOT EXISTS MonHoc (
    toChucId INTEGER NOT NULL,
    maMon VARCHAR(20) NOT NULL,
    tenMon VARCHAR(100) NOT NULL,
    PRIMARY KEY (toChucId, maMon),
    FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 2. Bảng Câu Hỏi (CauHoi) - Thuộc Tổ chức, Môn học & Giảng viên tạo
CREATE TABLE IF NOT EXISTS CauHoi (
    maCauHoi VARCHAR(20) PRIMARY KEY,
    toChucId INTEGER NOT NULL,
    maMon VARCHAR(20) NOT NULL,
    doKho VARCHAR(20) NOT NULL CHECK (doKho IN ('Dễ', 'Trung Bình', 'Phức Tạp', 'Khó')),
    noiDung TEXT NOT NULL,
    dapAn TEXT NOT NULL DEFAULT '',
    accountId INTEGER NOT NULL,
    ngayTao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (toChucId, maMon) REFERENCES MonHoc(toChucId, maMon) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 3. Bảng Đề Thi (DeThi) - Thuộc Tổ chức, Môn học & Giảng viên ra đề (QĐ2)
CREATE TABLE IF NOT EXISTS DeThi (
    maDe VARCHAR(20) PRIMARY KEY,
    toChucId INTEGER NOT NULL,
    maMon VARCHAR(20) NOT NULL,
    hocKy VARCHAR(20) NOT NULL,
    namHoc VARCHAR(20) NOT NULL,
    maLop VARCHAR(20),
    ngayThi DATE NOT NULL,
    thoiLuong INTEGER NOT NULL CHECK (thoiLuong >= 30 AND thoiLuong <= 180),
    accountId INTEGER NOT NULL,
    FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (toChucId, maMon) REFERENCES MonHoc(toChucId, maMon) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (maLop) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE SET NULL
);

-- 4. Bảng Thực thể kết hợp Đề Thi - Câu Hỏi (DeThi_CauHoi)
CREATE TABLE IF NOT EXISTS DeThi_CauHoi (
    maDe VARCHAR(20) NOT NULL,
    maCauHoi VARCHAR(20) NOT NULL,
    diemToiDa REAL NOT NULL DEFAULT 0 CHECK (diemToiDa >= 0),
    PRIMARY KEY (maDe, maCauHoi),
    FOREIGN KEY (maDe) REFERENCES DeThi(maDe) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (maCauHoi) REFERENCES CauHoi(maCauHoi) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 5. Bảng Lớp (Lop) - Thuộc Tổ chức
CREATE TABLE IF NOT EXISTS Lop (
    maLop VARCHAR(20) PRIMARY KEY,
    tenLop VARCHAR(100) NOT NULL,
    toChucId INTEGER NOT NULL,
    accountId INTEGER,
    FOREIGN KEY (toChucId) REFERENCES ToChuc(toChucId) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE SET NULL
);

-- 5b. Bảng phân công nhiều Giảng viên phụ trách một Lớp (Lop_GiangVien)
CREATE TABLE IF NOT EXISTS Lop_GiangVien (
    maLop VARCHAR(20) NOT NULL,
    accountId INTEGER NOT NULL,
    ngayPhanCong TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (maLop, accountId),
    FOREIGN KEY (maLop) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (accountId) REFERENCES TaiKhoan(accountId) ON UPDATE CASCADE ON DELETE CASCADE
);

-- Một đề thi có thể được áp dụng cho nhiều lớp
CREATE TABLE IF NOT EXISTS DeThi_Lop (
    maDe VARCHAR(20) NOT NULL,
    maLop VARCHAR(20) NOT NULL,
    PRIMARY KEY (maDe, maLop),
    FOREIGN KEY (maDe) REFERENCES DeThi(maDe) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (maLop) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE CASCADE
);

-- 6. Bảng Sinh Viên (SinhVien) - Thuộc về 1 Lớp
CREATE TABLE IF NOT EXISTS SinhVien (
    mssv VARCHAR(20) PRIMARY KEY,
    maLop VARCHAR(20) NOT NULL,
    hoTen VARCHAR(100) NOT NULL,
    FOREIGN KEY (maLop) REFERENCES Lop(maLop) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 7. Bảng Kết Quả Thi (KetQuaThi) - Ghi nhận chấm thi (QĐ3)
CREATE TABLE IF NOT EXISTS KetQuaThi (
    maDe VARCHAR(20) NOT NULL,
    mssv VARCHAR(20) NOT NULL,
    diemSo REAL NOT NULL CHECK (diemSo >= 0 AND diemSo <= 10),
    diemChu VARCHAR(5) NOT NULL CHECK (diemChu IN ('A', 'B', 'C', 'D', 'E', 'F')),
    ghiChu TEXT DEFAULT '',
    PRIMARY KEY (maDe, mssv),
    FOREIGN KEY (maDe) REFERENCES DeThi(maDe) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (mssv) REFERENCES SinhVien(mssv) ON UPDATE CASCADE ON DELETE CASCADE
);
