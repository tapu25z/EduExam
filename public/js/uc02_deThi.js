/**
 * Controller cho UC02: Soạn, sửa, xóa đề thi (BM2, QĐ2)
 * Hỗ trợ chuyển đổi Dạng Thẻ (Card View) & Dạng Bảng (Table View)
 */

class UC02Controller {
  constructor() {
    this.danhSach = [];
    this.cauHoiTheoMon = [];
    this.cauHoiDaChon = new Set();
    this.diemCauHoi = {};
    this.searchTerm = '';
  }

  setSearchTerm(value) {
    this.searchTerm = value.trim().toLocaleLowerCase('vi');
    this.render();
  }

  getFilteredList() {
    if (!this.searchTerm) return this.danhSach;
    return this.danhSach.filter((item) =>
      `${item.maDe} ${item.maMon} ${item.tenMon} ${item.maLop} ${item.tenLop}`.toLocaleLowerCase('vi').includes(this.searchTerm)
    );
  }

  async taiDanhSach() {
    try {
      const res = await fetch('/api/de-thi');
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

  async openCreateModal() {
    document.getElementById('modal-dt-title').innerHTML = '<i class="fa-solid fa-plus text-amber-600"></i><span>Tạo đề thi mới</span>';
    document.getElementById('modal-dt-mode').value = 'create';
    document.getElementById('modal-dt-made').value = '';
    document.getElementById('modal-dt-made').removeAttribute('readonly');
    document.getElementById('modal-dt-mon').removeAttribute('disabled');
    document.getElementById('modal-dt-thoiluong').value = '90';
    document.getElementById('modal-dt-hocky').value = 'Học kỳ 1';
    document.getElementById('modal-dt-namhoc').value = '2024-2025';
    this.populateClassSelect('');

    const today = new Date().toISOString().split('T')[0];
    document.getElementById('modal-dt-ngaythi').value = today;

    this.cauHoiDaChon.clear();
    this.diemCauHoi = {};
    this.updateCountPill();

    const selMon = document.getElementById('modal-dt-mon');
    if (selMon && !selMon.value && window.app.monHocs.length > 0) {
      selMon.value = window.app.monHocs[0].maMon;
    }
    await this.onMonChange();

    document.getElementById('modal-dethi').classList.remove('hidden');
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

      document.getElementById('modal-dt-title').innerHTML = '<i class="fa-solid fa-pen-to-square text-amber-600"></i><span>Chỉnh sửa đề thi</span>';
      document.getElementById('modal-dt-mode').value = 'edit';
      document.getElementById('modal-dt-made').value = item.maDe;
      document.getElementById('modal-dt-made').setAttribute('readonly', 'true');
      document.getElementById('modal-dt-mon').value = item.maMon;
      this.populateClassSelect(item.maLop || '');
      document.getElementById('modal-dt-hocky').value = item.hocKy;
      document.getElementById('modal-dt-namhoc').value = item.namHoc;
      document.getElementById('modal-dt-ngaythi').value = item.ngayThi;
      document.getElementById('modal-dt-thoiluong').value = item.thoiLuong;

      this.cauHoiDaChon = new Set(item.cauHois.map(c => c.maCauHoi));
      this.diemCauHoi = Object.fromEntries(item.cauHois.map(c => [c.maCauHoi, Number(c.diemToiDa)]));
      await this.onMonChange();

      document.getElementById('modal-dethi').classList.remove('hidden');
    } catch (err) {
      window.app.toast('Lỗi mở đề thi: ' + err.message, 'error');
    }
  }

  closeModal() {
    const modal = document.getElementById('modal-dethi');
    if (modal) modal.classList.add('hidden');
  }

  populateClassSelect(selectedValue = '') {
    const select = document.getElementById('modal-dt-lop');
    if (!select) return;
    const classes = window.app.lops || [];
    select.innerHTML = '<option value="">-- Chọn lớp --</option>';
    classes.forEach((lop) => {
      const option = document.createElement('option');
      option.value = lop.maLop;
      option.textContent = `${lop.maLop} - ${lop.tenLop}`;
      select.appendChild(option);
    });
    if (!classes.length) {
      select.options[0].textContent = '-- Chưa có lớp được phân công --';
      select.disabled = true;
    } else {
      select.disabled = false;
      select.value = selectedValue;
    }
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
        <div class="text-xs text-amber-600 bg-amber-50 p-3 rounded-xl border border-amber-200">
          Chưa có câu hỏi nào thuộc môn này! Hãy chuyển sang <strong>Ngân hàng câu hỏi</strong> để thêm câu hỏi trước.
        </div>
      `;
      this.updateCountPill();
      return;
    }

    container.innerHTML = this.cauHoiTheoMon.map(ch => {
      const isChecked = this.cauHoiDaChon.has(ch.maCauHoi);
      let badgeClass = 'badge-medium';
      if (ch.doKho === 'Dễ') badgeClass = 'badge-easy';
      else if (ch.doKho === 'Phức Tạp') badgeClass = 'badge-complex';
      else if (ch.doKho === 'Khó') badgeClass = 'badge-hard';

      return `
        <label class="flex items-start space-x-2.5 p-2 rounded-xl border transition cursor-pointer ${
          isChecked ? 'bg-amber-50/80 border-amber-300' : 'bg-white border-slate-200 hover:border-slate-300'
        }">
          <input type="checkbox" value="${ch.maCauHoi}" ${isChecked ? 'checked' : ''} onchange="window.uc02.toggleQuestion('${ch.maCauHoi}', this.checked)" class="mt-1 text-amber-600 rounded focus:ring-amber-500">
          <div class="flex-1 text-xs">
            <div class="flex items-center space-x-2 mb-1">
              <span class="font-mono font-bold text-slate-800">${ch.maCauHoi}</span>
              <span class="px-1.5 py-0.2 rounded text-[10px] font-bold ${badgeClass}">${ch.doKho}</span>
            </div>
            <p class="text-slate-600 leading-relaxed">${ch.noiDung}</p>
            ${isChecked ? `<div class="flex items-center gap-2 mt-2 font-semibold text-slate-700">Điểm câu <input type="number" min="0.5" max="10" step="0.5" value="${this.diemCauHoi[ch.maCauHoi] ?? ''}" onchange="window.uc02.setQuestionScore('${ch.maCauHoi}',this.value)" class="w-20 p-1.5 border rounded-lg"> / 10</div>` : ''}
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
      if (this.diemCauHoi[maCauHoi] === undefined) this.diemCauHoi[maCauHoi] = 0.5;
    } else {
      this.cauHoiDaChon.delete(maCauHoi);
      delete this.diemCauHoi[maCauHoi];
    }
    this.renderQuestionPicker();
  }

  updateCountPill() {
    const pill = document.getElementById('modal-dt-count-pill');
    if (!pill) return;
    const count = this.cauHoiDaChon.size;
    pill.textContent = `Đã chọn: ${count}/5 câu`;

    if (count >= 1 && count <= 5) {
      pill.className = 'text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300';
    } else {
      pill.className = 'text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300';
    }
    const total = [...this.cauHoiDaChon].reduce((sum,id)=>sum+(Number(this.diemCauHoi[id])||0),0);
    const scoreEl=document.getElementById('modal-dt-score-summary');
    if(scoreEl){scoreEl.textContent=`Tổng điểm đã phân bổ: ${total.toFixed(1)}/10`;scoreEl.className=`text-xs font-bold ${Math.abs(total-10)<1e-7?'text-emerald-700':'text-amber-700'}`;}
  }

  setQuestionScore(id, value) { this.diemCauHoi[id] = Number(value); this.updateCountPill(); }

  async submitForm(event) {
    event.preventDefault();
    const mode = document.getElementById('modal-dt-mode').value;
    const maDe = document.getElementById('modal-dt-made').value.trim();
    const maMon = document.getElementById('modal-dt-mon').value;
    const maLop = document.getElementById('modal-dt-lop').value;
    const hocKy = document.getElementById('modal-dt-hocky').value;
    const namHoc = document.getElementById('modal-dt-namhoc').value.trim();
    const ngayThi = document.getElementById('modal-dt-ngaythi').value;
    const thoiLuong = Number(document.getElementById('modal-dt-thoiluong').value);
    const danhSachCauHoi = Array.from(this.cauHoiDaChon, maCauHoi => ({ maCauHoi, diemToiDa:Number(this.diemCauHoi[maCauHoi]) }));

    if (isNaN(thoiLuong) || thoiLuong < 30 || thoiLuong > 180) {
      window.app.toast('Thời lượng thi hợp lệ là từ 30 đến 180 phút!', 'error');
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
          body: JSON.stringify({ maDe, maMon, maLop, hocKy, namHoc, ngayThi, thoiLuong, danhSachCauHoi })
        });
      } else {
        res = await fetch(`/api/de-thi/${maDe}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maMon, maLop, hocKy, namHoc, ngayThi, thoiLuong, danhSachCauHoi })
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
