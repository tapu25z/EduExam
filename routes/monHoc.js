const express = require('express');
const { query, get, run, isUniqueViolation } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

const router = express.Router();
router.use(requireRole('quanly', 'giangvien'), requireApprovedOrg);

router.get('/', async (req, res) => {
  try {
    const isManager = req.user.vaiTro === 'quanly';
    const rows = isManager
      ? await query(
          `SELECT mh."toChucId", mh."maMon", mh."tenMon",
                  (SELECT COUNT(*) FROM "CauHoi" ch WHERE ch."toChucId" = mh."toChucId" AND ch."maMon" = mh."maMon") AS "soCauHoi",
                  (SELECT COUNT(*) FROM "DeThi" dt WHERE dt."toChucId" = mh."toChucId" AND dt."maMon" = mh."maMon") AS "soDeThi"
           FROM "MonHoc" mh
           WHERE mh."toChucId" = ?
           ORDER BY mh."maMon" ASC`,
          [req.toChucId]
        )
      : await query(
          `SELECT mh."toChucId", mh."maMon", mh."tenMon",
                  (SELECT COUNT(*) FROM "CauHoi" ch WHERE ch."toChucId" = mh."toChucId" AND ch."maMon" = mh."maMon" AND ch."accountId" = ?) AS "soCauHoi",
                  (SELECT COUNT(*) FROM "DeThi" dt WHERE dt."toChucId" = mh."toChucId" AND dt."maMon" = mh."maMon" AND dt."accountId" = ?) AS "soDeThi"
           FROM "MonHoc" mh
           WHERE mh."toChucId" = ?
           ORDER BY mh."maMon" ASC`,
          [req.user.accountId, req.user.accountId, req.toChucId]
        );

    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh mục môn học: ' + err.message });
  }
});

router.post('/', requireRole('quanly'), async (req, res) => {
  try {
    const maMon = req.body?.maMon?.trim().toUpperCase();
    const tenMon = req.body?.tenMon?.trim();
    if (!maMon || !tenMon) {
      return res.status(400).json({ success: false, message: 'Mã môn và tên môn học là bắt buộc.' });
    }
    if (maMon.length > 20) {
      return res.status(400).json({ success: false, message: 'Mã môn tối đa 20 ký tự.' });
    }

    await run(`INSERT INTO "MonHoc" ("toChucId", "maMon", "tenMon") VALUES (?, ?, ?)`, [req.toChucId, maMon, tenMon]);
    res.status(201).json({ success: true, message: `Đã thêm môn học ${maMon} - ${tenMon}.` });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: isUniqueViolation(err)
        ? 'Mã môn đã tồn tại trong tổ chức.'
        : 'Không thể thêm môn học.'
    });
  }
});

router.put('/:maMon', requireRole('quanly'), async (req, res) => {
  try {
    const maMon = req.params.maMon.trim().toUpperCase();
    const tenMon = req.body?.tenMon?.trim();
    if (!tenMon) {
      return res.status(400).json({ success: false, message: 'Tên môn học không được để trống.' });
    }

    const current = await get(`SELECT * FROM "MonHoc" WHERE "toChucId" = ? AND "maMon" = ?`, [req.toChucId, maMon]);
    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy môn học trong tổ chức.' });
    }

    await run(`UPDATE "MonHoc" SET "tenMon" = ? WHERE "toChucId" = ? AND "maMon" = ?`, [tenMon, req.toChucId, maMon]);
    res.json({ success: true, message: `Đã cập nhật môn học ${maMon}.` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật môn học: ' + err.message });
  }
});

router.delete('/:maMon', requireRole('quanly'), async (req, res) => {
  try {
    const maMon = req.params.maMon.trim().toUpperCase();
    const current = await get(`SELECT * FROM "MonHoc" WHERE "toChucId" = ? AND "maMon" = ?`, [req.toChucId, maMon]);
    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy môn học trong tổ chức.' });
    }

    const usedQuestion = await get(`SELECT "maCauHoi" FROM "CauHoi" WHERE "toChucId" = ? AND "maMon" = ? LIMIT 1`, [
      req.toChucId,
      maMon
    ]);
    if (usedQuestion) {
      return res.status(400).json({ success: false, message: `Không thể xóa môn ${maMon} vì đã có câu hỏi thuộc môn này.` });
    }

    const usedExam = await get(`SELECT "maDe" FROM "DeThi" WHERE "toChucId" = ? AND "maMon" = ? LIMIT 1`, [
      req.toChucId,
      maMon
    ]);
    if (usedExam) {
      return res.status(400).json({ success: false, message: `Không thể xóa môn ${maMon} vì đã có đề thi thuộc môn này.` });
    }

    await run(`DELETE FROM "MonHoc" WHERE "toChucId" = ? AND "maMon" = ?`, [req.toChucId, maMon]);
    res.json({ success: true, message: `Đã xóa môn học ${maMon}.` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xóa môn học: ' + err.message });
  }
});

module.exports = router;
