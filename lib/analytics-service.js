'use strict';

// Phase 08.4 — Advanced Deterministic Learning Analytics,
// Deduplicated Mistake Notebook (H+1/H+3/H+7/H+14/H+30),
// and Configurable 7/14/30-Day Personal Learning Plans.
// ZERO runtime AI calls. Preserves program isolation and historical scoring.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sanitizeText } = require('./admin-service');
const { formatWibDateKey, startOfWibDayMs } = require('./learning-engine');
const { normalizeProgram, PROGRAM_META } = require('./navigation-config');
const { SCORING_CONFIGS, formatDurationLabel } = require('./results-service');

const DEFAULT_RUNTIME_DIR = path.join(__dirname, '..', 'data', 'workspace');
const DAY_MS = 24 * 3600 * 1000;
const WIB_OFFSET_MS = 7 * 3600 * 1000;

const REVIEW_STATUSES = Object.freeze({
  belum_dipelajari: { id: 'belum_dipelajari', label: 'Belum Dipelajari', nextInterval: 'H+1', offsetDays: 1 },
  perlu_diulang: { id: 'perlu_diulang', label: 'Perlu Diulang', nextInterval: 'H+1', offsetDays: 1 },
  sudah_dipahami: { id: 'sudah_dipahami', label: 'Sudah Dipahami', nextInterval: 'H+7', offsetDays: 7 },
  dikuasai: { id: 'dikuasai', label: 'Dikuasai', nextInterval: 'H+30', offsetDays: 30 },
});

const SPACED_INTERVALS = Object.freeze([
  { label: 'H+1', days: 1 },
  { label: 'H+3', days: 3 },
  { label: 'H+7', days: 7 },
  { label: 'H+14', days: 14 },
  { label: 'H+30', days: 30 },
]);

const EXAM_TYPES_SET = new Set(['simulasi', 'cat', 'mini', 'diagnostik', 'tryout-mandiri', 'kategori', 'exam']);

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

function safeOwnerKey(raw) {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 128);
}

function isWeightedCategory(program, category) {
  const cat = String(category || '');
  if (program === 'cpns') return cat === 'TKP';
  if (program === 'pppk') return ['Manajerial', 'Sosial Kultural', 'Wawancara'].includes(cat);
  return false;
}

function isExamAttempt(attempt) {
  if (!attempt) return false;
  if (String(attempt.mode || '').toLowerCase() === 'exam') return true;
  if (EXAM_TYPES_SET.has(String(attempt.examType || '').toLowerCase())) return true;
  return false;
}

function addWibDays(baseMs, days) {
  return formatWibDateKey(startOfWibDayMs(baseMs) + days * DAY_MS);
}

function computeSpacedReview(status, prevStage = 0, baseMs = Date.now()) {
  const safeStatus = REVIEW_STATUSES[status] ? status : 'belum_dipelajari';
  let stage = Number.isInteger(Number(prevStage)) ? Number(prevStage) : 0;
  if (safeStatus === 'belum_dipelajari' || safeStatus === 'perlu_diulang') {
    stage = 0;
  } else if (safeStatus === 'sudah_dipahami') {
    stage = Math.min(3, Math.max(1, stage + 1));
  } else if (safeStatus === 'dikuasai') {
    stage = 4;
  }
  const slot = SPACED_INTERVALS[stage] || SPACED_INTERVALS[0];
  return {
    status: safeStatus,
    statusLabel: REVIEW_STATUSES[safeStatus].label,
    stage,
    intervalLabel: slot.label,
    intervalDays: slot.days,
    nextReviewDate: addWibDays(baseMs, slot.days),
  };
}

function filterByRange(attempts, range = 'all', nowMs = Date.now()) {
  const r = String(range || 'all').toLowerCase();
  if (r === 'all' || r === 'semua') return attempts.slice();
  const days = r === '7d' ? 7 : r === '30d' ? 30 : r === '90d' ? 90 : 0;
  if (!days) return attempts.slice();
  const startMs = startOfWibDayMs(nowMs) - (days - 1) * DAY_MS;
  return attempts.filter((a) => Date.parse(a.submittedAt || a.createdAt || '') >= startMs);
}

function computeStreakWib(attempts, nowMs = Date.now()) {
  const days = new Set((attempts || []).map((a) => a.dayKey).filter(Boolean));
  if (!days.size) return 0;
  const todayMs = startOfWibDayMs(nowMs);
  const todayKey = formatWibDateKey(todayMs);
  const yestKey = formatWibDateKey(todayMs - DAY_MS);
  if (!days.has(todayKey) && !days.has(yestKey)) return 0;
  let cursor = days.has(todayKey) ? todayMs : todayMs - DAY_MS;
  let streak = 0;
  while (days.has(formatWibDateKey(cursor)) && streak < 365) {
    streak += 1;
    cursor -= DAY_MS;
  }
  return streak;
}

