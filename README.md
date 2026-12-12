# EduExam - Hệ thống Quản lý Ra đề & Chấm thi Giảng viên

Đồ án môn học: **Nhập môn Công nghệ Phần mềm (SE104.R13)**  
Khoa Kỹ thuật Phần mềm, Trường Đại học Công nghệ Thông tin - ĐHQG-HCM  
Giảng viên hướng dẫn: **TS. Nguyễn Thị Thu Hương**

---

## 1. Giới thiệu

EduExam là hệ thống web hỗ trợ giảng viên trong công tác quản lý khảo thí nội bộ bộ môn, bao gồm việc quản lý ngân hàng câu hỏi, biên soạn đề thi chuẩn hóa, ghi nhận kết quả chấm thi theo lớp học và tổng hợp báo cáo khảo thí định kỳ.

Hệ thống được thiết kế theo mô hình kiến trúc 3 lớp (3-tier architecture), đáp ứng đầy đủ các yêu cầu nghiệp vụ và quy định ràng buộc được đặc tả trong Báo cáo Đồ án Stage 1 của Nhóm 30.

## 2. Thông tin nhóm thực hiện

**Lớp sinh hoạt:** SE104.R13 · **Nhóm:** 30

<table>
  <tr>
    <td align="center" width="33%"><a href="https://github.com/tapu25z"><img src="https://avatars.githubusercontent.com/u/214850928?v=4" width="112" height="112" alt="GitHub avatar của Bùi Huỳnh Tây"></a><br><strong>Bùi Huỳnh Tây</strong><br><a href="https://github.com/tapu25z"><code>@tapu25z</code></a><br><sub>Thành viên nhóm 30</sub></td>
    <td align="center" width="33%"><a href="https://github.com/PhamThinh-Zoro"><img src="https://avatars.githubusercontent.com/u/218640229?v=4" width="112" height="112" alt="GitHub avatar của Phạm Ngọc Phú Thịnh"></a><br><strong>Phạm Ngọc Phú Thịnh</strong><br><a href="https://github.com/PhamThinh-Zoro"><code>@PhamThinh-Zoro</code></a><br><sub>Thành viên nhóm 30</sub></td>
    <td align="center" width="33%"><a href="https://github.com/lqhuyyyy"><img src="https://avatars.githubusercontent.com/u/192407737?v=4" width="112" height="112" alt="GitHub avatar của Lê Quang Huy"></a><br><strong>Lê Quang Huy</strong><br><a href="https://github.com/lqhuyyyy"><code>@lqhuyyyy</code></a><br><sub>Thành viên nhóm 30</sub></td>
  </tr>
</table>

