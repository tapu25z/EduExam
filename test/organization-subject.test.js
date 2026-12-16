const request = require('supertest');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn(), withTransaction: jest.fn(), isUniqueViolation: jest.fn() }));
jest.mock('../middleware_auth', () => require('./helpers/authMock'));

const db = require('../database/db');
const auth = require('../middleware_auth');
const orgRouter = require('../routes/toChuc');
const subjectRouter = require('../routes/monHoc');
const { createTestApp } = require('./helpers/app');
const orgApp = createTestApp(orgRouter, { role: 'quanly', path: '/api/to-chuc' });
const teacherOrgApp = createTestApp(orgRouter, { role: 'giangvien', path: '/api/to-chuc' });
const subjectApp = createTestApp(subjectRouter, { role: 'quanly', path: '/api/mon-hoc' });

beforeEach(() => {
  jest.clearAllMocks();
  db.get.mockResolvedValue(null);
  db.query.mockResolvedValue([]);
  db.run.mockResolvedValue({ firstRow: { toChucId: 2 } });
  db.withTransaction.mockImplementation((callback) => callback());
  db.isUniqueViolation.mockReturnValue(false);
});

describe('Tổ chức và môn học (API)', () => {
  test('TC01 - Tạo tổ chức hợp lệ', async () => {
    auth.getUserWithOrg.mockResolvedValueOnce({
      accountId: 1,
      toChuc: { toChucId: 2, tenToChuc: 'Tổ chức kiểm thử' }
    });
    const res = await request(orgApp).post('/api/to-chuc').send({ tenToChuc: 'Tổ chức kiểm thử' });
    expect(res.status).toBe(201);
    expect(res.body.data.tenToChuc).toBe('Tổ chức kiểm thử');
    expect(db.run).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "ToChuc"'),
      expect.arrayContaining(['Tổ chức kiểm thử', 1, 'active'])
    );
  });

  test('TC02 - Gửi yêu cầu tham gia với mã hợp lệ', async () => {
    db.get.mockImplementation(async (sql) => sql.includes('FROM "ToChuc"') ? { toChucId: 2, maThamGia: 'JOINTEST', trangThai: 'active', tenToChuc: 'Org test' } : null);
    const res = await request(teacherOrgApp).post('/api/to-chuc/tham-gia').send({ maThamGia: 'jointest' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/chờ.*phê duyệt/i);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "ThanhVienToChuc"'), [1, 2]);
    expect(db.run.mock.calls[0][0]).toContain("'pending'");
  });

  test('TC03 - Mã tham gia không tồn tại bị từ chối', async () => {
    const res = await request(teacherOrgApp).post('/api/to-chuc/tham-gia').send({ maThamGia: 'NO_SUCH_CODE' });
    expect(res.status).toBe(404);
    expect(res.body.message).toBeTruthy();
    expect(db.run).not.toHaveBeenCalled();
  });

  test('TC04 - Quản lý duyệt thành viên', async () => {
    db.get.mockResolvedValue({ accountId: 2, hoTen: 'GV Test', trangThai: 'pending' });
    const res = await request(orgApp).put('/api/to-chuc/thanh-vien/2').send({ trangThai: 'approved' });
    expect(res.status).toBe(200);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('SET "trangThai" = ?'), ['approved', 2, 1]);
  });

  test('MH01 - Thêm môn học hợp lệ', async () => {
    const res = await request(subjectApp).post('/api/mon-hoc').send({ maMon: 'it004', tenMon: 'Môn mới' });
    expect(res.status).toBe(201);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "MonHoc"'), [1, 'IT004', 'Môn mới']);

    db.query.mockResolvedValue([{ toChucId: 1, maMon: 'IT004', tenMon: 'Môn mới', soCauHoi: 0, soDeThi: 0 }]);
    const list = await request(subjectApp).get('/api/mon-hoc');
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ maMon: 'IT004', tenMon: 'Môn mới' })]));
  });

  test('MH02 - Mã môn trùng bị từ chối', async () => {
    db.run.mockRejectedValue(new Error('unique constraint'));
    db.isUniqueViolation.mockReturnValue(true);
    const res = await request(subjectApp).post('/api/mon-hoc').send({ maMon: 'IT001', tenMon: 'Môn trùng' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/đã tồn tại/i);
  });
});
