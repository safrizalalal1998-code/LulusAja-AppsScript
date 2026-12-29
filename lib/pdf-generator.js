'use strict';

// Phase 07.5 — Real Downloadable A4 PDF Report Generator (PDFKit, lazy-loaded).
// Produces selectable-text vector A4 PDFs (595.28 x 841.89 pt) with LulusAja
// branding (#102942, #087F63, #D4A843), B&W print compatibility, vector charts,
// safe Indonesian text wrapping, automatic pagination, and zero blank pages.

const { SCORING_CONFIGS, formatDurationLabel } = require('./results-service');

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN = 42;
const CONTENT_W = A4_WIDTH - MARGIN * 2;

function getPalette(bw = false) {
  if (bw) {
    return {
      navy: '#111111',
      emerald: '#333333',
      gold: '#666666',
      ink: '#111111',
      muted: '#555555',
      line: '#CCCCCC',
      surface: '#F4F4F4',
      white: '#FFFFFF',
      accentSoft: '#EAEAEA',
      warnBg: '#F0F0F0',
    };
  }
  return {
    navy: '#102942',
    emerald: '#087F63',
    gold: '#D4A843',
    ink: '#102942',
    muted: '#4F6477',
    line: '#D7E2E8',
    surface: '#F4F7FA',
    white: '#FFFFFF',
    accentSoft: '#E8F5EF',
    warnBg: '#FFF8E6',
  };
}

function safeStr(v, fallback = '—') {
  const s = String(v == null ? '' : v)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[disembunyikan]')
    .replace(/\+?\d[\d\s-]{8,}\d/g, '[disembunyikan]')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/[✓✔]/g, '[v]')
    .replace(/[✗✘]/g, '[x]')
    .replace(/\s+/g, ' ')
    .trim();
  return s || fallback;
}

function safeDisplayName(v, fallback = 'Peserta LulusAja') {
  const raw = String(v == null ? '' : v).trim();
  if (!raw || /@/.test(raw) || /^[a-zA-Z0-9]{24,}$/.test(raw)) return fallback;
  return safeStr(raw, fallback);
}

function formatWibDisplayDate(isoOrDayKey) {
  const s = String(isoOrDayKey || '');
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return safeStr(s, '—');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const mo = months[Number(m[2]) - 1] || m[2];
  return `${Number(m[3])} ${mo} ${m[1]}`;
}

function drawHeader(doc, pal, { title, subtitle, isDemoSample, isGuestPractice }) {
  // Brand strip
  doc.save();
  doc.rect(MARGIN, MARGIN, CONTENT_W, 64).fill(pal.navy);
  doc.rect(MARGIN, MARGIN + 60, CONTENT_W, 4).fill(pal.gold);

  // Geometric LulusAja mark (book + check vector)
  const lx = MARGIN + 16;
  const ly = MARGIN + 16;
  doc.roundedRect(lx, ly, 30, 30, 6).fill(pal.white);
  doc.moveTo(lx + 7, ly + 15).lineTo(lx + 13, ly + 21).lineTo(lx + 23, ly + 9).lineWidth(2.6).strokeColor(pal.emerald).stroke();

  doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(17).text('LulusAja', lx + 40, MARGIN + 14, { lineBreak: false });
  doc.fillColor(pal.gold).font('Helvetica').fontSize(8.5).text('Platform Belajar Mandiri CPNS · PPPK · Sekolah', lx + 40, MARGIN + 35, { lineBreak: false });

  doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(11).text(safeStr(title, 'Rapor Hasil Belajar'), MARGIN + 230, MARGIN + 16, {
    width: CONTENT_W - 246,
    align: 'right',
    lineBreak: false,
  });
  doc.fillColor(pal.accentSoft).font('Helvetica').fontSize(8.5).text(safeStr(subtitle, 'Dokumen Laporan Resmi Peserta'), MARGIN + 230, MARGIN + 34, {
    width: CONTENT_W - 246,
    align: 'right',
    lineBreak: false,
  });
  doc.restore();

  let y = MARGIN + 78;
  if (isGuestPractice) {
    doc.save();
    doc.rect(MARGIN, y, CONTENT_W, 24).fill(pal.warnBg).strokeColor(pal.gold).lineWidth(0.9).stroke();
    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8).text(
      'HASIL LATIHAN TAMU — CONTOH PRAKTIK (BUKAN HASIL UJIAN RESMI PESERTA TERDAFTAR)',
      MARGIN + 8,
      y + 7,
      { width: CONTENT_W - 16, align: 'center', lineBreak: false }
    );
    doc.restore();
    y += 32;
  } else if (isDemoSample) {
    doc.save();
    doc.rect(MARGIN, y, CONTENT_W, 22).fill(pal.warnBg).strokeColor(pal.gold).lineWidth(0.8).stroke();
    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.5).text(
      'CONTOH DEMONSTRASI — BUKAN HASIL UJIAN PESERTA ASLI',
      MARGIN + 8,
      y + 6,
      { width: CONTENT_W - 16, align: 'center', lineBreak: false }
    );
    doc.restore();
    y += 30;
  }
  return y;
}

function drawSectionHeading(doc, pal, label, y) {
  doc.save();
  doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(11.5).text(label, MARGIN, y, { width: CONTENT_W });
  const h = doc.y;
  doc.moveTo(MARGIN, h + 2).lineTo(MARGIN + CONTENT_W, h + 2).lineWidth(1).strokeColor(pal.emerald).stroke();
  doc.restore();
  return h + 10;
}

function drawKeyValueGrid(doc, pal, pairs, y) {
  const colW = (CONTENT_W - 12) / 2;
  const rowH = 30;
  let curY = y;
  for (let i = 0; i < pairs.length; i += 2) {
    const left = pairs[i];
    const right = pairs[i + 1];
    doc.save();
    doc.roundedRect(MARGIN, curY, colW, rowH, 4).fill(pal.surface).strokeColor(pal.line).lineWidth(0.5).stroke();
    doc.fillColor(pal.muted).font('Helvetica').fontSize(7.5).text(left.label, MARGIN + 8, curY + 5, { width: colW - 16, lineBreak: false });
    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(9.5).text(safeStr(left.value), MARGIN + 8, curY + 15, { width: colW - 16, ellipsis: true, lineBreak: false });

    if (right) {
      const rx = MARGIN + colW + 12;
      doc.roundedRect(rx, curY, colW, rowH, 4).fill(pal.surface).strokeColor(pal.line).lineWidth(0.5).stroke();
      doc.fillColor(pal.muted).font('Helvetica').fontSize(7.5).text(right.label, rx + 8, curY + 5, { width: colW - 16, lineBreak: false });
      doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(9.5).text(safeStr(right.value), rx + 8, curY + 15, { width: colW - 16, ellipsis: true, lineBreak: false });
    }
    doc.restore();
    curY += rowH + 6;
  }
  return curY + 4;
}

