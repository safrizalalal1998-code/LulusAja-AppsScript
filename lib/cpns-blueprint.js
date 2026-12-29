'use strict';

// Phase 09.3 — Versioned CPNS SKD Assessment Blueprints & Scoring Engine.
// Official references:
//   - KepmenPANRB Nomor 321 Tahun 2024 (historical 2024 SKD passing grades)
//   - KepmenPANRB Nomor 674 Tahun 2026 (2026 SKD mechanism & passing grades)
//   - 2027 labeled honestly as "Latihan Persiapan CPNS 2027" (no fabricated official rules)

const { isApprovedAndPublished } = require('./question-architecture');

const SKD_PASSING_GRADES = Object.freeze({
  2024: {
    umum: { label: 'Kebutuhan Umum', TWK: 65, TIU: 80, TKP: 166, totalMin: null },
    cumlaude_diaspora: { label: 'Cumlaude / Diaspora', TWK: null, TIU: 85, TKP: null, totalMin: 311 },
    disabilitas_papua: { label: 'Penyandang Disabilitas / Putra-Putri Papua', TWK: null, TIU: 60, TKP: null, totalMin: 286 },
  },
  2026: {
    umum: { label: 'Kebutuhan Umum', TWK: 65, TIU: 80, TKP: 166, totalMin: null },
    cumlaude_diaspora: { label: 'Cumlaude / Diaspora', TWK: null, TIU: 85, TKP: null, totalMin: 311 },
    disabilitas_papua: { label: 'Penyandang Disabilitas / Putra-Putri Papua', TWK: null, TIU: 60, TKP: null, totalMin: 286 },
    olahragawan: { label: 'Olahragawan Berprestasi', TWK: null, TIU: null, TKP: null, totalMin: null, note: 'Mengikuti nilai terendah peserta kebutuhan khusus olahragawan berprestasi.' },
  },
});

const CPNS_BLUEPRINTS = Object.freeze({
  'SKD-2026-V1': {
    id: 'SKD-2026-V1',
    label: 'Simulasi SKD CPNS 2026',
    year: 2026,
    regulation: 'KepmenPANRB Nomor 674 Tahun 2026',
    referenceUrl: 'https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf',
    verificationStatus: 'SECONDARY_CONFIRMED_PENDING_DIRECT_PDF',
    durationMinutes: 100,
    accommodations: {
      blindSensoryDisabilityMinutes: 130,
      note: 'Durasi 130 menit khusus bagi pelamar penyandang disabilitas sensorik netra yang melamar pada kebutuhan khusus penyandang disabilitas (rujukan KepmenPANRB 674/2026 hlm. 18–19; PDF langsung masih menunggu verifikasi unduhan).',
    },
    totalQuestions: 110,
    sections: {
      TWK: { count: 30, correctScore: 5, wrongScore: 0, unansweredScore: 0, maxScore: 150, topics: ['Nasionalisme', 'Integritas', 'Bela Negara', 'Pilar Negara', 'Bahasa Indonesia'] },
      TIU: { count: 35, correctScore: 5, wrongScore: 0, unansweredScore: 0, maxScore: 175, topics: ['Verbal', 'Numerik', 'Figural'] },
      TKP: { count: 45, minScore: 1, maxItemScore: 5, unansweredScore: 0, maxScore: 225, topics: ['Pelayanan Publik', 'Jejaring Kerja', 'Sosial Budaya', 'TIK', 'Profesionalisme', 'Anti-radikalisme'] },
    },
    maxTotalScore: 550,
    passingGrades: SKD_PASSING_GRADES[2026],
    disclaimer: 'Seluruh soal dan rubrik TKP adalah materi latihan independen LulusAja, bukan naskah atau kunci resmi pemerintah.',
  },
  'SKD-2024-V1': {
    id: 'SKD-2024-V1',
    label: 'Latihan Pola SKD CPNS 2024',
    year: 2024,
    regulation: 'KepmenPANRB Nomor 321 Tahun 2024',
    referenceUrl: 'https://jdih.menpan.go.id',
    verificationStatus: 'HISTORICAL_VERIFIED',
    durationMinutes: 100,
    accommodations: {
      blindSensoryDisabilityMinutes: 130,
      note: 'Durasi standar 100 menit; penyesuaian disabilitas mengikuti ketentuan instansi/BKN.',
    },
    totalQuestions: 110,
    sections: {
      TWK: { count: 30, correctScore: 5, wrongScore: 0, unansweredScore: 0, maxScore: 150 },
      TIU: { count: 35, correctScore: 5, wrongScore: 0, unansweredScore: 0, maxScore: 175 },
      TKP: { count: 45, minScore: 1, maxItemScore: 5, unansweredScore: 0, maxScore: 225 },
    },
    maxTotalScore: 550,
    passingGrades: SKD_PASSING_GRADES[2024],
    disclaimer: 'Referensi historis 2024 untuk latihan mandiri; bukan soal resmi pemerintah.',
  },
  'CPNS-2027-PREP': {
    id: 'CPNS-2027-PREP',
    label: 'Latihan Persiapan CPNS 2027',
    year: 2027,
    regulation: 'Mengacu sementara pada kerangka terverifikasi terbaru (KepmenPANRB 674/2026); regulasi resmi 2027 belum terbit.',
    referenceUrl: 'https://menpan.go.id',
    verificationStatus: 'PENDING_OFFICIAL_2027_REGULATION',
    durationMinutes: 100,
    accommodations: {
      blindSensoryDisabilityMinutes: 130,
      note: 'Menunggu ketentuan resmi pengadaan CPNS 2027 bila diterbitkan.',
    },
    totalQuestions: 110,
    sections: {
      TWK: { count: 30, correctScore: 5, wrongScore: 0, unansweredScore: 0, maxScore: 150 },
      TIU: { count: 35, correctScore: 5, wrongScore: 0, unansweredScore: 0, maxScore: 175 },
      TKP: { count: 45, minScore: 1, maxItemScore: 5, unansweredScore: 0, maxScore: 225 },
    },
    maxTotalScore: 550,
    passingGrades: SKD_PASSING_GRADES[2026],
    disclaimer: 'Latihan Persiapan CPNS 2027 menggunakan kerangka terverifikasi terbaru sampai regulasi resmi 2027 terbit.',
  },
});

