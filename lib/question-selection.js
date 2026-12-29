'use strict';

// Phase 09.2 — Reusable Question Selection & Controlled Option Shuffling Service.
// Enforces:
//   - strict program isolation
//   - published/approved-only learner delivery (no drafts/review candidates leak)
//   - Free vs Premium entitlements (CPNS Free cap = 10 unique questions)
//   - deterministic seeded randomization for reproducible attempts
//   - controlled option shuffling preserving weights & correct answer mapping
//   - recent question avoidance
//   - zero silent duplication & honest insufficient inventory reporting

const { CPNS_PLANS } = require('./pricing');
const { isApprovedAndPublished, sanitizeSvgAltText } = require('./question-architecture');

function mulberry32(seed) {
  let a = Number(seed) >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str) {
  const s = String(str || 'lulusaja-seed');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithRng(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function shuffleQuestionOptions(question, seed) {
  const opts = Array.isArray(question.options) ? question.options.slice() : [];
  const weights = Array.isArray(question.weights) ? question.weights.slice() : [];
  const expPerOpt = Array.isArray(question.wrongChoiceExplanations)
    ? question.wrongChoiceExplanations.slice()
    : [];
  if (opts.length < 2) {
    return {
      question: { ...question },
      permutation: opts.map((_, i) => i),
    };
  }
  const rng = mulberry32(typeof seed === 'number' ? seed : hashSeed(`${question.id}:${seed || ''}`));
  const permutation = shuffleWithRng(opts.map((_, i) => i), rng);
  const shuffledOptions = permutation.map((origIdx) => opts[origIdx]);
  const shuffledWeights = weights.length === opts.length ? permutation.map((origIdx) => weights[origIdx]) : weights;
  const shuffledExp = expPerOpt.length === opts.length ? permutation.map((origIdx) => expPerOpt[origIdx]) : expPerOpt;
  const newCorrectIdx = question.category === 'TKP' ? null : shuffledWeights.indexOf(5);

  return {
    question: {
      ...question,
      options: shuffledOptions,
      weights: shuffledWeights,
      correctAnswerIndex: newCorrectIdx >= 0 ? newCorrectIdx : null,
      wrongChoiceExplanations: shuffledExp,
    },
    // permutation[newIndex] === originalIndex
    permutation,
  };
}

function remapSelectedIndexToOriginal(selectedIndex, permutation) {
  const idx = Number(selectedIndex);
  if (!Number.isInteger(idx) || idx < 0) return -1;
  if (!Array.isArray(permutation) || idx >= permutation.length) return idx;
  return permutation[idx];
}

function stripKeySafe(q, { permutation = null } = {}) {
  return {
    id: q.id,
    version: Number(q.version) || 1,
    collection: q.collection || 'cpns-2024',
    program: q.program || 'cpns',
    category: q.category,
    subcategory: q.subcategory || q.category,
    topic: q.topic || q.subcategory || q.category,
    difficulty: q.difficulty || 'sedang',
    questionType: q.questionType || 'single_choice',
    estimatedSeconds: Number(q.estimatedSeconds) || 40,
    svgAsset: q.svgAsset || null,
    svgAlt: q.svgAsset ? sanitizeSvgAltText(q.svgAlt, `Ilustrasi diagram soal ${q.id}`) : '',
    text: q.text,
    options: Array.isArray(q.options) ? q.options.slice() : [],
    ...(permutation ? { optionOrder: permutation } : {}),
  };
}

function selectQuestions(allQuestions = [], options = {}) {
  const {
    program = 'cpns',
    category = '',
    topic = '',
    difficulty = '',
    grade = null,
    collection = '',
    count = 10,
    categoryQuota = null, // e.g. { TWK: 30, TIU: 35, TKP: 45 }
    isPremium = false,
    seed = 'default-attempt',
    shuffle = true,
    shuffleOptions = false,
    excludeIds = [],
    includeUnpublished = false, // admin preview only
    stripKeys = true,
  } = options;

  const excludeSet = new Set(Array.isArray(excludeIds) ? excludeIds.map(String) : []);

  // 1. Strict program & publication isolation
  let pool = (Array.isArray(allQuestions) ? allQuestions : []).filter((q) => {
    if (!q || !q.id) return false;
    if ((q.program || 'cpns') !== program) return false;
    if (!includeUnpublished && !isApprovedAndPublished(q)) return false;
    if (collection && q.collection !== collection) return false;
    if (difficulty && q.difficulty !== difficulty) return false;
    if (grade !== null && grade !== undefined && Number(q.grade) !== Number(grade)) return false;
    if (topic) {
      const needle = String(topic).toLowerCase();
      const hay = `${q.topic || ''} ${q.subcategory || ''} ${q.category || ''}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    if (!categoryQuota && category && String(q.category || '').toLowerCase() !== String(category).toLowerCase()) {
      return false;
    }
    return true;
  });

  // 2. Entitlement cap (Free CPNS max 10 unique questions)
  if (program === 'cpns' && !isPremium && !includeUnpublished) {
    pool = pool.slice(0, CPNS_PLANS.FREE.uniqueQuestionLimit);
  }

  // 3. Deduplicate pool by ID (never silently duplicate!)
  const uniqMap = new Map();
  for (const q of pool) {
    if (!uniqMap.has(q.id)) uniqMap.set(q.id, q);
  }
  const uniquePool = Array.from(uniqMap.values());
  const rng = mulberry32(hashSeed(seed));

  const picked = [];
  const missingByCategory = {};
  let requestedTotal = 0;

  if (categoryQuota && typeof categoryQuota === 'object') {
    for (const [cat, needRaw] of Object.entries(categoryQuota)) {
      const need = Math.max(0, Number(needRaw) || 0);
      requestedTotal += need;
      const catItems = uniquePool.filter((q) => String(q.category || '').toLowerCase() === String(cat).toLowerCase());
      const fresh = catItems.filter((q) => !excludeSet.has(String(q.id)));
      const recent = catItems.filter((q) => excludeSet.has(String(q.id)));
      const ordered = shuffle ? [...shuffleWithRng(fresh, rng), ...shuffleWithRng(recent, rng)] : [...fresh, ...recent];
      const taken = ordered.slice(0, need);
      picked.push(...taken);
      if (taken.length < need) {
        missingByCategory[cat] = need - taken.length;
      }
    }
  } else {
    requestedTotal = Math.max(0, Number(count) || 0);
    const fresh = uniquePool.filter((q) => !excludeSet.has(String(q.id)));
    const recent = uniquePool.filter((q) => excludeSet.has(String(q.id)));
    const ordered = shuffle ? [...shuffleWithRng(fresh, rng), ...shuffleWithRng(recent, rng)] : [...fresh, ...recent];
    picked.push(...ordered.slice(0, requestedTotal));
  }

  const permutationMap = {};
  const finalItems = picked.map((q) => {
    let working = q;
    let perm = null;
    if (shuffleOptions) {
      const sh = shuffleQuestionOptions(q, hashSeed(`${seed}:${q.id}`));
      working = sh.question;
      perm = sh.permutation;
      permutationMap[q.id] = perm;
    }
    return stripKeys ? stripKeySafe(working, { permutation: perm }) : working;
  });

  const shortfall = Math.max(0, requestedTotal - finalItems.length);
  return {
    seed: String(seed),
    requested: requestedTotal,
    available: uniquePool.length,
    selectedCount: finalItems.length,
    shortfall,
    insufficientInventory: shortfall > 0,
    missingByCategory,
    permutationMap,
    items: finalItems,
  };
}

module.exports = {
  mulberry32,
  hashSeed,
  shuffleQuestionOptions,
  remapSelectedIndexToOriginal,
  stripKeySafe,
  selectQuestions,
};