function drawScoreHero(doc, pal, attempt, y) {
  doc.save();
  doc.roundedRect(MARGIN, y, CONTENT_W, 82, 8).fill(pal.accentSoft).strokeColor(pal.emerald).lineWidth(0.8).stroke();

  // Score circle indicator (vector)
  const cx = MARGIN + 48;
  const cy = y + 41;
  doc.circle(cx, cy, 29).lineWidth(5).strokeColor(pal.line).stroke();
  doc.circle(cx, cy, 29).lineWidth(5).strokeColor(pal.emerald).stroke();
  doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(16).text(`${attempt.percentage}%`, cx - 26, cy - 9, { width: 52, align: 'center', lineBreak: false });
  doc.fillColor(pal.muted).font('Helvetica').fontSize(6.5).text('CAPAIAN', cx - 26, cy + 9, { width: 52, align: 'center', lineBreak: false });

  const tx = MARGIN + 96;
  const tw = CONTENT_W - 110;
  doc.fillColor(pal.muted).font('Helvetica-Bold').fontSize(8).text('NILAI AKHIR', tx, y + 12, { width: tw, lineBreak: false });
  doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(22).text(`${attempt.totalScore} / ${attempt.maxPossible}`, tx, y + 23, { width: tw, lineBreak: false });

  const metaLine = `Soal Dijawab: ${attempt.answeredCount}   |   Pilihan Tertinggi/Benar: ${attempt.correctCount}   |   Kosong: ${attempt.unansweredCount || 0}   |   Waktu: ${formatDurationLabel(attempt.durationSec)}`;
  doc.fillColor(pal.ink).font('Helvetica').fontSize(8.5).text(metaLine, tx, y + 53, { width: tw });
  doc.restore();
  return y + 96;
}

function drawCategoryTable(doc, pal, categories, y, program) {
  const cols = [
    { label: 'Kategori / Kompetensi', w: 175, align: 'left' },
    { label: 'Skor', w: 72, align: 'center' },
    { label: 'Persen', w: 58, align: 'center' },
    { label: 'Grafik', w: 118, align: 'left' },
    { label: program === 'cpns' ? 'Acuan 2024*' : 'Keterangan', w: CONTENT_W - 423, align: 'center' },
  ];

  let curY = y;
  doc.save();
  doc.rect(MARGIN, curY, CONTENT_W, 22).fill(pal.navy);
  let x = MARGIN;
  for (const c of cols) {
    doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(8).text(c.label, x + 5, curY + 7, { width: c.w - 10, align: c.align, lineBreak: false });
    x += c.w;
  }
  doc.restore();
  curY += 22;

  for (let i = 0; i < (categories || []).length; i++) {
    const cat = categories[i];
    const rowH = 26;
    if (curY + rowH > A4_HEIGHT - MARGIN - 45) {
      doc.addPage({ size: 'A4', margin: MARGIN });
      curY = MARGIN;
    }
    doc.save();
    doc.rect(MARGIN, curY, CONTENT_W, rowH).fill(i % 2 === 0 ? pal.white : pal.surface).strokeColor(pal.line).lineWidth(0.4).stroke();
    let rx = MARGIN;

    const noteLabel = cat.isWeighted
      ? `Bobot (${cat.highestChoiceCount || 0} maks)`
      : cat.passingRef
      ? `${cat.passingRef} (${cat.score >= cat.passingRef ? 'Memenuhi' : 'Belum'})`
      : 'Latihan';

    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.5).text(safeStr(cat.category), rx + 6, curY + 8, { width: cols[0].w - 10, ellipsis: true, lineBreak: false });
    rx += cols[0].w;

    doc.fillColor(pal.ink).font('Helvetica').fontSize(8.5).text(`${cat.score}/${cat.maxScore}`, rx + 4, curY + 8, { width: cols[1].w - 8, align: 'center', lineBreak: false });
    rx += cols[1].w;

    doc.fillColor(pal.emerald).font('Helvetica-Bold').fontSize(8.5).text(`${cat.pct}%`, rx + 4, curY + 8, { width: cols[2].w - 8, align: 'center', lineBreak: false });
    rx += cols[2].w;

    // Vector bar chart
    const bx = rx + 6;
    const by = curY + 9;
    const bw = cols[3].w - 14;
    const fillW = Math.max(0, Math.min(bw, (bw * Math.max(0, Math.min(100, cat.pct))) / 100));
    doc.roundedRect(bx, by, bw, 8, 3).fill(pal.line);
    if (fillW > 0) doc.roundedRect(bx, by, fillW, 8, 3).fill(cat.pct >= 70 ? pal.emerald : pal.gold);
    rx += cols[3].w;

    doc.fillColor(pal.muted).font('Helvetica').fontSize(7.5).text(noteLabel, rx + 3, curY + 9, { width: cols[4].w - 6, align: 'center', lineBreak: false });
    doc.restore();
    curY += rowH;
  }
  return curY + 10;
}

