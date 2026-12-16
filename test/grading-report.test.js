const request = require('supertest');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn(), withTransaction: jest.fn() }));
jest.mock('../middleware_auth', () => require('./helpers/authMock'));

const db = require('../database/db');
const { router: gradingRouter } = require('../routes/chamThi');
const reportRouter = require('../routes/baoCao');
const { createTestApp } = require('./helpers/app');
const gradingApp = createTestApp(gradingRouter, { path: '/api/cham-thi' });
const reportApp = createTestApp(reportRouter, { path: '/api/bao-cao' });

const gradePayload = (diemSo, mssv = 'SV_TEST') => ({
  maDe: 'DE_TEST', maLop: 'LOP_TEST', danhSachDiem: [{ mssv, diemSo, ghiChu: 'test' }]
});

beforeEach(() => {
  jest.clearAllMocks();
  db.get.mockImplementation(async (sql, params = []) => {
    if (sql.includes('FROM "Lop"')) return { maLop: 'LOP_TEST' };
    if (sql.includes('FROM "DeThi"')) return { maDe: 'DE_TEST', maLop: 'LOP_TEST' };
    if (sql.includes('FROM "DeThi_Lop"')) return { maLop: 'LOP_TEST' };
    if (sql.includes('FROM "SinhVien"')) return { mssv: params[0] };
    return null;
  });
  db.query.mockResolvedValue([]);
  db.run.mockResolvedValue({});
  db.withTransaction.mockImplementation((callback) => callback());
});

describe('UC03 - Ghi nhận chấm thi (API)', () => {
  test('DIEM01 - Lưu điểm hợp lệ', async () => {
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(7.5));
    expect(res.status).toBe(200);
    expect(res.body.soLuongLuu).toBe(1);
    expect(db.run.mock.calls[0][1][3]).toBe('C');
  });

  test.each([-0.5, 10.5])('DIEM02 - Từ chối điểm ngoài khoảng: %s', async (diemSo) => {
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(diemSo));
    expect(res.status).toBe(400);
    expect(res.body.ruleViolated).toBe('QĐ3');
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DIEM03 - Yêu cầu QĐ3 phải từ chối 7,3 và chấp nhận 7,5', async () => {
    const invalidStep = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(7.3, 'SV_73'));
    const writesAfterInvalidStep = db.run.mock.calls.length;
    const validStep = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(7.5, 'SV_75'));
    expect(invalidStep.status).toBe(400);
    expect(writesAfterInvalidStep).toBe(0);
    expect(validStep.status).toBe(200);
  });

  test('DIEM04 - Từ chối MSSV không thuộc lớp', async () => {
    db.get.mockImplementation(async (sql) => {
      if (sql.includes('FROM "Lop"')) return { maLop: 'LOP_TEST' };
      if (sql.includes('FROM "DeThi"')) return { maDe: 'DE_TEST', maLop: 'LOP_TEST' };
      if (sql.includes('FROM "DeThi_Lop"')) return { maLop: 'LOP_TEST' };
      if (sql.includes('FROM "SinhVien"')) return null;
      return null;
    });
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(8, 'SV_OTHER'));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/không thuộc lớp/);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('DIEM05 - Từ chối chấm lớp không được phân công', async () => {
    db.get.mockResolvedValue(null);
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(8));
    expect(res.status).toBe(403);
    expect(db.run).not.toHaveBeenCalled();
  });

  test.each([
    [4.5, 'F'], [5, 'E'], [5.5, 'E'], [6, 'D'], [6.5, 'D'], [7, 'C'], [7.5, 'C'],
    [8, 'B'], [8.5, 'B'], [9, 'A'], [9.5, 'A'], [10, 'A']
  ])('DIEM06 - Quy đổi %s thành %s theo QĐ3', async (diemSo, diemChu) => {
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(diemSo, `SV_${diemSo}`));
    expect(res.status).toBe(200);
    expect(db.run.mock.calls.at(-1)[1][3]).toBe(diemChu);
  });

  test.each([[0, 'F'], [10, 'A']])('DIEM07 - Biên điểm %s được lưu với điểm chữ %s', async (diemSo, diemChu) => {
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(diemSo, `SV_BOUND_${diemSo}`));
    expect(res.status).toBe(200);
    expect(db.run.mock.calls.at(-1)[1][3]).toBe(diemChu);
  });

  test('DIEM08 - Lưu lại kết quả dùng thao tác upsert, không sinh hàng điểm thứ hai', async () => {
    await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(7));
    const res = await request(gradingApp).post('/api/cham-thi/luu').send(gradePayload(7.5));
    expect(res.status).toBe(200);
    expect(db.run.mock.calls.at(-1)[0]).toContain('ON CONFLICT ("maDe", "mssv") DO UPDATE');
    expect(db.run.mock.calls.at(-1)[1][2]).toBe(7.5);
  });

  test('DIEM09 - Không lưu dở bảng điểm khi có một điểm ngoài khoảng', async () => {
    const res = await request(gradingApp).post('/api/cham-thi/luu').send({
      maDe: 'DE_TEST', maLop: 'LOP_TEST',
      danhSachDiem: [{ mssv: 'SV1', diemSo: 8 }, { mssv: 'SV2', diemSo: 11 }]
    });
    expect(res.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
    expect(db.withTransaction).not.toHaveBeenCalled();
  });
});

