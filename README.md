# EduExam

### Hệ thống quản lý khảo thí và chấm thi

Đồ án môn học Nhập môn Công nghệ Phần mềm<br>
Trường Đại học Công nghệ Thông tin – ĐHQG-HCM<br>
Giảng viên hướng dẫn: **TS. Nguyễn Thị Thu Hương**

**Công nghệ sử dụng**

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

EduExam là ứng dụng web hỗ trợ giảng viên và đơn vị đào tạo quản lý hoạt động khảo thí. Người dùng có thể quản lý câu hỏi, tạo đề thi, ghi nhận kết quả chấm, tra cứu đề thi và xem báo cáo trên cùng một hệ thống.

## Nhóm thực hiện

**Lớp:** SE104.R13 · **Nhóm:** 30

| <a href="https://github.com/tapu25z"><img src="https://avatars.githubusercontent.com/u/214850928?v=4" width="112" height="112" alt="GitHub avatar của Bùi Huỳnh Tây"></a><br><strong>Bùi Huỳnh<br>Tây</strong><br><a href="https://github.com/tapu25z">@tapu25z</a> | <a href="https://github.com/PhamThinh-Zoro"><img src="https://avatars.githubusercontent.com/u/218640229?v=4" width="112" height="112" alt="GitHub avatar của Phạm Ngọc Phú Thịnh"></a><br><strong>Phạm Ngọc<br>Phú Thịnh</strong><br><a href="https://github.com/PhamThinh-Zoro">@PhamThinh-Zoro</a> | <a href="https://github.com/lqhuyyyy"><img src="https://avatars.githubusercontent.com/u/192407737?v=4" width="112" height="112" alt="GitHub avatar của Lê Quang Huy"></a><br><strong>Lê Quang<br>Huy</strong><br><a href="https://github.com/lqhuyyyy">@lqhuyyyy</a> |
| :---: | :---: | :---: |

| Thành viên | MSSV | Trường |
| :--- | :---: | :--- |
| **Bùi Huỳnh Tây** | 24521589 | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |
| **Phạm Ngọc Phú Thịnh** | 24521703 | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |
| **Lê Quang Huy** | 24520669 | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |

## Cài đặt và chạy

### Yêu cầu

- Node.js
- npm

### Khởi chạy

```bash
git clone https://github.com/tapu25z/EduExam.git
cd EduExam
npm install
npm start
```

Mở [http://localhost:3000](http://localhost:3000) để sử dụng ứng dụng. Máy chủ sẽ khởi tạo cơ sở dữ liệu SQLite và dữ liệu mẫu khi chạy lần đầu.

## Chức năng chính

- Quản lý ngân hàng câu hỏi và tạo đề thi.
- Ghi nhận, xem và tra cứu kết quả chấm thi.
- Tra cứu, xem trước và in đề thi.
- Quản lý môn học, lớp học, tổ chức và tài khoản theo vai trò.
- Xem báo cáo, thống kê hoạt động khảo thí.

## Cấu trúc dự án

```text
EduExam/
├── database/          # Kết nối, lược đồ và dữ liệu mẫu SQLite
├── public/            # Giao diện web, tài nguyên và JavaScript
│   ├── assets/
│   ├── css/
│   ├── js/
│   ├── home.html
│   ├── index.html
│   ├── login.html
│   └── profile.html
├── routes/            # API cho câu hỏi, đề thi, chấm thi, lớp, tổ chức...
├── middleware_auth.js # Xác thực và phân quyền
├── server.js          # Khởi tạo Express server
├── package.json
└── README.md
```
