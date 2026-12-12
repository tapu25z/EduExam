/**
 * Tiện ích xuất đề thi & báo cáo ra file PDF (.pdf) hoặc Word (.doc)
 * Hỗ trợ font Times New Roman tiếng Việt chuẩn, logo EduExam và biểu đồ Chart.js
 */

(function () {
  let cachedLogoPng = null;

  function escapeHtml(value = '') {
    const div = document.createElement('div');
    div.textContent = String(value ?? '');
    return div.innerHTML;
  }

  function formatScore(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '0';
    return Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, '');
  }

  function formatDateVN(dateStr) {
    if (!dateStr) return '--';
    const parts = String(dateStr).slice(0, 10).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  }

  function splitOrgLines(orgName = '') {
    const raw = (orgName || 'ĐƠN VỊ TỔ CHỨC KHẢO THÍ').trim();
    const match = raw.match(/^(.*?)\s*[-–—]\s*(ĐHQG.*|Đại học Quốc gia.*)$/i);
    if (match) {
      const parentRaw = match[2].trim();
      const parentLine = /^ĐHQG[\.\s-]*HCM$/i.test(parentRaw)
        ? 'ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH'
        : parentRaw.toUpperCase();
      return {
        topLine: parentLine,
        mainLines: formatSchoolLines(match[1].trim().toUpperCase())
      };
    }
    return {
      topLine: '',
      mainLines: formatSchoolLines(raw.toUpperCase())
    };
  }

  function formatSchoolLines(upperName) {
    if (/^TRƯỜNG ĐẠI HỌC\s+/.test(upperName) && upperName.length > 26) {
      return ['TRƯỜNG ĐẠI HỌC', upperName.replace(/^TRƯỜNG ĐẠI HỌC\s+/, '')];
    }
    return [upperName];
  }

  async function getEduExamLogoPng() {
    if (cachedLogoPng) return cachedLogoPng;
    try {
      const res = await fetch('assets/eduexam-icon.svg?v=6');
      const svgText = await res.text();
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const dataUrl = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 96;
          canvas.height = 96;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 96, 96);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve('');
        };
        img.src = url;
      });
      cachedLogoPng = dataUrl;
      return dataUrl;
    } catch (_err) {
      return '';
    }
  }

  function buildBrandRowHtml(logoSrc, rightText = '') {
    const imgHtml = logoSrc
      ? `<img src="${logoSrc}" alt="EduExam" width="24" height="24" style="width:24px;height:24px;vertical-align:middle;margin-right:6px;display:inline-block;" />`
      : '';
    const rightCell = rightText
      ? `<td style="width:50%;text-align:right;vertical-align:middle;padding:0 4px 0 0;font-family:'Times New Roman',serif;font-size:10.5pt;color:#475569;word-break:break-word;">${escapeHtml(rightText)}</td>`
      : '';
    return `
      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;table-layout:fixed;">
        <tr>
          <td style="width:${rightText ? '50%' : '100%'};text-align:left;vertical-align:middle;padding:0;">
            ${imgHtml}<span style="font-family:'Poppins','Segoe UI',Arial,sans-serif;font-weight:900;font-size:15pt;letter-spacing:-0.4px;vertical-align:middle;"><span style="color:#243247;">Edu</span><span style="color:#A66B00;">Exam</span></span>
          </td>
          ${rightCell}
        </tr>
      </table>
    `;
  }

  function buildExamDocumentHtml(dt, { orgName, logoSrc } = {}) {
    const org = splitOrgLines(orgName);
    const leftTop = org.topLine
      ? `<div style="font-size:11.5pt;font-weight:400;line-height:1.35;">${escapeHtml(org.topLine)}</div>`
      : '';
    const leftMain = org.mainLines
      .map((line) => `<div style="font-size:11.5pt;font-weight:700;line-height:1.35;">${escapeHtml(line)}</div>`)
      .join('');

    const examCodeBox = `
      <table style="margin:7px auto 0 auto;border-collapse:collapse;">
        <tr>
          <td style="border:1.5px solid #111827;padding:3px 14px;font-size:11pt;font-weight:700;letter-spacing:0.3px;text-align:center;line-height:1.3;color:#111827;">
            Mã đề: ${escapeHtml(dt.maDe)}
          </td>
        </tr>
      </table>
    `;

    const questionsHtml = (dt.cauHois || [])
      .map(
        (q, idx) => `
        <div style="margin-bottom:14px;page-break-inside:avoid;">
          <p style="margin:0 0 5px 0;font-size:12.5pt;line-height:1.5;">
            <strong>Câu ${idx + 1} (${formatScore(q.diemToiDa)} điểm):</strong>
          </p>
          <div style="margin:0 0 0 12px;font-size:12pt;line-height:1.6;white-space:pre-line;text-align:justify;">${escapeHtml(q.noiDung)}</div>
        </div>
      `
      )
      .join('');

    return `
      <div style="box-sizing:border-box;width:100%;max-width:100%;font-family:'Times New Roman',Georgia,serif;color:#111827;background:#ffffff;line-height:1.5;">
        ${buildBrandRowHtml(logoSrc, '')}

        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;table-layout:fixed;">
          <tr>
            <td style="width:46%;vertical-align:top;text-align:center;padding:0 8px 0 0;">
              ${leftTop}
              ${leftMain}
              <div style="width:110px;border-bottom:1.5px solid #111827;margin:10px auto 0 auto;height:1px;"></div>
            </td>
            <td style="width:54%;vertical-align:top;text-align:center;padding:0 0 0 8px;">
              <div style="font-size:13.5pt;font-weight:700;text-transform:uppercase;line-height:1.3;letter-spacing:0.2px;">ĐỀ THI KẾT THÚC HỌC PHẦN</div>
              <div style="font-size:12pt;font-weight:700;margin-top:4px;line-height:1.4;">Môn: ${escapeHtml(dt.tenMon)} (${escapeHtml(dt.maMon)})</div>
              <div style="font-size:11.5pt;margin-top:2px;line-height:1.4;">${escapeHtml(dt.hocKy)} — Năm học ${escapeHtml(dt.namHoc)}</div>
              <div style="font-size:11.5pt;font-style:italic;margin-top:2px;line-height:1.4;">Thời gian làm bài: ${dt.thoiLuong} phút</div>
              ${examCodeBox}
            </td>
          </tr>
        </table>

        <div style="border-top:1px solid #cbd5e1;padding-top:16px;margin-top:4px;">
          ${questionsHtml}
        </div>

        <div style="text-align:center;margin-top:26px;">
          <div style="font-size:11.5pt;font-weight:700;letter-spacing:2px;">--- HẾT ---</div>
          <div style="font-size:10.5pt;font-style:italic;color:#475569;margin-top:4px;">(Thí sinh không được sử dụng tài liệu trừ khi có quy định khác của đề thi)</div>
        </div>
      </div>
    `;
  }

  function buildReportDocumentHtml(reportData, { orgName, scopeLabel, logoSrc, chartDeImg, chartBaiImg } = {}) {
    const { namHoc, tongSoDeThi, tongSoBaiCham, chiTiet = [] } = reportData;
    const org = splitOrgLines(orgName);
    const leftTop = org.topLine
      ? `<div style="font-size:11pt;font-weight:400;line-height:1.35;">${escapeHtml(org.topLine)}</div>`
      : '';
    const leftMain = org.mainLines
      .map((line) => `<div style="font-size:11pt;font-weight:700;line-height:1.35;">${escapeHtml(line)}</div>`)
      .join('');

    const todayStr = formatDateVN(new Date().toISOString().slice(0, 10));

    const rowsHtml = chiTiet.length
      ? chiTiet
          .map(
            (item) => `
          <tr>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:center;">${item.stt}</td>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;font-weight:700;">${escapeHtml(item.maMon)}</td>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;">${escapeHtml(item.tenMon)}</td>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:center;font-weight:700;">${item.soLuongDeThi}</td>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:center;font-weight:700;">${item.soLuongBaiCham}</td>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:center;">${escapeHtml(item.tiLeDeThiText)}</td>
            <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:center;">${escapeHtml(item.tiLeBaiChamText)}</td>
          </tr>
        `
          )
          .join('')
      : '<tr><td colspan="7" style="border:1px solid #cbd5e1;padding:14px;text-align:center;color:#64748b;">Chưa có dữ liệu thống kê.</td></tr>';

    const exportPalette = ['#b77900', '#0f766e', '#2563eb', '#d97706', '#6366f1', '#10b981', '#8b5cf6', '#ea580c'];
    const chartLegendHtml = chiTiet.length
      ? `<div style="margin-top:8px;font-size:8.5pt;color:#475569;line-height:1.6;">${chiTiet
          .map(
            (item, idx) =>
              `<span style="display:inline-block;margin:0 6px;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${exportPalette[idx % exportPalette.length]};margin-right:4px;vertical-align:middle;"></span><strong>${escapeHtml(item.maMon)}</strong> (${item.soLuongDeThi})</span>`
          )
          .join('')}</div>`
      : '';

    const chartsHtml =
      chartDeImg || chartBaiImg
        ? `
        <table style="width:100%;border-collapse:collapse;margin:16px 0 18px 0;page-break-inside:avoid;">
          <tr>
            <td style="width:50%;vertical-align:top;padding:8px;border:1px solid #e2e8f0;text-align:center;">
              <div style="font-size:11pt;font-weight:700;margin-bottom:8px;">Cơ cấu Đề thi theo Môn</div>
              ${chartDeImg ? `<img src="${chartDeImg}" alt="Biểu đồ đề thi" style="display:block;margin:0 auto;max-width:100%;height:168px;object-fit:contain;" />` : ''}
              ${chartLegendHtml}
            </td>
            <td style="width:50%;vertical-align:top;padding:8px;border:1px solid #e2e8f0;text-align:center;">
              <div style="font-size:11pt;font-weight:700;margin-bottom:8px;">Bài thi đã chấm theo Môn</div>
              ${chartBaiImg ? `<img src="${chartBaiImg}" alt="Biểu đồ bài chấm" style="display:block;margin:0 auto;max-width:100%;height:190px;object-fit:contain;" />` : ''}
            </td>
          </tr>
        </table>
      `
        : '';

    return `
      <div style="box-sizing:border-box;width:100%;max-width:100%;font-family:'Times New Roman',Georgia,serif;color:#111827;background:#ffffff;line-height:1.45;">
        ${buildBrandRowHtml(logoSrc, `Ngày xuất: ${todayStr}`)}

        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;table-layout:fixed;">
          <tr>
            <td style="width:46%;vertical-align:top;text-align:center;padding:0 8px 0 0;">
              ${leftTop}
              ${leftMain}
              <div style="width:110px;border-bottom:1.5px solid #111827;margin:10px auto 0 auto;height:1px;"></div>
            </td>
            <td style="width:54%;vertical-align:top;text-align:center;padding:0 0 0 8px;">
              <div style="font-size:13.5pt;font-weight:700;text-transform:uppercase;line-height:1.3;">BÁO CÁO TỔNG HỢP KHẢO THÍ</div>
              <div style="font-size:12pt;font-weight:700;margin-top:4px;">Năm học ${escapeHtml(namHoc)}</div>
              ${scopeLabel ? `<div style="font-size:11pt;font-style:italic;margin-top:2px;">Phạm vi: ${escapeHtml(scopeLabel)}</div>` : ''}
            </td>
          </tr>
        </table>

        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <tr>
            <td style="width:33.3%;border:1px solid #e2e8f0;background:#fdfcf9;padding:10px;text-align:center;">
              <div style="font-size:10pt;color:#64748b;text-transform:uppercase;">Số môn thống kê</div>
              <div style="font-size:16pt;font-weight:700;margin-top:2px;">${chiTiet.length}</div>
            </td>
            <td style="width:33.3%;border:1px solid #e2e8f0;background:#fdfcf9;padding:10px;text-align:center;">
              <div style="font-size:10pt;color:#64748b;text-transform:uppercase;">Tổng số đề thi</div>
              <div style="font-size:16pt;font-weight:700;color:#9a6700;margin-top:2px;">${tongSoDeThi}</div>
            </td>
            <td style="width:33.3%;border:1px solid #e2e8f0;background:#fdfcf9;padding:10px;text-align:center;">
              <div style="font-size:10pt;color:#64748b;text-transform:uppercase;">Tổng số bài chấm</div>
              <div style="font-size:16pt;font-weight:700;color:#0f6e56;margin-top:2px;">${tongSoBaiCham}</div>
            </td>
          </tr>
        </table>

        ${chartsHtml}

        <div style="font-size:11.5pt;font-weight:700;margin:8px 0 8px 0;text-transform:uppercase;">Bảng số liệu chi tiết theo môn học</div>
        <table style="width:100%;border-collapse:collapse;font-size:10.5pt;table-layout:fixed;">
          <thead>
            <tr style="background:#f8f5ee;">
              <th style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;width:7%;">STT</th>
              <th style="border:1px solid #cbd5e1;padding:6px 6px;text-align:left;width:13%;">Mã môn</th>
              <th style="border:1px solid #cbd5e1;padding:6px 6px;text-align:left;width:34%;">Tên môn học</th>
              <th style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;width:10%;">Số đề</th>
              <th style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;width:12%;">Bài chấm</th>
              <th style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;width:12%;">Tỉ lệ đề</th>
              <th style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;width:12%;">Tỉ lệ chấm</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <table style="width:100%;border-collapse:collapse;margin-top:28px;page-break-inside:avoid;">
          <tr>
            <td style="width:55%;"></td>
            <td style="width:45%;text-align:center;font-size:11.5pt;">
              <div style="font-style:italic;">Ngày ${todayStr}</div>
              <div style="font-weight:700;margin-top:4px;">NGƯỜI LẬP BÁO CÁO</div>
              <div style="margin-top:42px;font-weight:700;">${escapeHtml(window.app?.user?.hoTen || '')}</div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  function sanitizeFilename(name) {
    return String(name || 'document')
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\s+/g, '_');
  }

  function downloadWord(htmlBody, filename, title = 'EduExam Document') {
    const wordHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page WordSection1 { size: 595.3pt 841.9pt; margin: 56.7pt 56.7pt 56.7pt 56.7pt; }
    div.WordSection1 { page: WordSection1; }
    body { margin: 0; font-family: 'Times New Roman', serif; color: #111827; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  <div class="WordSection1">${htmlBody}</div>
</body>
</html>`;

    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeFilename(filename)}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadPdf(htmlBody, filename, title = 'EduExam Document') {
    const safeName = `${sanitizeFilename(filename)}.pdf`;

    if (typeof window.html2pdf === 'function') {
      const host = document.createElement('div');
      host.style.boxSizing = 'border-box';
      host.style.width = '100%';
      host.style.maxWidth = '100%';
      host.style.margin = '0';
      host.style.padding = '2px 0';
      host.style.background = '#ffffff';
      host.style.color = '#111827';
      host.innerHTML = htmlBody;

      await window
        .html2pdf()
        .set({
          margin: [14, 14, 14, 14],
          filename: safeName,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false,
            scrollX: 0,
            scrollY: 0
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        })
        .from(host)
        .save();
      return;
    }

    // Fallback nếu không tải được CDN html2pdf: mở cửa sổ A4 sạch để lưu PDF
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      window.app?.toast('Trình duyệt đang chặn cửa sổ bật lên, hãy cho phép popup để xuất PDF.', 'warning');
      return;
    }
    win.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>@page { size: A4; margin: 18mm; } body { margin: 0; padding: 18px; background: #fff; font-family: 'Times New Roman', serif; }</style>
      </head><body>${htmlBody}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 350);
  }

  window.eduExport = {
    formatScore,
    splitOrgLines,
    getEduExamLogoPng,
    buildExamDocumentHtml,
    buildReportDocumentHtml,
    downloadWord,
    downloadPdf
  };
})();
