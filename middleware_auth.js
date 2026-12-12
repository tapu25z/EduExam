const crypto = require('crypto');
const { get, run, query, isUniqueViolation } = require('./database/db');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ROLE_LABELS = {
  admin: 'Quản trị viên',
  quanly: 'Quản lý',
  giangvien: 'Giảng viên',
  pending: 'Chưa chọn vai trò'
};

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const digest = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, digest, encoded: `${salt}:${digest}` };
}

function verifyPassword(password, encoded) {
  if (!encoded || !encoded.includes(':')) return false;
  const [salt, expectedHex] = encoded.split(':');
  const actual = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

async function createSession(accountId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await run(
    `INSERT INTO "PhienDangNhap" ("token", "accountId", "expiresAt") VALUES (?, ?, ?)`,
    [token, Number(accountId), expiresAt]
  );
  return token;
}

async function deleteSession(token) {
  if (!token) return;
  await run(`DELETE FROM "PhienDangNhap" WHERE "token" = ?`, [token]);
}

async function revokeUserSessions(accountId) {
  await run(`DELETE FROM "PhienDangNhap" WHERE "accountId" = ?`, [Number(accountId)]);
}

function cleanDisplayName(hoTen, vaiTro) {
  return (hoTen || '').replace(/\s*demo\s*/gi, '').trim() || ROLE_LABELS[vaiTro] || 'Người dùng';
}

async function getUserWithOrg(accountId) {
  const account = await get(
    `SELECT "accountId", "tenDangNhap", "hoTen", "email", "soDienThoai", "avatarData", "vaiTro", "trangThai", "ngayTao"
     FROM "TaiKhoan"
     WHERE "accountId" = ?`,
    [accountId]
  );
  if (!account) return null;

  const user = {
    accountId: account.accountId,
    tenDangNhap: account.tenDangNhap,
    hoTen: cleanDisplayName(account.hoTen, account.vaiTro),
    email: account.email || '',
    soDienThoai: account.soDienThoai || '',
    avatarData: account.avatarData || null,
    vaiTro: account.vaiTro,
    trangThai: account.trangThai,
    ngayTao: account.ngayTao,
    toChuc: null,
    membership: null
  };

  if (account.vaiTro === 'quanly') {
    const org = await get(
      `SELECT "toChucId", "tenToChuc", "maThamGia", "trangThai", "ngayTao"
       FROM "ToChuc"
       WHERE "ownerAccountId" = ?`,
      [account.accountId]
    );
    if (org) {
      user.toChuc = org;
    }
  } else if (account.vaiTro === 'giangvien') {
    const mem = await get(
      `SELECT tv."toChucId", tv."trangThai" AS "trangThaiThanhVien", tv."ngayGui", tv."ngayDuyet",
              tc."tenToChuc", tc."trangThai" AS "trangThaiToChuc"
       FROM "ThanhVienToChuc" tv
       JOIN "ToChuc" tc ON tc."toChucId" = tv."toChucId"
       WHERE tv."accountId" = ?`,
      [account.accountId]
    );
    if (mem) {
      user.membership = {
        toChucId: mem.toChucId,
        tenToChuc: mem.tenToChuc,
        trangThai: mem.trangThaiThanhVien,
        trangThaiToChuc: mem.trangThaiToChuc,
        ngayGui: mem.ngayGui,
        ngayDuyet: mem.ngayDuyet
      };
      if (mem.trangThaiThanhVien === 'approved') {
        user.toChuc = {
          toChucId: mem.toChucId,
          tenToChuc: mem.tenToChuc,
          trangThai: mem.trangThaiToChuc
        };
      }
    }
  }

  return user;
}

async function requireAuth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return res.status(401).json({ success: false, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    }

    const session = await get(
      `SELECT "token", "accountId", "expiresAt" FROM "PhienDangNhap" WHERE "token" = ?`,
      [token]
    );
    if (!session || Number(session.expiresAt) < Date.now()) {
      await deleteSession(token).catch(() => {});
      return res.status(401).json({ success: false, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    }

    const freshUser = await getUserWithOrg(session.accountId);
    if (!freshUser || freshUser.trangThai !== 'active') {
      await deleteSession(token).catch(() => {});
      return res.status(401).json({ success: false, message: 'Tài khoản đã bị khóa hoặc không còn tồn tại.' });
    }

    req.user = freshUser;
    req.authToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.vaiTro)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện chức năng này.' });
    }
    next();
  };
}

