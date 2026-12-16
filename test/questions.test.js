const request = require('supertest');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn(), isUniqueViolation: jest.fn() }));
jest.mock('../middleware_auth', () => require('./helpers/authMock'));

const db = require('../database/db');
const router = require('../routes/cauHoi');
const { createTestApp } = require('./helpers/app');
const app = createTestApp(router, { path: '/api/cau-hoi' });

const validQuestion = { maCauHoi: 'CH_TEST_01', maMon: 'IT001', doKho: 'Dễ', noiDung: 'Câu hỏi kiểm thử?', dapAn: 'Đáp án kiểm thử.' };

beforeEach(() => {
  jest.clearAllMocks();
  db.get.mockImplementation(async (sql) => {
    if (sql.includes('FROM "MonHoc"')) return { maMon: 'IT001' };
    if (sql.includes('FROM "CauHoi"')) return { maCauHoi: validQuestion.maCauHoi, accountId: 1, maMon: 'IT001' };
    if (sql.includes('FROM "DeThi_CauHoi"')) return null;
    return null;
  });
  db.query.mockResolvedValue([]);
  db.run.mockResolvedValue({});
  db.isUniqueViolation.mockReturnValue(false);
});

describe('UC01 - Câu hỏi (API)', () => {
  test('CH01 - Tạo câu hỏi hợp lệ', async () => {
    const res = await request(app).post('/api/cau-hoi').send(validQuestion);
    expect(res.status).toBe(201);
    expect(res.body.data.maCauHoi).toBe(validQuestion.maCauHoi);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "CauHoi"'), expect.arrayContaining([validQuestion.maCauHoi]));
  });

  test('CH02 - Bỏ trống mã bị từ chối trước khi truy cập DB', async () => {
    const res = await request(app).post('/api/cau-hoi').send({ ...validQuestion, maCauHoi: ' ' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/mã câu hỏi/i);
    expect(db.get).not.toHaveBeenCalled();
    expect(db.run).not.toHaveBeenCalled();
  });

  test('CH03 - Mã câu hỏi trùng bị từ chối', async () => {
    db.run.mockRejectedValue(new Error('unique constraint'));
    db.isUniqueViolation.mockReturnValue(true);
    const res = await request(app).post('/api/cau-hoi').send(validQuestion);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/đã tồn tại/i);
  });

  test('CH04 - Thiếu đáp án hoặc nội dung bị từ chối', async () => {
    const res = await request(app).post('/api/cau-hoi').send({ ...validQuestion, dapAn: '' });
    expect(res.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('CH05 - Không sửa câu hỏi không thuộc tài khoản', async () => {
    db.get.mockResolvedValueOnce(null);
    const res = await request(app).put('/api/cau-hoi/CH_OTHER').send(validQuestion);
    expect(res.status).toBe(404);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('CH06 - Không xóa câu hỏi đã dùng trong đề', async () => {
    db.get.mockResolvedValueOnce({ maCauHoi: validQuestion.maCauHoi }).mockResolvedValueOnce({ maDe: 'DE_USED' });
    const res = await request(app).delete(`/api/cau-hoi/${validQuestion.maCauHoi}`);
    expect(res.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('CH09 - Sửa câu hỏi chưa dùng', async () => {
    const res = await request(app).put(`/api/cau-hoi/${validQuestion.maCauHoi}`).send(validQuestion);
    expect(res.status).toBe(200);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('UPDATE "CauHoi"'), [
      validQuestion.maMon, validQuestion.doKho, validQuestion.noiDung, validQuestion.dapAn,
      validQuestion.maCauHoi, 1, 1
    ]);
  });

  test('CH10 - Xóa câu hỏi chưa dùng', async () => {
    const res = await request(app).delete(`/api/cau-hoi/${validQuestion.maCauHoi}`);
    expect(res.status).toBe(200);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "CauHoi"'), expect.any(Array));
  });

  test('CH11 - Lọc danh sách câu hỏi theo bộ lọc và từ khóa', async () => {
    db.query.mockResolvedValue([{ maCauHoi: 'CH1', soLanDung: 0 }]);
    const res = await request(app).get('/api/cau-hoi?maMon=IT001&doKho=D%E1%BB%85&tuKhoa=CH');
    expect(res.status).toBe(200);
    expect(res.body.data[0].daDungTrongDe).toBe(false);
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain('ch."accountId" = ?');
    expect(sql).toContain('ch."maMon" = ?');
    expect(sql).toContain('ch."doKho" = ?');
    expect(sql).toContain('ch."noiDung" ILIKE ? OR ch."maCauHoi" ILIKE ?');
    expect(params).toEqual([1, 1, 'IT001', 'Dễ', '%CH%', '%CH%']);
  });

});
