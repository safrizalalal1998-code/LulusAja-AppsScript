'use strict';

// Phase 09.4 — CPNS SKD Package Management, Exam Readiness Indicator,
// Deterministic Adaptive Practice Selector, and Admin Question Quality Analytics.
// ZERO runtime AI calls. Preserves published/review isolation, Free 10 cap,
// Premium Rp50.000/mo pricing (Pricing 2.0), and historical attempt immutability.

const fs = require('fs');
const path = require('path');
const { isApprovedAndPublished, resolveAcademicReviewStatus } = require('./question-architecture');
const { selectQuestions, stripKeySafe } = require('./question-selection');
const { CPNS_PLANS } = require('./pricing');

const PACKAGES_MANIFEST_PATH = path.join(__dirname, '..', 'data', 'question-bank', 'cpns-packages.json');

const FULL_SKD_QUOTA = Object.freeze({ TWK: 30, TIU: 35, TKP: 45 });
const FULL_SKD_TOTAL = 110;
const FULL_SKD_MAX_SCORE = 550;
const FULL_SKD_DURATION_MIN = 100;
const FULL_SKD_BLIND_DISABILITY_MIN = 130;

const PACKAGE_BLUEPRINTS = Object.freeze([
  { id: 'SKD-PKG-01', slot: 1, title: 'SKD Dasar', difficultyProfile: 'dasar', entitlement: 'free_preview_premium_full', description: 'Simulasi penuh pengenalan struktur resmi SKD 2026 (30 TWK, 35 TIU, 45 TKP) dengan materi terpublikasi.' },
  { id: 'SKD-PKG-02', slot: 2, title: 'SKD Pemantapan', difficultyProfile: 'seimbang', entitlement: 'premium', description: 'Simulasi penuh kedua berbasis batch tinjauan akademik Phase 09.3 tanpa tumpang tindih soal dengan Paket 01.' },
  { id: 'SKD-PKG-03', slot: 3, title: 'SKD Menengah', difficultyProfile: 'menengah', entitlement: 'premium', description: 'Simulasi penuh ketiga berbasis batch tinjauan akademik Phase 09.4A dengan proporsi penalaran aplikatif.' },
  { id: 'SKD-PKG-04', slot: 4, title: 'SKD Penalaran', difficultyProfile: 'menengah-sulit', entitlement: 'premium', description: 'Simulasi penuh keempat berbasis batch tinjauan akademik Phase 09.4B dengan fokus analitis dan figural.' },
  { id: 'SKD-PKG-05', slot: 5, title: 'SKD Lanjutan', difficultyProfile: 'menengah-sulit', entitlement: 'premium', description: 'Slot cetak biru Persiapan CPNS 2027 — menunggu penulisan batch soal unik berikutnya.' },
  { id: 'SKD-PKG-06', slot: 6, title: 'SKD Numerik Intensif', difficultyProfile: 'sulit', entitlement: 'premium', description: 'Slot cetak biru simulasi penuh dengan penekanan latihan manajemen waktu TIU Numerik.' },
  { id: 'SKD-PKG-07', slot: 7, title: 'SKD Analitis', difficultyProfile: 'sulit', entitlement: 'premium', description: 'Slot cetak biru simulasi penuh dengan penekanan penalaran logis dan pemecahan masalah.' },
  { id: 'SKD-PKG-08', slot: 8, title: 'SKD Tantangan', difficultyProfile: 'sulit', entitlement: 'premium', description: 'Slot cetak biru simulasi penuh tingkat tinggi — belum tersedia sebelum 110 soal unik disetujui.' },
  { id: 'SKD-PKG-09', slot: 9, title: 'SKD Evaluasi', difficultyProfile: 'evaluasi', entitlement: 'premium', description: 'Slot cetak biru evaluasi menyeluruh pra-ujian — menunggu bank soal unik.' },
  { id: 'SKD-PKG-10', slot: 10, title: 'SKD Akhir', difficultyProfile: 'simulasi-akhir', entitlement: 'premium', description: 'Slot cetak biru simulasi penutup seri — menunggu bank soal unik.' },
]);

