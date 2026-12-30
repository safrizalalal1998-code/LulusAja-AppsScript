'use strict';

// CAT 05.1–05.7 — Smart Question Rotation, Exposure Tracking, Safe Option Shuffling,
// Adaptive Difficulty Engine, Spaced Repetition (H+1/H+3/H+7/H+14/H+30 WIB),
// Cross-Program Free Question Allowance (max 10 unique), and Aggregate Progress Stats.
// ZERO runtime AI calls. Deterministic seeded randomness.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { FREE_QUESTION_LIMIT } = require('./pricing');
const { mulberry32, hashSeed } = require('./question-selection');
const { formatWibDateKey, startOfWibDayMs } = require('./learning-engine');

const DAY_MS = 24 * 3600 * 1000;
const REVIEW_INTERVALS_DAYS = Object.freeze([1, 3, 7, 14, 30]);

// Weighted competency categories must NOT use plain binary accuracy thresholds
const WEIGHTED_CATEGORIES = new Set(['TKP', 'Manajerial', 'Sosial Kultural', 'Wawancara']);

// Refuse option shuffling if wording depends on option letters or relative position
const POSITION_DEPENDENT_RE =
  /\b(semua\s+(jawaban|pilihan|opsi|pernyataan)\s+(di\s*atas|di\s*bawah|benar|salah)|tidak\s+ada\s+(jawaban|pilihan|opsi)\s+(yang\s+)?benar|keduanya\s+benar|(jawaban|pilihan|opsi)\s+[a-e]\s*(dan|atau|,)\s*[a-e]|pernyataan\s+(di\s*atas|sebelumnya)|[a-e]\s+dan\s+[a-e]\s+benar)\b/i;

function canShuffleOptions(question) {
  if (!question || !Array.isArray(question.options) || question.options.length < 2) return false;
  if (question.noShuffleOptions === true || question.lockOptionOrder === true) return false;
  if (question.passageGroupId || question.groupId) return false;
  for (const opt of question.options) {
    const txt = String(opt || '');
    if (POSITION_DEPENDENT_RE.test(txt)) return false;
  }
  return true;
}

function buildSafeOptionOrder(question, seed) {
  const len = Array.isArray(question && question.options) ? question.options.length : 0;
  const identity = Array.from({ length: len }, (_, i) => i);
  if (!canShuffleOptions(question)) {
    return { order: identity, shuffled: false };
  }
  const rng = mulberry32(hashSeed(`${seed || 'la-rot'}:${question.id}`));
  const arr = identity.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  // Ensure order is genuinely stored and maps order[displayedIdx] === originalIdx
  return { order: arr, shuffled: arr.some((v, idx) => v !== idx) };
}

function applyOptionOrder(options, order) {
  if (!Array.isArray(options)) return [];
  if (!Array.isArray(order) || order.length !== options.length) return options.slice();
  return order.map((origIdx) => options[origIdx]);
}

function remapDisplayedToOriginal(displayedIndex, order) {
  const idx = Number(displayedIndex);
  if (!Number.isInteger(idx) || idx < 0) return -1;
  if (!Array.isArray(order) || idx >= order.length) return idx;
  const mapped = Number(order[idx]);
  return Number.isInteger(mapped) && mapped >= 0 ? mapped : idx;
}

function remapOriginalToDisplayed(originalIndex, order) {
  const idx = Number(originalIndex);
  if (!Number.isInteger(idx) || idx < 0) return -1;
  if (!Array.isArray(order)) return idx;
  const pos = order.indexOf(idx);
  return pos >= 0 ? pos : idx;
}

function isWeightedQuestion(q) {
  if (!q) return false;
  const cat = String(q.category || '');
  if (WEIGHTED_CATEGORIES.has(cat)) return true;
  if (Array.isArray(q.weights) && q.weights.length > 0 && new Set(q.weights).size > 2) return true;
  return false;
}

function getCanonicalFamilyId(q) {
  if (!q) return '';
  return String(q.familyId || q.canonicalFamilyId || q.templateId || q.id || '').trim();
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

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

function safeUid(raw) {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 128);
}

