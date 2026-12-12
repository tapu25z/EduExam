/**
 * Controller cho UC07: Quản lý lớp học & sinh viên
 * Quản lý: CRUD lớp, CRUD sinh viên, phân công NHIỀU giảng viên phụ trách 1 lớp
 * Giảng viên: chỉ xem danh sách lớp được phân công & danh sách sinh viên
 */

class UC07Controller {
  constructor() {
    this.classes = [];
    this.activeClass = '';
    this.selectedLecturers = new Set();
  }

  escape(v = '') {
    const d = document.createElement('div');
    d.textContent = v;
    return d.innerHTML;
  }

  isManager() {
    return window.app.user?.vaiTro === 'quanly';
  }

  async load() {
    this.showListView();
    const r = await fetch('/api/lop');
    const j = await r.json();
    if (!j.success) return window.app.toast(j.message, 'error');
    this.classes = j.data;
    this.render();
    window.app.lops = this.classes;
  }

  render() {
    const el = document.getElementById('class-list');
    if (!el) return;
    const isManager = this.isManager();

    if (!this.classes.length) {
      el.innerHTML = isManager
        ? '<div class="app-card p-8 text-center text-sm text-slate-500 col-span-full">Chưa có lớp học. Tạo lớp để bắt đầu quản lý danh sách sinh viên và phân công giảng viên.</div>'
        : '<div class="app-card p-8 text-center text-sm text-slate-500 col-span-full">Bạn chưa được Quản lý phân công phụ trách lớp học nào.</div>';
      return;
    }

    el.innerHTML = this.classes
      .map((l) => {
        const lecturers = Array.isArray(l.giangViens) && l.giangViens.length
          ? l.giangViens
          : l.tenGiangVien
            ? [{ hoTen: l.tenGiangVien }]
            : [];

        const lecturerBadges = lecturers.length
          ? lecturers
              .map(
                (g) =>
                  `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"><i class="fa-solid fa-user-tie text-[9px]"></i>${this.escape(g.hoTen)}</span>`
              )
              .join(' ')
          : '<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">Chưa phân công GV</span>';

        return `
        <article class="app-card p-5 flex flex-col justify-between gap-3">
          <div class="flex justify-between gap-3 items-start">
            <div class="space-y-1.5 min-w-0">
              <p class="font-mono text-xs text-amber-700 font-bold">${this.escape(l.maLop)}</p>
              <h3 class="font-bold text-slate-900">${this.escape(l.tenLop)}</h3>
              <p class="text-xs text-slate-500">${l.soSinhVien} sinh viên</p>
              <div class="flex flex-wrap items-center gap-1.5 pt-1">${lecturerBadges}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="window.uc07.openStudents('${encodeURIComponent(l.maLop)}')" class="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold">
                Sinh viên
              </button>
              ${
                isManager
                  ? `<button onclick="window.uc07.edit('${encodeURIComponent(l.maLop)}')" class="p-2 text-amber-700 hover:bg-amber-50 rounded-lg" title="Sửa lớp & phân công GV"><i class="fa-solid fa-pen-to-square"></i></button>
                     <button onclick="window.uc07.remove('${encodeURIComponent(l.maLop)}')" class="p-2 text-rose-700 hover:bg-rose-50 rounded-lg" title="Xóa lớp"><i class="fa-solid fa-trash-can"></i></button>`
                  : ''
              }
            </div>
          </div>
        </article>`;
      })
      .join('');
  }

  renderLecturerPicker() {
    const container = document.getElementById('class-lecturers-list');
    const countEl = document.getElementById('class-lecturers-count');
    if (!container) return;

    if (countEl) {
      countEl.textContent = `Đã chọn: ${this.selectedLecturers.size}`;
    }

    const list = window.app.lecturers || [];
    if (!list.length) {
      container.innerHTML =
        '<div class="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl border border-amber-200">Tổ chức chưa có giảng viên nào được duyệt. Hãy duyệt giảng viên ở mục <strong>Giảng viên & Tổ chức</strong> trước hoặc lưu lớp và phân công sau.</div>';
      return;
    }

    container.innerHTML = list
      .map((g) => {
        const checked = this.selectedLecturers.has(Number(g.accountId));
        const parts = (g.hoTen || 'GV').trim().split(/\s+/);
        const initials = parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        return `
        <label class="editor-lecturer-card ${checked ? 'is-selected' : ''}">
          <div class="flex items-center gap-2.5 min-w-0">
            <input type="checkbox" value="${g.accountId}" ${checked ? 'checked' : ''} onchange="window.uc07.toggleLecturer(${g.accountId}, this.checked)" class="w-4 h-4 accent-amber-700 rounded cursor-pointer shrink-0">
            <span class="editor-lecturer-avatar">${this.escape(initials)}</span>
            <div class="min-w-0">
              <span class="block text-xs font-bold text-slate-800 truncate">${this.escape(g.hoTen)}</span>
              <span class="block font-mono text-[11px] text-slate-400 truncate">@${this.escape(g.tenDangNhap)}</span>
            </div>
          </div>
          ${checked ? '<i class="fa-solid fa-circle-check text-amber-600 text-sm shrink-0"></i>' : ''}
        </label>`;
      })
      .join('');
  }

