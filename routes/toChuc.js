const express = require('express');
const crypto = require('crypto');
const { query, get, run, withTransaction } = require('../database/db');
const { DEFAULT_SUBJECTS } = require('../database/seedData');
const { requireRole, requireApprovedOrg, getUserWithOrg } = require('../middleware_auth');

const router = express.Router();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

async function generateUniqueJoinCode() {
  for (let attempt = 0; attempt < 15; attempt++) {
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
    const existing = await get(`SELECT "toChucId" FROM "ToChuc" WHERE "maThamGia" = ?`, [code]);
    if (!existing) return code;
  }
  throw new Error('Không thể sinh mã tham gia duy nhất.');
}

async function unassignLecturerFromOrgClasses(accountId, toChucId) {
  await run(
    `DELETE FROM "Lop_GiangVien"
     WHERE "accountId" = ?
       AND "maLop" IN (SELECT "maLop" FROM "Lop" WHERE "toChucId" = ?)`,
    [accountId, toChucId]
  );
  await run(
    `UPDATE "Lop"
     SET "accountId" = (
       SELECT lg."accountId"
       FROM "Lop_GiangVien" lg
       WHERE lg."maLop" = "Lop"."maLop"
       ORDER BY lg."ngayPhanCong" ASC, lg."accountId" ASC
       LIMIT 1
     )
     WHERE "toChucId" = ? AND "accountId" = ?`,
    [toChucId, accountId]
  );
}

