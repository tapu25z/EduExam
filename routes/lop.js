const express = require('express');
const { query, get, run, withTransaction, isUniqueViolation } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

const router = express.Router();
router.use(requireRole('quanly', 'giangvien'), requireApprovedOrg);

async function validateAssignedLecturers(giangVienIds, giangVienId, toChucId) {
  let rawList = [];
  if (Array.isArray(giangVienIds)) {
    rawList = giangVienIds;
  } else if (giangVienId !== undefined && giangVienId !== null && String(giangVienId).trim() !== '') {
    rawList = [giangVienId];
  }

  const normalized = [];
  const seen = new Set();
  for (const val of rawList) {
    if (val === undefined || val === null || String(val).trim() === '') continue;
    const id = Number(val);
    if (!Number.isInteger(id)) {
      return { valid: false, message: 'ID giảng viên phụ trách không hợp lệ.' };
    }
    if (!seen.has(id)) {
      seen.add(id);
      normalized.push(id);
    }
  }

  if (normalized.length === 0) {
    return { valid: true, accountIds: [] };
  }

  const marks = normalized.map(() => '?').join(',');
  const members = await query(
    `SELECT tv."accountId"
     FROM "ThanhVienToChuc" tv
     JOIN "TaiKhoan" t ON t."accountId" = tv."accountId"
     WHERE tv."toChucId" = ? AND tv."trangThai" = 'approved' AND t."vaiTro" = 'giangvien' AND tv."accountId" IN (${marks})`,
    [toChucId, ...normalized]
  );

  if (members.length !== normalized.length) {
    return { valid: false, message: 'Có giảng viên được chọn chưa được duyệt trong tổ chức của bạn.' };
  }

  return { valid: true, accountIds: normalized };
}

async function attachLecturersToClasses(rows) {
  if (!rows.length) return [];
  const classIds = rows.map((r) => r.maLop);
  const marks = classIds.map(() => '?').join(',');
  const assignments = await query(
    `SELECT lg."maLop", tk."accountId", tk."hoTen", tk."tenDangNhap"
     FROM "Lop_GiangVien" lg
     JOIN "TaiKhoan" tk ON tk."accountId" = lg."accountId"
     WHERE lg."maLop" IN (${marks})
     ORDER BY lg."ngayPhanCong" ASC, tk."hoTen" ASC`,
    classIds
  );

  const byClass = new Map();
  for (const item of assignments) {
    if (!byClass.has(item.maLop)) byClass.set(item.maLop, []);
    byClass.get(item.maLop).push({
      accountId: item.accountId,
      hoTen: item.hoTen,
      tenDangNhap: item.tenDangNhap
    });
  }

  return rows.map((row) => {
    const giangViens = byClass.get(row.maLop) || [];
    return {
      ...row,
      giangVienId: giangViens[0]?.accountId || row.giangVienId || null,
      giangVienIds: giangViens.map((g) => g.accountId),
      giangViens,
      tenGiangVien: giangViens.map((g) => g.hoTen).join(', ')
    };
  });
}

async function syncClassLecturers(maLop, accountIds) {
  await run(`DELETE FROM "Lop_GiangVien" WHERE "maLop" = ?`, [maLop]);
  for (const accountId of accountIds) {
    await run(`INSERT INTO "Lop_GiangVien" ("maLop", "accountId") VALUES (?, ?)`, [maLop, accountId]);
  }
  await run(`UPDATE "Lop" SET "accountId" = ? WHERE "maLop" = ?`, [accountIds[0] || null, maLop]);
}

