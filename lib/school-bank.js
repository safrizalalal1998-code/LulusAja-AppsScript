'use strict';

// Phase 08 — Professional School Education & Interactive Learning Store.
// Strictly isolated from CPNS & PPPK banks. Reuses shared helpers from
// lib/admin-service.js, lib/question-bank.js, lib/learning-engine.js, and
// deterministic math generators from lib/school-math-gen.js.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sanitizeText, csvEscapeCell } = require('./admin-service');
const { normalizePromptText } = require('./question-bank');
const {
  REVIEW_INTERVALS_DAYS,
  formatWibDateKey,
  computeNextReviewState,
  analyzeProgress,
} = require('./learning-engine');
const { MATH_DOMAINS, DOMAIN_META, generateMathQuestion, generateMathSet } = require('./school-math-gen');

const DEFAULT_BANK_DIR = path.join(__dirname, '..', 'data', 'school-bank');
const SCHOOL_LEVELS = Object.freeze(['sd', 'smp', 'sma', 'smk']);
const SCHOOL_FORMATS = Object.freeze(['single', 'multi', 'true_false', 'matching', 'ordering', 'numeric', 'subjective']);
const SCHOOL_REVIEW_STATUSES = Object.freeze(['draft', 'in_review', 'awaiting_review', 'published', 'archived']);
const SCHOOL_DIFFICULTIES = Object.freeze(['mudah', 'sedang', 'menantang']);

const CHILD_FEEDBACK = Object.freeze({
  correctTitle: 'Hebat! Jawabanmu benar.',
  correctSubtitle: 'Kamu sudah memahami konsep ini.',
  wrongTitle: 'Belum tepat. Yuk, kita pelajari caranya.',
  wrongSubtitle: 'Perhatikan langkah berikut, lalu coba lagi.',
  subjectiveTitle: 'Jawabanmu tersimpan!',
  subjectiveSubtitle: 'Soal uraian akan ditinjau oleh guru kelasmu.',
});

const BADGE_DEFS = Object.freeze([
  { id: 'first-step', title: 'Langkah Pertama', desc: 'Menyelesaikan latihan sekolah pertama.' },
  { id: 'streak-3', title: 'Rajin 3 Hari', desc: 'Belajar selama 3 hari berbeda.' },
  { id: 'game-explorer', title: 'Penjelajah Gim', desc: 'Mencoba minimal 2 mini-game edukatif.' },
  { id: 'quiz-star', title: 'Bintang Latihan', desc: 'Meraih nilai 80% atau lebih pada satu sesi.' },
  { id: 'math-builder', title: 'Jagoan Hitung', desc: 'Menyelesaikan 5 soal matematika.' },
  { id: 'keeper', title: 'Kolektor Ilmu', desc: 'Menyimpan minimal 1 soal untuk diulang.' },
]);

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
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

function safeUserKey(rawKey) {
  const cleaned = String(rawKey || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, 96);
  return cleaned || 'guest';
}

function generateShortCode(prefix = 'LA', len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return prefix ? `${prefix}-${out}` : out;
}

function phaseForGrade(grade) {
  const g = Math.max(1, Math.min(13, Number(grade) || 1));
  if (g <= 2) return 'A';
  if (g <= 4) return 'B';
  if (g <= 6) return 'C';
  if (g <= 9) return 'D';
  if (g === 10) return 'E';
  return 'F';
}

function ageBandForLevel(level) {
  if (level === 'sd') return 'sd';
  if (level === 'smp') return 'smp';
  return 'sma';
}

function arraysEqualOrdered(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Number(a[i]) !== Number(b[i])) return false;
  }
  return true;
}

function setsEqualNumeric(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  const sa = Array.from(new Set(a.map(Number).filter(Number.isInteger))).sort((x, y) => x - y);
  const sb = Array.from(new Set(b.map(Number).filter(Number.isInteger))).sort((x, y) => x - y);
  return arraysEqualOrdered(sa, sb);
}

