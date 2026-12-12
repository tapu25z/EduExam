const express = require('express');
const router = express.Router();
const { query, get, run, withTransaction } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

router.use(requireRole('giangvien', 'quanly'), requireApprovedOrg);

function quyDoiDiemChu(diemSo) {
  if (diemSo >= 9.0) return 'A';
  if (diemSo >= 8.0) return 'B';
  if (diemSo >= 7.0) return 'C';
  if (diemSo >= 6.0) return 'D';
  if (diemSo >= 5.0) return 'E';
  return 'F';
}

function kiemTraDiemQD3(diemSo) {
  if (typeof diemSo !== 'number' || !Number.isFinite(diemSo)) {
    return { isValid: false, message: 'Điểm số phải là một số hợp lệ!' };
  }
  if (diemSo < 0 || diemSo > 10) {
    return { isValid: false, message: `Điểm số ${diemSo} không hợp lệ! Điểm phải nằm trong khoảng từ 0 đến 10.` };
  }
  return { isValid: true };
}

router.get('/sinh-vien-lop', async (req, res) => {
  try {
    const { maDe, maLop } = req.query;
    const isManager = req.user.vaiTro === 'quanly';

    if (!maLop) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp mã lớp (maLop)!' });
    }

    const lop = isManager
      ? await get(`SELECT * FROM "Lop" WHERE "maLop" = ? AND "toChucId" = ?`, [maLop, req.toChucId])
      : await get(
          `SELECT l.*
           FROM "Lop" l
           WHERE l."maLop" = ? AND l."toChucId" = ?
             AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`,
          [maLop, req.toChucId, req.user.accountId]
        );

    if (!lop) {
      return res.status(404).json({
        success: false,
        message: isManager
          ? 'Lớp học không tồn tại trong tổ chức!'
          : 'Lớp học không tồn tại hoặc chưa được phân công cho bạn!'
      });
    }

    let deThi = null;
    if (maDe) {
      deThi = isManager
        ? await get(
            `SELECT dt.*, mh."tenMon"
             FROM "DeThi" dt
             JOIN "MonHoc" mh ON mh."toChucId" = dt."toChucId" AND mh."maMon" = dt."maMon"
             WHERE dt."maDe" = ? AND dt."toChucId" = ?`,
            [maDe, req.toChucId]
          )
        : await get(
            `SELECT dt.*, mh."tenMon"
             FROM "DeThi" dt
             JOIN "MonHoc" mh ON mh."toChucId" = dt."toChucId" AND mh."maMon" = dt."maMon"
             WHERE dt."maDe" = ? AND dt."toChucId" = ? AND dt."accountId" = ?`,
            [maDe, req.toChucId, req.user.accountId]
          );
      if (!deThi) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy đề thi trong phạm vi được phép.' });
      }
      const assignedClass = await get(
        `SELECT "maLop" FROM "DeThi_Lop" WHERE "maDe" = ? AND "maLop" = ?`,
        [maDe, maLop]
      );
      if (!assignedClass && deThi.maLop !== maLop) {
        return res.status(403).json({ success: false, message: 'Đề thi chưa được gán cho lớp này.' });
      }
    }

    const danhSachSinhVien = await query(
      `SELECT sv."mssv", sv."hoTen", sv."maLop",
              kqt."diemSo", kqt."diemChu", kqt."ghiChu"
       FROM "SinhVien" sv
       LEFT JOIN "KetQuaThi" kqt ON sv."mssv" = kqt."mssv" AND kqt."maDe" = ?
       WHERE sv."maLop" = ?
       ORDER BY sv."mssv" ASC`,
      [maDe || '', maLop]
    );

    res.json({
      success: true,
      data: {
        lop,
        deThi,
        sinhViens: danhSachSinhVien
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách sinh viên: ' + err.message });
  }
});

router.post('/luu', requireRole('giangvien'), async (req, res) => {
  try {
    const { maDe, maLop, danhSachDiem } = req.body;

    if (!maDe || !maLop || !Array.isArray(danhSachDiem) || danhSachDiem.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn Mã đề thi, Lớp học và nhập điểm cho sinh viên!'
      });
    }

    const lop = await get(
      `SELECT l."maLop"
       FROM "Lop" l
       WHERE l."maLop" = ? AND l."toChucId" = ?
         AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`,
      [maLop, req.toChucId, req.user.accountId]
    );
    if (!lop) {
      return res.status(403).json({ success: false, message: 'Lớp học không thuộc phạm vi phân công của bạn.' });
    }

    const deThi = await get(
      `SELECT * FROM "DeThi" WHERE "maDe" = ? AND "toChucId" = ? AND "accountId" = ?`,
      [maDe, req.toChucId, req.user.accountId]
    );
    if (!deThi) {
      return res.status(404).json({ success: false, message: `Đề thi '${maDe}' không tồn tại trong tài khoản của bạn.` });
    }
    const assignedClass = await get(
      `SELECT "maLop" FROM "DeThi_Lop" WHERE "maDe" = ? AND "maLop" = ?`,
      [maDe, maLop]
    );
    if (!assignedClass && deThi.maLop !== maLop) {
      return res.status(403).json({ success: false, message: 'Đề thi chưa được gán cho lớp này.' });
    }

    const hopLeList = [];
    for (const item of danhSachDiem) {
      if (item.diemSo === null || item.diemSo === undefined || item.diemSo === '') {
        continue;
      }

      const student = await get(`SELECT "mssv" FROM "SinhVien" WHERE "mssv" = ? AND "maLop" = ?`, [item.mssv, maLop]);
      if (!student) {
        return res.status(400).json({ success: false, message: `MSSV ${item.mssv} không thuộc lớp đã chọn.` });
      }
      const diemNum = Number(item.diemSo);
      const checkResult = kiemTraDiemQD3(diemNum);
      if (!checkResult.isValid) {
        return res.status(400).json({
          success: false,
          ruleViolated: 'QĐ3',
          mssv: item.mssv,
          message: `Sinh viên MSSV [${item.mssv}]: ${checkResult.message}`
        });
      }

      const diemChu = quyDoiDiemChu(diemNum);
      hopLeList.push({
        mssv: item.mssv,
        diemSo: diemNum,
        diemChu,
        ghiChu: item.ghiChu ? item.ghiChu.trim() : ''
      });
    }

    if (hopLeList.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Không có điểm sinh viên nào được nhập để lưu!'
      });
    }

    await withTransaction(async () => {
      for (const sv of hopLeList) {
        await run(
          `INSERT INTO "KetQuaThi" ("maDe", "mssv", "diemSo", "diemChu", "ghiChu")
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT ("maDe", "mssv") DO UPDATE
           SET "diemSo" = EXCLUDED."diemSo",
               "diemChu" = EXCLUDED."diemChu",
               "ghiChu" = EXCLUDED."ghiChu"`,
          [maDe, sv.mssv, sv.diemSo, sv.diemChu, sv.ghiChu]
        );
      }
    });

    res.json({
      success: true,
      message: `Đã lưu thành công kết quả chấm thi cho ${hopLeList.length} sinh viên lớp ${maLop} vào đề thi ${maDe}!`,
      soLuongLuu: hopLeList.length
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi lưu kết quả chấm thi: ' + err.message });
  }
});