router.get('/', async (req, res) => {
  try {
    const isManager = req.user.vaiTro === 'quanly';
    let sql = `
      SELECT l."maLop", l."tenLop", l."toChucId", l."accountId" AS "giangVienId",
             COUNT(sv."mssv") AS "soSinhVien"
      FROM "Lop" l
      LEFT JOIN "SinhVien" sv ON sv."maLop" = l."maLop"
      WHERE l."toChucId" = ?
    `;
    const params = [req.toChucId];
    if (!isManager) {
      sql += ` AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`;
      params.push(req.user.accountId);
    }
    sql += ` GROUP BY l."maLop" ORDER BY l."maLop" ASC`;

    const rows = await query(sql, params);
    const enriched = await attachLecturersToClasses(rows);
    res.json({ success: true, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách lớp học: ' + err.message });
  }
});

router.post('/', requireRole('quanly'), async (req, res) => {
  const { maLop, tenLop, giangVienIds, giangVienId, sinhViens = [] } = req.body || {};
  if (!maLop?.trim() || !tenLop?.trim() || !Array.isArray(sinhViens)) {
    return res.status(400).json({ success: false, message: 'Mã lớp, tên lớp và danh sách sinh viên hợp lệ là bắt buộc.' });
  }

  const normalizedStudents = sinhViens.map((sv) => ({ mssv: sv.mssv?.trim(), hoTen: sv.hoTen?.trim() }));
  if (
    normalizedStudents.some((sv) => !sv.mssv || !sv.hoTen) ||
    new Set(normalizedStudents.map((sv) => sv.mssv)).size !== normalizedStudents.length
  ) {
    return res.status(400).json({ success: false, message: 'Mỗi sinh viên cần MSSV và họ tên; không được trùng MSSV.' });
  }

  const lecturerCheck = await validateAssignedLecturers(giangVienIds, giangVienId, req.toChucId);
  if (!lecturerCheck.valid) {
    return res.status(400).json({ success: false, message: lecturerCheck.message });
  }

  try {
    const cleanCode = maLop.trim();
    await withTransaction(async () => {
      await run(
        `INSERT INTO "Lop" ("maLop", "tenLop", "toChucId", "accountId") VALUES (?, ?, ?, ?)`,
        [cleanCode, tenLop.trim(), req.toChucId, lecturerCheck.accountIds[0] || null]
      );
      for (const accId of lecturerCheck.accountIds) {
        await run(`INSERT INTO "Lop_GiangVien" ("maLop", "accountId") VALUES (?, ?)`, [cleanCode, accId]);
      }
      for (const sv of normalizedStudents) {
        await run(`INSERT INTO "SinhVien" ("mssv", "maLop", "hoTen") VALUES (?, ?, ?)`, [sv.mssv, cleanCode, sv.hoTen]);
      }
    });
    res.status(201).json({ success: true, message: 'Đã tạo lớp học.' });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: isUniqueViolation(err)
        ? 'Mã lớp hoặc MSSV đã tồn tại trong hệ thống.'
        : 'Không thể lưu lớp học.'
    });
  }
});

router.put('/:maLop', requireRole('quanly'), async (req, res) => {
  try {
    const current = await get(`SELECT * FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [req.params.maLop, req.toChucId]);
    if (!current) return res.status(404).json({ success: false, message: 'Không tìm thấy lớp thuộc tổ chức.' });

    const { tenLop, giangVienIds, giangVienId } = req.body || {};
    if (!tenLop?.trim()) return res.status(400).json({ success: false, message: 'Tên lớp không được để trống.' });

    let lecturerCheck = null;
    if (giangVienIds !== undefined || giangVienId !== undefined) {
      lecturerCheck = await validateAssignedLecturers(giangVienIds, giangVienId, req.toChucId);
      if (!lecturerCheck.valid) {
        return res.status(400).json({ success: false, message: lecturerCheck.message });
      }
    }

    await withTransaction(async () => {
      await run(`UPDATE "Lop" SET "tenLop" = ? WHERE "maLop" = ? AND "toChucId" = ?`, [
        tenLop.trim(),
        current.maLop,
        req.toChucId
      ]);
      if (lecturerCheck) {
        await syncClassLecturers(current.maLop, lecturerCheck.accountIds);
      }
    });

    res.json({ success: true, message: 'Đã cập nhật lớp học.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật lớp học: ' + err.message });
  }
});

router.put('/:maLop/phan-cong', requireRole('quanly'), async (req, res) => {
  try {
    const current = await get(`SELECT * FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [req.params.maLop, req.toChucId]);
    if (!current) return res.status(404).json({ success: false, message: 'Không tìm thấy lớp thuộc tổ chức.' });

    const lecturerCheck = await validateAssignedLecturers(req.body?.giangVienIds, req.body?.giangVienId, req.toChucId);
    if (!lecturerCheck.valid) {
      return res.status(400).json({ success: false, message: lecturerCheck.message });
    }

    await withTransaction(async () => {
      await syncClassLecturers(current.maLop, lecturerCheck.accountIds);
    });
    res.json({
      success: true,
      message: lecturerCheck.accountIds.length
        ? `Đã phân công ${lecturerCheck.accountIds.length} giảng viên phụ trách lớp.`
        : 'Đã gỡ toàn bộ phân công giảng viên khỏi lớp.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi phân công lớp: ' + err.message });
  }
});