const ADAPTIVE_MODES = Object.freeze({
  kelemahan: { id: 'kelemahan', label: 'Latihan Kelemahan Saya', desc: 'Memprioritaskan kategori atau topik dengan akurasi/capaian terendah dari riwayat nyata.' },
  peningkatan_skor: { id: 'peningkatan_skor', label: 'Latihan Peningkatan Skor', desc: 'Menargetkan soal berbobot sedang hingga sulit pada area yang paling cepat meningkatkan skor total.' },
  kecepatan: { id: 'kecepatan', label: 'Latihan Kecepatan', desc: 'Paket singkat untuk melatih ketepatan di bawah batas waktu rata-rata per soal.' },
  sulit: { id: 'sulit', label: 'Latihan Soal Sulit', desc: 'Memilih soal tingkat kesulitan tinggi yang tersedia pada inventaris terpublikasi.' },
  belum_dikerjakan: { id: 'belum_dikerjakan', label: 'Latihan Belum Pernah Dikerjakan', desc: 'Memprioritaskan soal terpublikasi yang belum pernah muncul pada riwayat peserta.' },
  ulang: { id: 'ulang', label: 'Ulangi Kesalahan', desc: 'Mengulang soal yang pernah dijawab salah atau belum meraih bobot maksimal TKP.' },
  tantangan_harian: { id: 'tantangan_harian', label: 'Tantangan Harian', desc: 'Set campuran harian deterministik berbasis tanggal WIB.' },
});

function countByCategory(items) {
  const out = { TWK: 0, TIU: 0, TKP: 0 };
  for (const q of items) {
    if (q && out.hasOwnProperty(q.category)) out[q.category] += 1;
  }
  return out;
}

function isQuotaComplete(counts) {
  return counts.TWK >= FULL_SKD_QUOTA.TWK && counts.TIU >= FULL_SKD_QUOTA.TIU && counts.TKP >= FULL_SKD_QUOTA.TKP;
}

/**
 * Checks cross-package question overlap across all non-empty packages in the same series.
 */
function findCrossPackageOverlap(packages = []) {
  const seen = new Map(); // questionId -> packageId
  const overlaps = [];
  for (const pkg of packages) {
    const refs = Array.isArray(pkg.questionRefs) ? pkg.questionRefs : [];
    for (const ref of refs) {
      const qid = typeof ref === 'string' ? ref : ref.id;
      if (!qid) continue;
      if (seen.has(qid)) {
        overlaps.push({ questionId: qid, firstPackageId: seen.get(qid), duplicatePackageId: pkg.id });
      } else {
        seen.set(qid, pkg.id);
      }
    }
  }
  return overlaps;
}

/**
 * Builds the canonical 10-package manifest strictly avoiding repeated questions
 * across independent packages and NEVER fabricating or duplicating questions.
 */