function requireAdmin(req, res, next) {
  if (req.user?.vaiTro !== 'admin') {
    return res.status(403).json({ success: false, message: 'Chức năng này chỉ dành cho quản trị viên.' });
  }
  next();
}

function requireApprovedOrg(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Chưa xác thực tài khoản.' });
  }

  if (req.user.vaiTro === 'quanly') {
    if (!req.user.toChuc) {
      return res.status(403).json({
        success: false,
        code: 'ORG_REQUIRED',
        message: 'Vui lòng tạo tổ chức của bạn trước khi sử dụng chức năng quản lý.'
      });
    }
    if (req.user.toChuc.trangThai !== 'active') {
      return res.status(403).json({
        success: false,
        code: 'ORG_LOCKED',
        message: 'Tổ chức của bạn hiện đang bị quản trị viên tạm khóa.'
      });
    }
    req.toChucId = req.user.toChuc.toChucId;
    return next();
  }

  if (req.user.vaiTro === 'giangvien') {
    if (!req.user.membership || req.user.membership.trangThai !== 'approved' || !req.user.toChuc) {
      return res.status(403).json({
        success: false,
        code: 'ORG_APPROVAL_REQUIRED',
        message: 'Bạn cần gia nhập một tổ chức và được Quản lý phê duyệt trước khi sử dụng chức năng này.'
      });
    }
    if (req.user.toChuc.trangThai !== 'active') {
      return res.status(403).json({
        success: false,
        code: 'ORG_LOCKED',
        message: 'Tổ chức bạn đang tham gia hiện đang bị quản trị viên tạm khóa.'
      });
    }
    req.toChucId = req.user.toChuc.toChucId;
    return next();
  }

  return res.status(403).json({ success: false, message: 'Vai trò hiện tại không thuộc phạm vi tổ chức.' });
}

async function login(req, res) {
  const { tenDangNhap, matKhau } = req.body || {};
  if (!tenDangNhap || !matKhau) {
    return res.status(400).json({ success: false, message: 'Nhập tên đăng nhập và mật khẩu.' });
  }
  const account = await get(`SELECT * FROM "TaiKhoan" WHERE "tenDangNhap" = ?`, [tenDangNhap.trim()]);
  if (!account || account.trangThai !== 'active' || !verifyPassword(matKhau, account.matKhauHash)) {
    return res.status(401).json({ success: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.' });
  }

  const user = await getUserWithOrg(account.accountId);
  const token = await createSession(account.accountId);
  res.json({ success: true, token, user });
}

async function register(req, res) {
  const { tenDangNhap, matKhau, hoTen } = req.body || {};
  if (!tenDangNhap?.trim() || !matKhau || matKhau.length < 6 || !hoTen?.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Vui lòng điền đầy đủ họ tên, tên đăng nhập và mật khẩu (tối thiểu 6 ký tự).'
    });
  }
  const cleanUsername = tenDangNhap.trim();
  const existing = await get(`SELECT "accountId" FROM "TaiKhoan" WHERE "tenDangNhap" = ?`, [cleanUsername]);
  if (existing) {
    return res.status(400).json({ success: false, message: 'Tên đăng nhập đã tồn tại. Vui lòng chọn tên đăng nhập khác.' });
  }

  const { encoded } = hashPassword(matKhau);
  const result = await run(
    `INSERT INTO "TaiKhoan" ("tenDangNhap", "matKhauHash", "hoTen", "vaiTro", "trangThai")
     VALUES (?, ?, ?, ?, ?)
     RETURNING "accountId"`,
    [cleanUsername, encoded, hoTen.trim(), 'pending', 'active']
  );

  const newAccountId = result.firstRow.accountId;
  const user = await getUserWithOrg(newAccountId);
  const token = await createSession(newAccountId);
  res.status(201).json({
    success: true,
    message: 'Đăng ký tài khoản thành công. Vui lòng chọn vai trò để tiếp tục.',
    token,
    user
  });
}

