'use strict';

// Phase 07 — Professional PPPK Learning System.
// Strictly isolated from CPNS & School banks; reuses shared helpers from
// lib/admin-service.js, lib/question-bank.js, and lib/learning-engine.js.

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
  selectAdaptiveQuestions,
} = require('./learning-engine');

const DEFAULT_BANK_DIR = path.join(__dirname, '..', 'data', 'pppk-bank');
const PPPK_TRACKS = Object.freeze(['guru', 'teknis', 'kesehatan']);
const PPPK_CATEGORIES = Object.freeze(['Teknis', 'Manajerial', 'Sosial Kultural', 'Wawancara']);
const WEIGHTED_CATEGORIES = Object.freeze(['Manajerial', 'Sosial Kultural', 'Wawancara']);
const PPPK_REVIEW_STATUSES = Object.freeze([
  'draft',
  'in_review',
  'awaiting_clinical_review',
  'published',
  'archived',
]);
const PPPK_DIFFICULTIES = Object.freeze(['mudah', 'sedang', 'sulit']);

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

function safeUserKey(rawKey) {
  const cleaned = String(rawKey || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, 96);
  return cleaned || 'guest';
}

function isValidPppkWeights(category, weights) {
  if (!Array.isArray(weights)) return false;
  const nums = weights.map((w) => Number(w));
  if (nums.some((w) => !Number.isInteger(w))) return false;
  if (WEIGHTED_CATEGORIES.includes(category)) {
    if (nums.length !== 4) return false;
    const sorted = nums.slice().sort((a, b) => a - b);
    return sorted[0] === 1 && sorted[1] === 2 && sorted[2] === 3 && sorted[3] === 4;
  }
  if (category === 'Teknis') {
    if (nums.length < 4 || nums.length > 5) return false;
    const fives = nums.filter((w) => w === 5).length;
    const zeros = nums.filter((w) => w === 0).length;
    return fives === 1 && zeros === nums.length - 1;
  }
  return false;
}

function maxScoreForCategory(category) {
  return WEIGHTED_CATEGORIES.includes(category) ? 4 : 5;
}