function buildPackagesManifest(allCpnsQuestions = [], { nowIso = '2026-12-29T00:00:00.000Z' } = {}) {
  const byId = new Map();
  for (const q of Array.isArray(allCpnsQuestions) ? allCpnsQuestions : []) {
    if (q && q.id && (q.program || 'cpns') === 'cpns' && !byId.has(q.id)) {
      byId.set(q.id, q);
    }
  }
  const unique = Array.from(byId.values());
  const publishedPool = unique.filter((q) => isApprovedAndPublished(q));
  const p09Pool = unique.filter((q) => !isApprovedAndPublished(q) && /^P09-/i.test(q.id));
  const p094Pool = unique.filter((q) => !isApprovedAndPublished(q) && /^P094-/i.test(q.id));

  const usedIds = new Set();
  const takeExactQuota = (pool) => {
    const picked = [];
    const avail = { TWK: [], TIU: [], TKP: [] };
    for (const q of pool) {
      if (!usedIds.has(q.id) && avail[q.category]) avail[q.category].push(q);
    }
    const have = { TWK: avail.TWK.length, TIU: avail.TIU.length, TKP: avail.TKP.length };
    if (!isQuotaComplete(have)) {
      return { ok: false, picked: [], missing: {
        TWK: Math.max(0, FULL_SKD_QUOTA.TWK - have.TWK),
        TIU: Math.max(0, FULL_SKD_QUOTA.TIU - have.TIU),
        TKP: Math.max(0, FULL_SKD_QUOTA.TKP - have.TKP),
      }, available: have };
    }
    for (const cat of ['TWK', 'TIU', 'TKP']) {
      const slice = avail[cat].slice(0, FULL_SKD_QUOTA[cat]);
      for (const item of slice) {
        usedIds.add(item.id);
        picked.push(item);
      }
    }
    return { ok: true, picked, missing: { TWK: 0, TIU: 0, TKP: 0 }, available: FULL_SKD_QUOTA };
  };

  const toRefs = (items) =>
    items.map((q) => ({
      id: q.id,
      version: Number(q.version) || 1,
      category: q.category,
      reviewStatus: resolveAcademicReviewStatus(q),
    }));

  const makePkg = (bp, picked, { pubStatus, acadStatus, missing }) => {
    const counts = countByCategory(picked);
    const total = picked.length;
    return {
      id: bp.id,
      version: 1,
      series: 'SKD-2026-SERIES',
      blueprintId: 'SKD-2026-V1',
      title: bp.title,
      description: bp.description,
      difficultyProfile: bp.difficultyProfile,
      entitlement: bp.entitlement,
      durationMinutes: FULL_SKD_DURATION_MIN,
      blindDisabilityDurationMinutes: FULL_SKD_BLIND_DISABILITY_MIN,
      maxScore: FULL_SKD_MAX_SCORE,
      requiredQuota: { ...FULL_SKD_QUOTA, total: FULL_SKD_TOTAL },
      actualCounts: { ...counts, total },
      missingByCategory: missing || { TWK: 0, TIU: 0, TKP: 0 },
      questionRefs: toRefs(picked),
      publicationStatus: pubStatus, // 'published' | 'in_review' | 'draft_incomplete'
      academicApprovalStatus: acadStatus, // 'APPROVED_PUBLISHED' | 'NEEDS_ACADEMIC_REVIEW' | 'AWAITING_CONTENT'
      isComplete: total === FULL_SKD_TOTAL && isQuotaComplete(counts),
      isPlayableForLearners: pubStatus === 'published' && total === FULL_SKD_TOTAL && isQuotaComplete(counts),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  };

  const packages = [];
  // Slot 1: published pool only
  const s1 = takeExactQuota(publishedPool);
  packages.push(
    makePkg(PACKAGE_BLUEPRINTS[0], s1.picked, {
      pubStatus: s1.ok ? 'published' : 'draft_incomplete',
      acadStatus: s1.ok ? 'APPROVED_PUBLISHED' : 'AWAITING_CONTENT',
      missing: s1.missing,
    })
  );

  // Slot 2: Phase 09.3 review candidates (110)
  const s2 = takeExactQuota(p09Pool);
  packages.push(
    makePkg(PACKAGE_BLUEPRINTS[1], s2.picked, {
      pubStatus: s2.ok ? 'in_review' : 'draft_incomplete',
      acadStatus: s2.ok ? 'NEEDS_ACADEMIC_REVIEW' : 'AWAITING_CONTENT',
      missing: s2.missing,
    })
  );

  // Slots 3 & 4: Phase 09.4 review candidates (220 -> 2 complete independent SKD packages!)
  for (const idx of [2, 3]) {
    const s = takeExactQuota(p094Pool);
    packages.push(
      makePkg(PACKAGE_BLUEPRINTS[idx], s.picked, {
        pubStatus: s.ok ? 'in_review' : 'draft_incomplete',
        acadStatus: s.ok ? 'NEEDS_ACADEMIC_REVIEW' : 'AWAITING_CONTENT',
        missing: s.missing,
      })
    );
  }

  // Slots 5–10: Honest draft blueprints awaiting unique future batches
  for (let i = 4; i < PACKAGE_BLUEPRINTS.length; i++) {
    packages.push(
      makePkg(PACKAGE_BLUEPRINTS[i], [], {
        pubStatus: 'draft_incomplete',
        acadStatus: 'AWAITING_CONTENT',
        missing: { ...FULL_SKD_QUOTA },
      })
    );
  }

  const remainingPublished = publishedPool.filter((q) => !usedIds.has(q.id));
  const overlaps = findCrossPackageOverlap(packages);

  return {
    schemaVersion: 1,
    series: 'SKD-2026-SERIES',
    blueprintId: 'SKD-2026-V1',
    updatedAt: nowIso,
    summary: {
      totalBlueprintSlots: packages.length,
      completePublishedPackages: packages.filter((p) => p.publicationStatus === 'published' && p.isComplete).length,
      completeReviewPackages: packages.filter((p) => p.publicationStatus === 'in_review' && p.isComplete).length,
      incompleteDraftSlots: packages.filter((p) => p.publicationStatus === 'draft_incomplete').length,
      crossPackageOverlapCount: overlaps.length,
      unassignedPublishedReserve: {
        ...countByCategory(remainingPublished),
        total: remainingPublished.length,
      },
    },
    overlaps,
    packages,
  };
}

function loadPackagesManifest(allCpnsQuestions = []) {
  if (fs.existsSync(PACKAGES_MANIFEST_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(PACKAGES_MANIFEST_PATH, 'utf8'));
      if (parsed && Array.isArray(parsed.packages)) return parsed;
    } catch (_) {}
  }
  return buildPackagesManifest(allCpnsQuestions);
}

