/**
 * Controller cho UC04: Tra cứu đề thi (BM4) & Giám sát đề thi / điểm thi (Quản lý)
 */

class UC04Controller {
  constructor() {
    this.ketQua = [];
    this.activeScoresExam = null;
  }

  escape(v = '') {
    const d = document.createElement('div');
    d.textContent = v;
    return d.innerHTML;
  }

  async khoiTao() {
    await this.taiDanhSachNamHoc();
    this.traCuu();
  }

  async taiDanhSachNamHoc() {
    const sel = document.getElementById('tc-namhoc');
    if (!sel) return;

    try {
      const res = await fetch('/api/bao-cao/danh-sach-nam');
      const data = await res.json();
      if (data.success) {
        sel.innerHTML = '<option value="">Tất cả năm học</option>';
        data.data.forEach((nam) => {
          const opt = document.createElement('option');
          opt.value = nam;
          opt.textContent = nam;
          sel.appendChild(opt);
        });
      }
    } catch (err) {
      console.warn('Lỗi tải năm học:', err);
    }
  }

  async traCuu() {
    const tuKhoa = document.getElementById('tc-keyword')?.value || '';
    const maMon = document.getElementById('tc-mon')?.value || '';
    const namHoc = document.getElementById('tc-namhoc')?.value || '';
    const hocKy = document.getElementById('tc-hocky')?.value || '';
    const giangVienId = document.getElementById('tc-giangvien')?.value || '';

    const params = new URLSearchParams();
    if (tuKhoa) params.append('tuKhoa', tuKhoa);
    if (maMon) params.append('maMon', maMon);
    if (namHoc) params.append('namHoc', namHoc);
    if (hocKy) params.append('hocKy', hocKy);
    if (giangVienId) params.append('giangVienId', giangVienId);

    const tbody = document.getElementById('tc-table-body');
    if (!tbody) return;

    const isManager = window.app.user?.vaiTro === 'quanly';
    const colSpan = isManager ? 9 : 8;
    tbody.innerHTML = `<tr><td colspan="${colSpan}" class="py-8 text-center text-slate-400">Đang tìm kiếm đề thi...</td></tr>`;

    try {
      const res = await fetch(`/api/de-thi?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        this.ketQua = data.data;
        this.renderTable();
      } else {
        window.app.toast(data.message, 'error');
      }
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="${colSpan}" class="py-4 text-center text-red-500">Lỗi: ${err.message}</td></tr>`;
    }
  }

  renderTable() {
    const thead = document.getElementById('tc-table-head');
    const tbody = document.getElementById('tc-table-body');
    const countEl = document.getElementById('tc-result-count');
    if (!tbody) return;

    const isManager = window.app.user?.vaiTro === 'quanly';
    const colSpan = isManager ? 9 : 8;

    if (thead) {
      thead.innerHTML = `
        <tr class="bg-slate-100/75 border-b border-slate-200 text-slate-600 font-semibold uppercase">
          <th class="py-3 px-4 text-center">STT</th>
          <th class="py-3 px-4">Mã đề</th>
          <th class="py-3 px-4">Môn thi</th>
          ${isManager ? '<th class="py-3 px-4">Giảng viên</th>' : ''}
          <th class="py-3 px-4 text-center">Thời lượng</th>
          <th class="py-3 px-4 text-center">Ngày thi</th>
          <th class="py-3 px-4 text-center">Số câu</th>
          <th class="py-3 px-4 text-center">Trạng thái</th>
          <th class="py-3 px-4 text-center">Thao tác</th>
        </tr>
      `;
    }

    if (this.ketQua.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="${colSpan}" class="py-12 text-center text-slate-400">
            <div class="w-32 h-24 mx-auto mb-2 opacity-80">
              <img src="assets/illustrations/empty-state.svg" alt="Empty" class="w-full h-full object-contain">
            </div>
            <p class="text-xs text-slate-500 font-medium">Không tìm thấy đề thi nào phù hợp với các tiêu chí tìm kiếm.</p>
          </td>
        </tr>
      `;
      if (countEl) countEl.textContent = 'Tìm thấy: 0 đề thi';
      return;
    }

    if (countEl) countEl.textContent = `Tìm thấy: ${this.ketQua.length} đề thi`;

    tbody.innerHTML = this.ketQua
      .map((dt, idx) => {
        const gradedBadge =
          dt.soBaiCham > 0
            ? `<span class="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold text-[10px] border border-emerald-200">
                 ${dt.soBaiCham} bài đã chấm
               </span>`
            : `<span class="bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full text-[10px]">
                 Chưa chấm
               </span>`;

        const actionBtn = isManager
          ? `<button onclick="window.uc04.xemDiemDe('${encodeURIComponent(dt.maDe)}')" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-lg text-xs font-bold transition border border-emerald-200 flex items-center space-x-1" title="Xem bảng điểm đã chấm">
               <i class="fa-solid fa-table-list text-[11px]"></i>
               <span>Xem điểm</span>
             </button>`
          : `<button onclick="window.uc04.chuyenSangChamThi('${this.escape(dt.maMon)}', '${this.escape(dt.maDe)}', '${this.escape(dt.maLop || '')}')" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-lg text-xs font-bold transition border border-emerald-200 flex items-center space-x-1" title="Nhập điểm cho đề này">
               <i class="fa-solid fa-square-check text-[11px]"></i>
               <span>Chấm</span>
             </button>`;

        return `
        <tr class="hover:bg-slate-50/75 transition">
          <td class="py-3 px-4 text-center font-mono text-slate-400">${idx + 1}</td>
          <td class="py-3 px-4 font-mono font-bold text-amber-700">${this.escape(dt.maDe)}</td>
          <td class="py-3 px-4">
            <span class="font-bold text-slate-800">${this.escape(dt.tenMon)}</span>
            <span class="text-[11px] text-slate-400 block">${this.escape(dt.maMon)} • ${this.escape(dt.hocKy)} • ${this.escape(dt.namHoc)}${dt.tenLop || dt.maLop ? ` • ${this.escape(dt.tenLop || dt.maLop)}` : ''}</span>
          </td>
          ${
            isManager
              ? `<td class="py-3 px-4"><span class="font-semibold text-slate-700">${this.escape(dt.tenGiangVien || '')}</span><span class="text-[10px] font-mono text-slate-400 block">${this.escape(dt.tenDangNhapGiangVien || '')}</span></td>`
              : ''
          }
          <td class="py-3 px-4 text-center font-mono font-semibold text-slate-700">${dt.thoiLuong} phút</td>
          <td class="py-3 px-4 text-center font-mono text-slate-600">${this.escape(dt.ngayThi)}</td>
          <td class="py-3 px-4 text-center font-bold text-slate-700">${dt.soCauHoi}/5 câu</td>
          <td class="py-3 px-4 text-center">${gradedBadge}</td>
          <td class="py-3 px-4 text-center">
            <div class="flex items-center justify-center space-x-2">
              <button onclick="window.uc04.xemChiTietDe('${encodeURIComponent(dt.maDe)}')" class="bg-amber-50 hover:bg-amber-100 text-amber-700 px-2.5 py-1 rounded-lg text-xs font-bold transition border border-amber-200 flex items-center space-x-1">
                <i class="fa-solid fa-eye text-[11px]"></i>
                <span>Xem đề</span>
              </button>
              ${actionBtn}
            </div>
          </td>
        </tr>
      `;
      })
      .join('');
  }

  resetFilter() {
    const k = document.getElementById('tc-keyword');
    const m = document.getElementById('tc-mon');
    const n = document.getElementById('tc-namhoc');
    const h = document.getElementById('tc-hocky');
    const g = document.getElementById('tc-giangvien');
    if (k) k.value = '';
    if (m) m.value = '';
    if (n) n.value = '';
    if (h) h.value = '';
    if (g) g.value = '';
    this.traCuu();
  }

  async xemChiTietDe(encodedMaDe) {
    const maDe = decodeURIComponent(encodedMaDe);
    try {
      const res = await fetch(`/api/de-thi/${encodeURIComponent(maDe)}`);
      const data = await res.json();
      if (!data.success) {
        window.app.toast(data.message, 'error');
        return;
      }

      const dt = data.data;
      const content = document.getElementById('preview-dethi-content');
      if (!content) return;

      const orgName = window.app.user?.toChuc?.tenToChuc || 'ĐƠN VỊ TỔ CHỨC KHẢO THÍ';

      const questionsHtml = dt.cauHois
        .map(
          (q, idx) => `
        <div class="mb-5 pb-4 border-b border-slate-200/60 last:border-0">
          <div class="flex items-center justify-between mb-1.5">
            <h5 class="font-bold text-slate-900 text-sm">Câu ${idx + 1} (${this.escape(q.doKho)}, ${Number(q.diemToiDa).toFixed(1)} điểm):</h5>
            <span class="text-xs text-slate-400 font-mono">${this.escape(q.maCauHoi)}</span>
          </div>
          <p class="text-slate-800 leading-relaxed text-sm whitespace-pre-line">${this.escape(q.noiDung)}</p>
        </div>
      `
        )
        .join('');

      const classesGradedHtml =
        dt.cacLopDaCham && dt.cacLopDaCham.length > 0
          ? dt.cacLopDaCham
              .map((l) => `<span class="bg-slate-100 px-2 py-0.5 rounded text-xs text-slate-700 font-sans border border-slate-200">${this.escape(l.tenLop)} (${l.soSinhVienCham} bài)</span>`)
              .join(' ')
          : '<span class="text-slate-400 text-xs italic font-sans">Chưa có lớp nào được chấm điểm</span>';

      content.innerHTML = `
        <div class="border-b-2 border-slate-900 pb-4 mb-6 text-center">
          <div class="flex justify-between items-start text-xs text-slate-600 mb-3 uppercase tracking-wider font-sans">
            <div class="text-left">
              <p class="font-bold text-slate-800">EDUEXAM · KHẢO THÍ</p>
              <p class="font-bold text-amber-900">${this.escape(orgName)}</p>
            </div>
            <div class="text-right">
              <p class="font-bold text-slate-800">ĐỀ THI KẾT THÚC HỌC PHẦN</p>
              <p class="font-mono text-slate-500">Mã đề: ${this.escape(dt.maDe)}</p>
            </div>
          </div>

          <h3 class="text-xl font-bold uppercase text-slate-900 tracking-wide mt-2">
            ĐỀ THI MÔN: ${this.escape(dt.tenMon)} (${this.escape(dt.maMon)})
          </h3>
          <p class="text-xs text-slate-600 font-sans mt-1">
            Học kỳ: ${this.escape(dt.hocKy)} • Năm học: ${this.escape(dt.namHoc)} • Lớp: ${this.escape(dt.tenLop || dt.maLop || '--')} • Thời lượng: <strong>${dt.thoiLuong} phút</strong> • Ngày thi: ${this.escape(dt.ngayThi)}
          </p>
          ${dt.tenGiangVien ? `<p class="text-[11px] text-slate-500 font-sans mt-0.5">Giảng viên ra đề: <strong>${this.escape(dt.tenGiangVien)}</strong></p>` : ''}
          <p class="text-[11px] text-slate-500 italic mt-1 font-sans">
            (Sinh viên không được sử dụng tài liệu trừ khi có thông báo riêng của đề thi)
          </p>
        </div>

        <div class="space-y-4 mb-8">
          ${questionsHtml}
        </div>

        <div class="text-center font-bold text-xs uppercase tracking-widest text-slate-400 my-6">
          --- HẾT ---
        </div>

        <div class="mt-8 pt-4 border-t border-slate-200 bg-slate-50 p-4 rounded-2xl no-print font-sans">
          <h6 class="text-xs font-bold text-slate-700 uppercase mb-2">Trạng thái chấm thi:</h6>
          <div class="flex flex-wrap items-center gap-2 mb-2">
            ${classesGradedHtml}
          </div>
          <p class="text-[11px] text-slate-500">
            Tổng cộng: <strong>${dt.soBaiCham} bài chấm</strong>. 
            ${
              dt.daCoKetQuaCham
                ? '<span class="text-amber-700 font-bold">Đề thi đã có kết quả chấm (Đã khóa chức năng sửa/xóa để bảo toàn kết quả thi).</span>'
                : '<span class="text-emerald-700 font-bold">Đề thi chưa có bài chấm (Có thể chỉnh sửa hoặc xóa bình thường).</span>'
            }
          </p>
        </div>
      `;

      document.getElementById('modal-preview-dethi').classList.remove('hidden');
    } catch (err) {
      window.app.toast('Lỗi xem đề thi: ' + err.message, 'error');
    }
  }

  closePreviewModal() {
    document.getElementById('modal-preview-dethi')?.classList.add('hidden');
  }

  async xemDiemDe(encodedMaDe) {
    const maDe = decodeURIComponent(encodedMaDe);
    try {
      const res = await fetch(`/api/de-thi/${encodeURIComponent(maDe)}`);
      const data = await res.json();
      if (!data.success) return window.app.toast(data.message, 'error');

      const dt = data.data;
      this.activeScoresExam = dt;
      document.getElementById('scores-exam-title').textContent = `Bảng điểm đề thi ${dt.maDe} · ${dt.tenMon}`;
      const classSummary = (dt.cacLop || []).map((lop) => `${lop.maLop} - ${lop.tenLop}`).join(', ') || dt.tenLop || dt.maLop || 'Chưa gán';
      document.getElementById('scores-exam-subtitle').textContent = `Giảng viên ra đề: ${dt.tenGiangVien || '--'} • ${dt.hocKy} (${dt.namHoc}) • Lớp: ${classSummary}`;

      const sel = document.getElementById('scores-class-select');
      const allLops = dt.cacLop?.length
        ? dt.cacLop
        : (window.app.lops || []).filter((lop) => !dt.maLop || lop.maLop === dt.maLop);
      const gradedIds = new Set((dt.cacLopDaCham || []).map((c) => c.maLop));

      sel.innerHTML = '';
      if (!allLops.length) {
        sel.innerHTML = '<option value="">Tổ chức chưa có lớp học nào</option>';
      } else {
        allLops.forEach((l) => {
          const opt = document.createElement('option');
          opt.value = l.maLop;
          const gradedInfo = (dt.cacLopDaCham || []).find((c) => c.maLop === l.maLop);
          const doneCount = Number(gradedInfo?.soSinhVienCham || 0);
          const totalCount = Number(l.soSinhVien || 0);
          const status = totalCount > 0 && doneCount >= totalCount
            ? `Đã chấm ${doneCount}/${totalCount}`
            : doneCount > 0
              ? `Đang chấm ${doneCount}/${totalCount}`
              : 'Chưa chấm';
          opt.textContent = `${l.maLop} - ${l.tenLop} · ${status}`;
          sel.appendChild(opt);
        });
        const firstPending = allLops.find((l) => Number(l.soSinhVienCham || 0) < Number(l.soSinhVien || 0));
        const firstGraded = allLops.find((l) => gradedIds.has(l.maLop));
        if (firstPending || firstGraded) sel.value = (firstPending || firstGraded).maLop;
      }

      const modal = document.getElementById('modal-view-scores');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      await this.loadScoresForClass();
    } catch (err) {
      window.app.toast('Lỗi tải thông tin bảng điểm: ' + err.message, 'error');
    }
  }

  async loadScoresForClass() {
    const maLop = document.getElementById('scores-class-select')?.value;
    const maDe = this.activeScoresExam?.maDe;
    const tbody = document.getElementById('scores-table-body');
    const summary = document.getElementById('scores-summary');
    if (!tbody) return;

    if (!maLop || !maDe) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">Chưa có lớp để hiển thị điểm.</td></tr>';
      if (summary) summary.textContent = '--';
      return;
    }

    const res = await fetch(`/api/cham-thi/sinh-vien-lop?maLop=${encodeURIComponent(maLop)}&maDe=${encodeURIComponent(maDe)}`);
    const result = await res.json();
    if (!result.success) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-rose-500">${this.escape(result.message)}</td></tr>`;
      return;
    }

    const students = result.data.sinhViens || [];
    const graded = students.filter((s) => s.diemSo !== null && s.diemSo !== undefined);
    const avg = graded.length ? (graded.reduce((sum, s) => sum + Number(s.diemSo), 0) / graded.length).toFixed(2) : '--';
    if (summary) summary.textContent = `Đã chấm ${graded.length}/${students.length} sinh viên • ĐTB: ${avg}`;

    if (!students.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">Lớp chưa có sinh viên.</td></tr>';
      return;
    }

    tbody.innerHTML = students
      .map((s, idx) => {
        const hasScore = s.diemSo !== null && s.diemSo !== undefined;
        return `
        <tr class="hover:bg-slate-50/75">
          <td class="p-3 text-center font-mono text-slate-400">${idx + 1}</td>
          <td class="p-3 font-mono font-bold text-slate-700">${this.escape(s.mssv)}</td>
          <td class="p-3 font-semibold text-slate-800">${this.escape(s.hoTen)}</td>
          <td class="p-3 text-center font-mono font-bold ${hasScore ? 'text-slate-900' : 'text-slate-300'}">${hasScore ? Number(s.diemSo).toFixed(1) : '--'}</td>
          <td class="p-3 text-center">${s.diemChu ? `<span class="grade-badge-gem grade-${this.escape(s.diemChu)}">${this.escape(s.diemChu)}</span>` : '<span class="text-slate-300">--</span>'}</td>
          <td class="p-3 text-slate-600">${this.escape(s.ghiChu || '')}</td>
        </tr>`;
      })
      .join('');
  }

  closeScoresModal() {
    const modal = document.getElementById('modal-view-scores');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  chuyenSangChamThi(maMon, maDe, maLop) {
    window.app.switchTab('chamthi');
    setTimeout(() => {
      const selMon = document.getElementById('ct-select-mon');
      const selLop = document.getElementById('ct-select-lop');
      if (selLop && maLop) {
        selLop.value = maLop;
        window.uc03.onChonLop();
      }
      if (selMon) {
        selMon.value = maMon;
        window.uc03.onChonMon();
        const selDe = document.getElementById('ct-select-de');
        if (selDe) {
          selDe.value = maDe;
          window.uc03.onChonDe();
        }
      }
    }, 200);
  }
}

window.uc04 = new UC04Controller();
