const express = require('express');
const request = require('supertest');

jest.mock('../database/db', () => ({ get: jest.fn(), run: jest.fn(), query: jest.fn(), isUniqueViolation: jest.fn() }));

const db = require('../database/db');
const auth = require('../middleware_auth');

function authApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', auth.router);
  app.use('/api/accounts', auth.accountsRouter);
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ success: false, message: err.message }));
  return app;
}

const app = authApp();
const passwordHash = auth.hashPassword('validPass123').encoded;
let account;
const sessions = new Map();

beforeEach(() => {
  jest.clearAllMocks();
  sessions.clear();
  account = { accountId: 12, tenDangNhap: 'teacher.test', hoTen: 'Giảng viên Test', vaiTro: 'giangvien', trangThai: 'active', matKhauHash: passwordHash };
  db.get.mockImplementation(async (sql, params = []) => {
    if (sql.includes('FROM "PhienDangNhap"')) return sessions.get(params[0]) || null;
    if (sql.includes('FROM "TaiKhoan"') && sql.includes('WHERE "tenDangNhap"')) return params[0] === account.tenDangNhap ? account : null;
    if (sql.includes('FROM "TaiKhoan"') && sql.includes('WHERE "accountId"')) return Number(params[0]) === account.accountId ? account : null;
    if (sql.includes('FROM "ThanhVienToChuc"')) return { toChucId: 1, trangThaiThanhVien: 'approved', tenToChuc: 'Test Org', trangThaiToChuc: 'active' };
    return null;
  });
  db.run.mockImplementation(async (sql, params = []) => {
    if (sql.includes('INSERT INTO "PhienDangNhap"')) sessions.set(params[0], { token: params[0], accountId: params[1], expiresAt: params[2] });
    if (sql.includes('DELETE FROM "PhienDangNhap"')) sessions.delete(params[0]);
    return {};
  });
});

describe('Đăng nhập, phiên và phân quyền', () => {
  test('DN01 - Đăng nhập hợp lệ', async () => {
    const res = await request(app).post('/api/auth/login').send({ tenDangNhap: account.tenDangNhap, matKhau: 'validPass123' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, user: { accountId: 12, vaiTro: 'giangvien' } });
    expect(res.body.token).toEqual(expect.any(String));
  });

  test('DN02 - Từ chối mật khẩu sai', async () => {
    const res = await request(app).post('/api/auth/login').send({ tenDangNhap: account.tenDangNhap, matKhau: 'wrongPass123' });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/không đúng/i);
  });

  test.each([
    ['thiếu tên đăng nhập', { tenDangNhap: '', matKhau: 'validPass123' }],
    ['thiếu mật khẩu', { tenDangNhap: 'teacher.test', matKhau: '' }],
    ['thiếu cả hai trường', { tenDangNhap: '', matKhau: '' }]
  ])('DN03 - Từ chối khi %s', async (_caseName, payload) => {
    const res = await request(app).post('/api/auth/login').send(payload);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/đăng nhập/i);
    expect(db.get).not.toHaveBeenCalled();
  });

  test('DN04 - Tài khoản disabled không đăng nhập được', async () => {
    account.trangThai = 'disabled';
    const res = await request(app).post('/api/auth/login').send({ tenDangNhap: account.tenDangNhap, matKhau: 'validPass123' });
    expect(res.status).toBe(401);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DN05 - Đăng xuất thu hồi phiên cũ', async () => {
    const login = await request(app).post('/api/auth/login').send({ tenDangNhap: account.tenDangNhap, matKhau: 'validPass123' });
    const token = login.body.token;
    expect((await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test('DN06 - Tên đăng nhập không tồn tại', async () => {
    const res = await request(app).post('/api/auth/login').send({ tenDangNhap: 'missing-user', matKhau: 'validPass123' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBeTruthy();
  });

  test('PQ01 - API cần phiên từ chối request không token', async () => {
    const res = await request(app).post('/api/accounts').send({
      tenDangNhap: 'new-teacher', matKhau: 'validPassword123', hoTen: 'Giảng viên mới'
    });
    expect(res.status).toBe(401);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('BM01 - API từ chối người chưa đăng nhập và sai vai trò, không đổi dữ liệu', async () => {
    const payload = { tenDangNhap: 'new-teacher', matKhau: 'validPassword123', hoTen: 'Giảng viên mới' };
    const anonymous = await request(app).post('/api/accounts').send(payload);
    const login = await request(app).post('/api/auth/login').send({ tenDangNhap: account.tenDangNhap, matKhau: 'validPass123' });
    const wrongRole = await request(app)
      .post('/api/accounts')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send(payload);

    expect(anonymous.status).toBe(401);
    expect(wrongRole.status).toBe(403);
    expect(db.run.mock.calls.some(([sql]) => sql.includes('INSERT INTO "TaiKhoan"'))).toBe(false);
  });

  test('PQ02 - Từ chối vai trò không đủ quyền', async () => {
    const login = await request(app).post('/api/auth/login').send({ tenDangNhap: account.tenDangNhap, matKhau: 'validPass123' });
    const res = await request(app)
      .post('/api/accounts')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ tenDangNhap: 'new-teacher', matKhau: 'validPassword123', hoTen: 'Giảng viên mới' });
    expect(res.status).toBe(403);
    expect(db.run.mock.calls.some(([sql]) => sql.includes('INSERT INTO "TaiKhoan"'))).toBe(false);
  });

});