/**
 * Projects package catalog safely for learner UI — NEVER leaks questionRefs of drafts
 * or answer keys, and overlays learner's actual completion/favorite/score metadata.
 */
function buildLearnerPackageCatalog(manifest, { attempts = [], activeSessions = [], favorites = [], isPremium = false } = {}) {
  const favSet = new Set(Array.isArray(favorites) ? favorites.map(String) : []);
  const pkgs = (manifest && Array.isArray(manifest.packages) ? manifest.packages : []).map((pkg) => {
    const pkgAttempts = (attempts || []).filter((a) => a && (a.packageId === pkg.id || a.examId === pkg.id) && a.program === 'cpns');
    const sorted = pkgAttempts.slice().sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
    const lastAttempt = sorted[0] || null;
    const bestAttempt = sorted.reduce((best, cur) => (!best || (Number(cur.totalScore) || 0) > (Number(best.totalScore) || 0) ? cur : best), null);
    const activeSes = (activeSessions || []).find((s) => s && (s.packageId === pkg.id || s.examId === pkg.id) && s.status !== 'completed') || null;

    let completionStatus = 'belum_dikerjakan';
    if (activeSes) completionStatus = 'sedang_berlangsung';
    else if (lastAttempt) completionStatus = 'selesai';

    const locked = pkg.isPlayableForLearners && pkg.entitlement === 'premium' && !isPremium;
    const entitlementLabel = pkg.entitlement === 'free_preview_premium_full' ? 'Gratis 10 Soal / Premium 110' : 'Premium';

    return {
      id: pkg.id,
      version: pkg.version,
      title: pkg.title,
      description: pkg.description,
      difficultyProfile: pkg.difficultyProfile,
      questionCount: pkg.isComplete ? FULL_SKD_TOTAL : pkg.actualCounts.total,
      targetQuestionCount: FULL_SKD_TOTAL,
      durationMinutes: pkg.durationMinutes,
      blindDisabilityDurationMinutes: pkg.blindDisabilityDurationMinutes,
      maxScore: pkg.maxScore,
      publicationStatus: pkg.publicationStatus,
      academicApprovalStatus: pkg.academicApprovalStatus,
      isComplete: pkg.isComplete,
      isPlayableForLearners: pkg.isPlayableForLearners,
      missingByCategory: pkg.missingByCategory,
      entitlement: pkg.entitlement,
      entitlementLabel,
      locked,
      completionStatus,
      isFavorite: favSet.has(pkg.id),
      activeSessionId: activeSes ? activeSes.id : null,
      lastScore: lastAttempt ? { totalScore: Number(lastAttempt.totalScore) || 0, maxPossible: Number(lastAttempt.maxPossible) || FULL_SKD_MAX_SCORE, percentage: Number(lastAttempt.percentage) || 0, dayKey: lastAttempt.dayKey || '' } : null,
      bestScore: bestAttempt ? { totalScore: Number(bestAttempt.totalScore) || 0, maxPossible: Number(bestAttempt.maxPossible) || FULL_SKD_MAX_SCORE, percentage: Number(bestAttempt.percentage) || 0 } : null,
      attemptCount: pkgAttempts.length,
    };
  });

  return {
    series: manifest.series,
    blueprintId: manifest.blueprintId,
    summary: manifest.summary,
    packages: pkgs,
  };
}