function normalizeDiffKey(raw) {
  const s = String(raw || 'sedang').toLowerCase();
  if (s === 'mudah' || s === 'easy' || s === 'dasar') return 'mudah';
  if (s === 'sulit' || s === 'hard' || s === 'menantang' || s === 'lanjutan') return 'sulit';
  return 'sedang';
}

function computeNextReviewSchedule(prevEntry, isCorrect, nowMs = Date.now()) {
  const prevStep = prevEntry && Number.isInteger(prevEntry.reviewStep) ? prevEntry.reviewStep : -1;
  if (!isCorrect) {
    // Reset to H+1 on mistake
    const dueMs = startOfWibDayMs(nowMs) + 1 * DAY_MS;
    return {
      reviewStep: 0,
      intervalDays: 1,
      nextReviewDate: formatWibDateKey(dueMs),
      masteryStatus: 'review_due',
    };
  }
  const nextStep = Math.min(REVIEW_INTERVALS_DAYS.length - 1, Math.max(0, prevStep + 1));
  const days = REVIEW_INTERVALS_DAYS[nextStep];
  const dueMs = startOfWibDayMs(nowMs) + days * DAY_MS;
  const totalCorrect = (prevEntry ? Number(prevEntry.correctAttempts) || 0 : 0) + 1;
  const mastered = nextStep >= 2 || totalCorrect >= 2;
  return {
    reviewStep: nextStep,
    intervalDays: days,
    nextReviewDate: formatWibDateKey(dueMs),
    masteryStatus: mastered ? 'mastered' : 'learning',
  };
}

