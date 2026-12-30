'use strict';

// Phase 02 — Super Admin business logic, real aggregation, QRIS atomic approval,
// voucher validation, CSV formula neutralization, and sanitized CMS content.

const { MERCHANT, CPNS_PLANS } = require('./pricing');

const DATE_RANGES = Object.freeze(['today', 'yesterday', '7d', '30d', 'year', 'custom']);
const CMS_DEFAULT = Object.freeze({
  siteName: 'LulusAja',
  headline: 'Satu Platform Belajar, Beragam Jalan Menuju Masa Depan.',
  description:
    'Persiapkan seleksi CPNS, PPPK, dan tingkatkan prestasi sekolah dengan latihan interaktif, pembahasan yang mudah dipahami, serta evaluasi belajar yang sesuai kebutuhanmu.',
  announcement: '',
  supportWhatsapp: MERCHANT.whatsapp,
  maintenanceMode: false,
  seoTitle: 'LulusAja — Platform Belajar CPNS, PPPK & Sekolah',
  seoDescription: 'Latihan soal interaktif, simulasi CAT, dan pembahasan jelas untuk CPNS, PPPK, dan Sekolah.',
  aboutText:
    'LulusAja adalah platform belajar independen Indonesia untuk persiapan CPNS, PPPK, dan penguatan materi sekolah SD hingga SMA/SMK.',
  privacyText:
    'Data email dan nama hanya digunakan untuk autentikasi, penyimpanan progres belajar, dan verifikasi langganan. Kata sandi dikelola oleh Firebase Authentication dan tidak pernah disimpan dalam teks biasa.',
  termsText:
    'Akun LulusAja bersifat pribadi. Paket terdiri atas Gratis (Rp0, maksimal 10 soal unik) dan Premium per program (CPNS Rp50.000/bulan, PPPK Rp50.000/bulan, Sekolah Rp100.000/bulan, perpanjangan manual).',
  refundText:
    'Pembayaran dilakukan manual melalui QRIS DANA Bisnis (a.n. safrizal). Permintaan peninjauan atau pengembalian dana diajukan melalui dukungan resmi WhatsApp disertai bukti referensi transaksi.',
});