/**
 * Exam Readiness Indicator (independent learning estimate — NOT a probability of passing).
 * Requires at least 2 comparable completed simulations (same program, >= 10 items).
 */
function computeExamReadinessIndicator(attempts = [], { program = 'cpns', personalTargetPct = 70 } = {}) {
  const comparable = (Array.isArray(attempts) ? attempts : [])
    .filter((a) => a && (a.program || 'cpns') === program && Number(a.maxPossible) > 0 && Number(a.totalQuestions) >= 10)
    .sort((a, b) => String(b.submittedAt || b.createdAt || '').localeCompare(String(a.submittedAt || a.createdAt || '')));

  if (comparable.length < 2) {
    return {
      sufficientData: false,
      sampleSize: comparable.length,
      minRequired: 2,
      level: 'belum_cukup_data',
      label: 'Data Belum Cukup',
      compositeScore: null,
      criteria: null,
      note: 'Selesaikan minimal 2 simulasi sebanding (masing-masing ≥ 10 soal) untuk melihat indikator kesiapan belajar.',
      disclaimer: 'Estimasi belajar independen berdasarkan riwayat latihan sendiri; bukan probabilitas kelulusan maupun jaminan hasil seleksi resmi.',
    };
  }

  const recent = comparable.slice(0, 5);
  const avgPct = recent.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / recent.length;

  // Completion rate across recent comparable simulations
  const completionRates = recent.map((a) => {
    const total = Number(a.totalQuestions) || 0;
    const ans = Number(a.answeredCount) || total;
    return total > 0 ? Math.min(100, (ans / total) * 100) : 0;
  });
  const avgCompletion = completionRates.reduce((s, v) => s + v, 0) / completionRates.length;

  // Category consistency (100 - spread between highest & lowest category %)
  let consistencySum = 0;
  let consistencyCount = 0;
  for (const a of recent) {
    const cats = Array.isArray(a.categories) ? a.categories : [];
    if (cats.length >= 2) {
      const pcts = cats.map((c) => Number(c.pct) || 0);
      const spread = Math.max(...pcts) - Math.min(...pcts);
      consistencySum += Math.max(0, 100 - spread);
      consistencyCount += 1;
    }
  }
  const consistencyScore = consistencyCount > 0 ? consistencySum / consistencyCount : avgPct;

  // Target alignment (ratio vs personal target %)
  const safeTarget = Math.max(40, Math.min(95, Number(personalTargetPct) || 70));
  const targetAlignment = Math.min(100, (avgPct / safeTarget) * 100);

  // Time management (100 if avgDuration <= 60s/soal, scales gently down)
  let timeSum = 0;
  let timeCount = 0;
  for (const a of recent) {
    const dur = Number(a.durationSec) || 0;
    const total = Number(a.totalQuestions) || 0;
    if (dur > 0 && total > 0) {
      const secPerQ = dur / total;
      const paceScore = secPerQ <= 55 ? 100 : Math.max(40, 100 - (secPerQ - 55) * 1.2);
      timeSum += paceScore;
      timeCount += 1;
    }
  }
  const timeScore = timeCount > 0 ? timeSum / timeCount : 70;

  // Transparent weighted composite (0–100)
  const composite = Math.round(
    avgPct * 0.4 +
    consistencyScore * 0.2 +
    avgCompletion * 0.15 +
    targetAlignment * 0.15 +
    timeScore * 0.1
  );

  let level = 'perlu_latihan';
  let label = 'Perlu Lebih Banyak Latihan';
  if (composite >= 82) {
    level = 'performa_kuat';
    label = 'Performa Kuat';
  } else if (composite >= 70) {
    level = 'cukup_konsisten';
    label = 'Cukup Konsisten';
  } else if (composite >= 55) {
    level = 'mulai_berkembang';
    label = 'Mulai Berkembang';
  }

  return {
    sufficientData: true,
    sampleSize: recent.length,
    minRequired: 2,
    level,
    label,
    compositeScore: composite,
    personalTargetPct: safeTarget,
    criteria: {
      recentScoreAvg: { value: Math.round(avgPct), weightPct: 40 },
      categoryConsistency: { value: Math.round(consistencyScore), weightPct: 20 },
      completionRate: { value: Math.round(avgCompletion), weightPct: 15 },
      targetAlignment: { value: Math.round(targetAlignment), weightPct: 15 },
      timeManagement: { value: Math.round(timeScore), weightPct: 10 },
    },
    timeDataAvailable: timeCount > 0,
    note: `Dihitung dari ${recent.length} simulasi sebanding terbaru menggunakan bobot transparan 40/20/15/15/10.`,
    disclaimer: 'Estimasi belajar independen berdasarkan riwayat latihan sendiri; bukan probabilitas kelulusan maupun jaminan hasil seleksi resmi.',
  };
}