router.delete('/:maLop', requireRole('quanly'), async (req, res) => {
  try {
    const current = await get(`SELECT * FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [req.params.maLop, req.toChucId]);
    if (!current) return res.status(404).json({ success: false, message: 'Không tìm thấy lớp thuộc tổ chức.' });

    const graded = await get(
      `SELECT COUNT(*) AS n FROM "KetQuaThi" k JOIN "SinhVien" s ON s."mssv" = k."mssv" WHERE s."maLop" = ?`,
      [current.maLop]
    );
    if (graded.n) {
      return res.status(400).json({ success: false, ruleViolated: 'QĐ5', message: 'Không thể xóa lớp đã có kết quả chấm thi.' });
    }

    await withTransaction(async () => {
      await run(`DELETE FROM "SinhVien" WHERE "maLop" = ?`, [current.maLop]);
      await run(`DELETE FROM "Lop_GiangVien" WHERE "maLop" = ?`, [current.maLop]);
      await run(`DELETE FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [current.maLop, req.toChucId]);
    });
    res.json({ success: true, message: 'Đã xóa lớp học.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xóa lớp học: ' + err.message });
  }
});

router.get('/:maLop/sinh-vien', async (req, res) => {
  try {
    const isManager = req.user.vaiTro === 'quanly';
    const lop = isManager
      ? await get(`SELECT * FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [req.params.maLop, req.toChucId])
      : await get(
          `SELECT l.*
           FROM "Lop" l
           WHERE l."maLop" = ? AND l."toChucId" = ?
             AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`,
          [req.params.maLop, req.toChucId, req.user.accountId]
        );

    if (!lop) return res.status(404).json({ success: false, message: 'Không tìm thấy lớp trong phạm vi được phép.' });

    const [enrichedLop] = await attachLecturersToClasses([lop]);
    const sinhViens = await query(`SELECT * FROM "SinhVien" WHERE "maLop" = ? ORDER BY "mssv"`, [lop.maLop]);
    res.json({ success: true, data: { lop: enrichedLop, sinhViens } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải sinh viên: ' + err.message });
  }
});

router.post('/:maLop/sinh-vien', requireRole('quanly'), async (req, res) => {
  try {
    const lop = await get(`SELECT * FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [req.params.maLop, req.toChucId]);
    if (!lop) return res.status(404).json({ success: false, message: 'Không tìm thấy lớp.' });

    const { mssv, hoTen } = req.body || {};
    if (!mssv?.trim() || !hoTen?.trim()) {
      return res.status(400).json({ success: false, message: 'MSSV và họ tên là bắt buộc.' });
    }

    await run(`INSERT INTO "SinhVien" ("mssv", "maLop", "hoTen") VALUES (?, ?, ?)`, [mssv.trim(), lop.maLop, hoTen.trim()]);
    res.status(201).json({ success: true, message: 'Đã thêm sinh viên.' });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: isUniqueViolation(err) ? 'MSSV đã tồn tại trong hệ thống.' : 'Không thể thêm sinh viên.'
    });
  }
});

router.delete('/:maLop/sinh-vien/:mssv', requireRole('quanly'), async (req, res) => {
  try {
    const student = await get(
      `SELECT s."mssv"
       FROM "SinhVien" s
       JOIN "Lop" l ON l."maLop" = s."maLop"
       WHERE s."mssv" = ? AND l."maLop" = ? AND l."toChucId" = ?`,
      [req.params.mssv, req.params.maLop, req.toChucId]
    );
    if (!student) return res.status(404).json({ success: false, message: 'Không tìm thấy sinh viên trong lớp.' });

    const graded = await get(`SELECT COUNT(*) AS n FROM "KetQuaThi" WHERE "mssv" = ?`, [student.mssv]);
    if (graded.n) {
      return res.status(400).json({ success: false, ruleViolated: 'QĐ5', message: 'Không thể xóa sinh viên đã có kết quả chấm thi.' });
    }

    await run(`DELETE FROM "SinhVien" WHERE "mssv" = ?`, [student.mssv]);
    res.json({ success: true, message: 'Đã xóa sinh viên khỏi lớp.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xóa sinh viên: ' + err.message });
  }
});

module.exports = router;