function getBlueprint(blueprintId = 'SKD-2026-V1') {
  return CPNS_BLUEPRINTS[blueprintId] || CPNS_BLUEPRINTS['SKD-2026-V1'];
}

function scoreSkdAttempt(questions = [], answersById = {}, { blueprintId = 'SKD-2026-V1', applicantCategory = 'umum' } = {}) {
  const bp = getBlueprint(blueprintId);
  const scores = { TWK: 0, TIU: 0, TKP: 0 };
  const counts = {
    TWK: { total: 0, answered: 0, correct: 0, incorrect: 0, unanswered: 0 },
    TIU: { total: 0, answered: 0, correct: 0, incorrect: 0, unanswered: 0 },
    TKP: { total: 0, answered: 0, maxWeight: 0, partial: 0, unanswered: 0 },
  };

  for (const q of Array.isArray(questions) ? questions : []) {
    const cat = q.category;
    if (!scores.hasOwnProperty(cat)) continue;
    counts[cat].total += 1;
    const rawAns = answersById && Object.prototype.hasOwnProperty.call(answersById, q.id)
      ? answersById[q.id]
      : undefined;
    const idx = rawAns !== null && typeof rawAns === 'object' ? Number(rawAns.selectedIndex) : Number(rawAns);
    const valid = Number.isInteger(idx) && idx >= 0 && Array.isArray(q.options) && idx < q.options.length;
    if (!valid) {
      counts[cat].unanswered += 1;
      continue;
    }
    counts[cat].answered += 1;
    const weight = Array.isArray(q.weights) ? Number(q.weights[idx]) || 0 : 0;
    scores[cat] += weight;
    if (cat === 'TKP') {
      if (weight === 5) counts.TKP.maxWeight += 1;
      else if (weight >= 1) counts.TKP.partial += 1;
    } else if (weight === 5) {
      counts[cat].correct += 1;
    } else {
      counts[cat].incorrect += 1;
    }
  }

  const totalScore = scores.TWK + scores.TIU + scores.TKP;
  const threshold = (bp.passingGrades && bp.passingGrades[applicantCategory]) || bp.passingGrades.umum;
  let meetsThreshold = null;
  if (threshold) {
    if (applicantCategory === 'umum') {
      meetsThreshold = scores.TWK >= threshold.TWK && scores.TIU >= threshold.TIU && scores.TKP >= threshold.TKP;
    } else if (threshold.totalMin !== null) {
      meetsThreshold = totalScore >= threshold.totalMin && (threshold.TIU === null || scores.TIU >= threshold.TIU);
    }
  }

  return {
    blueprintId: bp.id,
    year: bp.year,
    regulation: bp.regulation,
    applicantCategory,
    scores,
    maxScores: { TWK: 150, TIU: 175, TKP: 225, total: 550 },
    totalScore,
    maxTotalScore: bp.maxTotalScore,
    percentage: Number(((totalScore / bp.maxTotalScore) * 100).toFixed(1)),
    counts,
    threshold,
    meetsThreshold,
  };
}

function checkBlueprintReadiness(allQuestions = [], blueprintId = 'SKD-2026-V1') {
  const bp = getBlueprint(blueprintId);
  const cpnsAll = allQuestions.filter((q) => (q.program || 'cpns') === 'cpns');
  const cpnsPublished = cpnsAll.filter((q) => isApprovedAndPublished(q));
  const reviewCandidates = cpnsAll.filter((q) => !isApprovedAndPublished(q) && (q.status === 'in_review' || q.reviewStatus === 'NEEDS_ACADEMIC_REVIEW'));

  const byCategoryPublished = { TWK: 0, TIU: 0, TKP: 0 };
  const byCategoryReview = { TWK: 0, TIU: 0, TKP: 0 };
  for (const q of cpnsPublished) byCategoryPublished[q.category] = (byCategoryPublished[q.category] || 0) + 1;
  for (const q of reviewCandidates) byCategoryReview[q.category] = (byCategoryReview[q.category] || 0) + 1;

  const missing = {};
  let ready = true;
  for (const [cat, spec] of Object.entries(bp.sections)) {
    const have = byCategoryPublished[cat] || 0;
    if (have < spec.count) {
      missing[cat] = spec.count - have;
      ready = false;
    }
  }

  return {
    blueprintId: bp.id,
    readyForFullPublishedSimulation: ready,
    required: { TWK: bp.sections.TWK.count, TIU: bp.sections.TIU.count, TKP: bp.sections.TKP.count, total: bp.totalQuestions },
    publishedAvailable: byCategoryPublished,
    reviewCandidatesAvailable: byCategoryReview,
    missingPublished: missing,
    note: ready
      ? 'Inventaris terpublikasi mencukupi untuk simulasi SKD penuh 110 soal.'
      : 'Belum cukup soal disetujui & terpublikasi untuk simulasi penuh.',
  };
}

module.exports = {
  SKD_PASSING_GRADES,
  CPNS_BLUEPRINTS,
  getBlueprint,
  scoreSkdAttempt,
  checkBlueprintReadiness,
};