/**
 * Deterministic Adaptive Practice Selector (ZERO AI).
 */
function selectAdaptivePractice(allQuestions = [], options = {}) {
  const {
    mode = 'tantangan_harian',
    program = 'cpns',
    count = 10,
    isPremium = false,
    seed = null,
    topicAccuracy = {}, // { TWK: 60, TIU: 45, TKP: 78 }
    seenIds = [],
    wrongIds = [],
    dayKey = new Date().toISOString().slice(0, 10),
  } = options;

  const published = (Array.isArray(allQuestions) ? allQuestions : []).filter(
    (q) => q && (q.program || 'cpns') === program && isApprovedAndPublished(q)
  );
  const maxAllowed = program === 'cpns' && !isPremium ? Math.min(count, CPNS_PLANS.FREE.uniqueQuestionLimit) : Math.max(1, Number(count) || 10);
  const seenSet = new Set(Array.isArray(seenIds) ? seenIds.map(String) : []);
  const wrongSet = new Set(Array.isArray(wrongIds) ? wrongIds.map(String) : []);
  const effectiveSeed = seed || `adaptive:${mode}:${dayKey}`;

  let candidates = published.slice();
  let reason = '';
  let insufficientData = false;

  if (mode === 'kelemahan') {
    const entries = Object.entries(topicAccuracy || {}).filter(([, v]) => Number.isFinite(Number(v)));
    if (!entries.length) {
      insufficientData = true;
      reason = 'Belum ada data akurasi topik yang cukup — menampilkan campuran seimbang untuk pemetaan awal.';
    } else {
      entries.sort((a, b) => Number(a[1]) - Number(b[1]));
      const weakestCat = entries[0][0];
      candidates = published.filter((q) => q.category === weakestCat);
      reason = `Memprioritaskan kategori ${weakestCat} (capaian tercatat ${Math.round(Number(entries[0][1]))}%).`;
    }
  } else if (mode === 'peningkatan_skor') {
    const mediumHard = published.filter((q) => q.difficulty === 'sedang' || q.difficulty === 'sulit');
    candidates = mediumHard.length >= maxAllowed ? mediumHard : published;
    reason = 'Fokus pada soal tingkat sedang–sulit untuk mendorong kenaikan skor secara terukur.';
  } else if (mode === 'kecepatan') {
    const quick = published.filter((q) => Number(q.estimatedSeconds || 45) <= 50);
    candidates = quick.length >= Math.min(5, maxAllowed) ? quick : published;
    reason = 'Memilih soal berdurasi singkat guna melatih pengambilan keputusan di bawah tekanan waktu.';
  } else if (mode === 'sulit') {
    const hard = published.filter((q) => q.difficulty === 'sulit');
    candidates = hard;
    if (hard.length < maxAllowed) {
      reason = `Hanya tersedia ${hard.length} soal sulit terpublikasi — tidak menambahkan duplikat diam-diam.`;
    } else {
      reason = 'Memilih khusus soal tingkat kesulitan sulit dari inventaris terpublikasi.';
    }
  } else if (mode === 'belum_dikerjakan') {
    candidates = published.filter((q) => !seenSet.has(String(q.id)));
    reason = seenSet.size
      ? `Menyaring ${candidates.length} soal terpublikasi yang belum pernah dikerjakan.`
      : 'Belum ada riwayat paparan soal — seluruh soal terpublikasi termasuk baru.';
  } else if (mode === 'ulang') {
    candidates = published.filter((q) => wrongSet.has(String(q.id)));
    if (!candidates.length) {
      insufficientData = true;
      reason = 'Belum ada soal salah atau belum optimal yang perlu diulang saat ini.';
    } else {
      reason = `Mengambil ${candidates.length} soal dari riwayat kesalahan untuk penguatan terarah.`;
    }
  } else {
    reason = `Tantangan Harian deterministik (${dayKey}) berbasis campuran kategori terpublikasi.`;
  }

  const sel = selectQuestions(candidates, {
    program,
    count: maxAllowed,
    isPremium,
    seed: effectiveSeed,
    shuffle: true,
    excludeIds: mode === 'ulang' ? [] : Array.from(seenSet),
    stripKeys: true,
  });

  return {
    mode: ADAPTIVE_MODES[mode] ? mode : 'tantangan_harian',
    modeMeta: ADAPTIVE_MODES[mode] || ADAPTIVE_MODES.tantangan_harian,
    reason,
    insufficientData,
    seed: sel.seed,
    requested: maxAllowed,
    selectedCount: sel.selectedCount,
    availableMatching: candidates.length,
    insufficientInventory: sel.insufficientInventory,
    shortfall: sel.shortfall,
    items: sel.items.map((it) => stripKeySafe(it)),
  };
}