function drawGuestQuestionTable(doc, pal, items, y) {
  const cols = [
    { label: 'No', w: 30, align: 'center' },
    { label: 'Kategori / Topik', w: 185, align: 'left' },
    { label: 'Jawabanmu', w: 72, align: 'center' },
    { label: 'Kunci Terbaik', w: 76, align: 'center' },
    { label: 'Status', w: 92, align: 'center' },
    { label: 'Skor', w: CONTENT_W - 455, align: 'center' },
  ];

  let curY = y;
  if (curY + 50 > A4_HEIGHT - MARGIN - 45) {
    doc.addPage({ size: 'A4', margin: MARGIN });
    curY = MARGIN;
  }
  doc.save();
  doc.rect(MARGIN, curY, CONTENT_W, 22).fill(pal.navy);
  let x = MARGIN;
  for (const c of cols) {
    doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(8).text(c.label, x + 4, curY + 7, { width: c.w - 8, align: c.align, lineBreak: false });
    x += c.w;
  }
  doc.restore();
  curY += 22;

  for (let i = 0; i < (items || []).length; i++) {
    const it = items[i];
    const rowH = 24;
    if (curY + rowH > A4_HEIGHT - MARGIN - 45) {
      doc.addPage({ size: 'A4', margin: MARGIN });
      curY = MARGIN;
    }
    doc.save();
    doc.rect(MARGIN, curY, CONTENT_W, rowH).fill(i % 2 === 0 ? pal.white : pal.surface).strokeColor(pal.line).lineWidth(0.4).stroke();
    let rx = MARGIN;
    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(String(it.no || i + 1), rx + 2, curY + 7, { width: cols[0].w - 4, align: 'center', lineBreak: false });
    rx += cols[0].w;
    doc.fillColor(pal.ink).font('Helvetica').fontSize(8.2).text(safeStr(it.category), rx + 5, curY + 7, { width: cols[1].w - 8, ellipsis: true, lineBreak: false });
    rx += cols[1].w;
    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(safeStr(it.pickedLabel, 'Kosong'), rx + 3, curY + 7, { width: cols[2].w - 6, align: 'center', lineBreak: false });
    rx += cols[2].w;
    doc.fillColor(pal.emerald).font('Helvetica-Bold').fontSize(8.2).text(safeStr(it.bestLabel), rx + 3, curY + 7, { width: cols[3].w - 6, align: 'center', lineBreak: false });
    rx += cols[3].w;
    doc.fillColor(it.isBest ? pal.emerald : pal.muted).font('Helvetica-Bold').fontSize(7.8).text(safeStr(it.statusLabel), rx + 3, curY + 7, { width: cols[4].w - 6, align: 'center', lineBreak: false });
    rx += cols[4].w;
    doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(safeStr(it.scoreLabel), rx + 3, curY + 7, { width: cols[5].w - 6, align: 'center', lineBreak: false });
    doc.restore();
    curY += rowH;
  }
  return curY + 10;
}

function drawBulletBox(doc, pal, title, items, y, width, xStart, accentColor) {
  doc.save();
  const list = items && items.length ? items : ['Belum ada catatan cukup pada bagian ini.'];
  let innerY = y + 24;
  doc.font('Helvetica').fontSize(8.2);
  let neededH = 30;
  for (const it of list) {
    neededH += doc.heightOfString(`• ${safeStr(it)}`, { width: width - 22 }) + 3;
  }
  doc.roundedRect(xStart, y, width, neededH, 6).fill(pal.surface).strokeColor(pal.line).lineWidth(0.5).stroke();
  doc.rect(xStart, y, 4, neededH).fill(accentColor);
  doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(9).text(title, xStart + 12, y + 8, { width: width - 22, lineBreak: false });
  for (const it of list) {
    doc.fillColor(pal.ink).font('Helvetica').fontSize(8.2).text(`• ${safeStr(it)}`, xStart + 12, innerY, { width: width - 22 });
    innerY = doc.y + 3;
  }
  doc.restore();
  return y + neededH;
}

function drawTrendChart(doc, pal, series, y) {
  if (!series || series.length < 2) {
    doc.fillColor(pal.muted).font('Helvetica').fontSize(8.5).text('Belum cukup riwayat pembanding yang sebanding (minimal 2 percobaan dengan skala sama).', MARGIN, y, { width: CONTENT_W });
    return y + 20;
  }
  const boxH = 116;
  doc.save();
  doc.roundedRect(MARGIN, y, CONTENT_W, boxH, 6).fill(pal.surface).strokeColor(pal.line).lineWidth(0.5).stroke();
  const padL = 36;
  const padR = 20;
  const padT = 18;
  const padB = 26;
  const plotW = CONTENT_W - padL - padR;
  const plotH = boxH - padT - padB;
  const ox = MARGIN + padL;
  const oy = y + padT;

  // Grid lines 0, 50, 100
  for (const pct of [0, 50, 100]) {
    const gy = oy + plotH - (plotH * pct) / 100;
    doc.moveTo(ox, gy).lineTo(ox + plotW, gy).lineWidth(0.4).strokeColor(pal.line).stroke();
    doc.fillColor(pal.muted).font('Helvetica').fontSize(7).text(`${pct}%`, MARGIN + 6, gy - 4, { width: 26, align: 'right', lineBreak: false });
  }

  const pts = series.map((item, idx) => ({
    x: ox + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW),
    y: oy + plotH - (plotH * Math.max(0, Math.min(100, Number(item.percentage) || 0))) / 100,
    item,
  }));

  doc.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) doc.lineTo(pts[i].x, pts[i].y);
  doc.lineWidth(2).strokeColor(pal.emerald).stroke();

  for (const pt of pts) {
    doc.circle(pt.x, pt.y, 3.5).fill(pal.navy);
    doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(7.2).text(`${pt.item.percentage}%`, pt.x - 16, pt.y - 12, { width: 32, align: 'center', lineBreak: false });
    doc.fillColor(pal.muted).font('Helvetica').fontSize(6.5).text(String(pt.item.dayKey || '').slice(5), pt.x - 18, oy + plotH + 6, { width: 36, align: 'center', lineBreak: false });
  }
  doc.restore();
  return y + boxH + 10;
}

function drawCategoryBarChart(doc, pal, categories, y) {
  const list = Array.isArray(categories) ? categories.slice(0, 6) : [];
  if (!list.length) return y;
  const boxH = 122;
  doc.save();
  doc.roundedRect(MARGIN, y, CONTENT_W, boxH, 6).fill(pal.surface).strokeColor(pal.line).lineWidth(0.5).stroke();
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = CONTENT_W - padL - padR;
  const plotH = boxH - padT - padB;
  const ox = MARGIN + padL;
  const oy = y + padT;

  for (const pct of [0, 50, 100]) {
    const gy = oy + plotH - (plotH * pct) / 100;
    doc.moveTo(ox, gy).lineTo(ox + plotW, gy).lineWidth(0.4).strokeColor(pal.line).stroke();
    doc.fillColor(pal.muted).font('Helvetica').fontSize(7).text(`${pct}%`, MARGIN + 6, gy - 4, { width: 26, align: 'right', lineBreak: false });
  }

  const slotW = plotW / list.length;
  const barW = Math.min(44, Math.max(18, slotW * 0.52));
  list.forEach((cat, i) => {
    const pct = Math.max(0, Math.min(100, Number(cat.pct) || 0));
    const bh = (plotH * pct) / 100;
    const bx = ox + i * slotW + (slotW - barW) / 2;
    const by = oy + plotH - bh;
    doc.roundedRect(bx, by, barW, Math.max(2, bh), 3).fill(pct >= 70 ? pal.emerald : pal.gold);
    doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(7.5).text(`${pct}%`, bx - 6, Math.max(y + 4, by - 11), { width: barW + 12, align: 'center', lineBreak: false });
    doc.fillColor(pal.ink).font('Helvetica').fontSize(6.8).text(safeStr(cat.category), ox + i * slotW + 2, oy + plotH + 7, { width: slotW - 4, align: 'center', ellipsis: true, lineBreak: false });
  });
  doc.restore();
  return y + boxH + 10;
}

