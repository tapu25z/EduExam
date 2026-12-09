class ProfilePageController {
  constructor() {
    this.token = localStorage.getItem('eduexam-token') || '';
    this.user = null;
    this.avatarDraft = null;
    this.toastTimer = null;
    this.load();
  }

  async api(url, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${this.token}`);
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const response = await fetch(url, { ...options, headers });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem('eduexam-token');
      window.location.replace('/login');
    }
    return result;
  }

  async load() {
    if (!this.token) {
      window.location.replace('/login');
      return;
    }
    try {
      const result = await this.api('/api/auth/me');
      if (!result.success) {
        this.toast(result.message || 'Không thể tải hồ sơ.', 'error');
        return;
      }
      this.user = result.data;
      this.avatarDraft = this.user.avatarData || null;
      document.getElementById('profile-fullname').value = this.user.hoTen || '';
      document.getElementById('profile-email').value = this.user.email || '';
      document.getElementById('profile-phone').value = this.user.soDienThoai || '';
      this.render();
      const section = location.hash.slice(1);
      if (['info', 'password', 'avatar'].includes(section)) this.showSection(section, false);
    } catch (_err) {
      this.toast('Không thể kết nối đến máy chủ.', 'error');
    }
  }

  initials(name = '') {
    return name.trim().split(/\s+/).filter(Boolean).slice(-2).map(part => part[0]).join('').toUpperCase() || 'EE';
  }

  render() {
    const roleLabels = {
      admin: 'Quản trị viên',
      quanly: 'Quản lý tổ chức',
      giangvien: 'Giảng viên',
      pending: 'Chưa chọn vai trò'
    };
    const roleText = roleLabels[this.user.vaiTro] || 'Người dùng';
    const name = (this.user.hoTen || '').replace(/\s*demo\s*/gi, '').trim() || roleText;
    const initials = this.initials(name);
    document.getElementById('profile-name-summary').textContent = name;
    document.getElementById('profile-role-summary').textContent = this.user.toChuc?.tenToChuc
      ? `${roleText} · ${this.user.toChuc.tenToChuc}`
      : roleText;
    document.getElementById('profile-username').textContent = this.user.tenDangNhap || '—';
    document.getElementById('profile-initials').textContent = initials;
    document.getElementById('avatar-preview-initials').textContent = initials;
    this.setImage(document.getElementById('profile-avatar'), this.user.avatarData);
    this.setImage(document.getElementById('avatar-preview'), this.avatarDraft);
    document.getElementById('profile-initials').classList.toggle('hidden', Boolean(this.user.avatarData));
    document.getElementById('avatar-preview-initials').classList.toggle('hidden', Boolean(this.avatarDraft));
  }

  setImage(image, data) {
    image.classList.toggle('hidden', !data);
    if (data) image.src = data;
    else image.removeAttribute('src');
  }

  showSection(name, updateHash = true) {
    document.querySelectorAll('.profile-section').forEach(panel => panel.classList.toggle('hidden', panel.id !== `section-${name}`));
    document.querySelectorAll('.profile-nav').forEach(button => button.classList.toggle('active', button.dataset.section === name));
    if (updateHash) history.replaceState(null, '', `/profile#${name}`);
  }

  toast(message, type = 'success') {
    const toast = document.getElementById('profile-toast');
    toast.textContent = message;
    toast.className = `fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-semibold shadow-xl ${type === 'error' ? 'border-rose-200 bg-white text-rose-700' : type === 'warning' ? 'border-amber-200 bg-white text-amber-800' : 'border-emerald-200 bg-white text-emerald-700'}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
  }

  async saveInfo(event) {
    event.preventDefault();
    const result = await this.api('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({
        hoTen: document.getElementById('profile-fullname').value.trim(),
        email: document.getElementById('profile-email').value.trim(),
        soDienThoai: document.getElementById('profile-phone').value.trim()
      })
    });
    this.toast(result.message || 'Không thể lưu thông tin.', result.success ? 'success' : 'error');
    if (result.success) {
      this.user = result.data;
      this.render();
    }
  }

  async changePassword(event) {
    event.preventDefault();
    const current = document.getElementById('password-current').value;
    const next = document.getElementById('password-new').value;
    const confirm = document.getElementById('password-confirm').value;
    if (next !== confirm) {
      this.toast('Mật khẩu nhập lại chưa khớp.', 'warning');
      return;
    }
    const result = await this.api('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ matKhauHienTai: current, matKhauMoi: next })
    });
    this.toast(result.message || 'Không thể đổi mật khẩu.', result.success ? 'success' : 'error');
    if (result.success) document.getElementById('password-form')?.reset();
  }

  async previewAvatar(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      this.toast('Chọn ảnh JPG, PNG hoặc WebP nhỏ hơn 8 MB.', 'warning');
      event.target.value = '';
      return;
    }
    try {
      const image = await createImageBitmap(file);
      const size = 192;
      const scale = Math.min(size / image.width, size / image.height);
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      image.close?.();
      this.avatarDraft = canvas.toDataURL('image/jpeg', 0.78);
      this.render();
    } catch (_err) {
      this.toast('Không thể đọc ảnh này. Hãy thử ảnh khác.', 'error');
    }
  }

  async saveAvatar(remove = false) {
    if (!remove && !this.avatarDraft) {
      this.toast('Hãy chọn ảnh đại diện trước.', 'warning');
      return;
    }
    const result = await this.api('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({
        hoTen: this.user.hoTen,
        email: this.user.email || '',
        soDienThoai: this.user.soDienThoai || '',
        avatarData: remove ? null : this.avatarDraft
      })
    });
    this.toast(result.message || 'Không thể cập nhật ảnh.', result.success ? 'success' : 'error');
    if (result.success) {
      this.user = result.data;
      this.avatarDraft = this.user.avatarData || null;
      document.getElementById('avatar-file').value = '';
      this.render();
    }
  }

  async logout() {
    try { await this.api('/api/auth/logout', { method: 'POST' }); } catch (_err) {}
    localStorage.removeItem('eduexam-token');
    window.location.href = '/login';
  }
}

window.profilePage = new ProfilePageController();
