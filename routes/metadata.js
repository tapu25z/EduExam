const express = require('express');
const router = express.Router();
const { query } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

router.get('/mon-hoc', async (req, res) => {
  try {
    if (!req.user?.toChuc || req.user.toChuc.trangThai !== 'active') {
      return res.json({ success: true, data: [] });
    }
    if (req.user.vaiTro === 'giangvien' && req.user.membership?.trangThai !== 'approved') {
      return res.json({ success: true, data: [] });
    }
    const list = await query(
      `SELECT "maMon", "tenMon", "toChucId" FROM "MonHoc" WHERE "toChucId" = ? ORDER BY "maMon" ASC`,
      [req.user.toChuc.toChucId]
    );
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh mục môn học: ' + err.message });
  }
});

router.get('/lop', async (req, res) => {
  try {
    if (!req.user?.toChuc || req.user.toChuc.trangThai !== 'active') {
      return res.json({ success: true, data: [] });
    }
    if (req.user.vaiTro === 'giangvien' && req.user.membership?.trangThai !== 'approved') {
      return res.json({ success: true, data: [] });
    }

    const isManager = req.user.vaiTro === 'quanly';
    let sql = `
      SELECT l.*, COUNT(sv."mssv") AS "soSinhVien"
      FROM "Lop" l
      LEFT JOIN "SinhVien" sv ON l."maLop" = sv."maLop"
      WHERE l."toChucId" = ?
    `;
    const params = [req.user.toChuc.toChucId];
    if (!isManager) {
      sql += ` AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`;
      params.push(req.user.accountId);
    }
    sql += ` GROUP BY l."maLop" ORDER BY l."maLop" ASC`;

    const list = await query(sql, params);
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh mục lớp học: ' + err.message });
  }
});

router.get('/sinh-vien', async (req, res) => {
  try {
    if (!req.user?.toChuc || req.user.toChuc.trangThai !== 'active') {
      return res.json({ success: true, data: [] });
    }
    if (req.user.vaiTro === 'giangvien' && req.user.membership?.trangThai !== 'approved') {
      return res.json({ success: true, data: [] });
    }

    const { maLop } = req.query;
    const isManager = req.user.vaiTro === 'quanly';
    let sql = `
      SELECT sv.*, l."tenLop"
      FROM "SinhVien" sv
      JOIN "Lop" l ON sv."maLop" = l."maLop"
      WHERE l."toChucId" = ?
    `;
    const params = [req.user.toChuc.toChucId];
    if (!isManager) {
      sql += ` AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`;
      params.push(req.user.accountId);
    }
    if (maLop) {
      sql += ` AND sv."maLop" = ?`;
      params.push(maLop);
    }
    sql += ` ORDER BY sv."maLop", sv."mssv" ASC`;

    const list = await query(sql, params);
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách sinh viên: ' + err.message });
  }
});

router.get('/giang-vien-to-chuc', requireRole('quanly'), requireApprovedOrg, async (req, res) => {
  try {
    const list = await query(
      `SELECT t."accountId", t."tenDangNhap", t."hoTen"
       FROM "ThanhVienToChuc" tv
       JOIN "TaiKhoan" t ON t."accountId" = tv."accountId"
       WHERE tv."toChucId" = ? AND tv."trangThai" = 'approved' AND t."vaiTro" = 'giangvien'
       ORDER BY t."hoTen" ASC`,
      [req.toChucId]
    );
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách giảng viên: ' + err.message });
  }
});

