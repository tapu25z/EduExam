const request = require('supertest');
const express = require('express');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn(), isUniqueViolation: jest.fn() }));

const db = require('../database/db');
const auth = require('../middleware_auth');
const { router: authRouter, accountsRouter } = require('../middleware_auth');
const app = express();
app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/accounts', accountsRouter);
app.use((err, _req, res, _next) => res.status(500).json({ success: false, message: err.message }));
const ADMIN_TOKEN = 'isolated-admin-test-token';
let teacherAccount;
const sessions = new Map();

beforeEach(() => {
  jest.clearAllMocks();
  teacherAccount = {
    accountId: 22,
    tenDangNhap: 'lecturer22',
    hoTen: 'Giảng viên 22',
    vaiTro: 'giangvien',
    trangThai: 'active',
    matKhauHash: auth.hashPassword('oldPassword123').encoded
  };
  sessions.clear();
  sessions.set(ADMIN_TOKEN, { token: ADMIN_TOKEN, accountId: 99, expiresAt: Date.now() + 60000 });
  db.get.mockImplementation(async (sql, params = []) => {
    if (sql.includes('FROM "PhienDangNhap"')) return sessions.get(params[0]) || null;
    if (sql.includes('FROM "TaiKhoan"') && sql.includes('WHERE "tenDangNhap"')) {
      return params[0] === teacherAccount.tenDangNhap ? teacherAccount : null;
    }
    if (sql.includes('FROM "TaiKhoan"') && sql.includes('WHERE "accountId"')) {
      if (Number(params[0]) === 99) return { accountId: 99, tenDangNhap: 'admin.test', hoTen: 'Admin Test', vaiTro: 'admin', trangThai: 'active' };
      if (Number(params[0]) === 22) return teacherAccount;
    }
    if (sql.includes('FROM "ThanhVienToChuc"')) return { toChucId: 1, trangThaiThanhVien: 'approved', tenToChuc: 'Test Org', trangThaiToChuc: 'active' };
    const normalizedSql = sql.replace(/["_]/g, '').toLowerCase();
    if (normalizedSql.includes('magiangvien') && params.includes('GV_ALREADY_USED')) {
      return { accountId: 21, maGiangVien: 'GV_ALREADY_USED' };
    }
    return null;
  });
  db.query.mockImplementation(async (sql, params = []) => {
    const normalizedSql = sql.replace(/["_]/g, '').toLowerCase();
    if (normalizedSql.includes('magiangvien') && params.includes('GV_ALREADY_USED')) {
      return [{ accountId: 21, maGiangVien: 'GV_ALREADY_USED' }];
    }
    return [];
  });
  db.run.mockImplementation(async (sql, params = []) => {
    if (sql.includes('INSERT INTO "PhienDangNhap"')) {
      sessions.set(params[0], { token: params[0], accountId: params[1], expiresAt: params[2] });
      return {};
    }
    if (sql.includes('DELETE FROM "PhienDangNhap"')) {
      for (const [token, session] of sessions) {
        if (Number(session.accountId) === Number(params[0])) sessions.delete(token);
      }
      return {};
    }
    if (sql.includes('UPDATE "TaiKhoan"')) {
      if (params.length === 4) {
        const [hoTen, trangThai, matKhauHash, accountId] = params;
        if (Number(accountId) === teacherAccount.accountId) Object.assign(teacherAccount, { hoTen, trangThai, matKhauHash });
      } else {
        const [hoTen, trangThai, accountId] = params;
        if (Number(accountId) === teacherAccount.accountId) Object.assign(teacherAccount, { hoTen, trangThai });
      }
      return {};
    }
    if (params.includes('GV_ALREADY_USED')) {
      const err = new Error('unique teacher code');
      err.code = '23505';
      throw err;
    }
    return { firstRow: { accountId: 22 } };
  });
  db.isUniqueViolation.mockReturnValue(false);
});

function admin(method, url) { return request(app)[method](url).set('Authorization', `Bearer ${ADMIN_TOKEN}`); }

describe('UC06 - Tài khoản giảng viên (API)', () => {
  test('TK01 - Yêu cầu tạo tài khoản gắn mã giảng viên', async () => {
    const res = await admin('post', '/api/accounts').send({
      maGiangVien: 'GV_TEST_01', tenDangNhap: 'lecturer.test', matKhau: 'password123', hoTen: 'Giảng viên Test'
    });
    expect(res.status).toBe(201);
    const dbWrites = [...db.run.mock.calls, ...db.query.mock.calls].filter(([sql]) => /^(\s*)(INSERT|UPDATE)/i.test(sql));
    expect(dbWrites.some(([, params = []]) => params.includes('GV_TEST_01'))).toBe(true);
  });

  test('TK02 - Từ chối mã giảng viên đã gắn tài khoản', async () => {
    const res = await admin('post', '/api/accounts').send({
      maGiangVien: 'GV_ALREADY_USED', tenDangNhap: 'lecturer.other', matKhau: 'password123', hoTen: 'Giảng viên khác'
    });
    expect(res.status).toBe(400);
    const lookedUpDuplicate = [...db.get.mock.calls, ...db.query.mock.calls].some(([sql, params = []]) =>
      sql.replace(/["_]/g, '').toLowerCase().includes('magiangvien') && params.includes('GV_ALREADY_USED')
    );
    const insertedDuplicateCode = db.run.mock.calls.some(([, params]) => params.includes('GV_ALREADY_USED'));
    expect(lookedUpDuplicate || insertedDuplicateCode).toBe(true);
  });

  test('TK03 - Tên đăng nhập trùng bị từ chối', async () => {
    db.run.mockRejectedValue(new Error('unique constraint'));
    db.isUniqueViolation.mockReturnValue(true);
    const res = await admin('post', '/api/accounts').send({ tenDangNhap: 'lecturer22', matKhau: 'password123', hoTen: 'GV mới' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Tên đăng nhập đã được sử dụng/);
    expect(db.run.mock.calls.some(([sql, params]) => sql.includes('INSERT INTO "TaiKhoan"') && params[0] === 'lecturer22')).toBe(true);
    expect(db.isUniqueViolation).toHaveBeenCalled();
  });

  test('TK04 - Cập nhật hồ sơ tài khoản', async () => {
    const res = await admin('put', '/api/accounts/22').send({ hoTen: 'Tên mới', trangThai: 'active' });
    expect(res.status).toBe(200);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('UPDATE "TaiKhoan"'), expect.arrayContaining(['Tên mới', 'active', 22]));
  });

  test('TK05 - Vô hiệu hóa tài khoản và thu hồi phiên', async () => {
    const res = await admin('put', '/api/accounts/22').send({ hoTen: 'Giảng viên 22', trangThai: 'disabled' });
    expect(res.status).toBe(200);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('"trangThai" = ?'), expect.arrayContaining(['disabled', 22]));
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "PhienDangNhap"'), [22]);

    const disabledLogin = await request(app).post('/api/auth/login').send({ tenDangNhap: 'lecturer22', matKhau: 'oldPassword123' });
    expect(disabledLogin.status).toBe(401);

    const enabled = await admin('put', '/api/accounts/22').send({ hoTen: 'Giảng viên 22', trangThai: 'active' });
    const activeLogin = await request(app).post('/api/auth/login').send({ tenDangNhap: 'lecturer22', matKhau: 'oldPassword123' });
    expect(enabled.status).toBe(200);
    expect(activeLogin.status).toBe(200);
  });

  test('TK06 - Đặt lại mật khẩu qua cập nhật tài khoản', async () => {
    const res = await admin('put', '/api/accounts/22').send({ trangThai: 'active', matKhauMoi: 'newPassword123' });
    expect(res.status).toBe(200);
    const update = db.run.mock.calls.find(([sql]) => sql.includes('UPDATE "TaiKhoan"'));
    expect(update[1][2]).not.toContain('newPassword123');

    const oldPasswordLogin = await request(app).post('/api/auth/login').send({ tenDangNhap: 'lecturer22', matKhau: 'oldPassword123' });
    const newPasswordLogin = await request(app).post('/api/auth/login').send({ tenDangNhap: 'lecturer22', matKhau: 'newPassword123' });
    expect(oldPasswordLogin.status).toBe(401);
    expect(newPasswordLogin.status).toBe(200);
  });

  test('BM03 - Mật khẩu được băm trước khi ghi vào tài khoản', async () => {
    const plainPassword = 'private-test-password';
    const res = await admin('post', '/api/accounts').send({
      tenDangNhap: 'lecturer.hash.test', matKhau: plainPassword, hoTen: 'Giảng viên Hash'
    });
    expect(res.status).toBe(201);
    const insert = db.run.mock.calls.find(([sql]) => sql.includes('INSERT INTO "TaiKhoan"'));
    const storedValue = insert[1][1];
    expect(storedValue).not.toContain(plainPassword);
    expect(auth.verifyPassword(plainPassword, storedValue)).toBe(true);
  });
});