function stampFooters(doc, pal, reportLabel) {
  const range = doc.bufferedPageRange();
  const total = range.count;
  const generatedLabel = `Dicetak melalui LulusAja · ${formatWibDisplayDate(new Date().toISOString())}`;
  for (let i = 0; i < total; i++) {
    doc.switchToPage(range.start + i);
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.save();
    doc.moveTo(MARGIN, A4_HEIGHT - 34).lineTo(A4_WIDTH - MARGIN, A4_HEIGHT - 34).lineWidth(0.5).strokeColor(pal.line).stroke();
    doc.fillColor(pal.muted).font('Helvetica').fontSize(7.2).text(
      `${reportLabel}  ·  ${generatedLabel}`,
      MARGIN,
      A4_HEIGHT - 26,
      { width: CONTENT_W - 80, lineBreak: false }
    );
    doc.fillColor(pal.muted).font('Helvetica-Bold').fontSize(7.2).text(
      `Halaman ${i + 1} / ${total}`,
      A4_WIDTH - MARGIN - 75,
      A4_HEIGHT - 26,
      { width: 75, align: 'right', lineBreak: false }
    );
    doc.restore();
    doc.page.margins.bottom = savedBottom;
  }
}

/**
 * Generates a real A4 PDF buffer using PDFKit (lazy-loaded).
 */