async function selectRole(req, res) {
  if (req.user.vaiTro !== 'pending') {
    return res.status(400).json({ success: false, message: 'Tài khoản đã được gán vai trò, không thể chọn lại.' });
  }
  const { vaiTro } = req.body || {};
  if (vaiTro === 'admin') {
    return res.status(403).json({ success: false, message: 'Không được phép chọn vai trò quản trị viên.' });
  }
  if (!['quanly', 'giangvien'].includes(vaiTro)) {
    return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ. Vui lòng chọn Quản lý hoặc Giảng viên.' });
  }

  await run(`UPDATE "TaiKhoan" SET "vaiTro" = ? WHERE "accountId" = ?`, [vaiTro, req.user.accountId]);
  const updatedUser = await getUserWithOrg(req.user.accountId);

  res.json({
    success: true,
    message: `Đã cập nhật vai trò ${ROLE_LABELS[vaiTro]}.`,
    user: updatedUser
  });
}

const router = require('express').Router();
router.post('/login', (req, res, next) => login(req, res).catch(next));
router.post('/register', (req, res, next) => register(req, res).catch(next));
router.post('/select-role', requireAuth, (req, res, next) => selectRole(req, res).catch(next));
router.get('/me', requireAuth, (req, res) => res.json({ success: true, data: req.user }));

router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const { hoTen, email = '', soDienThoai = '' } = req.body || {};
    if (typeof hoTen !== 'string' || !hoTen.trim() || hoTen.trim().length > 100) {
      return res.status(400).json({ success: false, message: 'Họ tên cần từ 1 đến 100 ký tự.' });
    }
    if (typeof email !== 'string' || email.length > 160 || (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      return res.status(400).json({ success: false, message: 'Địa chỉ email chưa hợp lệ.' });
    }
    if (typeof soDienThoai !== 'string' || soDienThoai.length > 32 || (soDienThoai.trim() && !/^[+\d() .-]{7,32}$/.test(soDienThoai.trim()))) {
      return res.status(400).json({ success: false, message: 'Số điện thoại chưa hợp lệ.' });
    }

    let avatarData = req.user.avatarData || null;
    if (Object.hasOwn(req.body || {}, 'avatarData')) {
      avatarData = req.body.avatarData;
      if (
        avatarData !== null &&
        (typeof avatarData !== 'string' ||
          avatarData.length > 80000 ||
          !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatarData))
      ) {
        return res.status(400).json({ success: false, message: 'Ảnh đại diện không hợp lệ hoặc quá lớn.' });
      }
    }

    await run(
      `UPDATE "TaiKhoan" SET "hoTen" = ?, "email" = ?, "soDienThoai" = ?, "avatarData" = ? WHERE "accountId" = ?`,
      [hoTen.trim(), email.trim(), soDienThoai.trim(), avatarData, req.user.accountId]
    );
    const updatedUser = await getUserWithOrg(req.user.accountId);
    req.user = updatedUser;

    res.json({ success: true, message: 'Đã lưu thông tin hồ sơ.', data: updatedUser });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { matKhauHienTai, matKhauMoi } = req.body || {};
    const account = await get(`SELECT "matKhauHash" FROM "TaiKhoan" WHERE "accountId" = ?`, [req.user.accountId]);
    if (!account || !verifyPassword(matKhauHienTai, account.matKhauHash)) {
      return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại chưa đúng.' });
    }
    if (typeof matKhauMoi !== 'string' || matKhauMoi.length < 8 || matKhauMoi.length > 128) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới cần từ 8 đến 128 ký tự.' });
    }
    const { encoded } = hashPassword(matKhauMoi);
    await run(`UPDATE "TaiKhoan" SET "matKhauHash" = ? WHERE "accountId" = ?`, [encoded, req.user.accountId]);
    res.json({ success: true, message: 'Đã đổi mật khẩu.' });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await deleteSession(req.authToken);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

const accountsRouter = require('express').Router();
accountsRouter.use(requireAuth, requireRole('admin'));

