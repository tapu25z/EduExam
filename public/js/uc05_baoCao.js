/**
 * Controller cho UC05: Lập báo cáo năm học (BM5) & Biểu đồ thống kê
 * Hỗ trợ báo cáo cá nhân (Giảng viên) và báo cáo toàn tổ chức / lọc theo GV (Quản lý)
 */

class UC05Controller {
  constructor() {
    this.chartDeThi = null;
    this.chartBaiCham = null;
    this.lastReportData = null;
    this.lastScopeLabel = '';
    this.sort = { key: null, dir: 'asc' };
    this.previewZoomMode = 'fit';
    this._onPreviewResize = () => this.applyPreviewA4Scale();
  }

  toggleSort(key) {
    if (this.sort.key === key) {
      this.sort.dir = this.sort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sort.key = key;
      this.sort.dir = 'asc';
    }
    if (this.lastReportData) {
      this.renderTable(this.lastReportData.chiTiet || []);
    }
  }

  updateSortHeaders() {
    document.querySelectorAll('[data-bc-sort]').forEach((btn) => {
      const isCurrent = btn.dataset.bcSort === this.sort.key;
      btn.classList.toggle('is-active', isCurrent);
      const icon = btn.querySelector('.th-sort-icon');
      if (icon) {
        icon.className = `fa-solid ${isCurrent ? (this.sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'} th-sort-icon`;
      }
    });
  }