function generateReportPdf({
  reportType = 'ringkasan',
  attempt = null,
  comparableHistory = [],
  periodSummary = null,
  comparisonData = null,
  studyPlan = null,
  studyPlan7Days = [],
  reviewItems = [],
  displayName = '',
  program = 'cpns',
  bw = false,
} = {}) {
  // Lazy load so cold-start stays fast if PDF isn't requested.
  const PDFDocument = require('pdfkit');

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: MARGIN,
        bufferPages: true,
        info: {
          Title: `LulusAja - ${reportType}`,
          Author: 'LulusAja Platform Belajar',
          Subject: 'Rapor Hasil Belajar Peserta',
        },
      });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pal = getPalette(Boolean(bw));
      const effectiveProg = (comparisonData && comparisonData.program) || (attempt && attempt.program) || program || 'cpns';
      const cfg = SCORING_CONFIGS[effectiveProg] || SCORING_CONFIGS.cpns;
      const reportTitleMap = {
        ringkasan: 'Ringkasan Nilai (A4)',
        latihan: 'Laporan Hasil Latihan (A4)',
        ujian: 'Laporan Hasil Ujian (A4)',
        lengkap: 'Rapor Analisis Lengkap',
        mingguan: 'Rapor Belajar Mingguan',
        bulanan: 'Rapor Belajar Bulanan',
        perbandingan: 'Laporan Perbandingan Nilai',
        sekolah: 'Rapor Latihan Sekolah',
      };
      const label = reportTitleMap[reportType] || 'Rapor Hasil Belajar';
      const safeParticipant = safeDisplayName(displayName || (attempt && attempt.displayName));

      let y = drawHeader(doc, pal, {
        title: label,
        subtitle: cfg.label,
        isDemoSample: Boolean(attempt && attempt.isDemoSample),
        isGuestPractice: Boolean(attempt && attempt.isGuestPractice),
      });

      if (reportType === 'perbandingan' && comparisonData) {
        const b = comparisonData.baseline || {};
        const l = comparisonData.latest || {};
        const pointDiffVal = Number.isFinite(Number(comparisonData.pointDiff)) ? Number(comparisonData.pointDiff) : 0;
        const pctDiffVal = Number.isFinite(Number(comparisonData.pctPointDiff)) ? Number(comparisonData.pctPointDiff) : 0;
        const pSign = pointDiffVal >= 0 ? '+' : '';
        const pctSign = pctDiffVal >= 0 ? '+' : '';
        y = drawSectionHeading(doc, pal, 'Ringkasan Perbandingan Nilai', y);
        y = drawKeyValueGrid(
          doc,
          pal,
          [
            { label: 'Nama Peserta', value: safeParticipant },
            { label: 'Program & Skala', value: cfg.label },
            { label: 'Percobaan Awal', value: `${safeStr(b.title)} (${b.totalScore ?? 0}/${b.maxPossible ?? 0} · ${b.percentage ?? 0}%)` },
            { label: 'Percobaan Terbaru', value: `${safeStr(l.title)} (${l.totalScore ?? 0}/${l.maxPossible ?? 0} · ${l.percentage ?? 0}%)` },
            { label: 'Selisih Poin', value: `${pSign}${pointDiffVal} poin (${pctSign}${pctDiffVal} pp)` },
            {
              label: 'Perubahan Durasi',
              value:
                comparisonData.timeDiffSec !== null && comparisonData.timeDiffSec !== undefined
                  ? `${comparisonData.timeDiffSec >= 0 ? '+' : ''}${Math.round(comparisonData.timeDiffSec)} detik`
                  : 'Data waktu belum tersedia',
            },
          ],
          y
        );

        y = drawSectionHeading(doc, pal, 'Perubahan Nilai per Kategori', y);
        const deltas = Array.isArray(comparisonData.categoryDeltas) ? comparisonData.categoryDeltas : [];
        const cols = [
          { label: 'Kategori', w: 170, align: 'left' },
          { label: 'Awal', w: 80, align: 'center' },
          { label: 'Terbaru', w: 80, align: 'center' },
          { label: 'Selisih Poin', w: 90, align: 'center' },
          { label: 'Perubahan %', w: CONTENT_W - 420, align: 'center' },
        ];
        doc.save();
        doc.rect(MARGIN, y, CONTENT_W, 22).fill(pal.navy);
        let dx = MARGIN;
        for (const c of cols) {
          doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(8).text(c.label, dx + 4, y + 7, { width: c.w - 8, align: c.align, lineBreak: false });
          dx += c.w;
        }
        doc.restore();
        y += 22;

        for (let i = 0; i < deltas.length; i++) {
          const d = deltas[i];
          if (y + 24 > A4_HEIGHT - MARGIN - 45) {
            doc.addPage({ size: 'A4', margin: MARGIN });
            y = MARGIN;
          }
          const sSign = d.scoreDiff >= 0 ? '+' : '';
          const cpSign = d.pctPointDiff >= 0 ? '+' : '';
          doc.save();
          doc.rect(MARGIN, y, CONTENT_W, 24).fill(i % 2 === 0 ? pal.white : pal.surface).strokeColor(pal.line).lineWidth(0.4).stroke();
          let rx = MARGIN;
          doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(safeStr(d.category), rx + 5, y + 7, { width: cols[0].w - 10, ellipsis: true, lineBreak: false });
          rx += cols[0].w;
          doc.fillColor(pal.ink).font('Helvetica').fontSize(8.2).text(`${d.baselinePct}%`, rx + 4, y + 7, { width: cols[1].w - 8, align: 'center', lineBreak: false });
          rx += cols[1].w;
          doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(`${d.latestPct}%`, rx + 4, y + 7, { width: cols[2].w - 8, align: 'center', lineBreak: false });
          rx += cols[2].w;
          doc.fillColor(d.scoreDiff >= 0 ? pal.emerald : pal.muted).font('Helvetica-Bold').fontSize(8.2).text(`${sSign}${d.scoreDiff}`, rx + 4, y + 7, { width: cols[3].w - 8, align: 'center', lineBreak: false });
          rx += cols[3].w;
          doc.fillColor(d.pctPointDiff >= 0 ? pal.emerald : pal.muted).font('Helvetica-Bold').fontSize(8.2).text(`${cpSign}${d.pctPointDiff} pp`, rx + 4, y + 7, { width: cols[4].w - 8, align: 'center', lineBreak: false });
          doc.restore();
          y += 24;
        }
        y += 12;

        const needPractice = deltas.filter((d) => d.pctPointDiff < 0 || d.latestPct < 70).map((d) => `${d.category} (${d.latestPct}%) — prioritaskan latihan ulang.`);
        y = drawBulletBox(
          doc,
          pal,
          'Topik yang Perlu Diprioritaskan',
          needPractice.length ? needPractice : ['Pertahankan ritme belajar pada seluruh kategori yang sudah seimbang.'],
          y,
          CONTENT_W,
          MARGIN,
          pal.gold
        ) + 10;

        doc.fillColor(pal.muted).font('Helvetica-Oblique').fontSize(7.4).text(`*Catatan: ${cfg.disclaimer}`, MARGIN, y, { width: CONTENT_W });
        stampFooters(doc, pal, label);
        doc.end();
        return;
      }

      if (reportType === 'mingguan' || reportType === 'bulanan') {
        const ps = periodSummary || { periodLabel: reportType === 'mingguan' ? '7 Hari Terakhir' : '30 Hari Terakhir', attemptCount: 0, totalQuestions: 0, totalStudyLabel: 'Data waktu belum tersedia', averagePct: 0, activeDays: 0, attempts: [] };
        y = drawSectionHeading(doc, pal, `Ringkasan Periode — ${ps.periodLabel}`, y);
        y = drawKeyValueGrid(
          doc,
          pal,
          [
            { label: 'Nama Peserta', value: safeParticipant },
            { label: 'Program', value: cfg.label },
            { label: 'Periode', value: `${formatWibDisplayDate(ps.periodStartKey)} s.d. ${formatWibDisplayDate(ps.periodEndKey)}` },
            { label: 'Hari Aktif', value: `${ps.activeDays} hari` },
            { label: 'Ujian Selesai', value: `${ps.attemptCount} percobaan` },
            { label: 'Rata-rata Nilai', value: `${ps.averagePct}%` },
            { label: 'Total Soal Dikerjakan', value: `${ps.totalQuestions} soal` },
            { label: 'Total Waktu Belajar', value: ps.totalStudyLabel },
          ],
          y
        );
        y = drawSectionHeading(doc, pal, 'Perkembangan Skor Periode Ini', y);
        y = drawTrendChart(doc, pal, (ps.attempts || []).slice().reverse(), y);

        if ((ps.attempts || []).length) {
          y = drawSectionHeading(doc, pal, 'Daftar Percobaan', y);
          for (const item of ps.attempts.slice(0, 12)) {
            if (y + 22 > A4_HEIGHT - MARGIN - 45) {
              doc.addPage({ size: 'A4', margin: MARGIN });
              y = MARGIN;
            }
            doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(`${formatWibDisplayDate(item.dayKey)} · ${safeStr(item.title)}`, MARGIN, y, { width: 320, ellipsis: true, lineBreak: false });
            doc.fillColor(pal.emerald).font('Helvetica-Bold').fontSize(8.2).text(`${item.totalScore}/${item.maxPossible} (${item.percentage}%)`, MARGIN + 330, y, { width: CONTENT_W - 330, align: 'right', lineBreak: false });
            y += 17;
          }
        }
        stampFooters(doc, pal, label);
        doc.end();
        return;
      }

      // Single-attempt reports (ringkasan, lengkap, sekolah)
      if (!attempt) {
        doc.fillColor(pal.muted).font('Helvetica').fontSize(10).text('Tidak ada data hasil ujian untuk dicetak.', MARGIN, y);
        stampFooters(doc, pal, label);
        doc.end();
        return;
      }

      y = drawSectionHeading(doc, pal, 'Identitas Peserta & Hasil Utama', y);
      y = drawKeyValueGrid(
        doc,
        pal,
        [
          { label: 'Nama Peserta', value: safeParticipant },
          { label: 'Program & Judul', value: `${cfg.label} — ${attempt.title}` },
          { label: 'Tanggal Ujian (WIB)', value: formatWibDisplayDate(attempt.dayKey) },
          { label: 'Kode Percobaan', value: `${attempt.id} (Percobaan #${attempt.attemptNumber || 1})` },
        ],
        y
      );

      y = drawScoreHero(doc, pal, attempt, y);

      y = drawSectionHeading(doc, pal, 'Rincian Nilai per Kategori / Kompetensi', y);
      y = drawCategoryTable(doc, pal, attempt.categories || [], y, effectiveProg);

      if (attempt.questionSummary && attempt.questionSummary.length) {
        y = drawSectionHeading(doc, pal, 'Ringkasan Jawaban per Soal', y);
        y = drawGuestQuestionTable(doc, pal, attempt.questionSummary, y);
      }

      const halfW = (CONTENT_W - 12) / 2;
      const b1End = drawBulletBox(doc, pal, 'Kekuatan Utama', attempt.strengths, y, halfW, MARGIN, pal.emerald);
      const b2End = drawBulletBox(doc, pal, 'Area Perlu Ditingkatkan', attempt.weaknesses, y, halfW, MARGIN + halfW + 12, pal.gold);
      y = Math.max(b1End, b2End) + 10;

      // Recommendation box
      doc.save();
      const recText = safeStr(attempt.recommendation);
      doc.font('Helvetica').fontSize(8.5);
      const recH = Math.max(38, doc.heightOfString(recText, { width: CONTENT_W - 24 }) + 26);
      doc.roundedRect(MARGIN, y, CONTENT_W, recH, 6).fill(pal.surface).strokeColor(pal.emerald).lineWidth(0.6).stroke();
      doc.fillColor(pal.emerald).font('Helvetica-Bold').fontSize(8.2).text('REKOMENDASI LANGKAH BERIKUTNYA', MARGIN + 12, y + 7, { width: CONTENT_W - 24, lineBreak: false });
      doc.fillColor(pal.ink).font('Helvetica').fontSize(8.5).text(recText, MARGIN + 12, y + 20, { width: CONTENT_W - 24 });
      doc.restore();
      y += recH + 10;

      // Disclaimer note
      doc.fillColor(pal.muted).font('Helvetica-Oblique').fontSize(7.4).text(`*Catatan: ${cfg.disclaimer}`, MARGIN, y, { width: CONTENT_W });
      y = doc.y + 8;

      // Extended structured 3-page A4 report for Premium 'lengkap' (+ optional Page 4 review)
      if (reportType === 'lengkap') {
        // PAGE 2 — Performance Analysis (charts, subtopic mastery, time management)
        doc.addPage({ size: 'A4', margin: MARGIN });
        let py = drawHeader(doc, pal, {
          title: 'Halaman 2 — Analisis Performa',
          subtitle: safeStr(attempt.title),
          isDemoSample: Boolean(attempt.isDemoSample),
        });

        py = drawSectionHeading(doc, pal, 'Perkembangan Nilai (Percobaan Sebanding)', py);
        py = drawTrendChart(doc, pal, comparableHistory, py);

        if (attempt.categories && attempt.categories.length) {
          py = drawSectionHeading(doc, pal, 'Perbandingan Capaian per Kategori', py);
          py = drawCategoryBarChart(doc, pal, attempt.categories, py);
        }

        if (attempt.subtopics && attempt.subtopics.length) {
          py = drawSectionHeading(doc, pal, 'Penguasaan per Subtopik', py);
          for (const st of attempt.subtopics.slice(0, 12)) {
            if (py + 22 > A4_HEIGHT - MARGIN - 45) break;
            const tag = st.mastery === 'kuat' ? 'Kuat' : st.mastery === 'berkembang' ? 'Berkembang' : 'Perlu Penguatan';
            doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.2).text(`${st.category} · ${safeStr(st.subcategory)}`, MARGIN, py, { width: 290, ellipsis: true, lineBreak: false });
            doc.fillColor(st.pct >= 75 ? pal.emerald : pal.muted).font('Helvetica-Bold').fontSize(8.2).text(`${st.pct}% (${tag})`, MARGIN + 300, py, { width: CONTENT_W - 300, align: 'right', lineBreak: false });
            py += 15;
          }
          py += 8;
        }

        if (py + 90 <= A4_HEIGHT - MARGIN - 45) {
          py = drawSectionHeading(doc, pal, 'Manajemen Waktu Ujian', py);
          if (attempt.timing && attempt.timing.hasTimingData) {
            py = drawKeyValueGrid(
              doc,
              pal,
              [
                { label: 'Total Durasi Aktif', value: formatDurationLabel(attempt.timing.totalDurationSec) },
                { label: 'Rata-rata per Soal', value: formatDurationLabel(attempt.timing.avgSecPerQuestion) },
                { label: 'Waktu Terlama', value: formatDurationLabel(attempt.timing.longestSec) },
                { label: 'Waktu Tercepat', value: formatDurationLabel(attempt.timing.fastestSec) },
              ],
              py
            );
          } else {
            doc.fillColor(pal.muted).font('Helvetica').fontSize(8.5).text('Data waktu belum tersedia untuk percobaan ini.', MARGIN, py, { width: CONTENT_W });
            py += 18;
          }
        }

        // PAGE 3 — Learning Recommendations, Study Plan & Spaced Review Schedule
        doc.addPage({ size: 'A4', margin: MARGIN });
        let rY = drawHeader(doc, pal, {
          title: 'Halaman 3 — Rekomendasi & Rencana',
          subtitle: safeStr(attempt.title),
          isDemoSample: Boolean(attempt.isDemoSample),
        });

        const weakList = (attempt.weaknesses || []).length
          ? attempt.weaknesses
          : ['Pertahankan konsistensi latihan pada seluruh topik yang sudah diuji.'];
        rY = drawBulletBox(doc, pal, 'Topik Prioritas untuk Penguatan', weakList, rY, CONTENT_W, MARGIN, pal.gold) + 12;

        const planRows =
          studyPlan && Array.isArray(studyPlan.days) && studyPlan.days.length
            ? studyPlan.days.slice(0, 10).map((d) => ({
                day: d.label || `Hari ${d.dayNumber}`,
                focus: d.focus || 'Latihan',
                task: d.materialSuggestion || d.reviewTask || '',
                targetMin: d.targetMin || 30,
              }))
            : studyPlan7Days || [];

        if (planRows.length) {
          const planTitle =
            studyPlan && studyPlan.durationDays
              ? `Rencana Belajar Pribadi (${studyPlan.durationDays} Hari — Ringkasan Awal)`
              : 'Rencana Belajar 7 Hari';
          rY = drawSectionHeading(doc, pal, planTitle, rY);
          for (const step of planRows) {
            if (rY + 30 > A4_HEIGHT - MARGIN - 45) break;
            doc.save();
            doc.roundedRect(MARGIN, rY, CONTENT_W, 24, 4).fill(pal.surface).strokeColor(pal.line).lineWidth(0.4).stroke();
            doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(8).text(`${step.day} · ${safeStr(step.focus)}`, MARGIN + 8, rY + 7, { width: 150, ellipsis: true, lineBreak: false });
            doc.fillColor(pal.ink).font('Helvetica').fontSize(7.8).text(safeStr(step.task), MARGIN + 162, rY + 7, { width: CONTENT_W - 224, ellipsis: true, lineBreak: false });
            doc.fillColor(pal.emerald).font('Helvetica-Bold').fontSize(7.8).text(`${step.targetMin} mnt`, MARGIN + CONTENT_W - 55, rY + 7, { width: 47, align: 'right', lineBreak: false });
            doc.restore();
            rY += 28;
          }
          rY += 8;
        }

        if (rY + 95 <= A4_HEIGHT - MARGIN - 45) {
          rY = drawSectionHeading(doc, pal, 'Jadwal Ulasan Berkala (Buku Kesalahan)', rY);
          rY = drawBulletBox(
            doc,
            pal,
            'Metode Spaced Repetition (WIB)',
            [
              'H+1: Ulangi soal yang keliru atau belum optimal keesokan hari.',
              'H+3 & H+7: Uji ulang tanpa melihat pembahasan terlebih dahulu.',
              'H+14 & H+30: Verifikasi penguasaan jangka panjang menuju status Dikuasai.',
            ],
            rY,
            CONTENT_W,
            MARGIN,
            pal.emerald
          ) + 12;
        }

        doc.fillColor(pal.muted).font('Helvetica-Oblique').fontSize(7.5).text(
          `Catatan Independen: ${cfg.disclaimer} Laporan ini dihasilkan dari aktivitas belajar mandiri di LulusAja dan bukan dokumen kelulusan resmi instansi pemerintah maupun sekolah. Tidak mencantumkan email, nomor telepon, atau kata sandi peserta.`,
          MARGIN,
          rY,
          { width: CONTENT_W }
        );

        // OPTIONAL PAGE 4 — Authorized Answer Review (ONLY when non-empty)
        if (Array.isArray(reviewItems) && reviewItems.length > 0) {
          doc.addPage({ size: 'A4', margin: MARGIN });
          let qY = drawHeader(doc, pal, {
            title: 'Lampiran — Ulasan Jawaban',
            subtitle: safeStr(attempt.title),
            isDemoSample: Boolean(attempt.isDemoSample),
          });
          qY = drawSectionHeading(doc, pal, `Ulasan & Pembahasan (${reviewItems.length} Soal)`, qY);
          for (let i = 0; i < Math.min(reviewItems.length, 20); i++) {
            const it = reviewItems[i];
            if (qY + 56 > A4_HEIGHT - MARGIN - 45) {
              doc.addPage({ size: 'A4', margin: MARGIN });
              qY = MARGIN;
            }
            const statusText = it.isCorrect ? 'Benar / Skor Maks' : it.isPartialWeighted ? `Bobot Positif (${it.score}/${it.maxScore})` : it.unanswered ? 'Kosong' : 'Perlu Ulasan';
            doc.save();
            doc.roundedRect(MARGIN, qY, CONTENT_W, 48, 4).fill(pal.surface).strokeColor(pal.line).lineWidth(0.4).stroke();
            doc.fillColor(pal.navy).font('Helvetica-Bold').fontSize(8).text(`${i + 1}. ${safeStr(it.category)} · ${statusText}`, MARGIN + 8, qY + 6, { width: CONTENT_W - 16, lineBreak: false });
            doc.fillColor(pal.ink).font('Helvetica').fontSize(7.6).text(safeStr(it.prompt || `Kode soal ${it.questionId}`), MARGIN + 8, qY + 18, { width: CONTENT_W - 16, ellipsis: true, lineBreak: false });
            doc.fillColor(pal.muted).font('Helvetica').fontSize(7.3).text(`Skor: ${it.score}/${it.maxScore}  |  Pembahasan: ${safeStr(it.explanation || 'Lihat rincian di Buku Kesalahan LulusAja.')}`, MARGIN + 8, qY + 31, { width: CONTENT_W - 16, ellipsis: true, lineBreak: false });
            doc.restore();
            qY += 54;
          }
        }
      }

      stampFooters(doc, pal, label);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Phase 08 — Dedicated "Rapor Belajar LulusAja" A4 School Report PDF.
 * Zero CPNS/PPPK formulas or passing-grade jargon. Clearly labeled non-official.
 */
