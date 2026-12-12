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
    this.classSearch = '';
    this.currentStep = 1;
    this.sort = { key: null, dir: 'asc' };
    this.editingItem = null;
    this.isReadOnly = false;
  }

  toggleSort(key) {
    if (this.sort.key === key) {
      this.sort.dir = this.sort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sort.key = key;
      this.sort.dir = 'asc';
    }
    this.render();
  }

  getSortedList(items) {
    const list = [...items];
    const { key, dir } = this.sort;
    if (!key) return list;
    const factor = dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (key === 'trangThai') {
        cmp = Number(a.soBaiCham || 0) - Number(b.soBaiCham || 0);
      } else if (key === 'ngayThi') {
        cmp = String(a.ngayThi || '').localeCompare(String(b.ngayThi || ''));
      } else {
        cmp = String(a[key] || '').localeCompare(String(b[key] || ''), 'vi', { numeric: true, sensitivity: 'base' });
      }
      return cmp * factor;
    });
    return list;
  }

  updateSortHeaders() {
    document.querySelectorAll('[data-dt-sort]').forEach((btn) => {
      const isCurrent = btn.dataset.dtSort === this.sort.key;
      btn.classList.toggle('is-active', isCurrent);
      const icon = btn.querySelector('.th-sort-icon');
      if (icon) {
        icon.className = `fa-solid ${isCurrent ? (this.sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} th-sort-icon`;
      }
    });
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
    if (this.isReadOnly) return;
    const input = document.getElementById('modal-dt-thoiluong');
    if (input) input.value = String(minutes);
  }

  autoDistributeScores() {
    if (this.isReadOnly) return;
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

    this.updateSortHeaders();
    this.renderTable();
  }

  renderTable() {
    const tbody = document.getElementById('dt-table-body');
    if (!tbody) return;
    const items = this.getSortedList(this.getFilteredList());

    if (items.length === 0) {
      const message = this.searchTerm ? 'Không tìm thấy đề thi phù hợp.' : 'Chưa có đề thi nào.';
      tbody.innerHTML = `<tr><td colspan="5" class="py-14 text-center text-slate-400">${message}</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map((item) => {
      const isGraded = item.daCoKetQuaCham;
      const safeMaDe = this.escapeHtml(item.maDe);

      return `
        <tr class="dt-table-row">
          <td class="py-3 px-5">
            <div class="flex items-center gap-3">
              <i class="fa-regular fa-file-lines dt-exam-icon" aria-hidden="true"></i>
              <div class="min-w-0">
                <button type="button" onclick="window.uc02.openEditModal('${safeMaDe}')" class="row-title-btn">
                  <span>${safeMaDe}</span>
                  ${isGraded ? `<i class="fa-solid fa-lock row-lock-icon" title="Đề đã có ${item.soBaiCham} bài chấm — đã khóa chỉnh sửa"></i>` : ''}
                </button>
                <span class="block text-[11px] text-slate-500">${this.escapeHtml(item.tenMon)}</span>
                <span class="block text-[10px] text-slate-400">${(item.cacLop || []).map((lop) => this.escapeHtml(lop.maLop)).join(' · ') || this.escapeHtml(item.maLop || 'Chưa gán lớp')}</span>
              </div>
            </div>
          </td>
          <td class="py-3 px-4 text-center text-slate-600">${this.escapeHtml(item.hocKy)}</td>
          <td class="py-3 px-4 text-center text-slate-600">${this.escapeHtml(item.namHoc)}</td>
          <td class="py-3 px-4 text-center text-slate-600">${this.escapeHtml(item.ngayThi)}</td>
          <td class="py-3 px-4 text-center">
            ${isGraded ? `<span class="dt-status dt-status-done">Đã chấm (${item.soBaiCham})</span>` : `<span class="dt-status dt-status-pending">Chưa chấm</span>`}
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

  setFormReadOnly(locked) {
    this.isReadOnly = Boolean(locked);
    ['modal-dt-mon', 'modal-dt-hocky', 'modal-dt-namhoc', 'modal-dt-ngaythi', 'modal-dt-thoiluong'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = this.isReadOnly;
    });
    document.querySelectorAll('#dethi-form-page .editor-preset-chip').forEach((btn) => {
      btn.disabled = this.isReadOnly;
      btn.classList.toggle('opacity-50', this.isReadOnly);
    });
    const selectAll = document.getElementById('dt-class-select-all');
    if (selectAll) selectAll.disabled = this.isReadOnly;
    const submitBtn = document.getElementById('dt-submit-btn');
    if (submitBtn) submitBtn.classList.toggle('hidden', this.isReadOnly);
  }

  validateStep(step) {
    if (this.isReadOnly) return true;

    if (step === 1) {
      const maDeEl = document.getElementById('modal-dt-made');
      const maMonEl = document.getElementById('modal-dt-mon');
      const namHocEl = document.getElementById('modal-dt-namhoc');
      const ngayThiEl = document.getElementById('modal-dt-ngaythi');
      const thoiLuongEl = document.getElementById('modal-dt-thoiluong');

      const maDe = maDeEl?.value.trim() || '';
      const maMon = maMonEl?.value || '';
      const namHoc = namHocEl?.value.trim() || '';
      const ngayThi = ngayThiEl?.value || '';
      const thoiLuong = Number(thoiLuongEl?.value);

      if (!maDe) {
        window.app.toast('Vui lòng nhập mã đề thi.', 'warning');
        maDeEl?.focus();
        return false;
      }
      if (!maMon) {
        window.app.toast('Vui lòng chọn môn thi.', 'warning');
        maMonEl?.focus();
        return false;
      }
      if (!namHoc) {
        window.app.toast('Vui lòng nhập năm học.', 'warning');
        namHocEl?.focus();
        return false;
      }
      if (!ngayThi) {
        window.app.toast('Vui lòng chọn ngày thi.', 'warning');
        ngayThiEl?.focus();
        return false;
      }
      if (isNaN(thoiLuong) || thoiLuong < 30 || thoiLuong > 180) {
        window.app.toast('Thời lượng thi hợp lệ là từ 30 đến 180 phút!', 'error');
        thoiLuongEl?.focus();
        return false;
      }
      return true;
    }

    if (step === 2) {
      if (this.cacLopDaChon.size === 0) {
        window.app.toast('Vui lòng chọn ít nhất một lớp áp dụng đề thi.', 'warning');
        return false;
      }
      return true;
    }

    return true;
  }

  goToStep(targetStep) {
    const next = Math.max(1, Math.min(3, Number(targetStep) || 1));
    if (next > this.currentStep && !this.isReadOnly) {
      for (let s = this.currentStep; s < next; s++) {
        if (!this.validateStep(s)) {
          this.currentStep = s;
          this.renderStepUI();
          return;
        }
      }
    }
    this.currentStep = next;
    this.renderStepUI();
    const main = document.querySelector('.workspace-main');
    if (main) main.scrollTop = 0;
  }

  nextStep() {
    this.goToStep(this.currentStep + 1);
  }

  prevStep() {
    this.goToStep(this.currentStep - 1);
  }

  renderStepUI() {
    for (let s = 1; s <= 3; s++) {
      const pane = document.getElementById(`dt-step-${s}`);
      if (pane) pane.classList.toggle('hidden', s !== this.currentStep);

      const navBtn = document.querySelector(`[data-dt-step-nav="${s}"]`);
      if (navBtn) {
        const isActive = s === this.currentStep;
        const isDone = s < this.currentStep;
        navBtn.classList.toggle('is-active', isActive);
        navBtn.classList.toggle('is-done', isDone);
        navBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        const badge = navBtn.querySelector('.dt-wizard-num');
        if (badge) {
          badge.innerHTML = isDone ? '<i class="fa-solid fa-check text-[11px]"></i>' : String(s);
        }
      }

      const line = document.querySelector(`[data-dt-step-line="${s}"]`);
      if (line) line.classList.toggle('is-done', s < this.currentStep);
    }

    if (this.currentStep === 2) {
      this.renderClassTable();
    } else if (this.currentStep === 3) {
      this.renderStep3Summary();
      this.renderQuestionPicker();
    }
  }

  renderStep3Summary() {
    const el = document.getElementById('dt-step3-summary');
    if (!el) return;
    const maDe = document.getElementById('modal-dt-made')?.value.trim() || '--';
    const monSelect = document.getElementById('modal-dt-mon');
    const monText = monSelect?.selectedOptions?.[0]?.textContent || monSelect?.value || '--';
    const hocKy = document.getElementById('modal-dt-hocky')?.value || '';
    const namHoc = document.getElementById('modal-dt-namhoc')?.value.trim() || '';
    const thoiLuong = document.getElementById('modal-dt-thoiluong')?.value || '--';
    const lopCount = this.cacLopDaChon.size;
    const lopPreview = [...this.cacLopDaChon].slice(0, 3).map((code) => this.escapeHtml(code)).join(', ');
    const moreLops = lopCount > 3 ? ` +${lopCount - 3}` : '';

    el.innerHTML = `
      <span><strong class="font-mono text-slate-900">${this.escapeHtml(maDe)}</strong></span>
      <span><i class="fa-solid fa-book-open text-amber-700 mr-1.5"></i>${this.escapeHtml(monText)}</span>
      <span><i class="fa-regular fa-clock text-amber-700 mr-1.5"></i>${this.escapeHtml(String(thoiLuong))} phút · ${this.escapeHtml(hocKy)} (${this.escapeHtml(namHoc)})</span>
      <span><i class="fa-solid fa-users text-amber-700 mr-1.5"></i>${lopCount} lớp${lopPreview ? ` (${lopPreview}${moreLops})` : ''}</span>
    `;
  }

  async openCreateModal() {
    this.editingItem = null;
    this.setFormReadOnly(false);
    document.getElementById('modal-dt-title').textContent = 'Tạo đề thi mới';
    const btnSpan = document.querySelector('#dt-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Tạo đề thi';
    document.getElementById('dt-preview-btn')?.classList.add('hidden');
    document.getElementById('dt-delete-btn')?.classList.add('hidden');
    document.getElementById('dt-lock-badge')?.classList.add('hidden');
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

    this.currentStep = 1;
    this.renderStepUI();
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
      this.editingItem = item;
      const isLocked = Boolean(item.daCoKetQuaCham);
      this.setFormReadOnly(isLocked);

      document.getElementById('modal-dt-title').textContent = isLocked ? `Chi tiết đề thi ${item.maDe}` : `Chỉnh sửa đề thi ${item.maDe}`;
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

      document.getElementById('dt-preview-btn')?.classList.remove('hidden');
      const deleteBtn = document.getElementById('dt-delete-btn');
      const lockBadge = document.getElementById('dt-lock-badge');
      const lockBadgeText = document.getElementById('dt-lock-badge-text');
      if (isLocked) {
        deleteBtn?.classList.add('hidden');
        lockBadge?.classList.remove('hidden');
        if (lockBadgeText) lockBadgeText.textContent = `Đã khóa · ${item.soBaiCham} bài chấm`;
      } else {
        deleteBtn?.classList.remove('hidden');
        lockBadge?.classList.add('hidden');
      }

      this.cauHoiDaChon = new Set(item.cauHois.map(c => c.maCauHoi));
      this.diemCauHoi = Object.fromEntries(item.cauHois.map(c => [c.maCauHoi, Number(c.diemToiDa)]));
      this.pickerSearch = '';
      const pickerSearchInput = document.getElementById('dt-q-search');
      if (pickerSearchInput) pickerSearchInput.value = '';

      this.currentStep = 1;
      this.renderStepUI();
      this.showFormView(isLocked ? 'Chi tiết đề thi' : 'Chỉnh sửa đề thi');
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

  setClassSearch(value) {
    this.classSearch = value.trim().toLocaleLowerCase('vi');
    this.renderClassTable();
  }

  getFilteredClasses() {
    const classes = window.app.lops || [];
    if (!this.classSearch) return classes;
    return classes.filter((lop) => {
      const gvNames = (lop.giangViens || []).map((g) => g.hoTen).join(' ');
      return `${lop.maLop} ${lop.tenLop} ${gvNames}`.toLocaleLowerCase('vi').includes(this.classSearch);
    });
  }

  populateClassSelect(selectedValues = []) {
    this.cacLopDaChon = new Set(selectedValues);
    this.classSearch = '';
    const searchInput = document.getElementById('dt-class-search');
    if (searchInput) searchInput.value = '';
    this.renderClassTable();
  }

  renderClassTable() {
    const tbody = document.getElementById('modal-dt-lops-tbody');
    const selectAll = document.getElementById('dt-class-select-all');
    if (!tbody) return;

    const allClasses = window.app.lops || [];
    const filtered = this.getFilteredClasses();

    if (!allClasses.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="py-10 text-center text-amber-700">Chưa có lớp nào được phân công cho bạn.</td></tr>';
      if (selectAll) {
        selectAll.checked = false;
        selectAll.indeterminate = false;
        selectAll.disabled = true;
      }
      this.updateClassCount();
      return;
    }

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="py-10 text-center text-slate-400">Không tìm thấy lớp phù hợp với từ khóa.</td></tr>';
      if (selectAll) {
        selectAll.checked = false;
        selectAll.indeterminate = false;
        selectAll.disabled = this.isReadOnly;
      }
      this.updateClassCount();
      return;
    }

    tbody.innerHTML = filtered.map((lop) => {
      const checked = this.cacLopDaChon.has(lop.maLop);
      const safeCode = this.escapeHtml(lop.maLop);
      const safeName = this.escapeHtml(lop.tenLop || '');
      const studentCount = Number(lop.soSinhVien || 0);
      return `
        <tr class="${checked ? 'is-selected' : ''} ${this.isReadOnly ? 'is-readonly' : ''}" onclick="window.uc02.toggleClassRow('${safeCode}')">
          <td class="py-2.5 px-4 text-center" onclick="event.stopPropagation()">
            <input type="checkbox" value="${safeCode}" ${checked ? 'checked' : ''} ${this.isReadOnly ? 'disabled' : ''} onchange="window.uc02.toggleClass('${safeCode}', this.checked)" class="w-4 h-4 accent-amber-700 rounded cursor-pointer">
          </td>
          <td class="py-2.5 px-4 font-mono font-bold text-slate-800">${safeCode}</td>
          <td class="py-2.5 px-4 text-slate-700 font-medium">${safeName}</td>
          <td class="py-2.5 px-4 text-center text-slate-500">${studentCount} sinh viên</td>
        </tr>
      `;
    }).join('');

    if (selectAll) {
      const selectedInView = filtered.filter((l) => this.cacLopDaChon.has(l.maLop)).length;
      selectAll.disabled = this.isReadOnly;
      selectAll.checked = selectedInView > 0 && selectedInView === filtered.length;
      selectAll.indeterminate = selectedInView > 0 && selectedInView < filtered.length;
    }

    this.updateClassCount();
  }

  toggleClassRow(maLop) {
    if (this.isReadOnly) return;
    this.toggleClass(maLop, !this.cacLopDaChon.has(maLop));
  }

  toggleClass(maLop, checked) {
    if (this.isReadOnly) return;
    if (checked) this.cacLopDaChon.add(maLop);
    else this.cacLopDaChon.delete(maLop);
    this.renderClassTable();
  }

  toggleAllVisibleClasses(checked) {
    if (this.isReadOnly) return;
    this.getFilteredClasses().forEach((lop) => {
      if (checked) this.cacLopDaChon.add(lop.maLop);
      else this.cacLopDaChon.delete(lop.maLop);
    });
    this.renderClassTable();
  }

  updateClassCount() {
    const count = document.getElementById('modal-dt-class-count');
    if (count) count.textContent = `Đã chọn ${this.cacLopDaChon.size} lớp`;

    const chips = document.getElementById('dt-selected-classes-chips');
    if (!chips) return;
    if (this.cacLopDaChon.size === 0) {
      chips.classList.add('hidden');
      chips.innerHTML = '';
      return;
    }
    chips.classList.remove('hidden');
    chips.innerHTML = [...this.cacLopDaChon].map((code) => {
      const safeCode = this.escapeHtml(code);
      return `
        <span class="dt-class-chip">
          <span class="font-mono">${safeCode}</span>
          ${this.isReadOnly ? '' : `<button type="button" onclick="window.uc02.toggleClass('${safeCode}', false)" aria-label="Bỏ chọn ${safeCode}"><i class="fa-solid fa-xmark text-[10px]"></i></button>`}
        </span>
      `;
    }).join('');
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
        const validIds = new Set(this.cauHoiTheoMon.map((q) => q.maCauHoi));
        [...this.cauHoiDaChon].forEach((id) => {
          if (!validIds.has(id)) {
            this.cauHoiDaChon.delete(id);
            delete this.diemCauHoi[id];
          }
        });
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
        <label class="editor-q-item ${isChecked ? 'is-selected' : ''} ${this.isReadOnly ? 'opacity-85 cursor-default' : ''}">
          <input type="checkbox" value="${this.escapeHtml(ch.maCauHoi)}" ${isChecked ? 'checked' : ''} ${this.isReadOnly ? 'disabled' : ''} onchange="window.uc02.toggleQuestion('${ch.maCauHoi}', this.checked)" class="mt-1 w-4 h-4 accent-amber-700 rounded cursor-pointer shrink-0">
          <div class="flex-1 min-w-0 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
              <div class="flex items-center gap-2">
                <span class="font-mono font-bold text-slate-800">${this.escapeHtml(ch.maCauHoi)}</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${badgeClass}">${this.escapeHtml(ch.doKho)}</span>
              </div>
              ${isChecked ? `
                <div class="flex items-center gap-1.5 bg-amber-50 border border-amber-200/80 rounded-lg px-2 py-1" onclick="event.stopPropagation()">
                  <span class="text-[11px] font-semibold text-amber-900">Điểm:</span>
                  <input type="number" min="0.5" max="10" step="0.5" value="${this.diemCauHoi[ch.maCauHoi] ?? ''}" ${this.isReadOnly ? 'disabled' : ''} oninput="window.uc02.setQuestionScore('${ch.maCauHoi}', this.value)" class="w-16 px-1.5 py-0.5 text-xs font-mono font-bold text-center text-slate-900 bg-white border border-amber-300 rounded-md focus:outline-none focus:border-amber-600">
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
                ${this.isReadOnly ? '' : `<button type="button" onclick="window.uc02.toggleQuestion('${id}', false)" class="text-slate-400 hover:text-rose-600 cursor-pointer" title="Bỏ chọn"><i class="fa-solid fa-xmark text-[11px]"></i></button>`}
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
    if (this.isReadOnly) return;

    if (this.currentStep < 3) {
      this.nextStep();
      return;
    }

    if (!this.validateStep(1)) {
      this.currentStep = 1;
      this.renderStepUI();
      return;
    }
    if (!this.validateStep(2)) {
      this.currentStep = 2;
      this.renderStepUI();
      return;
    }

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

  xemDeTuTrangSua() {
    if (!this.editingItem?.maDe) return;
    window.uc04?.xemChiTietDe(this.editingItem.maDe);
  }

  xoaTuTrangSua() {
    if (!this.editingItem?.maDe) return;
    if (this.editingItem.daCoKetQuaCham) {
      this.thongBaoKhoaQD2(this.editingItem.maDe, this.editingItem.soBaiCham);
      return;
    }
    this.xacNhanXoa(this.editingItem.maDe, true);
  }

  xacNhanXoa(maDe, closeAfter = false) {
    window.app.confirm(
      'Xóa đề thi?',
      `Bạn có chắc chắn muốn xóa đề thi '${maDe}'?`,
      async () => {
        try {
          const res = await fetch(`/api/de-thi/${maDe}`, { method: 'DELETE' });
          const result = await res.json();
          if (result.success) {
            window.app.toast(result.message, 'success');
            if (closeAfter) this.closeModal();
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
