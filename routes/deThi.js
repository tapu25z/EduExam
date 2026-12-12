const express = require('express');
const { query, get, run } = require('../database/db');
const { requireRole, requireApprovedOrg } = require('../middleware_auth');

const router = express.Router();
router.use(requireRole('giangvien', 'quanly'), requireApprovedOrg);

const normalizeQuestions = (list) =>
  Array.isArray(list)
    ? list.map((x) => (typeof x === 'string' ? { maCauHoi: x, diemToiDa: 0 } : { maCauHoi: x.maCauHoi, diemToiDa: Number(x.diemToiDa) }))
    : [];

async function validateQuestionSet(list, maMon, toChucId, accountId) {
  if (list.length < 1 || list.length > 5) return 'Mỗi đề thi cần từ 1 đến 5 câu hỏi.';
  if (list.some((q) => !Number.isFinite(q.diemToiDa) || q.diemToiDa <= 0 || Math.abs(q.diemToiDa * 2 - Math.round(q.diemToiDa * 2)) > 1e-7)) {
    return 'Điểm mỗi câu phải lớn hơn 0 và là bội số của 0,5.';
  }
  const total = list.reduce((n, q) => n + q.diemToiDa, 0);
  if (Math.abs(total - 10) > 1e-7) return `Tổng điểm đề phải bằng 10 (hiện tại ${total.toFixed(1)}).`;

  const ids = list.map((q) => q.maCauHoi);
  if (new Set(ids).size !== ids.length) return 'Không chọn trùng câu hỏi.';

  const marks = ids.map(() => '?').join(',');
  const found = await query(
    `SELECT maCauHoi, maMon FROM CauHoi WHERE toChucId = ? AND accountId = ? AND maCauHoi IN (${marks})`,
    [toChucId, accountId, ...ids]
  );
  if (found.length !== ids.length) return 'Có câu hỏi không thuộc tài khoản hoặc không còn tồn tại.';
  if (found.some((q) => q.maMon !== maMon)) return 'Tất cả câu hỏi phải thuộc cùng môn với đề thi.';
  return null;
}

async function validateClassAssignment(maLop, toChucId, accountId) {
  return get(
    `SELECT l.maLop
     FROM Lop l
     WHERE l.maLop = ? AND l.toChucId = ?
       AND EXISTS (SELECT 1 FROM Lop_GiangVien lg WHERE lg.maLop = l.maLop AND lg.accountId = ?)`,
    [maLop, toChucId, accountId]
  );
}

function normalizeClassIds(body = {}) {
  const input = Array.isArray(body.maLops) ? body.maLops : body.maLop ? [body.maLop] : [];
  return [...new Set(input.map((id) => String(id || '').trim()).filter(Boolean))];
}

async function getExamClasses(maDe, toChucId) {
  const rows = await query(
    `SELECT l.maLop, l.tenLop,
            COUNT(DISTINCT sv.mssv) AS soSinhVien,
            COUNT(DISTINCT k.mssv) AS soSinhVienCham
     FROM DeThi_Lop dl
     JOIN DeThi dt ON dt.maDe = dl.maDe AND dt.toChucId = ?
     JOIN Lop l ON l.maLop = dl.maLop AND l.toChucId = dt.toChucId
     LEFT JOIN SinhVien sv ON sv.maLop = l.maLop
     LEFT JOIN KetQuaThi k ON k.maDe = dl.maDe AND k.mssv = sv.mssv
     WHERE dl.maDe = ?
     GROUP BY l.maLop, l.tenLop
     ORDER BY l.maLop`,
    [toChucId, maDe]
  );
  return rows.map((row) => ({
    ...row,
    trangThaiCham: Number(row.soSinhVien) === 0
      ? 'Chưa có sinh viên'
      : Number(row.soSinhVienCham) === 0
        ? 'Chưa chấm'
        : Number(row.soSinhVienCham) < Number(row.soSinhVien)
          ? 'Đang chấm'
          : 'Đã chấm'
  }));
}

