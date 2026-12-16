const request = require('supertest');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn(), withTransaction: jest.fn(), isUniqueViolation: jest.fn() }));
jest.mock('../middleware_auth', () => require('./helpers/authMock'));

const db = require('../database/db');
const router = require('../routes/lop');
const { createTestApp } = require('./helpers/app');
const managerApp = createTestApp(router, { role: 'quanly', path: '/api/lop' });
const teacherApp = createTestApp(router, { role: 'giangvien', path: '/api/lop' });

beforeEach(() => {
  jest.clearAllMocks();
  db.query.mockResolvedValue([]);
  db.get.mockImplementation(async (sql) => {
    if (sql.includes('FROM "Lop"')) return { maLop: 'LOP_TEST', tenLop: 'Lớp test', toChucId: 1 };
    if (sql.includes('FROM "KetQuaThi"')) return { n: 0 };
    if (sql.includes('FROM "SinhVien"')) return { mssv: 'SV_TEST' };
    return null;
  });
  db.run.mockResolvedValue({});
  db.withTransaction.mockImplementation((callback) => callback());
  db.isUniqueViolation.mockReturnValue(false);
});

describe('UC07 - Lớp học và sinh viên (API)', () => {
  test('LOP01 - Tạo lớp, phân công giảng viên và cho phép giảng viên xem lớp', async () => {
    db.query.mockImplementation(async (sql) => {
      if (sql.includes('FROM "ThanhVienToChuc" tv')) return [{ accountId: 2 }];
      if (sql.includes('FROM "Lop" l')) return [{ maLop: 'LOP_TEST', tenLop: 'Lớp test', giangVienId: 2, soSinhVien: 0 }];
      if (sql.includes('FROM "Lop_GiangVien" lg')) return [{ maLop: 'LOP_TEST', accountId: 2, hoTen: 'GV được phân công', tenDangNhap: 'gv.test' }];
      return [];
    });
    const res = await request(managerApp).post('/api/lop').send({
      maLop: 'LOP_TEST', tenLop: 'Lớp test', giangVienIds: [2], sinhViens: []
    });
    expect(res.status).toBe(201);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "Lop_GiangVien"'), ['LOP_TEST', 2]);

    const visibleToAssignedTeacher = await request(teacherApp).get('/api/lop').set('x-test-account', '2');
    expect(visibleToAssignedTeacher.status).toBe(200);
    expect(visibleToAssignedTeacher.body.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ maLop: 'LOP_TEST', giangVienIds: [2], tenGiangVien: 'GV được phân công' })
    ]));
    const teacherScope = db.query.mock.calls.find(([sql]) => sql.includes('FROM "Lop" l'));
    expect(teacherScope[0]).toContain('lg."accountId" = ?');
    expect(teacherScope[1]).toEqual([1, 2]);
  });

  test('LOP02 - Code từ chối giảng viên tạo lớp', async () => {
    const res = await request(teacherApp).post('/api/lop').send({ maLop: 'LOP_TEST', tenLop: 'Lớp test', sinhViens: [] });
    expect(res.status).toBe(403);
  });

  test('LOP03 - Không xóa lớp có kết quả chấm', async () => {
    db.get.mockImplementation(async (sql) => sql.includes('FROM "KetQuaThi"') ? { n: 1 } : { maLop: 'LOP_TEST' });
    const res = await request(managerApp).delete('/api/lop/LOP_TEST');
    expect(res.status).toBe(400);
    expect(res.body.ruleViolated).toBe('QĐ5');
    expect(db.run).not.toHaveBeenCalled();
  });

  test('LOP04 - Sửa tên lớp', async () => {
    const res = await request(managerApp).put('/api/lop/LOP_TEST').send({ tenLop: 'Lớp đã sửa' });
    expect(res.status).toBe(200);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('UPDATE "Lop" SET "tenLop"'), ['Lớp đã sửa', 'LOP_TEST', 1]);
  });

  test('LOP05 - Xóa lớp chưa có kết quả', async () => {
    const res = await request(managerApp).delete('/api/lop/LOP_TEST');
    expect(res.status).toBe(200);
    expect(db.withTransaction).toHaveBeenCalled();
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "SinhVien"'), ['LOP_TEST']);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "Lop_GiangVien"'), ['LOP_TEST']);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "Lop"'), ['LOP_TEST', 1]);
  });

  test('SV01 - Thêm sinh viên hợp lệ', async () => {
    const res = await request(managerApp).post('/api/lop/LOP_TEST/sinh-vien').send({ mssv: 'SV_NEW', hoTen: 'Sinh viên mới' });
    expect(res.status).toBe(201);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "SinhVien"'), ['SV_NEW', 'LOP_TEST', 'Sinh viên mới']);
  });

  test('SV02 - Thiếu họ tên không lưu', async () => {
    const res = await request(managerApp).post('/api/lop/LOP_TEST/sinh-vien').send({ mssv: 'SV_NEW', hoTen: '' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/họ tên/i);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('SV03 - MSSV trùng bị từ chối', async () => {
    db.run.mockRejectedValue(new Error('unique constraint'));
    db.isUniqueViolation.mockReturnValue(true);
    const res = await request(managerApp).post('/api/lop/LOP_TEST/sinh-vien').send({ mssv: 'SV_TEST', hoTen: 'Sinh viên test' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/MSSV đã tồn tại/);
  });

  test('SV04 - Không xóa sinh viên đã có điểm', async () => {
    db.get.mockImplementation(async (sql) => sql.includes('FROM "KetQuaThi"') ? { n: 1 } : { mssv: 'SV_TEST' });
    const res = await request(managerApp).delete('/api/lop/LOP_TEST/sinh-vien/SV_TEST');
    expect(res.status).toBe(400);
    expect(res.body.ruleViolated).toBe('QĐ5');
    expect(db.run).not.toHaveBeenCalled();
  });
});
