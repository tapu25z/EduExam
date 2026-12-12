/**
 * Controller cho Onboarding (Chọn Role, Tạo/Gia nhập Tổ chức), Quản lý Thành viên (Quản lý) & Quản lý Tổ chức (Admin)
 */

class UC08Controller {
  constructor() {
    this.members = [];
    this.adminOrgs = [];
    this.selectedRole = '';
    this.memberSearch = '';
    this.memberStatusFilter = '';
    this.memberSort = { key: null, dir: 'asc' };
  }

  setMemberSearch(value) {
    this.memberSearch = value.trim().toLocaleLowerCase('vi');
    this.renderMembers();
  }

  setMemberStatusFilter(value) {
    this.memberStatusFilter = value || '';
    this.renderMembers();
  }

  toggleMemberSort(key) {
    if (this.memberSort.key === key) {
      this.memberSort.dir = this.memberSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      this.memberSort.key = key;
      this.memberSort.dir = 'asc';
    }
    this.renderMembers();
  }

  updateMemberSortHeaders() {
    document.querySelectorAll('[data-mem-sort]').forEach((btn) => {
      const isCurrent = btn.dataset.memSort === this.memberSort.key;
      btn.classList.toggle('is-active', isCurrent);
      const icon = btn.querySelector('.th-sort-icon');
      if (icon) {
        icon.className = `fa-solid ${isCurrent ? (this.memberSort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} th-sort-icon`;
      }
    });
  }