// Adaptive Difficulty Engine (CAT 05.4)
// Configurable thresholds; requires sufficient comparable sample (minSample = 5).
// Weighted TKP/Manajerial/Soskul/Wawancara excluded from plain binary accuracy!
function computeAdaptiveLevel(exposures = [], { minSample = 5 } = {}) {
  const binaryAttempts = [];
  const topicStats = {};
  const weightedSummary = { attempts: 0, scoreSum: 0, maxSum: 0 };

  for (const e of exposures) {
    if (!e || !(Number(e.attemptCount) > 0)) continue;
    const cat = String(e.category || '');
    const weighted = WEIGHTED_CATEGORIES.has(cat) || e.isWeighted === true;
    const topic = String(e.topic || cat || 'Umum');
    if (!topicStats[topic]) {
      topicStats[topic] = { topic, category: cat, attempts: 0, correct: 0, incorrect: 0, weighted: false, totalTimeSec: 0, timeSamples: 0 };
    }
    const ts = topicStats[topic];
    ts.attempts += Number(e.attemptCount) || 0;
    ts.correct += Number(e.correctAttempts) || 0;
    ts.incorrect += Number(e.incorrectAttempts) || 0;
    ts.weighted = ts.weighted || weighted;
    if (e.lastTimeSpentSec && Number.isFinite(Number(e.lastTimeSpentSec))) {
      ts.totalTimeSec += Number(e.lastTimeSpentSec);
      ts.timeSamples += 1;
    }

    if (weighted) {
      weightedSummary.attempts += Number(e.attemptCount) || 0;
      weightedSummary.scoreSum += Number(e.weightedScoreSum || e.weightedScore) || 0;
      weightedSummary.maxSum += (Number(e.maxScore) || 5) * (Number(e.attemptCount) || 1);
    } else {
      binaryAttempts.push({
        correct: Number(e.correctAttempts) || 0,
        total: (Number(e.correctAttempts) || 0) + (Number(e.incorrectAttempts) || 0),
        lastAt: e.lastExposureAt || '',
      });
    }
  }

  let totalBinary = 0;
  let correctBinary = 0;
  for (const b of binaryAttempts) {
    totalBinary += b.total;
    correctBinary += b.correct;
  }

  // Recent window (last 10 exposures by timestamp)
  const recentSorted = binaryAttempts.slice().sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt))).slice(0, 10);
  let recentTotal = 0;
  let recentCorrect = 0;
  for (const r of recentSorted) {
    recentTotal += r.total;
    recentCorrect += r.correct;
  }

  const weakTopics = Object.values(topicStats)
    .filter((t) => !t.weighted && t.attempts >= 2)
    .map((t) => ({
      topic: t.topic,
      category: t.category,
      attempts: t.attempts,
      accuracyPct: t.attempts > 0 ? Math.round((t.correct / t.attempts) * 100) : 0,
      avgTimeSec: t.timeSamples > 0 ? Math.round(t.totalTimeSec / t.timeSamples) : null,
    }))
    .filter((t) => t.accuracyPct < 65)
    .sort((a, b) => a.accuracyPct - b.accuracyPct || b.attempts - a.attempts);

  if (totalBinary < minSample) {
    return {
      sufficientData: false,
      sampleSize: totalBinary,
      minSample,
      accuracyPct: totalBinary > 0 ? Math.round((correctBinary / totalBinary) * 100) : null,
      recentAccuracyPct: recentTotal > 0 ? Math.round((recentCorrect / recentTotal) * 100) : null,
      recommendedBand: 'sedang',
      recommendedDifficulties: ['mudah', 'sedang'],
      label: 'Data Belum Cukup — Mulai dari Tingkat Dasar & Menengah',
      note: `Selesaikan minimal ${minSample} soal non-berbobot untuk rekomendasi tingkat adaptif otomatis.`,
      weakTopics,
      weightedSummary: {
        attempts: weightedSummary.attempts,
        avgPct: weightedSummary.maxSum > 0 ? Math.round((weightedSummary.scoreSum / weightedSummary.maxSum) * 100) : null,
      },
    };
  }

  const accuracyPct = Math.round((correctBinary / totalBinary) * 100);
  const recentAccuracyPct = recentTotal >= 3 ? Math.round((recentCorrect / recentTotal) * 100) : accuracyPct;
  // Blend overall (60%) and recent (40%) to avoid abrupt level jumps
  const blended = Math.round(accuracyPct * 0.6 + recentAccuracyPct * 0.4);

  let recommendedBand = 'sedang';
  let recommendedDifficulties = ['sedang'];
  let label = 'Menengah';
  if (blended <= 39) {
    recommendedBand = 'dasar';
    recommendedDifficulties = ['mudah'];
    label = 'Latihan Fondasi (Dasar)';
  } else if (blended <= 59) {
    recommendedBand = 'mudah_sedang';
    recommendedDifficulties = ['mudah', 'sedang'];
    label = 'Mudah dan Menengah';
  } else if (blended <= 74) {
    recommendedBand = 'sedang';
    recommendedDifficulties = ['sedang'];
    label = 'Menengah';
  } else if (blended <= 89) {
    recommendedBand = 'sedang_sulit';
    recommendedDifficulties = ['sedang', 'sulit'];
    label = 'Menengah dan Sulit';
  } else {
    recommendedBand = 'lanjutan';
    recommendedDifficulties = ['sulit', 'sedang'];
    label = 'Tantangan Lanjutan';
  }

  return {
    sufficientData: true,
    sampleSize: totalBinary,
    minSample,
    accuracyPct,
    recentAccuracyPct,
    blendedPct: blended,
    recommendedBand,
    recommendedDifficulties,
    label,
    note: 'Rekomendasi belajar internal berdasarkan akurasi riwayatmu (bukan klasifikasi resmi ujian).',
    weakTopics,
    weightedSummary: {
      attempts: weightedSummary.attempts,
      avgPct: weightedSummary.maxSum > 0 ? Math.round((weightedSummary.scoreSum / weightedSummary.maxSum) * 100) : null,
    },
  };
}

