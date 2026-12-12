/**
 * Controller cho UC03: Ghi nhận chấm thi (BM3, QĐ3)
 * Giao diện trực quan với Avatar sinh viên, vòng tròn điểm chữ A-F
 */

class UC03Controller {
  constructor() {
    this.deThis = [];
    this.sinhViens = [];
    this.currentDe = null;
    this.currentLop = null;
    this.studentLoadId = 0;
    this.sort = {
      pending: { key: null, dir: 'asc' },
      done: { key: null, dir: 'asc' }
    };
  }

  toggleSort(section, key) {
    const state = this.sort[section];
    if (!state) return;
    if (state.key === key) {
      state.dir = state.dir === 'asc' ? 'desc' : 'asc';
    } else {
      state.key = key;
      state.dir = 'asc';
    }
    this.renderPendingAssignments();
  }

  sortAssignments(items, section) {
    const list = [...items];
    const state = this.sort[section];
    if (!state?.key) return list;
    const factor = state.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (state.key === 'maDe') {
        cmp = String(a.de.maDe || '').localeCompare(String(b.de.maDe || ''), 'vi', { numeric: true, sensitivity: 'base' });
      } else if (state.key === 'maLop') {
        cmp = String(a.lop.maLop || '').localeCompare(String(b.lop.maLop || ''), 'vi', { numeric: true, sensitivity: 'base' });
      } else if (state.key === 'hocKy') {
        cmp = String(a.de.hocKy || '').localeCompare(String(b.de.hocKy || ''), 'vi', { numeric: true, sensitivity: 'base' });
      } else if (state.key === 'namHoc') {
        cmp = String(a.de.namHoc || '').localeCompare(String(b.de.namHoc || ''), 'vi', { numeric: true, sensitivity: 'base' });
      } else if (state.key === 'ngayThi') {
        cmp = String(a.de.ngayThi || '').localeCompare(String(b.de.ngayThi || ''));
      } else if (state.key === 'tienDo') {
        const ra = Number(a.lop.soSinhVien || 0) ? Number(a.lop.soSinhVienCham || 0) / Number(a.lop.soSinhVien) : 0;
        const rb = Number(b.lop.soSinhVien || 0) ? Number(b.lop.soSinhVienCham || 0) / Number(b.lop.soSinhVien) : 0;
        cmp = ra - rb;
      }
      return cmp * factor;
    });
    return list;
  }

  updateSortHeaders() {
    document.querySelectorAll('[data-ct-sort]').forEach((btn) => {
      const [section, key] = (btn.dataset.ctSort || '').split(':');
      const state = this.sort[section];
      const isCurrent = state?.key === key;
      btn.classList.toggle('is-active', isCurrent);
      const icon = btn.querySelector('.th-sort-icon');
      if (icon) {
        icon.className = `fa-solid ${isCurrent ? (state.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} th-sort-icon`;
      }
    });
  }

  async khoiTao() {
    await this.taiDanhSachDe();
    this.renderPendingAssignments();
  }

  async taiDanhSachDe() {
    try {
      const res = await fetch('/api/de-thi');
      const data = await res.json();
      if (data.success) {
        this.deThis = data.data;
        if (this.currentDe && this.currentLop) {
          this.currentDe = this.deThis.find((de) => de.maDe === this.currentDe.maDe) || this.currentDe;
          this.currentLop = this.currentDe.cacLop?.find((lop) => lop.maLop === this.currentLop.maLop) || this.currentLop;
          const status = this.currentLop.trangThaiCham || 'Chưa chấm';
          const statusEl = document.getElementById('ct-detail-status');
          if (statusEl) {
            statusEl.textContent = status;
            statusEl.className = `text-[10px] px-2.5 py-1 rounded-full font-bold ${status === 'Đã chấm' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`;
          }
        }
        this.renderPendingAssignments();
      }
    } catch (err) {
      console.warn('Lỗi tải danh sách đề thi:', err);
    }
  }

  renderPendingAssignments() {
    const list = document.getElementById('ct-pending-list');
    const gradedList = document.getElementById('ct-graded-list');
    const pendingCount = document.getElementById('ct-pending-count');
    const gradedCount = document.getElementById('ct-graded-count');
    if (!list || !gradedList) return;

    const assignments = this.deThis.flatMap((de) => {
      const classes = de.cacLop?.length
        ? de.cacLop
        : de.maLop
          ? [{ maLop: de.maLop, tenLop: de.tenLop || de.maLop, soSinhVien: 0, soSinhVienCham: 0, trangThaiCham: 'Chưa chấm' }]
          : [];
      return classes.filter((lop) => lop.trangThaiCham !== 'Chưa có sinh viên').map((lop) => ({ de, lop }));
    });

    const pending = this.sortAssignments(assignments.filter(({ lop }) => lop.trangThaiCham !== 'Đã chấm'), 'pending');
    const completed = this.sortAssignments(assignments.filter(({ lop }) => lop.trangThaiCham === 'Đã chấm'), 'done');
    if (pendingCount) pendingCount.textContent = `${pending.length} cần chấm`;
    if (gradedCount) gradedCount.textContent = `${completed.length} đã chấm`;
    this.updateSortHeaders();

    const renderRow = ({ de, lop }, isDone) => {
      const total = Number(lop.soSinhVien || 0);
      const graded = Number(lop.soSinhVienCham || 0);
      const status = lop.trangThaiCham || (graded === 0 ? 'Chưa chấm' : 'Đang chấm');
      const progress = total > 0 ? `${graded}/${total} sinh viên` : status;
      return `
        <tr class="dt-table-row ${isDone ? 'bg-emerald-50/20' : 'bg-amber-50/20'}">
          <td class="py-3 px-5"><div class="flex items-center gap-3"><i class="fa-regular fa-file-lines dt-exam-icon" aria-hidden="true"></i><div><button type="button" data-ma-de="${this.escapeHtml(de.maDe)}" data-ma-lop="${this.escapeHtml(lop.maLop)}" class="row-title-btn"><span>${this.escapeHtml(de.maDe)}</span></button><span class="block text-[11px] text-slate-500">${this.escapeHtml(de.tenMon)} (${this.escapeHtml(de.maMon)})</span></div></div></td>
          <td class="py-3 px-4"><span class="block font-semibold text-slate-700">${this.escapeHtml(lop.maLop)}</span><span class="block text-[11px] text-slate-500">${this.escapeHtml(lop.tenLop)}</span></td>
          <td class="py-3 px-4 text-center text-slate-600">${this.escapeHtml(de.hocKy)}</td>
          <td class="py-3 px-4 text-center text-slate-600">${this.escapeHtml(de.namHoc)}</td>
          <td class="py-3 px-4 text-center text-slate-600">${this.escapeHtml(de.ngayThi)}</td>
          <td class="py-3 px-4 text-center"><span class="dt-status ${isDone ? 'dt-status-done' : 'dt-status-pending'}"><i class="fa-solid ${isDone ? 'fa-circle-check' : 'fa-triangle-exclamation'} mr-1"></i>${this.escapeHtml(status)} · ${this.escapeHtml(progress)}</span></td>
        </tr>
      `;
    };

    list.innerHTML = pending.length
      ? pending.map((item) => renderRow(item, false)).join('')
      : '<tr><td colspan="6" class="py-8 text-center text-slate-400">Không còn đề và lớp nào cần chấm.</td></tr>';
    gradedList.innerHTML = completed.length
      ? completed.map((item) => renderRow(item, true)).join('')
      : '<tr><td colspan="6" class="py-8 text-center text-xs text-slate-400">Chưa có lớp nào chấm xong.</td></tr>';

    document.querySelectorAll('#ct-pending-list button[data-ma-de], #ct-graded-list button[data-ma-de]').forEach((button) => {
      button.addEventListener('click', () => this.chonCapCham(button.dataset.maDe, button.dataset.maLop));
    });
  }

  chonCapCham(maDe, maLop) {
    this.moChiTietCham(maDe, maLop);
  }

  moChiTietCham(maDe, maLop) {
    const de = this.deThis.find((item) => item.maDe === maDe);
    const lop = de?.cacLop?.find((item) => item.maLop === maLop);
    if (!de) return;

    this.currentDe = de;
    this.currentLop = lop || { maLop, tenLop: de.tenLop || maLop };
    const status = this.currentLop.trangThaiCham || 'Chưa chấm';
    const statusEl = document.getElementById('ct-detail-status');
    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value || '--';
    };
    setText('ct-detail-mon', `${de.tenMon} (${de.maMon})`);
    setText('ct-detail-de', de.maDe);
    setText('ct-detail-lop', `${this.currentLop.maLop} · ${this.currentLop.tenLop}`);
    setText('ct-detail-teacher-id', de.tenDangNhapGiangVien || de.giangVienId || '--');
    setText('ct-detail-teacher', de.tenGiangVien || '--');
    setText('ct-detail-term', `${de.hocKy} · ${de.namHoc}`);
    setText('ct-detail-date', `${de.ngayThi} · ${de.thoiLuong} phút`);
    if (statusEl) {
      statusEl.textContent = status;
      statusEl.className = `text-[10px] px-2.5 py-1 rounded-full font-bold ${status === 'Đã chấm' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`;
    }

    document.getElementById('ct-list-page')?.classList.add('hidden');
    document.getElementById('ct-detail-page')?.classList.remove('hidden');
    const title = document.getElementById('topbar-title');
    if (title) title.textContent = `Chấm thi · ${maDe} · ${maLop}`;
    document.querySelector('.workspace-main')?.scrollTo({ top: 0, behavior: 'smooth' });
    this.taiDanhSachSinhVien();
  }

  quayLaiDanhSach() {
    document.getElementById('ct-detail-page')?.classList.add('hidden');
    document.getElementById('ct-list-page')?.classList.remove('hidden');
    const title = document.getElementById('topbar-title');
    if (title) title.textContent = 'Chấm thi';
    document.querySelector('.workspace-main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async taiDanhSachSinhVien() {
    const requestId = ++this.studentLoadId;
    const maDe = this.currentDe?.maDe;
    const maLop = this.currentLop?.maLop;
    const tbody = document.getElementById('ct-table-body');
    const countEl = document.getElementById('ct-student-count');
    if (!tbody) return;

    if (!maLop) {
      tbody.innerHTML = '<tr><td colspan="7" class="py-14 text-center text-slate-400">Vui lòng chọn lớp học để hiển thị danh sách sinh viên và sổ điểm.</td></tr>';
      if (countEl) countEl.textContent = '0 sinh viên';
      return;
    }

      tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">Đang tải danh sách sinh viên lớp ${this.escapeHtml(maLop)}...</td></tr>`;

    try {
      const url = `/api/cham-thi/sinh-vien-lop?maLop=${maLop}&maDe=${maDe || ''}`;
      const res = await fetch(url);
      const data = await res.json();
      if (requestId !== this.studentLoadId) return;
      if (data.success) {
        this.sinhViens = data.data.sinhViens;
        this.renderGradingTable();
      } else {
        window.app.toast(data.message, 'error');
      }
    } catch (err) {
      if (requestId !== this.studentLoadId) return;
      tbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-red-500">Lỗi: ${err.message}</td></tr>`;
    }
  }

  getInitials(name) {
    if (!name) return 'SV';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getAvatarColor(name) {
    const classes = [
      'avatar-grad-blue',
      'avatar-grad-purple',
      'avatar-grad-emerald',
      'avatar-grad-amber',
      'avatar-grad-rose',
      'avatar-grad-indigo',
      'avatar-grad-teal'
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash += name.charCodeAt(i);
    return classes[hash % classes.length];
  }

  renderGradingTable() {
    const tbody = document.getElementById('ct-table-body');
    const countEl = document.getElementById('ct-student-count');
    if (!tbody) return;

    if (this.sinhViens.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="py-14 text-center text-slate-400">Lớp học này chưa có sinh viên nào.</td></tr>';
      if (countEl) countEl.textContent = '0 sinh viên';
      return;
    }

    if (countEl) countEl.textContent = `${this.sinhViens.length} sinh viên`;

    tbody.innerHTML = this.sinhViens.map((sv, idx) => {
      const diemVal = sv.diemSo !== null && sv.diemSo !== undefined ? sv.diemSo : '';
      const diemChuVal = sv.diemChu || '';
      const ghiChuVal = sv.ghiChu || '';
      const initials = this.getInitials(sv.hoTen);
      const avatarClass = this.getAvatarColor(sv.hoTen);

      const gradeBadge = diemChuVal
        ? `<span id="grade-badge-${sv.mssv}" class="grade-badge-gem grade-${diemChuVal}">${diemChuVal}</span>`
        : `<span id="grade-badge-${sv.mssv}" class="w-8 h-8 rounded-full border border-dashed border-slate-300 text-slate-300 inline-flex items-center justify-center font-mono text-xs">--</span>`;

      return `
        <tr class="dt-table-row" id="row-${sv.mssv}">
          <td class="py-3 px-4 text-center font-mono text-slate-400">${idx + 1}</td>
          <td class="py-3 px-4 font-mono font-bold text-slate-800">${sv.mssv}</td>
          <td class="py-3 px-4">
            <div class="flex items-center space-x-3">
              <div class="avatar-circle ${avatarClass} shrink-0">${initials}</div>
              <span class="font-semibold text-slate-800 text-xs">${this.escapeHtml(sv.hoTen)}</span>
            </div>
          </td>
          <td class="py-3 px-4">
            <div class="relative w-32">
              <input type="number" 
                     id="diem-${sv.mssv}" 
                     step="any"
                     min="0" 
                     max="10" 
                     value="${diemVal}" 
                     placeholder="0 - 10"
                     oninput="window.uc03.onDiemChange('${sv.mssv}', this.value)"
                     class="w-full p-2.5 text-xs font-mono font-bold text-slate-800 bg-white/90 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none shadow-2xs">
              <div id="error-${sv.mssv}" class="text-[10px] text-red-600 hidden font-semibold mt-0.5"></div>
            </div>
          </td>
          <td class="py-3 px-4 text-center" id="container-grade-${sv.mssv}">
            ${gradeBadge}
          </td>
          <td class="py-3 px-4">
            <input type="text" 
                   id="ghichu-${sv.mssv}" 
                   value="${this.escapeHtml(ghiChuVal)}" 
                   placeholder="Nhận xét bài làm..." 
                   class="w-full p-2.5 text-xs text-slate-700 bg-white/80 border border-slate-200 rounded-xl focus:border-amber-400 focus:outline-none">
          </td>
          <td class="py-3 px-4 text-center">
            ${diemVal !== '' ? `
              <button onclick="window.uc03.xoaDiemSinhVien('${sv.mssv}')" class="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition" title="Xóa điểm này">
                <i class="fa-solid fa-eraser text-xs"></i>
              </button>
            ` : `
              <span class="text-slate-300 text-xs">-</span>
            `}
          </td>
        </tr>
      `;
    }).join('');

  }

  onDiemChange(mssv, valStr) {
    const input = document.getElementById(`diem-${mssv}`);
    const errBox = document.getElementById(`error-${mssv}`);
    const gradeContainer = document.getElementById(`container-grade-${mssv}`);

    if (!valStr || valStr.trim() === '') {
      input.classList.remove('border-red-500');
      errBox.classList.add('hidden');
      gradeContainer.innerHTML = '<span class="w-8 h-8 rounded-full border border-dashed border-slate-300 text-slate-300 inline-flex items-center justify-center font-mono text-xs">--</span>';
      return;
    }

    const val = Number(valStr);

    const isOutOfRange = isNaN(val) || val < 0 || val > 10;
    if (isOutOfRange) {
      input.classList.add('border-red-500', 'bg-red-50/50');
      errBox.classList.remove('hidden');
      errBox.textContent = 'Điểm từ 0 đến 10';
      gradeContainer.innerHTML = '<span class="text-red-500 font-bold text-[10px] font-mono">LỖI</span>';
      return;
    }

    input.classList.remove('border-red-500', 'bg-red-50/50');
    errBox.classList.add('hidden');

    let grade = 'F';
    if (val >= 9.0) grade = 'A';
    else if (val >= 8.0) grade = 'B';
    else if (val >= 7.0) grade = 'C';
    else if (val >= 6.0) grade = 'D';
    else if (val >= 5.0) grade = 'E';

    gradeContainer.innerHTML = `<span class="grade-badge-gem grade-${grade}">${grade}</span>`;
  }

  async luuBangDiem() {
    const maDe = this.currentDe?.maDe;
    const maLop = this.currentLop?.maLop;

    if (!maDe) {
      window.app.toast('Vui lòng chọn Mã đề thi trước khi lưu điểm!', 'warning');
      return;
    }
    if (!maLop) {
      window.app.toast('Vui lòng chọn Lớp học trước khi lưu điểm!', 'warning');
      return;
    }

    const danhSachDiem = [];
    let hasError = false;

    for (const sv of this.sinhViens) {
      const diemInput = document.getElementById(`diem-${sv.mssv}`);
      const ghiChuInput = document.getElementById(`ghichu-${sv.mssv}`);
      const valStr = diemInput ? diemInput.value.trim() : '';

      if (valStr !== '') {
        const val = Number(valStr);
        if (isNaN(val) || val < 0 || val > 10) {
          window.app.toast(`Sinh viên ${sv.mssv}: Điểm phải nằm trong khoảng từ 0 đến 10!`, 'error');
          hasError = true;
          break;
        }
        danhSachDiem.push({
          mssv: sv.mssv,
          diemSo: val,
          ghiChu: ghiChuInput ? ghiChuInput.value.trim() : ''
        });
      }
    }

    if (hasError) return;

    if (danhSachDiem.length === 0) {
      window.app.toast('Chưa có điểm nào được nhập vào bảng!', 'warning');
      return;
    }

    try {
      const res = await fetch('/api/cham-thi/luu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maDe, maLop, danhSachDiem })
      });

      const result = await res.json();
      if (result.success) {
        window.app.toast(result.message, 'success');
        await this.taiDanhSachDe();
        await this.taiDanhSachSinhVien();
        window.app.taiDashboardStats();
      } else {
        window.app.toast(result.message, result.ruleViolated ? 'error' : 'warning');
      }
    } catch (err) {
      window.app.toast('Lỗi lưu bảng điểm: ' + err.message, 'error');
    }
  }

  async xoaDiemSinhVien(mssv) {
    const maDe = this.currentDe?.maDe;
    if (!maDe) return;

    window.app.confirm(
      'Xóa điểm sinh viên?',
      `Bạn có chắc muốn xóa điểm của sinh viên ${mssv} trong đề thi ${maDe}?`,
      async () => {
        try {
          const res = await fetch(`/api/cham-thi/${maDe}/${mssv}`, { method: 'DELETE' });
          const result = await res.json();
          if (result.success) {
            window.app.toast(result.message, 'success');
            await this.taiDanhSachDe();
            await this.taiDanhSachSinhVien();
            window.app.taiDashboardStats();
          } else {
            window.app.toast(result.message, 'error');
          }
        } catch (err) {
          window.app.toast('Lỗi xóa điểm: ' + err.message, 'error');
        }
      }
    );
  }

  escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

window.uc03 = new UC03Controller();
