'use strict';

// Phase 07.5 — Permanent Examination History, Program-Specific Scoring,
// Deterministic Learning Analytics, Time Management, Score Comparison,
// Report Entitlements, and Admin Reporting Service (ZERO runtime AI calls).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sanitizeText, csvEscapeCell, computeDateWindow } = require('./admin-service');
const {
  formatWibDateKey,
  startOfWibDayMs,
  analyzeProgress,
  buildLearningReport,
} = require('./learning-engine');

const DEFAULT_RUNTIME_DIR = path.join(__dirname, '..', 'data', 'results');
const WIB_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

const SCORING_CONFIGS = Object.freeze({
  cpns: {
    version: 'cpns-skd-2024-ref-v1',
    program: 'cpns',
    label: 'CPNS (SKD)',
    scaleLabel: 'Skala Referensi Historis SKD 2024 (TWK 150 / TIU 175 / TKP 225 · Total 550)',
    disclaimer:
      'Referensi nilai ambang batas menggunakan acuan historis KepmenPANRB 321/2024 (TWK 65, TIU 80, TKP 166). Ini bukan konfirmasi resmi aturan seleksi tahun mendatang.',
    maxTotal: 550,
    categories: {
      TWK: { max: 150, passingRef: 65, questionCount: 30, weightMode: 'binary_5_0', label: 'Tes Wawasan Kebangsaan' },
      TIU: { max: 175, passingRef: 80, questionCount: 35, weightMode: 'binary_5_0', label: 'Tes Inteligensi Umum' },
      TKP: { max: 225, passingRef: 166, questionCount: 45, weightMode: 'weighted_1_5', label: 'Tes Karakteristik Pribadi' },
    },
  },
  pppk: {
    version: 'pppk-cat-2024-ref-v1',
    program: 'pppk',
    label: 'PPPK',
    scaleLabel: 'Skala Kompetensi PPPK (Teknis 5/0 · Manajerial, Sosial Kultural, Wawancara 1–4)',
    disclaimer:
      'Penilaian mengikuti pola historis KepmenPANRB 347/348/349 Tahun 2024. Skor PPPK tidak dapat dicampur atau dibandingkan dengan skala CPNS.',
    maxTotal: null,
    categories: {
      'Kompetensi Teknis': { maxPerQuestion: 5, weightMode: 'binary_5_0', label: 'Kompetensi Teknis' },
      Teknis: { maxPerQuestion: 5, weightMode: 'binary_5_0', label: 'Kompetensi Teknis' },
      Manajerial: { maxPerQuestion: 4, weightMode: 'weighted_1_4', label: 'Kompetensi Manajerial' },
      'Sosial Kultural': { maxPerQuestion: 4, weightMode: 'weighted_1_4', label: 'Sosial Kultural' },
      Wawancara: { maxPerQuestion: 4, weightMode: 'weighted_1_4', label: 'Wawancara' },
    },
  },
  school: {
    version: 'school-practice-v1',
    program: 'school',
    label: 'Sekolah',
    scaleLabel: 'Skor Latihan Sekolah (Persentase & Benar/Total)',
    disclaimer:
      'Rapor Latihan LulusAja ini BUKAN transkrip nilai resmi sekolah dan tidak menggunakan nilai ambang batas kelulusan universal.',
    maxTotal: null,
    categories: {},
  },
});

const REPORT_TYPES = Object.freeze({
  ringkasan: { id: 'ringkasan', label: 'Ringkasan Nilai (1 Halaman A4)', premiumOnly: false, pages: '1 halaman A4' },
  latihan: { id: 'ringkasan', label: 'Laporan Hasil Latihan (A4)', premiumOnly: false, pages: '1 halaman A4' },
  ujian: { id: 'ringkasan', label: 'Laporan Hasil Ujian (A4)', premiumOnly: false, pages: '1 halaman A4' },
  lengkap: { id: 'lengkap', label: 'Rapor Analisis Lengkap', premiumOnly: true, pages: '3 halaman A4 (+ ulasan opsional)' },
  mingguan: { id: 'mingguan', label: 'Rapor Belajar Mingguan', premiumOnly: true, pages: 'Multi-halaman A4' },
  bulanan: { id: 'bulanan', label: 'Rapor Belajar Bulanan', premiumOnly: true, pages: 'Multi-halaman A4' },
  perbandingan: { id: 'perbandingan', label: 'Laporan Perbandingan Nilai', premiumOnly: true, pages: '1–2 halaman A4' },
  sekolah: { id: 'sekolah', label: 'Rapor Latihan Sekolah', premiumOnly: false, pages: 'A4 (Non-Resmi)' },
});

