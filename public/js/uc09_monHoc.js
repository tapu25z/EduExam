/**
 * Controller cho Quản lý Môn học của Tổ chức (chỉ Quản lý)
 */

class UC09Controller {
  constructor() {
    this.rows = [];
  }

  escape(v = '') {
    const d = document.createElement('div');
    d.textContent = v;
    return d.innerHTML;
  }

  async load() {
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
    const tbody = document.getElementById('subject-list');
    if (!tbody) return;
    if (!this.rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">Tổ chức chưa có môn học nào.</td></tr>';
      return;
    }

    tbody.innerHTML = this.rows
      .map(
        (m, idx) => `
      <tr class="hover:bg-slate-50/75 transition">
        <td class="py-3 px-4 text-center font-mono text-slate-400">${idx + 1}</td>
        <td class="py-3 px-4 font-mono font-bold text-amber-700">${this.escape(m.maMon)}</td>
        <td class="py-3 px-4 font-semibold text-slate-800">${this.escape(m.tenMon)}</td>
        <td class="py-3 px-4 text-center font-mono">${m.soCauHoi || 0}</td>
        <td class="py-3 px-4 text-center font-mono">${m.soDeThi || 0}</td>
        <td class="py-3 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            <button onclick="window.uc09.openEdit('${encodeURIComponent(m.maMon)}')" class="p-1.5 text-amber-700 hover:bg-amber-50 rounded-lg" title="Sửa tên môn"><i class="fa-solid fa-pen-to-square"></i></button>
            <button onclick="window.uc09.remove('${encodeURIComponent(m.maMon)}')" class="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Xóa môn"><i class="fa-solid fa-trash-can"></i></button>
          </div>
        </td>
      </tr>`
      )
      .join('');
  }

  openCreate() {
    document.getElementById('subject-modal-title').textContent = 'Thêm môn học';
    document.getElementById('subject-mode').value = 'create';
    document.getElementById('subject-code').value = '';
    document.getElementById('subject-code').readOnly = false;
    document.getElementById('subject-name').value = '';
    this.show();
  }

  openEdit(encodedCode) {
    const maMon = decodeURIComponent(encodedCode);
    const m = this.rows.find((x) => x.maMon === maMon);
    if (!m) return;
    document.getElementById('subject-modal-title').textContent = 'Cập nhật môn học';
    document.getElementById('subject-mode').value = 'edit';
    document.getElementById('subject-code').value = m.maMon;
    document.getElementById('subject-code').readOnly = true;
    document.getElementById('subject-name').value = m.tenMon;
    this.show();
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

  remove(encodedCode) {
    const maMon = decodeURIComponent(encodedCode);
    window.app.confirm(
      'Xóa môn học?',
      `Xóa môn học "${maMon}" khỏi danh mục tổ chức? Môn đã có câu hỏi hoặc đề thi sẽ không thể xóa.`,
      async () => {
        const res = await fetch(`/api/mon-hoc/${encodeURIComponent(maMon)}`, { method: 'DELETE' });
        const result = await res.json();
        window.app.toast(result.message, result.success ? 'success' : 'error');
        if (result.success) {
          await this.load();
          await window.app.taiMetadata();
        }
      },
      'Xóa môn học'
    );
  }

  show() {
    const el = document.getElementById('modal-monhoc');
    el.classList.remove('hidden');
    el.classList.add('flex');
  }

  close() {
    const el = document.getElementById('modal-monhoc');
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
}

window.uc09 = new UC09Controller();