| Thành viên | MSSV | GitHub | Trường |
| :--- | :---: | :--- | :--- |
| **Bùi Huỳnh Tây** | 24521589 | [@tapu25z](https://github.com/tapu25z) | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |
| **Phạm Ngọc Phú Thịnh** | 24521703 | [@PhamThinh-Zoro](https://github.com/PhamThinh-Zoro) | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |
| **Lê Quang Huy** | 24520669 | [@lqhuyyyy](https://github.com/lqhuyyyy) | Trường Đại học Công nghệ Thông tin – ĐHQG-HCM |

## 3. Công nghệ sử dụng

**Frontend**

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![Font Awesome](https://img.shields.io/badge/Font_Awesome-528DD7?style=for-the-badge&logo=fontawesome&logoColor=white)

**Backend**

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)

**Cơ sở dữ liệu & kiến trúc**

![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![3-Tier Architecture](https://img.shields.io/badge/Architecture-3--Tier-6C757D?style=for-the-badge)

## 4. Hướng dẫn cài đặt và khởi chạy

### Yêu cầu môi trường
* Node.js (phiên bản 16.x trở lên)
* npm (đi kèm với Node.js)

### Các bước thực hiện

1. Clone repository về máy:
```bash
git clone https://github.com/tapu25z/SE104-EduExam.git
cd SE104-EduExam
```

2. Cài đặt các gói phụ thuộc:
```bash
npm install
```

3. Khởi động server:
```bash
npm start
```

4. Truy cập hệ thống trên trình duyệt:
```
http://localhost:3000
```

> **Lưu ý:** Khi khởi động lần đầu, hệ thống sẽ tự động khởi tạo cơ sở dữ liệu SQLite (`database/database.sqlite`) và nạp sẵn bộ dữ liệu mẫu phục vụ kiểm thử.

## 5. Danh mục chức năng và Ràng buộc nghiệp vụ

### 5.1. Bảng đối chiếu Use Case và Biểu mẫu

| STT | Use Case | Biểu mẫu | Quy định | Mô tả xử lý | Module phụ trách |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 1 | **UC01: Soạn câu hỏi** | BM1 | QĐ1 | Quản lý ngân hàng câu hỏi theo môn học và độ khó. Bảo toàn câu hỏi đã thuộc đề thi. | `routes/cauHoi.js` |
| 2 | **UC02: Soạn đề thi** | BM2 | QĐ2 | Lập đề thi chuẩn hóa, giới hạn 1–5 câu cùng môn, thời lượng 30–180 phút. Bảo toàn đề đã có bài chấm. | `routes/deThi.js` |
| 3 | **UC03: Ghi nhận chấm thi** | BM3 | QĐ3 | Nhập điểm theo lớp, kiểm tra bước điểm 0.5, tự động quy đổi thang điểm chữ A–F. | `routes/chamThi.js` |
| 4 | **UC04: Tra cứu đề thi** | BM4 | - | Tra cứu đa tiêu chí, xem trước và in đề thi theo biểu mẫu chuẩn kết thúc học phần. | `routes/deThi.js` |
| 5 | **UC05: Lập báo cáo năm** | BM5 | - | Tổng hợp số lượng đề thi và bài chấm theo môn, tính tỷ lệ theo công thức (1.1) và (1.2). | `routes/baoCao.js` |

### 5.2. Chi tiết các quy định nghiệp vụ cốt lõi

* **Quy định 1 (QĐ1 - Bảo toàn câu hỏi):**
  * Quản lý 4 môn học: `IT001`, `IT002`, `IT003`, `SE104`.
  * 4 mức độ khó: Dễ, Trung Bình, Phức Tạp, Khó.
  * Giảng viên chỉ được phép sửa hoặc xóa câu hỏi khi câu hỏi **chưa thuộc bất kỳ đề thi nào**. Câu hỏi đã được đưa vào đề thi sẽ bị khóa nhằm đảm bảo tính toàn vẹn của đề thi.

* **Quy định 2 (QĐ2 - Cấu trúc đề thi & Bảo toàn kết quả chấm):**
  * Mỗi đề thi có từ 1 đến 5 câu hỏi.
  * Tất cả các câu hỏi trong đề phải thuộc cùng môn thi với đề.
  * Thời lượng làm bài từ 30 đến 180 phút.
  * Giảng viên chỉ được phép sửa hoặc xóa đề thi khi đề **chưa có kết quả chấm**. Khi đề đã có bài thi được ghi nhận điểm, hệ thống khóa thao tác sửa/xóa để bảo toàn kết quả thi của sinh viên.

* **Quy định 3 (QĐ3 - Thang điểm và Quy đổi điểm chữ):**
  * Điểm số nhập vào từ 0.0 đến 10.0 và phải là **bội số của 0.5**.
  * Hệ thống tự động quy đổi điểm số sang điểm chữ:
    * 9.0 – 10.0: **A**
    * 8.0 – 8.5: **B**
    * 7.0 – 7.5: **C**
    * 6.0 – 6.5: **D**
    * 5.0 – 5.5: **E**
    * < 5.0: **F**

## 6. Cấu trúc thư mục dự án

```text
SE104-EduExam/
├── database/               # Cấu hình CSDL và dữ liệu mẫu
│   ├── database.sqlite     # File CSDL SQLite cục bộ
│   ├── db.js               # Wrapper truy vấn SQLite (Promise-based)
│   ├── schema.sql          # DDL định nghĩa 7 bảng quan hệ (ERD)
│   └── seedData.js         # Script khởi tạo dữ liệu mẫu
├── public/                 # Giao diện người dùng (Client-side)
│   ├── assets/             # Hình ảnh minh họa, logo UIT, sơ đồ hệ thống
│   ├── css/                # Stylesheet và giao diện Glassmorphism
│   ├── js/                 # Logic client theo từng phân hệ
│   │   ├── app.js          # Điều hướng tab, toast, modal
│   │   ├── uc01_cauHoi.js  # Phân hệ Quản lý câu hỏi
│   │   ├── uc02_deThi.js   # Phân hệ Quản lý đề thi
│   │   ├── uc03_chamThi.js # Phân hệ Chấm thi & Sổ điểm
│   │   ├── uc04_traCuu.js  # Phân hệ Tra cứu & In đề thi
│   │   └── uc05_baoCao.js  # Phân hệ Báo cáo thống kê
│   └── index.html          # Trang chủ ứng dụng (Single Page Application)
├── routes/                 # API Controllers (Server-side)
│   ├── baoCao.js           # API báo cáo thống kê
│   ├── cauHoi.js           # API câu hỏi và kiểm tra ràng buộc QĐ1
│   ├── chamThi.js          # API chấm thi và kiểm tra ràng buộc QĐ3
│   ├── deThi.js            # API đề thi và kiểm tra ràng buộc QĐ2
│   └── metadata.js         # API danh mục môn học, lớp, sinh viên
├── Đồ án/                 # Tài liệu Báo cáo Stage 1 và file đặc tả
├── package.json            # Khai báo dependencies dự án
├── server.js               # Khởi tạo Express server
└── README.md               # Tài liệu hướng dẫn dự án
```

## 7. Bản quyền & Mục đích sử dụng

Dự án được xây dựng phục vụ mục đích học tập và báo cáo đồ án môn học Nhập môn Công nghệ Phần mềm tại Trường Đại học Công nghệ Thông tin - ĐHQG-HCM.