router.get('/thong-ke-dashboard', async (req, res) => {
  try {
    const role = req.user.vaiTro;

    if (role === 'admin') {
      const [orgRow] = await query(
        `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN "trangThai" = 'active' THEN 1 ELSE 0 END), 0) AS "activeCount" FROM "ToChuc"`
      );
      const [accRow] = await query(`
        SELECT COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN "vaiTro" = 'quanly' THEN 1 ELSE 0 END), 0) AS "soQuanLy",
               COALESCE(SUM(CASE WHEN "vaiTro" = 'giangvien' THEN 1 ELSE 0 END), 0) AS "soGiangVien",
               COALESCE(SUM(CASE WHEN "trangThai" = 'disabled' THEN 1 ELSE 0 END), 0) AS "biKhoa"
        FROM "TaiKhoan"
      `);
      const [deThiRow] = await query(`SELECT COUNT(*) AS total FROM "DeThi"`);
      const [baiChamRow] = await query(`SELECT COUNT(*) AS total FROM "KetQuaThi"`);

      return res.json({
        success: true,
        data: {
          role: 'admin',
          tongToChuc: orgRow?.total || 0,
          toChucHoatDong: orgRow?.activeCount || 0,
          tongTaiKhoan: accRow?.total || 0,
          soQuanLy: accRow?.soQuanLy || 0,
          soGiangVien: accRow?.soGiangVien || 0,
          taiKhoanBiKhoa: accRow?.biKhoa || 0,
          tongDeThi: deThiRow?.total || 0,
          tongBaiCham: baiChamRow?.total || 0
        }
      });
    }

    if (!req.user.toChuc || req.user.toChuc.trangThai !== 'active' || (role === 'giangvien' && req.user.membership?.trangThai !== 'approved')) {
      return res.json({
        success: true,
        data: { role, onboardingRequired: true }
      });
    }

    const toChucId = req.user.toChuc.toChucId;

    if (role === 'quanly') {
      const [gvRow] = await query(
        `SELECT COUNT(*) AS total FROM "ThanhVienToChuc" WHERE "toChucId" = ? AND "trangThai" = 'approved'`,
        [toChucId]
      );
      const [pendingRow] = await query(
        `SELECT COUNT(*) AS total FROM "ThanhVienToChuc" WHERE "toChucId" = ? AND "trangThai" = 'pending'`,
        [toChucId]
      );
      const [lopRow] = await query(`SELECT COUNT(*) AS total FROM "Lop" WHERE "toChucId" = ?`, [toChucId]);
      const [svRow] = await query(
        `SELECT COUNT(*) AS total FROM "SinhVien" s JOIN "Lop" l ON l."maLop" = s."maLop" WHERE l."toChucId" = ?`,
        [toChucId]
      );
      const [deThiRow] = await query(`SELECT COUNT(*) AS total FROM "DeThi" WHERE "toChucId" = ?`, [toChucId]);
      const [baiChamRow] = await query(
        `SELECT COUNT(*) AS total FROM "KetQuaThi" k JOIN "DeThi" d ON d."maDe" = k."maDe" WHERE d."toChucId" = ?`,
        [toChucId]
      );
      const monStats = await query(
        `SELECT mh."maMon", mh."tenMon",
                (SELECT COUNT(*) FROM "CauHoi" c WHERE c."toChucId" = mh."toChucId" AND c."maMon" = mh."maMon") AS "soCauHoi",
                (SELECT COUNT(*) FROM "DeThi" d WHERE d."toChucId" = mh."toChucId" AND d."maMon" = mh."maMon") AS "soDeThi"
         FROM "MonHoc" mh
         WHERE mh."toChucId" = ?
         ORDER BY mh."maMon" ASC`,
        [toChucId]
      );

      return res.json({
        success: true,
        data: {
          role: 'quanly',
          toChuc: req.user.toChuc,
          tongGiangVien: gvRow?.total || 0,
          soChoDuyet: pendingRow?.total || 0,
          tongLop: lopRow?.total || 0,
          tongSinhVien: svRow?.total || 0,
          tongDeThi: deThiRow?.total || 0,
          tongBaiCham: baiChamRow?.total || 0,
          tongMonHoc: monStats.length,
          monStats
        }
      });
    }

    const [cauHoiRow] = await query(
      `SELECT COUNT(*) AS total FROM "CauHoi" WHERE "toChucId" = ? AND "accountId" = ?`,
      [toChucId, req.user.accountId]
    );
    const [deThiRow] = await query(
      `SELECT COUNT(*) AS total FROM "DeThi" WHERE "toChucId" = ? AND "accountId" = ?`,
      [toChucId, req.user.accountId]
    );
    const [baiChamRow] = await query(
      `SELECT COUNT(*) AS total FROM "KetQuaThi" k JOIN "DeThi" d ON d."maDe" = k."maDe" WHERE d."toChucId" = ? AND d."accountId" = ?`,
      [toChucId, req.user.accountId]
    );
    const [lopRow] = await query(
      `SELECT COUNT(*) AS total
       FROM "Lop" l
       WHERE l."toChucId" = ?
         AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`,
      [toChucId, req.user.accountId]
    );
    const [sinhVienRow] = await query(
      `SELECT COUNT(*) AS total
       FROM "SinhVien" s
       JOIN "Lop" l ON l."maLop" = s."maLop"
       WHERE l."toChucId" = ?
         AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`,
      [toChucId, req.user.accountId]
    );
    const monStats = await query(
      `SELECT mh."maMon", mh."tenMon",
              (SELECT COUNT(*) FROM "CauHoi" c WHERE c."toChucId" = mh."toChucId" AND c."maMon" = mh."maMon" AND c."accountId" = ?) AS "soCauHoi",
              (SELECT COUNT(*) FROM "DeThi" d WHERE d."toChucId" = mh."toChucId" AND d."maMon" = mh."maMon" AND d."accountId" = ?) AS "soDeThi"
       FROM "MonHoc" mh
       WHERE mh."toChucId" = ?
       ORDER BY mh."maMon" ASC`,
      [req.user.accountId, req.user.accountId, toChucId]
    );

    res.json({
      success: true,
      data: {
        role: 'giangvien',
        toChuc: req.user.toChuc,
        tongCauHoi: cauHoiRow?.total || 0,
        tongDeThi: deThiRow?.total || 0,
        tongBaiCham: baiChamRow?.total || 0,
        tongSinhVien: sinhVienRow?.total || 0,
        tongLop: lopRow?.total || 0,
        tongMonHoc: monStats.length,
        monStats
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi lấy thống kê: ' + err.message });
  }
});

router.post('/reset-data', async (_req, res) => {
  return res.status(410).json({ success: false, message: 'Khôi phục toàn bộ dữ liệu mẫu đã được tắt để bảo vệ dữ liệu nhiều tổ chức.' });
});

module.exports = router;
