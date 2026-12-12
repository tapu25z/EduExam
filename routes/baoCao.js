const express = require('express');
const router = express.Router();
const { query } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

router.use(requireRole('giangvien', 'quanly'), requireApprovedOrg);

router.get('/danh-sach-nam', async (req, res) => {
  try {
    const isManager = req.user.vaiTro === 'quanly';
    const { giangVienId } = req.query;
    let sql = `SELECT DISTINCT "namHoc" FROM "DeThi" WHERE "toChucId" = ?`;
    const params = [req.toChucId];

    if (!isManager) {
      sql += ` AND "accountId" = ?`;
      params.push(req.user.accountId);
    } else if (giangVienId) {
      sql += ` AND "accountId" = ?`;
      params.push(giangVienId);
    }
    sql += ` ORDER BY "namHoc" DESC`;

    const rows = await query(sql, params);
    const danhSach = rows.map((r) => r.namHoc);
    if (danhSach.length === 0) {
      danhSach.push('2024-2025', '2023-2024');
    }
    res.json({ success: true, data: danhSach });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi lấy danh sách năm học: ' + err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const { namHoc, giangVienId } = req.query;
    const isManager = req.user.vaiTro === 'quanly';

    if (!namHoc) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn năm học cần lập báo cáo thống kê!'
      });
    }

    const filterByAcc = !isManager ? req.user.accountId : (giangVienId ? Number(giangVienId) : null);

    let tongDeSql = `SELECT COUNT(*) AS "tongDe" FROM "DeThi" WHERE "namHoc" = ? AND "toChucId" = ?`;
    const tongDeParams = [namHoc, req.toChucId];
    if (filterByAcc) {
      tongDeSql += ` AND "accountId" = ?`;
      tongDeParams.push(filterByAcc);
    }
    const [tongDeRow] = await query(tongDeSql, tongDeParams);
    const tongSoDeThi = tongDeRow?.tongDe || 0;

    let tongBaiSql = `
      SELECT COUNT(kqt."mssv") AS "tongBaiCham"
      FROM "KetQuaThi" kqt
      JOIN "DeThi" dt ON kqt."maDe" = dt."maDe"
      WHERE dt."namHoc" = ? AND dt."toChucId" = ?
    `;
    const tongBaiParams = [namHoc, req.toChucId];
    if (filterByAcc) {
      tongBaiSql += ` AND dt."accountId" = ?`;
      tongBaiParams.push(filterByAcc);
    }
    const [tongBaiChamRow] = await query(tongBaiSql, tongBaiParams);
    const tongSoBaiCham = tongBaiChamRow?.tongBaiCham || 0;

    let monSql = `
      SELECT mh."maMon",
             mh."tenMon",
             COUNT(DISTINCT dt."maDe") AS "soLuongDeThi",
             COUNT(kqt."mssv") AS "soLuongBaiCham"
      FROM "MonHoc" mh
      LEFT JOIN "DeThi" dt ON mh."toChucId" = dt."toChucId" AND mh."maMon" = dt."maMon" AND dt."namHoc" = ?
    `;
    const monParams = [namHoc];
    if (filterByAcc) {
      monSql += ` AND dt."accountId" = ?`;
      monParams.push(filterByAcc);
    }
    monSql += `
      LEFT JOIN "KetQuaThi" kqt ON dt."maDe" = kqt."maDe"
      WHERE mh."toChucId" = ?
      GROUP BY mh."toChucId", mh."maMon", mh."tenMon"
      ORDER BY mh."maMon" ASC
    `;
    monParams.push(req.toChucId);

    const thongKeMon = await query(monSql, monParams);

    const chiTietMon = thongKeMon.map((item, index) => {
      const soDe = Number(item.soLuongDeThi) || 0;
      const soBai = Number(item.soLuongBaiCham) || 0;
      const tiLeDeThi = tongSoDeThi > 0 ? (soDe / tongSoDeThi) * 100 : 0;
      const tiLeBaiCham = tongSoBaiCham > 0 ? (soBai / tongSoBaiCham) * 100 : 0;

      return {
        stt: index + 1,
        maMon: item.maMon,
        tenMon: item.tenMon,
        soLuongDeThi: soDe,
        soLuongBaiCham: soBai,
        tiLeDeThi: Number(tiLeDeThi.toFixed(2)),
        tiLeBaiCham: Number(tiLeBaiCham.toFixed(2)),
        tiLeDeThiText: `${tiLeDeThi.toFixed(1)}%`,
        tiLeBaiChamText: `${tiLeBaiCham.toFixed(1)}%`
      };
    });

    res.json({
      success: true,
      data: {
        namHoc,
        tongSoDeThi,
        tongSoBaiCham,
        chiTiet: chiTietMon
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi lập báo cáo năm: ' + err.message });
  }
});

module.exports = router;
