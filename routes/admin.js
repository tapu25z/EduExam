const express = require('express');
const { query, get, run } = require('../database/db');
const { requireRole } = require('../middleware_auth');

const router = express.Router();
router.use(requireRole('admin'));

router.get('/dashboard', async (_req, res) => {
  try {
    const [orgStats] = await query(`
      SELECT
        COUNT(*) AS "tongToChuc",
        COALESCE(SUM(CASE WHEN "trangThai" = 'active' THEN 1 ELSE 0 END), 0) AS "toChucHoatDong",
        COALESCE(SUM(CASE WHEN "trangThai" = 'locked' THEN 1 ELSE 0 END), 0) AS "toChucBiKhoa"
      FROM "ToChuc"
    `);
    const [accStats] = await query(`
      SELECT
        COUNT(*) AS "tongTaiKhoan",
        COALESCE(SUM(CASE WHEN "vaiTro" = 'quanly' THEN 1 ELSE 0 END), 0) AS "soQuanLy",
        COALESCE(SUM(CASE WHEN "vaiTro" = 'giangvien' THEN 1 ELSE 0 END), 0) AS "soGiangVien",
        COALESCE(SUM(CASE WHEN "vaiTro" = 'pending' THEN 1 ELSE 0 END), 0) AS "soChoChonRole",
        COALESCE(SUM(CASE WHEN "trangThai" = 'disabled' THEN 1 ELSE 0 END), 0) AS "taiKhoanBiKhoa"
      FROM "TaiKhoan"
    `);
    const [monRow] = await query(`SELECT COUNT(*) AS total FROM "MonHoc"`);
    const [cauHoiRow] = await query(`SELECT COUNT(*) AS total FROM "CauHoi"`);
    const [deThiRow] = await query(`SELECT COUNT(*) AS total FROM "DeThi"`);
    const [baiChamRow] = await query(`SELECT COUNT(*) AS total FROM "KetQuaThi"`);
    const [lopRow] = await query(`SELECT COUNT(*) AS total FROM "Lop"`);
    const [sinhVienRow] = await query(`SELECT COUNT(*) AS total FROM "SinhVien"`);

    res.json({
      success: true,
      data: {
        tongToChuc: orgStats?.tongToChuc || 0,
        toChucHoatDong: orgStats?.toChucHoatDong || 0,
        toChucBiKhoa: orgStats?.toChucBiKhoa || 0,
        tongTaiKhoan: accStats?.tongTaiKhoan || 0,
        soQuanLy: accStats?.soQuanLy || 0,
        soGiangVien: accStats?.soGiangVien || 0,
        soChoChonRole: accStats?.soChoChonRole || 0,
        taiKhoanBiKhoa: accStats?.taiKhoanBiKhoa || 0,
        tongMonHoc: monRow?.total || 0,
        tongCauHoi: cauHoiRow?.total || 0,
        tongDeThi: deThiRow?.total || 0,
        tongBaiCham: baiChamRow?.total || 0,
        tongLop: lopRow?.total || 0,
        tongSinhVien: sinhVienRow?.total || 0
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải thống kê quản trị: ' + err.message });
  }
});

router.get('/to-chuc', async (req, res) => {
  try {
    const { trangThai, tuKhoa } = req.query;
    let sql = `
      SELECT tc."toChucId", tc."tenToChuc", tc."maThamGia", tc."trangThai", tc."ngayTao",
             owner."accountId" AS "ownerAccountId", owner."tenDangNhap" AS "ownerTenDangNhap", owner."hoTen" AS "ownerHoTen",
             owner."trangThai" AS "ownerTrangThai",
             (SELECT COUNT(*) FROM "ThanhVienToChuc" tv WHERE tv."toChucId" = tc."toChucId" AND tv."trangThai" = 'approved') AS "soGiangVien",
             (SELECT COUNT(*) FROM "ThanhVienToChuc" tv WHERE tv."toChucId" = tc."toChucId" AND tv."trangThai" = 'pending') AS "soChoDuyet",
             (SELECT COUNT(*) FROM "MonHoc" mh WHERE mh."toChucId" = tc."toChucId") AS "soMonHoc",
             (SELECT COUNT(*) FROM "Lop" l WHERE l."toChucId" = tc."toChucId") AS "soLop",
             (SELECT COUNT(*) FROM "DeThi" dt WHERE dt."toChucId" = tc."toChucId") AS "soDeThi"
      FROM "ToChuc" tc
      JOIN "TaiKhoan" owner ON owner."accountId" = tc."ownerAccountId"
      WHERE 1=1
    `;
    const params = [];
    if (trangThai) {
      sql += ` AND tc."trangThai" = ?`;
      params.push(trangThai);
    }
    if (tuKhoa?.trim()) {
      sql += ` AND (tc."tenToChuc" ILIKE ? OR tc."maThamGia" ILIKE ? OR owner."hoTen" ILIKE ? OR owner."tenDangNhap" ILIKE ?)`;
      const kw = `%${tuKhoa.trim()}%`;
      params.push(kw, kw, kw, kw);
    }
    sql += ` ORDER BY tc."toChucId" ASC`;
    const data = await query(sql, params);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách tổ chức: ' + err.message });
  }
});

router.put('/to-chuc/:id/trang-thai', async (req, res) => {
  try {
    const { trangThai } = req.body || {};
    if (!['active', 'locked'].includes(trangThai)) {
      return res.status(400).json({ success: false, message: 'Trạng thái tổ chức không hợp lệ.' });
    }
    const org = await get(`SELECT * FROM "ToChuc" WHERE "toChucId" = ?`, [req.params.id]);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tổ chức.' });
    }
    await run(`UPDATE "ToChuc" SET "trangThai" = ? WHERE "toChucId" = ?`, [trangThai, org.toChucId]);
    res.json({
      success: true,
      message: trangThai === 'locked' ? `Đã tạm khóa tổ chức "${org.tenToChuc}".` : `Đã mở khóa tổ chức "${org.tenToChuc}".`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật trạng thái tổ chức: ' + err.message });
  }
});

module.exports = router;
