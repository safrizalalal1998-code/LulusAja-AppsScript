'use strict';

// Phase 09.2 — Standardized Question Bank Architecture & Academic Review Workflow.
// Backward-compatible schema validator, academic review gate, near-duplicate detector,
// option uniqueness validator, and idempotent bulk-import planner.
// Zero runtime AI calls. Never claims human academic approval automatically.

const { sanitizeText } = require('./admin-service');

const ACADEMIC_REVIEW_STATUSES = Object.freeze([
  'DRAFT',
  'TECHNICALLY_VALIDATED',
  'NEEDS_ACADEMIC_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'ARCHIVED',
]);

const LEGACY_TO_ACADEMIC_STATUS = Object.freeze({
  draft: 'DRAFT',
  in_review: 'NEEDS_ACADEMIC_REVIEW',
  awaiting_review: 'NEEDS_ACADEMIC_REVIEW',
  awaiting_clinical_review: 'NEEDS_ACADEMIC_REVIEW',
  published: 'PUBLISHED',
  archived: 'ARCHIVED',
});

const ACADEMIC_TO_LEGACY_STATUS = Object.freeze({
  DRAFT: 'draft',
  TECHNICALLY_VALIDATED: 'in_review',
  NEEDS_ACADEMIC_REVIEW: 'in_review',
  APPROVED: 'in_review',
  PUBLISHED: 'published',
  ARCHIVED: 'archived',
});

const SUPPORTED_QUESTION_TYPES = Object.freeze([
  'single_choice',
  'multiple_response',
  'true_false',
  'numeric_input',
  'reading_comprehension',
  'logical_reasoning',
  'mathematical_reasoning',
  'situational_judgment',
  'figure_sequence',
  'pattern_recognition',
  'table_chart',
  'matching',
]);

const STOPWORDS_ID = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'adalah', 'dalam',
  'tidak', 'atau', 'ini', 'itu', 'oleh', 'sebagai', 'akan', 'juga', 'dapat', 'karena',
  'bahwa', 'secara', 'merupakan', 'lebih', 'saat', 'agar', 'jika', 'bila', 'antara',
  'seorang', 'suatu', 'tersebut', 'hal', 'manakah', 'berikut', 'tepat', 'paling',
  'anda', 'kamu', 'setiap', 'semua', 'sebuah', 'maka', 'atas', 'bagi', 'serta',
]);