router.post('/', requireRole('quanly'), async (req, res) => {
  try {
    const existing = await get(`SELECT * FROM "ToChuc" WHERE "ownerAccountId" = ?`, [req.user.accountId]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Mỗi tài khoản quản lý chỉ được tạo một tổ chức.' });
    }

    const { tenToChuc, khoiTaoMonMau = false } = req.body || {};
    if (!tenToChuc?.trim() || tenToChuc.trim().length < 3) {
      return res.status(400).json({ success: false, message: 'Tên tổ chức cần có ít nhất 3 ký tự.' });
    }

    const maThamGia = await generateUniqueJoinCode();
    await withTransaction(async () => {
      const result = await run(
        `INSERT INTO "ToChuc" ("tenToChuc", "maThamGia", "ownerAccountId", "trangThai")
         VALUES (?, ?, ?, ?)
         RETURNING "toChucId"`,
        [tenToChuc.trim(), maThamGia, req.user.accountId, 'active']
      );
      const newOrgId = result.firstRow.toChucId;

      if (khoiTaoMonMau === true) {
        for (const m of DEFAULT_SUBJECTS) {
          await run(`INSERT INTO "MonHoc" ("toChucId", "maMon", "tenMon") VALUES (?, ?, ?)`, [
            newOrgId,
            m.maMon,
            m.tenMon
          ]);
        }
      }
    });

    const user = await getUserWithOrg(req.user.accountId);
    res.status(201).json({
      success: true,
      message: `Đã tạo tổ chức "${tenToChuc.trim()}" thành công!`,
      data: user.toChuc,
      user
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Không thể tạo tổ chức: ' + err.message });
  }
});

router.get('/me', requireRole('quanly', 'giangvien'), async (req, res) => {
  try {
    const user = await getUserWithOrg(req.user.accountId);
    res.json({
      success: true,
      data: {
        toChuc: user.toChuc,
        membership: user.membership
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi lấy thông tin tổ chức: ' + err.message });
  }
});

router.put('/me', requireRole('quanly'), requireApprovedOrg, async (req, res) => {
  try {
    const { tenToChuc } = req.body || {};
    if (!tenToChuc?.trim() || tenToChuc.trim().length < 3) {
      return res.status(400).json({ success: false, message: 'Tên tổ chức cần có ít nhất 3 ký tự.' });
    }
    await run(`UPDATE "ToChuc" SET "tenToChuc" = ? WHERE "toChucId" = ?`, [tenToChuc.trim(), req.toChucId]);
    const user = await getUserWithOrg(req.user.accountId);
    res.json({ success: true, message: 'Đã cập nhật tên tổ chức.', data: user.toChuc, user });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật tổ chức: ' + err.message });
  }
});

router.post('/tao-lai-ma', requireRole('quanly'), requireApprovedOrg, async (req, res) => {
  try {
    const newCode = await generateUniqueJoinCode();
    await run(`UPDATE "ToChuc" SET "maThamGia" = ? WHERE "toChucId" = ?`, [newCode, req.toChucId]);
    const user = await getUserWithOrg(req.user.accountId);
    res.json({
      success: true,
      message: `Đã cấp mã tham gia mới: ${newCode}`,
      data: { maThamGia: newCode },
      user
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tạo mã tham gia mới: ' + err.message });
  }
});

router.post('/tham-gia', requireRole('giangvien'), async (req, res) => {
  try {
    const code = req.body?.maThamGia?.trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập mã tham gia tổ chức.' });
    }

    const currentMem = await get(`SELECT * FROM "ThanhVienToChuc" WHERE "accountId" = ?`, [req.user.accountId]);
    if (currentMem && currentMem.trangThai === 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Bạn đang là thành viên của một tổ chức. Vui lòng rời tổ chức hiện tại trước khi gia nhập tổ chức khác.'
      });
    }

    const org = await get(`SELECT * FROM "ToChuc" WHERE UPPER("maThamGia") = ?`, [code]);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Mã tham gia không chính xác hoặc tổ chức không tồn tại.' });
    }
    if (org.trangThai !== 'active') {
      return res.status(403).json({ success: false, message: 'Tổ chức này hiện đang bị tạm khóa, chưa thể tiếp nhận thành viên.' });
    }

    if (currentMem) {
      await run(
        `UPDATE "ThanhVienToChuc"
         SET "toChucId" = ?, "trangThai" = 'pending', "ngayGui" = CURRENT_TIMESTAMP, "ngayDuyet" = NULL
         WHERE "accountId" = ?`,
        [org.toChucId, req.user.accountId]
      );
    } else {
      await run(
        `INSERT INTO "ThanhVienToChuc" ("accountId", "toChucId", "trangThai", "ngayGui")
         VALUES (?, ?, 'pending', CURRENT_TIMESTAMP)`,
        [req.user.accountId, org.toChucId]
      );
    }

    const user = await getUserWithOrg(req.user.accountId);
    res.json({
      success: true,
      message: `Đã gửi yêu cầu tham gia tổ chức "${org.tenToChuc}". Vui lòng chờ Quản lý phê duyệt.`,
      user
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi gửi yêu cầu gia nhập: ' + err.message });
  }
});

router.delete('/tham-gia', requireRole('giangvien'), async (req, res) => {
  try {
    const currentMem = await get(`SELECT * FROM "ThanhVienToChuc" WHERE "accountId" = ?`, [req.user.accountId]);
    if (!currentMem) {
      return res.status(404).json({ success: false, message: 'Bạn chưa gửi yêu cầu hoặc chưa tham gia tổ chức nào.' });
    }

    await withTransaction(async () => {
      await unassignLecturerFromOrgClasses(req.user.accountId, currentMem.toChucId);
      await run(`DELETE FROM "ThanhVienToChuc" WHERE "accountId" = ?`, [req.user.accountId]);
    });

    const user = await getUserWithOrg(req.user.accountId);
    res.json({
      success: true,
      message: currentMem.trangThai === 'approved' ? 'Đã rời khỏi tổ chức hiện tại.' : 'Đã hủy yêu cầu tham gia tổ chức.',
      user
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi xử lý yêu cầu rời tổ chức: ' + err.message });
  }
});

router.get('/thanh-vien', requireRole('quanly'), requireApprovedOrg, async (req, res) => {
  try {
    const rows = await query(
      `SELECT tv."accountId", tv."toChucId", tv."trangThai", tv."ngayGui", tv."ngayDuyet",
              t."tenDangNhap", t."hoTen", t."trangThai" AS "trangThaiTaiKhoan",
              (SELECT COUNT(*)
               FROM "Lop_GiangVien" lg
               JOIN "Lop" l ON l."maLop" = lg."maLop"
               WHERE l."toChucId" = tv."toChucId" AND lg."accountId" = tv."accountId") AS "soLopPhuTrach",
              (SELECT COUNT(*) FROM "DeThi" d WHERE d."toChucId" = tv."toChucId" AND d."accountId" = tv."accountId") AS "soDeThi"
       FROM "ThanhVienToChuc" tv
       JOIN "TaiKhoan" t ON t."accountId" = tv."accountId"
       WHERE tv."toChucId" = ?
       ORDER BY CASE tv."trangThai" WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, tv."ngayGui" DESC`,
      [req.toChucId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách thành viên: ' + err.message });
  }
});

router.put('/thanh-vien/:accountId', requireRole('quanly'), requireApprovedOrg, async (req, res) => {
  try {
    const { trangThai } = req.body || {};
    if (!['approved', 'rejected'].includes(trangThai)) {
      return res.status(400).json({ success: false, message: 'Trạng thái duyệt chỉ nhận approved hoặc rejected.' });
    }

    const mem = await get(
      `SELECT tv.*, t."hoTen"
       FROM "ThanhVienToChuc" tv
       JOIN "TaiKhoan" t ON t."accountId" = tv."accountId"
       WHERE tv."accountId" = ? AND tv."toChucId" = ?`,
      [req.params.accountId, req.toChucId]
    );
    if (!mem) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giảng viên trong tổ chức của bạn.' });
    }

    await withTransaction(async () => {
      await run(
        `UPDATE "ThanhVienToChuc" SET "trangThai" = ?, "ngayDuyet" = CURRENT_TIMESTAMP WHERE "accountId" = ? AND "toChucId" = ?`,
        [trangThai, mem.accountId, req.toChucId]
      );
      if (trangThai === 'rejected') {
        await unassignLecturerFromOrgClasses(mem.accountId, req.toChucId);
      }
    });

    res.json({
      success: true,
      message: trangThai === 'approved'
        ? `Đã phê duyệt giảng viên "${mem.hoTen}" vào tổ chức.`
        : `Đã từ chối yêu cầu của giảng viên "${mem.hoTen}".`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi phê duyệt thành viên: ' + err.message });
  }
});

router.delete('/thanh-vien/:accountId', requireRole('quanly'), requireApprovedOrg, async (req, res) => {
  try {
    const mem = await get(
      `SELECT tv.*, t."hoTen"
       FROM "ThanhVienToChuc" tv
       JOIN "TaiKhoan" t ON t."accountId" = tv."accountId"
       WHERE tv."accountId" = ? AND tv."toChucId" = ?`,
      [req.params.accountId, req.toChucId]
    );
    if (!mem) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thành viên trong tổ chức.' });
    }

    await withTransaction(async () => {
      await unassignLecturerFromOrgClasses(mem.accountId, req.toChucId);
      await run(`DELETE FROM "ThanhVienToChuc" WHERE "accountId" = ? AND "toChucId" = ?`, [mem.accountId, req.toChucId]);
    });

    res.json({ success: true, message: `Đã gỡ giảng viên "${mem.hoTen}" khỏi tổ chức.` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi gỡ thành viên: ' + err.message });
  }
});

module.exports = router;
