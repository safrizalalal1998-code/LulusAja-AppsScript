'use strict';

// Phase 05 & 06 — Structured Question Bank Management, Audit Overlays,
// Editorial Workflow, Duplicate Detection, Bulk Import/Export,
// Error Reports, Post-Submit Grading, and Server-Side Answer-Key Stripping.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sanitizeText, csvEscapeCell } = require('./admin-service');
const { CPNS_PLANS } = require('./pricing');

const QUESTION_STATUSES = Object.freeze(['draft', 'in_review', 'published', 'archived']);
const PROGRAMS = Object.freeze(['cpns', 'pppk', 'school']);
const DIFFICULTIES = Object.freeze(['mudah', 'sedang', 'sulit']);
const BANK_DIR = path.join(__dirname, '..', 'data', 'question-bank');
const CUSTOM_DRAFTS_FILE = path.join(BANK_DIR, 'custom-drafts.json');
const REPORTS_FILE = path.join(BANK_DIR, 'reports.json');

const REGULATORY_PATTERN =
  /\b(UUD|UU\s+No|Perpres|Permen|PP\s+No|ASN|CPNS|PPPK|pasal\s+\d+|202[0-9]|batas\s+usia|ambang\s+batas|passing\s+grade)\b/i;

function normalizePromptText(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9\s]/g, '');
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function writeJsonSafe(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = filePath + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

function loadCollectionsMeta() {
  return readJsonSafe(path.join(BANK_DIR, 'collections.json'), {
    schemaVersion: 1,
    targetTotalCpns: 440,
    collections: [],
  });
}

function loadExistingAuditOverlays() {
  return readJsonSafe(path.join(BANK_DIR, 'existing-audit.json'), {
    defaultCollectionBySource: { seed: 'cpns-2024', diag: 'cpns-2024', skd: 'cpns-2024' },
    overlays: {},
  });
}

function isValidTkpWeights(weights) {
  if (!Array.isArray(weights) || weights.length !== 5) return false;
  const sorted = weights.slice().map(Number).sort((a, b) => a - b);
  return sorted.length === 5 && sorted[0] === 1 && sorted[1] === 2 && sorted[2] === 3 && sorted[3] === 4 && sorted[4] === 5;
}

function isValidBinaryWeights(weights) {
  if (!Array.isArray(weights) || weights.length < 4 || weights.length > 5) return false;
  const nums = weights.map(Number);
  const fives = nums.filter((w) => w === 5).length;
  const zeros = nums.filter((w) => w === 0).length;
  return fives === 1 && zeros === nums.length - 1;
}

function enrichEmbeddedQuestion(raw, source, overlayData) {
  const overlays = overlayData && overlayData.overlays ? overlayData.overlays : {};
  const defaultColl = (overlayData && overlayData.defaultCollectionBySource && overlayData.defaultCollectionBySource[source]) || 'cpns-2024';
  const id = String(raw.id || '');
  const ov = overlays[id] || {};
  const text = String(raw.q || '');
  const exp = String(raw.why || raw.e || '');
  const weights = Array.isArray(raw.w) ? raw.w.slice().map(Number) : [];
  const category = String(raw.t || raw.cat || 'TWK');
  const maxIdx = category === 'TKP' ? null : weights.indexOf(5);
  return {
    id,
    source,
    collection: ov.collection || defaultColl,
    program: 'cpns',
    category,
    subcategory: ov.subcategory || category,
    difficulty: raw.d || 'sedang',
    learningObjective: ov.learningObjective || '',
    text,
    options: Array.isArray(raw.a) ? raw.a.slice() : Array.isArray(raw.o) ? raw.o.slice() : [],
    weights,
    correctAnswerIndex: maxIdx >= 0 ? maxIdx : null,
    explanation: ov.explanationFull || exp,
    explanationShort: ov.explanationShort || exp.slice(0, 180),
    explanationFull: ov.explanationFull || exp,
    explanationBeginner: ov.explanationBeginner || exp,
    wrongChoiceExplanations: Array.isArray(ov.wrongChoiceExplanations) ? ov.wrongChoiceExplanations.slice() : [],
    commonMistakes: ov.commonMistakes || '',
    shortcutMethod: ov.shortcutMethod || '',
    estimatedSeconds: Number(ov.estimatedSeconds) || (category === 'TIU' ? 50 : 40),
    referenceMeta: ov.referenceMeta || null,
    syllabusNote: ov.syllabusNote || '',
    auditStatus: ov.auditStatus || 'audited_ok',
    svgAsset: ov.svgAsset || null,
    status: ov.status || 'published',
    version: Number(ov.version) || 1,
    history: Array.isArray(ov.history) ? ov.history.slice() : [{ version: 1, date: '2026-12-28', action: 'audited', note: 'Sumber Pratinjau.gs' }],
    regulatoryFlag: REGULATORY_PATTERN.test(text + ' ' + exp),
  };
}

function getEmbeddedBank(gas, { withOverlays = false } = {}) {
  const ctx = gas && gas.context ? gas.context : null;
  if (!ctx) return [];
  const overlayData = withOverlays ? loadExistingAuditOverlays() : null;
  const items = [];
  const push = (arr, source) => {
    if (!Array.isArray(arr)) return;
    for (const q of arr) {
      if (!q || typeof q !== 'object') continue;
      if (withOverlays) {
        items.push(enrichEmbeddedQuestion(q, source, overlayData));
      } else {
        const text = String(q.q || '');
        const exp = String(q.why || q.e || '');
        items.push({
          id: String(q.id || ''),
          source,
          program: 'cpns',
          category: String(q.t || q.cat || 'TWK'),
          difficulty: q.d || 'sedang',
          text,
          options: Array.isArray(q.a) ? q.a.slice() : Array.isArray(q.o) ? q.o.slice() : [],
          weights: Array.isArray(q.w) ? q.w.slice() : [],
          explanation: exp,
          status: 'published',
          regulatoryFlag: REGULATORY_PATTERN.test(text + ' ' + exp),
        });
      }
    }
  };
  try { push(ctx.laSeed_(), 'seed'); } catch (_) {}
  try { push(ctx.laDiag_(), 'diag'); } catch (_) {}
  try { push(ctx.laSkd_(), 'skd'); } catch (_) {}
  return items;
}

function loadBatchQuestions({ includeReviewCandidates = false } = {}) {
  if (!fs.existsSync(BANK_DIR)) return [];
  const files = fs
    .readdirSync(BANK_DIR)
    .filter((f) => /^batch-.*\.json$/i.test(f))
    .filter((f) => includeReviewCandidates || !/-(p09|p094)-/i.test(f))
    .sort();
  const out = [];
  for (const file of files) {
    const arr = readJsonSafe(path.join(BANK_DIR, file), []);
    if (!Array.isArray(arr)) continue;
    for (const q of arr) {
      if (!q || typeof q !== 'object' || !q.id) continue;
      const text = String(q.text || '');
      const exp = String(q.explanationFull || q.explanation || '');
      out.push({
        ...q,
        source: file.replace(/\.json$/i, ''),
        explanation: exp,
        explanationShort: String(q.explanationShort || exp.slice(0, 180)),
        explanationFull: exp,
        explanationBeginner: String(q.explanationBeginner || exp),
        wrongChoiceExplanations: Array.isArray(q.wrongChoiceExplanations) ? q.wrongChoiceExplanations.slice() : [],
        svgAsset: typeof q.svgAsset === 'string' && /^\/assets\/figural\/[a-z0-9_-]+\.svg$/i.test(q.svgAsset) ? q.svgAsset : null,
        regulatoryFlag: REGULATORY_PATTERN.test(text + ' ' + exp),
        status: QUESTION_STATUSES.includes(q.status) ? q.status : 'published',
        version: Number(q.version) || 1,
        history: Array.isArray(q.history) ? q.history.slice() : [],
      });
    }
  }
  return out;
}

function loadExpansionQuestions() {
  if (!fs.existsSync(BANK_DIR)) return [];
  const files = fs
    .readdirSync(BANK_DIR)
    .filter((f) => /^cpns-expansion-.*\.json$/i.test(f))
    .sort();
  const out = [];
  for (const file of files) {
    const arr = readJsonSafe(path.join(BANK_DIR, file), []);
    if (!Array.isArray(arr)) continue;
    for (const q of arr) {
      if (!q || typeof q !== 'object' || !q.id) continue;
      const text = String(q.text || '');
      const exp = String(q.explanationFull || q.explanation || '');
      out.push({
        ...q,
        source: file.replace(/\.json$/i, ''),
        explanation: exp,
        explanationShort: String(q.explanationShort || exp.slice(0, 180)),
        explanationFull: exp,
        explanationBeginner: String(q.explanationBeginner || exp),
        wrongChoiceExplanations: Array.isArray(q.wrongChoiceExplanations) ? q.wrongChoiceExplanations.slice() : [],
        svgAsset: typeof q.svgAsset === 'string' && /^\/assets\/figural\/[a-z0-9_-]+\.svg$/i.test(q.svgAsset) ? q.svgAsset : null,
        regulatoryFlag: REGULATORY_PATTERN.test(text + ' ' + exp),
        status: QUESTION_STATUSES.includes(q.status) ? q.status : 'published',
        version: Number(q.version) || 1,
        history: Array.isArray(q.history) ? q.history.slice() : [],
      });
    }
  }
  return out;
}

function loadLocalCustomDrafts() {
  const data = readJsonSafe(CUSTOM_DRAFTS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function saveLocalCustomDraft(draftInput, actor = 'owner') {
  const id = draftInput.id && /^[A-Za-z0-9_-]{3,64}$/.test(String(draftInput.id))
    ? String(draftInput.id)
    : `CUST-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();
  const list = loadLocalCustomDrafts();
  const record = {
    ...draftInput,
    id,
    source: 'custom-local',
    version: 1,
    createdAt: now,
    updatedAt: now,
    history: [{ version: 1, date: now.slice(0, 10), action: 'created', actor, note: 'Dibuat melalui panel admin' }],
  };
  list.push(record);
  writeJsonSafe(CUSTOM_DRAFTS_FILE, list);
  return record;
}

function updateLocalCustomDraft(id, patch = {}, actor = 'owner') {
  const list = loadLocalCustomDrafts();
  const idx = list.findIndex((q) => q.id === id);
  const now = new Date().toISOString();
  const safePatch = {};
  if (patch.text !== undefined) safePatch.text = sanitizeText(patch.text, 2000);
  if (patch.subcategory !== undefined) safePatch.subcategory = sanitizeText(patch.subcategory, 80);
  if (patch.explanationShort !== undefined) safePatch.explanationShort = sanitizeText(patch.explanationShort, 600);
  if (patch.explanationFull !== undefined) {
    safePatch.explanationFull = sanitizeText(patch.explanationFull, 2500);
    safePatch.explanation = safePatch.explanationFull;
  }
  if (patch.explanationBeginner !== undefined) safePatch.explanationBeginner = sanitizeText(patch.explanationBeginner, 1200);
  if (patch.shortcutMethod !== undefined) safePatch.shortcutMethod = sanitizeText(patch.shortcutMethod, 400);
  if (patch.status !== undefined && QUESTION_STATUSES.includes(patch.status)) safePatch.status = patch.status;
  if (patch.referenceMeta && typeof patch.referenceMeta === 'object') {
    safePatch.referenceMeta = {
      source: sanitizeText(patch.referenceMeta.source || '', 240),
      verifiedDate: sanitizeText(patch.referenceMeta.verifiedDate || now.slice(0, 10), 20),
      note: sanitizeText(patch.referenceMeta.note || '', 300),
    };
  }
  if (patch.collection && /^[a-z0-9-]{3,32}$/.test(String(patch.collection))) {
    safePatch.collection = String(patch.collection);
  }

  if (idx >= 0) {
    const prev = list[idx];
    const nextVersion = (Number(prev.version) || 1) + 1;
    const history = Array.isArray(prev.history) ? prev.history.slice() : [];
    history.push({
      version: nextVersion,
      date: now.slice(0, 10),
      action: 'updated',
      actor: sanitizeText(actor, 60),
      note: sanitizeText(patch.changeNote || 'Pembaruan redaksional/referensi', 180),
    });
    const updated = { ...prev, ...safePatch, version: nextVersion, updatedAt: now, history };
    list[idx] = updated;
    writeJsonSafe(CUSTOM_DRAFTS_FILE, list);
    return updated;
  }

  // Versioned override record for embedded/batch question without mutating source files
  const nextVersion = (Number(patch.baseVersion) || 1) + 1;
  const record = {
    id,
    source: 'override-local',
    isOverride: true,
    ...safePatch,
    version: nextVersion,
    updatedAt: now,
    history: [
      {
        version: nextVersion,
        date: now.slice(0, 10),
        action: 'override_created',
        actor: sanitizeText(actor, 60),
        note: sanitizeText(patch.changeNote || 'Draf revisi berversi tanpa mengubah arsip sumber', 180),
      },
    ],
  };
  list.push(record);
  writeJsonSafe(CUSTOM_DRAFTS_FILE, list);
  return record;
}

function loadStructuredBank(gas, { extraCustom = [], includeReviewCandidates = false, includeExpansion = false } = {}) {
  const embedded = getEmbeddedBank(gas, { withOverlays: true });
  const batches = loadBatchQuestions({ includeReviewCandidates });
  const expansion = includeExpansion ? loadExpansionQuestions() : [];
  const localCustom = loadLocalCustomDrafts();

  const overrideMap = new Map();
  const standaloneCustom = [];
  for (const c of [...localCustom, ...(Array.isArray(extraCustom) ? extraCustom : [])]) {
    if (!c || !c.id) continue;
    if (c.isOverride) overrideMap.set(c.id, c);
    else standaloneCustom.push(c);
  }

  const merged = [];
  for (const q of [...embedded, ...batches, ...expansion]) {
    const ov = overrideMap.get(q.id);
    if (ov) {
      merged.push({
        ...q,
        ...ov,
        id: q.id,
        options: Array.isArray(ov.options) && ov.options.length ? ov.options : q.options,
        weights: Array.isArray(ov.weights) && ov.weights.length ? ov.weights : q.weights,
        text: ov.text || q.text,
        source: q.source,
        history: [...(Array.isArray(q.history) ? q.history : []), ...(Array.isArray(ov.history) ? ov.history : [])],
      });
    } else {
      merged.push(q);
    }
  }
  const seen = new Set(merged.map((q) => q.id));
  for (const c of standaloneCustom) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    merged.push(c);
  }
  return merged;
}

function getCollectionSummary(allQuestions = []) {
  const meta = loadCollectionsMeta();
  const cpnsOnly = allQuestions.filter((q) => (q.program || 'cpns') === 'cpns');
  const collections = (meta.collections || []).map((col) => {
    const items = cpnsOnly.filter((q) => (q.collection || 'cpns-2024') === col.id);
    const byCategory = { TWK: 0, TIU: 0, TKP: 0 };
    for (const q of items) byCategory[q.category] = (byCategory[q.category] || 0) + 1;
    return {
      ...col,
      counts: { total: items.length, published: items.filter((q) => q.status === 'published').length, ...byCategory },
    };
  });
  return {
    targetTotalCpns: meta.targetTotalCpns || 440,
    totalCpns: cpnsOnly.length,
    remainingToTarget: Math.max(0, (meta.targetTotalCpns || 440) - cpnsOnly.length),
    disclaimer: meta.disclaimer || '',
    collections,
  };
}

function getBankStats(embedded = [], custom = []) {
  const ids = new Set();
  let duplicateIds = 0;
  let regulatoryFlagged = 0;
  const byCategory = {};
  const byStatus = { draft: 0, in_review: 0, published: 0, archived: 0 };

  for (const q of embedded) {
    if (ids.has(q.id)) duplicateIds += 1;
    ids.add(q.id);
    if (q.regulatoryFlag) regulatoryFlagged += 1;
    byCategory[q.category] = (byCategory[q.category] || 0) + 1;
    const st = QUESTION_STATUSES.includes(q.status) ? q.status : 'published';
    byStatus[st] += 1;
  }
  for (const q of custom) {
    if (q.isOverride) continue;
    if (q.id && ids.has(q.id)) duplicateIds += 1;
    if (q.id) ids.add(q.id);
    const st = QUESTION_STATUSES.includes(q.status) ? q.status : 'draft';
    byStatus[st] += 1;
    byCategory[q.category] = (byCategory[q.category] || 0) + 1;
    if (REGULATORY_PATTERN.test((q.text || '') + ' ' + (q.explanation || ''))) {
      regulatoryFlagged += 1;
    }
  }

  return {
    embeddedTotal: embedded.length,
    customTotal: custom.filter((c) => !c.isOverride).length,
    totalUnique: ids.size,
    duplicateIds,
    regulatoryFlagged,
    byCategory,
    byStatus,
  };
}

function validateQuestionDraft(input, existingTexts = new Set(), existingIds = new Set()) {
  const src = input && typeof input === 'object' ? input : {};
  const program = PROGRAMS.includes(src.program) ? src.program : '';
  if (!program) return { valid: false, error: 'Program harus cpns, pppk, atau school.' };

  if (src.id && existingIds.has(String(src.id))) {
    return { valid: false, error: `ID soal duplikat: ${src.id}` };
  }

  const category = sanitizeText(src.category, 32);
  if (!category) return { valid: false, error: 'Kategori soal wajib diisi.' };

  const difficulty = DIFFICULTIES.includes(src.difficulty) ? src.difficulty : 'sedang';
  const text = sanitizeText(src.text, 2000);
  if (text.length < 15) return { valid: false, error: 'Teks soal minimal 15 karakter.' };

  const norm = normalizePromptText(text);
  if (norm && existingTexts.has(norm)) {
    return { valid: false, error: 'Soal dengan teks serupa sudah terdaftar (terdeteksi duplikat).' };
  }

  const explanation = sanitizeText(src.explanationFull || src.explanation || '', 2500);
  if (explanation.length < 15) return { valid: false, error: 'Pembahasan soal minimal 15 karakter.' };

  const rawOpts = Array.isArray(src.options) ? src.options : [];
  const options = rawOpts.map((o) => sanitizeText(o, 400)).filter(Boolean);
  if (options.length < 4 || options.length > 5) {
    return { valid: false, error: 'Pilihan jawaban harus berjumlah 4 atau 5 opsi.' };
  }

  const rawWeights = Array.isArray(src.weights) ? src.weights : [];
  if (rawWeights.length !== options.length) {
    return { valid: false, error: 'Jumlah bobot nilai harus sama dengan jumlah opsi.' };
  }
  const weights = rawWeights.map((w) => Number(w));
  if (weights.some((w) => !Number.isInteger(w) || w < 0 || w > 5) || Math.max(...weights) <= 0) {
    return { valid: false, error: 'Bobot jawaban harus bilangan bulat 0–5 dengan minimal satu skor positif.' };
  }
  if (program === 'cpns' && category === 'TKP' && !isValidTkpWeights(weights)) {
    return { valid: false, error: 'Bobot TKP harus permutasi unik 1, 2, 3, 4, dan 5.' };
  }
  if (program === 'cpns' && (category === 'TWK' || category === 'TIU') && !isValidBinaryWeights(weights)) {
    return { valid: false, error: 'Bobot TWK/TIU harus tepat satu opsi bernilai 5 dan lainnya 0.' };
  }

  const status = QUESTION_STATUSES.includes(src.status) ? src.status : 'draft';
  const reference = sanitizeText(src.reference || (src.referenceMeta && src.referenceMeta.source) || '', 240);
  const collection = /^[a-z0-9-]{3,32}$/.test(String(src.collection || '')) ? String(src.collection) : 'cpns-2026';

  return {
    valid: true,
    question: {
      ...(src.id && /^[A-Za-z0-9_-]{3,64}$/.test(String(src.id)) ? { id: String(src.id) } : {}),
      collection,
      program,
      category,
      subcategory: sanitizeText(src.subcategory || category, 80),
      difficulty,
      learningObjective: sanitizeText(src.learningObjective || '', 300),
      text,
      options,
      weights,
      correctAnswerIndex: category === 'TKP' ? null : weights.indexOf(5),
      explanation,
      explanationShort: sanitizeText(src.explanationShort || explanation.slice(0, 180), 600),
      explanationFull: explanation,
      explanationBeginner: sanitizeText(src.explanationBeginner || explanation, 1200),
      wrongChoiceExplanations: Array.isArray(src.wrongChoiceExplanations)
        ? src.wrongChoiceExplanations.slice(0, 5).map((e) => sanitizeText(e, 400))
        : [],
      commonMistakes: sanitizeText(src.commonMistakes || '', 400),
      shortcutMethod: sanitizeText(src.shortcutMethod || '', 400),
      estimatedSeconds: Math.max(15, Math.min(240, Number(src.estimatedSeconds) || 40)),
      status,
      reference,
      referenceMeta: reference ? { source: reference, verifiedDate: new Date().toISOString().slice(0, 10), note: '' } : null,
      svgAsset: typeof src.svgAsset === 'string' && /^\/assets\/figural\/[a-z0-9_-]+\.svg$/i.test(src.svgAsset) ? src.svgAsset : null,
      regulatoryFlag: REGULATORY_PATTERN.test(text + ' ' + explanation),
      schemaVersion: 2,
    },
  };
}

function isValidStatusTransition(fromStatus, toStatus) {
  if (!QUESTION_STATUSES.includes(toStatus)) return false;
  if (fromStatus === toStatus) return true;
  const allowed = {
    draft: ['in_review', 'archived'],
    in_review: ['draft', 'published', 'archived'],
    published: ['archived', 'in_review'],
    archived: ['draft'],
  };
  return Boolean(allowed[fromStatus] && allowed[fromStatus].includes(toStatus));
}

function stripKeysForLearner(questions = []) {
  return questions.map((q) => ({
    id: q.id,
    collection: q.collection || 'cpns-2024',
    program: q.program || 'cpns',
    category: q.category,
    subcategory: q.subcategory || q.category,
    difficulty: q.difficulty || 'sedang',
    questionType: q.questionType || 'single_choice',
    learningObjective: q.learningObjective || '',
    estimatedSeconds: Number(q.estimatedSeconds) || 40,
    svgAsset: q.svgAsset || null,
    svgAlt: q.svgAsset && typeof q.svgAlt === 'string' && !/jawaban\s*(benar|tepat)|kunci\s*jawaban/i.test(q.svgAlt)
      ? q.svgAlt
      : (q.svgAsset ? `Ilustrasi diagram soal ${q.id}` : ''),
    syllabusNote: q.syllabusNote || '',
    text: q.text,
    options: Array.isArray(q.options) ? q.options.slice() : [],
  }));
}

function filterQuestionsForLearner(allPublished = [], { program = 'cpns', isPremium = false } = {}) {
  const safeProg = PROGRAMS.includes(program) ? program : 'cpns';
  const matching = allPublished.filter((q) => q.program === safeProg && q.status === 'published');
  const capped =
    safeProg === 'cpns' && !isPremium
      ? matching.slice(0, CPNS_PLANS.FREE.uniqueQuestionLimit)
      : matching;
  return stripKeysForLearner(capped);
}

function gradeSubmittedAnswers(allQuestions = [], submissions = []) {
  const byId = new Map(allQuestions.map((q) => [q.id, q]));
  const results = [];
  let totalScore = 0;
  let maxPossible = 0;
  let correctCount = 0;

  for (const sub of Array.isArray(submissions) ? submissions : []) {
    if (!sub || !sub.questionId) continue;
    const q = byId.get(String(sub.questionId));
    if (!q) continue;
    const idx = Number(sub.selectedIndex);
    const validIdx = Number.isInteger(idx) && idx >= 0 && idx < q.options.length;
    const earned = validIdx ? Number(q.weights[idx]) || 0 : 0;
    const isBest = earned === 5;
    totalScore += earned;
    maxPossible += 5;
    if (isBest) correctCount += 1;

    results.push({
      questionId: q.id,
      category: q.category,
      subcategory: q.subcategory || q.category,
      selectedIndex: validIdx ? idx : -1,
      score: earned,
      maxScore: 5,
      isCorrect: isBest,
      bestOptionIndex: Array.isArray(q.weights) ? q.weights.indexOf(5) : -1,
      weights: q.category === 'TKP' ? q.weights.slice() : null,
      explanationShort: q.explanationShort || q.explanation || '',
      explanationFull: q.explanationFull || q.explanation || '',
      explanationBeginner: q.explanationBeginner || q.explanation || '',
      wrongChoiceExplanations: Array.isArray(q.wrongChoiceExplanations) ? q.wrongChoiceExplanations.slice() : [],
      commonMistakes: q.commonMistakes || '',
      shortcutMethod: q.shortcutMethod || '',
      referenceMeta: q.referenceMeta || null,
    });
  }

  return {
    answeredCount: results.length,
    correctCount,
    totalScore,
    maxPossible,
    accuracy: results.length > 0 ? Math.round((correctCount / results.length) * 100) : 0,
    results,
  };
}

function findSimilarQuestions(allQuestions = [], questionId, { limit = 3, isPremium = false } = {}) {
  const published = allQuestions.filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');
  const pool = isPremium ? published : published.slice(0, CPNS_PLANS.FREE.uniqueQuestionLimit);
  const target = allQuestions.find((q) => q.id === questionId);
  if (!target) return [];

  const matches = pool
    .filter((q) => q.id !== questionId)
    .map((q) => {
      let score = 0;
      if (q.category === target.category) score += 10;
      if (q.subcategory && q.subcategory === target.subcategory) score += 20;
      if (q.difficulty === target.difficulty) score += 4;
      if (Boolean(q.svgAsset) === Boolean(target.svgAsset) && q.svgAsset) score += 6;
      return { q, score };
    })
    .filter((x) => x.score >= 10)
    .sort((a, b) => b.score - a.score);

  return stripKeysForLearner(matches.slice(0, Math.max(1, Math.min(limit, 6))).map((x) => x.q));
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseAndValidateBulkImport(format, rawContent, existingQuestions = []) {
  const existingTexts = new Set(existingQuestions.map((q) => normalizePromptText(q.text)));
  const existingIds = new Set(existingQuestions.map((q) => q.id));
  let candidates = [];

  if (format === 'json') {
    let parsed;
    try {
      parsed = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
    } catch (_) {
      return { ok: false, error: 'Format JSON tidak valid.', accepted: [], rejected: [] };
    }
    candidates = Array.isArray(parsed) ? parsed : [parsed];
  } else if (format === 'csv') {
    const lines = String(rawContent || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      return { ok: false, error: 'CSV harus memiliki baris header dan minimal 1 baris soal.', accepted: [], rejected: [] };
    }
    const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const idx = (name) => headers.indexOf(name);
    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvLine(lines[i]);
      const get = (n) => (idx(n) >= 0 ? String(cells[idx(n)] || '').trim() : '');
      candidates.push({
        id: get('id'),
        collection: get('collection') || 'cpns-2026',
        program: get('program') || 'cpns',
        category: get('category'),
        subcategory: get('subcategory'),
        difficulty: get('difficulty') || 'sedang',
        text: get('text'),
        options: [get('optiona'), get('optionb'), get('optionc'), get('optiond'), get('optione')].filter(Boolean),
        weights: get('weights').split('|').map((v) => Number(v.trim())),
        explanation: get('explanation'),
        reference: get('reference'),
        status: 'draft',
      });
    }
  } else {
    return { ok: false, error: 'Format impor harus json atau csv.', accepted: [], rejected: [] };
  }

  const accepted = [];
  const rejected = [];
  for (let i = 0; i < candidates.length; i++) {
    const check = validateQuestionDraft(candidates[i], existingTexts, existingIds);
    if (!check.valid) {
      rejected.push({ row: i + 1, id: candidates[i]?.id || '', error: check.error });
    } else {
      existingTexts.add(normalizePromptText(check.question.text));
      if (check.question.id) existingIds.add(check.question.id);
      accepted.push(check.question);
    }
  }
  return { ok: true, accepted, rejected };
}

function exportQuestionsCsv(questions = []) {
  const headers = [
    'id', 'collection', 'program', 'category', 'subcategory', 'difficulty',
    'text', 'optionA', 'optionB', 'optionC', 'optionD', 'optionE',
    'weights', 'explanation', 'reference', 'status', 'version',
  ];
  const lines = [headers.join(',')];
  for (const q of questions || []) {
    const opts = Array.isArray(q.options) ? q.options : [];
    lines.push(
      [
        q.id || '',
        q.collection || 'cpns-2024',
        q.program || 'cpns',
        q.category || '',
        q.subcategory || '',
        q.difficulty || 'sedang',
        q.text || '',
        opts[0] || '',
        opts[1] || '',
        opts[2] || '',
        opts[3] || '',
        opts[4] || '',
        Array.isArray(q.weights) ? q.weights.join('|') : '',
        q.explanationFull || q.explanation || '',
        q.referenceMeta?.source || q.reference || '',
        q.status || 'published',
        Number(q.version) || 1,
      ]
        .map(csvEscapeCell)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\n');
}

function listQuestionReports() {
  const data = readJsonSafe(REPORTS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function saveQuestionReport({ questionId, reason, details, reporterEmail = '' }) {
  const qid = sanitizeText(questionId, 64);
  const cleanReason = sanitizeText(reason, 80);
  const cleanDetails = sanitizeText(details, 800);
  if (!qid || !cleanReason) {
    return { ok: false, error: 'ID soal dan alasan laporan wajib diisi.' };
  }
  const list = listQuestionReports();
  const report = {
    id: `RPT-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    questionId: qid,
    reason: cleanReason,
    details: cleanDetails,
    reporterEmail: sanitizeText(reporterEmail, 120),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  list.unshift(report);
  writeJsonSafe(REPORTS_FILE, list.slice(0, 500));
  return { ok: true, report };
}

function resolveQuestionReport(reportId, status = 'resolved', note = '', actor = 'owner') {
  const list = listQuestionReports();
  const idx = list.findIndex((r) => r.id === reportId);
  if (idx < 0) return null;
  list[idx] = {
    ...list[idx],
    status: ['open', 'reviewing', 'resolved', 'dismissed'].includes(status) ? status : 'resolved',
    resolutionNote: sanitizeText(note, 300),
    resolvedBy: sanitizeText(actor, 60),
    resolvedAt: new Date().toISOString(),
  };
  writeJsonSafe(REPORTS_FILE, list);
  return list[idx];
}

module.exports = {
  QUESTION_STATUSES,
  PROGRAMS,
  DIFFICULTIES,
  normalizePromptText,
  loadCollectionsMeta,
  loadExistingAuditOverlays,
  loadBatchQuestions,
  loadExpansionQuestions,
  loadLocalCustomDrafts,
  saveLocalCustomDraft,
  updateLocalCustomDraft,
  loadStructuredBank,
  getCollectionSummary,
  getEmbeddedBank,
  getBankStats,
  isValidTkpWeights,
  isValidBinaryWeights,
  validateQuestionDraft,
  isValidStatusTransition,
  stripKeysForLearner,
  filterQuestionsForLearner,
  gradeSubmittedAnswers,
  findSimilarQuestions,
  parseAndValidateBulkImport,
  exportQuestionsCsv,
  listQuestionReports,
  saveQuestionReport,
  resolveQuestionReport,
};