function createStudyPlanDays({
  program = 'cpns',
  durationDays = 7,
  dailyMinutes = 30,
  weakTopics = [],
  dueReviewCount = 0,
  isPremium = false,
} = {}) {
  const prog = normalizeProgram(program);
  const dur = [7, 14, 30].includes(Number(durationDays)) ? Number(durationDays) : 7;
  const mins = Math.max(10, Math.min(180, Number(dailyMinutes) || 30));
  const defaultFocus =
    prog === 'pppk'
      ? ['Kompetensi Teknis', 'Manajerial', 'Sosial Kultural', 'Wawancara']
      : prog === 'school'
      ? ['Matematika', 'Bahasa Indonesia', 'IPA / Penalaran', 'Evaluasi Bab']
      : ['TWK', 'TIU', 'TKP', 'Campuran SKD'];

  const focusPool = [...weakTopics.filter(Boolean), ...defaultFocus].slice(0, 4);
  const maxDailyQty = !isPremium && prog === 'cpns' ? 10 : mins >= 45 ? 20 : mins >= 30 ? 15 : 10;

  const days = [];
  for (let i = 1; i <= dur; i++) {
    const isWeeklyReview = i % 7 === 0;
    const isSpacedReview = i % 3 === 0 && !isWeeklyReview;
    const isAssessment = isWeeklyReview || (dur >= 14 && i === dur);
    const focus = isAssessment
      ? 'Evaluasi & Rapor Mingguan'
      : isSpacedReview
      ? 'Ulasan Buku Kesalahan'
      : focusPool[(i - 1) % focusPool.length];

    let materialSuggestion = `Baca ringkasan konsep ${focus} (5–10 menit).`;
    let practiceQty = maxDailyQty;
    let reviewTask = dueReviewCount > 0 ? `Ulangi ${Math.min(5, dueReviewCount)} soal terjadwal.` : 'Catat 1–2 konsep kunci yang masih membingungkan.';

    if (isAssessment) {
      materialSuggestion = 'Tinjau catatan penting dan kekuatan/kelemahan pekan ini.';
      practiceQty = !isPremium && prog === 'cpns' ? 10 : Math.min(20, maxDailyQty + 5);
      reviewTask = 'Bandingkan skor terbaru dengan percobaan sebanding sebelumnya.';
    } else if (isSpacedReview) {
      materialSuggestion = 'Pelajari kembali penjelasan sederhana dari soal yang keliru.';
      practiceQty = Math.min(10, maxDailyQty);
      reviewTask = 'Tandai status soal: Perlu Diulang, Sudah Dipahami, atau Dikuasai.';
    }

    days.push({
      dayNumber: i,
      label: `Hari ${i}`,
      focus,
      materialSuggestion,
      practiceQty,
      reviewTask,
      targetMin: isAssessment ? Math.min(120, mins + 10) : mins,
      isAssessment,
      completed: false,
      href: isAssessment
        ? `/ujian?program=${prog}`
        : isSpacedReview
        ? `/hasil?program=${prog}&tab=kesalahan`
        : `/latihan?program=${prog}${!['Campuran SKD', 'Evaluasi Bab'].includes(focus) ? `&category=${encodeURIComponent(focus.split(' · ')[0])}` : ''}`,
    });
  }
  return days;
}