router.delete('/:maDe/:mssv', requireRole('giangvien'), async (req, res) => {
  try {
    const { maDe, mssv } = req.params;
    const owned = await get(
      `SELECT "maDe", "maLop" FROM "DeThi" WHERE "maDe" = ? AND "toChucId" = ? AND "accountId" = ?`,
      [maDe, req.toChucId, req.user.accountId]
    );
    if (!owned) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đề thi trong tài khoản.' });
    }

    const assignedStudent = await get(
      `SELECT sv."mssv", sv."maLop"
       FROM "SinhVien" sv
       JOIN "Lop" l ON l."maLop" = sv."maLop"
       WHERE sv."mssv" = ? AND l."toChucId" = ?
         AND EXISTS (SELECT 1 FROM "Lop_GiangVien" lg WHERE lg."maLop" = l."maLop" AND lg."accountId" = ?)`,
      [mssv, req.toChucId, req.user.accountId]
    );
    if (!assignedStudent) {
      return res.status(403).json({ success: false, message: 'Sinh viên không thuộc lớp được phân công cho bạn.' });
    }
    const assignedClass = await get(
      `SELECT "maLop" FROM "DeThi_Lop" WHERE "maDe" = ? AND "maLop" = ?`,
      [maDe, assignedStudent.maLop]
    );
    if (!assignedClass && owned.maLop !== assignedStudent.maLop) {
      return res.status(403).json({ success: false, message: 'Đề thi chưa được gán cho lớp của sinh viên này.' });
    }

    await run(`DELETE FROM "KetQuaThi" WHERE "maDe" = ? AND "mssv" = ?`, [maDe, mssv]);
    res.json({ success: true, message: `Đã xóa kết quả thi của sinh viên ${mssv} trong đề ${maDe}!` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xóa điểm: ' + err.message });
  }
});

module.exports = {
  router,
  quyDoiDiemChu,
  kiemTraDiemQD3
};