function sanitizeText(val, maxLen = 1000) {
  return String(val == null ? '' : val)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeCmsPayload(input) {
  const src = input && typeof input === 'object' ? input : {};
  return {
    siteName: sanitizeText(src.siteName || CMS_DEFAULT.siteName, 60) || CMS_DEFAULT.siteName,
    headline: sanitizeText(src.headline || CMS_DEFAULT.headline, 180) || CMS_DEFAULT.headline,
    description: sanitizeText(src.description || CMS_DEFAULT.description, 600) || CMS_DEFAULT.description,
    announcement: sanitizeText(src.announcement || '', 300),
    supportWhatsapp: /^\d{8,15}$/.test(String(src.supportWhatsapp || '').trim())
      ? String(src.supportWhatsapp).trim()
      : MERCHANT.whatsapp,
    maintenanceMode: Boolean(src.maintenanceMode),
    seoTitle: sanitizeText(src.seoTitle || CMS_DEFAULT.seoTitle, 90),
    seoDescription: sanitizeText(src.seoDescription || CMS_DEFAULT.seoDescription, 200),
    aboutText: sanitizeText(src.aboutText || CMS_DEFAULT.aboutText, 2000),
    privacyText: sanitizeText(src.privacyText || CMS_DEFAULT.privacyText, 3000),
    termsText: sanitizeText(src.termsText || CMS_DEFAULT.termsText, 3000),
    refundText: sanitizeText(src.refundText || CMS_DEFAULT.refundText, 2000),
  };
}

function computeDateWindow(range = '30d', fromStr = '', toStr = '', nowMs = Date.now()) {
  const shiftWib = 7 * 3600 * 1000;
  const nowWib = new Date(nowMs + shiftWib);
  const startOfDayWib = (d) =>
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - shiftWib;

  const r = DATE_RANGES.includes(range) ? range : '30d';
  const todayStart = startOfDayWib(nowWib);
  if (r === 'today') return { startMs: todayStart, endMs: nowMs, range: r };
  if (r === 'yesterday') return { startMs: todayStart - 86400000, endMs: todayStart - 1, range: r };
  if (r === '7d') return { startMs: todayStart - 6 * 86400000, endMs: nowMs, range: r };
  if (r === '30d') return { startMs: todayStart - 29 * 86400000, endMs: nowMs, range: r };
  if (r === 'year') {
    const yearStart = Date.UTC(nowWib.getUTCFullYear(), 0, 1) - shiftWib;
    return { startMs: yearStart, endMs: nowMs, range: r };
  }
  const f = Date.parse(fromStr);
  const t = Date.parse(toStr);
  if (Number.isFinite(f) && Number.isFinite(t) && f <= t) {
    return { startMs: f, endMs: t + 86399999, range: 'custom' };
  }
  return { startMs: todayStart - 29 * 86400000, endMs: nowMs, range: '30d' };
}

function toMs(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (val instanceof Date) return val.getTime();
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function aggregateDashboardMetrics({
  users = [],
  orders = [],
  entitlements = [],
  questionsCount = 0,
  attempts = [],
  range = '30d',
  from = '',
  to = '',
  nowMs = Date.now(),
}) {
  const win = computeDateWindow(range, from, to, nowMs);
  const dayMs = 86400000;
  const shiftWib = 7 * 3600 * 1000;
  const nowWib = new Date(nowMs + shiftWib);
  const todayStart = Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), nowWib.getUTCDate()) - shiftWib;
  const monthStart = Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), 1) - shiftWib;

  const newRegistrations = users.filter((u) => {
    const t = toMs(u.createdAt);
    return t >= win.startMs && t <= win.endMs;
  }).length;

  const activeToday = users.filter((u) => toMs(u.updatedAt || u.createdAt) >= todayStart).length;
  const activeWeek = users.filter((u) => toMs(u.updatedAt || u.createdAt) >= nowMs - 7 * dayMs).length;
  const activeMonth = users.filter((u) => toMs(u.updatedAt || u.createdAt) >= nowMs - 30 * dayMs).length;

  const premiumUsers = entitlements.filter(
    (e) => (e.plan === 'Premium' || e.plan === 'Max') && (!e.expiresAt || Number(e.expiresAt) > nowMs)
  ).length;
  const expiringSoon = entitlements.filter(
    (e) =>
      (e.plan === 'Premium' || e.plan === 'Max') &&
      Number(e.expiresAt) > nowMs &&
      Number(e.expiresAt) <= nowMs + 7 * dayMs
  ).length;
  const freeUsers = Math.max(0, users.length - premiumUsers);

  const pendingPayments = orders.filter((o) => o.status === 'Menunggu').length;
  const paidOrders = orders.filter((o) => o.status === 'Lunas');
  const revenueToday = paidOrders
    .filter((o) => toMs(o.updatedAt || o.createdAt) >= todayStart)
    .reduce((acc, o) => acc + (Number(o.amount) || 0), 0);
  const revenueMonth = paidOrders
    .filter((o) => toMs(o.updatedAt || o.createdAt) >= monthStart)
    .reduce((acc, o) => acc + (Number(o.amount) || 0), 0);
  const revenueInRange = paidOrders
    .filter((o) => {
      const t = toMs(o.updatedAt || o.createdAt);
      return t >= win.startMs && t <= win.endMs;
    })
    .reduce((acc, o) => acc + (Number(o.amount) || 0), 0);

  const programCounts = { cpns: 0, pppk: 0, school: 0 };
  for (const u of users) {
    if (u.program in programCounts) programCounts[u.program]++;
  }
  const popularPrograms = Object.entries(programCounts)
    .map(([program, count]) => ({ program, count }))
    .sort((a, b) => b.count - a.count);

  const finished = attempts.filter((a) => a.finished);
  const avgScore =
    finished.length > 0
      ? Math.round(finished.reduce((s, a) => s + (Number(a.score) || 0), 0) / finished.length)
      : null;

  const topicMiss = {};
  for (const a of finished) {
    if (a.weakTopics && Array.isArray(a.weakTopics)) {
      for (const t of a.weakTopics) {
        topicMiss[t] = (topicMiss[t] || 0) + 1;
      }
    }
  }
  const challengingTopics = Object.entries(topicMiss)
    .map(([topic, misses]) => ({ topic, misses }))
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 5);

  return {
    range: win.range,
    windowStart: new Date(win.startMs).toISOString(),
    windowEnd: new Date(win.endMs).toISOString(),
    hasData: users.length > 0 || orders.length > 0 || finished.length > 0,
    totals: {
      registeredUsers: users.length,
      activeToday,
      activeWeek,
      activeMonth,
      newRegistrations,
      freeUsers,
      premiumUsers,
      expiringSoon,
      pendingPayments,
      revenueToday,
      revenueMonth,
      revenueInRange,
      publishedQuestions: questionsCount,
      completedExams: finished.length,
      averageScore: avgScore,
    },
    popularPrograms,
    challengingTopics,
  };
}