function createAnalyticsService({
  runtimeDir = DEFAULT_RUNTIME_DIR,
  resultsStore,
  workspaceService,
  getCpnsBank,
  pppkStore,
  schoolStore,
} = {}) {
  const mistakesFile = path.join(runtimeDir, 'mistakes.json');
  const plansFile = path.join(runtimeDir, 'study-plans.json');

  function loadMistakeMeta() {
    const data = readJsonSafe(mistakesFile, {});
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  }

  function saveMistakeMeta(map) {
    writeJsonAtomic(mistakesFile, map);
  }

  function loadPlans() {
    const data = readJsonSafe(plansFile, {});
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  }

  function savePlans(map) {
    writeJsonAtomic(plansFile, map);
  }

  function findQuestionDetail(program, questionId) {
    const prog = normalizeProgram(program);
    let raw = null;
    if (prog === 'cpns' && getCpnsBank) {
      raw = getCpnsBank().find((q) => q.id === questionId) || null;
    } else if (prog === 'pppk' && pppkStore) {
      raw = pppkStore.loadBank().find((q) => q.id === questionId) || null;
    } else if (prog === 'school' && schoolStore) {
      raw = schoolStore.loadBank().find((q) => q.id === questionId) || null;
    }
    if (!raw) return null;

    const options = Array.isArray(raw.options) ? raw.options : [];
    const correctIndex =
      typeof raw.correctAnswerIndex === 'number'
        ? raw.correctAnswerIndex
        : typeof raw.correctIndex === 'number'
        ? raw.correctIndex
        : typeof raw.bestOptionIndex === 'number'
        ? raw.bestOptionIndex
        : typeof raw.correctAnswer === 'number'
        ? raw.correctAnswer
        : -1;

    return {
      id: raw.id,
      prompt: raw.text || raw.prompt || raw.question || '',
      options,
      category: raw.category || raw.subject || 'Umum',
      subcategory: raw.subcategory || raw.competency || raw.chapter || raw.category || 'Umum',
      difficulty: raw.difficulty || 'sedang',
      correctIndex,
      weights: Array.isArray(raw.weights) ? raw.weights : null,
      explanation: raw.explanationFull || raw.explanation || raw.explanationShort || '',
      simpleExplanation: raw.explanationBeginner || raw.simpleExplanation || raw.explanationShort || raw.explanation || '',
      commonMistake: raw.commonMistakes || raw.commonMistake || '',
    };
  }

  /**
   * Builds deduplicated Mistake Notebook entries for an owner + optional filters.
   * Binary wrong answers and unanswered questions are always included.
   * Weighted categories (TKP, Manajerial, Soskul, Wawancara) mark positive
   * non-top answers separately as "partialWeighted" (not ordinary wrong).
   */
  function listMistakes(ownerUid, filters = {}) {
    const key = safeOwnerKey(ownerUid);
    if (!key || !resultsStore) return { items: [], total: 0, dueCount: 0, summary: { belum_dipelajari: 0, perlu_diulang: 0, sudah_dipahami: 0, dikuasai: 0 }, filtersAvailable: { categories: [], difficulties: [] } };

    const progFilter = filters.program ? normalizeProgram(filters.program) : '';
    const allAttempts = resultsStore
      .loadAttempts()
      .filter((a) => a.ownerUid === key && (!progFilter || a.program === progFilter))
      .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt))); // newest first

    const metaMap = loadMistakeMeta();
    const userMeta = metaMap[key] || {};

    const bookmarks = workspaceService
      ? new Set(workspaceService.listBookmarks(key, { kind: 'question' }).map((b) => `${b.program}::${b.itemId}`))
      : new Set();
    const notes = workspaceService
      ? new Map(workspaceService.listNotes(key, { kind: 'question' }).map((n) => [`${n.program}::${n.itemId}`, n.text]))
      : new Map();

    // Deduplicate by (program, questionId), keeping latest wrong/unoptimal occurrence
    const seen = new Map();
    const todayKey = formatWibDateKey(Date.now());

    for (const att of allAttempts) {
      for (const ans of att.answers || []) {
        if (!ans.questionId) continue;
        const dk = `${att.program}::${ans.questionId}`;
        if (seen.has(dk)) continue; // keep newest state only
        const weighted = isWeightedCategory(att.program, ans.category);
        const unanswered = Boolean(ans.unanswered) || ans.selectedIndex === -1;
        const isPartialWeighted = weighted && !unanswered && !ans.isCorrect && Number(ans.score) > 0;
        const isBinaryWrong = !ans.isCorrect && !isPartialWeighted;

        if (isBinaryWrong || (isPartialWeighted && filters.includePartial !== false)) {
          seen.set(dk, { att, ans, weighted, unanswered, isPartialWeighted });
        }
      }
    }

    let items = [];
    const categoriesSet = new Set();
    const difficultiesSet = new Set();
    const summary = { belum_dipelajari: 0, perlu_diulang: 0, sudah_dipahami: 0, dikuasai: 0 };

    for (const [dk, entry] of seen.entries()) {
      const { att, ans, weighted, unanswered, isPartialWeighted } = entry;
      const qDetail = findQuestionDetail(att.program, ans.questionId);
      const saved = userMeta[dk] || null;
      const status = saved && REVIEW_STATUSES[saved.status] ? saved.status : 'belum_dipelajari';
      const spaced = saved && saved.nextReviewDate
        ? {
            status,
            statusLabel: REVIEW_STATUSES[status].label,
            stage: saved.stage || 0,
            intervalLabel: saved.intervalLabel || 'H+1',
            nextReviewDate: saved.nextReviewDate,
          }
        : computeSpacedReview(status, 0, Date.parse(att.submittedAt || '') || Date.now());

      const cat = (qDetail && qDetail.category) || ans.category || 'Umum';
      const topic = (qDetail && qDetail.subcategory) || ans.subcategory || cat;
      const difficulty = (qDetail && qDetail.difficulty) || 'sedang';
      categoriesSet.add(cat);
      difficultiesSet.add(difficulty);
      summary[status] = (summary[status] || 0) + 1;

      const userPickedLabel = unanswered
        ? 'Tidak dijawab'
        : qDetail && qDetail.options[ans.selectedIndex] !== undefined
        ? `${String.fromCharCode(65 + ans.selectedIndex)}. ${qDetail.options[ans.selectedIndex]}`
        : `Opsi ${String.fromCharCode(65 + Math.max(0, ans.selectedIndex))}`;

      const bestLabel =
        qDetail && qDetail.correctIndex >= 0 && qDetail.options[qDetail.correctIndex] !== undefined
          ? `${String.fromCharCode(65 + qDetail.correctIndex)}. ${qDetail.options[qDetail.correctIndex]}`
          : weighted
          ? `Skor maks ${ans.maxScore}`
          : 'Lihat pembahasan';

      items.push({
        key: dk,
        questionId: ans.questionId,
        program: att.program,
        attemptId: att.id,
        attemptTitle: att.title,
        dateKey: att.dayKey,
        category: cat,
        topic,
        difficulty,
        isWeighted: weighted,
        isPartialWeighted,
        unanswered,
        userScore: ans.score,
        maxScore: ans.maxScore,
        prompt: (qDetail && qDetail.prompt) || `Soal ${ans.questionId} (${cat})`,
        userAnswerLabel: userPickedLabel,
        correctAnswerLabel: bestLabel,
        explanation: (qDetail && qDetail.explanation) || 'Pembahasan ringkas tersedia saat kamu mengulangi soal ini.',
        simpleExplanation: (qDetail && qDetail.simpleExplanation) || '',
        commonMistake: (qDetail && qDetail.commonMistake) || (isPartialWeighted ? 'Pilihanmu sudah bernilai positif namun belum mencapai skor tertinggi pada indikator ini.' : 'Periksa kembali kata kunci dan syarat utama pada pertanyaan.'),
        note: notes.get(dk) || '',
        bookmarked: bookmarks.has(dk),
        status: spaced.status,
        statusLabel: spaced.statusLabel,
        intervalLabel: spaced.intervalLabel,
        nextReviewDate: spaced.nextReviewDate,
        isDue: spaced.nextReviewDate <= todayKey && spaced.status !== 'dikuasai',
        retryHref: `/latihan?program=${att.program}&mode=ulang`,
        similarHref: `/latihan?program=${att.program}&category=${encodeURIComponent(cat)}`,
      });
    }

    // Apply filters
    if (filters.category && filters.category !== 'all') {
      const c = String(filters.category).toLowerCase();
      items = items.filter((it) => it.category.toLowerCase() === c);
    }
    if (filters.topic && filters.topic !== 'all') {
      const t = String(filters.topic).toLowerCase();
      items = items.filter((it) => it.topic.toLowerCase().includes(t));
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      const d = String(filters.difficulty).toLowerCase();
      items = items.filter((it) => it.difficulty.toLowerCase() === d);
    }
    if (filters.status && filters.status !== 'all') {
      items = items.filter((it) => it.status === filters.status);
    }
    if (filters.date) {
      items = items.filter((it) => it.dateKey === String(filters.date));
    }
    if (filters.search) {
      const q = String(filters.search).toLowerCase();
      items = items.filter((it) => `${it.prompt} ${it.category} ${it.topic} ${it.questionId}`.toLowerCase().includes(q));
    }

    // Sort: due items first, then newest
    items.sort((a, b) => Number(b.isDue) - Number(a.isDue) || String(b.dateKey).localeCompare(String(a.dateKey)));

    return {
      items,
      total: items.length,
      dueCount: items.filter((it) => it.isDue).length,
      summary,
      filtersAvailable: {
        categories: Array.from(categoriesSet).sort(),
        difficulties: Array.from(difficultiesSet).sort(),
      },
    };
  }

  function updateMistakeStatus(ownerUid, { program = 'cpns', questionId = '', status = 'perlu_diulang' } = {}) {
    const key = safeOwnerKey(ownerUid);
    const qid = sanitizeText(questionId, 96);
    if (!key || !qid) return { ok: false, status: 400, error: 'Identitas soal tidak valid.' };
    if (!REVIEW_STATUSES[status]) return { ok: false, status: 400, error: 'Status ulasan tidak dikenal.' };
    const prog = normalizeProgram(program);
    const dk = `${prog}::${qid}`;

    const map = loadMistakeMeta();
    if (!map[key]) map[key] = {};
    const prev = map[key][dk] || {};
    const next = computeSpacedReview(status, prev.stage || 0, Date.now());
    map[key][dk] = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    saveMistakeMeta(map);
    return { ok: true, questionId: qid, program: prog, ...map[key][dk] };
  }

  // ---------- Configurable Personal Learning Plans (7 / 14 / 30 days) ----------
  function getPlan(ownerUid, program = 'cpns', { isPremium = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    const prog = normalizeProgram(program);
    if (!key) return null;
    const plans = loadPlans();
    const pk = `${key}::${prog}`;
    if (plans[pk]) return plans[pk];
    // Return deterministic preview (not persisted until user saves/customizes)
    const analytics = buildAdvancedAnalytics({ ownerUid: key, program: prog, range: '30d', isPremium });
    const weakTopics = (analytics.categoryComparison || []).filter((c) => c.pct < 75).map((c) => c.category);
    return {
      ownerUid: key,
      program: prog,
      durationDays: 7,
      dailyMinutes: 30,
      status: 'active',
      startedDayKey: formatWibDateKey(Date.now()),
      isDefaultPreview: true,
      days: createStudyPlanDays({
        program: prog,
        durationDays: 7,
        dailyMinutes: 30,
        weakTopics,
        dueReviewCount: analytics.mistakeDueCount || 0,
        isPremium,
      }),
      weeklyEvaluation: 'Selesaikan latihan rutin minggu ini untuk melihat evaluasi otomatis.',
      updatedAt: null,
    };
  }

  function savePlan(ownerUid, { program = 'cpns', action = 'generate', durationDays = 7, dailyMinutes = 30, dayNumber = null, completed = null, status = '' } = {}, { isPremium = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    if (!key) return { ok: false, status: 401, error: 'Silakan masuk untuk menyimpan rencana belajar.' };
    const prog = normalizeProgram(program);
    const plans = loadPlans();
    const pk = `${key}::${prog}`;
    let current = plans[pk] || getPlan(key, prog, { isPremium });

    if (action === 'toggle_day' && dayNumber !== null) {
      const idx = (current.days || []).findIndex((d) => Number(d.dayNumber) === Number(dayNumber));
      if (idx < 0) return { ok: false, status: 404, error: 'Hari rencana belajar tidak ditemukan.' };
      const nextVal = completed !== null ? Boolean(completed) : !current.days[idx].completed;
      current.days[idx] = { ...current.days[idx], completed: nextVal };
    } else if (action === 'status' && ['active', 'paused'].includes(status)) {
      current.status = status;
    } else {
      const dur = [7, 14, 30].includes(Number(durationDays)) ? Number(durationDays) : 7;
      const mins = Math.max(10, Math.min(180, Number(dailyMinutes) || 30));
      const analytics = buildAdvancedAnalytics({ ownerUid: key, program: prog, range: '30d', isPremium });
      const weakTopics = (analytics.categoryComparison || []).filter((c) => c.pct < 75).map((c) => c.category);
      current = {
        ownerUid: key,
        program: prog,
        durationDays: dur,
        dailyMinutes: mins,
        status: 'active',
        startedDayKey: formatWibDateKey(Date.now()),
        isDefaultPreview: false,
        days: createStudyPlanDays({
          program: prog,
          durationDays: dur,
          dailyMinutes: mins,
          weakTopics,
          dueReviewCount: analytics.mistakeDueCount || 0,
          isPremium,
        }),
      };
    }

    const doneCount = (current.days || []).filter((d) => d.completed).length;
    const totalCount = (current.days || []).length || 1;
    const pct = Math.round((doneCount / totalCount) * 100);
    current.isDefaultPreview = false;
    current.progressPct = pct;
    current.completedDays = doneCount;
    current.weeklyEvaluation =
      pct >= 80
        ? `Progres sangat baik (${doneCount}/${totalCount} hari selesai). Pertahankan konsistensi menuju hari evaluasi.`
        : pct >= 40
        ? `Progres stabil (${doneCount}/${totalCount} hari selesai). Lanjutkan fokus pada topik prioritas.`
        : `${doneCount}/${totalCount} hari selesai. Mulai dari sesi singkat harian agar ritme belajar terbentuk.`;
    current.updatedAt = new Date().toISOString();
    plans[pk] = current;
    savePlans(plans);
    return { ok: true, plan: current };
  }

  /**
   * Core Phase 08.4 Advanced Analytics builder.
   * Uses ONLY real authorized records. Never mixes incompatible scales.
   */
  function buildAdvancedAnalytics({ ownerUid = '', program = 'cpns', range = 'all', isPremium = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    const prog = normalizeProgram(program);
    const safeRange = ['7d', '30d', '90d', 'all'].includes(String(range || '').toLowerCase()) ? String(range).toLowerCase() : 'all';
    const cfg = SCORING_CONFIGS[prog] || SCORING_CONFIGS.cpns;
    const prefs = key && workspaceService ? workspaceService.getPreferences(key) : null;

    const allOwnedProg = key && resultsStore
      ? resultsStore.loadAttempts().filter((a) => a.ownerUid === key && a.program === prog && a.finished !== false)
      : [];
    const filtered = filterByRange(allOwnedProg, safeRange);
    filtered.sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt))); // newest first

    const practiceAttempts = filtered.filter((a) => !isExamAttempt(a));
    const examAttempts = filtered.filter((a) => isExamAttempt(a));

    const totalAnsweredQuestions = filtered.reduce((s, a) => s + (Number(a.answeredCount) || 0), 0);
    const totalStudyDurationSec = filtered.reduce((s, a) => s + (Number(a.durationSec) > 0 ? Number(a.durationSec) : 0), 0);
    const hasStudyDuration = filtered.some((a) => Number(a.durationSec) > 0);
    const streakDays = computeStreakWib(allOwnedProg);

    // Total learning activities (read/completed materials from workspace)
    let totalLearningActivities = 0;
    if (key && workspaceService && typeof workspaceService.getMaterialsCatalog === 'function') {
      const cat = workspaceService.getMaterialsCatalog(key, { program: prog });
      totalLearningActivities = Number(cat && cat.summary && cat.summary.readCount) || 0;
    }

    // Answer distribution (weighted-aware: partial positive 1-4 NOT labeled ordinary wrong)
    let distBest = 0;
    let distPartialWeighted = 0;
    let distIncorrect = 0;
    let distUnanswered = 0;
    const catAgg = {};
    const subAgg = {};
    let timedAnswers = [];
    const timeCatAgg = {};

    for (const att of filtered) {
      for (const ans of att.answers || []) {
        const cat = String(ans.category || 'Umum');
        const sub = String(ans.subcategory || cat);
        const weighted = isWeightedCategory(prog, cat);
        const unanswered = Boolean(ans.unanswered) || ans.selectedIndex === -1;
        const maxS = Number(ans.maxScore) || 5;
        const score = Number(ans.score) || 0;
        const isBest = Boolean(ans.isCorrect);

        if (unanswered) distUnanswered += 1;
        else if (isBest) distBest += 1;
        else if (weighted && score > 0) distPartialWeighted += 1;
        else distIncorrect += 1;

        if (!catAgg[cat]) {
          const ref = cfg.categories && cfg.categories[cat] ? cfg.categories[cat] : null;
          catAgg[cat] = {
            category: cat,
            answered: 0,
            correct: 0,
            partialWeighted: 0,
            incorrect: 0,
            unanswered: 0,
            score: 0,
            maxScore: 0,
            isWeighted: weighted,
            passingRef: ref && ref.passingRef ? ref.passingRef : null,
            timeSum: 0,
            timeCount: 0,
          };
        }
        const cb = catAgg[cat];
        cb.answered += 1;
        cb.score += score;
        cb.maxScore += maxS;
        if (unanswered) cb.unanswered += 1;
        else if (isBest) cb.correct += 1;
        else if (weighted && score > 0) cb.partialWeighted += 1;
        else cb.incorrect += 1;

        const sk = `${cat}::${sub}`;
        if (!subAgg[sk]) {
          subAgg[sk] = { category: cat, subcategory: sub, answered: 0, correct: 0, score: 0, maxScore: 0 };
        }
        subAgg[sk].answered += 1;
        subAgg[sk].score += score;
        subAgg[sk].maxScore += maxS;
        if (isBest) subAgg[sk].correct += 1;

        const tSec = Number(ans.timeSpentSec);
        if (ans.timeSpentSec !== null && ans.timeSpentSec !== undefined && Number.isFinite(tSec) && tSec > 0) {
          timedAnswers.push({ questionId: ans.questionId, category: cat, subcategory: sub, sec: Math.round(tSec) });
          cb.timeSum += tSec;
          cb.timeCount += 1;
          if (!timeCatAgg[cat]) timeCatAgg[cat] = { totalSec: 0, count: 0 };
          timeCatAgg[cat].totalSec += tSec;
          timeCatAgg[cat].count += 1;
        }
      }
    }

    const totalDist = distBest + distPartialWeighted + distIncorrect + distUnanswered;
    const accuracyPct = totalDist > 0 ? Math.round((distBest / totalDist) * 100) : null;
    const binaryTotal = distBest + distIncorrect + distUnanswered;
    const binaryAccuracyPct = binaryTotal > 0 ? Math.round((distBest / binaryTotal) * 100) : accuracyPct;

    // Score progression & comparable KPIs (NEVER mix incompatible scoring scales!)
    const latestAttempt = filtered[0] || null;
    let latestScore = null;
    let highestComparableScore = null;
    let averageComparableScore = null;
    let scoreProgression = [];

    if (latestAttempt) {
      latestScore = {
        value: latestAttempt.totalScore,
        max: latestAttempt.maxPossible,
        pct: latestAttempt.percentage,
        label: `${latestAttempt.totalScore}/${latestAttempt.maxPossible}`,
        scaleKey: latestAttempt.scoringScaleKey,
        title: latestAttempt.title,
        dayKey: latestAttempt.dayKey,
      };
      const comparable = filtered.filter((a) => a.scoringScaleKey === latestAttempt.scoringScaleKey);
      const best = comparable.slice().sort((a, b) => b.totalScore - a.totalScore || b.percentage - a.percentage)[0];
      if (best) {
        highestComparableScore = {
          value: best.totalScore,
          max: best.maxPossible,
          pct: best.percentage,
          label: `${best.totalScore}/${best.maxPossible}`,
        };
      }
      if (comparable.length) {
        const avgRaw = Math.round(comparable.reduce((s, a) => s + a.totalScore, 0) / comparable.length);
        const avgPct = Math.round(comparable.reduce((s, a) => s + a.percentage, 0) / comparable.length);
        averageComparableScore = {
          value: avgRaw,
          max: latestAttempt.maxPossible,
          pct: avgPct,
          label: `${avgRaw}/${latestAttempt.maxPossible}`,
          sampleSize: comparable.length,
        };
      }
      scoreProgression = comparable
        .slice(0, 12)
        .reverse()
        .map((a) => ({
          id: a.id,
          dayKey: a.dayKey,
          title: a.title,
          totalScore: a.totalScore,
          maxPossible: a.maxPossible,
          percentage: a.percentage,
          mode: isExamAttempt(a) ? 'exam' : 'latihan',
        }));
    }

    const categoryComparison = Object.values(catAgg).map((c) => ({
      category: c.category,
      answered: c.answered,
      correct: c.correct,
      partialWeighted: c.partialWeighted,
      incorrect: c.incorrect,
      unanswered: c.unanswered,
      score: c.score,
      maxScore: c.maxScore,
      pct: c.maxScore > 0 ? Math.round((c.score / c.maxScore) * 100) : 0,
      accuracyPct: c.answered > 0 ? Math.round((c.correct / c.answered) * 100) : 0,
      isWeighted: c.isWeighted,
      passingRef: c.passingRef,
      avgSec: c.timeCount > 0 ? Math.round(c.timeSum / c.timeCount) : null,
    }));

    const topicMasteryHeatmap = Object.values(subAgg)
      .map((s) => {
        const pct = s.maxScore > 0 ? Math.round((s.score / s.maxScore) * 100) : 0;
        const mastery = pct >= 80 ? 'kuat' : pct >= 60 ? 'berkembang' : 'perlu_latihan';
        return { ...s, pct, mastery };
      })
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered);

    // Radar axes (use categories, capped cleanly for visual clarity)
    const competencyRadar = categoryComparison.slice(0, 6).map((c) => ({
      label: c.category,
      value: c.pct,
    }));

    // Weekly activity (last 7 WIB days)
    const dayLabels = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const nowMs = Date.now();
    const weeklyActivity = [];
    for (let i = 6; i >= 0; i--) {
      const dMs = startOfWibDayMs(nowMs) - i * DAY_MS;
      const dKey = formatWibDateKey(dMs);
      const dayItems = allOwnedProg.filter((a) => a.dayKey === dKey);
      const dObj = new Date(dMs + WIB_OFFSET_MS);
      const totalSec = dayItems.reduce((s, a) => s + (Number(a.durationSec) > 0 ? Number(a.durationSec) : 0), 0);
      weeklyActivity.push({
        dayKey: dKey,
        label: dayLabels[dObj.getUTCDay()],
        sessions: dayItems.length,
        questions: dayItems.reduce((s, a) => s + (Number(a.answeredCount) || 0), 0),
        minutes: totalSec > 0 ? Math.round(totalSec / 60) : 0,
      });
    }

    // Time management (honest when missing!)
    const hasTimingData = timedAnswers.length > 0 || hasStudyDuration;
    let timeManagement;
    if (!hasTimingData) {
      timeManagement = {
        hasTimingData: false,
        totalDurationSec: null,
        avgSecPerQuestion: null,
        byCategory: [],
        slowestQuestion: null,
        fastestQuestion: null,
        unansweredCount: distUnanswered,
        efficiencyPct: null,
        recommendedPacingSec: prog === 'cpns' ? 54 : prog === 'pppk' ? 60 : 90,
        note: 'Data waktu belum tersedia. Kerjakan sesi latihan/ujian berikutnya untuk mulai mengukur manajemen waktu.',
      };
    } else {
      const avgSec = timedAnswers.length
        ? Math.round(timedAnswers.reduce((s, x) => s + x.sec, 0) / timedAnswers.length)
        : totalAnsweredQuestions > 0 && totalStudyDurationSec > 0
        ? Math.round(totalStudyDurationSec / totalAnsweredQuestions)
        : null;
      const sortedT = timedAnswers.slice().sort((a, b) => b.sec - a.sec);
      const targetPace = prog === 'cpns' ? 54 : prog === 'pppk' ? 60 : 90;
      const answeredRatio = totalDist > 0 ? (totalDist - distUnanswered) / totalDist : 0;
      const paceFactor = avgSec && avgSec > 0 ? Math.min(1, targetPace / avgSec) : 1;
      timeManagement = {
        hasTimingData: true,
        totalDurationSec: totalStudyDurationSec > 0 ? totalStudyDurationSec : null,
        totalDurationLabel: totalStudyDurationSec > 0 ? formatDurationLabel(totalStudyDurationSec) : 'Data waktu belum tersedia',
        avgSecPerQuestion: avgSec,
        avgSecLabel: avgSec !== null ? `${avgSec} dtk / soal` : 'Data waktu belum tersedia',
        byCategory: Object.entries(timeCatAgg).map(([category, b]) => ({
          category,
          totalSec: Math.round(b.totalSec),
          avgSec: b.count > 0 ? Math.round(b.totalSec / b.count) : 0,
        })),
        slowestQuestion: sortedT[0] || null,
        fastestQuestion: sortedT.length ? sortedT[sortedT.length - 1] : null,
        unansweredCount: distUnanswered,
        efficiencyPct: Math.round(answeredRatio * 70 + paceFactor * 30),
        recommendedPacingSec: targetPace,
        note: '',
      };
    }

    // Personal target progress
    const targetScore =
      prog === 'cpns' && prefs && prefs.cpns && prefs.cpns.targetScore
        ? Number(prefs.cpns.targetScore)
        : prog === 'cpns'
        ? 400
        : null;
    const dailyGoal =
      prefs && prefs[prog] && prefs[prog].dailyGoal ? Number(prefs[prog].dailyGoal) : prog === 'school' ? 5 : 10;
    const todayKey = formatWibDateKey(nowMs);
    const todayAnswered = allOwnedProg
      .filter((a) => a.dayKey === todayKey)
      .reduce((s, a) => s + (Number(a.answeredCount) || 0), 0);
    const targetProgress = {
      dailyGoal,
      todayAnswered,
      dailyPct: Math.min(100, Math.round((todayAnswered / Math.max(1, dailyGoal)) * 100)),
      targetScore,
      targetScorePct:
        targetScore && latestAttempt && latestAttempt.maxPossible === 550
          ? Math.min(100, Math.round((latestAttempt.totalScore / targetScore) * 100))
          : null,
      targetScoreNote:
        prog === 'cpns'
          ? 'Target pribadi peserta (bukan nilai ambang batas resmi tahun mendatang).'
          : 'Target latihan harian pribadi.',
    };

    // Mistake notebook count
    const mistakeList = listMistakes(key, { program: prog });
    const mistakeCount = mistakeList.total;
    const mistakeDueCount = mistakeList.dueCount;

    // Deterministic Recommendations (honest when insufficient data!)
    const insufficientData = filtered.length < 2 || totalAnsweredQuestions < 5;
    const recommendations = [];
    if (mistakeDueCount > 0) {
      recommendations.push({
        id: 'rec-due-review',
        priority: 'tinggi',
        title: `Tinjau ${mistakeDueCount} soal jatuh tempo di Buku Kesalahan`,
        reason: 'Jadwal pengulangan berkala (H+1 s.d. H+30) membantu mengunci ingatan jangka panjang.',
        href: `/hasil?program=${prog}&tab=kesalahan`,
        ctaLabel: 'Buka Buku Kesalahan',
      });
    }
    const weakestTopics = topicMasteryHeatmap.filter((t) => t.answered >= 1 && t.pct < 70).slice(0, 3);
    for (const wt of weakestTopics) {
      recommendations.push({
        id: `rec-topic-${wt.category}-${wt.subcategory}`.replace(/\W+/g, '-').toLowerCase(),
        priority: wt.pct < 50 ? 'tinggi' : 'sedang',
        title: `Perkuat ${wt.category} · ${wt.subcategory} (${wt.pct}%)`,
        reason: `Berdasarkan ${wt.answered} jawaban tersimpan pada topik ini.`,
        href: `/latihan?program=${prog}&category=${encodeURIComponent(wt.category)}`,
        ctaLabel: `Latih ${wt.category}`,
      });
    }
    if (insufficientData) {
      recommendations.push({
        id: 'rec-more-data',
        priority: 'info',
        title: 'Data belum cukup untuk pemetaan menyeluruh',
        reason: 'Kerjakan minimal 2 sesi (total 5+ soal) agar tren nilai, radar kompetensi, dan rekomendasi makin akurat.',
        href: `/latihan?program=${prog}`,
        ctaLabel: 'Mulai Latihan',
      });
    }

    // Program-specific summary blocks
    let programSpecific = { disclaimer: cfg.disclaimer };
    if (prog === 'cpns') {
      programSpecific = {
        type: 'cpns',
        sections: ['TWK', 'TIU', 'TKP'].map((code) => {
          const found = categoryComparison.find((c) => c.category === code);
          return (
            found || {
              category: code,
              answered: 0,
              correct: 0,
              partialWeighted: 0,
              incorrect: 0,
              unanswered: 0,
              score: 0,
              maxScore: 0,
              pct: 0,
              isWeighted: code === 'TKP',
              passingRef: cfg.categories[code] ? cfg.categories[code].passingRef : null,
            }
          );
        }),
        tkpNote: 'TKP menggunakan pembobotan 1–5. Jawaban bernilai 1–4 tetap memperoleh poin positif dan dibedakan dari jawaban salah biasa.',
        disclaimer: cfg.disclaimer,
      };
    } else if (prog === 'pppk') {
      programSpecific = {
        type: 'pppk',
        sections: ['Kompetensi Teknis', 'Manajerial', 'Sosial Kultural', 'Wawancara'].map((code) => {
          const found = categoryComparison.find((c) => c.category === code || (code === 'Kompetensi Teknis' && c.category === 'Teknis'));
          return (
            found || {
              category: code,
              answered: 0,
              correct: 0,
              partialWeighted: 0,
              incorrect: 0,
              unanswered: 0,
              score: 0,
              maxScore: 0,
              pct: 0,
              isWeighted: code !== 'Kompetensi Teknis',
            }
          );
        }),
        disclaimer: cfg.disclaimer,
      };
    } else {
      const schPrefs = (prefs && prefs.school) || { level: 'sd', grade: 5 };
      const levelLabels = { sd: 'SD/MI', smp: 'SMP/MTs', sma: 'SMA/MA', smk: 'SMK' };
      const strongSubjects = categoryComparison.filter((c) => c.pct >= 75).map((c) => c.category);
      const reviewSubjects = categoryComparison.filter((c) => c.pct < 75).map((c) => c.category);
      programSpecific = {
        type: 'school',
        levelLabel: levelLabels[schPrefs.level] || 'Sekolah',
        grade: schPrefs.grade || 5,
        parentSummary:
          filtered.length > 0
            ? `Dalam periode ini siswa telah menyelesaikan ${filtered.length} sesi belajar (${totalAnsweredQuestions} soal) dengan rata-rata capaian ${accuracyPct || 0}%.`
            : 'Belum ada sesi latihan pada periode ini. Ajak siswa memulai satu latihan ringan 5–10 menit.',
        achievements: strongSubjects.length ? strongSubjects.map((s) => `Berkembang baik pada ${s}`) : ['Mulai bangun kebiasaan belajar rutin!'],
        topicsToReview: reviewSubjects.length ? reviewSubjects.map((s) => `Ulangi konsep dasar ${s}`) : [],
        disclaimer: 'Rapor Belajar LulusAja bersifat independen dan ramah anak, tanpa peringkat publik serta BUKAN transkrip nilai resmi sekolah.',
      };
    }

    return {
      ok: true,
      program: prog,
      programMeta: PROGRAM_META[prog],
      range: safeRange,
      isPremium: Boolean(isPremium),
      hasData: filtered.length > 0,
      insufficientData,
      overview: {
        latestScore,
        highestComparableScore,
        averageComparableScore,
        accuracyPct,
        binaryAccuracyPct,
        completedPracticeSessions: practiceAttempts.length,
        completedExams: examAttempts.length,
        totalAnsweredQuestions,
        totalLearningActivities,
        totalStudyDurationSec: hasStudyDuration ? totalStudyDurationSec : null,
        totalStudyLabel: hasStudyDuration ? formatDurationLabel(totalStudyDurationSec) : 'Data waktu belum tersedia',
        streakDays,
        mistakeCount,
        mistakeDueCount,
        targetProgress,
      },
      charts: {
        scoreProgression,
        categoryComparison,
        competencyRadar,
        answerDistribution: {
          best: distBest,
          partialWeighted: distPartialWeighted,
          incorrect: distIncorrect,
          unanswered: distUnanswered,
          total: totalDist,
        },
        weeklyActivity,
        topicMasteryHeatmap,
      },
      timeManagement,
      programSpecific,
      recommendations,
      mistakeDueCount,
    };
  }

  return {
    REVIEW_STATUSES,
    SPACED_INTERVALS,
    buildAdvancedAnalytics,
    listMistakes,
    updateMistakeStatus,
    getPlan,
    savePlan,
    createStudyPlanDays,
  };
}

module.exports = {
  REVIEW_STATUSES,
  SPACED_INTERVALS,
  computeSpacedReview,
  createStudyPlanDays,
  createAnalyticsService,
};