function generateSchoolReportPdf({ report = {}, bw = false } = {}) {
  const PDFDocument = require('pdfkit');

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: MARGIN,
        bufferPages: true,
        info: {
          Title: 'Rapor Belajar LulusAja',
          Author: 'LulusAja Sekolah',
          Subject: 'Rapor Perkembangan Belajar Siswa (Non-Resmi)',
        },
      });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pal = getPalette(Boolean(bw));
      const reportTitle = 'Rapor Belajar LulusAja';
      const gradeFull = [report.levelLabel || 'Sekolah', report.gradeLabel || '', report.majorLabel || ''].filter(Boolean).join(' · ');

      // Header strip dedicated to School (zero CPNS/PPPK mentions!)
      doc.save();
      doc.rect(MARGIN, MARGIN, CONTENT_W, 64).fill(pal.navy);
      doc.rect(MARGIN, MARGIN + 60, CONTENT_W, 4).fill(pal.gold);
      const lx = MARGIN + 16;
      const ly = MARGIN + 16;
      doc.roundedRect(lx, ly, 30, 30, 6).fill(pal.white);
      doc.moveTo(lx + 7, ly + 15).lineTo(lx + 13, ly + 21).lineTo(lx + 23, ly + 9).lineWidth(2.6).strokeColor(pal.emerald).stroke();
      doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(16).text('LulusAja Sekolah', lx + 40, MARGIN + 14, { lineBreak: false });
      doc.fillColor(pal.gold).font('Helvetica').fontSize(8.5).text('Pendamping Belajar Ramah Anak & Remaja', lx + 40, MARGIN + 35, { lineBreak: false });
      doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(11).text(reportTitle, MARGIN + 250, MARGIN + 16, { width: CONTENT_W - 266, align: 'right', lineBreak: false });
      doc.fillColor(pal.accentSoft).font('Helvetica').fontSize(8.5).text(safeStr(report.periodLabel, 'Rangkuman Belajar'), MARGIN + 250, MARGIN + 34, { width: CONTENT_W - 266, align: 'right', lineBreak: false });
      doc.restore();

      let y = MARGIN + 78;
      doc.save();
      doc.rect(MARGIN, y, CONTENT_W, 22).fill(pal.warnBg).strokeColor(pal.gold).lineWidth(0.7).stroke();
      doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(7.6).text(
        'DOKUMEN BELAJAR INDEPENDEN — BUKAN TRANSKRIP NILAI RESMI SEKOLAH / PEMERINTAH',
        MARGIN + 8, y + 7, { width: CONTENT_W - 16, align: 'center', lineBreak: false }
      );
      doc.restore();
      y += 32;

      y = drawSectionHeading(doc, pal, 'Identitas Siswa & Periode Belajar', y);
      y = drawKeyValueGrid(doc, pal, [
        { label: 'Nama Siswa', value: report.studentName || 'Siswa LulusAja' },
        { label: 'Jenjang / Kelas', value: gradeFull || 'Sekolah' },
        { label: 'Periode Laporan', value: report.periodLabel || 'Rangkuman Belajar' },
        { label: 'Tanggal Cetak (WIB)', value: formatWibDisplayDate(report.generatedDayKey) },
        { label: 'Total Latihan Selesai', value: `${Number(report.totalSessions) || 0} sesi (${Number(report.totalExercises) || 0} soal)` },
        { label: 'Rata-rata Capaian', value: `${Number(report.avgPct) || 0}%` },
        { label: 'Target Mingguan', value: `${Number(report.weeklyGoal) || 5} sesi / minggu` },
        { label: 'Mini-Game Dimainkan', value: `${Number(report.gamesPlayed) || 0} aktivitas` },
      ], y);

      y = drawSectionHeading(doc, pal, 'Penguasaan per Mata Pelajaran', y);
      const mastery = Array.isArray(report.topicMastery) ? report.topicMastery : [];
      if (!mastery.length) {
        doc.fillColor(pal.muted).font('Helvetica').fontSize(8.5).text('Belum ada riwayat latihan pada periode ini. Yuk mulai satu latihan singkat!', MARGIN, y, { width: CONTENT_W });
        y += 22;
      } else {
        const cols = [
          { label: 'Mata Pelajaran', w: 185, align: 'left' },
          { label: 'Benar/Total', w: 80, align: 'center' },
          { label: 'Capaian', w: 62, align: 'center' },
          { label: 'Perkembangan', w: CONTENT_W - 327, align: 'left' },
        ];
        doc.save();
        doc.rect(MARGIN, y, CONTENT_W, 22).fill(pal.navy);
        let x = MARGIN;
        for (const c of cols) {
          doc.fillColor(pal.white).font('Helvetica-Bold').fontSize(8).text(c.label, x + 5, y + 7, { width: c.w - 10, align: c.align, lineBreak: false });
          x += c.w;
        }
        doc.restore();
        y += 22;

        for (let i = 0; i < mastery.length; i++) {
          const item = mastery[i];
          if (y + 26 > A4_HEIGHT - MARGIN - 45) {
            doc.addPage({ size: 'A4', margin: MARGIN });
            y = MARGIN;
          }
          doc.save();
          doc.rect(MARGIN, y, CONTENT_W, 25).fill(i % 2 === 0 ? pal.white : pal.surface).strokeColor(pal.line).lineWidth(0.4).stroke();
          doc.fillColor(pal.ink).font('Helvetica-Bold').fontSize(8.3).text(safeStr(item.subject), MARGIN + 6, y + 8, { width: cols[0].w - 12, ellipsis: true, lineBreak: false });
          doc.fillColor(pal.ink).font('Helvetica').fontSize(8.3).text(`${item.correct}/${item.total}`, MARGIN + cols[0].w + 4, y + 8, { width: cols[1].w - 8, align: 'center', lineBreak: false });
          doc.fillColor(pal.emerald).font('Helvetica-Bold').fontSize(8.3).text(`${item.pct}%`, MARGIN + cols[0].w + cols[1].w + 4, y + 8, { width: cols[2].w - 8, align: 'center', lineBreak: false });
          const barX = MARGIN + cols[0].w + cols[1].w + cols[2].w + 6;
          const barW = 90;
          const fillW = Math.max(0, Math.min(barW, (barW * (Number(item.pct) || 0)) / 100));
          doc.roundedRect(barX, y + 9, barW, 7, 3).fill(pal.line);
          if (fillW > 0) doc.roundedRect(barX, y + 9, fillW, 7, 3).fill(item.pct >= 75 ? pal.emerald : pal.gold);
          doc.fillColor(pal.muted).font('Helvetica').fontSize(7.2).text(safeStr(item.status), barX + barW + 8, y + 8, { width: 80, ellipsis: true, lineBreak: false });
          doc.restore();
          y += 25;
        }
        y += 10;
      }

      const halfW = (CONTENT_W - 12) / 2;
      const b1 = drawBulletBox(doc, pal, 'Kekuatan Belajar', report.strengths && report.strengths.length ? report.strengths : ['Terus berlatih untuk membangun kebiasaan belajar!'], y, halfW, MARGIN, pal.emerald);
      const b2 = drawBulletBox(doc, pal, 'Area untuk Ditingkatkan', report.improvements && report.improvements.length ? report.improvements : ['Semua topik yang sudah dicoba menunjukkan hasil baik.'], y, halfW, MARGIN + halfW + 12, pal.gold);
      y = Math.max(b1, b2) + 10;

      const acts = Array.isArray(report.suggestedActivities) && report.suggestedActivities.length
        ? report.suggestedActivities
        : ['Lanjutkan membaca satu ringkasan modul dan kerjakan 5 soal latihan santai.'];
      y = drawBulletBox(doc, pal, 'Saran Kegiatan Berikutnya', acts, y, CONTENT_W, MARGIN, pal.emerald) + 10;

      if (report.teacherFeedback) {
        y = drawBulletBox(doc, pal, 'Catatan & Apresiasi Guru', [report.teacherFeedback], y, CONTENT_W, MARGIN, pal.navy) + 10;
      }

      doc.fillColor(pal.muted).font('Helvetica-Oblique').fontSize(7.4).text(
        'Catatan: Rapor Belajar LulusAja dibuat otomatis untuk membantu siswa, orang tua, dan guru memantau perkembangan belajar mandiri. Dokumen ini bukan rapor resmi sekolah.',
        MARGIN, y, { width: CONTENT_W }
      );

      stampFooters(doc, pal, reportTitle);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  A4_WIDTH,
  A4_HEIGHT,
  generateReportPdf,
  generateSchoolReportPdf,
};