describe('UC05 - Báo cáo năm (API)', () => {
  test('BC01 - Lọc báo cáo theo năm và tài khoản giảng viên', async () => {
    db.query.mockResolvedValueOnce([{ tongDe: 2 }]).mockResolvedValueOnce([{ tongBaiCham: 4 }]).mockResolvedValueOnce([]);
    const res = await request(reportApp).get('/api/bao-cao?namHoc=2025-2026');
    expect(res.status).toBe(200);
    expect(res.body.data.namHoc).toBe('2025-2026');
    expect(db.query.mock.calls[0][0]).toContain('"namHoc" = ?');
    expect(db.query.mock.calls[0][0]).toContain('"accountId" = ?');
    expect(db.query.mock.calls[0][1]).toEqual(['2025-2026', 1, 1]);
  });

  test('BC02 - Đếm riêng 2 đề và 3 bài chấm', async () => {
    db.query.mockResolvedValueOnce([{ tongDe: 2 }]).mockResolvedValueOnce([{ tongBaiCham: 3 }]).mockResolvedValueOnce([
      { maMon: 'IT001', tenMon: 'Lập trình', soLuongDeThi: 2, soLuongBaiCham: 3 }
    ]);
    const res = await request(reportApp).get('/api/bao-cao?namHoc=2025-2026');
    expect(res.body.data.tongSoDeThi).toBe(2);
    expect(res.body.data.tongSoBaiCham).toBe(3);

    const [examCountSql, examCountParams] = db.query.mock.calls[0];
    expect(examCountSql).toContain('SELECT COUNT(*) AS "tongDe" FROM "DeThi"');
    expect(examCountSql).not.toContain('"KetQuaThi"');
    expect(examCountParams).toEqual(['2025-2026', 1, 1]);

    const [gradeCountSql, gradeCountParams] = db.query.mock.calls[1];
    expect(gradeCountSql).toContain('COUNT(kqt."mssv") AS "tongBaiCham"');
    expect(gradeCountSql).toContain('JOIN "DeThi" dt ON kqt."maDe" = dt."maDe"');
    expect(gradeCountSql).toContain('dt."accountId" = ?');
    expect(gradeCountParams).toEqual(['2025-2026', 1, 1]);
  });

  test('BC03 - Giảng viên chỉ truy vấn báo cáo thuộc tài khoản và năm đã chọn', async () => {
    db.query.mockResolvedValueOnce([{ tongDe: 1 }]).mockResolvedValueOnce([{ tongBaiCham: 0 }]).mockResolvedValueOnce([]);
    await request(reportApp).get('/api/bao-cao?namHoc=2024-2025').set('x-test-account', '2');
    expect(db.query.mock.calls[0][1]).toEqual(['2024-2025', 1, 2]);
    expect(db.query.mock.calls[0][0]).toContain('"accountId" = ?');

    const [gradeCountSql, gradeCountParams] = db.query.mock.calls[1];
    expect(gradeCountSql).toContain('dt."accountId" = ?');
    expect(gradeCountParams).toEqual(['2024-2025', 1, 2]);

    const [subjectSql, subjectParams] = db.query.mock.calls[2];
    expect(subjectSql).toContain('dt."accountId" = ?');
    expect(subjectParams).toEqual(['2024-2025', 2, 1]);
  });

  test('BC04 - Tính tỷ lệ 25% và 75% theo môn', async () => {
    db.query.mockResolvedValueOnce([{ tongDe: 4 }]).mockResolvedValueOnce([{ tongBaiCham: 4 }]).mockResolvedValueOnce([
      { maMon: 'A', tenMon: 'A', soLuongDeThi: 1, soLuongBaiCham: 1 },
      { maMon: 'B', tenMon: 'B', soLuongDeThi: 3, soLuongBaiCham: 3 }
    ]);
    const res = await request(reportApp).get('/api/bao-cao?namHoc=2025-2026');
    expect(res.body.data.chiTiet.map((x) => x.tiLeDeThi)).toEqual([25, 75]);
    expect(res.body.data.chiTiet.map((x) => x.tiLeBaiCham)).toEqual([25, 75]);
    const [subjectSql, subjectParams] = db.query.mock.calls[2];
    expect(subjectSql).toContain('COUNT(DISTINCT dt."maDe") AS "soLuongDeThi"');
    expect(subjectSql).toContain('COUNT(kqt."mssv") AS "soLuongBaiCham"');
    expect(subjectSql).toContain('LEFT JOIN "DeThi" dt');
    expect(subjectSql).toContain('LEFT JOIN "KetQuaThi" kqt');
    expect(subjectSql).toContain('dt."accountId" = ?');
    expect(subjectParams).toEqual(['2025-2026', 1, 1]);
  });
});