function createSchoolStore({ baseDir = DEFAULT_BANK_DIR, runtimeDir = null } = {}) {
  const dataDir = runtimeDir || baseDir;
  const files = {
    taxonomy: path.join(baseDir, 'taxonomy.json'),
    modules: path.join(baseDir, 'modules.json'),
    taxonomyOverrides: path.join(dataDir, 'overrides-taxonomy.json'),
    custom: path.join(dataDir, 'custom-school.json'),
    preferences: path.join(dataDir, 'preferences-school.json'),
    attempts: path.join(dataDir, 'attempts-school.json'),
    games: path.join(dataDir, 'games-school.json'),
    reports: path.join(dataDir, 'reports-school.json'),
    teachers: path.join(dataDir, 'teachers.json'),
    classrooms: path.join(dataDir, 'classrooms.json'),
    assignments: path.join(dataDir, 'assignments.json'),
    submissions: path.join(dataDir, 'submissions.json'),
    guardianCodes: path.join(dataDir, 'guardian-codes.json'),
    guardianLinks: path.join(dataDir, 'guardian-links.json'),
    audit: path.join(dataDir, 'audit-school.json'),
  };

  function appendAudit(actor, action, targetId = '', note = '') {
    const list = readJsonSafe(files.audit, []);
    list.unshift({
      id: `SAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      actor: sanitizeText(actor || 'system', 80),
      action: sanitizeText(action, 64),
      targetId: sanitizeText(targetId, 80),
      note: sanitizeText(note, 260),
      createdAt: new Date().toISOString(),
    });
    writeJsonSafe(files.audit, list.slice(0, 300));
  }

  function listAudit(limit = 50) {
    return readJsonSafe(files.audit, []).slice(0, Math.min(200, Math.max(1, Number(limit) || 50)));
  }

  function loadTaxonomy() {
    const base = readJsonSafe(files.taxonomy, {
      schemaVersion: 1,
      curriculumVersion: 'CP-BSKAP-046-2025',
      targetTotal: 600,
      editorialTargets: { sd: 240, smp: 150, sma: 150, smk: 60 },
      disclaimer: 'Platform belajar independen — bukan layanan resmi pemerintah.',
      references: [],
      levels: [],
      madrasahSubjects: [],
      miniGames: [],
    });
    const ov = readJsonSafe(files.taxonomyOverrides, {
      curriculumVersion: null,
      disabledGames: {},
      addedSubjects: {},
    });
    const levels = (base.levels || []).map((lv) => {
      const extras = Array.isArray(ov.addedSubjects?.[lv.id]) ? ov.addedSubjects[lv.id] : [];
      const subjects = Array.from(new Set([...(lv.subjects || []), ...extras]));
      return { ...lv, subjects };
    });
    const miniGames = (base.miniGames || []).map((g) => ({
      ...g,
      enabled: Object.prototype.hasOwnProperty.call(ov.disabledGames || {}, g.id)
        ? !ov.disabledGames[g.id]
        : Boolean(g.enabled),
    }));
    return {
      ...base,
      curriculumVersion: ov.curriculumVersion || base.curriculumVersion,
      levels,
      miniGames,
      mathDomains: MATH_DOMAINS.map((id) => ({ id, ...DOMAIN_META[id] })),
    };
  }

  function updateTaxonomyOverride(patch = {}, actor = 'owner') {
    const ov = readJsonSafe(files.taxonomyOverrides, { curriculumVersion: null, disabledGames: {}, addedSubjects: {} });
    if (patch.curriculumVersion) {
      ov.curriculumVersion = sanitizeText(patch.curriculumVersion, 60);
    }
    if (patch.gameId && typeof patch.enabled === 'boolean') {
      ov.disabledGames[sanitizeText(patch.gameId, 48)] = !patch.enabled;
    }
    if (patch.level && SCHOOL_LEVELS.includes(patch.level) && patch.addSubject) {
      const subj = sanitizeText(patch.addSubject, 64);
      if (subj) {
        if (!Array.isArray(ov.addedSubjects[patch.level])) ov.addedSubjects[patch.level] = [];
        if (!ov.addedSubjects[patch.level].includes(subj)) ov.addedSubjects[patch.level].push(subj);
      }
    }
    writeJsonSafe(files.taxonomyOverrides, ov);
    appendAudit(actor, 'taxonomy_update', patch.gameId || patch.level || 'curriculum', JSON.stringify(patch).slice(0, 180));
    return { ok: true, taxonomy: loadTaxonomy() };
  }

  function loadModules({ level = '', grade = null, subject = '', major = '' } = {}) {
    const list = readJsonSafe(files.modules, []);
    return (Array.isArray(list) ? list : []).filter((m) => {
      if (level && m.level !== level) return false;
      if (grade && Number(m.grade) !== Number(grade)) return false;
      if (subject && m.subject !== subject) return false;
      if (major && m.major && m.major !== major) return false;
      return true;
    });
  }

  function loadBatchQuestions() {
    if (!fs.existsSync(baseDir)) return [];
    const batchFiles = fs.readdirSync(baseDir).filter((f) => /^batch-.*\.json$/i.test(f)).sort();
    const out = [];
    for (const file of batchFiles) {
      const arr = readJsonSafe(path.join(baseDir, file), []);
      if (!Array.isArray(arr)) continue;
      for (const q of arr) {
        if (!q || typeof q !== 'object' || !q.id) continue;
        const reviewStatus = SCHOOL_REVIEW_STATUSES.includes(q.reviewStatus) ? q.reviewStatus : 'draft';
        out.push({
          ...q,
          program: 'school',
          source: file.replace(/\.json$/i, ''),
          reviewStatus,
          contentVersion: Number(q.contentVersion) || 1,
          isGenerated: false,
        });
      }
    }
    return out;
  }

  function loadCustomRecords() {
    const list = readJsonSafe(files.custom, []);
    return Array.isArray(list) ? list : [];
  }

  function loadBank() {
    const batches = loadBatchQuestions();
    const customs = loadCustomRecords();
    const overrideMap = new Map();
    const standalone = [];
    for (const rec of customs) {
      if (!rec || !rec.id) continue;
      if (rec.isOverride) overrideMap.set(rec.id, rec);
      else standalone.push(rec);
    }
    const merged = batches.map((base) => {
      const ov = overrideMap.get(base.id);
      return ov ? { ...base, ...ov, id: base.id, program: 'school', isGenerated: false } : base;
    });
    const seen = new Set(merged.map((q) => q.id));
    for (const s of standalone) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        merged.push({ ...s, program: 'school', isGenerated: false });
      }
    }
    return merged;
  }

  function getStats() {
    const tax = loadTaxonomy();
    const bank = loadBank();
    const byLevel = { sd: 0, smp: 0, sma: 0, smk: 0 };
    const byStatus = { draft: 0, in_review: 0, awaiting_review: 0, published: 0, archived: 0 };
    const byFormat = {};
    const bySubject = {};
    let madrasahCount = 0;
    let tkaCount = 0;
    const ids = new Set();
    let duplicateIds = 0;

    for (const q of bank) {
      if (ids.has(q.id)) duplicateIds += 1;
      ids.add(q.id);
      if (byLevel[q.level] !== undefined) byLevel[q.level] += 1;
      const st = SCHOOL_REVIEW_STATUSES.includes(q.reviewStatus) ? q.reviewStatus : 'draft';
      byStatus[st] += 1;
      byFormat[q.format || 'single'] = (byFormat[q.format || 'single'] || 0) + 1;
      bySubject[q.subject || 'Umum'] = (bySubject[q.subject || 'Umum'] || 0) + 1;
      if (q.madrasahOnly) madrasahCount += 1;
      if (q.tkaPrep) tkaCount += 1;
    }

    const targets = tax.editorialTargets || { sd: 240, smp: 150, sma: 150, smk: 60 };
    const targetTotal = Number(tax.targetTotal) || 600;
    const editorialProgress = Object.entries(targets).map(([level, target]) => {
      const items = bank.filter((q) => q.level === level && !q.madrasahOnly);
      const madrasahItems = bank.filter((q) => q.level === level && q.madrasahOnly);
      return {
        level,
        current: items.length,
        published: items.filter((q) => q.reviewStatus === 'published').length,
        madrasahAwaitingReview: madrasahItems.length,
        target: Number(target),
        remaining: Math.max(0, Number(target) - items.length),
      };
    });

    return {
      totalEditorial: bank.length,
      publishedEditorial: byStatus.published,
      awaitingReview: byStatus.awaiting_review,
      madrasahCount,
      tkaCount,
      targetTotal,
      remainingToTarget: Math.max(0, targetTotal - bank.length),
      duplicateIds,
      byLevel,
      byStatus,
      byFormat,
      bySubject,
      editorialProgress,
      generatedMathDomainsCount: MATH_DOMAINS.length,
      generatedMathNote: 'Soal generator matematika bersifat deterministik dan dihitung terpisah dari target 600 soal editorial.',
    };
  }

  function validateQuestionInput(input, existingTexts = new Set(), existingIds = new Set()) {
    const src = input && typeof input === 'object' ? input : {};
    const level = SCHOOL_LEVELS.includes(src.level) ? src.level : '';
    if (!level) return { valid: false, error: 'Jenjang wajib sd, smp, sma, atau smk.' };
    const grade = Number(src.grade);
    if (!Number.isInteger(grade) || grade < 1 || grade > 13) {
      return { valid: false, error: 'Kelas harus berupa angka 1 sampai 13.' };
    }
    const format = SCHOOL_FORMATS.includes(src.format) ? src.format : 'single';
    const prompt = sanitizeText(src.prompt, 2000);
    if (prompt.length < 10) return { valid: false, error: 'Pertanyaan minimal 10 karakter.' };
    const norm = normalizePromptText(prompt);
    if (norm && existingTexts.has(norm)) {
      return { valid: false, error: 'Pertanyaan serupa sudah terdaftar (terdeteksi duplikat).' };
    }
    if (src.id && existingIds.has(String(src.id))) {
      return { valid: false, error: `ID soal sekolah duplikat: ${src.id}` };
    }
    const explanation = sanitizeText(src.explanation, 2000);
    if (explanation.length < 10) return { valid: false, error: 'Pembahasan minimal 10 karakter.' };

    const isMadrasah = Boolean(src.madrasahOnly);
    let reviewStatus = SCHOOL_REVIEW_STATUSES.includes(src.reviewStatus) ? src.reviewStatus : 'draft';
    if (isMadrasah && reviewStatus === 'published' && !src.academicReviewerVerified) {
      reviewStatus = 'awaiting_review';
    }

    const options = Array.isArray(src.options)
      ? format === 'matching'
        ? src.options.map((p) => ({ left: sanitizeText(p?.left, 160), right: sanitizeText(p?.right, 160) })).filter((p) => p.left && p.right)
        : src.options.map((o) => sanitizeText(o, 400)).filter(Boolean)
      : [];

    if ((format === 'single' || format === 'multi' || format === 'ordering') && options.length < 2) {
      return { valid: false, error: 'Format ini memerlukan minimal 2 pilihan jawaban.' };
    }
    if (format === 'true_false' && options.length !== 2) {
      return { valid: false, error: 'Format Benar/Salah wajib memiliki 2 opsi.' };
    }

    return {
      valid: true,
      question: {
        ...(src.id && /^[A-Za-z0-9_-]{3,64}$/.test(String(src.id)) ? { id: String(src.id) } : {}),
        program: 'school',
        level,
        grade,
        phase: src.phase || phaseForGrade(grade),
        major: src.major ? sanitizeText(src.major, 24).toLowerCase() : undefined,
        madrasahOnly: isMadrasah,
        rtl: Boolean(src.rtl),
        tkaPrep: Boolean(src.tkaPrep),
        subject: sanitizeText(src.subject || 'Umum', 80),
        chapter: sanitizeText(src.chapter || 'Umum', 100),
        learningOutcome: sanitizeText(src.learningOutcome || '', 300),
        competency: sanitizeText(src.competency || src.subject || 'Umum', 80),
        cognitiveLevel: sanitizeText(src.cognitiveLevel || 'Memahami', 40),
        difficulty: SCHOOL_DIFFICULTIES.includes(src.difficulty) ? src.difficulty : 'sedang',
        format,
        prompt,
        options,
        correctAnswer: src.correctAnswer,
        explanation,
        simpleExplanation: sanitizeText(src.simpleExplanation || explanation, 1200),
        commonMistake: sanitizeText(src.commonMistake || '', 400),
        recommendation: sanitizeText(src.recommendation || '', 300),
        reference: sanitizeText(src.reference || 'Latihan orisinal LulusAja Sekolah', 240),
        curriculumVersion: sanitizeText(src.curriculumVersion || 'CP-BSKAP-046-2025', 60),
        contentVersion: 1,
        reviewStatus,
      },
    };
  }

  function createQuestion(input, actor = 'owner', { ownerTeacherUid = '' } = {}) {
    const bank = loadBank();
    const existingTexts = new Set(bank.map((q) => normalizePromptText(q.text || q.prompt)));
    const existingIds = new Set(bank.map((q) => q.id));
    const check = validateQuestionInput(input, existingTexts, existingIds);
    if (!check.valid) return { ok: false, error: check.error };
    const now = new Date().toISOString();
    const id = check.question.id || `SCH-CUS-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const record = {
      ...check.question,
      id,
      source: ownerTeacherUid ? 'teacher-custom' : 'admin-custom',
      createdBy: sanitizeText(ownerTeacherUid || actor, 80),
      createdAt: now,
      updatedAt: now,
      isGenerated: false,
    };
    const customs = loadCustomRecords();
    customs.push(record);
    writeJsonSafe(files.custom, customs);
    appendAudit(actor, 'question_create', id, `${record.level} K${record.grade} ${record.subject}`);
    return { ok: true, question: record };
  }

  function updateQuestionStatus(id, nextStatus, { actor = 'owner', academicReviewerVerified = false, reviewerName = '' } = {}) {
    if (!SCHOOL_REVIEW_STATUSES.includes(nextStatus)) {
      return { ok: false, error: 'Status tinjauan tidak valid.' };
    }
    const bank = loadBank();
    const current = bank.find((q) => q.id === id);
    if (!current) return { ok: false, error: 'Soal sekolah tidak ditemukan.' };
    if (
      current.madrasahOnly &&
      nextStatus === 'published' &&
      !(academicReviewerVerified && sanitizeText(reviewerName, 80).length >= 3)
    ) {
      return {
        ok: false,
        code: 'ACADEMIC_REVIEW_REQUIRED',
        error: 'Soal Madrasah/keagamaan wajib diverifikasi peninjau akademik (nama & centang verifikasi) sebelum dipublikasikan.',
      };
    }
    const customs = loadCustomRecords();
    const idx = customs.findIndex((c) => c.id === id);
    const now = new Date().toISOString();
    const patch = {
      reviewStatus: nextStatus,
      contentVersion: (Number(current.contentVersion) || 1) + 1,
      updatedAt: now,
      ...(academicReviewerVerified && reviewerName ? { academicReviewerName: sanitizeText(reviewerName, 80), verifiedAt: now.slice(0, 10) } : {}),
    };
    if (idx >= 0) {
      customs[idx] = { ...customs[idx], ...patch };
    } else {
      customs.push({ id, isOverride: true, ...patch });
    }
    writeJsonSafe(files.custom, customs);
    appendAudit(actor, 'question_status', id, `Status -> ${nextStatus}`);
    return { ok: true, question: { ...current, ...patch } };
  }

  function stripKeysForLearner(questions = []) {
    return questions.map((q) => {
      const out = {
        id: q.id,
        isGenerated: Boolean(q.isGenerated),
        level: q.level,
        grade: q.grade,
        phase: q.phase || phaseForGrade(q.grade),
        major: q.major || null,
        madrasahOnly: Boolean(q.madrasahOnly),
        rtl: Boolean(q.rtl),
        tkaPrep: Boolean(q.tkaPrep),
        subject: q.subject,
        chapter: q.chapter,
        learningOutcome: q.learningOutcome || '',
        competency: q.competency || q.subject,
        cognitiveLevel: q.cognitiveLevel || 'Memahami',
        difficulty: q.difficulty || 'sedang',
        format: q.format || 'single',
        prompt: q.prompt,
        visual: q.visual || null,
        curriculumVersion: q.curriculumVersion || 'CP-BSKAP-046-2025',
      };
      if (q.format === 'matching' && Array.isArray(q.options)) {
        out.matchingLeft = q.options.map((p) => p.left);
        // Deterministic rotated right list so it isn't always trivially aligned
        const rights = q.options.map((p) => p.right);
        out.matchingRight = rights.length > 1 ? [...rights.slice(1), rights[0]] : rights;
        out.options = [];
      } else {
        out.options = Array.isArray(q.options) ? q.options.slice() : [];
      }
      return out;
    });
  }

  function getLearnerPool({
    level = '',
    grade = null,
    subject = '',
    major = '',
    difficulty = '',
    includeMadrasah = false,
    onlyTka = false,
    onlyIds = null,
  } = {}) {
    return loadBank().filter((q) => {
      // Strict quality gate: learners ONLY receive published editorial items!
      if (q.reviewStatus !== 'published') return false;
      if (q.madrasahOnly && !includeMadrasah) return false;
      if (level && q.level !== level) return false;
      if (grade && Number(q.grade) !== Number(grade)) return false;
      if (subject && q.subject !== subject) return false;
      if (major && q.major && q.major !== major) return false;
      if (difficulty && q.difficulty !== difficulty) return false;
      if (onlyTka && !q.tkaPrep) return false;
      if (onlyIds instanceof Set && !onlyIds.has(q.id)) return false;
      return true;
    });
  }

  function getPreferences(userKey) {
    const all = readJsonSafe(files.preferences, {});
    const saved = all[safeUserKey(userKey)] || {};
    return {
      onboarded: Boolean(saved.onboarded),
      displayName: saved.displayName || '',
      level: SCHOOL_LEVELS.includes(saved.level) ? saved.level : '',
      grade: Number.isInteger(Number(saved.grade)) && Number(saved.grade) >= 1 && Number(saved.grade) <= 13 ? Number(saved.grade) : null,
      major: typeof saved.major === 'string' ? saved.major : '',
      includeMadrasah: Boolean(saved.includeMadrasah),
      weeklyGoal: Math.max(3, Math.min(30, Number(saved.weeklyGoal) || 5)),
      savedIds: Array.isArray(saved.savedIds) ? saved.savedIds : [],
      understoodIds: Array.isArray(saved.understoodIds) ? saved.understoodIds : [],
      updatedAt: saved.updatedAt || null,
    };
  }

  function savePreferences(userKey, patch = {}) {
    const all = readJsonSafe(files.preferences, {});
    const key = safeUserKey(userKey);
    const prev = getPreferences(key);
    const nextLevel = patch.level !== undefined && SCHOOL_LEVELS.includes(patch.level) ? patch.level : prev.level;
    let nextGrade = prev.grade;
    if (patch.grade !== undefined) {
      const g = Number(patch.grade);
      if (Number.isInteger(g) && g >= 1 && g <= 13) nextGrade = g;
    }
    const nextMajor = patch.major !== undefined ? sanitizeText(patch.major, 24).toLowerCase() : prev.major;
    const savedIds = Array.isArray(patch.savedIds)
      ? Array.from(new Set(patch.savedIds.map((x) => sanitizeText(x, 64)).filter(Boolean))).slice(0, 300)
      : prev.savedIds;
    const understoodIds = Array.isArray(patch.understoodIds)
      ? Array.from(new Set(patch.understoodIds.map((x) => sanitizeText(x, 64)).filter(Boolean))).slice(0, 300)
      : prev.understoodIds;

    const record = {
      onboarded: Boolean(patch.onboarded !== undefined ? patch.onboarded : (prev.onboarded || (nextLevel && nextGrade))),
      displayName: patch.displayName !== undefined ? sanitizeText(patch.displayName, 80) : prev.displayName,
      level: nextLevel,
      grade: nextGrade,
      major: nextLevel === 'smk' ? nextMajor : '',
      includeMadrasah: patch.includeMadrasah !== undefined ? Boolean(patch.includeMadrasah) : prev.includeMadrasah,
      weeklyGoal: patch.weeklyGoal !== undefined ? Math.max(3, Math.min(30, Number(patch.weeklyGoal) || 5)) : prev.weeklyGoal,
      savedIds,
      understoodIds,
      updatedAt: new Date().toISOString(),
    };
    all[key] = record;
    writeJsonSafe(files.preferences, all);
    // Changing grade/level NEVER deletes historical attempts or review state!
    return record;
  }

  function resolveQuestionByIdOrGenerated(qid) {
    const id = String(qid || '');
    if (id.startsWith('MGEN-')) {
      // Format: MGEN-<DOM3>-G<GRADE>-<SEED>
      const m = /^MGEN-([A-Z]{3})-G(\d{1,2})-(\d+)$/.exec(id);
      if (!m) return null;
      const dom = MATH_DOMAINS.find((d) => d.slice(0, 3).toUpperCase() === m[1]);
      if (!dom) return null;
      return generateMathQuestion({ domain: dom, grade: Number(m[2]), seed: Number(m[3]) });
    }
    return loadBank().find((q) => q.id === id) || null;
  }

  function evaluateSingleAnswer(q, sub) {
    const fmt = q.format || 'single';
    if (fmt === 'subjective') {
      return {
        isCorrect: null,
        pendingReview: true,
        score: 0,
        maxScore: 1,
        submittedText: sanitizeText(sub.answerText || sub.answer || '', 1500),
      };
    }
    if (fmt === 'numeric') {
      const expected = Number(q.correctAnswer);
      const raw = String(sub.answer !== undefined ? sub.answer : sub.answerText || '').trim().replace(',', '.');
      const got = Number(raw);
      const ok = raw !== '' && Number.isFinite(got) && Math.abs(got - expected) < 0.001;
      return { isCorrect: ok, pendingReview: false, score: ok ? 1 : 0, maxScore: 1, selectedDisplay: raw || 'Kosong' };
    }
    if (fmt === 'multi') {
      const picked = Array.isArray(sub.selectedIndices) ? sub.selectedIndices : [];
      const ok = setsEqualNumeric(picked, q.correctAnswer);
      return { isCorrect: ok, pendingReview: false, score: ok ? 1 : 0, maxScore: 1, selectedIndices: picked };
    }
    if (fmt === 'ordering') {
      const picked = Array.isArray(sub.order) ? sub.order : [];
      const ok = arraysEqualOrdered(picked, q.correctAnswer);
      return { isCorrect: ok, pendingReview: false, score: ok ? 1 : 0, maxScore: 1, order: picked };
    }
    if (fmt === 'matching') {
      const pairs = sub.matches && typeof sub.matches === 'object' ? sub.matches : {};
      const expected = q.correctAnswer && typeof q.correctAnswer === 'object' ? q.correctAnswer : {};
      const keys = Object.keys(expected);
      const ok = keys.length > 0 && keys.every((k) => String(pairs[k] || '').trim() === String(expected[k]).trim());
      return { isCorrect: ok, pendingReview: false, score: ok ? 1 : 0, maxScore: 1, matches: pairs };
    }
    // single / true_false
    const idx = Number(sub.selectedIndex);
    const valid = Number.isInteger(idx) && idx >= 0 && idx < (q.options || []).length;
    const ok = valid && idx === Number(q.correctAnswer);
    return { isCorrect: ok, pendingReview: false, score: ok ? 1 : 0, maxScore: 1, selectedIndex: valid ? idx : -1 };
  }

  function gradeSubmissions({ userKey = 'guest', mode = 'latihan', submissions = [], durationSec = 0, subject = '', record = true }) {
    const nowMs = Date.now();
    const allAttempts = readJsonSafe(files.attempts, {});
    const key = safeUserKey(userKey);
    const userState = allAttempts[key] || { attempts: [], reviews: {} };
    const prefs = getPreferences(key);

    const results = [];
    const answersForEngine = [];
    let correctCount = 0;
    let gradedCount = 0;
    let pendingReviewCount = 0;

    for (const sub of Array.isArray(submissions) ? submissions.slice(0, 60) : []) {
      if (!sub || !sub.questionId) continue;
      const q = resolveQuestionByIdOrGenerated(sub.questionId);
      if (!q || (!q.isGenerated && q.reviewStatus !== 'published')) continue;

      const ev = evaluateSingleAnswer(q, sub);
      if (ev.pendingReview) {
        pendingReviewCount += 1;
      } else {
        gradedCount += 1;
        if (ev.isCorrect) correctCount += 1;
      }

      if (!ev.pendingReview && record) {
        const prevRev = userState.reviews[q.id] || null;
        const nextRev = computeNextReviewState(prevRev, {
          program: 'school',
          questionId: q.id,
          category: q.subject,
          isCorrect: ev.isCorrect,
          nowMs,
        });
        nextRev.subcategory = q.chapter || q.competency || q.subject;
        nextRev.prompt = q.prompt;
        nextRev.grade = q.grade;
        nextRev.level = q.level;
        userState.reviews[q.id] = nextRev;
      }

      answersForEngine.push({
        questionId: q.id,
        category: q.subject,
        subcategory: q.competency || q.chapter || q.subject,
        correct: Boolean(ev.isCorrect),
        score: ev.score,
        maxScore: ev.maxScore,
      });

      results.push({
        questionId: q.id,
        isGenerated: Boolean(q.isGenerated),
        subject: q.subject,
        chapter: q.chapter,
        format: q.format || 'single',
        isCorrect: ev.isCorrect,
        pendingReview: ev.pendingReview,
        score: ev.score,
        maxScore: ev.maxScore,
        correctAnswer: ev.pendingReview ? null : q.correctAnswer,
        correctLabel: q.format === 'single' || q.format === 'true_false'
          ? (q.options || [])[Number(q.correctAnswer)] || String(q.correctAnswer)
          : q.format === 'numeric'
            ? String(q.correctAnswer)
            : q.format === 'multi'
              ? (q.correctAnswer || []).map((i) => q.options[i]).filter(Boolean).join(', ')
              : q.format === 'ordering'
                ? (q.correctAnswer || []).map((i) => q.options[i]).filter(Boolean).join(' → ')
                : q.format === 'matching'
                  ? Object.entries(q.correctAnswer || {}).map(([k, v]) => `${k} = ${v}`).join('; ')
                  : 'Menunggu tinjauan guru',
        feedbackTitle: ev.pendingReview
          ? CHILD_FEEDBACK.subjectiveTitle
          : ev.isCorrect
            ? CHILD_FEEDBACK.correctTitle
            : CHILD_FEEDBACK.wrongTitle,
        feedbackSubtitle: ev.pendingReview
          ? CHILD_FEEDBACK.subjectiveSubtitle
          : ev.isCorrect
            ? CHILD_FEEDBACK.correctSubtitle
            : CHILD_FEEDBACK.wrongSubtitle,
        explanation: q.explanation,
        simpleExplanation: q.simpleExplanation || q.explanation,
        commonMistake: q.commonMistake || '',
        recommendation: q.recommendation || '',
        submittedText: ev.submittedText || '',
      });
    }

    const pct = gradedCount > 0 ? Math.round((correctCount / gradedCount) * 100) : 0;
    let attemptId = '';
    if (results.length > 0 && record) {
      attemptId = `ATTS-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;
      const attempt = {
        id: attemptId,
        program: 'school',
        level: prefs.level || (results[0] && results[0].level) || 'sd',
        grade: prefs.grade || null,
        major: prefs.major || '',
        subject: subject || (results[0] && results[0].subject) || 'Campuran',
        mode: sanitizeText(mode, 24) || 'latihan',
        answeredCount: results.length,
        gradedCount,
        pendingReviewCount,
        correctCount,
        totalScore: correctCount,
        maxPossible: gradedCount,
        percentage: pct,
        durationSec: Math.max(0, Number(durationSec) || 0),
        finished: true,
        answers: answersForEngine,
        dayKey: formatWibDateKey(nowMs),
        updatedAt: new Date(nowMs).toISOString(),
      };
      userState.attempts.unshift(attempt);
      userState.attempts = userState.attempts.slice(0, 150);
      allAttempts[key] = userState;
      writeJsonSafe(files.attempts, allAttempts);
    }

    return {
      attemptId,
      answeredCount: results.length,
      gradedCount,
      pendingReviewCount,
      correctCount,
      percentage: pct,
      results,
      feedbackMeta: CHILD_FEEDBACK,
    };
  }

  function recordGameResult(userKey, { gameId, score = 0, maxScore = 5, durationSec = 0 } = {}) {
    const cleanGame = sanitizeText(gameId, 48);
    if (!cleanGame) return { ok: false, error: 'ID permainan tidak valid.' };
    const all = readJsonSafe(files.games, {});
    const key = safeUserKey(userKey);
    const list = Array.isArray(all[key]) ? all[key] : [];
    const entry = {
      id: `GM-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      gameId: cleanGame,
      score: Math.max(0, Math.min(1000, Number(score) || 0)),
      maxScore: Math.max(1, Math.min(1000, Number(maxScore) || 5)),
      durationSec: Math.max(0, Number(durationSec) || 0),
      dayKey: formatWibDateKey(Date.now()),
      createdAt: new Date().toISOString(),
    };
    list.unshift(entry);
    all[key] = list.slice(0, 100);
    writeJsonSafe(files.games, all);
    return { ok: true, entry };
  }

  function computeBadges(prefs, attempts, gameEntries) {
    const distinctDays = new Set([
      ...attempts.map((a) => a.dayKey),
      ...gameEntries.map((g) => g.dayKey),
    ].filter(Boolean));
    const distinctGames = new Set(gameEntries.map((g) => g.gameId));
    const mathCount = attempts
      .filter((a) => String(a.subject || '').toLowerCase().includes('matematika'))
      .reduce((s, a) => s + (Number(a.answeredCount) || 0), 0);
    const bestPct = attempts.reduce((m, a) => Math.max(m, Number(a.percentage) || 0), 0);

    const checks = {
      'first-step': attempts.length >= 1,
      'streak-3': distinctDays.size >= 3,
      'game-explorer': distinctGames.size >= 2,
      'quiz-star': bestPct >= 80,
      'math-builder': mathCount >= 5,
      keeper: (prefs.savedIds || []).length >= 1,
    };
    return BADGE_DEFS.map((b) => ({ ...b, earned: Boolean(checks[b.id]) }));
  }

  function buildStudentDashboard(userKey, { nowMs = Date.now(), studentUid = '' } = {}) {
    const tax = loadTaxonomy();
    const prefs = getPreferences(userKey);
    const allAttempts = readJsonSafe(files.attempts, {});
    const userState = allAttempts[safeUserKey(userKey)] || { attempts: [], reviews: {} };
    const attempts = userState.attempts || [];
    const reviewItems = Object.values(userState.reviews || {});
    const allGames = readJsonSafe(files.games, {});
    const gameEntries = allGames[safeUserKey(userKey)] || [];

    const analysis = analyzeProgress({
      program: 'school',
      attempts,
      reviewItems,
      dailyLogs: attempts.map((a) => ({ dayKey: a.dayKey, completed: a.finished, answers: a.answers })),
      nowMs,
    });

    const weekStart = formatWibDateKey(nowMs - 6 * 24 * 3600 * 1000);
    const weeklyDone = attempts.filter((a) => a.dayKey >= weekStart).length;
    const totalExercises = attempts.reduce((s, a) => s + (Number(a.answeredCount) || 0), 0);
    const avgPct = attempts.length
      ? Math.round(attempts.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / attempts.length)
      : 0;

    // Positive, child-safe recommendations (no shaming language!)
    const mistakes = reviewItems
      .filter((r) => r.lastResult === 'mistake')
      .sort((a, b) => String(b.lastReviewedAt || '').localeCompare(String(a.lastReviewedAt || '')))
      .slice(0, 8);

    const subjectStats = {};
    for (const att of attempts) {
      for (const ans of att.answers || []) {
        const s = ans.category || att.subject || 'Umum';
        if (!subjectStats[s]) subjectStats[s] = { subject: s, correct: 0, total: 0 };
        subjectStats[s].total += 1;
        if (ans.correct) subjectStats[s].correct += 1;
      }
    }
    const topicMastery = Object.values(subjectStats).map((s) => {
      const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
      return { ...s, pct, status: pct >= 80 ? 'Hebat' : pct >= 60 ? 'Terus Berlatih' : 'Yuk Kita Ulang Pelan-pelan' };
    });

    const strengths = topicMastery.filter((t) => t.pct >= 75).map((t) => `${t.subject} (${t.pct}%)`);
    const improvements = topicMastery.filter((t) => t.pct < 75).map((t) => `${t.subject} (${t.pct}%)`);

    const positiveRecommendations = [];
    if (analysis.dueReviewCount > 0) {
      positiveRecommendations.push(`Ada ${analysis.dueReviewCount} soal yang siap diulang hari ini agar ingatanmu makin kuat!`);
    }
    if (improvements.length) {
      positiveRecommendations.push(`Yuk pelajari kembali materi ${improvements[0].split(' (')[0]} dengan langkah sederhana dan santai.`);
    }
    if (!attempts.length) {
      positiveRecommendations.push('Mulai dari 1 modul singkat atau 5 soal latihan sesuai kelasmu — pasti seru!');
    } else if (!improvements.length && avgPct >= 80) {
      positiveRecommendations.push('Keren sekali! Coba tantangan level berikutnya atau mainkan mini-game edukatif.');
    }

    // Active classroom assignments for this student (if enrolled)
    const studentAssignments = studentUid ? listStudentAssignments(studentUid) : [];
    const activeLevelMeta = (tax.levels || []).find((l) => l.id === prefs.level) || null;
    const poolForGrade = prefs.level && prefs.grade
      ? getLearnerPool({ level: prefs.level, grade: prefs.grade, major: prefs.major, includeMadrasah: prefs.includeMadrasah })
      : [];

    return {
      preferences: prefs,
      ageBand: ageBandForLevel(prefs.level || 'sd'),
      levelMeta: activeLevelMeta,
      disclaimer: tax.disclaimer,
      summary: {
        totalAttempts: attempts.length,
        totalExercises,
        avgPct,
        weeklyDone,
        weeklyGoal: prefs.weeklyGoal,
        weeklyCompleted: weeklyDone >= prefs.weeklyGoal,
        dueReviewCount: analysis.dueReviewCount,
        gamesPlayed: gameEntries.length,
        availableQuestionsForGrade: poolForGrade.length,
      },
      topicMastery,
      strengths,
      improvements,
      recommendations: positiveRecommendations,
      recentAttempts: attempts.slice(0, 10),
      mistakeNotebook: mistakes,
      badges: computeBadges(prefs, attempts, gameEntries),
      assignments: studentAssignments,
      recentGames: gameEntries.slice(0, 8),
      reviewIntervalsDays: REVIEW_INTERVALS_DAYS.slice(),
    };
  }

  function buildSession(userKey, { level = '', grade = null, subject = '', major = '', difficulty = '', mode = 'latihan', count = 5, onlyTka = false } = {}) {
    const prefs = getPreferences(userKey);
    const activeLevel = SCHOOL_LEVELS.includes(level) ? level : prefs.level;
    const activeGrade = grade ? Number(grade) : prefs.grade;
    const userState = readJsonSafe(files.attempts, {})[safeUserKey(userKey)] || { reviews: {} };
    const mistakeIds = new Set(
      Object.values(userState.reviews || {})
        .filter((r) => r.lastResult === 'mistake')
        .map((r) => r.questionId)
    );

    if (mode === 'generator') {
      const genGrade = activeGrade || (activeLevel === 'smp' ? 7 : activeLevel === 'sma' || activeLevel === 'smk' ? 10 : 4);
      const genList = generateMathSet({
        domain: MATH_DOMAINS.includes(subject) ? subject : '',
        grade: Math.min(12, Math.max(1, genGrade)),
        count: Math.max(1, Math.min(10, Number(count) || 5)),
        seedBase: Date.now() % 100000,
      });
      return { ok: true, mode: 'generator', isGenerated: true, totalMatching: genList.length, questions: stripKeysForLearner(genList) };
    }

    let pool = getLearnerPool({
      level: mode === 'mistake' ? '' : activeLevel,
      grade: mode === 'mistake' ? null : activeGrade,
      subject: mode === 'mistake' ? '' : subject,
      major: activeLevel === 'smk' ? (major || prefs.major) : '',
      difficulty,
      includeMadrasah: prefs.includeMadrasah,
      onlyTka,
      onlyIds: mode === 'mistake' ? mistakeIds : null,
    });

    // If strict grade filter returns empty for a subject, broaden to the same level (honest note returned)
    let broadened = false;
    if (!pool.length && activeLevel && mode !== 'mistake') {
      pool = getLearnerPool({
        level: activeLevel,
        subject,
        major: activeLevel === 'smk' ? (major || prefs.major) : '',
        includeMadrasah: prefs.includeMadrasah,
        onlyTka,
      });
      broadened = true;
    }

    const limit = Math.max(1, Math.min(Number(count) || 6, pool.length || 1));
    return {
      ok: true,
      mode,
      broadened,
      totalMatching: pool.length,
      questions: stripKeysForLearner(pool.slice(0, limit)),
    };
  }

  function findSimilar(questionId, limit = 3) {
    const target = resolveQuestionByIdOrGenerated(questionId);
    if (!target) return [];
    if (target.isGenerated) {
      const next = generateMathSet({
        domain: target.generatorDomain,
        grade: target.grade,
        count: Math.max(1, Math.min(3, Number(limit) || 2)),
        seedBase: (target.generatorSeed || 1) + 91,
      });
      return stripKeysForLearner(next);
    }
    const pool = getLearnerPool({ level: target.level, includeMadrasah: Boolean(target.madrasahOnly) })
      .filter((q) => q.id !== target.id);
    const ranked = pool
      .map((q) => {
        let s = 0;
        if (q.subject === target.subject) s += 12;
        if (q.grade === target.grade) s += 8;
        if (q.competency === target.competency) s += 15;
        return { q, s };
      })
      .filter((x) => x.s >= 8)
      .sort((a, b) => b.s - a.s);
    return stripKeysForLearner(ranked.slice(0, Math.max(1, Math.min(5, Number(limit) || 3))).map((x) => x.q));
  }

  function saveReport({ questionId, reason, details, reporter = '' }) {
    const qid = sanitizeText(questionId, 64);
    const cleanReason = sanitizeText(reason, 80);
    if (!qid || !cleanReason) return { ok: false, error: 'ID soal dan alasan laporan wajib diisi.' };
    const list = readJsonSafe(files.reports, []);
    const item = {
      id: `SRPT-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      questionId: qid,
      reason: cleanReason,
      details: sanitizeText(details, 600),
      reporter: sanitizeText(reporter, 80),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    list.unshift(item);
    writeJsonSafe(files.reports, list.slice(0, 300));
    return { ok: true, report: item };
  }

  function listReports() {
    return readJsonSafe(files.reports, []);
  }

  function resolveReport(reportId, status = 'resolved', note = '', actor = 'owner') {
    const list = listReports();
    const idx = list.findIndex((r) => r.id === reportId);
    if (idx < 0) return null;
    list[idx] = {
      ...list[idx],
      status: ['open', 'reviewing', 'resolved', 'dismissed'].includes(status) ? status : 'resolved',
      note: sanitizeText(note, 260),
      resolvedBy: sanitizeText(actor, 60),
      resolvedAt: new Date().toISOString(),
    };
    writeJsonSafe(files.reports, list);
    appendAudit(actor, 'report_resolve', reportId, status);
    return list[idx];
  }

  // =========================================================================
  // Authorized Teachers & Isolated Classrooms (RBAC strictly enforced!)
  // =========================================================================
  function listTeachers() {
    return readJsonSafe(files.teachers, []);
  }

  function authorizeTeacher({ uid, email = '', name = '', schoolName = '', authorized = true }, actor = 'owner') {
    const cleanUid = sanitizeText(uid, 128);
    if (!cleanUid) return { ok: false, error: 'UID guru wajib diisi.' };
    const list = listTeachers();
    const idx = list.findIndex((t) => t.uid === cleanUid);
    const rec = {
      uid: cleanUid,
      email: sanitizeText(email, 120),
      name: sanitizeText(name || email || 'Guru LulusAja', 80),
      schoolName: sanitizeText(schoolName, 100),
      authorized: Boolean(authorized),
      updatedBy: sanitizeText(actor, 80),
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) list[idx] = rec;
    else list.push(rec);
    writeJsonSafe(files.teachers, list);
    appendAudit(actor, authorized ? 'teacher_authorize' : 'teacher_revoke', cleanUid, rec.name);
    return { ok: true, teacher: rec };
  }

  function isAuthorizedTeacher(uid) {
    if (!uid) return false;
    return listTeachers().some((t) => t.uid === uid && t.authorized === true);
  }

  function listAllClassrooms() {
    return readJsonSafe(files.classrooms, []);
  }

  function createClassroom({ teacherUid, teacherName = '', name, level, grade, subject = '' }) {
    const cleanName = sanitizeText(name, 80);
    if (!teacherUid || cleanName.length < 3 || !SCHOOL_LEVELS.includes(level)) {
      return { ok: false, error: 'Nama kelas (min. 3 karakter) dan jenjang wajib diisi.' };
    }
    const list = listAllClassrooms();
    const room = {
      id: `CLS-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      teacherUid,
      teacherName: sanitizeText(teacherName, 80),
      name: cleanName,
      level,
      grade: Math.max(1, Math.min(13, Number(grade) || 1)),
      subject: sanitizeText(subject, 80),
      inviteCode: generateShortCode('KLS', 6),
      inviteActive: true,
      members: [], // { studentUid, name, status: 'pending'|'active'|'suspended', joinedAt }
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    list.unshift(room);
    writeJsonSafe(files.classrooms, list);
    appendAudit(teacherUid, 'classroom_create', room.id, room.name);
    return { ok: true, classroom: room };
  }

  function getTeacherClassrooms(teacherUid) {
    return listAllClassrooms().filter((c) => c.teacherUid === teacherUid);
  }

  function rotateInviteCode(teacherUid, classroomId, { isAdmin = false } = {}) {
    const list = listAllClassrooms();
    const room = list.find((c) => c.id === classroomId);
    if (!room) return { ok: false, status: 404, error: 'Kelas tidak ditemukan.' };
    if (room.teacherUid !== teacherUid && !isAdmin) return { ok: false, status: 403, error: 'Akses kelas ditolak.' };
    room.inviteCode = generateShortCode('KLS', 6);
    room.updatedAt = new Date().toISOString();
    writeJsonSafe(files.classrooms, list);
    return { ok: true, inviteCode: room.inviteCode, classroom: room };
  }

  function requestJoinClassroom({ studentUid, studentName = '', inviteCode }) {
    const cleanCode = String(inviteCode || '').trim().toUpperCase();
    if (!studentUid || !cleanCode) return { ok: false, error: 'Kode undangan kelas wajib diisi.' };
    const list = listAllClassrooms();
    const room = list.find((c) => c.inviteActive && c.inviteCode === cleanCode);
    if (!room) return { ok: false, error: 'Kode kelas tidak ditemukan atau sudah tidak aktif.' };
    const existing = room.members.find((m) => m.studentUid === studentUid);
    if (existing) {
      return { ok: true, status: existing.status, classroomName: room.name, message: existing.status === 'active' ? 'Kamu sudah tergabung di kelas ini.' : 'Permintaanmu masih menunggu persetujuan guru.' };
    }
    room.members.push({
      studentUid,
      name: sanitizeText(studentName || 'Siswa', 80),
      status: 'pending',
      joinedAt: new Date().toISOString(),
    });
    room.updatedAt = new Date().toISOString();
    writeJsonSafe(files.classrooms, list);
    return { ok: true, status: 'pending', classroomName: room.name, classroomId: room.id, message: 'Permintaan bergabung terkirim. Menunggu persetujuan guru.' };
  }

  function updateMemberStatus(teacherUid, classroomId, studentUid, nextStatus, { isAdmin = false } = {}) {
    if (!['active', 'suspended', 'pending'].includes(nextStatus)) {
      return { ok: false, status: 400, error: 'Status anggota tidak valid.' };
    }
    const list = listAllClassrooms();
    const room = list.find((c) => c.id === classroomId);
    if (!room) return { ok: false, status: 404, error: 'Kelas tidak ditemukan.' };
    if (room.teacherUid !== teacherUid && !isAdmin) return { ok: false, status: 403, error: 'Akses kelas ditolak.' };
    const mem = room.members.find((m) => m.studentUid === studentUid);
    if (!mem) return { ok: false, status: 404, error: 'Siswa tidak terdaftar di kelas ini.' };
    mem.status = nextStatus;
    room.updatedAt = new Date().toISOString();
    writeJsonSafe(files.classrooms, list);
    appendAudit(teacherUid, 'member_status', `${classroomId}:${studentUid}`, nextStatus);
    return { ok: true, member: mem, classroom: room };
  }

  function createAssignment(teacherUid, { classroomId, title, instructions = '', questionIds = [], dueDate = '', isRemedial = false }, { isAdmin = false } = {}) {
    const rooms = listAllClassrooms();
    const room = rooms.find((c) => c.id === classroomId);
    if (!room) return { ok: false, status: 404, error: 'Kelas tidak ditemukan.' };
    if (room.teacherUid !== teacherUid && !isAdmin) return { ok: false, status: 403, error: 'Akses kelas ditolak.' };
    const cleanTitle = sanitizeText(title, 100);
    if (cleanTitle.length < 3) return { ok: false, error: 'Judul tugas minimal 3 karakter.' };
    const validIds = (Array.isArray(questionIds) ? questionIds : []).map((x) => sanitizeText(x, 64)).filter(Boolean).slice(0, 30);
    const list = readJsonSafe(files.assignments, []);
    const item = {
      id: `ASG-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      classroomId,
      classroomName: room.name,
      teacherUid: room.teacherUid,
      title: cleanTitle,
      instructions: sanitizeText(instructions, 600),
      questionIds: validIds,
      dueDate: sanitizeText(dueDate, 32),
      isRemedial: Boolean(isRemedial),
      createdAt: new Date().toISOString(),
    };
    list.unshift(item);
    writeJsonSafe(files.assignments, list);
    return { ok: true, assignment: item };
  }

  function listStudentAssignments(studentUid) {
    const activeRooms = new Set(
      listAllClassrooms()
        .filter((c) => (c.members || []).some((m) => m.studentUid === studentUid && m.status === 'active'))
        .map((c) => c.id)
    );
    const subs = readJsonSafe(files.submissions, []);
    return readJsonSafe(files.assignments, [])
      .filter((a) => activeRooms.has(a.classroomId))
      .map((a) => {
        const mySub = subs.find((s) => s.assignmentId === a.id && s.studentUid === studentUid) || null;
        return { ...a, submitted: Boolean(mySub), submission: mySub };
      });
  }

  function submitAssignmentAnswer({ studentUid, studentName = '', assignmentId, submissions = [] }) {
    const assignments = readJsonSafe(files.assignments, []);
    const asg = assignments.find((a) => a.id === assignmentId);
    if (!asg) return { ok: false, status: 404, error: 'Tugas tidak ditemukan.' };
    const rooms = listAllClassrooms();
    const room = rooms.find((c) => c.id === asg.classroomId);
    const isMember = room && (room.members || []).some((m) => m.studentUid === studentUid && m.status === 'active');
    if (!isMember) return { ok: false, status: 403, error: 'Kamu belum menjadi anggota aktif kelas ini.' };

    const graded = gradeSubmissions({
      userKey: `uid_${studentUid}`,
      mode: 'tugas',
      submissions,
      subject: room.subject || 'Tugas Kelas',
      record: true,
    });
    const allSubs = readJsonSafe(files.submissions, []);
    const rec = {
      id: `SUB-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      assignmentId,
      classroomId: asg.classroomId,
      studentUid,
      studentName: sanitizeText(studentName || 'Siswa', 80),
      percentage: graded.percentage,
      correctCount: graded.correctCount,
      gradedCount: graded.gradedCount,
      pendingReviewCount: graded.pendingReviewCount,
      answers: graded.results,
      teacherFeedback: '',
      teacherScore: null,
      status: graded.pendingReviewCount > 0 ? 'needs_review' : 'graded',
      submittedAt: new Date().toISOString(),
    };
    allSubs.unshift(rec);
    writeJsonSafe(files.submissions, allSubs.slice(0, 500));
    return { ok: true, submission: rec, graded };
  }

  function reviewSubmission(teacherUid, submissionId, { teacherFeedback = '', teacherScore = null }, { isAdmin = false } = {}) {
    const subs = readJsonSafe(files.submissions, []);
    const sub = subs.find((s) => s.id === submissionId);
    if (!sub) return { ok: false, status: 404, error: 'Pengumpulan tugas tidak ditemukan.' };
    const room = listAllClassrooms().find((c) => c.id === sub.classroomId);
    if (!room || (room.teacherUid !== teacherUid && !isAdmin)) {
      return { ok: false, status: 403, error: 'Akses kelas ditolak.' };
    }
    sub.teacherFeedback = sanitizeText(teacherFeedback, 800);
    if (teacherScore !== null && teacherScore !== undefined && Number.isFinite(Number(teacherScore))) {
      sub.teacherScore = Math.max(0, Math.min(100, Math.round(Number(teacherScore))));
    }
    sub.status = 'reviewed';
    sub.reviewedAt = new Date().toISOString();
    sub.reviewedBy = teacherUid;
    writeJsonSafe(files.submissions, subs);
    return { ok: true, submission: sub };
  }

  function getClassroomReport(teacherUid, classroomId, { isAdmin = false } = {}) {
    const room = listAllClassrooms().find((c) => c.id === classroomId);
    if (!room) return { ok: false, status: 404, error: 'Kelas tidak ditemukan.' };
    if (room.teacherUid !== teacherUid && !isAdmin) return { ok: false, status: 403, error: 'Akses kelas ditolak.' };

    const allAttempts = readJsonSafe(files.attempts, {});
    const assignments = readJsonSafe(files.assignments, []).filter((a) => a.classroomId === classroomId);
    const submissions = readJsonSafe(files.submissions, []).filter((s) => s.classroomId === classroomId);

    const students = (room.members || []).map((m) => {
      const st = allAttempts[safeUserKey(`uid_${m.studentUid}`)] || { attempts: [] };
      const att = st.attempts || [];
      const avgPct = att.length ? Math.round(att.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / att.length) : 0;
      return {
        studentUid: m.studentUid,
        name: m.name,
        status: m.status,
        attemptsCount: att.length,
        avgPct,
        needsSupport: att.length > 0 && avgPct < 65,
      };
    });

    return { ok: true, classroom: room, students, assignments, submissions };
  }

  function exportClassroomCsv(teacherUid, classroomId, { isAdmin = false } = {}) {
    const rep = getClassroomReport(teacherUid, classroomId, { isAdmin });
    if (!rep.ok) return rep;
    const headers = ['kelas', 'nama_siswa', 'status', 'jumlah_latihan', 'rata_rata_persen', 'catatan_dukungan'];
    const lines = [headers.join(',')];
    for (const s of rep.students) {
      lines.push([
        rep.classroom.name,
        s.name,
        s.status,
        s.attemptsCount,
        s.avgPct,
        s.needsSupport ? 'Perlu pendampingan' : 'Baik',
      ].map(csvEscapeCell).join(','));
    }
    return { ok: true, csv: '\uFEFF' + lines.join('\n'), filename: `lulusaja-kelas-${classroomId}.csv` };
  }

  // =========================================================================
  // Privacy-Conscious Guardian / Parent Reporting (Verified One-Time Link Code)
  // NEVER links by student name or email alone!
  // =========================================================================
  function createGuardianLinkCode(studentUid, studentName = '') {
    if (!studentUid) return { ok: false, error: 'Siswa wajib masuk terlebih dahulu.' };
    const codes = readJsonSafe(files.guardianCodes, []).filter((c) => !c.used && Date.now() < c.expiresAt);
    const code = generateShortCode('ORTU', 6);
    const expiresAt = Date.now() + 24 * 3600 * 1000; // 24 hours
    codes.unshift({
      code,
      studentUid,
      studentName: sanitizeText(studentName || 'Siswa', 80),
      createdAt: new Date().toISOString(),
      expiresAt,
      used: false,
    });
    writeJsonSafe(files.guardianCodes, codes.slice(0, 300));
    return { ok: true, code, expiresAt: new Date(expiresAt).toISOString() };
  }

  function redeemGuardianLinkCode(guardianUid, guardianName = '', rawCode = '') {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!guardianUid || !code) return { ok: false, error: 'Kode tautan wajib diisi.' };
    const codes = readJsonSafe(files.guardianCodes, []);
    const found = codes.find((c) => c.code === code && !c.used);
    if (!found) return { ok: false, error: 'Kode tautan tidak ditemukan atau sudah digunakan.' };
    if (Date.now() > found.expiresAt) return { ok: false, error: 'Kode tautan sudah kedaluwarsa. Minta siswa membuat kode baru.' };
    if (found.studentUid === guardianUid) return { ok: false, error: 'Tidak dapat menautkan akun ke diri sendiri.' };

    found.used = true;
    found.usedBy = guardianUid;
    found.usedAt = new Date().toISOString();
    writeJsonSafe(files.guardianCodes, codes);

    const links = readJsonSafe(files.guardianLinks, []);
    if (!links.some((l) => l.guardianUid === guardianUid && l.studentUid === found.studentUid)) {
      links.push({
        id: `GRD-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        guardianUid,
        guardianName: sanitizeText(guardianName || 'Orang Tua/Wali', 80),
        studentUid: found.studentUid,
        studentName: found.studentName,
        linkedAt: new Date().toISOString(),
      });
      writeJsonSafe(files.guardianLinks, links);
    }
    return { ok: true, studentUid: found.studentUid, studentName: found.studentName };
  }

  function getGuardianLinkedStudents(guardianUid) {
    if (!guardianUid) return [];
    return readJsonSafe(files.guardianLinks, [])
      .filter((l) => l.guardianUid === guardianUid)
      .map((l) => {
        const dash = buildStudentDashboard(`uid_${l.studentUid}`, { studentUid: l.studentUid });
        // Explicitly omit public rankings & private tokens — privacy first!
        return {
          studentUid: l.studentUid,
          studentName: dash.preferences.displayName || l.studentName,
          level: dash.preferences.level,
          grade: dash.preferences.grade,
          major: dash.preferences.major,
          linkedAt: l.linkedAt,
          summary: dash.summary,
          topicMastery: dash.topicMastery,
          strengths: dash.strengths,
          improvements: dash.improvements,
          recommendations: dash.recommendations,
          recentAttempts: dash.recentAttempts.slice(0, 6),
        };
      });
  }

  function isGuardianOfStudent(guardianUid, studentUid) {
    return readJsonSafe(files.guardianLinks, []).some((l) => l.guardianUid === guardianUid && l.studentUid === studentUid);
  }

  function buildSchoolReportPayload(userKey, { studentName = '', period = 'semua', teacherFeedback = '' } = {}) {
    const dash = buildStudentDashboard(userKey);
    const prefs = dash.preferences;
    const nowKey = formatWibDateKey(Date.now());
    const periodLabel = period === 'mingguan'
      ? 'Mingguan (7 Hari Terakhir)'
      : period === 'bulanan'
        ? 'Bulanan (30 Hari Terakhir)'
        : 'Rangkuman Belajar';

    let cutoff = '';
    if (period === 'mingguan') cutoff = formatWibDateKey(Date.now() - 6 * 24 * 3600 * 1000);
    if (period === 'bulanan') cutoff = formatWibDateKey(Date.now() - 29 * 24 * 3600 * 1000);
    const filtered = cutoff ? (dash.recentAttempts || []).filter((a) => a.dayKey >= cutoff) : (dash.recentAttempts || []);

    const levelLabelMap = { sd: 'SD / MI', smp: 'SMP / MTs', sma: 'SMA / MA', smk: 'SMK' };
    return {
      studentName: studentName || prefs.displayName || 'Siswa LulusAja',
      levelLabel: levelLabelMap[prefs.level] || 'Sekolah',
      gradeLabel: prefs.grade ? `Kelas ${prefs.grade}` : '—',
      majorLabel: prefs.major ? prefs.major.toUpperCase() : '',
      periodLabel,
      generatedDayKey: nowKey,
      totalExercises: filtered.reduce((s, a) => s + (Number(a.answeredCount) || 0), 0),
      totalSessions: filtered.length,
      avgPct: filtered.length
        ? Math.round(filtered.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / filtered.length)
        : 0,
      weeklyGoal: prefs.weeklyGoal,
      gamesPlayed: dash.summary.gamesPlayed,
      topicMastery: dash.topicMastery,
      strengths: dash.strengths,
      improvements: dash.improvements,
      suggestedActivities: dash.recommendations,
      teacherFeedback: sanitizeText(teacherFeedback, 600),
      recentAttempts: filtered.slice(0, 10),
    };
  }

  function exportCsv() {
    const bank = loadBank();
    const headers = [
      'id', 'level', 'grade', 'phase', 'major', 'madrasahOnly', 'tkaPrep',
      'subject', 'chapter', 'format', 'difficulty', 'prompt', 'explanation', 'reviewStatus', 'contentVersion',
    ];
    const lines = [headers.join(',')];
    for (const q of bank) {
      lines.push([
        q.id, q.level, q.grade, q.phase || '', q.major || '',
        q.madrasahOnly ? 'true' : 'false', q.tkaPrep ? 'true' : 'false',
        q.subject || '', q.chapter || '', q.format || 'single', q.difficulty || '',
        q.prompt || '', q.explanation || '', q.reviewStatus || '', q.contentVersion || 1,
      ].map(csvEscapeCell).join(','));
    }
    return '\uFEFF' + lines.join('\n');
  }

  function parseBulkImport(rawContent) {
    const bank = loadBank();
    const existingTexts = new Set(bank.map((q) => normalizePromptText(q.prompt || q.text)));
    const existingIds = new Set(bank.map((q) => q.id));
    let parsed;
    try {
      parsed = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
    } catch (_) {
      return { ok: false, error: 'Format JSON tidak valid.', accepted: [], rejected: [] };
    }
    const items = Array.isArray(parsed) ? parsed : [parsed];
    const accepted = [];
    const rejected = [];
    for (let i = 0; i < items.length; i++) {
      const check = validateQuestionInput(items[i], existingTexts, existingIds);
      if (!check.valid) rejected.push({ row: i + 1, id: items[i]?.id || '', error: check.error });
      else {
        existingTexts.add(normalizePromptText(check.question.prompt));
        if (check.question.id) existingIds.add(check.question.id);
        accepted.push(check.question);
      }
    }
    return { ok: true, accepted, rejected };
  }

  return {
    loadTaxonomy,
    updateTaxonomyOverride,
    loadModules,
    loadBank,
    getStats,
    validateQuestionInput,
    createQuestion,
    updateQuestionStatus,
    stripKeysForLearner,
    getLearnerPool,
    getPreferences,
    savePreferences,
    gradeSubmissions,
    recordGameResult,
    buildStudentDashboard,
    buildSession,
    findSimilar,
    saveReport,
    listReports,
    resolveReport,
    listTeachers,
    authorizeTeacher,
    isAuthorizedTeacher,
    listAllClassrooms,
    createClassroom,
    getTeacherClassrooms,
    rotateInviteCode,
    requestJoinClassroom,
    updateMemberStatus,
    createAssignment,
    listStudentAssignments,
    submitAssignmentAnswer,
    reviewSubmission,
    getClassroomReport,
    exportClassroomCsv,
    createGuardianLinkCode,
    redeemGuardianLinkCode,
    getGuardianLinkedStudents,
    isGuardianOfStudent,
    buildSchoolReportPayload,
    exportCsv,
    parseBulkImport,
    listAudit,
  };
}

const defaultSchoolStore = createSchoolStore();

module.exports = {
  SCHOOL_LEVELS,
  SCHOOL_FORMATS,
  SCHOOL_REVIEW_STATUSES,
  CHILD_FEEDBACK,
  BADGE_DEFS,
  createSchoolStore,
  defaultSchoolStore,
};