function createPppkStore({ baseDir = DEFAULT_BANK_DIR, runtimeDir = null } = {}) {
  const dataDir = runtimeDir || baseDir;
  const files = {
    taxonomy: path.join(baseDir, 'taxonomy.json'),
    taxonomyOverrides: path.join(dataDir, 'overrides-taxonomy.json'),
    custom: path.join(dataDir, 'custom-pppk.json'),
    reports: path.join(dataDir, 'reports-pppk.json'),
    attempts: path.join(dataDir, 'attempts-pppk.json'),
    preferences: path.join(dataDir, 'preferences-pppk.json'),
  };

  function loadTaxonomy() {
    const base = readJsonSafe(files.taxonomy, {
      schemaVersion: 1,
      targetTotal: 300,
      editorialTargets: {},
      regulations: [],
      collections: [],
      catRules2024: { durationMinutes: 130, totalQuestions: 145, maxScore: 670, sections: [] },
      tracks: [],
      competencies: {},
    });
    const ov = readJsonSafe(files.taxonomyOverrides, { addedOccupations: {}, occupationReady: {}, addedCompetencies: {} });
    const tracks = (base.tracks || []).map((t) => {
      const baseOccs = (t.occupations || []).map((o) => ({
        ...o,
        ready: Object.prototype.hasOwnProperty.call(ov.occupationReady || {}, `${t.id}:${o.id}`)
          ? Boolean(ov.occupationReady[`${t.id}:${o.id}`])
          : Boolean(o.ready),
      }));
      const extras = Array.isArray(ov.addedOccupations?.[t.id]) ? ov.addedOccupations[t.id] : [];
      const seen = new Set(baseOccs.map((o) => o.id));
      for (const ex of extras) {
        if (ex && ex.id && !seen.has(ex.id)) {
          baseOccs.push({ id: ex.id, label: ex.label || ex.id, ready: Boolean(ex.ready) });
          seen.add(ex.id);
        }
      }
      return { ...t, occupations: baseOccs };
    });

    const competencies = { ...(base.competencies || {}) };
    for (const [cat, list] of Object.entries(ov.addedCompetencies || {})) {
      if (!Array.isArray(list)) continue;
      const merged = new Set([...(competencies[cat] || []), ...list]);
      competencies[cat] = Array.from(merged);
    }

    return { ...base, tracks, competencies };
  }

  function saveTaxonomyUpdate({ trackId, occupationId, occupationLabel, ready, category, competency }, _actor = 'owner') {
    const ov = readJsonSafe(files.taxonomyOverrides, { addedOccupations: {}, occupationReady: {}, addedCompetencies: {} });
    if (trackId && PPPK_TRACKS.includes(trackId) && occupationId) {
      const cleanId = String(occupationId).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 48);
      if (!cleanId) return { ok: false, error: 'ID jabatan tidak valid.' };
      if (occupationLabel) {
        if (!Array.isArray(ov.addedOccupations[trackId])) ov.addedOccupations[trackId] = [];
        const existingIdx = ov.addedOccupations[trackId].findIndex((o) => o.id === cleanId);
        const rec = { id: cleanId, label: sanitizeText(occupationLabel, 80), ready: Boolean(ready) };
        if (existingIdx >= 0) ov.addedOccupations[trackId][existingIdx] = rec;
        else ov.addedOccupations[trackId].push(rec);
      }
      if (ready !== undefined) {
        ov.occupationReady[`${trackId}:${cleanId}`] = Boolean(ready);
      }
    }
    if (category && PPPK_CATEGORIES.includes(category) && competency) {
      const cleanComp = sanitizeText(competency, 80);
      if (cleanComp) {
        if (!Array.isArray(ov.addedCompetencies[category])) ov.addedCompetencies[category] = [];
        if (!ov.addedCompetencies[category].includes(cleanComp)) {
          ov.addedCompetencies[category].push(cleanComp);
        }
      }
    }
    writeJsonSafe(files.taxonomyOverrides, ov);
    return { ok: true, taxonomy: loadTaxonomy() };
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
        const status = PPPK_REVIEW_STATUSES.includes(q.reviewStatus) ? q.reviewStatus : 'draft';
        out.push({
          ...q,
          program: 'pppk',
          source: file.replace(/\.json$/i, ''),
          reviewStatus: status,
          clinicalReviewRequired: Boolean(q.clinicalReviewRequired),
          version: Number(q.version) || 1,
          history: Array.isArray(q.history) && q.history.length
            ? q.history.slice()
            : [{ version: Number(q.version) || 1, date: '2026-12-28', action: 'authored', actor: 'redaksi', note: 'Batch Phase 07' }],
          versionSnapshots: Array.isArray(q.versionSnapshots) ? q.versionSnapshots.slice() : [],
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

    const merged = [];
    for (const base of batches) {
      const ov = overrideMap.get(base.id);
      if (ov) {
        merged.push({
          ...base,
          ...ov,
          id: base.id,
          program: 'pppk',
          source: base.source,
          options: Array.isArray(ov.options) && ov.options.length ? ov.options : base.options,
          weights: Array.isArray(ov.weights) && ov.weights.length ? ov.weights : base.weights,
          optionExplanations: Array.isArray(ov.optionExplanations) && ov.optionExplanations.length
            ? ov.optionExplanations
            : base.optionExplanations,
          history: [...(base.history || []), ...(ov.history || [])],
          versionSnapshots: [...(base.versionSnapshots || []), ...(ov.versionSnapshots || [])],
        });
      } else {
        merged.push(base);
      }
    }
    const seen = new Set(merged.map((q) => q.id));
    for (const s of standalone) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        merged.push({ ...s, program: 'pppk' });
      }
    }
    return merged;
  }

  function getStats() {
    const tax = loadTaxonomy();
    const bank = loadBank();
    const byCategory = {};
    const byTrack = { guru: 0, teknis: 0, kesehatan: 0, all: 0 };
    const byOccupation = {};
    const byStatus = { draft: 0, in_review: 0, awaiting_clinical_review: 0, published: 0, archived: 0 };
    const byCollection = {};
    const ids = new Set();
    let duplicateIds = 0;

    for (const q of bank) {
      if (ids.has(q.id)) duplicateIds += 1;
      ids.add(q.id);
      byCategory[q.category] = (byCategory[q.category] || 0) + 1;
      byTrack[q.track] = (byTrack[q.track] || 0) + 1;
      const occKey = `${q.track}:${q.occupation}`;
      byOccupation[occKey] = (byOccupation[occKey] || 0) + 1;
      const st = PPPK_REVIEW_STATUSES.includes(q.reviewStatus) ? q.reviewStatus : 'draft';
      byStatus[st] += 1;
      const col = q.collection || 'pppk-2024';
      byCollection[col] = (byCollection[col] || 0) + 1;
    }

    const publishedByOcc = {};
    for (const q of bank) {
      if (q.reviewStatus !== 'published') continue;
      const occKey = `${q.track}:${q.occupation}`;
      publishedByOcc[occKey] = (publishedByOcc[occKey] || 0) + 1;
    }

    const editorialProgress = Object.entries(tax.editorialTargets || {}).map(([label, target]) => {
      let current = 0;
      let published = 0;
      if (label === 'Guru' || label === 'Teknis' || label === 'Kesehatan') {
        const trackKey = label.toLowerCase();
        const items = bank.filter((q) => q.category === 'Teknis' && q.track === trackKey);
        current = items.length;
        published = items.filter((q) => q.reviewStatus === 'published').length;
      } else {
        const items = bank.filter((q) => q.category === label);
        current = items.length;
        published = items.filter((q) => q.reviewStatus === 'published').length;
      }
      return { label, current, published, target, remaining: Math.max(0, Number(target) - current) };
    });

    const targetTotal = Number(tax.targetTotal) || 300;
    return {
      total: bank.length,
      targetTotal,
      remainingToTarget: Math.max(0, targetTotal - bank.length),
      duplicateIds,
      byCategory,
      byTrack,
      byOccupation,
      publishedByOcc,
      byStatus,
      byCollection,
      editorialProgress,
      awaitingClinicalReview: byStatus.awaiting_clinical_review,
      publishedTotal: byStatus.published,
    };
  }

  function validateQuestionInput(input, existingTexts = new Set(), existingIds = new Set(), { allowExistingId = false } = {}) {
    const src = input && typeof input === 'object' ? input : {};
    const category = PPPK_CATEGORIES.includes(src.category) ? src.category : '';
    if (!category) return { valid: false, error: 'Kategori harus Teknis, Manajerial, Sosial Kultural, atau Wawancara.' };

    const track = WEIGHTED_CATEGORIES.includes(category)
      ? 'all'
      : PPPK_TRACKS.includes(src.track)
        ? src.track
        : '';
    if (!track) return { valid: false, error: 'Track soal Teknis wajib guru, teknis, atau kesehatan.' };

    if (src.id && !allowExistingId && existingIds.has(String(src.id))) {
      return { valid: false, error: `ID soal PPPK duplikat: ${src.id}` };
    }

    const text = sanitizeText(src.text, 2000);
    if (text.length < 15) return { valid: false, error: 'Teks soal minimal 15 karakter.' };
    const norm = normalizePromptText(text);
    if (norm && existingTexts.has(norm)) {
      return { valid: false, error: 'Soal serupa sudah terdaftar (terdeteksi duplikat).' };
    }

    const rawOpts = Array.isArray(src.options) ? src.options : [];
    const options = rawOpts.map((o) => sanitizeText(o, 400)).filter(Boolean);
    if (WEIGHTED_CATEGORIES.includes(category) && options.length !== 4) {
      return { valid: false, error: `Soal ${category} PPPK wajib memiliki tepat 4 pilihan jawaban.` };
    }
    if (category === 'Teknis' && (options.length < 4 || options.length > 5)) {
      return { valid: false, error: 'Soal Teknis PPPK wajib memiliki 4 atau 5 pilihan jawaban.' };
    }

    const rawWeights = Array.isArray(src.weights) ? src.weights : [];
    if (rawWeights.length !== options.length) {
      return { valid: false, error: 'Jumlah bobot nilai harus sama dengan jumlah opsi.' };
    }
    const weights = rawWeights.map(Number);
    if (!isValidPppkWeights(category, weights)) {
      return {
        valid: false,
        error: WEIGHTED_CATEGORIES.includes(category)
          ? `Bobot ${category} wajib permutasi unik [1, 2, 3, 4] (jumlah 10).`
          : 'Bobot Teknis wajib tepat satu opsi bernilai 5 dan lainnya 0.',
      };
    }

    const explanation = sanitizeText(src.explanation, 2500);
    if (explanation.length < 15) return { valid: false, error: 'Alasan jawaban minimal 15 karakter.' };

    const clinicalReviewRequired = Boolean(src.clinicalReviewRequired) ||
      (track === 'kesehatan' && /klinis|dosis|diagnosis|triage|resep|pasien|near miss|rujukan/i.test(text) && src.clinicalReviewRequired !== false);

    let reviewStatus = PPPK_REVIEW_STATUSES.includes(src.reviewStatus) ? src.reviewStatus : 'draft';
    if (clinicalReviewRequired && reviewStatus === 'published' && !src.clinicalReviewerVerified) {
      reviewStatus = 'awaiting_clinical_review';
    }

    const maxScore = maxScoreForCategory(category);
    const correctAnswerIndex = weights.indexOf(maxScore);
    const optionExplanations = Array.isArray(src.optionExplanations)
      ? src.optionExplanations.slice(0, options.length).map((e) => sanitizeText(e, 400))
      : options.map((_o, i) => `Skor ${weights[i]}: ${weights[i] === maxScore ? 'Pilihan terbaik.' : 'Opsi kurang optimal.'}`);

    const difficulty = PPPK_DIFFICULTIES.includes(src.difficulty) ? src.difficulty : 'sedang';
    const collection = /^pppk-202[4-7]$/.test(String(src.collection || '')) ? String(src.collection) : 'pppk-2024';
    const occupation = sanitizeText(src.occupation || (track === 'all' ? 'umum' : track), 48).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const sourceRef = sanitizeText(src.referenceMeta?.source || src.reference || '', 240);

    return {
      valid: true,
      question: {
        ...(src.id && /^[A-Za-z0-9_-]{3,64}$/.test(String(src.id)) ? { id: String(src.id) } : {}),
        collection,
        program: 'pppk',
        track,
        occupation,
        category,
        subcategory: sanitizeText(src.subcategory || category, 80),
        competency: sanitizeText(src.competency || category, 80),
        difficulty,
        learningObjective: sanitizeText(src.learningObjective || '', 300),
        text,
        options,
        weights,
        correctAnswerIndex,
        explanation,
        explanationBeginner: sanitizeText(src.explanationBeginner || explanation, 1200),
        optionExplanations,
        conceptLearned: sanitizeText(src.conceptLearned || '', 300),
        commonMistakes: sanitizeText(src.commonMistakes || '', 400),
        tips: sanitizeText(src.tips || '', 300),
        referenceMeta: {
          source: sourceRef || 'Latihan orisinal LulusAja PPPK',
          verifiedDate: new Date().toISOString().slice(0, 10),
          isPredictive: collection === 'pppk-2026' || collection === 'pppk-2027',
        },
        clinicalReviewRequired,
        reviewStatus,
      },
    };
  }

  function snapshotOf(q) {
    return {
      version: Number(q.version) || 1,
      savedAt: new Date().toISOString(),
      text: q.text,
      options: Array.isArray(q.options) ? q.options.slice() : [],
      weights: Array.isArray(q.weights) ? q.weights.slice() : [],
      explanation: q.explanation,
      explanationBeginner: q.explanationBeginner,
      optionExplanations: Array.isArray(q.optionExplanations) ? q.optionExplanations.slice() : [],
      conceptLearned: q.conceptLearned,
      commonMistakes: q.commonMistakes,
      tips: q.tips,
      reviewStatus: q.reviewStatus,
      referenceMeta: q.referenceMeta || null,
    };
  }

  function createQuestion(input, actor = 'owner') {
    const bank = loadBank();
    const existingTexts = new Set(bank.map((q) => normalizePromptText(q.text)));
    const existingIds = new Set(bank.map((q) => q.id));
    const check = validateQuestionInput(input, existingTexts, existingIds);
    if (!check.valid) return { ok: false, error: check.error };

    const now = new Date().toISOString();
    const id = check.question.id || `PPPK-CUS-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const record = {
      ...check.question,
      id,
      source: 'custom-pppk',
      version: 1,
      createdAt: now,
      updatedAt: now,
      history: [{ version: 1, date: now.slice(0, 10), action: 'created', actor: sanitizeText(actor, 60), note: 'Dibuat dari panel Super Admin PPPK' }],
      versionSnapshots: [],
    };
    const customs = loadCustomRecords();
    customs.push(record);
    writeJsonSafe(files.custom, customs);
    return { ok: true, question: record };
  }

  function updateQuestion(id, patch = {}, actor = 'owner') {
    const bank = loadBank();
    const current = bank.find((q) => q.id === id);
    if (!current) return { ok: false, error: 'Soal PPPK tidak ditemukan.' };

    const isClinical = patch.clinicalReviewRequired !== undefined
      ? Boolean(patch.clinicalReviewRequired)
      : Boolean(current.clinicalReviewRequired);

    if (
      patch.reviewStatus === 'published' &&
      isClinical &&
      !(patch.clinicalReviewerVerified && sanitizeText(patch.clinicalReviewerName || '', 80).length >= 3)
    ) {
      return {
        ok: false,
        code: 'CLINICAL_REVIEW_REQUIRED',
        error: 'Soal klinis Kesehatan tidak boleh dipublikasikan tanpa verifikasi peninjau klinis berwenang (nama & centang verifikasi wajib).',
      };
    }

    const nextCategory = PPPK_CATEGORIES.includes(patch.category) ? patch.category : current.category;
    const nextOptions = Array.isArray(patch.options) && patch.options.length
      ? patch.options.map((o) => sanitizeText(o, 400)).filter(Boolean)
      : current.options;
    const nextWeights = Array.isArray(patch.weights) && patch.weights.length
      ? patch.weights.map(Number)
      : current.weights;

    if (!isValidPppkWeights(nextCategory, nextWeights) || nextWeights.length !== nextOptions.length) {
      return {
        ok: false,
        error: WEIGHTED_CATEGORIES.includes(nextCategory)
          ? `Bobot ${nextCategory} wajib permutasi unik [1, 2, 3, 4] untuk tepat 4 opsi.`
          : 'Bobot Teknis wajib satu opsi bernilai 5 dan lainnya 0.',
      };
    }

    const now = new Date().toISOString();
    const nextVersion = (Number(current.version) || 1) + 1;
    const customs = loadCustomRecords();
    const idx = customs.findIndex((c) => c.id === id);
    const prevSnapshot = snapshotOf(current);
    const snapshots = Array.isArray(idx >= 0 ? customs[idx].versionSnapshots : current.versionSnapshots)
      ? (idx >= 0 ? customs[idx].versionSnapshots : current.versionSnapshots).slice()
      : [];
    snapshots.push(prevSnapshot);

    const safePatch = {
      category: nextCategory,
      options: nextOptions,
      weights: nextWeights,
      correctAnswerIndex: nextWeights.indexOf(maxScoreForCategory(nextCategory)),
      clinicalReviewRequired: isClinical,
      version: nextVersion,
      updatedAt: now,
    };
    if (patch.text !== undefined) safePatch.text = sanitizeText(patch.text, 2000);
    if (patch.competency !== undefined) safePatch.competency = sanitizeText(patch.competency, 80);
    if (patch.subcategory !== undefined) safePatch.subcategory = sanitizeText(patch.subcategory, 80);
    if (patch.difficulty !== undefined && PPPK_DIFFICULTIES.includes(patch.difficulty)) safePatch.difficulty = patch.difficulty;
    if (patch.explanation !== undefined) safePatch.explanation = sanitizeText(patch.explanation, 2500);
    if (patch.explanationBeginner !== undefined) safePatch.explanationBeginner = sanitizeText(patch.explanationBeginner, 1200);
    if (Array.isArray(patch.optionExplanations)) {
      safePatch.optionExplanations = patch.optionExplanations.slice(0, nextOptions.length).map((e) => sanitizeText(e, 400));
    }
    if (patch.conceptLearned !== undefined) safePatch.conceptLearned = sanitizeText(patch.conceptLearned, 300);
    if (patch.commonMistakes !== undefined) safePatch.commonMistakes = sanitizeText(patch.commonMistakes, 400);
    if (patch.tips !== undefined) safePatch.tips = sanitizeText(patch.tips, 300);
    if (patch.reviewStatus !== undefined && PPPK_REVIEW_STATUSES.includes(patch.reviewStatus)) {
      safePatch.reviewStatus = patch.reviewStatus;
    }
    if (patch.clinicalReviewerVerified && patch.clinicalReviewerName) {
      safePatch.clinicalReviewerName = sanitizeText(patch.clinicalReviewerName, 80);
      safePatch.clinicalVerifiedAt = now.slice(0, 10);
    }
    if (patch.referenceMeta && typeof patch.referenceMeta === 'object') {
      safePatch.referenceMeta = {
        source: sanitizeText(patch.referenceMeta.source || '', 240),
        verifiedDate: sanitizeText(patch.referenceMeta.verifiedDate || now.slice(0, 10), 20),
        isPredictive: Boolean(patch.referenceMeta.isPredictive),
      };
    }

    const histEntry = {
      version: nextVersion,
      date: now.slice(0, 10),
      action: sanitizeText(patch.actionLabel || 'updated', 40),
      actor: sanitizeText(actor, 60),
      note: sanitizeText(patch.changeNote || 'Revisi soal PPPK', 180),
    };

    if (idx >= 0) {
      const updated = {
        ...customs[idx],
        ...safePatch,
        history: [...(customs[idx].history || []), histEntry],
        versionSnapshots: snapshots.slice(-15),
      };
      customs[idx] = updated;
      writeJsonSafe(files.custom, customs);
      return { ok: true, question: updated };
    }

    const override = {
      id,
      isOverride: true,
      ...safePatch,
      history: [histEntry],
      versionSnapshots: snapshots.slice(-15),
    };
    customs.push(override);
    writeJsonSafe(files.custom, customs);
    return { ok: true, question: { ...current, ...override, history: [...(current.history || []), histEntry] } };
  }

  function restoreVersion(id, targetVersion, actor = 'owner') {
    const bank = loadBank();
    const current = bank.find((q) => q.id === id);
    if (!current) return { ok: false, error: 'Soal tidak ditemukan.' };
    const snap = (current.versionSnapshots || []).find((s) => Number(s.version) === Number(targetVersion));
    if (!snap) return { ok: false, error: `Snapshot versi ${targetVersion} tidak tersedia.` };

    return updateQuestion(
      id,
      {
        text: snap.text,
        options: snap.options,
        weights: snap.weights,
        explanation: snap.explanation,
        explanationBeginner: snap.explanationBeginner,
        optionExplanations: snap.optionExplanations,
        conceptLearned: snap.conceptLearned,
        commonMistakes: snap.commonMistakes,
        tips: snap.tips,
        reviewStatus: current.clinicalReviewRequired && snap.reviewStatus === 'published'
          ? 'awaiting_clinical_review'
          : snap.reviewStatus,
        referenceMeta: snap.referenceMeta,
        actionLabel: 'restored',
        changeNote: `Memulihkan isi dari versi v${targetVersion}`,
      },
      actor
    );
  }

  function getLearnerPppkPool({
    track = '',
    occupation = '',
    category = '',
    difficulty = '',
    collection = '',
    onlyIncorrectIds = null,
    onlyUnattemptedIds = null,
    includeShared = true,
  } = {}) {
    const safeTrack = PPPK_TRACKS.includes(track) ? track : '';
    return loadBank().filter((q) => {
      if (q.program !== 'pppk') return false;
      // Strict clinical & draft safety gate: ONLY published questions reach learners!
      if (q.reviewStatus !== 'published') return false;

      if (safeTrack) {
        const isTrackMatch = q.track === safeTrack;
        const isShared = includeShared && q.track === 'all';
        if (!isTrackMatch && !isShared) return false;
        if (q.track === safeTrack && occupation && q.occupation !== occupation) return false;
      }
      if (category && q.category !== category) return false;
      if (difficulty && q.difficulty !== difficulty) return false;
      if (collection && q.collection !== collection) return false;
      if (onlyIncorrectIds instanceof Set && !onlyIncorrectIds.has(q.id)) return false;
      if (onlyUnattemptedIds instanceof Set && onlyUnattemptedIds.has(q.id)) return false;
      return true;
    });
  }

  function stripPppkKeysForLearner(questions = []) {
    return questions.map((q) => ({
      id: q.id,
      collection: q.collection || 'pppk-2024',
      program: 'pppk',
      track: q.track,
      occupation: q.occupation,
      category: q.category,
      subcategory: q.subcategory || q.category,
      competency: q.competency || q.category,
      difficulty: q.difficulty || 'sedang',
      learningObjective: q.learningObjective || '',
      maxScore: maxScoreForCategory(q.category),
      scoringType: WEIGHTED_CATEGORIES.includes(q.category) ? 'weighted_1_4' : 'binary_5_0',
      referenceMeta: q.referenceMeta ? { source: q.referenceMeta.source, isPredictive: Boolean(q.referenceMeta.isPredictive) } : null,
      text: q.text,
      options: Array.isArray(q.options) ? q.options.slice() : [],
    }));
  }

  function loadAllPreferences() {
    return readJsonSafe(files.preferences, {});
  }

  function getPreferences(userKey) {
    const all = loadAllPreferences();
    const key = safeUserKey(userKey);
    const saved = all[key] || {};
    return {
      track: PPPK_TRACKS.includes(saved.track) ? saved.track : '',
      occupation: typeof saved.occupation === 'string' ? saved.occupation : '',
      dailyGoal: Math.max(5, Math.min(50, Number(saved.dailyGoal) || 10)),
      savedIds: Array.isArray(saved.savedIds) ? saved.savedIds : [],
      understoodIds: Array.isArray(saved.understoodIds) ? saved.understoodIds : [],
      updatedAt: saved.updatedAt || null,
    };
  }

  function savePreferences(userKey, patch = {}) {
    const tax = loadTaxonomy();
    const all = loadAllPreferences();
    const key = safeUserKey(userKey);
    const prev = getPreferences(key);
    const nextTrack = patch.track !== undefined
      ? (PPPK_TRACKS.includes(patch.track) ? patch.track : prev.track)
      : prev.track;

    let nextOccupation = prev.occupation;
    if (patch.occupation !== undefined && nextTrack) {
      const trackMeta = (tax.tracks || []).find((t) => t.id === nextTrack);
      const validOcc = trackMeta && (trackMeta.occupations || []).some((o) => o.id === patch.occupation && o.ready);
      if (validOcc) nextOccupation = patch.occupation;
      else if (patch.occupation === '') nextOccupation = '';
    }

    const savedIds = Array.isArray(patch.savedIds)
      ? Array.from(new Set(patch.savedIds.map((x) => sanitizeText(x, 64)).filter(Boolean))).slice(0, 300)
      : prev.savedIds;
    const understoodIds = Array.isArray(patch.understoodIds)
      ? Array.from(new Set(patch.understoodIds.map((x) => sanitizeText(x, 64)).filter(Boolean))).slice(0, 300)
      : prev.understoodIds;

    const record = {
      track: nextTrack,
      occupation: nextOccupation,
      dailyGoal: patch.dailyGoal !== undefined ? Math.max(5, Math.min(50, Number(patch.dailyGoal) || 10)) : prev.dailyGoal,
      savedIds,
      understoodIds,
      updatedAt: new Date().toISOString(),
    };
    all[key] = record;
    writeJsonSafe(files.preferences, all);
    return record;
  }

  function loadAllAttempts() {
    return readJsonSafe(files.attempts, {});
  }

  function getUserAttemptData(userKey) {
    const all = loadAllAttempts();
    const key = safeUserKey(userKey);
    return all[key] || { attempts: [], reviews: {} };
  }

  function gradePppkAnswers({ userKey = 'guest', mode = 'latihan', track = '', occupation = '', submissions = [], durationSec = 0 }) {
    const bank = loadBank();
    const byId = new Map(bank.map((q) => [q.id, q]));
    const nowMs = Date.now();
    const results = [];
    const answersForEngine = [];
    let totalScore = 0;
    let maxPossible = 0;
    let bestCount = 0;

    const allAttempts = loadAllAttempts();
    const key = safeUserKey(userKey);
    const userState = allAttempts[key] || { attempts: [], reviews: {} };

    for (const sub of Array.isArray(submissions) ? submissions : []) {
      if (!sub || !sub.questionId) continue;
      const q = byId.get(String(sub.questionId));
      if (!q || q.program !== 'pppk' || q.reviewStatus !== 'published') continue;
      const idx = Number(sub.selectedIndex);
      const validIdx = Number.isInteger(idx) && idx >= 0 && idx < q.options.length;
      const maxScore = maxScoreForCategory(q.category);
      const earned = validIdx ? Number(q.weights[idx]) || 0 : 0;
      const isBest = earned === maxScore;
      const bestIdx = q.weights.indexOf(maxScore);

      totalScore += earned;
      maxPossible += maxScore;
      if (isBest) bestCount += 1;

      const prevRev = userState.reviews[q.id] || null;
      const nextRev = computeNextReviewState(prevRev, {
        program: 'pppk',
        questionId: q.id,
        category: q.category,
        isCorrect: isBest,
        nowMs,
      });
      nextRev.subcategory = q.competency || q.subcategory || q.category;
      userState.reviews[q.id] = nextRev;

      answersForEngine.push({
        questionId: q.id,
        category: q.category,
        subcategory: q.competency || q.subcategory || q.category,
        correct: isBest,
        score: earned,
        maxScore,
      });

      results.push({
        questionId: q.id,
        track: q.track,
        occupation: q.occupation,
        category: q.category,
        competency: q.competency || q.subcategory || q.category,
        selectedIndex: validIdx ? idx : -1,
        score: earned,
        maxScore,
        isBest,
        bestOptionIndex: bestIdx,
        bestAnswer: q.options[bestIdx] || '',
        weights: q.weights.slice(),
        explanation: q.explanation,
        explanationBeginner: q.explanationBeginner || q.explanation,
        optionExplanations: Array.isArray(q.optionExplanations) ? q.optionExplanations.slice() : [],
        conceptLearned: q.conceptLearned || '',
        commonMistakes: q.commonMistakes || '',
        tips: q.tips || '',
        referenceMeta: q.referenceMeta || null,
        reviewSchedule: {
          intervalDays: nextRev.intervalDays,
          dueDateKey: nextRev.dueDateKey,
          status: nextRev.status,
          intervalsHint: REVIEW_INTERVALS_DAYS.slice(),
        },
      });
    }

    if (results.length > 0 && mode !== 'check_only') {
      const attemptRecord = {
        id: `ATTP-${nowMs}-${crypto.randomBytes(2).toString('hex')}`,
        program: 'pppk',
        mode: ['belajar', 'latihan', 'cat', 'ulang'].includes(mode) ? mode : 'latihan',
        track: PPPK_TRACKS.includes(track) ? track : '',
        occupation: sanitizeText(occupation, 48),
        answeredCount: results.length,
        bestCount,
        totalScore,
        maxPossible,
        accuracy: Math.round((bestCount / results.length) * 100),
        durationSec: Math.max(0, Number(durationSec) || 0),
        finished: true,
        answers: answersForEngine,
        dayKey: formatWibDateKey(nowMs),
        updatedAt: new Date(nowMs).toISOString(),
      };
      userState.attempts.unshift(attemptRecord);
      userState.attempts = userState.attempts.slice(0, 120);
      allAttempts[key] = userState;
      writeJsonSafe(files.attempts, allAttempts);
    }

    return {
      answeredCount: results.length,
      bestCount,
      totalScore,
      maxPossible,
      accuracy: results.length > 0 ? Math.round((bestCount / results.length) * 100) : 0,
      results,
    };
  }

  function getDashboardData(userKey, { nowMs = Date.now() } = {}) {
    const tax = loadTaxonomy();
    const prefs = getPreferences(userKey);
    const userState = getUserAttemptData(userKey);
    const reviewList = Object.values(userState.reviews || {});
    const todayKey = formatWibDateKey(nowMs);
    const todayAnswered = (userState.attempts || [])
      .filter((a) => a.dayKey === todayKey)
      .reduce((sum, a) => sum + (Number(a.answeredCount) || 0), 0);

    // Reuse Phase 04/06 deterministic learning engine (NO duplicate engine!)
    const analysis = analyzeProgress({
      program: 'pppk',
      attempts: userState.attempts || [],
      reviewItems: reviewList,
      dailyLogs: (userState.attempts || []).map((a) => ({ dayKey: a.dayKey, completed: a.finished, answers: a.answers })),
      nowMs,
    });

    const poolAll = prefs.track
      ? getLearnerPppkPool({ track: prefs.track, occupation: '', includeShared: true })
      : [];
    const poolSpecific = prefs.track && prefs.occupation
      ? getLearnerPppkPool({ track: prefs.track, occupation: prefs.occupation, includeShared: true })
      : poolAll;

    const attemptedIds = new Set();
    const incorrectIds = new Set();
    for (const r of reviewList) {
      attemptedIds.add(r.questionId);
      if (r.lastResult === 'mistake' || (Number(r.mistakeCount) || 0) > 0 && r.status !== 'mastered') {
        incorrectIds.add(r.questionId);
      }
    }

    const recentMistakes = reviewList
      .filter((r) => r.lastResult === 'mistake')
      .sort((a, b) => String(b.lastReviewedAt || '').localeCompare(String(a.lastReviewedAt || '')))
      .slice(0, 6);

    const trackMeta = (tax.tracks || []).find((t) => t.id === prefs.track) || null;
    const occMeta = trackMeta
      ? (trackMeta.occupations || []).find((o) => o.id === prefs.occupation) || null
      : null;

    const studyPlan = [
      { day: 'Hari 1', focus: analysis.weakestCategory || 'Manajerial', target: Math.min(prefs.dailyGoal, Math.max(5, poolAll.length)) },
      { day: 'Hari 2', focus: 'Teknis Bidang', target: Math.min(prefs.dailyGoal, Math.max(5, poolAll.filter((q) => q.category === 'Teknis').length)) },
      { day: 'Hari 3', focus: 'Ulasan H+1/H+3', target: Math.max(analysis.dueReviewCount, 5) },
      { day: 'Hari 4', focus: 'Sosial Kultural', target: 5 },
      { day: 'Hari 5', focus: 'Wawancara', target: 5 },
    ];

    const availableCounts = {
      allTrackPublished: poolAll.length,
      occupationSpecificPlusShared: poolSpecific.length,
      unattempted: poolAll.filter((q) => !attemptedIds.has(q.id)).length,
      incorrect: poolAll.filter((q) => incorrectIds.has(q.id)).length,
      byCategory: {},
    };
    for (const q of poolAll) {
      availableCounts.byCategory[q.category] = (availableCounts.byCategory[q.category] || 0) + 1;
    }

    return {
      preferences: prefs,
      trackMeta,
      occupationMeta: occMeta,
      disclaimer: tax.disclaimer,
      catRules2024: tax.catRules2024,
      dailyProgress: {
        todayAnswered,
        dailyGoal: prefs.dailyGoal,
        completed: todayAnswered >= prefs.dailyGoal,
      },
      analysis,
      recentMistakes,
      examHistory: (userState.attempts || []).slice(0, 10),
      studyPlan,
      availableCounts,
      reviewIntervalsDays: REVIEW_INTERVALS_DAYS.slice(),
    };
  }

  function buildSession(userKey, {
    mode = 'latihan',
    track = '',
    occupation = '',
    category = '',
    competency = '',
    difficulty = '',
    collection = '',
    count = 10,
    filterType = 'all',
  } = {}) {
    const prefs = getPreferences(userKey);
    const activeTrack = PPPK_TRACKS.includes(track) ? track : prefs.track;
    if (!activeTrack) {
      return { ok: false, error: 'Pilih program PPPK (Guru, Teknis, atau Kesehatan) terlebih dahulu.' };
    }
    const userState = getUserAttemptData(userKey);
    const reviewList = Object.values(userState.reviews || {});
    const attemptedIds = new Set(reviewList.map((r) => r.questionId));
    const incorrectIds = new Set(
      reviewList.filter((r) => r.lastResult === 'mistake' || (r.status === 'due' && r.mistakeCount > 0)).map((r) => r.questionId)
    );

    let pool = getLearnerPppkPool({
      track: activeTrack,
      occupation: occupation || '',
      category,
      difficulty,
      collection,
      onlyIncorrectIds: mode === 'ulang' || filterType === 'incorrect' ? incorrectIds : null,
      onlyUnattemptedIds: filterType === 'unattempted' ? attemptedIds : null,
    });
    if (competency) {
      pool = pool.filter((q) => (q.competency || '') === competency);
    }

    const reqCount = Math.max(1, Math.min(Number(count) || 10, pool.length || 1));
    let selected;
    if (mode === 'cat') {
      // Deterministic balanced CAT sample proportionally prioritizing Teknis, Manajerial, Sosial Kultural, Wawancara
      selected = selectAdaptiveQuestions(pool, {}, { count: reqCount, isPremium: true });
    } else if (mode === 'ulang') {
      selected = pool.slice(0, reqCount);
    } else {
      const analysis = analyzeProgress({ program: 'pppk', attempts: userState.attempts || [], reviewItems: reviewList });
      selected = selectAdaptiveQuestions(pool, analysis, { count: reqCount, isPremium: true, category });
    }

    return {
      ok: true,
      mode,
      track: activeTrack,
      occupation: occupation || '',
      availableTotal: pool.length,
      durationMinutes: mode === 'cat' ? Math.max(5, Math.round((selected.length * 130) / 145)) : null,
      questions: stripPppkKeysForLearner(selected),
    };
  }

  function findSimilar(questionId, { track = '', limit = 3 } = {}) {
    const bank = loadBank();
    const target = bank.find((q) => q.id === questionId);
    if (!target) return [];
    const safeTrack = PPPK_TRACKS.includes(track) ? track : (target.track !== 'all' ? target.track : '');
    const pool = getLearnerPppkPool({ track: safeTrack, includeShared: true });
    const scored = pool
      .filter((q) => q.id !== questionId)
      .map((q) => {
        let s = 0;
        if (q.category === target.category) s += 15;
        if (q.competency === target.competency) s += 20;
        if (q.occupation === target.occupation && q.occupation !== 'umum') s += 10;
        if (q.difficulty === target.difficulty) s += 4;
        return { q, s };
      })
      .filter((x) => x.s >= 15)
      .sort((a, b) => b.s - a.s);
    return stripPppkKeysForLearner(scored.slice(0, Math.max(1, Math.min(limit, 5))).map((x) => x.q));
  }

  function parseAndValidateBulkImport(rawContent) {
    const bank = loadBank();
    const existingTexts = new Set(bank.map((q) => normalizePromptText(q.text)));
    const existingIds = new Set(bank.map((q) => q.id));
    let parsed;
    try {
      parsed = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
    } catch (_) {
      return { ok: false, error: 'Format JSON batch PPPK tidak valid.', accepted: [], rejected: [] };
    }
    const candidates = Array.isArray(parsed) ? parsed : [parsed];
    const accepted = [];
    const rejected = [];
    for (let i = 0; i < candidates.length; i++) {
      const check = validateQuestionInput(candidates[i], existingTexts, existingIds);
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

  function exportCsv(questions = null) {
    const list = Array.isArray(questions) ? questions : loadBank();
    const headers = [
      'id', 'collection', 'track', 'occupation', 'category', 'competency', 'difficulty',
      'text', 'optionA', 'optionB', 'optionC', 'optionD', 'optionE',
      'weights', 'explanation', 'reference', 'clinicalReviewRequired', 'reviewStatus', 'version',
    ];
    const lines = [headers.join(',')];
    for (const q of list) {
      const opts = Array.isArray(q.options) ? q.options : [];
      lines.push(
        [
          q.id || '', q.collection || '', q.track || '', q.occupation || '',
          q.category || '', q.competency || '', q.difficulty || '',
          q.text || '', opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || '', opts[4] || '',
          Array.isArray(q.weights) ? q.weights.join('|') : '',
          q.explanation || '', q.referenceMeta?.source || '',
          q.clinicalReviewRequired ? 'true' : 'false',
          q.reviewStatus || '', Number(q.version) || 1,
        ].map(csvEscapeCell).join(',')
      );
    }
    return '\uFEFF' + lines.join('\n');
  }

  function listReports() {
    const list = readJsonSafe(files.reports, []);
    return Array.isArray(list) ? list : [];
  }

  function saveReport({ questionId, reason, details, reporterEmail = '' }) {
    const qid = sanitizeText(questionId, 64);
    const cleanReason = sanitizeText(reason, 80);
    if (!qid || !cleanReason) return { ok: false, error: 'ID soal dan alasan laporan wajib diisi.' };
    const list = listReports();
    const report = {
      id: `RPPT-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      program: 'pppk',
      questionId: qid,
      reason: cleanReason,
      details: sanitizeText(details, 800),
      reporterEmail: sanitizeText(reporterEmail, 120),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    list.unshift(report);
    writeJsonSafe(files.reports, list.slice(0, 500));
    return { ok: true, report };
  }

  function resolveReport(reportId, status = 'resolved', note = '', actor = 'owner') {
    const list = listReports();
    const idx = list.findIndex((r) => r.id === reportId);
    if (idx < 0) return null;
    list[idx] = {
      ...list[idx],
      status: ['open', 'reviewing', 'resolved', 'dismissed'].includes(status) ? status : 'resolved',
      resolutionNote: sanitizeText(note, 300),
      resolvedBy: sanitizeText(actor, 60),
      resolvedAt: new Date().toISOString(),
    };
    writeJsonSafe(files.reports, list);
    return list[idx];
  }

  function computeQuestionPerformance() {
    const allAttempts = loadAllAttempts();
    const stats = {};
    for (const userState of Object.values(allAttempts)) {
      for (const att of userState?.attempts || []) {
        for (const ans of att?.answers || []) {
          const qid = ans.questionId;
          if (!qid) continue;
          if (!stats[qid]) stats[qid] = { questionId: qid, attempts: 0, bestCount: 0, totalScore: 0, maxScoreSum: 0 };
          stats[qid].attempts += 1;
          if (ans.correct) stats[qid].bestCount += 1;
          stats[qid].totalScore += Number(ans.score) || 0;
          stats[qid].maxScoreSum += Number(ans.maxScore) || 5;
        }
      }
    }
    return Object.fromEntries(
      Object.entries(stats).map(([qid, s]) => [
        qid,
        {
          attempts: s.attempts,
          bestRate: s.attempts > 0 ? Math.round((s.bestCount / s.attempts) * 100) : 0,
          avgScore: s.attempts > 0 ? Number((s.totalScore / s.attempts).toFixed(2)) : 0,
        },
      ])
    );
  }

  return {
    loadTaxonomy,
    saveTaxonomyUpdate,
    loadBank,
    getStats,
    validateQuestionInput,
    createQuestion,
    updateQuestion,
    restoreVersion,
    getLearnerPppkPool,
    stripPppkKeysForLearner,
    getPreferences,
    savePreferences,
    gradePppkAnswers,
    getDashboardData,
    buildSession,
    findSimilar,
    parseAndValidateBulkImport,
    exportCsv,
    listReports,
    saveReport,
    resolveReport,
    computeQuestionPerformance,
  };
}

const defaultStore = createPppkStore();

module.exports = {
  PPPK_TRACKS,
  PPPK_CATEGORIES,
  WEIGHTED_CATEGORIES,
  PPPK_REVIEW_STATUSES,
  PPPK_DIFFICULTIES,
  isValidPppkWeights,
  maxScoreForCategory,
  createPppkStore,
  defaultStore,
};
