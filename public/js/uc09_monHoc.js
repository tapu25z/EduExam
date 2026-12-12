/**
 * Controller cho Quản lý Môn học của Tổ chức (chỉ Quản lý)
 */

class UC09Controller {
  constructor() {
    this.rows = [];
    this.searchTerm = '';
    this.sort = { key: null, dir: 'asc' };
    this.editingSubject = null;
  }

  escape(v = '') {
    const d = document.createElement('div');
    d.textContent = v;
    return d.innerHTML;
  }

  setSearchTerm(value) {
    this.searchTerm = value.trim().toLocaleLowerCase('vi');
    this.render();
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

  updateSortHeaders() {
    document.querySelectorAll('[data-mh-sort]').forEach((btn) => {
      const isCurrent = btn.dataset.mhSort === this.sort.key;
      btn.classList.toggle('is-active', isCurrent);
      const icon = btn.querySelector('.th-sort-icon');
      if (icon) {
        icon.className = `fa-solid ${isCurrent ? (this.sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} th-sort-icon`;
      }
    });
  }

  getFilteredAndSortedRows() {
    let list = this.searchTerm
      ? this.rows.filter((m) => `${m.maMon} ${m.tenMon}`.toLocaleLowerCase('vi').includes(this.searchTerm))
      : [...this.rows];

    const { key, dir } = this.sort;
    if (key) {
      const factor = dir === 'asc' ? 1 : -1;
      list.sort((a, b) => {
        let cmp = 0;
        if (key === 'soCauHoi' || key === 'soDeThi') {
          cmp = Number(a[key] || 0) - Number(b[key] || 0);
        } else {
          cmp = String(a[key] || '').localeCompare(String(b[key] || ''), 'vi', { numeric: true, sensitivity: 'base' });
        }
        return cmp * factor;
      });
    }
    return list;
  }

  async load() {
    this.showListView();
    try {
      const res = await fetch('/api/mon-hoc');
      const result = await res.json();
      if (!result.success) return window.app.toast(result.message, 'error');
      this.rows = result.data;
      this.render();
    } catch (err) {
      window.app.toast('Lỗi tải môn học: ' + err.message, 'error');
    }
  }

  render() {
    this.updateSortHeaders();
    const tbody = document.getElementById('subject-list');
    const countEl = document.getElementById('monhoc-count');
    if (!tbody) return;

    const items = this.getFilteredAndSortedRows();
    if (countEl) {
      countEl.textContent = this.searchTerm ? `${items.length}/${this.rows.length} môn học` : `${this.rows.length} môn học`;
    }

    if (!items.length) {
      const msg = this.searchTerm ? 'Không tìm thấy môn học phù hợp.' : 'Tổ chức chưa có môn học nào.';
      tbody.innerHTML = `<tr><td colspan="4" class="py-12 text-center text-slate-400">${msg}</td></tr>`;
      return;
    }

    tbody.innerHTML = items
      .map((m) => {
        const isLockedDelete = Number(m.soCauHoi || 0) > 0 || Number(m.soDeThi || 0) > 0;
        const encoded = encodeURIComponent(m.maMon);
        return `
        <tr class="dt-table-row">
          <td class="py-3 px-4">
            <button type="button" onclick="window.uc09.openEdit('${encoded}')" class="row-title-btn font-mono">
              <span>${this.escape(m.maMon)}</span>
              ${isLockedDelete ? '<i class="fa-solid fa-lock row-lock-icon" title="Môn học đã có câu hỏi hoặc đề thi — không thể xóa"></i>' : ''}
            </button>
          </td>
          <td class="py-3 px-4">
            <button type="button" onclick="window.uc09.openEdit('${encoded}')" class="row-title-btn">
              <span>${this.escape(m.tenMon)}</span>
            </button>
          </td>
          <td class="py-3 px-4 text-center font-mono text-slate-700">${m.soCauHoi || 0}</td>
          <td class="py-3 px-4 text-center font-mono text-slate-700">${m.soDeThi || 0}</td>
        </tr>`;
      })
      .join('');
  }

  showFormView(topbarTitle) {
    const listPage = document.getElementById('monhoc-list-page');
    const formPage = document.getElementById('monhoc-form-page');
    if (listPage) listPage.classList.add('hidden');
    if (formPage) formPage.classList.remove('hidden');
    const titleEl = document.getElementById('topbar-title');
    if (titleEl && topbarTitle) titleEl.textContent = topbarTitle;
    const main = document.querySelector('.workspace-main');
    if (main) main.scrollTop = 0;
  }

  showListView() {
    const listPage = document.getElementById('monhoc-list-page');
    const formPage = document.getElementById('monhoc-form-page');
    if (formPage) formPage.classList.add('hidden');
    if (listPage) listPage.classList.remove('hidden');
  }

  openCreate() {
    this.editingSubject = null;
    document.getElementById('subject-modal-title').textContent = 'Thêm môn học mới';
    const btnSpan = document.querySelector('#subject-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Thêm môn học';
    document.getElementById('subject-mode').value = 'create';
    document.getElementById('subject-code').value = '';
    document.getElementById('subject-code').readOnly = false;
    document.getElementById('subject-name').value = '';
    document.getElementById('subject-delete-btn')?.classList.add('hidden');
    document.getElementById('subject-lock-badge')?.classList.add('hidden');
    this.showFormView('Thêm môn học');
    setTimeout(() => document.getElementById('subject-code')?.focus(), 50);
  }

  openEdit(encodedCode) {
    const maMon = decodeURIComponent(encodedCode);
    const m = this.rows.find((x) => x.maMon === maMon);
    if (!m) return;
    this.editingSubject = m;
    const isLockedDelete = Number(m.soCauHoi || 0) > 0 || Number(m.soDeThi || 0) > 0;

    document.getElementById('subject-modal-title').textContent = `Cập nhật môn ${m.maMon}`;
    const btnSpan = document.querySelector('#subject-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Lưu thay đổi';
    document.getElementById('subject-mode').value = 'edit';
    document.getElementById('subject-code').value = m.maMon;
    document.getElementById('subject-code').readOnly = true;
    document.getElementById('subject-name').value = m.tenMon;

    const deleteBtn = document.getElementById('subject-delete-btn');
    const lockBadge = document.getElementById('subject-lock-badge');
    const lockText = document.getElementById('subject-lock-badge-text');
    if (isLockedDelete) {
      deleteBtn?.classList.add('hidden');
      lockBadge?.classList.remove('hidden');
      if (lockText) lockText.textContent = `${m.soCauHoi || 0} câu hỏi · ${m.soDeThi || 0} đề thi`;
    } else {
      deleteBtn?.classList.remove('hidden');
      lockBadge?.classList.add('hidden');
    }

    this.showFormView('Cập nhật môn học');
    setTimeout(() => document.getElementById('subject-name')?.focus(), 50);
  }

  async save(e) {
    e.preventDefault();
    const mode = document.getElementById('subject-mode').value;
    const maMon = document.getElementById('subject-code').value.trim().toUpperCase();
    const tenMon = document.getElementById('subject-name').value.trim();

    const url = mode === 'create' ? '/api/mon-hoc' : `/api/mon-hoc/${encodeURIComponent(maMon)}`;
    const method = mode === 'create' ? 'POST' : 'PUT';
    const body = mode === 'create' ? { maMon, tenMon } : { tenMon };

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const result = await res.json();
    window.app.toast(result.message, result.success ? 'success' : 'error');
    if (result.success) {
      this.close();
      await this.load();
      await window.app.taiMetadata();
    }
  }

  removeCurrent() {
    if (!this.editingSubject?.maMon) return;
    this.remove(encodeURIComponent(this.editingSubject.maMon), true);
  }

  remove(encodedCode, closeAfter = false) {
    const maMon = decodeURIComponent(encodedCode);
    window.app.confirm(
      'Xóa môn học?',
      `Xóa môn học "${maMon}" khỏi danh mục tổ chức? Môn đã có câu hỏi hoặc đề thi sẽ không thể xóa.`,
      async () => {
        const res = await fetch(`/api/mon-hoc/${encodeURIComponent(maMon)}`, { method: 'DELETE' });
        const result = await res.json();
        window.app.toast(result.message, result.success ? 'success' : 'error');
        if (result.success) {
          if (closeAfter) this.close();
          await this.load();
          await window.app.taiMetadata();
        }
      },
      'Xóa môn học'
    );
  }

  close() {
    const formPage = document.getElementById('monhoc-form-page');
    if (!formPage || formPage.classList.contains('hidden')) return;
    this.showListView();
    if (window.app?.currentTab === 'monhoc') {
      const titleEl = document.getElementById('topbar-title');
      if (titleEl) titleEl.textContent = 'Môn học';
    }
  }
}

window.uc09 = new UC09Controller();