  getSortedRows(rows) {
    const list = [...rows];
    const { key, dir } = this.sort;
    if (!key) return list;
    const factor = dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (key === 'tenMon') {
        cmp = String(a.tenMon || '').localeCompare(String(b.tenMon || ''), 'vi', { sensitivity: 'base' });
      } else {
        cmp = Number(a[key] || 0) - Number(b[key] || 0);
      }
      return cmp * factor;
    });
    return list;
  }

  async khoiTao() {
    await this.taiDanhSachNam();
    this.lapBaoCao();
  }

  async onFilterChange() {
    await this.taiDanhSachNam();
    await this.lapBaoCao();
  }

  async taiDanhSachNam() {
    const sel = document.getElementById('bc-select-nam');
    if (!sel) return;

    const giangVienId = window.app.user?.vaiTro === 'quanly' ? document.getElementById('bc-select-gv')?.value || '' : '';
    const params = new URLSearchParams();
    if (giangVienId) params.append('giangVienId', giangVienId);

    try {
      const res = await fetch(`/api/bao-cao/danh-sach-nam?${params.toString()}`);
      const data = await res.json();
      if (data.success && data.data.length > 0) {
        const current = sel.value;
        sel.innerHTML = '';
        data.data.forEach((nam, idx) => {
          const opt = document.createElement('option');
          opt.value = nam;
          opt.textContent = nam;
          if (idx === 0) opt.selected = true;
          sel.appendChild(opt);
        });
        if (current && data.data.includes(current)) {
          sel.value = current;
        }
      }
    } catch (err) {
      console.warn('Lỗi tải danh sách năm:', err);
    }
  }

  async lapBaoCao() {
    const namHoc = document.getElementById('bc-select-nam')?.value;
    if (!namHoc) {
      window.app.toast('Vui lòng chọn năm học!', 'warning');
      return;
    }

    const params = new URLSearchParams({ namHoc });
    if (window.app.user?.vaiTro === 'quanly') {
      const gvId = document.getElementById('bc-select-gv')?.value || '';
      if (gvId) params.append('giangVienId', gvId);
    }

    try {
      const res = await fetch(`/api/bao-cao?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        this.renderBaoCao(data.data);
      } else {
        window.app.toast(data.message, 'error');
      }
    } catch (err) {
      window.app.toast('Lỗi lập báo cáo: ' + err.message, 'error');
    }
  }

  renderBaoCao(reportData) {
    const { namHoc, tongSoDeThi, tongSoBaiCham, chiTiet } = reportData;
    this.lastReportData = reportData;

    const gvSel = document.getElementById('bc-select-gv');
    const gvLabel =
      window.app.user?.vaiTro === 'quanly' && gvSel?.value
        ? ` • ${gvSel.options[gvSel.selectedIndex]?.text || ''}`
        : window.app.user?.vaiTro === 'quanly'
          ? ' • Toàn tổ chức'
          : '';
    this.lastScopeLabel =
      window.app.user?.vaiTro === 'quanly' && gvSel?.value
        ? gvSel.options[gvSel.selectedIndex]?.text || ''
        : window.app.user?.vaiTro === 'quanly'
          ? 'Toàn tổ chức'
          : window.app.user?.hoTen || 'Giảng viên';

    document.getElementById('bc-table-subtitle').textContent =
      `Năm học: ${namHoc}${gvLabel} • Tổng số đề: ${tongSoDeThi} • Tổng số bài chấm: ${tongSoBaiCham}`;

    const deBadge = document.getElementById('bc-chart-de-badge');
    if (deBadge) deBadge.textContent = `Tổng: ${tongSoDeThi} đề`;
    const baiBadge = document.getElementById('bc-chart-bai-badge');
    if (baiBadge) baiBadge.textContent = `Tổng: ${tongSoBaiCham} bài`;

    this.renderTable(chiTiet);
    this.renderCharts(chiTiet, tongSoDeThi, tongSoBaiCham);
  }

  renderTable(chiTiet = []) {
    this.updateSortHeaders();
    const tbody = document.getElementById('bc-table-body');
    if (!tbody) return;
    const rows = this.getSortedRows(chiTiet);
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (item, idx) => `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3 px-4 text-center font-mono text-slate-400">${idx + 1}</td>
        <td class="py-3 px-4">
          <span class="font-bold text-slate-800">${window.app.escapeHtml(item.tenMon)}</span>
          <span class="text-[11px] text-slate-400 block font-mono">${window.app.escapeHtml(item.maMon)}</span>
        </td>
        <td class="py-3 px-4 text-center font-bold text-amber-700">${item.soLuongDeThi}</td>
        <td class="py-3 px-4 text-center font-bold text-emerald-700">${item.soLuongBaiCham}</td>
        <td class="py-3 px-4 min-w-[140px]">
          <div class="flex items-center space-x-2">
            <div class="flex-1 liquid-progress-bg h-2.5">
              <div class="liquid-progress-fill liquid-bar-blue" style="width: ${item.tiLeDeThi}%"></div>
            </div>
            <span class="font-mono font-bold text-xs text-amber-700 shrink-0 w-12 text-right">
              ${item.tiLeDeThiText}
            </span>
          </div>
        </td>
        <td class="py-3 px-4 min-w-[140px]">
          <div class="flex items-center space-x-2">
            <div class="flex-1 liquid-progress-bg h-2.5">
              <div class="liquid-progress-fill liquid-bar-emerald" style="width: ${item.tiLeBaiCham}%"></div>
            </div>
            <span class="font-mono font-bold text-xs text-emerald-700 shrink-0 w-12 text-right">
              ${item.tiLeBaiChamText}
            </span>
          </div>
        </td>
      </tr>
    `
          )
          .join('')
      : '<tr><td colspan="6" class="py-8 text-center text-slate-400">Chưa có môn học nào để thống kê.</td></tr>';
  }

  captureChartImages() {
    const chartDeCanvas = document.getElementById('chart-de-thi');
    const chartBaiCanvas = document.getElementById('chart-bai-cham');
    return {
      chartDeImg: chartDeCanvas && this.chartDeThi ? chartDeCanvas.toDataURL('image/png') : '',
      chartBaiImg: chartBaiCanvas && this.chartBaiCham ? chartBaiCanvas.toDataURL('image/png') : ''
    };
  }

  async xemTruocBaoCao() {
    if (!this.lastReportData) {
      await this.lapBaoCao();
    }
    const reportData = this.lastReportData;
    if (!reportData) {
      window.app.toast('Chưa có dữ liệu báo cáo để xem trước.', 'warning');
      return;
    }

    const content = document.getElementById('preview-baocao-content');
    const modal = document.getElementById('modal-preview-baocao');
    if (!content || !modal) return;

    const orgName = window.app.user?.toChuc?.tenToChuc || 'ĐƠN VỊ TỔ CHỨC KHẢO THÍ';
    const { chartDeImg, chartBaiImg } = this.captureChartImages();
    const htmlBody = window.eduExport.buildReportDocumentHtml(reportData, {
      orgName,
      scopeLabel: this.lastScopeLabel,
      logoSrc: 'assets/eduexam-icon.svg?v=6',
      chartDeImg,
      chartBaiImg
    });

    content.innerHTML = `
      <div id="preview-baocao-stage" class="exam-a4-stage">
        <div id="preview-baocao-paper" class="exam-a4-sheet">${htmlBody}</div>
      </div>
    `;

    modal.classList.remove('hidden');
    content.scrollTop = 0;
    this.previewZoomMode = 'fit';
    this.updatePreviewZoomButtons();
    requestAnimationFrame(() => this.applyPreviewA4Scale());
    window.addEventListener('resize', this._onPreviewResize);
  }

  setPreviewZoom(mode = 'fit') {
    this.previewZoomMode = mode === 'actual' ? 'actual' : 'fit';
    this.updatePreviewZoomButtons();
    this.applyPreviewA4Scale();
  }

  updatePreviewZoomButtons() {
    document.querySelectorAll('[data-bc-preview-zoom]').forEach((btn) => {
      const active = btn.dataset.bcPreviewZoom === this.previewZoomMode;
      btn.classList.toggle('is-active', active);
    });
  }

  applyPreviewA4Scale() {
    const modal = document.getElementById('modal-preview-baocao');
    const viewport = document.getElementById('preview-baocao-content');
    const stage = document.getElementById('preview-baocao-stage');
    const paper = document.getElementById('preview-baocao-paper');
    if (!modal || modal.classList.contains('hidden') || !viewport || !stage || !paper) return;

    const sheetW = 794;
    const sheetH = Math.max(1123, paper.scrollHeight);
    const padX = 36;
    const padY = 32;
    const availW = Math.max(300, viewport.clientWidth - padX);
    const availH = Math.max(360, viewport.clientHeight - padY);

    let scale = 1;
    if (this.previewZoomMode === 'fit') {
      scale = Math.min(1, availW / sheetW, availH / 1123);
    } else {
      scale = Math.min(1, availW / sheetW);
    }

    paper.style.transform = `scale(${scale})`;
    paper.style.transformOrigin = 'top left';
    stage.style.width = `${Math.round(sheetW * scale)}px`;
    stage.style.height = `${Math.round(sheetH * scale)}px`;
  }

  closePreviewModal() {
    document.getElementById('modal-preview-baocao')?.classList.add('hidden');
    window.removeEventListener('resize', this._onPreviewResize);
  }

  async taiBaoCaoPdf() {
    if (!this.lastReportData) {
      await this.lapBaoCao();
    }
    const reportData = this.lastReportData;
    if (!reportData) {
      window.app.toast('Chưa có dữ liệu báo cáo để xuất.', 'warning');
      return;
    }

    try {
      const orgName = window.app.user?.toChuc?.tenToChuc || 'ĐƠN VỊ TỔ CHỨC KHẢO THÍ';
      const logoSrc = await window.eduExport.getEduExamLogoPng();
      const { chartDeImg, chartBaiImg } = this.captureChartImages();

      const htmlBody = window.eduExport.buildReportDocumentHtml(reportData, {
        orgName,
        scopeLabel: this.lastScopeLabel,
        logoSrc,
        chartDeImg,
        chartBaiImg
      });
      const filename = `BaoCao_KhaoThi_${reportData.namHoc}`;
      const title = `Báo cáo tổng hợp khảo thí - Năm học ${reportData.namHoc}`;

      window.app.toast('Đang tạo file PDF báo cáo...', 'info');
      await window.eduExport.downloadPdf(htmlBody, filename, title);
      window.app.toast(`Đã xuất file PDF: ${filename}.pdf`, 'success');
    } catch (err) {
      window.app.toast('Lỗi xuất báo cáo: ' + err.message, 'error');
    }
  }

  getPalette() {
    return ['#b77900', '#0f766e', '#2563eb', '#d97706', '#6366f1', '#10b981', '#8b5cf6', '#ea580c'];
  }

  hexToRgba(hex, alpha = 1) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  highlightSlice(index) {
    document.querySelectorAll('#bc-chart-de-legend .bc-legend-item').forEach((el, i) => {
      el.classList.toggle('is-active', i === index);
    });
    if (!this.chartDeThi || !this.lastReportData?.tongSoDeThi) return;
    if (index >= 0) {
      this.chartDeThi.setActiveElements([{ datasetIndex: 0, index }]);
      this.chartDeThi.tooltip?.setActiveElements([{ datasetIndex: 0, index }], { x: 0, y: 0 });
    } else {
      this.chartDeThi.setActiveElements([]);
      this.chartDeThi.tooltip?.setActiveElements([], { x: 0, y: 0 });
    }
    this.chartDeThi.update('none');
  }

  renderDoughnutLegend(chiTiet, colors, tongSoDeThi) {
    const container = document.getElementById('bc-chart-de-legend');
    if (!container) return;

    if (!chiTiet.length) {
      container.innerHTML = '<div class="text-xs text-slate-400 text-center py-6">Chưa có môn học thống kê.</div>';
      return;
    }

    container.innerHTML = chiTiet
      .map((item, idx) => {
        const color = colors[idx];
        const pct = tongSoDeThi > 0 ? (item.soLuongDeThi / tongSoDeThi) * 100 : 0;
        return `
          <div class="bc-legend-item" data-slice-idx="${idx}" onmouseenter="window.uc05.highlightSlice(${idx})" onmouseleave="window.uc05.highlightSlice(-1)">
            <div class="flex items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color};"></span>
                <span class="font-mono font-bold text-slate-800 shrink-0">${window.app.escapeHtml(item.maMon)}</span>
                <span class="text-[11px] text-slate-500 truncate" title="${window.app.escapeHtml(item.tenMon)}">${window.app.escapeHtml(item.tenMon)}</span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0 font-mono">
                <span class="font-bold text-slate-800">${item.soLuongDeThi}</span>
                <span class="text-[10.5px] text-slate-400 w-10 text-right">${item.tiLeDeThiText}</span>
              </div>
            </div>
            <div class="bc-legend-bar">
              <div class="bc-legend-bar-fill" style="width:${pct.toFixed(1)}%;background:${color};"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  renderCharts(chiTiet, tongSoDeThi = 0, tongSoBaiCham = 0) {
    const labels = chiTiet.map((c) => `${c.maMon}`);
    const dataDeThi = chiTiet.map((c) => Number(c.soLuongDeThi || 0));
    const dataBaiCham = chiTiet.map((c) => Number(c.soLuongBaiCham || 0));

    const palette = this.getPalette();
    const colors = chiTiet.map((_, i) => palette[i % palette.length]);
    const hasExams = tongSoDeThi > 0;
    const hasGraded = tongSoBaiCham > 0;

    this.renderDoughnutLegend(chiTiet, colors, tongSoDeThi);

    // 1. Doughnut Chart: Cơ cấu Đề thi theo Môn
    const ctxDe = document.getElementById('chart-de-thi')?.getContext('2d');
    if (ctxDe) {
      if (this.chartDeThi) this.chartDeThi.destroy();

      const centerTotalPlugin = {
        id: 'centerTotalPlugin',
        afterDraw(chart) {
          const { ctx, chartArea } = chart;
          if (!chartArea) return;
          const cx = (chartArea.left + chartArea.right) / 2;
          const cy = (chartArea.top + chartArea.bottom) / 2;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = hasExams ? '#0f172a' : '#94a3b8';
          ctx.font = '800 26px Inter, system-ui, sans-serif';
          ctx.fillText(String(tongSoDeThi), cx, cy - 7);
          ctx.fillStyle = '#64748b';
          ctx.font = '600 11px Inter, system-ui, sans-serif';
          ctx.fillText(hasExams ? 'đề thi' : 'chưa có đề', cx, cy + 14);
          ctx.restore();
        }
      };

      const arcPercentPlugin = {
        id: 'arcPercentPlugin',
        afterDatasetsDraw(chart) {
          if (!hasExams) return;
          const { ctx } = chart;
          const meta = chart.getDatasetMeta(0);
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 10.5px Inter, system-ui, sans-serif';
          meta.data.forEach((arc, i) => {
            const val = dataDeThi[i] || 0;
            const pct = (val / tongSoDeThi) * 100;
            const angleSpan = arc.endAngle - arc.startAngle;
            if (pct < 9 || angleSpan < 0.45) return;
            const midAngle = (arc.startAngle + arc.endAngle) / 2;
            const midRadius = (arc.innerRadius + arc.outerRadius) / 2;
            const x = arc.x + Math.cos(midAngle) * midRadius;
            const y = arc.y + Math.sin(midAngle) * midRadius;
            ctx.fillText(`${Math.round(pct)}%`, x, y);
          });
          ctx.restore();
        }
      };

      this.chartDeThi = new Chart(ctxDe, {
        type: 'doughnut',
        data: {
          labels: hasExams ? chiTiet.map((c) => `${c.maMon} · ${c.tenMon}`) : ['Chưa có đề thi'],
          datasets: [
            {
              data: hasExams ? dataDeThi : [1],
              backgroundColor: hasExams ? colors : ['#e2e8f0'],
              borderWidth: hasExams ? 3 : 0,
              borderColor: '#ffffff',
              borderRadius: hasExams ? 6 : 0,
              hoverOffset: hasExams ? 8 : 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          layout: { padding: 8 },
          onHover: (_evt, elements) => {
            if (!hasExams) return;
            const idx = elements.length ? elements[0].index : -1;
            document.querySelectorAll('#bc-chart-de-legend .bc-legend-item').forEach((el, i) => {
              el.classList.toggle('is-active', i === idx);
            });
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: hasExams,
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              titleFont: { family: 'Inter, system-ui, sans-serif', size: 12, weight: '700' },
              bodyFont: { family: 'Inter, system-ui, sans-serif', size: 11.5 },
              padding: 10,
              cornerRadius: 10,
              displayColors: true,
              boxPadding: 5,
              callbacks: {
                title: (items) => items[0]?.label || '',
                label: (ctx) => {
                  const item = chiTiet[ctx.dataIndex];
                  if (!item) return '';
                  return ` ${item.soLuongDeThi} đề thi (${item.tiLeDeThiText})`;
                }
              }
            }
          }
        },
        plugins: [centerTotalPlugin, arcPercentPlugin]
      });
    }

    // 2. Vertical Gradient Bar Chart: Số lượng Bài thi đã chấm theo Môn
    const ctxBai = document.getElementById('chart-bai-cham')?.getContext('2d');
    if (ctxBai) {
      if (this.chartBaiCham) this.chartBaiCham.destroy();

      const maxVal = Math.max(...dataBaiCham, 0);
      const suggestedMax = maxVal > 0 ? Math.max(maxVal + 2, Math.ceil(maxVal * 1.22)) : 5;
      const avgVal = chiTiet.length > 0 ? tongSoBaiCham / chiTiet.length : 0;

      const barValueLabelsPlugin = {
        id: 'barValueLabelsPlugin',
        afterDatasetsDraw(chart) {
          const { ctx } = chart;
          const meta = chart.getDatasetMeta(0);
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          meta.data.forEach((bar, i) => {
            const val = dataBaiCham[i] ?? 0;
            ctx.font = val > 0 ? '700 11.5px Inter, system-ui, sans-serif' : '600 11px Inter, system-ui, sans-serif';
            ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.strokeText(String(val), bar.x, bar.y - 5);
            ctx.fillStyle = val > 0 ? '#1e293b' : '#94a3b8';
            ctx.fillText(String(val), bar.x, bar.y - 5);
          });
          ctx.restore();
        }
      };

      const averageLinePlugin = {
        id: 'averageLinePlugin',
        afterDatasetsDraw(chart) {
          if (!hasGraded || chiTiet.length < 2) return;
          const { ctx, chartArea, scales } = chart;
          const yScale = scales.y;
          if (!yScale || !chartArea) return;
          const yPos = yScale.getPixelForValue(avgVal);
          if (yPos < chartArea.top || yPos > chartArea.bottom) return;

          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
          ctx.lineWidth = 1.25;
          ctx.moveTo(chartArea.left, yPos);
          ctx.lineTo(chartArea.right, yPos);
          ctx.stroke();
          ctx.setLineDash([]);

          const label = `TB: ${avgVal.toFixed(1)}`;
          ctx.font = '700 10px Inter, system-ui, sans-serif';
          const textW = ctx.measureText(label).width;
          const pillW = textW + 12;
          const pillH = 18;
          const pillX = chartArea.right - pillW - 2;
          const pillY = Math.max(chartArea.top + 2, yPos - pillH - 4);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(pillX, pillY, pillW, pillH, 9);
          } else {
            ctx.rect(pillX, pillY, pillW, pillH);
          }
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#475569';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
          ctx.restore();
        }
      };

      const emptyBarPlugin = {
        id: 'emptyBarPlugin',
        afterDraw(chart) {
          if (hasGraded) return;
          const { ctx, chartArea } = chart;
          if (!chartArea) return;
          ctx.save();
          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Chưa có bài chấm trong năm học này', (chartArea.left + chartArea.right) / 2, (chartArea.top + chartArea.bottom) / 2);
          ctx.restore();
        }
      };

      const self = this;
      this.chartBaiCham = new Chart(ctxBai, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Số lượng bài chấm',
              data: dataBaiCham,
              backgroundColor(context) {
                const { chart, dataIndex } = context;
                const { ctx, chartArea } = chart;
                const hex = colors[dataIndex] || '#b77900';
                if (!chartArea) return hex;
                const grad = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
                grad.addColorStop(0, self.hexToRgba(hex, 0.96));
                grad.addColorStop(1, self.hexToRgba(hex, 0.62));
                return grad;
              },
              hoverBackgroundColor: colors,
              borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
              borderSkipped: 'bottom',
              maxBarThickness: 42,
              barPercentage: 0.62,
              categoryPercentage: 0.78
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 18, right: 8, left: 2, bottom: 0 } },
          scales: {
            y: {
              beginAtZero: true,
              suggestedMax,
              border: { display: false, dash: [4, 4] },
              grid: {
                color: '#eceae4'
              },
              ticks: {
                precision: 0,
                maxTicksLimit: 6,
                color: '#94a3b8',
                font: { family: 'Inter, system-ui, sans-serif', size: 11 }
              }
            },
            x: {
              border: { display: false },
              grid: { display: false },
              ticks: {
                color: '#334155',
                font: { family: 'JetBrains Mono, monospace', size: 11, weight: '700' }
              }
            }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              titleFont: { family: 'Inter, system-ui, sans-serif', size: 12, weight: '700' },
              bodyFont: { family: 'Inter, system-ui, sans-serif', size: 11.5 },
              padding: 10,
              cornerRadius: 10,
              displayColors: true,
              boxPadding: 5,
              callbacks: {
                title: (items) => {
                  const item = chiTiet[items[0]?.dataIndex];
                  return item ? `${item.maMon} · ${item.tenMon}` : '';
                },
                label: (ctx) => {
                  const item = chiTiet[ctx.dataIndex];
                  if (!item) return '';
                  return ` ${item.soLuongBaiCham} bài đã chấm (${item.tiLeBaiChamText})`;
                }
              }
            }
          }
        },
        plugins: [averageLinePlugin, barValueLabelsPlugin, emptyBarPlugin]
      });
    }
  }
}

window.uc05 = new UC05Controller();
