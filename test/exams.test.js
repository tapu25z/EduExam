const request = require('supertest');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn(), withTransaction: jest.fn(), isUniqueViolation: jest.fn() }));
jest.mock('../middleware_auth', () => require('./helpers/authMock'));

const db = require('../database/db');
const router = require('../routes/deThi');
const { createTestApp } = require('./helpers/app');
const app = createTestApp(router, { path: '/api/de-thi' });

const baseExam = {
  maDe: 'DE_TEST_01', maMon: 'IT001', hocKy: '1', namHoc: '2025-2026', ngayThi: '2026-05-20',
  thoiLuong: 60, maLop: 'LOP_TEST', danhSachCauHoi: [{ maCauHoi: 'CH_TEST_1', diemToiDa: 10 }]
};

function questionsFor(body) {
  return body.danhSachCauHoi.map((item) => ({ maCauHoi: item.maCauHoi, maMon: body.maMon }));
}

beforeEach(() => {
  jest.clearAllMocks();
  db.get.mockImplementation(async (sql) => {
    if (sql.includes('FROM "MonHoc"')) return { maMon: 'IT001' };
    if (sql.includes('FROM "Lop"')) return { maLop: 'LOP_TEST' };
    if (sql.includes('FROM "DeThi"')) return { maDe: baseExam.maDe, maLop: 'LOP_TEST', accountId: 1 };
    if (sql.includes('FROM "KetQuaThi"')) return { n: 0 };
    return null;
  });
  db.query.mockImplementation(async (sql) => sql.includes('FROM "CauHoi"') ? questionsFor(baseExam) : []);
  db.run.mockResolvedValue({});
  db.withTransaction.mockImplementation((callback) => callback());
  db.isUniqueViolation.mockReturnValue(false);
});

