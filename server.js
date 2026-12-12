require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { get } = require('./database/db');
const { seedDatabase } = require('./database/seedData');

const app = express();
const PORT = process.env.PORT || 3000;

// Tin cậy reverse proxy của Render để rate-limit nhận đúng IP người dùng
app.set('trust proxy', 1);

// Middlewares bảo mật & parse body (1mb hỗ trợ upload avatarData base64 ở /profile)
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Rate limiter cho các endpoint xác thực nhạy cảm
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Bạn đã gửi quá nhiều yêu cầu đăng nhập/đăng ký. Vui lòng thử lại sau ít phút.'
  }
});

// Route kiểm tra sức khỏe cho Render Health Check
app.get('/health', async (_req, res) => {
  try {
    await get('SELECT 1 AS ok');
    res.status(200).json({ status: 'ok', database: 'postgresql', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'disconnected', message: err.message });
  }
});

// Trang Điều khoản sử dụng & Chính sách bảo mật nội bộ (thay thế link localhost cũ)
const renderLegalPage = (title, sections) => `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} • EduExam</title>
  <style>
    body { margin: 0; font-family: 'Inter', system-ui, -apple-system, sans-serif; background: #f8f7f5; color: #1e293b; line-height: 1.65; }
    .wrap { max-width: 760px; margin: 40px auto; padding: 32px; background: #fff; border: 1px solid #e7e4dc; border-radius: 20px; box-shadow: 0 8px 28px rgba(15, 23, 42, 0.05); }
    h1 { margin: 0 0 8px; font-size: 24px; color: #0f172a; }
    .sub { color: #64748b; font-size: 13px; margin-bottom: 24px; }
    h2 { font-size: 16px; color: #805400; margin: 20px 0 8px; }
    p { margin: 0 0 12px; font-size: 14px; color: #334155; }
    a.back { display: inline-block; margin-top: 20px; padding: 10px 16px; background: #805400; color: #fff; text-decoration: none; border-radius: 10px; font-size: 13px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>${title}</h1>
    <div class="sub">Hệ thống Quản lý Khảo thí &amp; Chấm thi EduExam (Đồ án SE104 - UIT)</div>
    ${sections.map((s) => `<h2>${s.heading}</h2><p>${s.body}</p>`).join('')}
    <a class="back" href="/login">← Quay lại trang đăng nhập</a>
  </div>
</body>
</html>`;

app.get('/terms', (_req, res) => {
  res.type('html').send(
    renderLegalPage('Điều khoản sử dụng', [
      {
        heading: '1. Phạm vi sử dụng',
        body: 'EduExam phục vụ quản lý ngân hàng câu hỏi, biên soạn đề thi, chấm điểm và tổng hợp báo cáo khảo thí trong phạm vi tổ chức giáo dục đã đăng ký.'
      },
      {
        heading: '2. Trách nhiệm tài khoản & phân quyền',
        body: 'Người dùng tự chịu trách nhiệm bảo mật thông tin đăng nhập và chỉ thao tác trong đúng vai trò được cấp (Quản trị viên, Quản lý tổ chức, Giảng viên).'
      },
      {
        heading: '3. Bảo toàn dữ liệu khảo thí',
        body: 'Hệ thống áp dụng các quy định bảo toàn dữ liệu (khóa sửa/xóa câu hỏi đã thuộc đề thi, khóa đề thi đã có kết quả chấm và khóa xóa lớp/sinh viên đã có điểm).'
      }
    ])
  );
});

app.get('/privacy', (_req, res) => {
  res.type('html').send(
    renderLegalPage('Chính sách bảo mật', [
      {
        heading: '1. Dữ liệu lưu trữ',
        body: 'EduExam lưu trữ thông tin tài khoản, hồ sơ cá nhân, dữ liệu tổ chức, câu hỏi, đề thi và điểm số sinh viên trên cơ sở dữ liệu PostgreSQL có kết nối mã hóa SSL.'
      },
      {
        heading: '2. Bảo mật mật khẩu & phiên đăng nhập',
        body: 'Mật khẩu người dùng được băm an toàn bằng thuật toán scrypt kèm salt ngẫu nhiên. Phiên đăng nhập có thời hạn và tự động thu hồi khi khóa tài khoản hoặc đổi mật khẩu.'
      },
      {
        heading: '3. Cách ly dữ liệu đa tổ chức',
        body: 'Dữ liệu môn học, lớp học, câu hỏi, đề thi và bảng điểm của mỗi tổ chức được tách biệt theo mã tổ chức và chỉ thành viên đã được phê duyệt mới được truy cập.'
      }
    ])
  );
});