function createExposureStore(runtimeDir) {
  const filePath = path.join(runtimeDir, 'question-exposure.json');
  const freeAllocPath = path.join(runtimeDir, 'free-allocations.json');

  function loadAll() {
    const raw = readJsonSafe(filePath, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  function loadFreeAllocs() {
    const raw = readJsonSafe(freeAllocPath, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  function getUserExposures(ownerUid, program = '') {
    const uid = safeUid(ownerUid);
    if (!uid) return [];
    const all = loadAll();
    const userMap = all[uid] || {};
    const list = Object.values(userMap);
    return program ? list.filter((e) => e.program === program) : list;
  }

  function getUserExposureMap(ownerUid, program = '') {
    const map = new Map();
    for (const e of getUserExposures(ownerUid, program)) {
      map.set(`${e.program}:${e.questionId}`, e);
      map.set(e.questionId, e);
    }
    return map;
  }

  // Global cross-program free question allowance (max 10 unique questions across entire platform)
  function getFreeAllowance(ownerUid) {
    const uid = safeUid(ownerUid);
    if (!uid) return { used: 0, limit: FREE_QUESTION_LIMIT, remaining: FREE_QUESTION_LIMIT, questionKeys: [] };
    const allocs = loadFreeAllocs();
    const entry = allocs[uid];
    const keys = entry && Array.isArray(entry.questionKeys) ? entry.questionKeys : [];
    const used = keys.length;
    return {
      used,
      limit: FREE_QUESTION_LIMIT,
      remaining: Math.max(0, FREE_QUESTION_LIMIT - used),
      questionKeys: keys.slice(),
    };
  }

  function allocateFreeQuestions(ownerUid, program, questionIds = []) {
    const uid = safeUid(ownerUid);
    if (!uid) return { ok: false, allowedIds: [], blockedCount: 0, used: 0, limit: FREE_QUESTION_LIMIT };
    const allocs = loadFreeAllocs();
    const cur = allocs[uid] && Array.isArray(allocs[uid].questionKeys) ? allocs[uid].questionKeys.slice() : [];
    const keySet = new Set(cur);
    const allowedIds = [];
    let newlyAdded = 0;
    let blockedCount = 0;

    for (const qid of questionIds) {
      const k = `${program}:${qid}`;
      if (keySet.has(k)) {
        allowedIds.push(qid); // Already authorized — repeating is always allowed!
      } else if (keySet.size < FREE_QUESTION_LIMIT) {
        keySet.add(k);
        cur.push(k);
        allowedIds.push(qid);
        newlyAdded += 1;
      } else {
        blockedCount += 1;
      }
    }

    if (newlyAdded > 0) {
      allocs[uid] = {
        questionKeys: cur.slice(0, FREE_QUESTION_LIMIT),
        updatedAt: new Date().toISOString(),
      };
      writeJsonAtomic(freeAllocPath, allocs);
    }

    return {
      ok: true,
      allowedIds,
      newlyAdded,
      blockedCount,
      used: cur.length,
      limit: FREE_QUESTION_LIMIT,
      remaining: Math.max(0, FREE_QUESTION_LIMIT - cur.length),
      limitReached: cur.length >= FREE_QUESTION_LIMIT,
    };
  }

  function recordExposures(ownerUid, program, items = [], { isRetry = false, isReview = false, nowMs = Date.now() } = {}) {
    const uid = safeUid(ownerUid);
    if (!uid || !Array.isArray(items) || !items.length) return { updated: 0 };
    const all = loadAll();
    if (!all[uid] || typeof all[uid] !== 'object') all[uid] = {};
    const userMap = all[uid];
    const nowIso = new Date(nowMs).toISOString();
    const todayKey = formatWibDateKey(nowMs);
    let updated = 0;

    for (const item of items) {
      if (!item || !item.questionId) continue;
      const qid = String(item.questionId);
      const mapKey = `${program}:${qid}`;
      const prev = userMap[mapKey] || null;
      const attempted = Boolean(item.attempted);
      const isCorrect = Boolean(item.isCorrect);
      const weighted = Boolean(item.isWeighted);
      const score = Number(item.score) || 0;
      const maxScore = Number(item.maxScore) || (weighted ? 5 : 1);

      const entry = prev
        ? { ...prev }
        : {
            userUid: uid,
            program,
            questionId: qid,
            questionVersion: String(item.questionVersion || 'v1'),
            familyId: String(item.familyId || qid),
            category: String(item.category || ''),
            topic: String(item.topic || item.category || 'Umum'),
            difficulty: normalizeDiffKey(item.difficulty),
            isWeighted: weighted,
            firstExposureAt: nowIso,
            lastExposureAt: nowIso,
            attemptCount: 0,
            correctAttempts: 0,
            incorrectAttempts: 0,
            weightedScore: null,
            weightedScoreSum: 0,
            maxScore,
            lastTimeSpentSec: null,
            lastReviewDate: null,
            nextReviewDate: null,
            reviewStep: -1,
            masteryStatus: 'unseen',
          };

      entry.lastExposureAt = nowIso;
      if (item.questionVersion) entry.questionVersion = String(item.questionVersion);
      if (item.category) entry.category = String(item.category);
      if (item.topic) entry.topic = String(item.topic);
      if (item.difficulty) entry.difficulty = normalizeDiffKey(item.difficulty);
      entry.isWeighted = entry.isWeighted || weighted;

      if (attempted) {
        // Retry inside the same session does NOT inflate original scored attempt counts
        if (!isRetry) {
          entry.attemptCount = (Number(entry.attemptCount) || 0) + 1;
          if (isCorrect) entry.correctAttempts = (Number(entry.correctAttempts) || 0) + 1;
          else entry.incorrectAttempts = (Number(entry.incorrectAttempts) || 0) + 1;
          if (weighted) {
            entry.weightedScore = score;
            entry.weightedScoreSum = (Number(entry.weightedScoreSum) || 0) + score;
            entry.maxScore = maxScore;
          }
          const sched = computeNextReviewSchedule(prev, isCorrect, nowMs);
          entry.reviewStep = sched.reviewStep;
          entry.intervalDays = sched.intervalDays;
          entry.nextReviewDate = sched.nextReviewDate;
          entry.masteryStatus = sched.masteryStatus;
          if (isReview || prev) entry.lastReviewDate = todayKey;
        }
        if (item.timeSpentSec !== null && item.timeSpentSec !== undefined && Number.isFinite(Number(item.timeSpentSec))) {
          entry.lastTimeSpentSec = Math.max(0, Math.round(Number(item.timeSpentSec)));
        }
      } else if (entry.masteryStatus === 'unseen') {
        entry.masteryStatus = 'learning';
      }

      userMap[mapKey] = entry;
      updated += 1;
    }

    writeJsonAtomic(filePath, all);
    return { updated };
  }

  // Deterministic history-aware rotation (CAT 05.1, 05.2, 05.5)
  function selectRotatedQuestions(ownerUid, program, pool = [], opts = {}) {
    const {
      count = 10,
      mode = 'latihan',
      seed = `rot-${Date.now()}`,
      nowMs = Date.now(),
      isPremium = false,
      avoidConsecutiveTopic = true,
      allowReuse = true,
    } = opts;

    const todayKey = formatWibDateKey(nowMs);
    const expMap = getUserExposureMap(ownerUid, program);
    const exposures = getUserExposures(ownerUid, program);
    const adaptive = computeAdaptiveLevel(exposures);
    const weakTopicSet = new Set(adaptive.weakTopics.map((t) => String(t.topic || '').toLowerCase()));
    const rng = mulberry32(hashSeed(String(seed)));

    // Deduplicate candidate pool by canonical question ID
    const uniq = [];
    const seenIds = new Set();
    for (const q of pool) {
      if (!q || !q.id || seenIds.has(q.id)) continue;
      seenIds.add(q.id);
      uniq.push(q);
    }

    const freeAlloc = !isPremium ? getFreeAllowance(ownerUid) : null;
    const freeKeySet = freeAlloc ? new Set(freeAlloc.questionKeys) : null;

    // Partition by exposure state
    const unseen = [];
    const unseenWeak = [];
    const unseenComparable = [];
    const reviewDue = [];
    const seenOldest = [];
    const seenFamilies = new Set();
    for (const e of exposures) {
      if (e.familyId) seenFamilies.add(e.familyId);
    }

    for (const q of uniq) {
      const e = expMap.get(`${program}:${q.id}`);
      const topicKey = String(q.topic || q.subcategory || q.category || '').toLowerCase();
      const diffKey = normalizeDiffKey(q.difficulty);
      const fam = getCanonicalFamilyId(q);
      const isEffectivelyUnseen = !e || !(Number(e.attemptCount) > 0);
      const isNewFamily = fam && !seenFamilies.has(fam);

      if (isEffectivelyUnseen && isNewFamily) {
        if (weakTopicSet.has(topicKey)) unseenWeak.push(q);
        else if (adaptive.recommendedDifficulties.includes(diffKey)) unseenComparable.push(q);
        else unseen.push(q);
      } else if (e && e.nextReviewDate && e.nextReviewDate <= todayKey && (e.masteryStatus === 'review_due' || e.incorrectAttempts > e.correctAttempts)) {
        reviewDue.push({ q, lastAt: e.lastExposureAt || '' });
      } else {
        seenOldest.push({ q, lastAt: e ? e.lastExposureAt || '' : '', isUnseenAttempt: isEffectivelyUnseen });
      }
    }

    const shuffleArr = (arr) => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
      }
      return out;
    };

    const orderedUnseen =
      mode === 'kelemahan'
        ? [...shuffleArr(unseenWeak), ...shuffleArr(unseenComparable), ...shuffleArr(unseen)]
        : mode === 'adaptif' || mode === 'tantangan'
          ? [...shuffleArr(unseenComparable), ...shuffleArr(unseenWeak), ...shuffleArr(unseen)]
          : shuffleArr([...unseenWeak, ...unseenComparable, ...unseen]);

    const orderedReview = reviewDue.sort((a, b) => a.lastAt.localeCompare(b.lastAt)).map((x) => x.q);
    const orderedReuse = seenOldest.sort((a, b) => a.lastAt.localeCompare(b.lastAt)).map((x) => x.q);

    const newAvailable = orderedUnseen.length;
    let candidates = [];
    if (mode === 'soal_baru' || mode === 'belum_dikerjakan') {
      candidates = allowReuse ? [...orderedUnseen, ...orderedReview, ...orderedReuse] : orderedUnseen;
    } else if (mode === 'ulasan_terjadwal') {
      candidates = [...orderedReview, ...orderedUnseen, ...orderedReuse];
    } else if (mode === 'ulang') {
      candidates = [...orderedReview, ...orderedReuse];
    } else {
      // Priority 1–3 unseen -> 4 least-recently-seen -> 5 due review
      candidates = [...orderedUnseen, ...orderedReuse, ...orderedReview];
    }

    // Enforce global cross-program free limit strictly for non-Premium users
    const reqCount = Math.max(1, Number(count) || 10);
    if (!isPremium && freeKeySet) {
      const alreadyAllowed = candidates.filter((q) => freeKeySet.has(`${program}:${q.id}`));
      const roomLeft = Math.max(0, FREE_QUESTION_LIMIT - freeKeySet.size);
      const canAddNew = candidates.filter((q) => !freeKeySet.has(`${program}:${q.id}`)).slice(0, roomLeft);

      if (mode === 'soal_baru' || mode === 'belum_dikerjakan') {
        candidates = [...canAddNew, ...alreadyAllowed];
      } else {
        candidates = [...canAddNew, ...alreadyAllowed];
      }
    }

    // Pick without duplicates inside session, avoiding consecutive same topic where alternatives exist
    const picked = [];
    const usedIds = new Set();
    const remaining = candidates.slice();
    let prevTopic = '';

    while (picked.length < reqCount && remaining.length > 0) {
      let pickIdx = 0;
      if (avoidConsecutiveTopic && prevTopic && remaining.length > 1) {
        const altIdx = remaining.findIndex((q) => String(q.topic || q.subcategory || q.category || '') !== prevTopic);
        if (altIdx > 0 && altIdx < 6) pickIdx = altIdx;
      }
      const chosen = remaining.splice(pickIdx, 1)[0];
      if (!chosen || usedIds.has(chosen.id)) continue;
      usedIds.add(chosen.id);
      picked.push(chosen);
      prevTopic = String(chosen.topic || chosen.subcategory || chosen.category || '');
    }

    const unseenSet = new Set(orderedUnseen.map((q) => q.id));
    const newPickedCount = picked.filter((q) => unseenSet.has(q.id)).length;
    const repeatedCount = picked.length - newPickedCount;
    const inventoryExhausted = newAvailable < reqCount;
    const notice =
      inventoryExhausted && newAvailable > 0
        ? `Tersedia ${newAvailable} soal baru untuk kategori ini.`
        : inventoryExhausted && newAvailable === 0
          ? 'Seluruh soal baru pada kategori ini sudah pernah kamu kerjakan.'
          : '';

    return {
      selected: picked,
      newAvailable,
      newPickedCount,
      repeatedCount,
      inventoryExhausted,
      notice,
      adaptive,
    };
  }

  // Efficient aggregate Question Bank Progress (CAT 05.6) — never dumps bank to browser
  function computeBankProgress(ownerUid, program, pool = [], filters = {}) {
    const { category = '', topic = '', difficulty = '' } = filters;
    const filtered = (Array.isArray(pool) ? pool : []).filter((q) => {
      if (!q || !q.id) return false;
      if (category && String(q.category || q.subject || '').toLowerCase() !== String(category).toLowerCase()) return false;
      if (topic && !String(q.topic || q.subcategory || q.chapter || q.category || '').toLowerCase().includes(String(topic).toLowerCase())) return false;
      if (difficulty && normalizeDiffKey(q.difficulty) !== normalizeDiffKey(difficulty)) return false;
      return true;
    });

    const expMap = getUserExposureMap(ownerUid, program);
    const todayKey = formatWibDateKey(Date.now());
    let seenCount = 0;
    let attemptedCount = 0;
    let masteredCount = 0;
    let reviewDueCount = 0;

    for (const q of filtered) {
      const e = expMap.get(`${program}:${q.id}`);
      if (!e) continue;
      seenCount += 1;
      if (Number(e.attemptCount) > 0) attemptedCount += 1;
      if (e.masteryStatus === 'mastered') masteredCount += 1;
      if (e.masteryStatus === 'review_due' || (e.nextReviewDate && e.nextReviewDate <= todayKey && e.incorrectAttempts > e.correctAttempts)) {
        reviewDueCount += 1;
      }
    }

    const totalAvailable = filtered.length;
    const unseenCount = Math.max(0, totalAvailable - attemptedCount);
    const progressPct = totalAvailable > 0 ? Math.round((attemptedCount / totalAvailable) * 100) : 0;

    return {
      program,
      filters: { category, topic, difficulty },
      totalAvailable,
      seenCount,
      attemptedCount,
      unseenCount,
      masteredCount,
      reviewDueCount,
      progressPct,
      categories: Array.from(new Set((pool || []).map((q) => q.category || q.subject).filter(Boolean))).slice(0, 12),
    };
  }

  return {
    filePath,
    freeAllocPath,
    getUserExposures,
    getUserExposureMap,
    getFreeAllowance,
    allocateFreeQuestions,
    recordExposures,
    selectRotatedQuestions,
    computeBankProgress,
    getAdaptiveProfile: (ownerUid, program) => computeAdaptiveLevel(getUserExposures(ownerUid, program)),
  };
}

module.exports = {
  REVIEW_INTERVALS_DAYS,
  WEIGHTED_CATEGORIES,
  canShuffleOptions,
  buildSafeOptionOrder,
  applyOptionOrder,
  remapDisplayedToOriginal,
  remapOriginalToDisplayed,
  isWeightedQuestion,
  getCanonicalFamilyId,
  computeNextReviewSchedule,
  computeAdaptiveLevel,
  createExposureStore,
};