/**
 * Aggregated Admin Question Quality Analytics (NO participant identities exposed!).
 * Separates weighted TKP metrics from binary TWK/TIU metrics and enforces min sample >= 5.
 */
function computeAdminQuestionAnalytics(allQuestions = [], { answerEvents = [], reports = [], minSample = 5 } = {}) {
  const safeMin = Math.max(1, Number(minSample) || 5);
  const byId = new Map();
  for (const q of Array.isArray(allQuestions) ? allQuestions : []) {
    if (q && q.id) byId.set(q.id, q);
  }

  const reportCount = new Map();
  for (const r of Array.isArray(reports) ? reports : []) {
    if (!r || !r.questionId) continue;
    reportCount.set(r.questionId, (reportCount.get(r.questionId) || 0) + 1);
  }

  const statsMap = new Map();
  for (const ev of Array.isArray(answerEvents) ? answerEvents : []) {
    if (!ev || !ev.questionId) continue;
    const q = byId.get(ev.questionId);
    if (!q) continue;
    if (!statsMap.has(q.id)) {
      statsMap.set(q.id, {
        questionId: q.id,
        category: q.category,
        isWeighted: q.category === 'TKP',
        exposures: 0,
        optionCounts: {},
        correctCount: 0,
        weightSum: 0,
        maxWeightCount: 0,
        totalTimeSec: 0,
        timedCount: 0,
      });
    }
    const st = statsMap.get(q.id);
    st.exposures += 1;
    const idxKey = String(ev.selectedIndex ?? 'unanswered');
    st.optionCounts[idxKey] = (st.optionCounts[idxKey] || 0) + 1;
    const w = Number(ev.score) || 0;
    if (st.isWeighted) {
      st.weightSum += w;
      if (w === 5) st.maxWeightCount += 1;
    } else if (w === 5 || ev.isCorrect === true) {
      st.correctCount += 1;
    }
    if (Number.isFinite(Number(ev.timeSec)) && Number(ev.timeSec) > 0) {
      st.totalTimeSec += Number(ev.timeSec);
      st.timedCount += 1;
    }
  }

  const items = [];
  for (const st of statsMap.values()) {
    const meetsMinSample = st.exposures >= safeMin;
    const avgTimeSec = st.timedCount > 0 ? Math.round(st.totalTimeSec / st.timedCount) : null;
    const correctPct = !st.isWeighted && meetsMinSample ? Math.round((st.correctCount / st.exposures) * 100) : null;
    const avgWeight = st.isWeighted && meetsMinSample ? Number((st.weightSum / st.exposures).toFixed(2)) : null;
    const maxWeightPct = st.isWeighted && meetsMinSample ? Math.round((st.maxWeightCount / st.exposures) * 100) : null;
    const reportedIssues = reportCount.get(st.questionId) || 0;

    // Heuristic flags ONLY when min sample met (never auto-deletes!)
    const flags = [];
    if (meetsMinSample && !st.isWeighted && correctPct < 30) flags.push('frequently_misunderstood');
    if (meetsMinSample && !st.isWeighted && correctPct >= 30 && correctPct <= 50) {
      const topShare = Math.max(...Object.values(st.optionCounts)) / st.exposures;
      if (topShare < 0.45) flags.push('potentially_ambiguous');
    }
    if (reportedIssues > 0) flags.push('has_issue_report');

    items.push({
      questionId: st.questionId,
      category: st.category,
      isWeighted: st.isWeighted,
      exposures: st.exposures,
      meetsMinSample,
      answerDistribution: st.optionCounts,
      correctPct,
      avgWeight,
      maxWeightPct,
      avgTimeSec,
      reportedIssues,
      flags,
      requiresManualReview: flags.length > 0,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    minSample: safeMin,
    totalTrackedQuestions: items.length,
    totalIssueReports: Array.isArray(reports) ? reports.length : 0,
    reviewQueueCount: allQuestions.filter((q) => !isApprovedAndPublished(q)).length,
    binaryMetricsCount: items.filter((i) => !i.isWeighted).length,
    weightedTkpMetricsCount: items.filter((i) => i.isWeighted).length,
    flaggedForManualReview: items.filter((i) => i.requiresManualReview),
    items,
    privacyNote: 'Agregasi statistik tanpa identitas peserta individu. Tidak ada penghapusan soal otomatis.',
  };
}

module.exports = {
  PACKAGES_MANIFEST_PATH,
  FULL_SKD_QUOTA,
  FULL_SKD_TOTAL,
  FULL_SKD_MAX_SCORE,
  FULL_SKD_DURATION_MIN,
  FULL_SKD_BLIND_DISABILITY_MIN,
  PACKAGE_BLUEPRINTS,
  ADAPTIVE_MODES,
  findCrossPackageOverlap,
  buildPackagesManifest,
  loadPackagesManifest,
  buildLearnerPackageCatalog,
  computeExamReadinessIndicator,
  selectAdaptivePractice,
  computeAdminQuestionAnalytics,
};