  escape(text = '') {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  renderOnboarding(user) {
    const screen = document.getElementById('onboarding-screen');
    const container = document.getElementById('onboarding-content');
    const nameEl = document.getElementById('onboarding-user-name');
    const roleEl = document.getElementById('onboarding-user-role');
    if (!screen || !container) return;

    const roleTexts = {
      pending: 'Bước 1: Chọn vai trò',
      quanly: 'Bước 2: Thiết lập tổ chức',
      giangvien: 'Bước 2: Gia nhập tổ chức'
    };
    if (nameEl) nameEl.textContent = user.hoTen || user.tenDangNhap;
    if (roleEl) roleEl.textContent = roleTexts[user.vaiTro] || 'Thiết lập tài khoản';

    screen.classList.remove('hidden');
    screen.classList.add('flex');

    if (user.vaiTro === 'pending') {
      this.selectedRole = '';
      container.innerHTML = `
        <div class="text-center space-y-1.5">
          <span class="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            Hoàn tất đăng ký tài khoản
          </span>
          <h2 class="text-xl font-extrabold text-slate-900">Chọn vai trò của bạn trên EduExam</h2>
          <p class="text-xs text-slate-500">Vai trò sẽ gắn cố định với tài khoản sau khi xác nhận.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <button type="button" id="role-card-quanly" onclick="window.uc08.pickRole('quanly')"
            class="app-card p-5 text-left space-y-2.5 border-2 border-slate-200 hover:border-amber-500 transition cursor-pointer">
            <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center text-base">
              <i class="fa-solid fa-building-user"></i>
            </div>
            <h3 class="font-extrabold text-sm text-slate-900">Quản lý tổ chức</h3>
            <p class="text-xs text-slate-500 leading-relaxed">Tạo một tổ chức/trường học riêng, cấp mã tham gia cho giảng viên, duyệt yêu cầu, quản lý môn học, lớp học và theo dõi báo cáo.</p>
          </button>

          <button type="button" id="role-card-giangvien" onclick="window.uc08.pickRole('giangvien')"
            class="app-card p-5 text-left space-y-2.5 border-2 border-slate-200 hover:border-amber-500 transition cursor-pointer">
            <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-base">
              <i class="fa-solid fa-chalkboard-user"></i>
            </div>
            <h3 class="font-extrabold text-sm text-slate-900">Giảng viên</h3>
            <p class="text-xs text-slate-500 leading-relaxed">Gia nhập tổ chức bằng mã tham gia để soạn ngân hàng câu hỏi, tạo đề thi, chấm điểm các lớp được phân công và xem báo cáo cá nhân.</p>
          </button>
        </div>

        <div class="pt-2 flex justify-end">
          <button id="btn-confirm-role" type="button" disabled onclick="window.uc08.confirmRole()"
            class="px-5 py-2.5 rounded-xl liquid-btn-primary text-white text-xs font-bold opacity-50 cursor-not-allowed transition">
            Tiếp tục
          </button>
        </div>
      `;
      return;
    }

    if (user.vaiTro === 'quanly' && !user.toChuc) {
      container.innerHTML = `
        <div class="space-y-1.5">
          <span class="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            Vai trò: Quản lý tổ chức
          </span>
          <h2 class="text-xl font-extrabold text-slate-900">Khởi tạo tổ chức của bạn</h2>
          <p class="text-xs text-slate-500">Mỗi tài khoản Quản lý điều hành một tổ chức riêng biệt (tương ứng một trường/khoa/trung tâm).</p>
        </div>

        <form onsubmit="window.uc08.createOrganization(event)" class="space-y-4">
          <label class="block text-xs font-bold text-slate-700">
            Tên tổ chức / Trường học <span class="text-rose-500">*</span>
            <input id="ob-org-name" type="text" required minlength="3" placeholder="VD: Khoa Công nghệ Phần mềm - ĐH CNTT"
              class="mt-1.5 w-full p-3 text-sm border border-slate-200 rounded-xl bg-white">
          </label>

          <label class="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/60 border border-amber-200 cursor-pointer text-xs text-slate-700">
            <input id="ob-org-seed-subjects" type="checkbox" checked class="w-4 h-4 rounded">
            <span>Tự động khởi tạo sẵn 4 môn học mẫu (IT001, IT002, IT003, SE104) để bắt đầu nhanh</span>
          </label>

          <div class="flex justify-end pt-2">
            <button type="submit" class="px-5 py-2.5 rounded-xl liquid-btn-primary text-white text-xs font-bold">
              <i class="fa-solid fa-plus mr-1"></i>Tạo tổ chức & Bắt đầu
            </button>
          </div>
        </form>
      `;
      return;
    }

    if (user.toChuc && user.toChuc.trangThai === 'locked') {
      container.innerHTML = `
        <div class="text-center space-y-3 py-4">
          <div class="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto text-lg">
            <i class="fa-solid fa-lock"></i>
          </div>
          <h2 class="text-lg font-extrabold text-slate-900">Tổ chức tạm thời bị khóa</h2>
          <p class="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            Tổ chức <strong>${this.escape(user.toChuc.tenToChuc)}</strong> hiện đang bị Quản trị viên hệ thống tạm khóa. Vui lòng liên hệ Admin hoặc kiểm tra lại sau.
          </p>
          <div class="flex flex-wrap justify-center gap-2 pt-2">
            <button onclick="window.uc08.refreshStatus()" class="px-4 py-2 text-xs font-bold rounded-xl liquid-btn-primary text-white">
              <i class="fa-solid fa-rotate mr-1"></i>Kiểm tra lại
            </button>
            ${
              user.vaiTro === 'giangvien'
                ? '<button onclick="window.uc08.leaveOrCancel()" class="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700">Rời tổ chức này</button>'
                : ''
            }
          </div>
        </div>
      `;
      return;
    }

    const mem = user.membership;
    if (user.vaiTro === 'giangvien' && mem && mem.trangThai === 'pending') {
      container.innerHTML = `
        <div class="text-center space-y-3 py-2">
          <div class="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto text-lg">
            <i class="fa-solid fa-hourglass-half"></i>
          </div>
          <h2 class="text-lg font-extrabold text-slate-900">Đang chờ Quản lý phê duyệt</h2>
          <p class="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            Yêu cầu gia nhập tổ chức <strong>${this.escape(mem.tenToChuc)}</strong> của bạn đã được gửi. Sau khi Quản lý nhấn <strong>Chấp nhận</strong>, bạn có thể sử dụng đầy đủ chức năng giảng viên.
          </p>
          <div class="flex flex-wrap justify-center gap-2 pt-3">
            <button onclick="window.uc08.refreshStatus()" class="px-4 py-2 text-xs font-bold rounded-xl liquid-btn-primary text-white">
              <i class="fa-solid fa-arrows-rotate mr-1"></i>Kiểm tra trạng thái duyệt
            </button>
            <button onclick="window.uc08.leaveOrCancel()" class="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700">
              Hủy yêu cầu & Nhập mã khác
            </button>
          </div>
        </div>
      `;
      return;
    }

    const rejectedBanner =
      mem && mem.trangThai === 'rejected'
        ? `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
             <i class="fa-solid fa-circle-xmark mr-1"></i>
             Yêu cầu gia nhập tổ chức <strong>${this.escape(mem.tenToChuc)}</strong> trước đó đã bị từ chối. Bạn có thể nhập mã tham gia của tổ chức khác hoặc gửi lại yêu cầu.
           </div>`
        : '';

    container.innerHTML = `
      <div class="space-y-1.5">
        <span class="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          Vai trò: Giảng viên
        </span>
        <h2 class="text-xl font-extrabold text-slate-900">Gia nhập tổ chức của bạn</h2>
        <p class="text-xs text-slate-500">Nhập mã tham gia do Quản lý tổ chức cung cấp để gửi yêu cầu xét duyệt.</p>
      </div>

      ${rejectedBanner}

      <form onsubmit="window.uc08.joinOrganization(event)" class="space-y-4">
        <label class="block text-xs font-bold text-slate-700">
          Mã tham gia tổ chức <span class="text-rose-500">*</span>
          <input id="ob-join-code" type="text" required placeholder="VD: UIT2026"
            class="mt-1.5 w-full p-3 text-sm border border-slate-200 rounded-xl bg-white font-mono uppercase tracking-wider">
        </label>

        <div class="flex justify-end pt-1">
          <button type="submit" class="px-5 py-2.5 rounded-xl liquid-btn-primary text-white text-xs font-bold">
            <i class="fa-solid fa-paper-plane mr-1"></i>Gửi yêu cầu tham gia
          </button>
        </div>
      </form>
    `;
  }

  pickRole(role) {
    this.selectedRole = role;
    const qlCard = document.getElementById('role-card-quanly');
    const gvCard = document.getElementById('role-card-giangvien');
    if (qlCard) {
      qlCard.className = `app-card p-5 text-left space-y-2.5 border-2 transition cursor-pointer ${
        role === 'quanly' ? 'border-amber-600 bg-amber-50/50' : 'border-slate-200 hover:border-amber-500'
      }`;
    }
    if (gvCard) {
      gvCard.className = `app-card p-5 text-left space-y-2.5 border-2 transition cursor-pointer ${
        role === 'giangvien' ? 'border-amber-600 bg-amber-50/50' : 'border-slate-200 hover:border-amber-500'
      }`;
    }
    const btn = document.getElementById('btn-confirm-role');
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
  }

  async confirmRole() {
    if (!this.selectedRole) return;
    try {
      const res = await fetch('/api/auth/select-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaiTro: this.selectedRole })
      });
      const result = await res.json();
      window.app.toast(result.message, result.success ? 'success' : 'error');
      if (result.success) {
        await window.app.enterApp(result.user);
      }
    } catch (err) {
      window.app.toast('Lỗi chọn vai trò: ' + err.message, 'error');
    }
  }

