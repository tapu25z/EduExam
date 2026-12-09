const express = require('express');
const cors = require('cors');
const path = require('path');
const { seedDatabase } = require('./database/seedData');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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

// Khởi tạo và nạp dữ liệu mẫu khi khởi động server
const dbReady = seedDatabase(false)
  .then(() => {
    console.log('📦 Cơ sở dữ liệu SQLite đã sẵn sàng hoạt động.');
  })
  .catch((err) => {
    console.error('❌ Lỗi khởi tạo cơ sở dữ liệu:', err);
  });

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

// Bất kỳ route nào không phải API thì trả về trang chủ Single Page App
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  dbReady.then(() => {
    app.listen(PORT, () => {
      console.log('================================================================');
      console.log('🚀 EduExam — Nền tảng Quản lý Khảo thí & Chấm thi Trực tuyến');
      console.log(`🌐 Máy chủ đang hoạt động tại: http://localhost:${PORT}`);
      console.log('================================================================');
    });
  });
}

module.exports = { app, dbReady };