// Route Trang chủ (Landing page EduExam)
app.get(['/', '/home', '/home.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'home.html'));
});

// Route Màn hình Đăng nhập riêng biệt
app.get(['/login', '/login.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Route Cổng ứng dụng khảo thí (Management App)
app.get(['/app', '/app.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Trang cài đặt hồ sơ cá nhân
app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'profile.html'));
});

// Phục vụ tệp tĩnh giao diện người dùng (Frontend)
app.use(express.static(path.join(__dirname, 'public')));

// Đăng ký các Route API
const cauHoiRouter = require('./routes/cauHoi');
const deThiRouter = require('./routes/deThi');
const { router: chamThiRouter } = require('./routes/chamThi');
const baoCaoRouter = require('./routes/baoCao');
const metadataRouter = require('./routes/metadata');
const lopRouter = require('./routes/lop');
const toChucRouter = require('./routes/toChuc');
const monHocRouter = require('./routes/monHoc');
const adminRouter = require('./routes/admin');
const { router: authRouter, accountsRouter, requireAuth } = require('./middleware_auth');

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRouter);
app.use('/api/accounts', accountsRouter);
app.use('/api', requireAuth);

app.use('/api/admin', adminRouter);         // Quản trị hệ thống (chỉ Admin)
app.use('/api/to-chuc', toChucRouter);      // Tạo / gia nhập / quản lý tổ chức & thành viên
app.use('/api/mon-hoc', monHocRouter);      // Danh mục môn học riêng của từng tổ chức
app.use('/api/cau-hoi', cauHoiRouter);      // UC01: Soạn câu hỏi & QĐ1 (Giảng viên)
app.use('/api/de-thi', deThiRouter);        // UC02 & UC04: Đề thi (GV tạo/sửa/xóa, Quản lý giám sát)
app.use('/api/cham-thi', chamThiRouter);    // UC03: Chấm thi & QĐ3 (GV chấm các lớp được phân công, Quản lý xem điểm)
app.use('/api/bao-cao', baoCaoRouter);      // UC05: Báo cáo năm (GV cá nhân, Quản lý toàn tổ chức)
app.use('/api/metadata', metadataRouter);   // Danh mục & Dashboard theo vai trò
app.use('/api/lop', lopRouter);             // UC07: Lớp & Sinh viên theo QĐ5 (Quản lý CRUD + phân công nhiều GV, GV chỉ xem)

// Xử lý lỗi chung cho API
app.use((err, req, res, next) => {
  if (req.path.startsWith('/api/')) {
    console.error('❌ Lỗi API:', err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Đã xảy ra lỗi máy chủ.'
    });
  }
  next(err);
});

// Bất kỳ route nào không phải API thì trả về trang chủ Single Page App
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Khởi tạo và nạp dữ liệu mẫu khi khởi động server
const dbReady = seedDatabase(false)
  .then(() => {
    console.log('📦 Cơ sở dữ liệu PostgreSQL đã sẵn sàng hoạt động.');
  })
  .catch((err) => {
    console.error('❌ Lỗi khởi tạo cơ sở dữ liệu PostgreSQL:', err);
    throw err;
  });

if (require.main === module) {
  dbReady
    .then(() => {
      app.listen(PORT, () => {
        console.log('================================================================');
        console.log('🚀 EduExam — Nền tảng Quản lý Khảo thí & Chấm thi Trực tuyến');
        console.log(`🌐 Máy chủ đang hoạt động tại: http://localhost:${PORT}`);
        console.log('================================================================');
      });
    })
    .catch(() => {
      process.exit(1);
    });
}

module.exports = { app, dbReady };