  async createOrganization(e) {
    e.preventDefault();
    const tenToChuc = document.getElementById('ob-org-name')?.value.trim();
    const khoiTaoMonMau = Boolean(document.getElementById('ob-org-seed-subjects')?.checked);
    try {
      const res = await fetch('/api/to-chuc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenToChuc, khoiTaoMonMau })
      });
      const result = await res.json();
      window.app.toast(result.message, result.success ? 'success' : 'error');
      if (result.success) {
        await window.app.enterApp(result.user);
      }
    } catch (err) {
      window.app.toast('Lỗi tạo tổ chức: ' + err.message, 'error');
    }
  }

  async joinOrganization(e) {
    e.preventDefault();
    const maThamGia = document.getElementById('ob-join-code')?.value.trim();
    try {
      const res = await fetch('/api/to-chuc/tham-gia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maThamGia })
      });
      const result = await res.json();
      window.app.toast(result.message, result.success ? 'success' : 'error');
      if (result.success) {
        await window.app.enterApp(result.user);
      }
    } catch (err) {
      window.app.toast('Lỗi gửi yêu cầu: ' + err.message, 'error');
    }
  }

  async leaveOrCancel() {
    try {
      const res = await fetch('/api/to-chuc/tham-gia', { method: 'DELETE' });
      const result = await res.json();
      window.app.toast(result.message, result.success ? 'info' : 'error');
      if (result.success) {
        await window.app.enterApp(result.user);
      }
    } catch (err) {
      window.app.toast('Lỗi xử lý: ' + err.message, 'error');
    }
  }

  async refreshStatus() {
    try {
      const res = await fetch('/api/auth/me');
      const result = await res.json();
      if (result.success) {
        await window.app.enterApp(result.data);
        if (window.app.needsOnboarding(result.data)) {
          window.app.toast('Yêu cầu vẫn đang chờ Quản lý phê duyệt.', 'info');
        } else {
          window.app.toast('Tài khoản đã được kích hoạt vào tổ chức!', 'success');
        }
      }
    } catch (err) {
      window.app.toast('Lỗi kiểm tra trạng thái: ' + err.message, 'error');
    }
  }

  async loadOrgWorkspace() {
    const org = window.app.user?.toChuc;
    if (org) {
      document.getElementById('org-info-name').textContent = org.tenToChuc;
      document.getElementById('org-join-code').textContent = org.maThamGia || '--------';
    }
    await this.loadMembers();
  }

  async copyJoinCode() {
    const code = document.getElementById('org-join-code')?.textContent?.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      window.app.toast(`Đã sao chép mã tham gia: ${code}`, 'success');
    } catch (_) {
      window.app.toast(`Mã tham gia: ${code}`, 'info');
    }
  }

  async regenerateCode() {
    window.app.confirm(
      'Tạo mã tham gia mới?',
      'Mã tham gia cũ sẽ hết hiệu lực cho các yêu cầu mới. Bạn chắc chắn muốn tạo lại mã?',
      async () => {
        const res = await fetch('/api/to-chuc/tao-lai-ma', { method: 'POST' });
        const result = await res.json();
        window.app.toast(result.message, result.success ? 'success' : 'error');
        if (result.success && result.user) {
          window.app.user = result.user;
          document.getElementById('org-join-code').textContent = result.data.maThamGia;
        }
      },
      'Tạo mã mới'
    );
  }

  async renameOrgPrompt() {
    const current = window.app.user?.toChuc?.tenToChuc || '';
    const nextName = window.prompt('Nhập tên tổ chức mới:', current);
    if (!nextName || nextName.trim() === current) return;
    const res = await fetch('/api/to-chuc/me', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenToChuc: nextName.trim() })
    });
    const result = await res.json();
    window.app.toast(result.message, result.success ? 'success' : 'error');
    if (result.success && result.user) {
      window.app.user = result.user;
      document.getElementById('org-info-name').textContent = result.user.toChuc.tenToChuc;
      const topName = document.getElementById('topbar-org-name');
      if (topName) topName.textContent = result.user.toChuc.tenToChuc;
    }
  }

  async loadMembers() {
    try {
      const res = await fetch('/api/to-chuc/thanh-vien');
      const result = await res.json();
      if (!result.success) return window.app.toast(result.message, 'error');
      this.members = result.data;
      this.renderMembers();
    } catch (err) {
      window.app.toast('Lỗi tải danh sách thành viên: ' + err.message, 'error');
    }
  }

  renderMembers() {
    this.updateMemberSortHeaders();
    const tbody = document.getElementById('member-list');
    const summary = document.getElementById('member-summary-text');
    if (!tbody) return;

    const pendingCount = this.members.filter((m) => m.trangThai === 'pending').length;
    const approvedCount = this.members.filter((m) => m.trangThai === 'approved').length;
    if (summary) {
      summary.textContent = `${approvedCount} giảng viên hoạt động · ${pendingCount} chờ duyệt`;
    }

    let list = this.members.filter((m) => {
      if (this.memberStatusFilter && m.trangThai !== this.memberStatusFilter) return false;
      if (this.memberSearch) {
        return `${m.hoTen} ${m.tenDangNhap}`.toLocaleLowerCase('vi').includes(this.memberSearch);
      }
      return true;
    });

    const { key, dir } = this.memberSort;
    if (key) {
      const factor = dir === 'asc' ? 1 : -1;
      const statusOrder = { pending: 0, approved: 1, rejected: 2 };
      list = [...list].sort((a, b) => {
        let cmp = 0;
        if (key === 'soLopPhuTrach' || key === 'soDeThi') {
          cmp = Number(a[key] || 0) - Number(b[key] || 0);
        } else if (key === 'trangThai') {
          cmp = (statusOrder[a.trangThai] ?? 9) - (statusOrder[b.trangThai] ?? 9);
        } else {
          cmp = String(a[key] || '').localeCompare(String(b[key] || ''), 'vi', { numeric: true, sensitivity: 'base' });
        }
        return cmp * factor;
      });
    }

    if (!list.length) {
      const msg = this.members.length
        ? 'Không tìm thấy giảng viên phù hợp.'
        : 'Chưa có giảng viên nào gửi yêu cầu tham gia tổ chức.';
      tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400">${msg}</td></tr>`;
      return;
    }

    const badgeMap = {
      pending: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Chờ duyệt</span>',
      approved: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Đã duyệt</span>',
      rejected: '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Từ chối</span>'
    };

    tbody.innerHTML = list
      .map(
        (m) => `
      <tr class="dt-table-row">
        <td class="py-3 px-4 font-bold text-slate-800">${this.escape(m.hoTen)}</td>
        <td class="py-3 px-4 font-mono text-slate-600">${this.escape(m.tenDangNhap)}</td>
        <td class="py-3 px-4 text-center font-mono">${m.soLopPhuTrach || 0}</td>
        <td class="py-3 px-4 text-center font-mono">${m.soDeThi || 0}</td>
        <td class="py-3 px-4 text-center">${badgeMap[m.trangThai] || m.trangThai}</td>
        <td class="py-3 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            ${
              m.trangThai === 'pending'
                ? `<button onclick="window.uc08.reviewMember(${m.accountId}, 'approved')" class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold border border-emerald-200 cursor-pointer">Chấp nhận</button>
                   <button onclick="window.uc08.reviewMember(${m.accountId}, 'rejected')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 cursor-pointer">Từ chối</button>`
                : m.trangThai === 'approved'
                  ? `<button onclick="window.uc08.removeMember(${m.accountId}, '${this.escape(m.hoTen)}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 cursor-pointer">Gỡ khỏi tổ chức</button>`
                  : `<button onclick="window.uc08.reviewMember(${m.accountId}, 'approved')" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold border border-amber-200 cursor-pointer">Duyệt lại</button>`
            }
          </div>
        </td>
      </tr>`
      )
      .join('');
  }

  async reviewMember(accountId, trangThai) {
    const res = await fetch(`/api/to-chuc/thanh-vien/${accountId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trangThai })
    });
    const result = await res.json();
    window.app.toast(result.message, result.success ? 'success' : 'error');
    if (result.success) {
      await this.loadMembers();
      await window.app.taiMetadata();
    }
  }

  removeMember(accountId, hoTen) {
    window.app.confirm(
      'Gỡ giảng viên khỏi tổ chức?',
      `Giảng viên "${hoTen}" sẽ bị gỡ phân công khỏi các lớp hiện tại trong tổ chức.`,
      async () => {
        const res = await fetch(`/api/to-chuc/thanh-vien/${accountId}`, { method: 'DELETE' });
        const result = await res.json();
        window.app.toast(result.message, result.success ? 'success' : 'error');
        if (result.success) {
          await this.loadMembers();
          await window.app.taiMetadata();
        }
      },
      'Gỡ thành viên'
    );
  }

  async loadAdminOrgs() {
    const tuKhoa = document.getElementById('org-filter-search')?.value || '';
    const trangThai = document.getElementById('org-filter-status')?.value || '';
    const params = new URLSearchParams();
    if (tuKhoa) params.append('tuKhoa', tuKhoa);
    if (trangThai) params.append('trangThai', trangThai);

    const res = await fetch(`/api/admin/to-chuc?${params.toString()}`);
    const result = await res.json();
    if (!result.success) return window.app.toast(result.message, 'error');
    this.adminOrgs = result.data;
    this.renderAdminOrgs();
  }

  renderAdminOrgs() {
    const tbody = document.getElementById('admin-org-list');
    if (!tbody) return;
    if (!this.adminOrgs.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-slate-400">Không có tổ chức nào phù hợp.</td></tr>';
      return;
    }

    tbody.innerHTML = this.adminOrgs
      .map((org) => {
        const isActive = org.trangThai === 'active';
        return `
        <tr class="hover:bg-slate-50/70 transition">
          <td class="p-3">
            <div class="font-bold text-slate-800">${this.escape(org.tenToChuc)}</div>
            <div class="text-[11px] text-slate-400">ID: #${org.toChucId}</div>
          </td>
          <td class="p-3 font-mono font-bold text-amber-700">${this.escape(org.maThamGia)}</td>
          <td class="p-3">
            <div class="font-semibold text-slate-800">${this.escape(org.ownerHoTen)}</div>
            <div class="text-[11px] font-mono text-slate-400">${this.escape(org.ownerTenDangNhap)}</div>
          </td>
          <td class="p-3 text-center">
            <span class="font-bold text-slate-800">${org.soGiangVien || 0}</span>
            <span class="text-[11px] text-slate-400 block">${org.soChoDuyet || 0} chờ duyệt</span>
          </td>
          <td class="p-3 text-center font-mono text-slate-700">${org.soMonHoc || 0} môn • ${org.soLop || 0} lớp • ${org.soDeThi || 0} đề</td>
          <td class="p-3 text-center">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
            }">${isActive ? 'Hoạt động' : 'Đang khóa'}</span>
          </td>
          <td class="p-3 text-center">
            <button onclick="window.uc08.toggleOrgStatus(${org.toChucId}, '${isActive ? 'locked' : 'active'}', '${this.escape(org.tenToChuc)}')"
              class="px-3 py-1 rounded-lg font-bold text-xs ${
                isActive ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
              }">
              ${isActive ? 'Khóa tổ chức' : 'Mở khóa'}
            </button>
          </td>
        </tr>`;
      })
      .join('');
  }

  toggleOrgStatus(toChucId, nextStatus, tenToChuc) {
    const actionLabel = nextStatus === 'locked' ? 'Khóa tổ chức' : 'Mở khóa tổ chức';
    window.app.confirm(
      `${actionLabel}?`,
      nextStatus === 'locked'
        ? `Tạm khóa tổ chức "${tenToChuc}"? Quản lý và giảng viên thuộc tổ chức này sẽ tạm ngừng truy cập nghiệp vụ.`
        : `Mở khóa tổ chức "${tenToChuc}" để hoạt động bình thường trở lại?`,
      async () => {
        const res = await fetch(`/api/admin/to-chuc/${toChucId}/trang-thai`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trangThai: nextStatus })
        });
        const result = await res.json();
        window.app.toast(result.message, result.success ? 'success' : 'error');
        if (result.success) {
          await this.loadAdminOrgs();
        }
      },
      actionLabel
    );
  }
}

window.uc08 = new UC08Controller();