accountsRouter.get('/', async (req, res) => {
  try {
    const { vaiTro, trangThai, tuKhoa } = req.query;
    let sql = `
      SELECT t."accountId", t."tenDangNhap", t."hoTen", t."email", t."soDienThoai", t."vaiTro", t."trangThai", t."ngayTao",
             COALESCE(orgOwned."toChucId", orgMem."toChucId") AS "toChucId",
             COALESCE(orgOwned."tenToChuc", orgMem."tenToChuc") AS "tenToChuc",
             tv."trangThai" AS "trangThaiThanhVien"
      FROM "TaiKhoan" t
      LEFT JOIN "ToChuc" orgOwned ON orgOwned."ownerAccountId" = t."accountId"
      LEFT JOIN "ThanhVienToChuc" tv ON tv."accountId" = t."accountId"
      LEFT JOIN "ToChuc" orgMem ON orgMem."toChucId" = tv."toChucId"
      WHERE 1=1
    `;
    const params = [];
    if (vaiTro) {
      sql += ` AND t."vaiTro" = ?`;
      params.push(vaiTro);
    }
    if (trangThai) {
      sql += ` AND t."trangThai" = ?`;
      params.push(trangThai);
    }
    if (tuKhoa?.trim()) {
      sql += ` AND (t."tenDangNhap" ILIKE ? OR t."hoTen" ILIKE ? OR COALESCE(orgOwned."tenToChuc", orgMem."tenToChuc", '') ILIKE ?)`;
      const kw = `%${tuKhoa.trim()}%`;
      params.push(kw, kw, kw);
    }
    sql += ` ORDER BY CASE t."vaiTro" WHEN 'admin' THEN 0 WHEN 'quanly' THEN 1 WHEN 'giangvien' THEN 2 ELSE 3 END, t."accountId" ASC`;
    const data = await query(sql, params);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách tài khoản: ' + err.message });
  }
});

accountsRouter.post('/', async (req, res) => {
  const { tenDangNhap, matKhau, hoTen, vaiTro = 'giangvien' } = req.body || {};
  if (vaiTro === 'admin') {
    return res.status(403).json({ success: false, message: 'Hệ thống chỉ cho phép duy nhất một tài khoản quản trị viên.' });
  }
  if (!['quanly', 'giangvien'].includes(vaiTro)) {
    return res.status(400).json({ success: false, message: 'Vai trò phải là Quản lý hoặc Giảng viên.' });
  }
  if (!tenDangNhap?.trim() || !matKhau || matKhau.length < 8 || !hoTen?.trim()) {
    return res.status(400).json({ success: false, message: 'Tên đăng nhập, họ tên và mật khẩu tối thiểu 8 ký tự là bắt buộc.' });
  }
  try {
    const { encoded } = hashPassword(matKhau);
    const result = await run(
      `INSERT INTO "TaiKhoan" ("tenDangNhap", "matKhauHash", "hoTen", "vaiTro", "trangThai")
       VALUES (?, ?, ?, ?, ?)
       RETURNING "accountId"`,
      [tenDangNhap.trim(), encoded, hoTen.trim(), vaiTro, 'active']
    );
    res.status(201).json({
      success: true,
      message: `Đã tạo tài khoản ${ROLE_LABELS[vaiTro].toLowerCase()}.`,
      accountId: result.firstRow.accountId
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: isUniqueViolation(err) ? 'Tên đăng nhập đã được sử dụng.' : 'Không thể tạo tài khoản.'
    });
  }
});

accountsRouter.put('/:id', async (req, res) => {
  try {
    const account = await get(`SELECT * FROM "TaiKhoan" WHERE "accountId" = ?`, [req.params.id]);
    if (!account) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }
    if (account.vaiTro === 'admin') {
      return res.status(403).json({ success: false, message: 'Không thể chỉnh sửa hoặc khóa tài khoản quản trị viên duy nhất tại đây.' });
    }

    const { hoTen, trangThai, matKhauMoi } = req.body || {};
    if (!['active', 'disabled'].includes(trangThai)) {
      return res.status(400).json({ success: false, message: 'Trạng thái không hợp lệ.' });
    }
    if (matKhauMoi && matKhauMoi.length < 8) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới cần ít nhất 8 ký tự.' });
    }

    if (matKhauMoi) {
      const { encoded } = hashPassword(matKhauMoi);
      await run(
        `UPDATE "TaiKhoan" SET "hoTen" = ?, "trangThai" = ?, "matKhauHash" = ? WHERE "accountId" = ?`,
        [hoTen?.trim() || account.hoTen, trangThai, encoded, account.accountId]
      );
    } else {
      await run(
        `UPDATE "TaiKhoan" SET "hoTen" = ?, "trangThai" = ? WHERE "accountId" = ?`,
        [hoTen?.trim() || account.hoTen, trangThai, account.accountId]
      );
    }

    await revokeUserSessions(account.accountId);
    res.json({ success: true, message: 'Đã cập nhật tài khoản. Các phiên đăng nhập cũ đã bị thu hồi.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật tài khoản: ' + err.message });
  }
});

module.exports = {
  router,
  accountsRouter,
  requireAuth,
  requireRole,
  requireAdmin,
  requireApprovedOrg,
  getUserWithOrg,
  revokeUserSessions,
  hashPassword,
  verifyPassword
};
