const request = require('supertest');

jest.mock('../database/db', () => ({ query: jest.fn(), get: jest.fn(), run: jest.fn() }));
jest.mock('../middleware_auth', () => require('./helpers/authMock'));

const db = require('../database/db');
const questionsRouter = require('../routes/cauHoi');
const examsRouter = require('../routes/deThi');
const { router: gradingRouter } = require('../routes/chamThi');
const { createTestApp } = require('./helpers/app');

const questionApp = createTestApp(questionsRouter, { accountId: 2, path: '/api/cau-hoi' });
const examApp = createTestApp(examsRouter, { accountId: 2, path: '/api/de-thi' });
const gradingApp = createTestApp(gradingRouter, { accountId: 2, path: '/api/cham-thi' });

beforeEach(() => {
  jest.clearAllMocks();
  db.query.mockImplementation(async (sql, params = []) => {
    if (sql.includes('FROM "CauHoi" ch')) {
      return Number(params[1]) === 2 ? [{ maCauHoi: 'CH_OWNED', soLanDung: 0 }] : [];
    }
    if (sql.includes('FROM "DeThi" dt')) {
      return Number(params[1]) === 2 ? [{ maDe: 'DE_OWNED', soBaiCham: 1 }] : [];
    }
    if (sql.includes('FROM "SinhVien" sv')) {
      return [{ mssv: 'SV_OWNED', hoTen: 'Sinh viên của lớp', diemSo: 8, diemChu: 'B' }];
    }
    return [];
  });
  db.get.mockImplementation(async (sql, params = []) => {
    if (sql.includes('FROM "Lop"')) {
      return { maLop: params[0], tenLop: 'Lớp được phân công' };
    }
    if (sql.includes('FROM "DeThi" dt')) {
      const [maDe, , accountId] = params;
      return maDe === 'DE_OWNED' && Number(accountId) === 2
        ? { maDe, maLop: 'LOP_OWNED', accountId: 2, soBaiCham: 1 }
        : null;
    }
    if (sql.includes('FROM "DeThi_Lop"')) {
      return { maLop: params[1] };
    }
    return null;
  });
});

describe('Cách ly câu hỏi, đề thi và kết quả theo tài khoản', () => {
  test('PQ03 - Giảng viên chỉ truy vấn được dữ liệu thuộc tài khoản hoặc lớp được phân công', async () => {
    const questions = await request(questionApp).get('/api/cau-hoi');
    expect(questions.status).toBe(200);
    expect(questions.body.data.map((row) => row.maCauHoi)).toEqual(['CH_OWNED']);
    expect(db.query.mock.calls[0][0]).toContain('ch."accountId" = ?');
    expect(db.query.mock.calls[0][1]).toEqual([1, 2]);

    const exams = await request(examApp).get('/api/de-thi?tuKhoa=DE_OWNED');
    expect(exams.status).toBe(200);
    expect(exams.body.data.map((row) => row.maDe)).toEqual(['DE_OWNED']);
    const examListQuery = db.query.mock.calls.find(([sql]) => sql.includes('FROM "DeThi" dt'));
    expect(examListQuery[0]).toContain('dt."accountId" = ?');
    expect(examListQuery[1]).toEqual([1, 2, '%DE_OWNED%', '%DE_OWNED%', '%DE_OWNED%']);

    const foreignExam = await request(examApp).get('/api/de-thi/DE_FOREIGN');
    expect(foreignExam.status).toBe(404);
    const foreignExamLookup = db.get.mock.calls.find(([sql, params]) => sql.includes('FROM "DeThi" dt') && params[0] === 'DE_FOREIGN');
    expect(foreignExamLookup[0]).toContain('dt."accountId" = ?');
    expect(foreignExamLookup[1]).toEqual(['DE_FOREIGN', 1, 2]);

    const grades = await request(gradingApp).get('/api/cham-thi/sinh-vien-lop?maDe=DE_OWNED&maLop=LOP_OWNED');
    expect(grades.status).toBe(200);
    expect(grades.body.data.sinhViens).toEqual(expect.arrayContaining([expect.objectContaining({ mssv: 'SV_OWNED', diemSo: 8 })]));
    const ownedExamLookup = db.get.mock.calls.find(([sql, params]) => sql.includes('FROM "DeThi" dt') && params[0] === 'DE_OWNED');
    expect(ownedExamLookup[0]).toContain('dt."accountId" = ?');
    expect(ownedExamLookup[1]).toEqual(['DE_OWNED', 1, 2]);

    const foreignGrades = await request(gradingApp).get('/api/cham-thi/sinh-vien-lop?maDe=DE_FOREIGN&maLop=LOP_OWNED');
    expect(foreignGrades.status).toBe(404);
  });
});
