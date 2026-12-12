/**
 * Controller cho UC04: Tra cứu đề thi (BM4) & Giám sát đề thi / điểm thi (Quản lý)
 */

class UC04Controller {
  constructor() {
    this.ketQua = [];
    this.activeScoresExam = null;
    this.currentPreviewExam = null;
    this.previewZoomMode = 'fit';
    this.sort = { key: null, dir: 'asc' };
    this._onPreviewResize = () => this.applyPreviewA4Scale();
  }

  toggleSort(key) {
    if (this.sort.key === key) {
      this.sort.dir = this.sort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sort.key = key;
      this.sort.dir = 'asc';
    }
    this.renderTable();
  }

  getSortedResults() {
    const list = [...this.ketQua];
    const { key, dir } = this.sort;
    if (!key) return list;
    const factor = dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (key === 'thoiLuong') cmp = Number(a.thoiLuong || 0) - Number(b.thoiLuong || 0);
      else if (key === 'soCauHoi') cmp = Number(a.soCauHoi || 0) - Number(b.soCauHoi || 0);
      else if (key === 'trangThai') cmp = Number(a.soBaiCham || 0) - Number(b.soBaiCham || 0);
      else if (key === 'ngayThi') cmp = String(a.ngayThi || '').localeCompare(String(b.ngayThi || ''));
      else if (key === 'tenGiangVien') cmp = String(a.tenGiangVien || '').localeCompare(String(b.tenGiangVien || ''), 'vi', { sensitivity: 'base' });
      else cmp = String(a[key] || '').localeCompare(String(b[key] || ''), 'vi', { numeric: true, sensitivity: 'base' });
      return cmp * factor;
    });
    return list;
  }

  sortIcon(key) {
    if (this.sort.key !== key) return 'fa-sort';
    return this.sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down';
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
    const colSpan = isManager ? 7 : 6;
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
    const colSpan = isManager ? 7 : 6;

    const sortBtn = (key, label) => {
      const active = this.sort.key === key ? 'is-active' : '';
      return `<button type="button" class="th-sort-btn ${active}" onclick="window.uc04.toggleSort('${key}')"><span>${label}</span><i class="fa-solid ${this.sortIcon(key)} th-sort-icon"></i></button>`;
    };

    if (thead) {
      thead.innerHTML = `
        <tr>
          <th class="py-3.5 px-5">${sortBtn('maDe', 'Mã đề')}</th>
          <th class="py-3.5 px-4">${sortBtn('tenMon', 'Môn thi')}</th>
          ${isManager ? `<th class="py-3.5 px-4">${sortBtn('tenGiangVien', 'Giảng viên')}</th>` : ''}
          <th class="py-3.5 px-4 text-center">${sortBtn('thoiLuong', 'Thời lượng')}</th>
          <th class="py-3.5 px-4 text-center">${sortBtn('ngayThi', 'Ngày thi')}</th>
          <th class="py-3.5 px-4 text-center">${sortBtn('soCauHoi', 'Số câu')}</th>
          <th class="py-3.5 px-4 text-center">${sortBtn('trangThai', 'Trạng thái')}</th>
        </tr>
      `;
    }

    if (this.ketQua.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="${colSpan}" class="py-14 text-center text-slate-400">
            Không tìm thấy đề thi nào phù hợp.
          </td>
        </tr>
      `;
      if (countEl) countEl.textContent = '0 đề thi';
      return;
    }

    if (countEl) countEl.textContent = `${this.ketQua.length} đề thi`;

    const items = this.getSortedResults();
    tbody.innerHTML = items
      .map((dt) => {
        const isGraded = Number(dt.soBaiCham || 0) > 0;
        const encodedMaDe = encodeURIComponent(dt.maDe);
        const statusHtml = isManager
          ? `<button type="button" onclick="window.uc04.xemDiemDe('${encodedMaDe}')" title="Xem bảng điểm đề thi" class="cursor-pointer transition hover:opacity-85">
               ${
                 isGraded
                   ? `<span class="dt-status dt-status-done"><i class="fa-solid fa-table-list mr-1 text-[9px]"></i>Đã chấm (${dt.soBaiCham})</span>`
                   : `<span class="dt-status dt-status-pending">Chưa chấm</span>`
               }
             </button>`
          : isGraded
            ? `<span class="dt-status dt-status-done">Đã chấm (${dt.soBaiCham})</span>`
            : `<span class="dt-status dt-status-pending">Chưa chấm</span>`;

        return `
        <tr class="dt-table-row">
          <td class="py-3 px-5">
            <div class="flex items-center gap-3">
              <i class="fa-regular fa-file-lines dt-exam-icon" aria-hidden="true"></i>
              <button type="button" onclick="window.uc04.xemChiTietDe('${encodedMaDe}')" class="row-title-btn font-mono">
                <span>${this.escape(dt.maDe)}</span>
                ${isGraded ? `<i class="fa-solid fa-lock row-lock-icon" title="Đề đã có ${dt.soBaiCham} bài chấm — đã khóa chỉnh sửa"></i>` : ''}
              </button>
            </div>
          </td>
          <td class="py-3 px-4">
            <span class="font-semibold text-slate-800">${this.escape(dt.tenMon)}</span>
            <span class="text-[11px] text-slate-400 block">${this.escape(dt.maMon)} · ${this.escape(dt.hocKy)} · ${this.escape(dt.namHoc)}${dt.tenLop || dt.maLop ? ` · ${this.escape(dt.tenLop || dt.maLop)}` : ''}</span>
          </td>
          ${
            isManager
              ? `<td class="py-3 px-4"><span class="font-semibold text-slate-700">${this.escape(dt.tenGiangVien || '')}</span><span class="text-[10px] font-mono text-slate-400 block">${this.escape(dt.tenDangNhapGiangVien || '')}</span></td>`
              : ''
          }
          <td class="py-3 px-4 text-center font-mono text-slate-600">${dt.thoiLuong} phút</td>
          <td class="py-3 px-4 text-center font-mono text-slate-600">${this.escape(dt.ngayThi)}</td>
          <td class="py-3 px-4 text-center font-semibold text-slate-700">${dt.soCauHoi}/5</td>
          <td class="py-3 px-4 text-center">${statusHtml}</td>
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
      this.currentPreviewExam = dt;
      const content = document.getElementById('preview-dethi-content');
      if (!content) return;

      const orgName = window.app.user?.toChuc?.tenToChuc || 'ĐƠN VỊ TỔ CHỨC KHẢO THÍ';
      const examBodyHtml = window.eduExport.buildExamDocumentHtml(dt, {
        orgName,
        logoSrc: 'assets/eduexam-icon.svg?v=6'
      });

      content.innerHTML = `
        <div id="preview-dethi-stage" class="exam-a4-stage">
          <div id="preview-dethi-paper" class="exam-a4-sheet">${examBodyHtml}</div>
        </div>
      `;

      const modal = document.getElementById('modal-preview-dethi');
      const viewScoresBtn = document.getElementById('preview-view-scores-btn');
      if (viewScoresBtn) {
        viewScoresBtn.classList.toggle('hidden', window.app.user?.vaiTro !== 'quanly');
      }
      modal.classList.remove('hidden');
      content.scrollTop = 0;
      this.previewZoomMode = 'fit';
      this.updatePreviewZoomButtons();
      requestAnimationFrame(() => this.applyPreviewA4Scale());
      window.addEventListener('resize', this._onPreviewResize);
    } catch (err) {
      window.app.toast('Lỗi xem đề thi: ' + err.message, 'error');
    }
  }

  xemDiemTuPreview() {
    if (!this.currentPreviewExam?.maDe) return;
    const maDe = this.currentPreviewExam.maDe;
    this.closePreviewModal();
    this.xemDiemDe(encodeURIComponent(maDe));
  }

  setPreviewZoom(mode = 'fit') {
    this.previewZoomMode = mode === 'actual' ? 'actual' : 'fit';
    this.updatePreviewZoomButtons();
    this.applyPreviewA4Scale();
  }

  updatePreviewZoomButtons() {
    document.querySelectorAll('[data-preview-zoom]').forEach((btn) => {
      const active = btn.dataset.previewZoom === this.previewZoomMode;
      btn.classList.toggle('is-active', active);
    });
  }

  applyPreviewA4Scale() {
    const modal = document.getElementById('modal-preview-dethi');
    const viewport = document.getElementById('preview-dethi-content');
    const stage = document.getElementById('preview-dethi-stage');
    const paper = document.getElementById('preview-dethi-paper');
    if (!modal || modal.classList.contains('hidden') || !viewport || !stage || !paper) return;

    // A4 chuẩn tại 96 DPI: 210mm ≈ 794px, 297mm ≈ 1123px
    const sheetW = 794;
    const sheetH = Math.max(1123, paper.scrollHeight);
    const padX = 36;
    const padY = 32;
    const availW = Math.max(300, viewport.clientWidth - padX);
    const availH = Math.max(360, viewport.clientHeight - padY);

    let scale = 1;
    if (this.previewZoomMode === 'fit') {
      scale = Math.min(1, availW / sheetW, availH / 1123);
    } else {
      scale = Math.min(1, availW / sheetW);
    }

    paper.style.transform = `scale(${scale})`;
    paper.style.transformOrigin = 'top left';
    stage.style.width = `${Math.round(sheetW * scale)}px`;
    stage.style.height = `${Math.round(sheetH * scale)}px`;
  }

  async xuatDeThi(format = 'pdf') {
    const dt = this.currentPreviewExam;
    if (!dt) {
      window.app.toast('Chưa có đề thi nào để xuất.', 'warning');
      return;
    }
    try {
      const orgName = window.app.user?.toChuc?.tenToChuc || 'ĐƠN VỊ TỔ CHỨC KHẢO THÍ';
      const logoSrc = await window.eduExport.getEduExamLogoPng();
      const htmlBody = window.eduExport.buildExamDocumentHtml(dt, { orgName, logoSrc });
      const filename = `DeThi_${dt.maDe}`;
      const title = `Đề thi ${dt.maDe} - ${dt.tenMon}`;

      if (format === 'word') {
        window.eduExport.downloadWord(htmlBody, filename, title);
        window.app.toast(`Đã xuất file Word: ${filename}.doc`, 'success');
      } else {
        window.app.toast('Đang tạo file PDF đề thi...', 'info');
        await window.eduExport.downloadPdf(htmlBody, filename, title);
        window.app.toast(`Đã xuất file PDF: ${filename}.pdf`, 'success');
      }
    } catch (err) {
      window.app.toast('Lỗi xuất đề thi: ' + err.message, 'error');
    }
  }

  closePreviewModal() {
    document.getElementById('modal-preview-dethi')?.classList.add('hidden');
    window.removeEventListener('resize', this._onPreviewResize);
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