function normalizeText(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeForSimilarity(text) {
  const norm = normalizeText(text);
  if (!norm) return new Set();
  const tokens = norm.split(' ').filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOPWORDS_ID.has(w));
  return new Set(tokens.length >= 3 ? tokens : norm.split(' ').filter((w) => w.length >= 1));
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

function findNearDuplicates(questions = [], { threshold = 0.72, getText = (q) => q.text || q.prompt || '' } = {}) {
  const tokenized = questions.map((q) => ({
    id: q.id,
    category: q.category || '',
    norm: normalizeText(getText(q)),
    tokens: tokenizeForSimilarity(getText(q)),
  }));
  const exact = [];
  const near = [];
  const seenExact = new Map();

  for (let i = 0; i < tokenized.length; i++) {
    const a = tokenized[i];
    if (!a.norm) continue;
    if (seenExact.has(a.norm)) {
      exact.push({ firstId: seenExact.get(a.norm), duplicateId: a.id, similarity: 1, type: 'exact' });
    } else {
      seenExact.set(a.norm, a.id);
    }
    for (let j = i + 1; j < tokenized.length; j++) {
      const b = tokenized[j];
      if (!b.norm || a.norm === b.norm) continue;
      if (a.category && b.category && a.category !== b.category) continue;
      const sim = jaccardSimilarity(a.tokens, b.tokens);
      if (sim >= threshold) {
        near.push({ firstId: a.id, duplicateId: b.id, similarity: Number(sim.toFixed(3)), type: 'near' });
      }
    }
  }
  near.sort((x, y) => y.similarity - x.similarity);
  return { exact, near };
}

function findDuplicateOptions(options = []) {
  const seen = new Map();
  const dups = [];
  for (let i = 0; i < options.length; i++) {
    // Preserve math symbols (<, >, =, ≤, ≥), hyphens (di-simpan vs disimpan), and decimals
    const norm = String(options[i] || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!norm) continue;
    if (seen.has(norm)) {
      dups.push({ firstIndex: seen.get(norm), duplicateIndex: i, text: options[i] });
    } else {
      seen.set(norm, i);
    }
  }
  return dups;
}

function resolveAcademicReviewStatus(q = {}) {
  if (ACADEMIC_REVIEW_STATUSES.includes(q.reviewStatus)) return q.reviewStatus;
  if (q.reviewStatus && LEGACY_TO_ACADEMIC_STATUS[q.reviewStatus]) return LEGACY_TO_ACADEMIC_STATUS[q.reviewStatus];
  if (q.status && LEGACY_TO_ACADEMIC_STATUS[q.status]) return LEGACY_TO_ACADEMIC_STATUS[q.status];
  return 'DRAFT';
}

function canTransitionAcademicStatus(fromStatus, toStatus, { hasAuthorizedReviewer = false, technicalValid = false } = {}) {
  if (!ACADEMIC_REVIEW_STATUSES.includes(fromStatus) || !ACADEMIC_REVIEW_STATUSES.includes(toStatus)) {
    return { allowed: false, reason: 'Status tinjauan akademik tidak valid.' };
  }
  if (fromStatus === toStatus) return { allowed: true, reason: '' };

  const transitions = {
    DRAFT: ['TECHNICALLY_VALIDATED', 'NEEDS_ACADEMIC_REVIEW', 'ARCHIVED'],
    TECHNICALLY_VALIDATED: ['NEEDS_ACADEMIC_REVIEW', 'DRAFT', 'ARCHIVED'],
    NEEDS_ACADEMIC_REVIEW: ['APPROVED', 'DRAFT', 'TECHNICALLY_VALIDATED', 'ARCHIVED'],
    APPROVED: ['PUBLISHED', 'NEEDS_ACADEMIC_REVIEW', 'ARCHIVED'],
    PUBLISHED: ['ARCHIVED', 'NEEDS_ACADEMIC_REVIEW'],
    ARCHIVED: ['DRAFT', 'NEEDS_ACADEMIC_REVIEW'],
  };

  if (!transitions[fromStatus] || !transitions[fromStatus].includes(toStatus)) {
    return { allowed: false, reason: `Transisi ${fromStatus} → ${toStatus} tidak diizinkan.` };
  }
  if (toStatus === 'TECHNICALLY_VALIDATED' && !technicalValid) {
    return { allowed: false, reason: 'Validasi teknis harus lulus sebelum status TECHNICALLY_VALIDATED.' };
  }
  if ((toStatus === 'APPROVED' || toStatus === 'PUBLISHED') && !hasAuthorizedReviewer) {
    return { allowed: false, reason: 'Persetujuan editor akademik berwenang diperlukan sebelum APPROVED/PUBLISHED.' };
  }
  return { allowed: true, reason: '' };
}

function isApprovedAndPublished(q = {}) {
  const legacyOk = (q.status || 'published') === 'published';
  const acad = resolveAcademicReviewStatus(q);
  // Existing audited published items without explicit reviewStatus stay eligible;
  // newly authored review candidates (status: 'in_review' / NEEDS_ACADEMIC_REVIEW) are strictly blocked.
  if (acad === 'PUBLISHED') return legacyOk;
  return false;
}

function inferQuestionType(q = {}) {
  if (SUPPORTED_QUESTION_TYPES.includes(q.questionType)) return q.questionType;
  if (q.format === 'numeric') return 'numeric_input';
  if (q.format === 'true_false') return 'true_false';
  if (q.format === 'multi') return 'multiple_response';
  if (q.format === 'matching') return 'matching';
  if (q.category === 'TKP' || ['Manajerial', 'Sosial Kultural', 'Wawancara'].includes(q.category)) {
    return 'situational_judgment';
  }
  if (q.svgAsset) return 'figure_sequence';
  const sub = String(q.subcategory || '').toLowerCase();
  if (sub.includes('numerik') || sub.includes('deret') || sub.includes('perbandingan')) return 'mathematical_reasoning';
  if (sub.includes('silogisme') || sub.includes('analitis') || sub.includes('induktif')) return 'logical_reasoning';
  if (sub.includes('ide pokok') || sub.includes('bacaan') || sub.includes('paragraf')) return 'reading_comprehension';
  return 'single_choice';
}

function sanitizeSvgAltText(rawAlt = '', fallback = 'Ilustrasi diagram soal tanpa kunci jawaban') {
  const cleaned = sanitizeText(rawAlt || fallback, 260);
  // Guard against accidentally leaking an answer letter like "jawaban benar: B"
  if (/jawaban\s*(benar|tepat)|kunci\s*jawaban/i.test(cleaned)) {
    return fallback;
  }
  return cleaned || fallback;
}

function isValidTkpWeights(weights) {
  if (!Array.isArray(weights) || weights.length !== 5) return false;
  const sorted = weights.slice().map(Number).sort((a, b) => a - b);
  return sorted[0] === 1 && sorted[1] === 2 && sorted[2] === 3 && sorted[3] === 4 && sorted[4] === 5;
}

function isValidBinaryWeights(weights) {
  if (!Array.isArray(weights) || weights.length < 4 || weights.length > 5) return false;
  const nums = weights.map(Number);
  return nums.filter((w) => w === 5).length === 1 && nums.filter((w) => w === 0).length === nums.length - 1;
}

function validateStandardQuestion(input = {}, { strictAcademic = false } = {}) {
  const errors = [];
  const warnings = [];
  const id = String(input.id || '').trim();
  if (!id || !/^[A-Za-z0-9_-]{2,64}$/.test(id)) errors.push('ID soal tidak valid atau kosong.');

  const program = String(input.program || 'cpns').toLowerCase();
  if (!['cpns', 'pppk', 'school'].includes(program)) errors.push(`Program tidak valid: ${program}`);

  const category = String(input.category || '').trim();
  if (!category) errors.push('Kategori wajib diisi.');

  const text = String(input.text || input.prompt || '').trim();
  if (text.length < 15) errors.push('Pernyataan soal minimal 15 karakter.');

  const options = Array.isArray(input.options) ? input.options : [];
  if (options.length < 4 || options.length > 5) {
    errors.push(`Jumlah opsi harus 4–5 (ditemukan ${options.length}).`);
  } else {
    const dupOpts = findDuplicateOptions(options);
    if (dupOpts.length) errors.push(`Terdapat pilihan jawaban duplikat (${dupOpts.map((d) => d.duplicateIndex + 1).join(', ')}).`);
  }

  const weights = Array.isArray(input.weights) ? input.weights.map(Number) : [];
  if (program === 'cpns') {
    if (weights.length !== options.length) {
      errors.push('Jumlah bobot tidak sama dengan jumlah opsi.');
    } else if (category === 'TKP') {
      if (!isValidTkpWeights(weights)) errors.push('Bobot TKP wajib permutasi unik 1, 2, 3, 4, dan 5.');
    } else if (category === 'TWK' || category === 'TIU') {
      if (!isValidBinaryWeights(weights)) errors.push('Bobot TWK/TIU wajib tepat satu opsi bernilai 5 dan lainnya 0.');
    }
  }

  const expFull = String(input.explanationFull || input.explanation || '').trim();
  if (expFull.length < 15) errors.push('Pembahasan lengkap minimal 15 karakter.');

  if (strictAcademic) {
    if (!String(input.explanationBeginner || '').trim()) warnings.push('Penjelasan sederhana (B) belum diisi.');
    if (!String(input.whyCorrect || '').trim()) warnings.push('Alasan ketepatan jawaban (C) belum diisi.');
    if (!Array.isArray(input.wrongChoiceExplanations) || input.wrongChoiceExplanations.length !== options.length) {
      warnings.push('Penjelasan per opsi (D) belum lengkap untuk seluruh pilihan.');
    }
    if (!String(input.commonMistakes || '').trim()) warnings.push('Kesalahan umum (F) belum diisi.');
    if (!String(input.keyConcept || '').trim()) warnings.push('Konsep yang perlu diingat (G) belum diisi.');
    if (!input.referenceMeta || !String(input.referenceMeta.source || '').trim()) {
      warnings.push('Sumber referensi belum dicantumkan.');
    }
    if (!Number.isFinite(Number(input.estimatedSeconds)) || Number(input.estimatedSeconds) < 15) {
      warnings.push('Estimasi waktu pengerjaan belum valid.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    reviewStatus: resolveAcademicReviewStatus(input),
    questionType: inferQuestionType(input),
  };
}

function normalizeStandardQuestion(raw = {}) {
  const weights = Array.isArray(raw.weights) ? raw.weights.map(Number) : [];
  const category = String(raw.category || 'TWK');
  const reviewStatus = resolveAcademicReviewStatus(raw);
  const legacyStatus = raw.status || ACADEMIC_TO_LEGACY_STATUS[reviewStatus] || 'draft';
  return {
    ...raw,
    id: String(raw.id || ''),
    version: Number(raw.version) || 1,
    program: String(raw.program || 'cpns'),
    category,
    subcategory: raw.subcategory || category,
    topic: raw.topic || raw.subcategory || category,
    competency: raw.competency || raw.learningObjective || '',
    educationLevel: raw.educationLevel || (raw.program === 'school' ? raw.level || 'sd' : 'umum'),
    grade: raw.grade || null,
    difficulty: raw.difficulty || 'sedang',
    questionType: inferQuestionType(raw),
    text: String(raw.text || raw.prompt || ''),
    options: Array.isArray(raw.options) ? raw.options.slice() : [],
    weights,
    correctAnswerIndex: category === 'TKP' ? null : (weights.indexOf(5) >= 0 ? weights.indexOf(5) : null),
    explanationFull: String(raw.explanationFull || raw.explanation || ''),
    explanationBeginner: String(raw.explanationBeginner || ''),
    whyCorrect: String(raw.whyCorrect || ''),
    shortcutMethod: String(raw.shortcutMethod || ''),
    alternativeSolution: String(raw.alternativeSolution || ''),
    wrongChoiceExplanations: Array.isArray(raw.wrongChoiceExplanations) ? raw.wrongChoiceExplanations.slice() : [],
    commonMistakes: String(raw.commonMistakes || ''),
    keyConcept: String(raw.keyConcept || ''),
    estimatedSeconds: Number(raw.estimatedSeconds) || (category === 'TIU' ? 50 : 40),
    referenceMeta: raw.referenceMeta || null,
    reviewStatus,
    status: legacyStatus,
    authorMeta: raw.authorMeta || { author: 'Redaksi LulusAja', reviewer: null, reviewedAt: null },
    relatedQuestionIds: Array.isArray(raw.relatedQuestionIds) ? raw.relatedQuestionIds.slice() : [],
    svgAlt: raw.svgAsset ? sanitizeSvgAltText(raw.svgAlt, `Ilustrasi figural soal ${raw.id || ''}`.trim()) : '',
  };
}

function planIdempotentImport(candidates = [], existingQuestions = [], { dryRun = true } = {}) {
  const existingById = new Map(existingQuestions.map((q) => [String(q.id), q]));
  const existingByNorm = new Map(existingQuestions.map((q) => [normalizeText(q.text || q.prompt || ''), q.id]));
  const toInsert = [];
  const toSkip = [];
  const rejected = [];

  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i];
    const check = validateStandardQuestion(raw, { strictAcademic: false });
    if (!check.valid) {
      rejected.push({ row: i + 1, id: raw?.id || '', errors: check.errors });
      continue;
    }
    const id = String(raw.id);
    const norm = normalizeText(raw.text || raw.prompt || '');
    if (existingById.has(id)) {
      toSkip.push({ row: i + 1, id, reason: 'ID sudah terdaftar (idempoten).' });
      continue;
    }
    if (norm && existingByNorm.has(norm)) {
      toSkip.push({ row: i + 1, id, reason: `Teks duplikat dengan ${existingByNorm.get(norm)}.` });
      continue;
    }
    existingById.set(id, raw);
    existingByNorm.set(norm, id);
    toInsert.push(normalizeStandardQuestion({
      ...raw,
      status: 'in_review',
      reviewStatus: 'NEEDS_ACADEMIC_REVIEW',
    }));
  }

  return {
    dryRun: Boolean(dryRun),
    totalInput: candidates.length,
    insertCount: toInsert.length,
    skipCount: toSkip.length,
    rejectCount: rejected.length,
    toInsert,
    toSkip,
    rejected,
  };
}

module.exports = {
  ACADEMIC_REVIEW_STATUSES,
  LEGACY_TO_ACADEMIC_STATUS,
  ACADEMIC_TO_LEGACY_STATUS,
  SUPPORTED_QUESTION_TYPES,
  normalizeText,
  tokenizeForSimilarity,
  jaccardSimilarity,
  findNearDuplicates,
  findDuplicateOptions,
  resolveAcademicReviewStatus,
  canTransitionAcademicStatus,
  isApprovedAndPublished,
  inferQuestionType,
  sanitizeSvgAltText,
  isValidTkpWeights,
  isValidBinaryWeights,
  validateStandardQuestion,
  normalizeStandardQuestion,
  planIdempotentImport,
};