// Clearly marked demonstration sample — NEVER stored in real user accounts.
const DEMO_SAMPLE_ATTEMPT = Object.freeze({
  id: 'DEMO-CPNS-0001',
  isDemoSample: true,
  ownerUid: '__demo__',
  displayName: 'Budi Santoso (Contoh Demonstrasi)',
  program: 'cpns',
  examType: 'simulasi',
  mode: 'latihan',
  title: 'Simulasi Pola SKD CPNS — Contoh Rapor',
  scoringConfigVersion: SCORING_CONFIGS.cpns.version,
  scoringScaleKey: 'cpns:session:110',
  attemptNumber: 2,
  dayKey: '2026-12-20',
  createdAt: '2026-12-20T03:30:00.000Z',
  submittedAt: '2026-12-20T04:58:00.000Z',
  durationSec: 5280,
  answeredCount: 110,
  correctCount: 74,
  highestChoiceCount: 74,
  unansweredCount: 0,
  totalScore: 416,
  maxPossible: 550,
  percentage: 76,
  finished: true,
  isPublicSample: true,
  categories: [
    { category: 'TWK', answered: 30, correct: 19, score: 95, maxScore: 150, pct: 63, passingRef: 65, isWeighted: false, highestChoiceCount: 19, unanswered: 0, avgSec: 46 },
    { category: 'TIU', answered: 35, correct: 24, score: 120, maxScore: 175, pct: 69, passingRef: 80, isWeighted: false, highestChoiceCount: 24, unanswered: 0, avgSec: 58 },
    { category: 'TKP', answered: 45, correct: 31, score: 201, maxScore: 225, pct: 89, passingRef: 166, isWeighted: true, highestChoiceCount: 31, partialWeightedCount: 14, unanswered: 0, avgSec: 41 },
  ],
  subtopics: [
    { category: 'TWK', subcategory: 'Nasionalisme & Integritas', answered: 10, correct: 8, pct: 80, mastery: 'kuat' },
    { category: 'TWK', subcategory: 'Bela Negara & UUD 1945', answered: 10, correct: 6, pct: 60, mastery: 'berkembang' },
    { category: 'TWK', subcategory: 'Pilar Negara', answered: 10, correct: 5, pct: 50, mastery: 'lemah' },
    { category: 'TIU', subcategory: 'Silogisme & Analogi', answered: 12, correct: 10, pct: 83, mastery: 'kuat' },
    { category: 'TIU', subcategory: 'Numerik Berhitung', answered: 12, correct: 7, pct: 58, mastery: 'berkembang' },
    { category: 'TIU', subcategory: 'Figural Spasial', answered: 11, correct: 7, pct: 64, mastery: 'berkembang' },
    { category: 'TKP', subcategory: 'Pelayanan Publik', answered: 15, correct: 12, score: 69, maxScore: 75, pct: 92, mastery: 'kuat' },
    { category: 'TKP', subcategory: 'Jejaring Kerja & TIK', answered: 15, correct: 10, score: 66, maxScore: 75, pct: 88, mastery: 'kuat' },
    { category: 'TKP', subcategory: 'Anti-Radikalisme', answered: 15, correct: 9, score: 66, maxScore: 75, pct: 88, mastery: 'kuat' },
  ],
  timing: {
    hasTimingData: true,
    totalDurationSec: 5280,
    avgSecPerQuestion: 48,
    longestSec: 126,
    fastestSec: 14,
    unansweredCount: 0,
    byCategory: [
      { category: 'TWK', avgSec: 46, totalSec: 1380 },
      { category: 'TIU', avgSec: 58, totalSec: 2030 },
      { category: 'TKP', avgSec: 41, totalSec: 1870 },
    ],
  },
  strengths: ['TKP (89% · 201/225, 31 pilihan skor tertinggi)', 'Silogisme & Analogi (83%)', 'Nasionalisme & Integritas (80%)'],
  weaknesses: ['Pilar Negara (50% — perlu penguatan konsep)', 'Numerik Berhitung (58% — latih manajemen waktu)', 'Bela Negara & UUD 1945 (60%)'],
  recommendation: 'Fokus 3 sesi ke depan pada TWK · Pilar Negara dan TIU · Numerik Berhitung untuk menjaga konsistensi skor dan efisiensi waktu.',
  answers: [],
  questionVersionRefs: [],
});

const DEMO_COMPARABLE_HISTORY = Object.freeze([
  { id: 'DEMO-CPNS-0000', title: 'Percobaan 1 (Diagnostik)', dayKey: '2026-12-12', totalScore: 372, maxPossible: 550, percentage: 68, durationSec: 5640 },
  { id: 'DEMO-CPNS-0001', title: 'Percobaan 2 (Simulasi)', dayKey: '2026-12-20', totalScore: 416, maxPossible: 550, percentage: 76, durationSec: 5280 },
]);

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function safeIdToken(val, max = 96) {
  return String(val || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, max);
}

function isWeightedCategory(program, category) {
  const cat = String(category || '');
  if (program === 'cpns') return cat === 'TKP';
  if (program === 'pppk') return ['Manajerial', 'Sosial Kultural', 'Wawancara'].includes(cat);
  return false;
}

function getScoringScaleKey({ program, maxPossible, answeredCount, examType }) {
  const safeProg = ['cpns', 'pppk', 'school'].includes(program) ? program : 'cpns';
  if (safeProg === 'cpns') {
    const bucket = maxPossible >= 500 ? '550' : String(maxPossible || answeredCount * 5);
    return `cpns:${bucket}`;
  }
  if (safeProg === 'pppk') {
    return `pppk:${examType || 'latihan'}:${maxPossible || 0}`;
  }
  return `school:${maxPossible || 0}`;
}