describe('UC02 và UC04 - Đề thi (API)', () => {
  test('DE01 - Tạo đề hợp lệ', async () => {
    const res = await request(app).post('/api/de-thi').send(baseExam);
    expect(res.status).toBe(201);
    expect(res.body.data.maDe).toBe(baseExam.maDe);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "DeThi"'), expect.arrayContaining([baseExam.maDe]));
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "DeThi_Lop"'), [baseExam.maDe, 'LOP_TEST']);
    expect(db.run).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "DeThi_CauHoi"'), [baseExam.maDe, 'CH_TEST_1', 10]);
  });

  test('DE02 - Từ chối 0 câu và 6 câu', async () => {
    const none = await request(app).post('/api/de-thi').send({ ...baseExam, danhSachCauHoi: [] });
    const sixQuestions = [2, 2, 2, 2, 1, 1].map((diemToiDa, i) => ({ maCauHoi: `CH${i}`, diemToiDa }));
    db.query.mockResolvedValue(sixQuestions.map((q) => ({ maCauHoi: q.maCauHoi, maMon: 'IT001' })));
    const tooMany = await request(app).post('/api/de-thi').send({ ...baseExam, danhSachCauHoi: sixQuestions });
    expect(none.status).toBe(400);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toMatch(/1 đến 5/);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DE03 - Từ chối tổng điểm 9,5 và 10,5', async () => {
    for (const diemToiDa of [9.5, 10.5]) {
      const res = await request(app).post('/api/de-thi').send({ ...baseExam, danhSachCauHoi: [{ maCauHoi: 'CH1', diemToiDa }] });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Tổng điểm đề phải bằng 10/);
    }
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DE04 - Từ chối câu hỏi khác môn', async () => {
    db.query.mockResolvedValue([{ maCauHoi: 'CH_OTHER', maMon: 'IT002' }]);
    const res = await request(app).post('/api/de-thi').send(baseExam);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/cùng môn/);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DE05 - Không xóa đề đã chấm', async () => {
    db.get.mockImplementation(async (sql) => {
      if (sql.includes('FROM "DeThi"')) return { maDe: baseExam.maDe, maLop: 'LOP_TEST' };
      if (sql.includes('FROM "KetQuaThi"')) return { n: 1 };
      return null;
    });
    const res = await request(app).delete(`/api/de-thi/${baseExam.maDe}`);
    expect(res.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DE06 - Tra cứu đề theo bộ lọc', async () => {
    db.query.mockResolvedValueOnce([{ maDe: 'DE1', soBaiCham: 1 }]).mockResolvedValueOnce([]);
    const res = await request(app).get('/api/de-thi?maMon=IT001&namHoc=2025-2026&tuKhoa=DE1');
    expect(res.status).toBe(200);
    expect(res.body.data[0].daCoKetQuaCham).toBe(true);
    expect(db.query.mock.calls[0][0]).toContain('dt."accountId" = ?');
    expect(db.query.mock.calls[0][1]).toEqual([1, 1, 'IT001', '2025-2026', '%DE1%', '%DE1%', '%DE1%']);
  });

  test('DE07 - Chấp nhận biên 1 câu và 5 câu', async () => {
    for (const count of [1, 5]) {
      const q = Array.from({ length: count }, (_, i) => ({ maCauHoi: `CH${i}`, diemToiDa: 10 / count }));
      db.query.mockResolvedValueOnce(q.map((x) => ({ maCauHoi: x.maCauHoi, maMon: 'IT001' })));
      const res = await request(app).post('/api/de-thi').send({ ...baseExam, danhSachCauHoi: q, maDe: `DE_${count}` });
      expect(res.status).toBe(201);
    }
  });

  test('DE08 - Thời lượng hợp lệ 30/180 và không hợp lệ 29/181', async () => {
    for (const thoiLuong of [29, 181]) {
      expect((await request(app).post('/api/de-thi').send({ ...baseExam, thoiLuong })).status).toBe(400);
    }
    for (const thoiLuong of [30, 180]) {
      const res = await request(app).post('/api/de-thi').send({ ...baseExam, thoiLuong });
      expect(res.status).toBe(201);
    }
  });

  test('DE09 - Tra cứu mã đề không có kết quả', async () => {
    db.query.mockResolvedValue([]);
    const res = await request(app).get('/api/de-thi?tuKhoa=NOT_FOUND');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('DE10 - Mã đề trùng bị từ chối', async () => {
    db.run.mockRejectedValue(new Error('unique constraint'));
    db.isUniqueViolation.mockReturnValue(true);
    const res = await request(app).post('/api/de-thi').send(baseExam);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Mã đề đã tồn tại/);
    expect(db.isUniqueViolation).toHaveBeenCalled();
  });

  test('DE11 - Không chọn lặp câu hỏi', async () => {
    const duplicate = { ...baseExam, danhSachCauHoi: [{ maCauHoi: 'CH1', diemToiDa: 5 }, { maCauHoi: 'CH1', diemToiDa: 5 }] };
    const res = await request(app).post('/api/de-thi').send(duplicate);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Không chọn trùng/);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DE12 - Từ chối điểm câu bằng 0 hoặc không theo bước 0,5', async () => {
    const zero = await request(app).post('/api/de-thi').send({ ...baseExam, danhSachCauHoi: [{ maCauHoi: 'CH1', diemToiDa: 0 }, { maCauHoi: 'CH2', diemToiDa: 10 }] });
    const fraction = await request(app).post('/api/de-thi').send({ ...baseExam, danhSachCauHoi: [{ maCauHoi: 'CH1', diemToiDa: 1.3 }, { maCauHoi: 'CH2', diemToiDa: 8.7 }] });
    expect(zero.status).toBe(400);
    expect(fraction.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DE13 - Từ chối tạo đề cho lớp chưa phân công', async () => {
    db.get.mockImplementation(async (sql) => sql.includes('FROM "MonHoc"') ? { maMon: 'IT001' } : null);
    const res = await request(app).post('/api/de-thi').send(baseExam);
    expect(res.status).toBe(403);
    expect(db.run).not.toHaveBeenCalled();
  });

});
