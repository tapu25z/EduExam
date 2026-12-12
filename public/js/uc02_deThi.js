/**
 * Controller cho UC02: Soạn, sửa, xóa đề thi (BM2, QĐ2)
 * Hỗ trợ chuyển đổi Dạng Thẻ (Card View) & Dạng Bảng (Table View)
 */

class UC02Controller {
  constructor() {
    this.danhSach = [];
    this.cauHoiTheoMon = [];
    this.cauHoiDaChon = new Set();
    this.cacLopDaChon = new Set();
    this.diemCauHoi = {};
    this.searchTerm = '';
    this.filters = { maMon: '', hocKy: '', namHoc: '' };
    this.filtersInitialized = false;
    this.pickerSearch = '';
  }

  escapeHtml(text = '') {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  setPickerSearch(value) {
    this.pickerSearch = value.trim().toLocaleLowerCase('vi');
    this.renderQuestionPicker();
  }

  setDurationPreset(minutes) {
    const input = document.getElementById('modal-dt-thoiluong');
    if (input) input.value = String(minutes);
  }

  autoDistributeScores() {
    const ids = Array.from(this.cauHoiDaChon);
    if (!ids.length) {
      window.app.toast('Hãy chọn ít nhất 1 câu hỏi trước khi chia điểm.', 'warning');
      return;
    }
    const baseHalf = Math.floor(20 / ids.length); // in 0.5-point units (total 20 units = 10.0)
    let remainder = 20 - baseHalf * ids.length;
    ids.forEach((id) => {
      const units = baseHalf + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
      this.diemCauHoi[id] = units / 2;
    });
    this.renderQuestionPicker();
  }

  setSearchTerm(value) {
    this.searchTerm = value.trim().toLocaleLowerCase('vi');
    this.render();
  }

  setFilter(name, value) {
    if (!Object.hasOwn(this.filters, name)) return;
    this.filters[name] = value;
    this.taiDanhSach();
  }

  resetFilters() {
    this.filters = { maMon: '', hocKy: '', namHoc: '' };
    ['dt-filter-mon', 'dt-filter-hocky', 'dt-filter-namhoc'].forEach((id) => {
      const select = document.getElementById(id);
      if (select) select.value = '';
    });
    const search = document.getElementById('dt-search');
    if (search) search.value = '';
    this.searchTerm = '';
    this.taiDanhSach();
  }

  async initFilters() {
    if (this.filtersInitialized) return;
    this.filtersInitialized = true;
    const select = document.getElementById('dt-filter-namhoc');
    if (!select) return;
    try {
      const response = await fetch('/api/bao-cao/danh-sach-nam');
      const result = await response.json();
      if (!result.success) return;
      result.data.forEach((year) => {
        const option = document.createElement('option');
        option.value = year;
        option.textContent = year;
        select.appendChild(option);
      });
    } catch (err) {
      console.warn('Lỗi tải danh sách năm học:', err);
    }
  }

  getFilteredList() {
    if (!this.searchTerm) return this.danhSach;
    return this.danhSach.filter((item) =>
      `${item.maDe} ${item.maMon} ${item.tenMon} ${item.maLop} ${item.tenLop} ${(item.cacLop || []).map((lop) => `${lop.maLop} ${lop.tenLop}`).join(' ')}`.toLocaleLowerCase('vi').includes(this.searchTerm)
    );
  }

  async taiDanhSach() {
    try {
      await this.initFilters();
      const params = new URLSearchParams();
      Object.entries(this.filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      const res = await fetch(`/api/de-thi?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        this.danhSach = data.data;
        this.render();
      } else {
        window.app.toast(data.message, 'error');
      }
    } catch (err) {
      window.app.toast('Lỗi tải danh sách đề thi: ' + err.message, 'error');
    }
  }

  render() {
    const countEl = document.getElementById('dt-total-count');
    if (countEl) {
      const visibleCount = this.getFilteredList().length;
      countEl.textContent = this.searchTerm ? `${visibleCount}/${this.danhSach.length} đề thi` : `${this.danhSach.length} đề thi`;
    }

    this.renderTable();
  }

  renderTable() {
    const tbody = document.getElementById('dt-table-body');
    if (!tbody) return;
    const items = this.getFilteredList();

    if (items.length === 0) {
      const message = this.searchTerm ? 'Không tìm thấy đề thi phù hợp.' : 'Chưa có đề thi nào.';
      tbody.innerHTML = `<tr><td colspan="6" class="py-14 text-center text-slate-400">${message}</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map((item) => {
      const isGraded = item.daCoKetQuaCham;

      return `
        <tr class="dt-table-row">
          <td class="py-3 px-5">
            <div class="flex items-center gap-3">
              <i class="fa-regular fa-file-lines dt-exam-icon" aria-hidden="true"></i>
              <div class="min-w-0">
                <span class="block font-semibold text-slate-800">${item.maDe}</span>
                <span class="block text-[11px] text-slate-500">${item.tenMon}</span>
                <span class="block text-[10px] text-slate-400">${(item.cacLop || []).map((lop) => this.escapeHtml(lop.maLop)).join(' · ') || this.escapeHtml(item.maLop || 'Chưa gán lớp')}</span>
              </div>
            </div>
          </td>
          <td class="py-3 px-4 text-center text-slate-600">${item.hocKy}</td>
          <td class="py-3 px-4 text-center text-slate-600">${item.namHoc}</td>
          <td class="py-3 px-4 text-center text-slate-600">${item.ngayThi}</td>
          <td class="py-3 px-4 text-center">
            ${isGraded ? `<span class="dt-status dt-status-done">Đã chấm (${item.soBaiCham})</span>` : `<span class="dt-status dt-status-pending">Chưa chấm</span>`}
          </td>
          <td class="py-3 px-4 text-center">
            <div class="flex items-center justify-center gap-2">
              <button onclick="window.uc04.xemChiTietDe('${item.maDe}')" class="dt-row-action" title="Xem đề"><i class="fa-regular fa-eye"></i></button>
              ${isGraded ? `
                <button onclick="window.uc02.thongBaoKhoaQD2('${item.maDe}', ${item.soBaiCham})" class="dt-row-action" title="Đề đã khóa"><i class="fa-solid fa-lock"></i></button>
              ` : `
                <button onclick="window.uc02.openEditModal('${item.maDe}')" class="dt-row-action" title="Sửa đề"><i class="fa-regular fa-pen-to-square"></i></button>
                <button onclick="window.uc02.xacNhanXoa('${item.maDe}')" class="dt-row-action dt-row-action-delete" title="Xóa đề"><i class="fa-regular fa-trash-can"></i></button>
              `}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  showFormView(topbarTitle) {
    if (window.app?.currentTab !== 'dethi') {
      window.app?.switchTab('dethi');
    }
    const listPage = document.getElementById('dethi-list-page');
    const formPage = document.getElementById('dethi-form-page');
    if (listPage) listPage.classList.add('hidden');
    if (formPage) formPage.classList.remove('hidden');
    const titleEl = document.getElementById('topbar-title');
    if (titleEl && topbarTitle) titleEl.textContent = topbarTitle;
    const main = document.querySelector('.workspace-main');
    if (main) main.scrollTop = 0;
  }

  showListView() {
    const listPage = document.getElementById('dethi-list-page');
    const formPage = document.getElementById('dethi-form-page');
    if (formPage) formPage.classList.add('hidden');
    if (listPage) listPage.classList.remove('hidden');
  }

  async openCreateModal() {
    document.getElementById('modal-dt-title').textContent = 'Tạo đề thi mới';
    const sub = document.getElementById('dt-form-subtitle');
    if (sub) sub.textContent = 'Thiết lập thông tin kỳ thi, chọn một hoặc nhiều lớp và phân bổ điểm cho 1–5 câu hỏi (tổng 10 điểm).';
    const btnSpan = document.querySelector('#dt-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Tạo đề thi';
    document.getElementById('modal-dt-mode').value = 'create';
    document.getElementById('modal-dt-made').value = '';
    document.getElementById('modal-dt-made').removeAttribute('readonly');
    document.getElementById('modal-dt-mon').removeAttribute('disabled');
    document.getElementById('modal-dt-thoiluong').value = '90';
    document.getElementById('modal-dt-hocky').value = 'Học kỳ 1';
    document.getElementById('modal-dt-namhoc').value = '2024-2025';
    this.populateClassSelect([]);

    const today = new Date().toISOString().split('T')[0];
    document.getElementById('modal-dt-ngaythi').value = today;

    this.cauHoiDaChon.clear();
    this.diemCauHoi = {};
    this.pickerSearch = '';
    const pickerSearchInput = document.getElementById('dt-q-search');
    if (pickerSearchInput) pickerSearchInput.value = '';
    this.updateCountPill();

    const selMon = document.getElementById('modal-dt-mon');
    if (selMon && !selMon.value && window.app.monHocs.length > 0) {
      selMon.value = window.app.monHocs[0].maMon;
    }

    this.showFormView('Tạo đề thi mới');
    await this.onMonChange();
    setTimeout(() => document.getElementById('modal-dt-made')?.focus(), 50);
  }

  async openEditModal(maDe) {
    try {
      const res = await fetch(`/api/de-thi/${maDe}`);
      const data = await res.json();
      if (!data.success) {
        window.app.toast(data.message, 'error');
        return;
      }

      const item = data.data;
      if (item.daCoKetQuaCham) {
        this.thongBaoKhoaQD2(item.maDe, item.soBaiCham);
        return;
      }

      document.getElementById('modal-dt-title').textContent = `Chỉnh sửa đề thi ${item.maDe}`;
      const sub = document.getElementById('dt-form-subtitle');
      if (sub) sub.textContent = 'Cập nhật thông tin đề thi, các lớp áp dụng và phân bổ điểm cho các câu hỏi trong đề.';
      const btnSpan = document.querySelector('#dt-submit-btn span');
      if (btnSpan) btnSpan.textContent = 'Lưu thay đổi';
      document.getElementById('modal-dt-mode').value = 'edit';
      document.getElementById('modal-dt-made').value = item.maDe;
      document.getElementById('modal-dt-made').setAttribute('readonly', 'true');
      document.getElementById('modal-dt-mon').value = item.maMon;
      this.populateClassSelect(item.maLops || (item.maLop ? [item.maLop] : []));
      document.getElementById('modal-dt-hocky').value = item.hocKy;
      document.getElementById('modal-dt-namhoc').value = item.namHoc;
      document.getElementById('modal-dt-ngaythi').value = item.ngayThi;
      document.getElementById('modal-dt-thoiluong').value = item.thoiLuong;

      this.cauHoiDaChon = new Set(item.cauHois.map(c => c.maCauHoi));
      this.diemCauHoi = Object.fromEntries(item.cauHois.map(c => [c.maCauHoi, Number(c.diemToiDa)]));
      this.pickerSearch = '';
      const pickerSearchInput = document.getElementById('dt-q-search');
      if (pickerSearchInput) pickerSearchInput.value = '';

      this.showFormView('Chỉnh sửa đề thi');
      await this.onMonChange();
    } catch (err) {
      window.app.toast('Lỗi mở đề thi: ' + err.message, 'error');
    }
  }

  closeModal() {
    const formPage = document.getElementById('dethi-form-page');
    if (!formPage || formPage.classList.contains('hidden')) return;
    this.showListView();
    if (window.app?.currentTab === 'dethi') {
      const titleEl = document.getElementById('topbar-title');
      if (titleEl) titleEl.textContent = 'Đề thi';
    }
  }

  populateClassSelect(selectedValues = []) {
    const container = document.getElementById('modal-dt-lops');
    if (!container) return;
    const classes = window.app.lops || [];
    this.cacLopDaChon = new Set(selectedValues);
    if (!classes.length) {
      container.innerHTML = '<p class="text-xs text-amber-700">Chưa có lớp nào được phân công cho bạn.</p>';
      return;
    }
    container.innerHTML = classes.map((lop) => `
      <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs hover:border-amber-300 cursor-pointer">
        <input type="checkbox" value="${this.escapeHtml(lop.maLop)}" ${this.cacLopDaChon.has(lop.maLop) ? 'checked' : ''} onchange="window.uc02.toggleClass(this.value, this.checked)" class="w-4 h-4 accent-amber-700 rounded">
        <span><strong class="font-mono text-slate-800">${this.escapeHtml(lop.maLop)}</strong><span class="text-slate-500"> · ${this.escapeHtml(lop.tenLop)}</span></span>
      </label>
    `).join('');
    this.updateClassCount();
  }

  toggleClass(maLop, checked) {
    if (checked) this.cacLopDaChon.add(maLop);
    else this.cacLopDaChon.delete(maLop);
    this.updateClassCount();
  }

  updateClassCount() {
    const count = document.getElementById('modal-dt-class-count');
    if (count) count.textContent = `Đã chọn ${this.cacLopDaChon.size} lớp`;
  }

  async onMonChange() {
    const maMon = document.getElementById('modal-dt-mon')?.value;
    const container = document.getElementById('modal-dt-questions-list');
    if (!container) return;

    if (!maMon) {
      container.innerHTML = '<div class="text-xs text-slate-400 py-3 text-center">Vui lòng chọn môn thi.</div>';
      return;
    }

    container.innerHTML = '<div class="text-xs text-slate-400 py-3 text-center">Đang tải câu hỏi...</div>';

    try {
      const res = await fetch(`/api/cau-hoi?maMon=${maMon}`);
      const data = await res.json();
      if (data.success) {
        this.cauHoiTheoMon = data.data;
        this.renderQuestionPicker();
      }
    } catch (err) {
      container.innerHTML = '<div class="text-xs text-red-500 py-2">Lỗi: ' + err.message + '</div>';
    }
  }

  renderQuestionPicker() {
    const container = document.getElementById('modal-dt-questions-list');
    if (!container) return;

    if (this.cauHoiTheoMon.length === 0) {
      container.innerHTML = `
        <div class="text-xs text-amber-700 bg-amber-50/70 p-4 rounded-xl border border-amber-200/80 text-center">
          Chưa có câu hỏi nào thuộc môn này! Hãy chuyển sang <strong>Ngân hàng câu hỏi</strong> để thêm câu hỏi trước.
        </div>
      `;
      this.updateCountPill();
      return;
    }

    const filtered = this.pickerSearch
      ? this.cauHoiTheoMon.filter((ch) =>
          `${ch.maCauHoi} ${ch.doKho} ${ch.noiDung}`.toLocaleLowerCase('vi').includes(this.pickerSearch)
        )
      : this.cauHoiTheoMon;

    if (filtered.length === 0) {
      container.innerHTML = '<div class="text-xs text-slate-400 py-6 text-center">Không có câu hỏi nào khớp với từ khóa tìm kiếm.</div>';
      this.updateCountPill();
      return;
    }

    container.innerHTML = filtered.map((ch) => {
      const isChecked = this.cauHoiDaChon.has(ch.maCauHoi);
      let badgeClass = 'badge-medium';
      if (ch.doKho === 'Dễ') badgeClass = 'badge-easy';
      else if (ch.doKho === 'Phức Tạp') badgeClass = 'badge-complex';
      else if (ch.doKho === 'Khó') badgeClass = 'badge-hard';

      return `
        <label class="editor-q-item ${isChecked ? 'is-selected' : ''}">
          <input type="checkbox" value="${this.escapeHtml(ch.maCauHoi)}" ${isChecked ? 'checked' : ''} onchange="window.uc02.toggleQuestion('${ch.maCauHoi}', this.checked)" class="mt-1 w-4 h-4 accent-amber-700 rounded cursor-pointer shrink-0">
          <div class="flex-1 min-w-0 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
              <div class="flex items-center gap-2">
                <span class="font-mono font-bold text-slate-800">${this.escapeHtml(ch.maCauHoi)}</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${badgeClass}">${this.escapeHtml(ch.doKho)}</span>
              </div>
              ${isChecked ? `
                <div class="flex items-center gap-1.5 bg-amber-50 border border-amber-200/80 rounded-lg px-2 py-1" onclick="event.stopPropagation()">
                  <span class="text-[11px] font-semibold text-amber-900">Điểm:</span>
                  <input type="number" min="0.5" max="10" step="0.5" value="${this.diemCauHoi[ch.maCauHoi] ?? ''}" oninput="window.uc02.setQuestionScore('${ch.maCauHoi}', this.value)" class="w-16 px-1.5 py-0.5 text-xs font-mono font-bold text-center text-slate-900 bg-white border border-amber-300 rounded-md focus:outline-none focus:border-amber-600">
                </div>
              ` : ''}
            </div>
            <p class="text-slate-600 leading-relaxed">${this.escapeHtml(ch.noiDung)}</p>
          </div>
        </label>
      `;
    }).join('');

    this.updateCountPill();
  }

  toggleQuestion(maCauHoi, checked) {
    if (checked) {
      if (this.cauHoiDaChon.size >= 5) {
        window.app.toast('Mỗi đề thi chỉ được chọn tối đa 5 câu hỏi!', 'warning');
        const input = document.querySelector(`input[type="checkbox"][value="${maCauHoi}"]`);
        if (input) input.checked = false;
        return;
      }
      this.cauHoiDaChon.add(maCauHoi);
      if (this.diemCauHoi[maCauHoi] === undefined) {
        const currentTotal = [...this.cauHoiDaChon].reduce((s, id) => s + (id === maCauHoi ? 0 : Number(this.diemCauHoi[id]) || 0), 0);
        const remaining = Math.max(0.5, Math.round((10 - currentTotal) * 2) / 2);
        this.diemCauHoi[maCauHoi] = Math.min(remaining, 2.5);
      }
    } else {
      this.cauHoiDaChon.delete(maCauHoi);
      delete this.diemCauHoi[maCauHoi];
    }
    this.renderQuestionPicker();
  }

  updateCountPill() {
    const pill = document.getElementById('modal-dt-count-pill');
    const count = this.cauHoiDaChon.size;
    if (pill) {
      pill.textContent = `${count}/5 câu`;
      if (count >= 1 && count <= 5) {
        pill.className = 'text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0';
      } else {
        pill.className = 'text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 shrink-0';
      }
    }

    const total = [...this.cauHoiDaChon].reduce((sum, id) => sum + (Number(this.diemCauHoi[id]) || 0), 0);
    const isPerfect = count > 0 && Math.abs(total - 10) < 1e-7;
    const isOver = total > 10 + 1e-7;

    const scoreEl = document.getElementById('modal-dt-score-summary');
    if (scoreEl) {
      scoreEl.textContent = `${total.toFixed(1)} / 10`;
      scoreEl.className = `font-mono font-extrabold ${isPerfect ? 'text-emerald-600' : isOver ? 'text-rose-600' : 'text-amber-700'}`;
    }

    const fillEl = document.getElementById('dt-score-fill');
    if (fillEl) {
      fillEl.style.width = `${Math.min(100, Math.max(0, (total / 10) * 100))}%`;
      fillEl.classList.toggle('is-perfect', isPerfect);
      fillEl.classList.toggle('is-over', isOver);
    }

    const hintEl = document.getElementById('dt-score-hint');
    if (hintEl) {
      if (count === 0) {
        hintEl.textContent = 'Chọn câu hỏi để bắt đầu';
        hintEl.className = 'text-[11px] text-slate-500';
      } else if (isPerfect) {
        hintEl.textContent = 'Đủ 10,0 điểm — sẵn sàng lưu';
        hintEl.className = 'text-[11px] font-semibold text-emerald-600';
      } else if (isOver) {
        hintEl.textContent = `Vượt quá ${(total - 10).toFixed(1)} điểm`;
        hintEl.className = 'text-[11px] font-semibold text-rose-600';
      } else {
        hintEl.textContent = `Còn thiếu ${(10 - total).toFixed(1)} điểm`;
        hintEl.className = 'text-[11px] text-amber-700';
      }
    }

    const selectedEl = document.getElementById('dt-selected-list');
    if (selectedEl) {
      if (count === 0) {
        selectedEl.innerHTML = '<p class="text-xs text-slate-400 italic py-3 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">Chưa chọn câu hỏi nào</p>';
      } else {
        selectedEl.innerHTML = [...this.cauHoiDaChon].map((id, idx) => {
          const pts = Number(this.diemCauHoi[id]) || 0;
          return `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200/70">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-[10px] font-bold text-amber-800 bg-white w-5 h-5 rounded-md inline-grid place-items-center border border-amber-200 shrink-0">${idx + 1}</span>
                <span class="font-mono font-bold text-slate-800 truncate">${this.escapeHtml(id)}</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="font-mono font-bold text-amber-800">${pts.toFixed(1)}đ</span>
                <button type="button" onclick="window.uc02.toggleQuestion('${id}', false)" class="text-slate-400 hover:text-rose-600 cursor-pointer" title="Bỏ chọn">
                  <i class="fa-solid fa-xmark text-[11px]"></i>
                </button>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  }

  setQuestionScore(id, value) { this.diemCauHoi[id] = Number(value); this.updateCountPill(); }

  async submitForm(event) {
    event.preventDefault();
    const mode = document.getElementById('modal-dt-mode').value;
    const maDe = document.getElementById('modal-dt-made').value.trim();
    const maMon = document.getElementById('modal-dt-mon').value;
    const maLops = [...this.cacLopDaChon];
    const hocKy = document.getElementById('modal-dt-hocky').value;
    const namHoc = document.getElementById('modal-dt-namhoc').value.trim();
    const ngayThi = document.getElementById('modal-dt-ngaythi').value;
    const thoiLuong = Number(document.getElementById('modal-dt-thoiluong').value);
    const danhSachCauHoi = Array.from(this.cauHoiDaChon, maCauHoi => ({ maCauHoi, diemToiDa:Number(this.diemCauHoi[maCauHoi]) }));

    if (isNaN(thoiLuong) || thoiLuong < 30 || thoiLuong > 180) {
      window.app.toast('Thời lượng thi hợp lệ là từ 30 đến 180 phút!', 'error');
      return;
    }

    if (maLops.length === 0) {
      window.app.toast('Vui lòng chọn ít nhất một lớp áp dụng đề thi.', 'error');
      return;
    }

    if (danhSachCauHoi.length < 1 || danhSachCauHoi.length > 5) {
      window.app.toast(`Đề thi phải có từ 1 đến 5 câu hỏi (hiện tại đã chọn: ${danhSachCauHoi.length} câu)!`, 'error');
      return;
    }
    if(danhSachCauHoi.some(q=>!Number.isFinite(q.diemToiDa)||q.diemToiDa<=0)||Math.abs(danhSachCauHoi.reduce((s,q)=>s+q.diemToiDa,0)-10)>1e-7){window.app.toast('Phân bổ điểm theo bước 0,5 và bảo đảm tổng điểm đề bằng 10.', 'error');return;}

    try {
      let res, result;
      if (mode === 'create') {
        res = await fetch('/api/de-thi', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maDe, maMon, maLops, hocKy, namHoc, ngayThi, thoiLuong, danhSachCauHoi })
        });
      } else {
        res = await fetch(`/api/de-thi/${maDe}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maMon, maLops, hocKy, namHoc, ngayThi, thoiLuong, danhSachCauHoi })
        });
      }

      result = await res.json();
      if (result.success) {
        window.app.toast(result.message, 'success');
        this.closeModal();
        this.taiDanhSach();
        window.app.taiDashboardStats();
      } else {
        window.app.toast(result.message, result.ruleViolated ? 'error' : 'warning');
      }
    } catch (err) {
      window.app.toast('Lỗi lưu đề thi: ' + err.message, 'error');
    }
  }

  xacNhanXoa(maDe) {
    window.app.confirm(
      'Xóa đề thi?',
      `Bạn có chắc chắn muốn xóa đề thi '${maDe}'?`,
      async () => {
        try {
          const res = await fetch(`/api/de-thi/${maDe}`, { method: 'DELETE' });
          const result = await res.json();
          if (result.success) {
            window.app.toast(result.message, 'success');
            this.taiDanhSach();
            window.app.taiDashboardStats();
          } else {
            window.app.toast(result.message, result.ruleViolated ? 'error' : 'warning');
          }
        } catch (err) {
          window.app.toast('Lỗi xóa đề thi: ' + err.message, 'error');
        }
      }
    );
  }

  thongBaoKhoaQD2(maDe, soBai) {
    window.app.toast(
      `Đề thi '${maDe}' đã có kết quả chấm thi (${soBai} bài chấm). Hệ thống khóa chức năng sửa/xóa để bảo toàn kết quả thi của sinh viên!`,
      'error'
    );
  }
}

window.uc02 = new UC02Controller();