router.get('/', async (req, res) => {
  try {
    const { maMon, hocKy, namHoc, tuKhoa, giangVienId } = req.query;
    const isManager = req.user.vaiTro === 'quanly';

    let sql = `
      SELECT dt.maDe, dt.toChucId, dt.maMon, mh.tenMon, dt.hocKy, dt.namHoc, dt.maLop, l.tenLop, dt.ngayThi, dt.thoiLuong,
             dt.accountId AS giangVienId, tk.hoTen AS tenGiangVien, tk.tenDangNhap AS tenDangNhapGiangVien,
             COUNT(DISTINCT dtch.maCauHoi) AS soCauHoi,
             COUNT(DISTINCT kqt.mssv) AS soBaiCham
      FROM DeThi dt
      JOIN MonHoc mh ON mh.toChucId = dt.toChucId AND mh.maMon = dt.maMon
      JOIN TaiKhoan tk ON tk.accountId = dt.accountId
      LEFT JOIN Lop l ON l.maLop = dt.maLop AND l.toChucId = dt.toChucId
      LEFT JOIN DeThi_CauHoi dtch ON dtch.maDe = dt.maDe
      LEFT JOIN KetQuaThi kqt ON kqt.maDe = dt.maDe
      WHERE dt.toChucId = ?
    `;
    const params = [req.toChucId];

    if (!isManager) {
      sql += ' AND dt.accountId = ?';
      params.push(req.user.accountId);
    } else if (giangVienId) {
      sql += ' AND dt.accountId = ?';
      params.push(giangVienId);
    }

    if (maMon) {
      sql += ' AND dt.maMon = ?';
      params.push(maMon);
    }
    if (hocKy) {
      sql += ' AND dt.hocKy = ?';
      params.push(hocKy);
    }
    if (namHoc) {
      sql += ' AND dt.namHoc = ?';
      params.push(namHoc);
    }
    if (tuKhoa) {
      sql += ' AND (dt.maDe LIKE ? OR mh.tenMon LIKE ? OR tk.hoTen LIKE ?)';
      params.push(`%${tuKhoa}%`, `%${tuKhoa}%`, `%${tuKhoa}%`);
    }

    sql += ' GROUP BY dt.maDe ORDER BY dt.namHoc DESC, dt.ngayThi DESC';
    const rows = await query(sql, params);
    const classRows = rows.length
      ? await query(
          `SELECT dl.maDe, l.maLop, l.tenLop,
                  COUNT(DISTINCT sv.mssv) AS soSinhVien,
                  COUNT(DISTINCT k.mssv) AS soSinhVienCham
           FROM DeThi_Lop dl
           JOIN DeThi dt ON dt.maDe = dl.maDe AND dt.toChucId = ?
           JOIN Lop l ON l.maLop = dl.maLop AND l.toChucId = dt.toChucId
           LEFT JOIN SinhVien sv ON sv.maLop = l.maLop
           LEFT JOIN KetQuaThi k ON k.maDe = dl.maDe AND k.mssv = sv.mssv
           WHERE dl.maDe IN (${rows.map(() => '?').join(',')})
           GROUP BY dl.maDe, l.maLop, l.tenLop
           ORDER BY l.maLop`,
          [req.toChucId, ...rows.map((x) => x.maDe)]
        )
      : [];
    const classesByExam = new Map();
    for (const row of classRows) {
      if (!classesByExam.has(row.maDe)) classesByExam.set(row.maDe, []);
      classesByExam.get(row.maDe).push({
        ...row,
        trangThaiCham: Number(row.soSinhVien) === 0
          ? 'Chưa có sinh viên'
          : Number(row.soSinhVienCham) === 0
            ? 'Chưa chấm'
            : Number(row.soSinhVienCham) < Number(row.soSinhVien)
            ? 'Đang chấm'
            : 'Đã chấm'
      });
    }
    res.json({ success: true, data: rows.map((x) => {
      const cacLop = classesByExam.get(x.maDe) || [];
      return {
        ...x,
        maLop: cacLop[0]?.maLop || x.maLop,
        tenLop: cacLop.map((lop) => lop.tenLop).join(', ') || x.tenLop,
        maLops: cacLop.map((lop) => lop.maLop),
        cacLop,
        daCoKetQuaCham: x.soBaiCham > 0
      };
    }) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải đề thi: ' + err.message });
  }
});

router.get('/:maDe', async (req, res) => {
  try {
    const isManager = req.user.vaiTro === 'quanly';
    let sql = `
      SELECT dt.*, mh.tenMon, l.tenLop, tk.hoTen AS tenGiangVien, tk.tenDangNhap AS tenDangNhapGiangVien,
             COUNT(DISTINCT k.mssv) AS soBaiCham
      FROM DeThi dt
      JOIN MonHoc mh ON mh.toChucId = dt.toChucId AND mh.maMon = dt.maMon
      JOIN TaiKhoan tk ON tk.accountId = dt.accountId
      LEFT JOIN Lop l ON l.maLop = dt.maLop AND l.toChucId = dt.toChucId
      LEFT JOIN KetQuaThi k ON k.maDe = dt.maDe
      WHERE dt.maDe = ? AND dt.toChucId = ?
    `;
    const params = [req.params.maDe, req.toChucId];
    if (!isManager) {
      sql += ' AND dt.accountId = ?';
      params.push(req.user.accountId);
    }
    sql += ' GROUP BY dt.maDe';

    const dt = await get(sql, params);
    if (!dt) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đề thi trong phạm vi được phép.' });
    }

    const cauHois = await query(
      `SELECT ch.maCauHoi, ch.maMon, ch.doKho, ch.noiDung, ch.dapAn, dtch.diemToiDa
       FROM DeThi_CauHoi dtch
       JOIN CauHoi ch ON ch.maCauHoi = dtch.maCauHoi
       WHERE dtch.maDe = ?
       ORDER BY ch.maCauHoi`,
      [dt.maDe]
    );

    const cacLop = await getExamClasses(dt.maDe, req.toChucId);
    const cacLopDaCham = cacLop.filter((lop) => Number(lop.soSinhVienCham) > 0);
    res.json({ success: true, data: {
      ...dt,
      maLop: cacLop[0]?.maLop || dt.maLop,
      tenLop: cacLop.map((lop) => lop.tenLop).join(', ') || dt.tenLop,
      maLops: cacLop.map((lop) => lop.maLop),
      cacLop,
      daCoKetQuaCham: dt.soBaiCham > 0,
      cauHois,
      cacLopDaCham
    } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải chi tiết đề thi: ' + err.message });
  }
});

router.post('/', requireRole('giangvien'), async (req, res) => {
  const { maDe, maMon, hocKy, namHoc, ngayThi, thoiLuong } = req.body || {};
  const maLops = normalizeClassIds(req.body);
  const questions = normalizeQuestions(req.body?.danhSachCauHoi);
  if (!maDe?.trim() || !maMon || !hocKy || !namHoc || !maLops.length || !ngayThi) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập đủ thông tin đề thi và chọn ít nhất một lớp.' });
  }
  const duration = Number(thoiLuong);
  if (!Number.isInteger(duration) || duration < 30 || duration > 180) {
    return res.status(400).json({ success: false, ruleViolated: 'QĐ2', message: 'Thời lượng phải từ 30 đến 180 phút.' });
  }

  const monHoc = await get('SELECT maMon FROM MonHoc WHERE toChucId = ? AND maMon = ?', [req.toChucId, maMon]);
  if (!monHoc) {
    return res.status(400).json({ success: false, message: 'Môn học không thuộc tổ chức của bạn.' });
  }

  for (const maLop of maLops) {
    if (!(await validateClassAssignment(maLop, req.toChucId, req.user.accountId))) {
      return res.status(403).json({ success: false, message: `Lớp ${maLop} không thuộc phạm vi phân công của bạn.` });
    }
  }

  const err = await validateQuestionSet(questions, maMon, req.toChucId, req.user.accountId);
  if (err) return res.status(400).json({ success: false, ruleViolated: 'QĐ2', message: err });

  let examCreated = false;
  try {
    await run(
      'INSERT INTO DeThi(maDe, toChucId, maMon, hocKy, namHoc, maLop, ngayThi, thoiLuong, accountId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [maDe.trim(), req.toChucId, maMon, hocKy, namHoc.trim(), maLops[0], ngayThi, duration, req.user.accountId]
    );
    examCreated = true;
    for (const maLop of maLops) {
      await run('INSERT INTO DeThi_Lop(maDe, maLop) VALUES (?, ?)', [maDe.trim(), maLop]);
    }
    for (const q of questions) {
      await run('INSERT INTO DeThi_CauHoi(maDe, maCauHoi, diemToiDa) VALUES (?, ?, ?)', [maDe.trim(), q.maCauHoi, q.diemToiDa]);
    }
    res.status(201).json({ success: true, message: `Đã tạo đề thi ${maDe.trim()} với tổng điểm 10.`, data: { maDe: maDe.trim() } });
  } catch (e) {
    if (examCreated) {
      await run('DELETE FROM DeThi_Lop WHERE maDe = ?', [maDe.trim()]).catch(() => {});
      await run('DELETE FROM DeThi_CauHoi WHERE maDe = ?', [maDe.trim()]).catch(() => {});
      await run('DELETE FROM DeThi WHERE maDe = ? AND toChucId = ? AND accountId = ?', [maDe.trim(), req.toChucId, req.user.accountId]).catch(() => {});
    }
    res.status(400).json({
      success: false,
      message: e.message.includes('UNIQUE') || e.message.includes('PRIMARY') ? 'Mã đề đã tồn tại trong hệ thống.' : 'Không thể lưu đề thi.'
    });
  }
});

router.put('/:maDe', requireRole('giangvien'), async (req, res) => {
  const id = req.params.maDe;
  const dt = await get('SELECT * FROM DeThi WHERE maDe = ? AND toChucId = ? AND accountId = ?', [id, req.toChucId, req.user.accountId]);
  if (!dt) return res.status(404).json({ success: false, message: 'Không tìm thấy đề thi trong tài khoản.' });
  if ((await get('SELECT COUNT(*) AS n FROM KetQuaThi WHERE maDe = ?', [id])).n) {
    return res.status(400).json({ success: false, ruleViolated: 'QĐ2', message: 'Đề đã có kết quả chấm và được khóa.' });
  }

  const { maMon, hocKy, namHoc, ngayThi } = req.body || {};
  const maLops = normalizeClassIds(req.body);
  const duration = Number(req.body?.thoiLuong);
  const questions = normalizeQuestions(req.body?.danhSachCauHoi);
  if (!maMon || !hocKy || !namHoc || !maLops.length || !ngayThi || !Number.isInteger(duration) || duration < 30 || duration > 180) {
    return res.status(400).json({ success: false, ruleViolated: 'QĐ2', message: 'Thông tin đề hoặc thời lượng chưa hợp lệ.' });
  }

  for (const maLop of maLops) {
    if (!(await validateClassAssignment(maLop, req.toChucId, req.user.accountId))) {
      return res.status(403).json({ success: false, message: `Lớp ${maLop} không thuộc phạm vi phân công của bạn.` });
    }
  }

  const err = await validateQuestionSet(questions, maMon, req.toChucId, req.user.accountId);
  if (err) return res.status(400).json({ success: false, ruleViolated: 'QĐ2', message: err });

  const oldQuestions = await query('SELECT maCauHoi, diemToiDa FROM DeThi_CauHoi WHERE maDe = ?', [id]);
  const oldClassRows = await query('SELECT maLop FROM DeThi_Lop WHERE maDe = ?', [id]);
  try {
    await run(
      'UPDATE DeThi SET maMon = ?, hocKy = ?, namHoc = ?, maLop = ?, ngayThi = ?, thoiLuong = ? WHERE maDe = ? AND toChucId = ? AND accountId = ?',
      [maMon, hocKy, namHoc.trim(), maLops[0], ngayThi, duration, id, req.toChucId, req.user.accountId]
    );
    await run('DELETE FROM DeThi_Lop WHERE maDe = ?', [id]);
    for (const maLop of maLops) {
      await run('INSERT INTO DeThi_Lop(maDe, maLop) VALUES (?, ?)', [id, maLop]);
    }
    await run('DELETE FROM DeThi_CauHoi WHERE maDe = ?', [id]);
    for (const q of questions) {
      await run('INSERT INTO DeThi_CauHoi(maDe, maCauHoi, diemToiDa) VALUES (?, ?, ?)', [id, q.maCauHoi, q.diemToiDa]);
    }
    res.json({ success: true, message: 'Đã cập nhật đề thi.' });
  } catch (e) {
    await run('DELETE FROM DeThi_CauHoi WHERE maDe = ?', [id]).catch(() => {});
    await run(
      'UPDATE DeThi SET maMon = ?, hocKy = ?, namHoc = ?, maLop = ?, ngayThi = ?, thoiLuong = ? WHERE maDe = ? AND toChucId = ? AND accountId = ?',
      [dt.maMon, dt.hocKy, dt.namHoc, dt.maLop, dt.ngayThi, dt.thoiLuong, id, req.toChucId, req.user.accountId]
    ).catch(() => {});
    await run('DELETE FROM DeThi_Lop WHERE maDe = ?', [id]).catch(() => {});
    for (const lop of oldClassRows) {
      await run('INSERT INTO DeThi_Lop(maDe, maLop) VALUES (?, ?)', [id, lop.maLop]).catch(() => {});
    }
    for (const q of oldQuestions) {
      await run('INSERT INTO DeThi_CauHoi(maDe, maCauHoi, diemToiDa) VALUES (?, ?, ?)', [id, q.maCauHoi, q.diemToiDa]).catch(() => {});
    }
    res.status(400).json({ success: false, message: e.message.includes('UNIQUE') ? 'Mã câu hỏi trong đề bị trùng.' : 'Không thể cập nhật đề thi.' });
  }
});

router.delete('/:maDe', requireRole('giangvien'), async (req, res) => {
  try {
    const id = req.params.maDe;
    const current = await get('SELECT maDe, maLop FROM DeThi WHERE maDe = ? AND toChucId = ? AND accountId = ?', [id, req.toChucId, req.user.accountId]);
    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đề thi trong tài khoản.' });
    }
    if ((await get('SELECT COUNT(*) AS n FROM KetQuaThi WHERE maDe = ?', [id])).n) {
      return res.status(400).json({ success: false, ruleViolated: 'QĐ2', message: 'Đề đã có kết quả chấm và được khóa.' });
    }
    await run('DELETE FROM DeThi_CauHoi WHERE maDe = ?', [id]);
    await run('DELETE FROM DeThi WHERE maDe = ? AND toChucId = ? AND accountId = ?', [id, req.toChucId, req.user.accountId]);
    res.json({ success: true, message: 'Đã xóa đề thi.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xóa đề thi: ' + err.message });
  }
});

module.exports = router;
