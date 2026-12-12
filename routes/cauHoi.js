const express = require('express');
const router = express.Router();
const { query, get, run, isUniqueViolation } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

const DO_KHO_HOP_LE = ['Dễ', 'Trung Bình', 'Phức Tạp', 'Khó'];

router.use(requireRole('giangvien'), requireApprovedOrg);

router.get('/', async (req, res) => {
  try {
    const { maMon, doKho, tuKhoa } = req.query;
    let sql = `
      SELECT ch."maCauHoi", ch."toChucId", ch."maMon", mh."tenMon", ch."doKho", ch."noiDung", ch."dapAn", ch."ngayTao",
             COUNT(dtch."maDe") AS "soLanDung",
             STRING_AGG(dtch."maDe", ', ' ORDER BY dtch."maDe") AS "danhSachMaDe"
      FROM "CauHoi" ch
      JOIN "MonHoc" mh ON mh."toChucId" = ch."toChucId" AND mh."maMon" = ch."maMon"
      LEFT JOIN "DeThi_CauHoi" dtch ON dtch."maCauHoi" = ch."maCauHoi"
      WHERE ch."toChucId" = ? AND ch."accountId" = ?
    `;
    const params = [req.toChucId, req.user.accountId];
    if (maMon) {
      sql += ` AND ch."maMon" = ?`;
      params.push(maMon);
    }
    if (doKho) {
      sql += ` AND ch."doKho" = ?`;
      params.push(doKho);
    }
    if (tuKhoa) {
      sql += ` AND (ch."noiDung" ILIKE ? OR ch."maCauHoi" ILIKE ?)`;
      params.push(`%${tuKhoa}%`, `%${tuKhoa}%`);
    }
    sql += ` GROUP BY ch."maCauHoi", mh."tenMon" ORDER BY ch."ngayTao" DESC, ch."maCauHoi" DESC`;
    const data = await query(sql, params);
    res.json({ success: true, data: data.map((x) => ({ ...x, daDungTrongDe: x.soLanDung > 0 })) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải câu hỏi: ' + err.message });
  }
});

router.get('/:maCauHoi', async (req, res) => {
  try {
    const item = await get(
      `SELECT ch.*, mh."tenMon",
              COUNT(dtch."maDe") AS "soLanDung",
              STRING_AGG(dtch."maDe", ', ' ORDER BY dtch."maDe") AS "danhSachMaDe"
       FROM "CauHoi" ch
       JOIN "MonHoc" mh ON mh."toChucId" = ch."toChucId" AND mh."maMon" = ch."maMon"
       LEFT JOIN "DeThi_CauHoi" dtch ON dtch."maCauHoi" = ch."maCauHoi"
       WHERE ch."maCauHoi" = ? AND ch."toChucId" = ? AND ch."accountId" = ?
       GROUP BY ch."maCauHoi", mh."tenMon"`,
      [req.params.maCauHoi, req.toChucId, req.user.accountId]
    );
    if (!item) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy câu hỏi trong tài khoản.' });
    }
    res.json({ success: true, data: { ...item, daDungTrongDe: item.soLanDung > 0 } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xem câu hỏi: ' + err.message });
  }
});

router.post('/', async (req, res) => {
  let { maCauHoi, maMon, doKho, noiDung, dapAn } = req.body || {};

  if (typeof maCauHoi !== 'string' || !maCauHoi.trim()) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập mã câu hỏi.' });
  }
  maCauHoi = maCauHoi.trim();

  if (
    !maMon ||
    !DO_KHO_HOP_LE.includes(doKho) ||
    typeof noiDung !== 'string' ||
    !noiDung.trim() ||
    typeof dapAn !== 'string' ||
    !dapAn.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: 'Môn học, độ khó, nội dung và đáp án đúng là bắt buộc.'
    });
  }

  try {
    const monHoc = await get(`SELECT "maMon" FROM "MonHoc" WHERE "toChucId" = ? AND "maMon" = ?`, [req.toChucId, maMon]);
    if (!monHoc) {
      return res.status(400).json({ success: false, message: 'Môn học không tồn tại trong tổ chức của bạn.' });
    }

    await run(
      `INSERT INTO "CauHoi" ("maCauHoi", "toChucId", "maMon", "doKho", "noiDung", "dapAn", "accountId", "ngayTao")
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [maCauHoi, req.toChucId, maMon, doKho, noiDung.trim(), dapAn.trim(), req.user.accountId]
    );

    return res.status(201).json({
      success: true,
      message: 'Đã lưu câu hỏi và đáp án đúng.',
      data: { maCauHoi }
    });
  } catch (err) {
    const trungMa = isUniqueViolation(err);
    return res.status(trungMa ? 400 : 500).json({
      success: false,
      message: trungMa ? 'Mã câu hỏi đã tồn tại trong hệ thống.' : 'Không thể lưu câu hỏi.'
    });
  }
});

router.put('/:maCauHoi', async (req, res) => {
  try {
    const { maMon, doKho, noiDung, dapAn } = req.body || {};
    const id = req.params.maCauHoi;
    const current = await get(
      `SELECT * FROM "CauHoi" WHERE "maCauHoi" = ? AND "toChucId" = ? AND "accountId" = ?`,
      [id, req.toChucId, req.user.accountId]
    );
    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy câu hỏi trong tài khoản.' });
    }

    // QĐ1: Không cho phép chỉnh sửa câu hỏi đã được đưa vào đề thi
    const used = await get(
      `SELECT dtch."maDe"
       FROM "DeThi_CauHoi" dtch
       JOIN "DeThi" dt ON dt."maDe" = dtch."maDe"
       WHERE dtch."maCauHoi" = ? AND dt."toChucId" = ?
       LIMIT 1`,
      [id, req.toChucId]
    );
    if (used) {
      return res.status(400).json({
        success: false,
        ruleViolated: 'QĐ1',
        message: `Câu hỏi đã được dùng trong đề ${used.maDe}, không thể chỉnh sửa.`
      });
    }

    if (!maMon || !DO_KHO_HOP_LE.includes(doKho) || !noiDung?.trim() || !dapAn?.trim()) {
      return res.status(400).json({ success: false, message: 'Môn học, độ khó, nội dung và đáp án đúng là bắt buộc.' });
    }

    const monHoc = await get(`SELECT "maMon" FROM "MonHoc" WHERE "toChucId" = ? AND "maMon" = ?`, [req.toChucId, maMon]);
    if (!monHoc) {
      return res.status(400).json({ success: false, message: 'Môn học không tồn tại trong tổ chức của bạn.' });
    }

    await run(
      `UPDATE "CauHoi" SET "maMon" = ?, "doKho" = ?, "noiDung" = ?, "dapAn" = ? WHERE "maCauHoi" = ? AND "toChucId" = ? AND "accountId" = ?`,
      [maMon, doKho, noiDung.trim(), dapAn.trim(), id, req.toChucId, req.user.accountId]
    );
    res.json({ success: true, message: 'Đã cập nhật câu hỏi.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật câu hỏi: ' + err.message });
  }
});

router.delete('/:maCauHoi', async (req, res) => {
  try {
    const id = req.params.maCauHoi;
    const current = await get(
      `SELECT "maCauHoi" FROM "CauHoi" WHERE "maCauHoi" = ? AND "toChucId" = ? AND "accountId" = ?`,
      [id, req.toChucId, req.user.accountId]
    );
    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy câu hỏi trong tài khoản.' });
    }
    const used = await get(
      `SELECT dtch."maDe"
       FROM "DeThi_CauHoi" dtch
       JOIN "DeThi" dt ON dt."maDe" = dtch."maDe"
       WHERE dtch."maCauHoi" = ? AND dt."toChucId" = ?
       LIMIT 1`,
      [id, req.toChucId]
    );
    if (used) {
      return res.status(400).json({
        success: false,
        ruleViolated: 'QĐ1',
        message: `Câu hỏi đã được dùng trong đề ${used.maDe}.`
      });
    }
    await run(`DELETE FROM "CauHoi" WHERE "maCauHoi" = ? AND "toChucId" = ? AND "accountId" = ?`, [
      id,
      req.toChucId,
      req.user.accountId
    ]);
    res.json({ success: true, message: 'Đã xóa câu hỏi.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xóa câu hỏi: ' + err.message });
  }
});

module.exports = router;