  toggleLecturer(accountId, checked) {
    const id = Number(accountId);
    if (checked) this.selectedLecturers.add(id);
    else this.selectedLecturers.delete(id);
    this.renderLecturerPicker();
  }

  updateStudentCount() {
    const el = document.getElementById('class-students-count');
    const ta = document.getElementById('class-students');
    if (!el || !ta) return;
    const count = ta.value
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean).length;
    el.textContent = `${count} sinh viên`;
  }

  showFormView(topbarTitle) {
    const listPage = document.getElementById('lophoc-list-page');
    const formPage = document.getElementById('lophoc-form-page');
    if (listPage) listPage.classList.add('hidden');
    if (formPage) formPage.classList.remove('hidden');
    const titleEl = document.getElementById('topbar-title');
    if (titleEl && topbarTitle) titleEl.textContent = topbarTitle;
    const main = document.querySelector('.workspace-main');
    if (main) main.scrollTop = 0;
  }

  showListView() {
    const listPage = document.getElementById('lophoc-list-page');
    const formPage = document.getElementById('lophoc-form-page');
    if (formPage) formPage.classList.add('hidden');
    if (listPage) listPage.classList.remove('hidden');
  }

  async openCreate() {
    if (!this.isManager()) return;
    await window.app.taiMetadata();
    this.selectedLecturers = new Set();
    document.getElementById('class-modal-title').textContent = 'Tạo lớp học mới';
    const sub = document.getElementById('class-form-subtitle');
    if (sub) sub.textContent = 'Thiết lập thông tin lớp học, phân công giảng viên phụ trách và nhập danh sách sinh viên.';
    const btnSpan = document.querySelector('#class-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Tạo lớp học';
    document.getElementById('class-mode').value = 'create';
    document.getElementById('class-code').readOnly = false;
    document.getElementById('class-code').value = '';
    document.getElementById('class-name').value = '';
    document.getElementById('class-students').value = '';
    document.getElementById('class-students-input').classList.remove('hidden');
    this.updateStudentCount();
    this.renderLecturerPicker();
    this.showFormView('Tạo lớp học mới');
    setTimeout(() => document.getElementById('class-code')?.focus(), 50);
  }

  async edit(code) {
    if (!this.isManager()) return;
    await window.app.taiMetadata();
    const maLop = decodeURIComponent(code);
    const l = this.classes.find((x) => x.maLop === maLop);
    if (!l) return;

    const ids = Array.isArray(l.giangVienIds) ? l.giangVienIds.map(Number) : l.giangVienId ? [Number(l.giangVienId)] : [];
    this.selectedLecturers = new Set(ids);

    document.getElementById('class-modal-title').textContent = `Cập nhật lớp ${l.maLop}`;
    const sub = document.getElementById('class-form-subtitle');
    if (sub) sub.textContent = 'Chỉnh sửa tên lớp và danh sách giảng viên phụ trách.';
    const btnSpan = document.querySelector('#class-submit-btn span');
    if (btnSpan) btnSpan.textContent = 'Lưu thay đổi';
    document.getElementById('class-mode').value = 'edit';
    document.getElementById('class-code').value = l.maLop;
    document.getElementById('class-code').readOnly = true;
    document.getElementById('class-name').value = l.tenLop;
    document.getElementById('class-students-input').classList.add('hidden');
    this.renderLecturerPicker();
    this.showFormView('Cập nhật lớp học');
  }

  async saveClass(e) {
    e.preventDefault();
    if (!this.isManager()) return;
    const mode = document.getElementById('class-mode').value;
    const maLop = document.getElementById('class-code').value.trim();
    const tenLop = document.getElementById('class-name').value.trim();
    const giangVienIds = Array.from(this.selectedLecturers);

    const body = { tenLop, giangVienIds };
    if (mode === 'create') {
      body.maLop = maLop;
      body.sinhViens = document
        .getElementById('class-students')
        .value.split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => {
          const [mssv, ...n] = x.split('|');
          return { mssv: mssv.trim(), hoTen: n.join('|').trim() };
        });
      if (body.sinhViens.some((s) => !s.mssv || !s.hoTen)) {
        return window.app.toast('Mỗi dòng sinh viên theo dạng MSSV | Họ tên.', 'warning');
      }
    }

    const r = await fetch(mode === 'create' ? '/api/lop' : `/api/lop/${encodeURIComponent(maLop)}`, {
      method: mode === 'create' ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const j = await r.json();
    if (!j.success) return window.app.toast(j.message, 'error');
    this.closeClass();
    await this.load();
    await window.app.taiMetadata();
    window.app.toast(j.message, 'success');
  }

  remove(code) {
    if (!this.isManager()) return;
    const maLop = decodeURIComponent(code);
    window.app.confirm('Xóa lớp học?', `Xóa lớp ${maLop}? Lớp có kết quả chấm sẽ không thể xóa.`, async () => {
      const r = await fetch(`/api/lop/${encodeURIComponent(maLop)}`, { method: 'DELETE' });
      const j = await r.json();
      window.app.toast(j.message, j.success ? 'success' : 'error');
      if (j.success) {
        await this.load();
        await window.app.taiMetadata();
      }
    });
  }

  async openStudents(code) {
    this.activeClass = decodeURIComponent(code);
    const r = await fetch(`/api/lop/${encodeURIComponent(this.activeClass)}/sinh-vien`);
    const j = await r.json();
    if (!j.success) return window.app.toast(j.message, 'error');
    const gvText = j.data.lop.tenGiangVien ? ` · GV: ${j.data.lop.tenGiangVien}` : '';
    document.getElementById('students-title').textContent = `Sinh viên · ${j.data.lop.maLop} · ${j.data.lop.tenLop}${gvText}`;
    const actionCol = document.getElementById('student-action-col');
    if (actionCol) actionCol.classList.toggle('hidden', !this.isManager());
    this.renderStudents(j.data.sinhViens);
    this.show('modal-students');
  }

  renderStudents(rows) {
    const el = document.getElementById('student-list');
    const isManager = this.isManager();
    const colSpan = isManager ? 3 : 2;
    el.innerHTML = rows.length
      ? rows
          .map(
            (s) => `<tr>
              <td class="p-2 font-mono font-bold text-slate-700">${this.escape(s.mssv)}</td>
              <td class="p-2 text-slate-800">${this.escape(s.hoTen)}</td>
              ${
                isManager
                  ? `<td class="p-2"><button onclick="window.uc07.removeStudent('${encodeURIComponent(s.mssv)}')" class="text-rose-700 font-semibold hover:underline">Xóa</button></td>`
                  : ''
              }
            </tr>`
          )
          .join('')
      : `<tr><td colspan="${colSpan}" class="p-4 text-center text-slate-400">Lớp chưa có sinh viên</td></tr>`;
  }

  async refreshStudents() {
    const r = await fetch(`/api/lop/${encodeURIComponent(this.activeClass)}/sinh-vien`);
    const j = await r.json();
    if (j.success) this.renderStudents(j.data.sinhViens);
  }

  async addStudent(e) {
    e.preventDefault();
    if (!this.isManager()) return;
    const mssv = document.getElementById('student-mssv').value.trim();
    const hoTen = document.getElementById('student-name').value.trim();
    const r = await fetch(`/api/lop/${encodeURIComponent(this.activeClass)}/sinh-vien`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mssv, hoTen })
    });
    const j = await r.json();
    window.app.toast(j.message, j.success ? 'success' : 'error');
    if (j.success) {
      e.target.reset();
      await this.refreshStudents();
      await this.load();
      await window.app.taiMetadata();
    }
  }

  removeStudent(code) {
    if (!this.isManager()) return;
    const mssv = decodeURIComponent(code);
    window.app.confirm('Xóa sinh viên?', `Xóa ${mssv} khỏi lớp? Sinh viên đã có kết quả chấm sẽ được giữ lại.`, async () => {
      const r = await fetch(`/api/lop/${encodeURIComponent(this.activeClass)}/sinh-vien/${encodeURIComponent(mssv)}`, {
        method: 'DELETE'
      });
      const j = await r.json();
      window.app.toast(j.message, j.success ? 'success' : 'error');
      if (j.success) {
        await this.refreshStudents();
        await this.load();
        await window.app.taiMetadata();
      }
    });
  }

  show(id) {
    const el = document.getElementById(id);
    el.classList.remove('hidden');
    el.classList.add('flex');
  }

  closeClass() {
    const formPage = document.getElementById('lophoc-form-page');
    if (!formPage || formPage.classList.contains('hidden')) return;
    this.showListView();
    if (window.app?.currentTab === 'lophoc') {
      const titleEl = document.getElementById('topbar-title');
      if (titleEl) {
        titleEl.textContent = this.isManager() ? 'Lớp học & Phân công' : 'Lớp phụ trách';
      }
    }
  }

  closeStudents() {
    const el = document.getElementById('modal-students');
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
}

window.uc07 = new UC07Controller();
