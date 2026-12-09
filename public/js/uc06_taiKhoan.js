/**
 * Controller cho Quản lý Tài khoản hệ thống (chỉ Admin)
 */

class UC06Controller {
  constructor() {
    this.rows = [];
  }

  escape(v = '') {
    const d = document.createElement('div');
    d.textContent = v;
    return d.innerHTML;
  }

  async load() {
    const tuKhoa = document.getElementById('account-filter-search')?.value || '';
    const vaiTro = document.getElementById('account-filter-role')?.value || '';
    const trangThai = document.getElementById('account-filter-status')?.value || '';
    const params = new URLSearchParams();
    if (tuKhoa) params.append('tuKhoa', tuKhoa);
    if (vaiTro) params.append('vaiTro', vaiTro);
    if (trangThai) params.append('trangThai', trangThai);

    const r = await fetch(`/api/accounts?${params.toString()}`);
    const j = await r.json();
    if (!j.success) return window.app.toast(j.message, 'error');
    this.rows = j.data;
    this.render();
  }

  render() {
    const body = document.getElementById('account-list');
    if (!body) return;

    const roleBadge = {
      admin: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Quản trị viên</span>',
      quanly: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">Quản lý</span>',
      giangvien: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Giảng viên</span>',
      pending: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Chờ chọn role</span>'
    };

    const memStatusText = {
      pending: 'Chờ duyệt',
      approved: 'Đã duyệt',
      rejected: 'Bị từ chối'
    };

    body.innerHTML =
      this.rows
        .map((a) => {
          const isAdminAcc = a.vaiTro === 'admin';
          const orgText = a.tenToChuc
            ? `${this.escape(a.tenToChuc)}${a.trangThaiThanhVien ? ` <span class="text-[10px] text-slate-400">(${memStatusText[a.trangThaiThanhVien] || a.trangThaiThanhVien})</span>` : ''}`
            : '<span class="text-slate-400">--</span>';

          return `
        <tr class="hover:bg-slate-50/75 transition">
          <td class="p-3 font-mono font-bold text-slate-800">${this.escape(a.tenDangNhap)}</td>
          <td class="p-3 font-semibold text-slate-800">${this.escape(a.hoTen)}</td>
          <td class="p-3">${roleBadge[a.vaiTro] || this.escape(a.vaiTro)}</td>
          <td class="p-3 text-slate-600">${orgText}</td>
          <td class="p-3">
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${
              a.trangThai === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
            }">${a.trangThai === 'active' ? 'Hoạt động' : 'Đã khóa'}</span>
          </td>
          <td class="p-3">
            ${
              isAdminAcc
                ? '<span class="text-[11px] text-slate-400 italic">Tài khoản gốc</span>'
                : `<button onclick="window.uc06.edit(${a.accountId})" class="text-amber-700 hover:underline font-bold">Sửa / đặt lại mật khẩu</button>`
            }
          </td>
        </tr>`;
        })
        .join('') || '<tr><td colspan="6" class="p-6 text-center text-slate-400">Không tìm thấy tài khoản phù hợp.</td></tr>';
  }

  openCreate() {
    document.getElementById('account-modal-title').textContent = 'Tạo tài khoản mới';
    document.getElementById('account-id').value = '';
    document.getElementById('account-username').value = '';
    document.getElementById('account-username').readOnly = false;
    document.getElementById('account-fullname').value = '';
    document.getElementById('account-role').value = 'giangvien';
    document.getElementById('account-role').disabled = false;
    document.getElementById('account-role-wrap').classList.remove('hidden');
    document.getElementById('account-password').value = '';
    document.getElementById('account-password').required = true;
    document.getElementById('account-status-wrap').classList.add('hidden');
    this.show();
  }

  edit(id) {
    const a = this.rows.find((x) => x.accountId === id);
    if (!a || a.vaiTro === 'admin') return;
    document.getElementById('account-modal-title').textContent = 'Cập nhật tài khoản';
    document.getElementById('account-id').value = a.accountId;
    document.getElementById('account-username').value = a.tenDangNhap;
    document.getElementById('account-username').readOnly = true;
    document.getElementById('account-fullname').value = a.hoTen;
    document.getElementById('account-role-wrap').classList.add('hidden');
    document.getElementById('account-password').value = '';
    document.getElementById('account-password').required = false;
    document.getElementById('account-status').value = a.trangThai;
    document.getElementById('account-status-wrap').classList.remove('hidden');
    this.show();
  }

  async save(e) {
    e.preventDefault();
    const id = document.getElementById('account-id').value;
    const username = document.getElementById('account-username').value.trim();
    const hoTen = document.getElementById('account-fullname').value.trim();
    const vaiTro = document.getElementById('account-role').value;
    const password = document.getElementById('account-password').value;

    let url = '/api/accounts';
    let method = 'POST';
    let data = { tenDangNhap: username, hoTen, vaiTro, matKhau: password };

    if (id) {
      url += `/${id}`;
      method = 'PUT';
      data = { hoTen, trangThai: document.getElementById('account-status').value };
      if (password) data.matKhauMoi = password;
    }

    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const j = await r.json();
    window.app.toast(j.message, j.success ? 'success' : 'error');
    if (j.success) {
      this.close();
      await this.load();
    }
  }

  show() {
    const e = document.getElementById('modal-account');
    e.classList.remove('hidden');
    e.classList.add('flex');
  }

  close() {
    const e = document.getElementById('modal-account');
    e.classList.add('hidden');
    e.classList.remove('flex');
  }
}

window.uc06 = new UC06Controller();
