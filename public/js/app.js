/**
 * EduExam Application Controller
 * Quản lý Navigation, Phân quyền 3 vai trò (admin, quanly, giangvien), Hồ sơ Avatar, Onboarding & Dashboard
 */

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  quanly: 'Quản lý tổ chức',
  giangvien: 'Giảng viên',
  pending: 'Chưa chọn vai trò'
};

const ROLE_TABS = {
  admin: ['dashboard', 'taikhoan', 'tochuc'],
  quanly: ['dashboard', 'monhoc', 'lophoc', 'thanhvien', 'tracuu', 'baocao'],
  giangvien: ['dashboard', 'cauhoi', 'dethi', 'chamthi', 'lophoc', 'baocao']
};

class AppController {
  constructor() {
    this.currentTab = 'dashboard';
    this.monHocs = [];
    this.lops = [];
    this.lecturers = [];
    this.user = null;
    this.token = localStorage.getItem('eduexam-token') || '';

    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.startsWith('/api/') || url.startsWith('/api/auth/login') || url.startsWith('/api/auth/register')) {
        return nativeFetch(input, init);
      }
      const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`);
      return nativeFetch(input, { ...init, headers }).then((response) => {
        if (response.status === 401 && !url.startsWith('/api/auth/')) {
          this.logout();
        }
        return response;
      });
    };

    this.init();
  }

  async init() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        window.uc01?.closeModal();
        window.uc02?.closeModal();
        window.uc04?.closePreviewModal();
        window.uc04?.closeScoresModal();
        window.uc06?.close();
        window.uc07?.closeClass();
        window.uc07?.closeStudents();
        window.uc09?.close();
        this.closeDiagramModal();
        this.closeProjectSpecModal();
        this.closeConfirmModal();
      }
    });

    if (this.token) {
      try {
        const res = await fetch('/api/auth/me');
        const result = await res.json().catch(() => ({}));
        if (result.success) {
          await this.enterApp(result.data);
          return;
        }
      } catch (_) {}
      this.token = '';
      localStorage.removeItem('eduexam-token');
    }
    window.location.replace('/login');
  }

  needsOnboarding(user) {
    if (!user) return true;
    if (user.vaiTro === 'pending') return true;
    if (user.vaiTro === 'quanly') {
      return !user.toChuc || user.toChuc.trangThai !== 'active';
    }
    if (user.vaiTro === 'giangvien') {
      return !user.membership || user.membership.trangThai !== 'approved' || !user.toChuc || user.toChuc.trangThai !== 'active';
    }
    return false;
  }

  escapeHtml(text = '') {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  renderUserProfile(user = this.user) {
    if (!user) return;
    const roleText = ROLE_LABELS[user.vaiTro] || 'Người dùng';
    const cleanName = (user.hoTen || '').replace(/\s*demo\s*/gi, '').trim() || roleText;
    const name = document.getElementById('user-name');
    const role = document.getElementById('user-role');
    const initials = cleanName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join('').toUpperCase() || 'EE';
    if (name) name.textContent = cleanName;
    if (role) role.textContent = roleText;

    const avatarInitials = document.getElementById('user-avatar-initials');
    const avatarImage = document.getElementById('user-avatar-image');
    if (avatarInitials) avatarInitials.textContent = initials;
    avatarInitials?.classList.toggle('hidden', Boolean(user.avatarData));
    if (avatarImage) {
      avatarImage.classList.toggle('hidden', !user.avatarData);
      if (user.avatarData) avatarImage.src = user.avatarData;
      else avatarImage.removeAttribute('src');
    }
  }

  async enterApp(user) {
    this.user = user;
    const roleText = ROLE_LABELS[user.vaiTro] || 'Người dùng';
    const cleanName = (user.hoTen || '').replace(/\s*demo\s*/gi, '').trim() || roleText;

    document.getElementById('login-screen')?.classList.add('hidden');

    if (this.needsOnboarding(user)) {
      window.uc08?.renderOnboarding(user);
      return;
    }

    const obScreen = document.getElementById('onboarding-screen');
    if (obScreen) {
      obScreen.classList.add('hidden');
      obScreen.classList.remove('flex');
    }

    this.renderUserProfile(user);

    const dashboardName = document.getElementById('dashboard-name');
    if (dashboardName) dashboardName.textContent = cleanName;

    const orgPill = document.getElementById('topbar-org-pill');
    const orgNameEl = document.getElementById('topbar-org-name');
    if (orgPill && orgNameEl) {
      if (user.toChuc?.tenToChuc) {
        orgNameEl.textContent = user.toChuc.tenToChuc;
        orgNameEl.title = user.toChuc.tenToChuc;
        orgPill.classList.remove('hidden');
        orgPill.classList.add('inline-flex');
      } else {
        orgPill.classList.add('hidden');
        orgPill.classList.remove('inline-flex');
      }
    }

    this.applyRoleUI(user.vaiTro);
    await this.taiMetadata();
    this.switchTab('dashboard');
  }

  applyRoleUI(role) {
    document.querySelectorAll('[data-roles]').forEach((el) => {
      const allowed = (el.getAttribute('data-roles') || '').split(',').map((s) => s.trim());
      el.classList.toggle('hidden', !allowed.includes(role));
    });

    const sectionLabel = document.getElementById('sidebar-section-label');
    if (sectionLabel) {
      sectionLabel.textContent = role === 'admin' ? 'Quản trị hệ thống' : role === 'quanly' ? 'Quản lý tổ chức' : 'Khảo thí';
    }

    const navTracuu = document.getElementById('nav-label-tracuu');
    if (navTracuu) navTracuu.textContent = role === 'quanly' ? 'Giám sát đề thi' : 'Tra cứu';

    const navLophoc = document.getElementById('nav-label-lophoc');
    if (navLophoc) navLophoc.textContent = role === 'quanly' ? 'Lớp học' : 'Lớp phụ trách';

    const lopTitle = document.getElementById('lophoc-title');
    const lopSub = document.getElementById('lophoc-subtitle');
    if (lopTitle && lopSub) {
      if (role === 'quanly') {
        lopTitle.textContent = 'Quản lý lớp học & phân công';
        lopSub.textContent = 'Tạo lớp, quản lý danh sách sinh viên và phân công nhiều giảng viên phụ trách.';
      } else {
        lopTitle.textContent = 'Lớp học được phân công';
        lopSub.textContent = 'Danh sách các lớp học và sinh viên do Quản lý phân công cho bạn phụ trách/chấm thi.';
      }
    }

    const tcListTitle = document.getElementById('tc-list-title');
    if (tcListTitle) {
      tcListTitle.textContent = role === 'quanly' ? 'Giám sát đề thi & kết quả chấm trong tổ chức' : 'Danh sách đề thi';
    }

    const bcTitle = document.getElementById('bc-heading-title');
    const bcSub = document.getElementById('bc-heading-subtitle');
    if (bcTitle && bcSub) {
      if (role === 'quanly') {
        bcTitle.textContent = 'Báo cáo tổng hợp tổ chức';
        bcSub.textContent = 'Thống kê đề thi và bài chấm toàn tổ chức hoặc lọc theo từng giảng viên';
      } else {
        bcTitle.textContent = 'Báo cáo khảo thí năm học';
        bcSub.textContent = 'Tổng hợp cơ cấu đề thi và kết quả chấm điểm cá nhân';
      }
    }
  }

  async logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (_err) {}
    this.token = '';
    this.user = null;
    localStorage.removeItem('eduexam-token');
    window.location.href = '/login';
  }

  async taiMetadata() {
    if (!this.user || this.user.vaiTro === 'admin' || this.needsOnboarding(this.user)) {
      this.monHocs = [];
      this.lops = [];
      this.lecturers = [];
      return;
    }

    try {
      const [resMon, resLop] = await Promise.all([fetch('/api/metadata/mon-hoc'), fetch('/api/metadata/lop')]);
      const [dataMon, dataLop] = await Promise.all([resMon.json(), resLop.json()]);

      if (dataMon.success) {
        this.monHocs = dataMon.data;
        this.capNhatSelectMonHoc();
      }
      if (dataLop.success) {
        this.lops = dataLop.data;
      }

      if (this.user.vaiTro === 'quanly') {
        const resGv = await fetch('/api/metadata/giang-vien-to-chuc');
        const dataGv = await resGv.json();
        if (dataGv.success) {
          this.lecturers = dataGv.data;
          this.capNhatSelectGiangVien();
        }
      }
    } catch (err) {
      this.toast('Không thể tải dữ liệu danh mục: ' + err.message, 'error');
    }
  }

  capNhatSelectMonHoc() {
    const selects = [
      document.getElementById('ch-filter-mon'),
      document.getElementById('dt-filter-mon'),
      document.getElementById('modal-ch-mon'),
      document.getElementById('modal-dt-mon'),
      document.getElementById('ct-select-mon'),
      document.getElementById('tc-mon')
    ];

    selects.forEach((sel) => {
      if (!sel) return;
      const isFilter = sel.id.includes('filter') || sel.id === 'tc-mon';
      const currentVal = sel.value;
      sel.innerHTML = isFilter ? '<option value="">Tất cả môn học</option>' : '<option value="">-- Chọn môn học --</option>';

      this.monHocs.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.maMon;
        opt.textContent = `${m.maMon} - ${m.tenMon}`;
        sel.appendChild(opt);
      });

      if (currentVal && this.monHocs.some((m) => m.maMon === currentVal)) {
        sel.value = currentVal;
      }
    });
  }

  capNhatSelectGiangVien() {
    const tcSel = document.getElementById('tc-giangvien');
    if (tcSel) {
      const current = tcSel.value;
      tcSel.innerHTML = '<option value="">Tất cả giảng viên</option>';
      this.lecturers.forEach((g) => {
        const opt = document.createElement('option');
        opt.value = g.accountId;
        opt.textContent = `${g.hoTen} (${g.tenDangNhap})`;
        tcSel.appendChild(opt);
      });
      if (current) tcSel.value = current;
    }

    const bcSel = document.getElementById('bc-select-gv');
    if (bcSel) {
      const current = bcSel.value;
      bcSel.innerHTML = '<option value="">Toàn tổ chức</option>';
      this.lecturers.forEach((g) => {
        const opt = document.createElement('option');
        opt.value = g.accountId;
        opt.textContent = `GV: ${g.hoTen}`;
        bcSel.appendChild(opt);
      });
      if (current) bcSel.value = current;
    }
  }

  switchTab(tabName) {
    document.getElementById('mobile-more-menu')?.classList.add('hidden');
    const role = this.user?.vaiTro;
    const allowedTabs = ROLE_TABS[role] || ['dashboard'];
    if (!allowedTabs.includes(tabName)) {
      this.toast('Vai trò hiện tại không có quyền truy cập mục này.', 'error');
      return;
    }

    this.currentTab = tabName;

    document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
    });
    document.querySelectorAll('.mobile-bottom-nav button[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    const titles = {
      dashboard: 'Màn hình chính',
      cauhoi: 'Câu hỏi',
      dethi: 'Đề thi',
      chamthi: 'Chấm thi',
      tracuu: role === 'quanly' ? 'Giám sát đề thi' : 'Tra cứu đề thi',
      monhoc: 'Môn học',
      lophoc: role === 'quanly' ? 'Lớp học & Phân công' : 'Lớp phụ trách',
      thanhvien: 'Giảng viên & Tổ chức',
      baocao: 'Báo cáo',
      taikhoan: 'Quản lý tài khoản',
      tochuc: 'Quản lý tổ chức'
    };
    const titleEl = document.getElementById('topbar-title');
    if (titleEl) titleEl.textContent = titles[tabName] || 'EduExam';

    document.querySelectorAll('.tab-view').forEach((view) => view.classList.add('hidden'));
    const targetView = document.getElementById(`view-${tabName}`);
    if (targetView) targetView.classList.remove('hidden');

    if (tabName === 'dashboard') {
      this.taiDashboardStats();
    } else if (tabName === 'cauhoi') {
      window.uc01?.showListView();
      window.uc01?.taiDanhSach();
    } else if (tabName === 'dethi') {
      window.uc02?.showListView();
      window.uc02?.taiDanhSach();
    } else if (tabName === 'chamthi') {
      window.uc03?.khoiTao();
    } else if (tabName === 'tracuu') {
      window.uc04?.khoiTao();
    } else if (tabName === 'monhoc') {
      window.uc09?.load();
    } else if (tabName === 'lophoc') {
      window.uc07?.load();
    } else if (tabName === 'thanhvien') {
      window.uc08?.loadOrgWorkspace();
    } else if (tabName === 'baocao') {
      window.uc05?.khoiTao();
    } else if (tabName === 'taikhoan') {
      window.uc06?.load();
    } else if (tabName === 'tochuc') {
      window.uc08?.loadAdminOrgs();
    }
  }

  toggleMobileMenu() {
    document.getElementById('mobile-more-menu')?.classList.toggle('hidden');
  }

  async taiDashboardStats() {
    try {
      const res = await fetch('/api/metadata/thong-ke-dashboard');
      const result = await res.json();
      if (!result.success) return;

      const d = result.data;
      const metricsGrid = document.getElementById('dash-metrics-grid');
      const lowerLeft = document.getElementById('dash-lower-left');
      const lowerRight = document.getElementById('dash-lower-right');
      const launchGroups = document.getElementById('dashboard-launch-groups');

      if (!metricsGrid || !lowerLeft || !lowerRight) return;

      if (launchGroups) {
        const shortcuts = {
          admin: [
            { group: 'Quản trị hệ thống', title: 'Tổ chức', icon: 'fa-school', tab: 'tochuc' },
            { group: 'Quản trị hệ thống', title: 'Tài khoản', icon: 'fa-user-shield', tab: 'taikhoan' }
          ],
          quanly: [
            { group: 'Quản lý học tập', title: 'Môn học', icon: 'fa-book-open', tab: 'monhoc' },
            { group: 'Quản lý học tập', title: 'Lớp học', icon: 'fa-folder-open', tab: 'lophoc' },
            { group: 'Quản lý học tập', title: 'Giảng viên', icon: 'fa-users', tab: 'thanhvien' },
            { group: 'Nội dung & công cụ', title: 'Giám sát đề thi', icon: 'fa-file-lines', tab: 'tracuu' },
            { group: 'Nội dung & công cụ', title: 'Báo cáo', icon: 'fa-chart-column', tab: 'baocao' }
          ],
          giangvien: [
            { group: 'Quản lý học tập', title: 'Ngân hàng câu hỏi', icon: 'fa-book-open', tab: 'cauhoi' },
            { group: 'Quản lý học tập', title: 'Đề thi', icon: 'fa-file-lines', tab: 'dethi' },
            { group: 'Quản lý học tập', title: 'Chấm thi', icon: 'fa-square-check', tab: 'chamthi' },
            { group: 'Quản lý học tập', title: 'Lớp phụ trách', icon: 'fa-users', tab: 'lophoc' },
            { group: 'Nội dung & công cụ', title: 'Tra cứu đề thi', icon: 'fa-magnifying-glass', tab: 'tracuu' },
            { group: 'Nội dung & công cụ', title: 'Báo cáo', icon: 'fa-chart-column', tab: 'baocao' }
          ]
        };
        const items = shortcuts[d.role] || [];
        const groups = [...new Set(items.map((item) => item.group))];
        launchGroups.innerHTML = groups.map((group) => `
          <section class="launch-group">
            <div class="launch-group-heading"><h2>${group}</h2></div>
            <div class="dashboard-launch-grid">
              ${items.filter((item) => item.group === group).map((item) => `
                <button class="launch-card" type="button" onclick="window.app.switchTab('${item.tab}')">
                  <span class="launch-icon"><i class="fa-solid ${item.icon}" aria-hidden="true"></i></span>
                  <span class="launch-card-copy"><strong>${item.title}</strong></span>
                  <i class="fa-solid fa-arrow-right launch-arrow" aria-hidden="true"></i>
                </button>`).join('')}
            </div>
          </section>`).join('');
      }

      if (d.role === 'admin') {
        metricsGrid.innerHTML = `
          <button class="metric-card" onclick="window.app.switchTab('tochuc')"><span class="metric-icon blue"><i class="fa-solid fa-school"></i></span><span class="metric-number">${d.tongToChuc || 0}</span><span class="metric-label">Tổ chức (${d.toChucHoatDong || 0} hoạt động)</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
          <button class="metric-card" onclick="window.app.switchTab('taikhoan')"><span class="metric-icon violet"><i class="fa-solid fa-user-tie"></i></span><span class="metric-number">${d.soQuanLy || 0}</span><span class="metric-label">Quản lý tổ chức</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
          <button class="metric-card" onclick="window.app.switchTab('taikhoan')"><span class="metric-icon green"><i class="fa-solid fa-chalkboard-user"></i></span><span class="metric-number">${d.soGiangVien || 0}</span><span class="metric-label">Giảng viên</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
          <button class="metric-card" onclick="window.app.switchTab('taikhoan')"><span class="metric-icon amber"><i class="fa-solid fa-users-gear"></i></span><span class="metric-number">${d.tongTaiKhoan || 0}</span><span class="metric-label">Tổng tài khoản (${d.taiKhoanBiKhoa || 0} khóa)</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
        `;

        lowerLeft.innerHTML = `
          <div class="section-heading"><div><h2>Quy mô vận hành toàn nền tảng</h2><p class="subtle">Tổng hợp từ tất cả các tổ chức đang hoạt động</p></div><span class="section-icon"><i class="fa-solid fa-server"></i></span></div>
          <div class="subject-list">
            <button class="subject-row" onclick="window.app.switchTab('tochuc')"><span class="subject-dot amber-dot"></span><span class="subject-code">ORG</span><span class="subject-name">Tổ chức đang hoạt động</span><span class="subject-count">${d.toChucHoatDong || 0} / ${d.tongToChuc || 0}</span><span class="subject-open"><i class="fa-solid fa-arrow-up-right-from-square"></i></span></button>
            <button class="subject-row" onclick="window.app.switchTab('taikhoan')"><span class="subject-dot violet-dot"></span><span class="subject-code">ACC</span><span class="subject-name">Tài khoản đang hoạt động</span><span class="subject-count">${(d.tongTaiKhoan || 0) - (d.taiKhoanBiKhoa || 0)} / ${d.tongTaiKhoan || 0}</span><span class="subject-open"><i class="fa-solid fa-arrow-up-right-from-square"></i></span></button>
            <div class="subject-row"><span class="subject-dot green-dot"></span><span class="subject-code">EXAM</span><span class="subject-name">Tổng đề thi toàn hệ thống</span><span class="subject-count">${d.tongDeThi || 0} đề</span><span></span></div>
            <div class="subject-row"><span class="subject-dot amber-dot"></span><span class="subject-code">GRADE</span><span class="subject-name">Tổng lượt chấm điểm</span><span class="subject-count">${d.tongBaiCham || 0} bài</span><span></span></div>
          </div>
        `;

        lowerRight.innerHTML = `
          <div class="section-heading"><div><h2>Thao tác nhanh</h2><p class="subtle">Quản trị hệ thống</p></div><span class="section-icon"><i class="fa-solid fa-bolt"></i></span></div>
          <button class="quick-link" onclick="window.app.switchTab('taikhoan'); setTimeout(() => window.uc06.openCreate(), 80);"><span class="quick-icon blue"><i class="fa-solid fa-user-plus"></i></span><span><b>Tạo tài khoản mới</b><small>Cấp tài khoản Quản lý / Giảng viên</small></span><i class="fa-solid fa-arrow-right"></i></button>
          <button class="quick-link" onclick="window.app.switchTab('taikhoan')"><span class="quick-icon violet"><i class="fa-solid fa-user-shield"></i></span><span><b>Quản lý tài khoản</b><small>Khóa/mở khóa và đặt lại mật khẩu</small></span><i class="fa-solid fa-arrow-right"></i></button>
          <button class="quick-link" onclick="window.app.switchTab('tochuc')"><span class="quick-icon green"><i class="fa-solid fa-school"></i></span><span><b>Quản lý tổ chức</b><small>Giám sát trường học & khóa tạm thời</small></span><i class="fa-solid fa-arrow-right"></i></button>
        `;
        return;
      }

      if (d.role === 'quanly') {
        metricsGrid.innerHTML = `
          <button class="metric-card" onclick="window.app.switchTab('thanhvien')"><span class="metric-icon blue"><i class="fa-solid fa-chalkboard-user"></i></span><span class="metric-number">${d.tongGiangVien || 0}</span><span class="metric-label">Giảng viên (${d.soChoDuyet || 0} chờ duyệt)</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
          <button class="metric-card" onclick="window.app.switchTab('lophoc')"><span class="metric-icon violet"><i class="fa-solid fa-users"></i></span><span class="metric-number">${d.tongLop || 0}</span><span class="metric-label">Lớp học (${d.tongSinhVien || 0} SV)</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
          <button class="metric-card" onclick="window.app.switchTab('tracuu')"><span class="metric-icon green"><i class="fa-regular fa-file-lines"></i></span><span class="metric-number">${d.tongDeThi || 0}</span><span class="metric-label">Đề thi toàn tổ chức</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
          <button class="metric-card" onclick="window.app.switchTab('baocao')"><span class="metric-icon amber"><i class="fa-solid fa-check-double"></i></span><span class="metric-number">${d.tongBaiCham || 0}</span><span class="metric-label">Bài đã chấm</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
        `;

        const monList = d.monStats || [];
        const dotClasses = ['amber-dot', 'violet-dot', 'green-dot', 'blue-dot'];
        lowerLeft.innerHTML = `
          <div class="section-heading"><div><h2>Môn học của tổ chức (${monList.length})</h2><p class="subtle">Nhấn vào để quản lý danh mục môn học</p></div><span class="section-icon"><i class="fa-solid fa-book-open"></i></span></div>
          <div class="subject-list">
            ${
              monList.length
                ? monList
                    .map(
                      (m, idx) => `
                  <button class="subject-row" onclick="window.app.switchTab('monhoc')">
                    <span class="subject-dot ${dotClasses[idx % dotClasses.length]}"></span>
                    <span class="subject-code">${this.escapeHtml(m.maMon)}</span>
                    <span class="subject-name">${this.escapeHtml(m.tenMon)}</span>
                    <span class="subject-count">${m.soCauHoi} câu · ${m.soDeThi} đề</span>
                    <span class="subject-open"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                  </button>`
                    )
                    .join('')
                : '<p class="text-xs text-slate-400 py-4 text-center col-span-full">Chưa có môn học nào. Thêm môn học để giảng viên bắt đầu soạn đề.</p>'
            }
          </div>
        `;

        lowerRight.innerHTML = `
          <div class="section-heading"><div><h2>Thao tác nhanh</h2><p class="subtle">Mã tham gia: <span class="font-mono font-bold text-amber-800">${this.escapeHtml(d.toChuc?.maThamGia || '')}</span></p></div><span class="section-icon"><i class="fa-solid fa-bolt"></i></span></div>
          <button class="quick-link" onclick="window.app.switchTab('thanhvien')"><span class="quick-icon blue"><i class="fa-solid fa-user-check"></i></span><span><b>Duyệt giảng viên</b><small>${d.soChoDuyet || 0} yêu cầu đang chờ duyệt</small></span><i class="fa-solid fa-arrow-right"></i></button>
          <button class="quick-link" onclick="window.app.switchTab('lophoc'); setTimeout(() => window.uc07.openCreate(), 80);"><span class="quick-icon violet"><i class="fa-solid fa-users"></i></span><span><b>Tạo lớp & Phân công</b><small>Quản lý sinh viên và nhiều giảng viên phụ trách</small></span><i class="fa-solid fa-arrow-right"></i></button>
          <button class="quick-link" onclick="window.app.switchTab('baocao')"><span class="quick-icon green"><i class="fa-solid fa-chart-pie"></i></span><span><b>Xem báo cáo năm</b><small>Thống kê toàn tổ chức</small></span><i class="fa-solid fa-arrow-right"></i></button>
        `;
        return;
      }

      metricsGrid.innerHTML = `
        <button class="metric-card" onclick="window.app.switchTab('cauhoi')"><span class="metric-icon blue"><i class="fa-regular fa-circle-question"></i></span><span class="metric-number">${d.tongCauHoi || 0}</span><span class="metric-label">Câu hỏi</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
        <button class="metric-card" onclick="window.app.switchTab('dethi')"><span class="metric-icon violet"><i class="fa-regular fa-file-lines"></i></span><span class="metric-number">${d.tongDeThi || 0}</span><span class="metric-label">Đề thi</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
        <button class="metric-card" onclick="window.app.switchTab('chamthi')"><span class="metric-icon green"><i class="fa-solid fa-check"></i></span><span class="metric-number">${d.tongBaiCham || 0}</span><span class="metric-label">Bài đã chấm</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
        <button class="metric-card" onclick="window.app.switchTab('lophoc')"><span class="metric-icon amber"><i class="fa-solid fa-users"></i></span><span class="metric-number">${d.tongSinhVien || 0}</span><span class="metric-label">Sinh viên (${d.tongLop || 0} lớp)</span><i class="fa-solid fa-arrow-up-right-from-square metric-link"></i></button>
      `;

      const monList = d.monStats || [];
      const dotClasses = ['amber-dot', 'violet-dot', 'green-dot', 'blue-dot'];
      lowerLeft.innerHTML = `
        <div class="section-heading"><div><h2>Môn học của tổ chức</h2><p class="subtle">Chọn môn để xem câu hỏi và đề thi</p></div><span class="section-icon"><i class="fa-solid fa-book-open"></i></span></div>
        <div class="subject-list">
          ${
            monList.length
              ? monList
                  .map(
                    (m, idx) => `
                <button class="subject-row" onclick="window.app.locTheoMon('${this.escapeHtml(m.maMon)}')">
                  <span class="subject-dot ${dotClasses[idx % dotClasses.length]}"></span>
                  <span class="subject-code">${this.escapeHtml(m.maMon)}</span>
                  <span class="subject-name">${this.escapeHtml(m.tenMon)}</span>
                  <span class="subject-count">${m.soCauHoi} câu · ${m.soDeThi} đề</span>
                  <span class="subject-open"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                </button>`
                  )
                  .join('')
              : '<p class="text-xs text-slate-400 py-4 text-center col-span-full">Tổ chức chưa có môn học nào.</p>'
          }
        </div>
      `;

      lowerRight.innerHTML = `
        <div class="section-heading"><div><h2>Thao tác nhanh</h2><p class="subtle">Bắt đầu công việc</p></div><span class="section-icon"><i class="fa-solid fa-bolt"></i></span></div>
        <button class="quick-link" onclick="window.uc01.openCreateModal()"><span class="quick-icon blue"><i class="fa-solid fa-plus"></i></span><span><b>Soạn câu hỏi</b><small>Thêm vào ngân hàng</small></span><i class="fa-solid fa-arrow-right"></i></button>
        <button class="quick-link" onclick="window.uc02.openCreateModal()"><span class="quick-icon violet"><i class="fa-solid fa-file-circle-plus"></i></span><span><b>Tạo đề thi</b><small>Phân câu và điểm</small></span><i class="fa-solid fa-arrow-right"></i></button>
        <button class="quick-link" onclick="window.app.switchTab('chamthi')"><span class="quick-icon green"><i class="fa-solid fa-check"></i></span><span><b>Nhập điểm</b><small>Cập nhật sổ điểm lớp phụ trách</small></span><i class="fa-solid fa-arrow-right"></i></button>
      `;
    } catch (err) {
      console.warn('Lỗi tải thống kê dashboard:', err);
    }
  }

  locTheoMon(maMon) {
    if (this.user?.vaiTro !== 'giangvien') return;
    this.switchTab('cauhoi');
    setTimeout(() => {
      const sel = document.getElementById('ch-filter-mon');
      if (sel) {
        sel.value = maMon;
        window.uc01?.taiDanhSach();
      }
    }, 120);
  }

  openProjectSpecModal() {
    document.getElementById('modal-project-spec')?.classList.remove('hidden');
  }

  closeProjectSpecModal() {
    document.getElementById('modal-project-spec')?.classList.add('hidden');
  }

  openDiagramModal(diagKey = 'erd') {
    const modal = document.getElementById('modal-diagram-viewer');
    if (!modal) return;

    const diagrams = {
      erd: {
        src: 'assets/diagrams/erd.png',
        title: 'Biểu đồ Thực thể Liên kết (ERD - Hình 2.18)',
        caption: 'Mô hình dữ liệu quan hệ hệ thống EduExam'
      },
      'class-diagram': {
        src: 'assets/diagrams/class-diagram.png',
        title: 'Biểu đồ Lớp Phân Tích (Hình 2.17)',
        caption: 'Biểu đồ lớp phân tích bài toán Quản lý ra đề và chấm thi'
      },
      'usecase-overview': {
        src: 'assets/diagrams/usecase-overview.png',
        title: 'Biểu đồ Use Case Tổng Quan (Hình 2.1)',
        caption: 'Hệ thống Use Case khảo thí EduExam'
      }
    };

    const target = diagrams[diagKey] || diagrams.erd;
    document.getElementById('modal-diag-img').src = target.src;
    document.getElementById('modal-diag-title').textContent = target.title;
    document.getElementById('modal-diag-caption').textContent = target.caption;
    modal.classList.remove('hidden');
  }

  closeDiagramModal() {
    document.getElementById('modal-diagram-viewer')?.classList.add('hidden');
  }

  toast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');

    const config = {
      success: { bg: 'bg-emerald-600', icon: 'fa-circle-check', title: 'Thành công' },
      error: { bg: 'bg-rose-600', icon: 'fa-circle-exclamation', title: 'Thông báo' },
      warning: { bg: 'bg-amber-600', icon: 'fa-triangle-exclamation', title: 'Lưu ý' },
      info: { bg: 'bg-amber-600', icon: 'fa-circle-info', title: 'Thông báo' }
    }[type] || { bg: 'bg-slate-700', icon: 'fa-bell', title: 'Thông báo' };

    toast.className = `toast ${config.bg} text-white px-4 py-3 rounded-2xl shadow-xl flex items-start space-x-3 text-xs border border-white/20`;
    toast.innerHTML = `
      <div class="text-sm mt-0.5"><i class="fa-solid ${config.icon}"></i></div>
      <div class="flex-1">
        <div class="font-bold mb-0.5">${config.title}</div>
        <div class="leading-relaxed opacity-95">${this.escapeHtml(message)}</div>
      </div>
      <button onclick="this.parentElement.remove()" class="text-white/70 hover:text-white text-xs ml-2">
        <i class="fa-solid fa-xmark"></i>
      </button>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-10px)';
      setTimeout(() => toast.remove(), 250);
    }, 4000);
  }

  confirm(title, message, onConfirm, confirmLabel = 'Xác nhận') {
    const modal = document.getElementById('modal-confirm');
    document.getElementById('modal-confirm-title').textContent = title;
    document.getElementById('modal-confirm-message').textContent = message;

    const btnOk = document.getElementById('modal-confirm-ok');
    const btnCancel = document.getElementById('modal-confirm-cancel');

    const newBtnOk = btnOk.cloneNode(true);
    const newBtnCancel = btnCancel.cloneNode(true);
    newBtnOk.textContent = confirmLabel;
    btnOk.parentNode.replaceChild(newBtnOk, btnOk);
    btnCancel.parentNode.replaceChild(newBtnCancel, btnCancel);

    newBtnOk.onclick = () => {
      modal.classList.add('hidden');
      if (onConfirm) onConfirm();
    };
    newBtnCancel.onclick = () => modal.classList.add('hidden');

    modal.classList.remove('hidden');
  }

  closeConfirmModal() {
    document.getElementById('modal-confirm')?.classList.add('hidden');
  }
}

window.app = new AppController();
