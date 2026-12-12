/**
 * Controller Quản lý Ngân hàng câu hỏi
 */

class UC01Controller {
  constructor() {
    this.danhSach = [];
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

  getSortedList() {
    const list = [...this.danhSach];
    const { key, dir } = this.sort;
    if (!key) return list;
    const factor = dir === 'asc' ? 1 : -1;
    const diffRank = { 'Dễ': 1, 'Trung Bình': 2, 'Phức Tạp': 3, 'Khó': 4 };
    list.sort((a, b) => {
      let cmp = 0;
      if (key === 'doKho') {
        cmp = (diffRank[a.doKho] || 0) - (diffRank[b.doKho] || 0);
      } else if (key === 'trangThai') {
        cmp = Number(a.soLanDung || 0) - Number(b.soLanDung || 0);
      } else if (key === 'ngayTao') {
        cmp = String(a.ngayTao || '').localeCompare(String(b.ngayTao || ''));
      } else {
        cmp = String(a[key] || '').localeCompare(String(b[key] || ''), 'vi', { numeric: true, sensitivity: 'base' });
      }
      return cmp * factor;
    });
    return list;
  }

  updateSortHeaders() {
    document.querySelectorAll('[data-ch-sort]').forEach((btn) => {
      const isCurrent = btn.dataset.chSort === this.sort.key;
      btn.classList.toggle('is-active', isCurrent);
      const icon = btn.querySelector('.th-sort-icon');
      if (icon) {
        icon.className = `fa-solid ${isCurrent ? (this.sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} th-sort-icon`;
      }
    });
  }

  async taiDanhSach() {
    const maMon = document.getElementById('ch-filter-mon')?.value || '';
    const doKho = document.getElementById('ch-filter-dokho')?.value || '';
    const tuKhoa = document.getElementById('ch-filter-search')?.value || '';

    const params = new URLSearchParams();
    if (maMon) params.append('maMon', maMon);
    if (doKho) params.append('doKho', doKho);
    if (tuKhoa) params.append('tuKhoa', tuKhoa);

    try {
      const res = await fetch(`/api/cau-hoi?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        this.danhSach = data.data;
        this.render();
      } else {
        window.app.toast(data.message, 'error');
      }
    } catch (err) {
      window.app.toast('Lỗi tải câu hỏi: ' + err.message, 'error');
    }
  }

  render() {
    const countEl = document.getElementById('ch-total-count');
    if (countEl) countEl.textContent = `${this.danhSach.length} câu hỏi`;

    this.updateSortHeaders();
    this.renderTable();
  }

  renderTable() {
    const tbody = document.getElementById('ch-table-body');
    if (!tbody) return;

    const items = this.getSortedList();
    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="py-14 text-center text-slate-400">Không tìm thấy câu hỏi nào phù hợp.</td></tr>';
      return;
    }

    tbody.innerHTML = items.map((item) => {
      let badgeClass = 'badge-medium';
      if (item.doKho === 'Dễ') badgeClass = 'badge-easy';
      else if (item.doKho === 'Phức Tạp') badgeClass = 'badge-complex';
      else if (item.doKho === 'Khó') badgeClass = 'badge-hard';

      const isLocked = item.daDungTrongDe;
      const safeId = this.escapeHtml(item.maCauHoi);
      return `
        <tr class="dt-table-row">
          <td class="py-3 px-5">
            <div class="flex items-center gap-3">
              <i class="fa-regular fa-file-lines ch-question-icon" aria-hidden="true"></i>
              <div class="min-w-0">
                <button type="button" onclick="window.uc01.openEditModal('${safeId}')" class="row-title-btn">
                  <span>${safeId}</span>
                  ${isLocked ? `<i class="fa-solid fa-lock row-lock-icon" title="Đang dùng trong đề: ${this.escapeHtml(item.danhSachMaDe || '')}"></i>` : ''}
                </button>
                <span class="ch-question-mobile-meta">${this.escapeHtml(item.tenMon)} · ${this.escapeHtml(item.doKho)} · ${this.formatDate(item.ngayTao)} · ${isLocked ? `Đang dùng (${item.soLanDung})` : 'Sẵn sàng sử dụng'}</span>
              </div>
            </div>
          </td>
          <td class="py-3 px-4">
            <span class="block font-semibold text-slate-700">${this.escapeHtml(item.tenMon)}</span>
          </td>
          <td class="py-3 px-4 text-center">
            <span class="px-2 py-0.5 rounded text-[11px] font-bold ${badgeClass}">${this.escapeHtml(item.doKho)}</span>
          </td>
          <td class="py-3 px-4 text-center">
            ${isLocked ? `<span class="dt-status dt-status-locked">Đang dùng (${item.soLanDung})</span>` : '<span class="dt-status dt-status-ready">Sẵn sàng sử dụng</span>'}
          </td>
          <td class="py-3 px-4 text-center text-slate-500">${this.formatDate(item.ngayTao)}</td>
        </tr>
      `;
    }).join('');
  }

  resetFilter() {
    const s = document.getElementById('ch-filter-search');
    const m = document.getElementById('ch-filter-mon');
    const d = document.getElementById('ch-filter-dokho');
    if (s) s.value = '';
    if (m) m.value = '';
    if (d) d.value = '';
    this.taiDanhSach();
  }

  showFormView(topbarTitle) {
    if (window.app?.currentTab !== 'cauhoi') {
      window.app?.switchTab('cauhoi');
    }
    const listPage = document.getElementById('cauhoi-list-page');
    const formPage = document.getElementById('cauhoi-form-page');
    if (listPage) listPage.classList.add('hidden');
    if (formPage) formPage.classList.remove('hidden');
    const titleEl = document.getElementById('topbar-title');
    if (titleEl && topbarTitle) titleEl.textContent = topbarTitle;
    const main = document.querySelector('.workspace-main');
    if (main) main.scrollTop = 0;
  }

  showListView() {
    const listPage = document.getElementById('cauhoi-list-page');
    const formPage = document.getElementById('cauhoi-form-page');
    if (formPage) formPage.classList.add('hidden');
    if (listPage) listPage.classList.remove('hidden');
  }

  setFormReadOnly(locked) {
    this.isReadOnly = Boolean(locked);
    ['modal-ch-mon', 'modal-ch-dokho', 'modal-ch-noidung', 'modal-ch-dapan'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = this.isReadOnly;
    });
    document.querySelectorAll('#ch-diff-pills .editor-diff-pill').forEach((btn) => {
      btn.disabled = this.isReadOnly;
      btn.classList.toggle('opacity-60', this.isReadOnly);
    });
    const submitBtn = document.getElementById('ch-submit-btn');
    if (submitBtn) submitBtn.classList.toggle('hidden', this.isReadOnly);
  }

  setDifficulty(val) {
    if (this.isReadOnly) return;
    const sel = document.getElementById('modal-ch-dokho');
    if (sel) sel.value = val;
    this.syncDifficultyPills();
  }

  syncDifficultyPills() {
    const val = document.getElementById('modal-ch-dokho')?.value || 'Trung Bình';
    document.querySelectorAll('#ch-diff-pills .editor-diff-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === val);
    });
  }

  updateCharCounts() {
    const nd = document.getElementById('modal-ch-noidung')?.value || '';
    const da = document.getElementById('modal-ch-dapan')?.value || '';
    const ndEl = document.getElementById('ch-noidung-count');
    const daEl = document.getElementById('ch-dapan-count');
    if (ndEl) ndEl.textContent = `${nd.length} ký tự`;
    if (daEl) daEl.textContent = `${da.length} ký tự`;
  }

  openCreateModal() {
    this.editingItem = null;
    this.setFormReadOnly(false);
    document.getElementById('modal-ch-title').textContent = 'Soạn câu hỏi mới';
    const btnSpan = document.querySelector('#ch-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Lưu câu hỏi';
    document.getElementById('ch-edit-danger-zone')?.classList.add('hidden');
    document.getElementById('modal-ch-mode').value = 'create';
    document.getElementById('modal-ch-made').value = '';
    document.getElementById('modal-ch-made').removeAttribute('readonly');
    document.getElementById('modal-ch-mon').removeAttribute('disabled');
    document.getElementById('modal-ch-dokho').value = 'Trung Bình';
    document.getElementById('modal-ch-noidung').value = '';
    document.getElementById('modal-ch-dapan').value = '';

    this.syncDifficultyPills();
    this.updateCharCounts();
    this.showFormView('Soạn câu hỏi mới');
    setTimeout(() => document.getElementById('modal-ch-made')?.focus(), 50);
  }

  async openEditModal(maCauHoi) {
    try {
      const res = await fetch(`/api/cau-hoi/${maCauHoi}`);
      const data = await res.json();
      if (!data.success) {
        window.app.toast(data.message, 'error');
        return;
      }

      const item = data.data;
      this.editingItem = item;
      const isLocked = Boolean(item.daDungTrongDe);
      this.setFormReadOnly(isLocked);
      document.getElementById('modal-ch-title').textContent = isLocked ? `Chi tiết câu hỏi ${item.maCauHoi}` : `Chỉnh sửa câu hỏi ${item.maCauHoi}`;
      const btnSpan = document.querySelector('#ch-submit-btn span');
      if (btnSpan) btnSpan.textContent = 'Lưu thay đổi';
      document.getElementById('modal-ch-mode').value = 'edit';
      document.getElementById('modal-ch-made').value = item.maCauHoi;
      document.getElementById('modal-ch-made').setAttribute('readonly', 'true');
      document.getElementById('modal-ch-mon').value = item.maMon;
      document.getElementById('modal-ch-dokho').value = item.doKho;
      document.getElementById('modal-ch-noidung').value = item.noiDung;
      document.getElementById('modal-ch-dapan').value = item.dapAn || '';

      const dangerZone = document.getElementById('ch-edit-danger-zone');
      const deleteBtn = document.getElementById('ch-delete-btn');
      const lockNotice = document.getElementById('ch-lock-notice');
      const lockText = document.getElementById('ch-lock-notice-text');
      if (dangerZone) dangerZone.classList.remove('hidden');
      if (isLocked) {
        deleteBtn?.classList.add('hidden');
        lockNotice?.classList.remove('hidden');
        if (lockText) {
          lockText.textContent = `Câu hỏi đang dùng trong đề [${item.danhSachMaDe || ''}] — đã khóa chỉnh sửa và xóa (QĐ1).`;
        }
      } else {
        deleteBtn?.classList.remove('hidden');
        lockNotice?.classList.add('hidden');
      }

      this.syncDifficultyPills();
      this.updateCharCounts();
      this.showFormView('Chỉnh sửa câu hỏi');
    } catch (err) {
      window.app.toast('Lỗi mở câu hỏi: ' + err.message, 'error');
    }
  }

  closeModal() {
    const formPage = document.getElementById('cauhoi-form-page');
    if (!formPage || formPage.classList.contains('hidden')) return;
    this.showListView();
    if (window.app?.currentTab === 'cauhoi') {
      const titleEl = document.getElementById('topbar-title');
      if (titleEl) titleEl.textContent = 'Câu hỏi';
    }
  }

  async submitForm(event) {
    event.preventDefault();
    if (this.isReadOnly) return;
    const mode = document.getElementById('modal-ch-mode').value;
    const maCauHoi = document.getElementById('modal-ch-made').value.trim();
    const maMon = document.getElementById('modal-ch-mon').value;
    const doKho = document.getElementById('modal-ch-dokho').value;
    const noiDung = document.getElementById('modal-ch-noidung').value.trim();
    const dapAn = document.getElementById('modal-ch-dapan').value.trim();

    if (!maMon || !doKho || !noiDung || !dapAn) {
      window.app.toast('Vui lòng nhập môn học, độ khó, nội dung và đáp án đúng!', 'warning');
      return;
    }

    try {
      let res, result;
      if (mode === 'create') {
        res = await fetch('/api/cau-hoi', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maCauHoi, maMon, doKho, noiDung, dapAn })
        });
      } else {
        res = await fetch(`/api/cau-hoi/${maCauHoi}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maMon, doKho, noiDung, dapAn })
        });
      }

      result = await res.json();
      if (result.success) {
        window.app.toast(result.message, 'success');
        this.closeModal();
        if (mode === 'create') {
          this.resetFilter();
        } else {
          this.taiDanhSach();
        }
        window.app.taiDashboardStats();
      } else {
        window.app.toast(result.message, 'warning');
      }
    } catch (err) {
      window.app.toast('Lỗi gửi yêu cầu: ' + err.message, 'error');
    }
  }

  xoaTuTrangSua() {
    if (!this.editingItem?.maCauHoi) return;
    if (this.editingItem.daDungTrongDe) {
      this.thongBaoKhoa(this.editingItem.maCauHoi, this.editingItem.danhSachMaDe);
      return;
    }
    this.xacNhanXoa(this.editingItem.maCauHoi, true);
  }

  xacNhanXoa(maCauHoi, closeAfter = false) {
    window.app.confirm(
      'Xóa câu hỏi?',
      `Bạn có chắc chắn muốn xóa câu hỏi '${maCauHoi}' khỏi ngân hàng?`,
      async () => {
        try {
          const res = await fetch(`/api/cau-hoi/${maCauHoi}`, { method: 'DELETE' });
          const result = await res.json();
          if (result.success) {
            window.app.toast(result.message, 'success');
            if (closeAfter) this.closeModal();
            this.taiDanhSach();
            window.app.taiDashboardStats();
          } else {
            window.app.toast(result.message, 'warning');
          }
        } catch (err) {
          window.app.toast('Lỗi xóa câu hỏi: ' + err.message, 'error');
        }
      }
    );
  }

  thongBaoKhoa(maCauHoi, danhSachDe) {
    window.app.toast(
      `Câu hỏi '${maCauHoi}' hiện đang nằm trong đề thi [${danhSachDe}]. Không thể xóa câu hỏi đang được dùng trong đề thi.`,
      'warning'
    );
  }

  formatDate(value) {
    if (!value) return '—';
    const [year, month, day] = String(value).slice(0, 10).split('-');
    return year && month && day ? `${day}/${month}/${year}` : '—';
  }

  escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

window.uc01 = new UC01Controller();
