-- SCHEMA CƠ SỞ DỮ LIỆU ĐỒ ÁN SE104 - NHÓM 30 (PostgreSQL / Neon)
-- Lược đồ vận hành ứng dụng EduExam (RBAC 3 vai trò, Đa tổ chức, Hồ sơ cá nhân, Nhiều GV/Lớp, Phiên bền vững)

-- 1. Tài khoản hệ thống (admin duy nhất, quản lý tổ chức, giảng viên, hoặc pending chưa chọn role)
CREATE TABLE IF NOT EXISTS "TaiKhoan" (
    "accountId" SERIAL PRIMARY KEY,
    "tenDangNhap" TEXT NOT NULL UNIQUE,
    "matKhauHash" TEXT NOT NULL,
    "hoTen" TEXT NOT NULL,
    "email" TEXT,
    "soDienThoai" TEXT,
    "avatarData" TEXT,
    "vaiTro" TEXT NOT NULL DEFAULT 'pending' CHECK ("vaiTro" IN ('admin', 'quanly', 'giangvien', 'pending')),
    "trangThai" TEXT NOT NULL DEFAULT 'active' CHECK ("trangThai" IN ('active', 'disabled')),
    "ngayTao" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tổ chức / Trường học (mỗi Quản lý tạo và sở hữu tối đa 1 tổ chức)
CREATE TABLE IF NOT EXISTS "ToChuc" (
    "toChucId" SERIAL PRIMARY KEY,
    "tenToChuc" TEXT NOT NULL,
    "maThamGia" TEXT NOT NULL UNIQUE,
    "ownerAccountId" INTEGER NOT NULL UNIQUE REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE RESTRICT,
    "trangThai" TEXT NOT NULL DEFAULT 'active' CHECK ("trangThai" IN ('active', 'locked')),
    "ngayTao" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Thành viên Giảng viên trong Tổ chức (quan hệ 1-1: mỗi Giảng viên thuộc 1 tổ chức tại một thời điểm)
CREATE TABLE IF NOT EXISTS "ThanhVienToChuc" (
    "accountId" INTEGER PRIMARY KEY REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE CASCADE,
    "toChucId" INTEGER NOT NULL REFERENCES "ToChuc"("toChucId") ON UPDATE CASCADE ON DELETE CASCADE,
    "trangThai" TEXT NOT NULL DEFAULT 'pending' CHECK ("trangThai" IN ('pending', 'approved', 'rejected')),
    "ngayGui" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ngayDuyet" TIMESTAMPTZ
);

-- 4. Bảng Môn Học (MonHoc) - Thuộc riêng từng Tổ chức
CREATE TABLE IF NOT EXISTS "MonHoc" (
    "toChucId" INTEGER NOT NULL REFERENCES "ToChuc"("toChucId") ON UPDATE CASCADE ON DELETE CASCADE,
    "maMon" VARCHAR(20) NOT NULL,
    "tenMon" VARCHAR(100) NOT NULL,
    PRIMARY KEY ("toChucId", "maMon")
);

-- 5. Bảng Câu Hỏi (CauHoi) - Thuộc Tổ chức, Môn học & Giảng viên tạo
CREATE TABLE IF NOT EXISTS "CauHoi" (
    "maCauHoi" VARCHAR(20) PRIMARY KEY,
    "toChucId" INTEGER NOT NULL REFERENCES "ToChuc"("toChucId") ON UPDATE CASCADE ON DELETE CASCADE,
    "maMon" VARCHAR(20) NOT NULL,
    "doKho" VARCHAR(20) NOT NULL CHECK ("doKho" IN ('Dễ', 'Trung Bình', 'Phức Tạp', 'Khó')),
    "noiDung" TEXT NOT NULL,
    "dapAn" TEXT NOT NULL DEFAULT '',
    "accountId" INTEGER NOT NULL REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE RESTRICT,
    "ngayTao" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("toChucId", "maMon") REFERENCES "MonHoc"("toChucId", "maMon") ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 6. Bảng Lớp (Lop) - Thuộc Tổ chức (đặt trước DeThi để thỏa mãn khóa ngoại PostgreSQL)
CREATE TABLE IF NOT EXISTS "Lop" (
    "maLop" VARCHAR(20) PRIMARY KEY,
    "tenLop" VARCHAR(100) NOT NULL,
    "toChucId" INTEGER NOT NULL REFERENCES "ToChuc"("toChucId") ON UPDATE CASCADE ON DELETE CASCADE,
    "accountId" INTEGER REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE SET NULL
);

-- 7. Bảng phân công nhiều Giảng viên phụ trách một Lớp (Lop_GiangVien)
CREATE TABLE IF NOT EXISTS "Lop_GiangVien" (
    "maLop" VARCHAR(20) NOT NULL REFERENCES "Lop"("maLop") ON UPDATE CASCADE ON DELETE CASCADE,
    "accountId" INTEGER NOT NULL REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE CASCADE,
    "ngayPhanCong" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("maLop", "accountId")
);

-- 8. Bảng Đề Thi (DeThi) - Thuộc Tổ chức, Môn học & Giảng viên ra đề (QĐ2)
CREATE TABLE IF NOT EXISTS "DeThi" (
    "maDe" VARCHAR(20) PRIMARY KEY,
    "toChucId" INTEGER NOT NULL REFERENCES "ToChuc"("toChucId") ON UPDATE CASCADE ON DELETE CASCADE,
    "maMon" VARCHAR(20) NOT NULL,
    "hocKy" VARCHAR(20) NOT NULL,
    "namHoc" VARCHAR(20) NOT NULL,
    "maLop" VARCHAR(20) REFERENCES "Lop"("maLop") ON UPDATE CASCADE ON DELETE SET NULL,
    "ngayThi" DATE NOT NULL,
    "thoiLuong" INTEGER NOT NULL CHECK ("thoiLuong" >= 30 AND "thoiLuong" <= 180),
    "accountId" INTEGER NOT NULL REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY ("toChucId", "maMon") REFERENCES "MonHoc"("toChucId", "maMon") ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 9. Bảng liên kết nhiều Lớp áp dụng cho một Đề Thi (DeThi_Lop)
CREATE TABLE IF NOT EXISTS "DeThi_Lop" (
    "maDe" VARCHAR(20) NOT NULL REFERENCES "DeThi"("maDe") ON UPDATE CASCADE ON DELETE CASCADE,
    "maLop" VARCHAR(20) NOT NULL REFERENCES "Lop"("maLop") ON UPDATE CASCADE ON DELETE CASCADE,
    PRIMARY KEY ("maDe", "maLop")
);

-- 10. Bảng Thực thể kết hợp Đề Thi - Câu Hỏi (DeThi_CauHoi)
CREATE TABLE IF NOT EXISTS "DeThi_CauHoi" (
    "maDe" VARCHAR(20) NOT NULL REFERENCES "DeThi"("maDe") ON UPDATE CASCADE ON DELETE CASCADE,
    "maCauHoi" VARCHAR(20) NOT NULL REFERENCES "CauHoi"("maCauHoi") ON UPDATE CASCADE ON DELETE RESTRICT,
    "diemToiDa" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("diemToiDa" >= 0),
    PRIMARY KEY ("maDe", "maCauHoi")
);

-- 11. Bảng Sinh Viên (SinhVien) - Thuộc về 1 Lớp
CREATE TABLE IF NOT EXISTS "SinhVien" (
    "mssv" VARCHAR(20) PRIMARY KEY,
    "maLop" VARCHAR(20) NOT NULL REFERENCES "Lop"("maLop") ON UPDATE CASCADE ON DELETE RESTRICT,
    "hoTen" VARCHAR(100) NOT NULL
);

-- 12. Bảng Kết Quả Thi (KetQuaThi) - Ghi nhận chấm thi (QĐ3)
CREATE TABLE IF NOT EXISTS "KetQuaThi" (
    "maDe" VARCHAR(20) NOT NULL REFERENCES "DeThi"("maDe") ON UPDATE CASCADE ON DELETE CASCADE,
    "mssv" VARCHAR(20) NOT NULL REFERENCES "SinhVien"("mssv") ON UPDATE CASCADE ON DELETE CASCADE,
    "diemSo" DOUBLE PRECISION NOT NULL CHECK ("diemSo" >= 0 AND "diemSo" <= 10),
    "diemChu" VARCHAR(5) NOT NULL CHECK ("diemChu" IN ('A', 'B', 'C', 'D', 'E', 'F')),
    "ghiChu" TEXT DEFAULT '',
    PRIMARY KEY ("maDe", "mssv")
);

-- 13. Bảng Phiên Đăng Nhập bền vững (PhienDangNhap) - Giữ phiên khi Render sleep/restart
CREATE TABLE IF NOT EXISTS "PhienDangNhap" (
    "token" TEXT PRIMARY KEY,
    "accountId" INTEGER NOT NULL REFERENCES "TaiKhoan"("accountId") ON UPDATE CASCADE ON DELETE CASCADE,
    "expiresAt" BIGINT NOT NULL
);

-- Chỉ mục tối ưu truy vấn theo Tổ chức & Tài khoản
CREATE INDEX IF NOT EXISTS idx_cauhoi_org_acc ON "CauHoi"("toChucId", "accountId");
CREATE INDEX IF NOT EXISTS idx_dethi_org_acc ON "DeThi"("toChucId", "accountId");
CREATE INDEX IF NOT EXISTS idx_lop_org_acc ON "Lop"("toChucId", "accountId");
CREATE INDEX IF NOT EXISTS idx_lop_gv_acc ON "Lop_GiangVien"("accountId");
CREATE INDEX IF NOT EXISTS idx_tv_org ON "ThanhVienToChuc"("toChucId", "trangThai");
CREATE INDEX IF NOT EXISTS idx_phien_account ON "PhienDangNhap"("accountId");
CREATE INDEX IF NOT EXISTS idx_phien_expires ON "PhienDangNhap"("expiresAt");