function formatDurationLabel(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(Number(sec)) || Number(sec) < 0) {
    return 'Data waktu belum tersedia';
  }
  const s = Math.round(Number(sec));
  if (s === 0) return '0 dtk';
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs} jam ${mins} mnt`;
  if (mins > 0) return rem > 0 ? `${mins} mnt ${rem} dtk` : `${mins} mnt`;
  return `${rem} dtk`;
}

function buildReportFilename({ reportType = 'ringkasan', program = 'cpns', dateKey = '', attemptId = '' }) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : formatWibDateKey(Date.now());
  const cleanId = safeIdToken(attemptId, 24) || 'umum';
  if (reportType === 'mingguan') return `LulusAja_Rapor_Mingguan_${d}.pdf`;
  if (reportType === 'bulanan') return `LulusAja_Rapor_Bulanan_${d}.pdf`;
  if (reportType === 'perbandingan') return `LulusAja_Perbandingan_${String(program || 'cpns').toUpperCase()}_${d}.pdf`;
  if (reportType === 'sekolah' || program === 'school') return `LulusAja_Rapor_Sekolah_${d}_${cleanId}.pdf`;
  if (program === 'pppk') return `LulusAja_Hasil_PPPK_${d}_${cleanId}.pdf`;
  return `LulusAja_Hasil_CPNS_${d}_${cleanId}.pdf`;
}

function checkReportEntitlement(reportType, isPremium) {
  const key = REPORT_TYPES[reportType] ? reportType : 'ringkasan';
  const spec = REPORT_TYPES[key];
  if (spec.premiumOnly && !isPremium) {
    return {
      allowed: false,
      reportType: key,
      status: 403,
      code: 'PREMIUM_REQUIRED',
      error: `${spec.label} tersedia khusus untuk paket Premium. Paket Gratis tetap dapat mengunduh Ringkasan Nilai (1 halaman A4) dan mencetak hasil dasar.`,
    };
  }
  return { allowed: true, reportType: key, spec };
}

function computeTimingSummary(answers = [], totalDurationSec = null) {
  const hasPerQuestion = answers.some((a) => Number.isFinite(Number(a.timeSpentSec)) && Number(a.timeSpentSec) > 0);
  const validTotal =
    totalDurationSec !== null &&
    totalDurationSec !== undefined &&
    Number.isFinite(Number(totalDurationSec)) &&
    Number(totalDurationSec) > 0
      ? Math.round(Number(totalDurationSec))
      : null;

  const unansweredCount = answers.filter((a) => a.selectedIndex === -1 || a.selectedIndex === null || a.selectedIndex === undefined || a.unanswered).length;

  if (!hasPerQuestion && validTotal === null) {
    return {
      hasTimingData: false,
      totalDurationSec: null,
      avgSecPerQuestion: null,
      longestSec: null,
      fastestSec: null,
      unansweredCount,
      byCategory: [],
      note: 'Data waktu belum tersedia',
    };
  }

  const perQTimes = answers
    .map((a) => Number(a.timeSpentSec))
    .filter((v) => Number.isFinite(v) && v > 0);

  const computedTotal = validTotal !== null ? validTotal : Math.round(perQTimes.reduce((s, v) => s + v, 0));
  const avgSec =
    perQTimes.length > 0
      ? Math.round(perQTimes.reduce((s, v) => s + v, 0) / perQTimes.length)
      : answers.length > 0 && computedTotal > 0
      ? Math.round(computedTotal / answers.length)
      : null;

  const catBuckets = {};
  for (const a of answers) {
    const t = Number(a.timeSpentSec);
    if (!Number.isFinite(t) || t <= 0) continue;
    const cat = String(a.category || 'Umum');
    if (!catBuckets[cat]) catBuckets[cat] = { totalSec: 0, count: 0 };
    catBuckets[cat].totalSec += t;
    catBuckets[cat].count += 1;
  }

  return {
    hasTimingData: true,
    totalDurationSec: computedTotal,
    avgSecPerQuestion: avgSec,
    longestSec: perQTimes.length ? Math.round(Math.max(...perQTimes)) : null,
    fastestSec: perQTimes.length ? Math.round(Math.min(...perQTimes)) : null,
    unansweredCount,
    byCategory: Object.entries(catBuckets).map(([category, b]) => ({
      category,
      totalSec: Math.round(b.totalSec),
      avgSec: b.count > 0 ? Math.round(b.totalSec / b.count) : 0,
    })),
    note: '',
  };
}

function summarizeCategoriesAndSubtopics(program, answers = []) {
  const cfg = SCORING_CONFIGS[program] || SCORING_CONFIGS.cpns;
  const catMap = {};
  const subMap = {};

  for (const ans of answers) {
    const cat = String(ans.category || 'Umum').trim() || 'Umum';
    const sub = String(ans.subcategory || ans.competency || cat).trim() || cat;
    const maxS = Number(ans.maxScore) || 5;
    const earned = Number(ans.score) || 0;
    const weighted = isWeightedCategory(program, cat);
    const isUnanswered = ans.selectedIndex === -1 || ans.selectedIndex === null || ans.selectedIndex === undefined || Boolean(ans.unanswered);
    const isBest = ans.isCorrect !== undefined ? Boolean(ans.isCorrect) : ans.isBest !== undefined ? Boolean(ans.isBest) : earned === maxS;

    if (!catMap[cat]) {
      const ref = cfg.categories && cfg.categories[cat] ? cfg.categories[cat] : null;
      catMap[cat] = {
        category: cat,
        answered: 0,
        correct: 0,
        score: 0,
        maxScore: 0,
        passingRef: ref && ref.passingRef ? ref.passingRef : null,
        isWeighted: weighted,
        highestChoiceCount: 0,
        partialWeightedCount: 0,
        unanswered: 0,
        timeSum: 0,
        timeCount: 0,
      };
    }
    const c = catMap[cat];
    c.answered += 1;
    c.score += earned;
    c.maxScore += maxS;
    if (isBest) {
      c.correct += 1;
      c.highestChoiceCount += 1;
    } else if (weighted && !isUnanswered && earned > 0) {
      // Weighted TKP / Manajerial / Soskul / Wawancara: positive non-top score is NOT labeled completely wrong.
      c.partialWeightedCount += 1;
    }
    if (isUnanswered) c.unanswered += 1;
    const qTime = Number(ans.timeSpentSec);
    if (Number.isFinite(qTime) && qTime > 0) {
      c.timeSum += qTime;
      c.timeCount += 1;
    }

    const sk = `${cat}::${sub}`;
    if (!subMap[sk]) {
      subMap[sk] = { category: cat, subcategory: sub, answered: 0, correct: 0, score: 0, maxScore: 0 };
    }
    subMap[sk].answered += 1;
    subMap[sk].score += earned;
    subMap[sk].maxScore += maxS;
    if (isBest) subMap[sk].correct += 1;
  }

  const categories = Object.values(catMap).map((c) => ({
    category: c.category,
    answered: c.answered,
    correct: c.correct,
    score: c.score,
    maxScore: c.maxScore,
    pct: c.maxScore > 0 ? Math.round((c.score / c.maxScore) * 100) : 0,
    passingRef: c.passingRef,
    isWeighted: c.isWeighted,
    highestChoiceCount: c.highestChoiceCount,
    partialWeightedCount: c.partialWeightedCount,
    unanswered: c.unanswered,
    avgSec: c.timeCount > 0 ? Math.round(c.timeSum / c.timeCount) : null,
  }));

  const subtopics = Object.values(subMap)
    .map((s) => {
      const pct = s.maxScore > 0 ? Math.round((s.score / s.maxScore) * 100) : 0;
      const mastery = pct >= 80 ? 'kuat' : pct >= 55 ? 'berkembang' : 'lemah';
      return { ...s, pct, mastery };
    })
    .sort((a, b) => a.pct - b.pct || b.answered - a.answered);

  return { categories, subtopics };
}

function buildInsights(program, categories, subtopics, isPublicSample = false) {
  if (isPublicSample) {
    return {
      strengths: categories.filter((c) => c.pct >= 70).map((c) => `${c.category} (${c.pct}%)`),
      weaknesses: categories.filter((c) => c.pct < 70).map((c) => `${c.category} (${c.pct}%)`),
      recommendation:
        'Ini adalah hasil latihan contoh publik. Untuk analisis menyeluruh dan rencana belajar mingguan, lanjutkan latihan di ruang programmu.',
    };
  }
  const strengths = [];
  const weaknesses = [];

  for (const s of subtopics) {
    if (s.pct >= 75) {
      strengths.push(`${s.category} · ${s.subcategory} (${s.pct}%)`);
    } else if (s.pct < 60) {
      weaknesses.push(`${s.category} · ${s.subcategory} (${s.pct}%)`);
    }
  }
  if (!strengths.length && categories.length) {
    const bestCat = [...categories].sort((a, b) => b.pct - a.pct)[0];
    if (bestCat && bestCat.pct >= 60) strengths.push(`${bestCat.category} (${bestCat.pct}%)`);
  }
  if (!weaknesses.length && categories.length) {
    const worstCat = [...categories].sort((a, b) => a.pct - b.pct)[0];
    if (worstCat && worstCat.pct < 80) weaknesses.push(`${worstCat.category} (${worstCat.pct}%)`);
  }

  let recommendation = 'Pertahankan ritme latihanmu dan ulangi soal yang masih diragukan secara berkala.';
  if (weaknesses.length) {
    const topWeak = weaknesses[0].split(' (')[0];
    if (program === 'pppk') {
      recommendation = `Prioritaskan sesi berikutnya pada kompetensi ${topWeak}, baca rasional opsi terbaik, lalu ulangi soal dengan skor belum maksimal.`;
    } else if (program === 'school') {
      recommendation = `Ulangi materi dasar pada topik ${topWeak} dan kerjakan latihan bertahap sampai tingkat ketepatan di atas 75%.`;
    } else {
      recommendation = `Fokuskan sesi latihan berikutnya pada ${topWeak}. Gunakan pembahasan lengkap untuk menutup celah konsep sebelum simulasi berikutnya.`;
    }
  }

  return {
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    recommendation,
  };
}

function buildDeterministic7DayPlan(program, weakTopics = [], dueReviews = []) {
  const focusA = weakTopics[0] || (program === 'pppk' ? 'Kompetensi Teknis' : program === 'school' ? 'Materi Inti' : 'TWK');
  const focusB = weakTopics[1] || (program === 'pppk' ? 'Manajerial' : program === 'school' ? 'Latihan Bab' : 'TIU');
  const focusC = weakTopics[2] || (program === 'pppk' ? 'Sosial Kultural' : program === 'school' ? 'Evaluasi Ringan' : 'TKP');

  const dueHint = dueReviews.length ? ` (${dueReviews.length} ulasan terjadwal menunggu)` : '';
  return [
    { day: 'Hari 1', focus: focusA, task: `Bedah konsep & 10 soal latihan ${focusA}${dueHint}.`, targetMin: 25 },
    { day: 'Hari 2', focus: focusB, task: `Latihan bertahap ${focusB} + catat kesalahan pada Buku Kesalahan.`, targetMin: 25 },
    { day: 'Hari 3', focus: 'Ulasan H+1/H+3', task: 'Ulangi soal keliru dari Hari 1–2 tanpa melihat pembahasan terlebih dahulu.', targetMin: 20 },
    { day: 'Hari 4', focus: focusC, task: `Fokus penalaran dan pemilihan opsi terbaik pada ${focusC}.`, targetMin: 25 },
    { day: 'Hari 5', focus: 'Manajemen Waktu', task: 'Kerjakan paket latihan berdurasi untuk melatih ritme per soal.', targetMin: 30 },
    { day: 'Hari 6', focus: 'Evaluasi Ulang', task: `Uji ulang topik terlemah (${focusA} & ${focusB}) dan bandingkan nilaimu.`, targetMin: 30 },
    { day: 'Hari 7', focus: 'Pemulihan & Rapor', task: 'Tinjau rapor mingguan, soal tersimpan, dan siapkan target pekan depan.', targetMin: 15 },
  ];
}

function createResultsStore(runtimeDir = DEFAULT_RUNTIME_DIR) {
  const attemptsFile = path.join(runtimeDir, 'attempts-history.json');
  const logsFile = path.join(runtimeDir, 'report-logs.json');

  function loadAttempts() {
    const data = readJsonSafe(attemptsFile, []);
    return Array.isArray(data) ? data : [];
  }

  function saveAttempts(list) {
    writeJsonAtomic(attemptsFile, list);
  }

  function loadReportLogs() {
    const data = readJsonSafe(logsFile, []);
    return Array.isArray(data) ? data : [];
  }

  function logReportEvent({ uid = '', reportType = 'ringkasan', attemptId = '', program = 'cpns', ok = true, status = 200, reason = '' }) {
    const logs = loadReportLogs();
    logs.unshift({
      id: `RPL-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      uid: sanitizeText(uid, 96),
      reportType: sanitizeText(reportType, 24),
      attemptId: safeIdToken(attemptId, 64),
      program: sanitizeText(program, 16),
      ok: Boolean(ok),
      status: Number(status) || (ok ? 200 : 500),
      reason: sanitizeText(reason, 200),
      createdAt: new Date().toISOString(),
    });
    writeJsonAtomic(logsFile, logs.slice(0, 1000));
  }

  /**
   * Records an immutable, server-scored attempt atomically & idempotently.
   * Never overwrites prior completed attempts.
   */
  function recordAttempt(input = {}) {
    const ownerUid = sanitizeText(input.ownerUid || '', 128);
    if (!ownerUid) {
      return { ok: false, error: 'Identitas pengguna wajib tersedia untuk menyimpan riwayat ujian.' };
    }
    const program = ['cpns', 'pppk', 'school'].includes(input.program) ? input.program : 'cpns';
    const idempotencyKey = sanitizeText(input.idempotencyKey || '', 96);
    const list = loadAttempts();

    if (idempotencyKey) {
      const existing = list.find((a) => a.ownerUid === ownerUid && a.idempotencyKey === idempotencyKey);
      if (existing) {
        return { ok: true, attempt: existing, deduplicated: true };
      }
    }

    const nowMs = Number.isFinite(Number(input.submittedAtMs)) ? Number(input.submittedAtMs) : Date.now();
    const rawAnswers = Array.isArray(input.answers) ? input.answers : [];
    const normalizedAnswers = rawAnswers.map((ans) => ({
      questionId: sanitizeText(ans.questionId || '', 96),
      version: Number.isInteger(Number(ans.version)) ? Number(ans.version) : 1,
      category: sanitizeText(ans.category || 'Umum', 48) || 'Umum',
      subcategory: sanitizeText(ans.subcategory || ans.competency || ans.category || 'Umum', 64),
      selectedIndex:
        ans.selectedIndex === null || ans.selectedIndex === undefined || !Number.isInteger(Number(ans.selectedIndex))
          ? -1
          : Number(ans.selectedIndex),
      score: Math.max(0, Number(ans.score) || 0),
      maxScore: Math.max(1, Number(ans.maxScore) || 5),
      isCorrect: Boolean(ans.isCorrect !== undefined ? ans.isCorrect : ans.isBest),
      unanswered: ans.selectedIndex === -1 || ans.selectedIndex === null || ans.selectedIndex === undefined || Boolean(ans.unanswered),
      timeSpentSec:
        ans.timeSpentSec !== null && ans.timeSpentSec !== undefined && Number.isFinite(Number(ans.timeSpentSec)) && Number(ans.timeSpentSec) >= 0
          ? Math.round(Number(ans.timeSpentSec))
          : null,
    }));

    const { categories, subtopics } = summarizeCategoriesAndSubtopics(program, normalizedAnswers);
    const totalScore = normalizedAnswers.reduce((s, a) => s + a.score, 0);
    const maxPossible = normalizedAnswers.reduce((s, a) => s + a.maxScore, 0);
    const correctCount = normalizedAnswers.filter((a) => a.isCorrect).length;
    const unansweredCount = normalizedAnswers.filter((a) => a.unanswered).length;
    const pct = maxPossible > 0 ? Math.round((totalScore / maxPossible) * 100) : 0;

    const rawDur = input.durationSec;
    const validDuration =
      rawDur !== null && rawDur !== undefined && Number.isFinite(Number(rawDur)) && Number(rawDur) > 0
        ? Math.round(Number(rawDur))
        : null;
    const timing = computeTimingSummary(normalizedAnswers, validDuration);

    const examType = sanitizeText(input.examType || input.mode || 'latihan', 32) || 'latihan';
    const title = sanitizeText(
      input.title ||
        (program === 'pppk'
          ? `Latihan PPPK (${input.track || 'Umum'})`
          : program === 'school'
          ? `Latihan Sekolah (${input.subject || 'Umum'})`
          : `Latihan CPNS (${input.collection || 'SKD'})`),
      120
    );

    const priorSameCount = list.filter(
      (a) => a.ownerUid === ownerUid && a.program === program && a.title === title
    ).length;

    const cfg = SCORING_CONFIGS[program];
    const insights = buildInsights(program, categories, subtopics, Boolean(input.isPublicSample));
    const attemptId = safeIdToken(input.id || `ATT-${nowMs}-${crypto.randomBytes(2).toString('hex')}`, 64);

    const record = {
      id: attemptId,
      idempotencyKey: idempotencyKey || '',
      ownerUid,
      displayName: sanitizeText(input.displayName || 'Peserta LulusAja', 80),
      program,
      track: sanitizeText(input.track || '', 32),
      occupation: sanitizeText(input.occupation || '', 48),
      schoolLevel: sanitizeText(input.schoolLevel || '', 24),
      schoolGrade: sanitizeText(input.schoolGrade || '', 24),
      subject: sanitizeText(input.subject || '', 48),
      chapter: sanitizeText(input.chapter || '', 64),
      collection: sanitizeText(input.collection || '', 48),
      examType,
      mode: sanitizeText(input.mode || 'latihan', 24),
      title,
      attemptNumber: priorSameCount + 1,
      scoringConfigVersion: cfg.version,
      scoringScaleKey: getScoringScaleKey({ program, maxPossible, answeredCount: normalizedAnswers.length, examType }),
      dayKey: formatWibDateKey(nowMs),
      createdAt: new Date(nowMs).toISOString(),
      submittedAt: new Date(nowMs).toISOString(),
      durationSec: timing.hasTimingData ? timing.totalDurationSec : null,
      answeredCount: normalizedAnswers.length,
      correctCount,
      highestChoiceCount: correctCount,
      unansweredCount,
      totalScore,
      maxPossible,
      percentage: pct,
      finished: input.finished !== false,
      isPublicSample: Boolean(input.isPublicSample),
      categories,
      subtopics,
      timing,
      strengths: insights.strengths,
      weaknesses: insights.weaknesses,
      recommendation: insights.recommendation,
      questionVersionRefs: normalizedAnswers.map((a) => ({ id: a.questionId, v: a.version })),
      answers: normalizedAnswers,
    };

    // Never overwrite existing attempts — prepend newest first
    list.unshift(record);
    saveAttempts(list.slice(0, 5000));
    return { ok: true, attempt: record, deduplicated: false };
  }

  function stripAttemptForList(a) {
    return {
      id: a.id,
      ownerUid: a.ownerUid,
      displayName: a.displayName,
      program: a.program,
      track: a.track,
      subject: a.subject,
      examType: a.examType,
      mode: a.mode,
      title: a.title,
      attemptNumber: a.attemptNumber,
      scoringScaleKey: a.scoringScaleKey,
      scoringConfigVersion: a.scoringConfigVersion,
      dayKey: a.dayKey,
      submittedAt: a.submittedAt,
      durationSec: a.durationSec,
      durationLabel: formatDurationLabel(a.durationSec),
      answeredCount: a.answeredCount,
      correctCount: a.correctCount,
      unansweredCount: a.unansweredCount,
      totalScore: a.totalScore,
      maxPossible: a.maxPossible,
      percentage: a.percentage,
      finished: a.finished,
      isPublicSample: Boolean(a.isPublicSample),
      categories: a.categories,
    };
  }

  function filterAttemptsList(items, filters = {}) {
    let out = items.slice();
    const prog = String(filters.program || '').trim();
    if (prog && ['cpns', 'pppk', 'school'].includes(prog)) {
      out = out.filter((a) => a.program === prog);
    }
    const cat = String(filters.category || '').trim().toLowerCase();
    if (cat && cat !== 'all' && cat !== 'semua') {
      out = out.filter((a) => (a.categories || []).some((c) => c.category.toLowerCase() === cat));
    }
    const mode = String(filters.mode || '').trim().toLowerCase();
    if (mode && mode !== 'all' && mode !== 'semua') {
      out = out.filter((a) => String(a.mode || '').toLowerCase() === mode || String(a.examType || '').toLowerCase() === mode);
    }
    const range = String(filters.range || 'all').trim();
    const nowMs = Date.now();
    if (range === 'today') {
      const todayKey = formatWibDateKey(nowMs);
      out = out.filter((a) => a.dayKey === todayKey);
    } else if (range === '7d' || range === '30d' || range === 'month' || range === 'year') {
      let startMs;
      if (range === '7d') startMs = startOfWibDayMs(nowMs) - 6 * DAY_MS;
      else if (range === '30d') startMs = startOfWibDayMs(nowMs) - 29 * DAY_MS;
      else if (range === 'month') {
        const d = new Date(nowMs + WIB_OFFSET_MS);
        startMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - WIB_OFFSET_MS;
      } else {
        const d = new Date(nowMs + WIB_OFFSET_MS);
        startMs = Date.UTC(d.getUTCFullYear(), 0, 1) - WIB_OFFSET_MS;
      }
      out = out.filter((a) => Date.parse(a.submittedAt || a.createdAt || '') >= startMs);
    } else if (range === 'custom') {
      const win = computeDateWindow('custom', filters.startDate, filters.endDate);
      out = out.filter((a) => {
        const ts = Date.parse(a.submittedAt || a.createdAt || '');
        return ts >= win.startMs && ts <= win.endMs;
      });
    }

    const search = String(filters.search || '').trim().toLowerCase();
    if (search) {
      out = out.filter((a) =>
        [a.title, a.id, a.program, a.track, a.subject, a.displayName, ...(a.categories || []).map((c) => c.category)]
          .join(' ')
          .toLowerCase()
          .includes(search)
      );
    }

    const sort = String(filters.sort || 'latest');
    if (sort === 'highest') {
      out.sort((a, b) => b.percentage - a.percentage || b.totalScore - a.totalScore);
    } else if (sort === 'lowest') {
      out.sort((a, b) => a.percentage - b.percentage || a.totalScore - b.totalScore);
    } else if (sort === 'oldest') {
      out.sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
    } else {
      out.sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
    }

    return out;
  }

  function listUserAttempts(ownerUid, filters = {}) {
    const owned = loadAttempts().filter((a) => a.ownerUid === ownerUid);
    const filtered = filterAttemptsList(owned, filters);
    const pageSize = Math.min(50, Math.max(1, Number(filters.pageSize) || 10));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(filters.page) || 1));
    const items = filtered.slice((page - 1) * pageSize, page * pageSize).map(stripAttemptForList);
    return { items, total, page, pageSize, totalPages };
  }

  function getAttemptDetail(requesterUid, attemptId, { isAdmin = false } = {}) {
    const cleanId = safeIdToken(attemptId, 64);
    if (!cleanId) return { ok: false, status: 400, error: 'ID percobaan tidak valid.' };
    const found = loadAttempts().find((a) => a.id === cleanId);
    if (!found) return { ok: false, status: 404, error: 'Riwayat ujian tidak ditemukan.' };
    if (found.ownerUid !== requesterUid && !isAdmin) {
      return { ok: false, status: 403, error: 'Kamu tidak memiliki akses ke hasil ujian peserta lain.' };
    }
    const cfg = SCORING_CONFIGS[found.program] || SCORING_CONFIGS.cpns;
    const comparablePrior = loadAttempts()
      .filter((a) => a.ownerUid === found.ownerUid && a.scoringScaleKey === found.scoringScaleKey)
      .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)))
      .slice(-10)
      .map((a) => ({
        id: a.id,
        title: a.title,
        dayKey: a.dayKey,
        totalScore: a.totalScore,
        maxPossible: a.maxPossible,
        percentage: a.percentage,
        durationSec: a.durationSec,
      }));
    return {
      ok: true,
      attempt: { ...found, durationLabel: formatDurationLabel(found.durationSec) },
      scoringConfig: cfg,
      comparableHistory: comparablePrior,
    };
  }

  function compareAttempts(requesterUid, attemptIds = [], { isAdmin = false } = {}) {
    const ids = Array.isArray(attemptIds) ? [...new Set(attemptIds.map((x) => safeIdToken(x, 64)).filter(Boolean))] : [];
    if (ids.length < 2) {
      return { ok: false, status: 400, error: 'Pilih minimal 2 percobaan ujian untuk dibandingkan.' };
    }
    if (ids.length > 5) {
      return { ok: false, status: 400, error: 'Maksimal 5 percobaan dapat dibandingkan sekaligus.' };
    }
    const all = loadAttempts();
    const chosen = [];
    for (const id of ids) {
      const found = all.find((a) => a.id === id);
      if (!found) return { ok: false, status: 404, error: `Riwayat ujian ${id} tidak ditemukan.` };
      if (found.ownerUid !== requesterUid && !isAdmin) {
        return { ok: false, status: 403, error: 'Tidak dapat membandingkan hasil milik peserta lain.' };
      }
      chosen.push(found);
    }

    const first = chosen[0];
    const incompatible = chosen.some((a) => a.program !== first.program || a.scoringScaleKey !== first.scoringScaleKey);
    if (incompatible) {
      return {
        ok: false,
        status: 400,
        code: 'INCOMPATIBLE_SCALES',
        error: 'Skala penilaian berbeda. Pilih percobaan dari program dan format skor yang sama agar perbandingan akurat.',
      };
    }

    chosen.sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
    const baseline = chosen[0];
    const latest = chosen[chosen.length - 1];
    const pointDiff = latest.totalScore - baseline.totalScore;
    const pctPointDiff = latest.percentage - baseline.percentage;
    const relPctDiff = baseline.totalScore > 0 ? Math.round((pointDiff / baseline.totalScore) * 100) : null;
    const timeDiffSec =
      latest.durationSec !== null && baseline.durationSec !== null ? latest.durationSec - baseline.durationSec : null;

    const cats = new Set([...baseline.categories.map((c) => c.category), ...latest.categories.map((c) => c.category)]);
    const categoryDeltas = [...cats].map((cat) => {
      const bCat = baseline.categories.find((c) => c.category === cat);
      const lCat = latest.categories.find((c) => c.category === cat);
      const bPct = bCat ? bCat.pct : 0;
      const lPct = lCat ? lCat.pct : 0;
      const bScore = bCat ? bCat.score : 0;
      const lScore = lCat ? lCat.score : 0;
      return {
        category: cat,
        baselineScore: bScore,
        latestScore: lScore,
        scoreDiff: lScore - bScore,
        baselinePct: bPct,
        latestPct: lPct,
        pctPointDiff: lPct - bPct,
      };
    });
    categoryDeltas.sort((a, b) => b.pctPointDiff - a.pctPointDiff);

    return {
      ok: true,
      program: first.program,
      scoringScaleKey: first.scoringScaleKey,
      baseline: stripAttemptForList(baseline),
      latest: stripAttemptForList(latest),
      series: chosen.map(stripAttemptForList),
      pointDiff,
      pctPointDiff,
      relativePctDiff: relPctDiff,
      timeDiffSec,
      mostImprovedTopic: categoryDeltas.length && categoryDeltas[0].pctPointDiff > 0 ? categoryDeltas[0].category : null,
      categoryDeltas,
    };
  }

  function getDashboardSummary(ownerUid, program = 'cpns', { reviewItems = [], dailyLogs = [], weeklyTarget = 3 } = {}) {
    const safeProg = ['cpns', 'pppk', 'school'].includes(program) ? program : 'cpns';
    const userAll = loadAttempts().filter((a) => a.ownerUid === ownerUid);
    const progAttempts = userAll.filter((a) => a.program === safeProg);

    const engineAttempts = progAttempts.map((a) => ({
      program: a.program,
      finished: a.finished,
      updatedAt: a.submittedAt,
      answers: (a.answers || []).map((ans) => ({
        category: ans.category,
        subcategory: ans.subcategory,
        correct: ans.isCorrect,
      })),
    }));

    const analysis = analyzeProgress({ program: safeProg, attempts: engineAttempts, reviewItems, dailyLogs });
    const report = buildLearningReport(analysis);

    const totalQuestions = progAttempts.reduce((s, a) => s + (Number(a.answeredCount) || 0), 0);
    const totalStudySeconds = progAttempts.reduce((s, a) => s + (Number(a.durationSec) > 0 ? Number(a.durationSec) : 0), 0);
    const hasStudyDuration = progAttempts.some((a) => Number(a.durationSec) > 0);
    const completedExams = progAttempts.filter((a) => a.finished).length;
    const latest = progAttempts[0] || null;

    let lastScore = null;
    let bestScore = null;
    let avgScore = null;
    let latestDelta = null;

    if (latest) {
      lastScore = {
        value: latest.totalScore,
        max: latest.maxPossible,
        pct: latest.percentage,
        label: `${latest.totalScore}/${latest.maxPossible}`,
      };
      const best = [...progAttempts].sort((a, b) => b.percentage - a.percentage || b.totalScore - a.totalScore)[0];
      bestScore = {
        value: best.totalScore,
        max: best.maxPossible,
        pct: best.percentage,
        label: `${best.totalScore}/${best.maxPossible}`,
      };
      avgScore = Math.round(progAttempts.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / progAttempts.length);

      const priorComparable = progAttempts.find(
        (a) => a.id !== latest.id && a.scoringScaleKey === latest.scoringScaleKey
      );
      if (priorComparable) {
        latestDelta = {
          pointDiff: latest.totalScore - priorComparable.totalScore,
          pctPointDiff: latest.percentage - priorComparable.percentage,
          priorAttemptId: priorComparable.id,
        };
      }
    }

    const weekStartMs = startOfWibDayMs(Date.now()) - 6 * DAY_MS;
    const weeklyCompleted = progAttempts.filter((a) => Date.parse(a.submittedAt || '') >= weekStartMs).length;
    const weakTopics = (analysis.categoryBreakdown || []).filter((c) => c.accuracy < 75).map((c) => c.category);
    const studyPlan7Days = buildDeterministic7DayPlan(safeProg, weakTopics, analysis.dueReviews || []);

    return {
      hasAttempts: progAttempts.length > 0,
      program: safeProg,
      kpis: {
        lastScore,
        bestScore,
        avgScore,
        completedExams,
        totalQuestions,
        totalStudySeconds: hasStudyDuration ? totalStudySeconds : null,
        totalStudyLabel: hasStudyDuration ? formatDurationLabel(totalStudySeconds) : 'Data waktu belum tersedia',
        streakDays: analysis.streakDays || 0,
        weeklyGoal: { completed: weeklyCompleted, target: Math.max(1, Number(weeklyTarget) || 3) },
      },
      latestAttempt: latest ? { ...stripAttemptForList(latest), delta: latestDelta } : null,
      trend: progAttempts
        .slice(0, 12)
        .reverse()
        .map((a) => ({ id: a.id, dayKey: a.dayKey, title: a.title, percentage: a.percentage, totalScore: a.totalScore, maxPossible: a.maxPossible })),
      analysis,
      report,
      studyPlan7Days,
      recentAttempts: progAttempts.slice(0, 5).map(stripAttemptForList),
    };
  }

  function buildPeriodSummary(ownerUid, { program = '', periodDays = 7 } = {}) {
    const nowMs = Date.now();
    const startMs = startOfWibDayMs(nowMs) - (periodDays - 1) * DAY_MS;
    const list = loadAttempts().filter((a) => {
      if (a.ownerUid !== ownerUid) return false;
      if (program && a.program !== program) return false;
      return Date.parse(a.submittedAt || '') >= startMs;
    });
    const totalQ = list.reduce((s, a) => s + a.answeredCount, 0);
    const totalSec = list.reduce((s, a) => s + (Number(a.durationSec) > 0 ? Number(a.durationSec) : 0), 0);
    const avgPct = list.length ? Math.round(list.reduce((s, a) => s + a.percentage, 0) / list.length) : 0;
    const activeDays = new Set(list.map((a) => a.dayKey)).size;
    return {
      periodLabel: periodDays <= 7 ? '7 Hari Terakhir' : '30 Hari Terakhir',
      periodStartKey: formatWibDateKey(startMs),
      periodEndKey: formatWibDateKey(nowMs),
      attemptCount: list.length,
      totalQuestions: totalQ,
      totalStudyLabel: totalSec > 0 ? formatDurationLabel(totalSec) : 'Data waktu belum tersedia',
      averagePct: avgPct,
      activeDays,
      attempts: list.map(stripAttemptForList),
    };
  }

  function buildAdminReportsOverview(filters = {}) {
    const all = loadAttempts();
    const filtered = filterAttemptsList(all, filters);
    const logs = loadReportLogs();
    const failedLogs = logs.filter((l) => !l.ok);

    // Aggregate score distribution buckets
    const buckets = [
      { label: '0–49%', count: 0 },
      { label: '50–69%', count: 0 },
      { label: '70–84%', count: 0 },
      { label: '85–100%', count: 0 },
    ];
    const byProgram = { cpns: 0, pppk: 0, school: 0 };
    const qStats = {};

    for (const a of filtered) {
      byProgram[a.program] = (byProgram[a.program] || 0) + 1;
      const p = Number(a.percentage) || 0;
      if (p < 50) buckets[0].count += 1;
      else if (p < 70) buckets[1].count += 1;
      else if (p < 85) buckets[2].count += 1;
      else buckets[3].count += 1;

      for (const ans of a.answers || []) {
        if (!ans.questionId) continue;
        if (!qStats[ans.questionId]) {
          qStats[ans.questionId] = { questionId: ans.questionId, category: ans.category, program: a.program, attempts: 0, correct: 0 };
        }
        qStats[ans.questionId].attempts += 1;
        if (ans.isCorrect) qStats[ans.questionId].correct += 1;
      }
    }

    const questionPerformance = Object.values(qStats)
      .map((q) => ({ ...q, accuracy: q.attempts > 0 ? Math.round((q.correct / q.attempts) * 100) : 0 }))
      .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
      .slice(0, 20);

    const avgPct = filtered.length
      ? Math.round(filtered.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / filtered.length)
      : 0;

    return {
      summary: {
        totalAttempts: filtered.length,
        uniqueParticipants: new Set(filtered.map((a) => a.ownerUid)).size,
        averagePct: avgPct,
        byProgram,
        failedReportCount: failedLogs.length,
      },
      distribution: buckets,
      attempts: filtered.slice(0, 100).map(stripAttemptForList),
      questionPerformance,
      failedReportLogs: failedLogs.slice(0, 30),
    };
  }

  function buildAdminReportsCsv(filters = {}) {
    const filtered = filterAttemptsList(loadAttempts(), filters);
    const headers = ['AttemptID', 'TanggalWIB', 'NamaPeserta', 'Program', 'Mode', 'Judul', 'Skor', 'Maks', 'Persentase', 'DurasiDetik', 'JumlahSoal', 'Benar'];
    const lines = [headers.join(',')];
    for (const a of filtered) {
      lines.push(
        [
          a.id,
          a.dayKey,
          a.displayName,
          a.program,
          a.mode,
          a.title,
          a.totalScore,
          a.maxPossible,
          a.percentage,
          a.durationSec === null ? '' : a.durationSec,
          a.answeredCount,
          a.correctCount,
        ]
          .map(csvEscapeCell)
          .join(',')
      );
    }
    return '\uFEFF' + lines.join('\n');
  }

  return {
    SCORING_CONFIGS,
    REPORT_TYPES,
    recordAttempt,
    listUserAttempts,
    getAttemptDetail,
    compareAttempts,
    getDashboardSummary,
    buildPeriodSummary,
    buildAdminReportsOverview,
    buildAdminReportsCsv,
    logReportEvent,
    loadReportLogs,
    loadAttempts,
  };
}

const defaultResultsStore = createResultsStore();

module.exports = {
  SCORING_CONFIGS,
  REPORT_TYPES,
  DEMO_SAMPLE_ATTEMPT,
  DEMO_COMPARABLE_HISTORY,
  formatDurationLabel,
  buildReportFilename,
  checkReportEntitlement,
  computeTimingSummary,
  buildDeterministic7DayPlan,
  createResultsStore,
  defaultResultsStore,
};
