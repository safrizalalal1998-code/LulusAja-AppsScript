'use strict';

// Phase 04 & 06 — Deterministic Learning Analytics, Smart Recommendation,
// Topic Mastery, Adaptive Selection, and Spaced-Review Queue
// (H+1 / H+3 / H+7 / H+14 in Asia/Jakarta WIB).

const WIB_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const REVIEW_INTERVALS_DAYS = Object.freeze([1, 3, 7, 14]);

function formatWibDateKey(tsMs = Date.now()) {
  const d = new Date(Number(tsMs) + WIB_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfWibDayMs(tsMs = Date.now()) {
  const d = new Date(Number(tsMs) + WIB_OFFSET_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - WIB_OFFSET_MS;
}

/**
 * Deterministic spaced-review scheduler (H+1, H+3, H+7, H+14 in Asia/Jakarta).
 * - Repeated mistake resets interval cycle back to stage 0 (H+1).
 * - Correct answer advances stage 0 -> 1 -> 2 -> 3 -> mastered (completed).
 * - Preserves duplicate safety by keying on `${program}_${questionId}`.
 */
function computeNextReviewState(existing, { program, questionId, category, isCorrect, nowMs = Date.now() }) {
  const safeProg = ['cpns', 'pppk', 'school'].includes(program) ? program : 'cpns';
  const safeCat = String(category || 'Umum').trim().slice(0, 32) || 'Umum';
  const safeQid = String(questionId || '').trim().slice(0, 96);
  const prevStage = existing && Number.isInteger(existing.stage) ? existing.stage : -1;
  const prevReviews = existing && Number.isInteger(existing.reviewCount) ? existing.reviewCount : 0;
  const prevMistakes = existing && Number.isInteger(existing.mistakeCount) ? existing.mistakeCount : 0;

  let stage;
  let intervalDays;
  let status;
  let mistakeCount = prevMistakes;

  if (!isCorrect) {
    // Restart cycle on any mistake so the learner revisits the concept tomorrow (H+1).
    stage = 0;
    intervalDays = REVIEW_INTERVALS_DAYS[0];
    status = 'due';
    mistakeCount += 1;
  } else if (prevStage >= REVIEW_INTERVALS_DAYS.length - 1) {
    stage = REVIEW_INTERVALS_DAYS.length;
    intervalDays = 0;
    status = 'mastered';
  } else {
    stage = Math.max(0, prevStage + 1);
    intervalDays = REVIEW_INTERVALS_DAYS[stage];
    status = 'scheduled';
  }

  const dueAt =
    status === 'mastered'
      ? null
      : startOfWibDayMs(nowMs) + intervalDays * DAY_MS;

  return {
    program: safeProg,
    questionId: safeQid,
    category: safeCat,
    stage,
    intervalDays,
    status,
    dueAt,
    dueDateKey: dueAt ? formatWibDateKey(dueAt) : '',
    reviewCount: prevReviews + 1,
    mistakeCount,
    lastResult: isCorrect ? 'correct' : 'mistake',
    lastReviewedAt: new Date(nowMs).toISOString(),
  };
}

function getDueReviewItems(items = [], nowMs = Date.now()) {
  const todayEndMs = startOfWibDayMs(nowMs) + DAY_MS - 1;
  const seen = new Set();
  const due = [];

  for (const raw of items) {
    if (!raw || raw.status === 'mastered') continue;
    const key = `${raw.program || 'cpns'}_${raw.questionId || ''}`;
    if (!raw.questionId || seen.has(key)) continue;
    seen.add(key);

    const dueAtMs = Number(raw.dueAt) || 0;
    if (dueAtMs <= todayEndMs) {
      due.push({
        program: raw.program || 'cpns',
        questionId: raw.questionId,
        category: raw.category || 'Umum',
        stage: Number.isInteger(raw.stage) ? raw.stage : 0,
        intervalDays: Number(raw.intervalDays) || 1,
        dueDateKey: raw.dueDateKey || formatWibDateKey(dueAtMs || nowMs),
        mistakeCount: Number(raw.mistakeCount) || 0,
      });
    }
  }

  due.sort((a, b) => (a.dueDateKey || '').localeCompare(b.dueDateKey || '') || b.mistakeCount - a.mistakeCount);
  return due;
}

function analyzeProgress({ program = 'cpns', attempts = [], reviewItems = [], dailyLogs = [], nowMs = Date.now() }) {
  const safeProg = ['cpns', 'pppk', 'school'].includes(program) ? program : 'cpns';
  const relevant = (attempts || []).filter((a) => !a.program || a.program === safeProg);
  const categoryStats = {};
  let totalAnswered = 0;
  let totalCorrect = 0;
  let completedExams = 0;

  for (const a of relevant) {
    if (a.finished) completedExams += 1;
    if (Array.isArray(a.answers)) {
      for (const ans of a.answers) {
        if (!ans) continue;
        const cat = String(ans.category || 'Umum').trim() || 'Umum';
        if (!categoryStats[cat]) {
          categoryStats[cat] = { category: cat, answered: 0, correct: 0, accuracy: 0 };
        }
        categoryStats[cat].answered += 1;
        totalAnswered += 1;
        if (ans.correct) {
          categoryStats[cat].correct += 1;
          totalCorrect += 1;
        }
      }
    }
  }

  const breakdown = Object.values(categoryStats).map((c) => ({
    ...c,
    accuracy: c.answered > 0 ? Math.round((c.correct / c.answered) * 100) : 0,
  }));
  breakdown.sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered);

  const dueReviews = getDueReviewItems(
    (reviewItems || []).filter((r) => !r.program || r.program === safeProg),
    nowMs
  );

  // Streak calculation in Asia/Jakarta WIB using unique dayKeys with activity
  const activeDayKeys = new Set();
  for (const log of dailyLogs || []) {
    if (log && log.dayKey && (log.completed || (Array.isArray(log.answers) && log.answers.length > 0))) {
      activeDayKeys.add(String(log.dayKey));
    }
  }
  for (const a of relevant) {
    if (a && a.updatedAt) {
      const ms = Date.parse(String(a.updatedAt));
      if (Number.isFinite(ms)) activeDayKeys.add(formatWibDateKey(ms));
    }
  }
  let streakDays = 0;
  const todayStart = startOfWibDayMs(nowMs);
  for (let i = 0; i < 365; i++) {
    const key = formatWibDateKey(todayStart - i * DAY_MS);
    if (activeDayKeys.has(key)) {
      streakDays += 1;
    } else if (i === 0) {
      // Allow checking yesterday so streak isn't prematurely zeroed early in the morning.
      continue;
    } else {
      break;
    }
  }

  const hasEnoughData = totalAnswered >= 3;
  const weakest = hasEnoughData && breakdown.length > 0 ? breakdown[0] : null;
  const strongest = hasEnoughData && breakdown.length > 1 ? breakdown[breakdown.length - 1] : null;

  let recommendation;
  if (dueReviews.length > 0) {
    const firstDue = dueReviews[0];
    recommendation = {
      type: 'review_due',
      category: firstDue.category,
      message: `Ada ${dueReviews.length} soal di antrean ulasan terjadwal hari ini (prioritas: ${firstDue.category}). Ulangi terlebih dahulu agar ingatan makin kuat.`,
      actionLabel: 'Mulai Ulasan Hari Ini',
    };
  } else if (!hasEnoughData) {
    recommendation = {
      type: 'get_started',
      category: '',
      message:
        totalAnswered === 0
          ? 'Selamat datang di LulusAja! Mari mulai dengan latihan pertamamu.'
          : `Kamu baru menjawab ${totalAnswered} soal. Selesaikan minimal 3 soal agar analisis kelemahan dapat dihitung secara akurat.`,
      actionLabel: 'Mulai Latihan Pertama',
    };
  } else {
    recommendation = {
      type: 'weakness_focus',
      category: weakest.category,
      message: `Kemajuan yang bagus! Saat ini akurasi terendahmu ada di topik ${weakest.category} (${weakest.accuracy}%). Coba fokus pada sesi latihan ${weakest.category} berikutnya.`,
      actionLabel: `Latih ${weakest.category}`,
    };
  }

  const topicMastery = computeTopicMastery(relevant, reviewItems, safeProg);
  const repeatedMistakes = detectRepeatedMistakes(reviewItems, safeProg, 2);

  return {
    program: safeProg,
    insufficientData: !hasEnoughData,
    totalAnswered,
    totalCorrect,
    overallAccuracy: totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null,
    completedExams,
    streakDays,
    weakestCategory: weakest ? weakest.category : null,
    strongestCategory: strongest ? strongest.category : null,
    categoryBreakdown: breakdown,
    topicMastery,
    repeatedMistakes,
    dueReviewCount: dueReviews.length,
    dueReviews: dueReviews.slice(0, 10),
    recommendation,
    badges: computeBadges({ totalAnswered, completedExams, streakDays }),
  };
}

function computeTopicMastery(attempts = [], reviewItems = [], program = 'cpns') {
  const safeProg = ['cpns', 'pppk', 'school'].includes(program) ? program : 'cpns';
  const buckets = {};
  for (const a of attempts || []) {
    if (a && a.program && a.program !== safeProg) continue;
    for (const ans of Array.isArray(a?.answers) ? a.answers : []) {
      if (!ans) continue;
      const cat = String(ans.category || 'Umum').trim() || 'Umum';
      const sub = String(ans.subcategory || cat).trim() || cat;
      const key = `${cat}::${sub}`;
      if (!buckets[key]) {
        buckets[key] = { category: cat, subcategory: sub, answered: 0, correct: 0, mistakeCount: 0 };
      }
      buckets[key].answered += 1;
      if (ans.correct) buckets[key].correct += 1;
      else buckets[key].mistakeCount += 1;
    }
  }
  for (const r of reviewItems || []) {
    if (!r || (r.program && r.program !== safeProg)) continue;
    const cat = String(r.category || 'Umum').trim() || 'Umum';
    const sub = String(r.subcategory || cat).trim() || cat;
    const key = `${cat}::${sub}`;
    if (!buckets[key]) {
      buckets[key] = { category: cat, subcategory: sub, answered: 0, correct: 0, mistakeCount: 0 };
    }
    buckets[key].mistakeCount = Math.max(buckets[key].mistakeCount, Number(r.mistakeCount) || 0);
  }
  return Object.values(buckets)
    .map((b) => {
      const accuracy = b.answered > 0 ? Math.round((b.correct / b.answered) * 100) : 0;
      let masteryLevel = 'belum_ada';
      if (b.answered > 0) {
        masteryLevel = accuracy >= 80 ? 'kuat' : accuracy >= 55 ? 'berkembang' : 'lemah';
      }
      return { ...b, accuracy, masteryLevel };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.mistakeCount - a.mistakeCount);
}

function detectRepeatedMistakes(reviewItems = [], program = 'cpns', minMistakes = 2) {
  const safeProg = ['cpns', 'pppk', 'school'].includes(program) ? program : 'cpns';
  return (reviewItems || [])
    .filter((r) => r && (!r.program || r.program === safeProg) && (Number(r.mistakeCount) || 0) >= minMistakes)
    .map((r) => ({
      questionId: r.questionId,
      category: r.category || 'Umum',
      subcategory: r.subcategory || '',
      mistakeCount: Number(r.mistakeCount) || 0,
      dueDateKey: r.dueDateKey || '',
      status: r.status || 'due',
    }))
    .sort((a, b) => b.mistakeCount - a.mistakeCount);
}

/**
 * Deterministic adaptive question selector (zero AI calls).
 * Priority: due reviews -> repeated mistakes -> weakest category -> remaining unseen pool.
 */
function selectAdaptiveQuestions(pool = [], analysis = {}, { count = 10, maxFree = 10, isPremium = true, category = '' } = {}) {
  const filteredPool = (pool || []).filter((q) => !category || q.category === category);
  const effectivePool = !isPremium ? filteredPool.slice(0, maxFree) : filteredPool;
  const target = Math.max(1, Math.min(Number(count) || 10, effectivePool.length));

  const dueIds = new Set((analysis?.dueReviews || []).map((d) => d.questionId));
  const repeatedIds = new Set((analysis?.repeatedMistakes || []).map((m) => m.questionId));
  const weakestCat = analysis?.weakestCategory || '';

  const scored = effectivePool.map((q, idx) => {
    let priority = 0;
    if (dueIds.has(q.id)) priority += 100;
    if (repeatedIds.has(q.id)) priority += 60;
    if (weakestCat && q.category === weakestCat) priority += 30;
    if (q.collection === 'cpns-2026') priority += 10;
    return { q, priority, idx };
  });

  scored.sort((a, b) => b.priority - a.priority || a.idx - b.idx);
  return scored.slice(0, target).map((x) => x.q);
}

function computeBadges({ totalAnswered, completedExams, streakDays }) {
  const badges = [];
  if (totalAnswered >= 1) badges.push({ id: 'first_step', label: 'Langkah Pertama' });
  if (totalAnswered >= 10) badges.push({ id: 'ten_questions', label: '10 Soal Selesai' });
  if (completedExams >= 1) badges.push({ id: 'first_tryout', label: 'Tryout Pertama' });
  if (streakDays >= 3) badges.push({ id: 'streak_3', label: 'Konsisten 3 Hari' });
  if (streakDays >= 7) badges.push({ id: 'streak_7', label: 'Konsisten 7 Hari' });
  return badges;
}

function buildLearningReport(analysis) {
  if (!analysis || analysis.insufficientData) {
    return {
      insufficientData: true,
      summary: 'Data belum mencukupi untuk membuat laporan lengkap. Selesaikan minimal 3 soal latihan terlebih dahulu.',
      accuracy: analysis ? analysis.overallAccuracy : null,
      categories: [],
    };
  }
  return {
    insufficientData: false,
    summary: `Akurasi keseluruhan ${analysis.overallAccuracy}% dari ${analysis.totalAnswered} soal. Topik prioritas: ${analysis.weakestCategory || '—'}.`,
    accuracy: analysis.overallAccuracy,
    categories: analysis.categoryBreakdown,
  };
}

function getProgramWorkspaceMeta(program = 'cpns', programCode = '') {
  if (program === 'pppk') {
    const fieldLabel = { guru: 'Guru', teknis: 'Teknis', kesehatan: 'Kesehatan' }[programCode] || 'Umum';
    return {
      program: 'pppk',
      title: `Dashboard PPPK · ${fieldLabel}`,
      subtitle: 'Fokus pada kompetensi teknis, manajerial, sosial kultural, dan wawancara.',
      topics: ['Kompetensi Teknis', 'Manajerial', 'Sosial Kultural', 'Wawancara'],
      modes: [
        { id: 'learn', title: 'Mode Belajar', desc: 'Pelajari ringkasan kompetensi dan contoh soal beserta penjelasan 6 bagian.', href: '/pppk?mode=belajar' },
        { id: 'practice', title: 'Mode Latihan', desc: 'Latihan terarah per kompetensi dengan umpan balik dan jadwal ulasan.', href: '/pppk?mode=latihan' },
        { id: 'exam', title: 'Mode Ujian (CAT)', desc: 'Simulasi seleksi PPPK berbasis waktu dengan hitung mundur otomatis.', href: '/pppk?mode=cat' },
      ],
    };
  }
  if (program === 'school') {
    const m = /^(sd|smp|sma|smk)-(\d{1,2})$/.exec(String(programCode || ''));
    const gradeLabel = m ? `${m[1].toUpperCase()} Kelas ${m[2]}` : 'SD / SMP / SMA / SMK';
    return {
      program: 'school',
      title: `Dashboard Sekolah · ${gradeLabel}`,
      subtitle: 'Belajar bertahap sesuai jenjang, kelas, dan mata pelajaran.',
      topics: ['Matematika', 'Bahasa Indonesia', 'Bahasa Inggris', 'IPA / IPS'],
      modes: [
        { id: 'learn', title: 'Mode Belajar', desc: 'Pelajari modul ringkas, contoh soal, dan konsep dasar sesuai kelasmu.', href: '/sekolah?tab=learn' },
        { id: 'practice', title: 'Mode Latihan & Gim', desc: 'Latihan 7 format soal, generator matematika otomatis, dan 10 mini-game edukatif.', href: '/sekolah?tab=practice' },
        { id: 'exam', title: 'Rapor Belajar', desc: 'Unduh Rapor Belajar LulusAja (A4 PDF) dan pantau perkembanganmu.', href: '/sekolah?tab=results' },
      ],
    };
  }
  return {
    program: 'cpns',
    title: 'Dashboard CPNS (SKD)',
    subtitle: 'Persiapkan TWK, TIU, dan TKP dengan simulasi CAT serta analisis kelemahan.',
    topics: ['TWK', 'TIU', 'TKP'],
    modes: [
      { id: 'learn', title: 'Mode Belajar', desc: 'Baca konsep inti dan contoh soal disertai pembahasan bertingkat (Singkat, Lengkap, Pemula).', href: '/latihan?mode=belajar' },
      { id: 'practice', title: 'Mode Latihan', desc: 'Uji pemahaman per koleksi (2024–2027) & kategori TWK, TIU, TKP lengkap dengan figural SVG.', href: '/latihan?mode=latihan' },
      { id: 'exam', title: 'Mode Adaptif & Ujian', desc: 'Latihan adaptif berbasis kelemahan & riwayat nilai SKD lengkap di Pusat Hasil.', href: '/latihan?mode=adaptif' },
    ],
  };
}

module.exports = {
  WIB_OFFSET_MS,
  REVIEW_INTERVALS_DAYS,
  formatWibDateKey,
  startOfWibDayMs,
  computeNextReviewState,
  getDueReviewItems,
  analyzeProgress,
  computeTopicMastery,
  detectRepeatedMistakes,
  selectAdaptiveQuestions,
  buildLearningReport,
  getProgramWorkspaceMeta,
};