// Neutralize spreadsheet formula injection (OWASP CSV Injection)
function csvEscapeCell(val) {
  let s = String(val == null ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function buildOrdersCsv(orders) {
  const headers = ['OrderID', 'Email', 'Program', 'Paket', 'Nominal', 'Status', 'Referensi', 'DiverifikasiOleh', 'Kedaluwarsa', 'Diperbarui'];
  const lines = [headers.join(',')];
  for (const o of orders || []) {
    lines.push(
      [
        o.orderId || o.id || '',
        o.email || '',
        o.program || 'cpns',
        o.packId || '',
        Number(o.amount) || 0,
        o.status || '',
        o.reference || '',
        o.verifiedBy || '',
        o.expiresAt ? new Date(Number(o.expiresAt)).toISOString() : '',
        o.updatedAt || o.createdAt || '',
      ]
        .map(csvEscapeCell)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\n');
}

function validateVoucherInput(input) {
  const src = input && typeof input === 'object' ? input : {};
  const code = String(src.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3 || code.length > 32) {
    return { valid: false, error: 'Kode voucher 3–32 karakter (huruf/angka).' };
  }
  const discountAmount = Math.floor(Number(src.discountAmount) || 0);
  if (discountAmount <= 0 || discountAmount >= CPNS_PLANS.PREMIUM.price) {
    return {
      valid: false,
      error: `Diskon voucher harus antara Rp1 dan Rp${CPNS_PLANS.PREMIUM.price - 1}.`,
    };
  }
  const maxUses = Math.floor(Number(src.maxUses) || 1);
  if (maxUses < 1 || maxUses > 100000) {
    return { valid: false, error: 'Batas pemakaian voucher tidak valid.' };
  }
  const expiresAt = Number(src.expiresAt) || Date.parse(src.expiresAt || '');
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { valid: false, error: 'Tanggal kedaluwarsa voucher harus di masa depan.' };
  }
  return {
    valid: true,
    voucher: {
      code,
      program: 'cpns',
      packId: 'nv01',
      discountAmount,
      maxUses,
      usedCount: 0,
      expiresAt,
      active: src.active !== false,
      description: sanitizeText(src.description || '', 200),
    },
  };
}

function addOneCalendarMonthWib(tsMs) {
  const shift = 7 * 3600 * 1000;
  const d = new Date(tsMs + shift);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.getTime() - shift;
}

module.exports = {
  CMS_DEFAULT,
  DATE_RANGES,
  sanitizeText,
  sanitizeCmsPayload,
  computeDateWindow,
  aggregateDashboardMetrics,
  csvEscapeCell,
  buildOrdersCsv,
  validateVoucherInput,
  addOneCalendarMonthWib,
};
