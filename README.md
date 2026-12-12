<div align="center">

# EduExam

**Hệ thống quản lý đề thi và kết quả chấm thi**

Ứng dụng web hỗ trợ giảng viên và đơn vị đào tạo tổ chức, vận hành và theo dõi hoạt động khảo thí tập trung trên một nền tảng.

---

**Đồ án môn học:** Nhập môn Công nghệ Phần mềm (`SE104.R13`) · **Nhóm:** 30  
**Đơn vị:** Trường Đại học Công nghệ Thông tin – ĐHQG-HCM  
**Giảng viên hướng dẫn:** TS. Nguyễn Thị Thu Hương

<br>

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

<br>

[Giới thiệu](#giới-thiệu) · [Chức năng chính](#chức-năng-chính) · [Cài đặt & Khởi chạy](#cài-đặt-và-chạy-ứng-dụng) · [Cấu trúc dự án](#cấu-trúc-dự-án) · [Nhóm thực hiện](#nhóm-thực-hiện)

</div>

---

## Giới thiệu

**EduExam** hỗ trợ giảng viên quản lý ngân hàng câu hỏi, biên soạn đề thi và ghi nhận kết quả chấm thi theo từng lớp học. Hệ thống tích hợp sẵn các công cụ tra cứu, xem trước, in ấn đề thi và thống kê báo cáo tổng hợp phục vụ công tác khảo thí.

Ứng dụng phân tách rõ ràng theo tài khoản và vai trò:
- **Giảng viên:** Thực hiện các nghiệp vụ chuyên môn về câu hỏi, đề thi và chấm điểm.
- **Quản lý tổ chức:** Thiết lập môn học, lớp học, danh sách sinh viên và phân công giảng viên.
- **Quản trị viên:** Quản lý các tổ chức và hệ thống tài khoản.

---

## Chức năng chính

| Phân hệ | Mô tả chi tiết |
| :--- | :--- |
| **Câu hỏi & Đề thi** | Tạo, cập nhật, tìm kiếm câu hỏi trong ngân hàng câu hỏi; biên soạn và quản lý đề thi trực tiếp từ ngân hàng. |
| **Chấm thi & Tra cứu** | Ghi nhận kết quả chấm theo lớp, xem lại bảng điểm đã nhập, tra cứu đề thi, xem trước nội dung và in đề. |
| **Lớp học & Tổ chức** | Thiết lập môn học, lớp học, danh sách sinh viên, phân công giảng viên phụ trách và quản trị tài khoản hệ thống. |
| **Báo cáo & Thống kê** | Tổng hợp số liệu khảo thí trực quan giúp giảng viên và quản lý theo dõi tình hình đề thi, bài chấm theo năm học. |

---

## Cài đặt và chạy ứng dụng

### Yêu cầu môi trường
- [Node.js](https://nodejs.org/) và `npm`
- [Git](https://git-scm.com/)

### Các bước khởi chạy

**1. Clone mã nguồn và di chuyển vào thư mục dự án**
```bash
git clone [https://github.com/tapu25z/EduExam.git](https://github.com/tapu25z/EduExam.git)
cd EduExam
