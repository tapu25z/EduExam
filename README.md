# EduExam - Quản lý đề thi & kết quả chấm thi

Ứng dụng web hỗ trợ giảng viên và đơn vị đào tạo tổ chức, theo dõi hoạt động khảo thí trên một hệ thống.

Đồ án môn học Nhập môn Công nghệ Phần mềm<br>
Trường Đại học Công nghệ Thông tin – ĐHQG-HCM<br>
Giảng viên hướng dẫn: **TS. Nguyễn Thị Thu Hương**

### Công nghệ sử dụng

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

---

## Giới thiệu

EduExam giúp giảng viên quản lý ngân hàng câu hỏi, biên soạn đề thi và ghi nhận kết quả chấm theo lớp. Hệ thống còn hỗ trợ tra cứu, xem trước và in đề thi, cùng các báo cáo tổng hợp để theo dõi hoạt động khảo thí.

Ứng dụng được tổ chức theo tài khoản và vai trò. Giảng viên thực hiện công việc chuyên môn; quản lý tổ chức có thể quản lý môn học, lớp học và phân công giảng viên; quản trị viên quản lý các tổ chức và tài khoản trên hệ thống.

<h2 align="center">Nhóm thực hiện</h2>

<p align="center"><strong>Lớp:</strong> SE104.R13 &nbsp;·&nbsp; <strong>Nhóm:</strong> 30</p>

| <a href="https://github.com/tapu25z"><img src="https://avatars.githubusercontent.com/u/214850928?v=4" width="112" height="112" alt="GitHub avatar của Bùi Huỳnh Tây"></a><br><strong>Bùi Huỳnh<br>Tây</strong><br><a href="https://github.com/tapu25z">@tapu25z</a> | <a href="https://github.com/PhamThinh-Zoro"><img src="https://avatars.githubusercontent.com/u/218640229?v=4" width="112" height="112" alt="GitHub avatar của Phạm Ngọc Phú Thịnh"></a><br><strong>Phạm Ngọc<br>Phú Thịnh</strong><br><a href="https://github.com/PhamThinh-Zoro">@PhamThinh-Zoro</a> | <a href="https://github.com/lqhuyyyy"><img src="https://avatars.githubusercontent.com/u/192407737?v=4" width="112" height="112" alt="GitHub avatar của Lê Quang Huy"></a><br><strong>Lê Quang<br>Huy</strong><br><a href="https://github.com/lqhuyyyy">@lqhuyyyy</a> |
| :---: | :---: | :---: |

| Thành viên | MSSV | Trường |
| :---: | :---: | :---: |
| **Bùi Huỳnh Tây** | 24521589 | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |
| **Phạm Ngọc Phú Thịnh** | 24521703 | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |
| **Lê Quang Huy** | 24520669 | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |

## Cài đặt và chạy ứng dụng

### Yêu cầu môi trường

- Node.js và npm.
- Git để clone mã nguồn.

### Các bước khởi chạy

1. Clone repository và vào thư mục dự án:

```bash
git clone https://github.com/tapu25z/EduExam.git
cd EduExam
```

2. Cài đặt các thư viện cần thiết:

```bash
npm install
```

3. Khởi động ứng dụng:

```bash
npm start
```

Sau khi máy chủ khởi động, mở [http://localhost:3000](http://localhost:3000) trên trình duyệt. Lần chạy đầu tiên, EduExam sẽ khởi tạo cơ sở dữ liệu SQLite và nạp dữ liệu mẫu.

## Chức năng chính

### Câu hỏi và đề thi

Giảng viên có thể tạo, cập nhật và tìm kiếm câu hỏi trong ngân hàng câu hỏi, sau đó sử dụng câu hỏi để biên soạn và quản lý đề thi.

### Chấm thi và tra cứu

Hệ thống hỗ trợ ghi nhận kết quả chấm theo lớp, xem lại điểm đã nhập, tra cứu đề thi, xem trước nội dung và in đề.

### Quản lý lớp và tổ chức

Quản lý tổ chức có thể thiết lập môn học, lớp học, danh sách sinh viên và phân công giảng viên phụ trách. Quản trị viên có khu vực quản lý tổ chức và tài khoản.

### Báo cáo

Các trang báo cáo tổng hợp số liệu khảo thí để giảng viên và quản lý theo dõi tình hình đề thi, bài chấm theo năm học.

## Cấu trúc dự án

```text
EduExam/
├── database/             # Kết nối, lược đồ, dữ liệu mẫu và SQLite
│   ├── db.js
│   ├── schema.sql
│   └── seedData.js
├── public/               # Giao diện và tài nguyên trình duyệt
│   ├── assets/
│   ├── css/
│   ├── js/                # Logic câu hỏi, đề thi, chấm thi, báo cáo...
│   ├── home.html
│   ├── index.html         # Không gian làm việc chính
│   ├── login.html
│   └── profile.html
├── routes/                # Các API của ứng dụng
├── middleware_auth.js     # Đăng nhập, xác thực và phân quyền
├── server.js              # Khởi tạo Express và phục vụ ứng dụng
├── package.json           # Lệnh chạy và thư viện phụ thuộc
└── README.md
```
