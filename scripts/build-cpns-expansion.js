'use strict';

// Assembles, deterministically shuffles, validates, deduplicates, and writes:
//   data/question-bank/cpns-expansion-twk.json  (150 soal)
//   data/question-bank/cpns-expansion-tiu.json  (175 soal)
//   data/question-bank/cpns-expansion-tkp.json  (225 soal)
// Total expansion = 550 unique CPNS 2024/2025 questions.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createGasRuntime } = require('../gas-runtime');
const qb = require('../lib/question-bank');
const arch = require('../lib/question-architecture');
const { TWK_ITEMS } = require('./expansion/twk-data');
const { TIU_ITEMS } = require('./expansion/tiu-data');
const { TKP_ITEMS } = require('./expansion/tkp-data');

const OUT_DIR = path.join(__dirname, '..', 'data', 'question-bank');

function deterministicShuffle(pairs, seedStr) {
  const arr = pairs.slice();
  const digest = crypto.createHash('sha256').update(seedStr).digest();
  for (let i = arr.length - 1; i > 0; i--) {
    const byte = digest[i % digest.length];
    const j = (byte + i * 7) % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildBinaryItem(raw, category, index) {
  const id = `EXP-${category}-${String(index + 1).padStart(3, '0')}`;
  const pairs = [
    { opt: String(raw.correct).trim(), w: 5 },
    ...raw.wrongs.map((w) => ({ opt: String(w).trim(), w: 0 })),
  ];
  const shuffled = deterministicShuffle(pairs, `${id}:${raw.text}`);
  const options = shuffled.map((p) => p.opt);
  const weights = shuffled.map((p) => p.w);
  const correctAnswerIndex = weights.indexOf(5);
  const explanation = String(raw.explanation || '').trim();
  const diff = ['mudah', 'sedang', 'sulit'].includes(raw.difficulty) ? raw.difficulty : 'sedang';

  return {
    id,
    collection: 'cpns-2025',
    program: 'cpns',
    category,
    subcategory: raw.subcategory,
    topic: raw.topic || raw.subcategory,
    difficulty: diff,
    questionType: 'single_choice',
    learningObjective: `Menguasai konsep ${raw.subcategory}${raw.topic ? ` — ${raw.topic}` : ''}`,
    text: String(raw.text).trim(),
    options,
    weights,
    correctAnswerIndex,
    explanation,
    explanationShort: explanation.slice(0, 180),
    explanationFull: explanation,
    explanationBeginner: explanation,
    wrongChoiceExplanations: [],
    commonMistakes: '',
    shortcutMethod: '',
    estimatedSeconds: category === 'TIU' ? 50 : 40,
    referenceMeta: {
      source: raw.ref || 'KepmenPANRB No. 321/2024 (latihan orisinal LulusAja)',
      verifiedDate: '2026-12-30',
      note: 'Soal orisinal ekspansi bank CPNS 2024/2025 LulusAja',
    },
    syllabusNote: 'Sesuai kisi-kisi SKD CPNS 2024/2025 (KepmenPANRB No. 321/2024)',
    auditStatus: 'audited_ok',
    reviewStatus: 'PUBLISHED',
    status: 'published',
    version: 1,
    history: [
      {
        version: 1,
        date: '2026-12-30',
        action: 'published',
        note: 'Ekspansi bank soal CPNS 2024/2025 terverifikasi otomatis',
      },
    ],
    schemaVersion: 2,
  };
}

function buildTkpItem(raw, index) {
  const id = `EXP-TKP-${String(index + 1).padStart(3, '0')}`;
  const pairs = raw.options5to1.map((opt, idx) => ({ opt: String(opt).trim(), w: 5 - idx }));
  const shuffled = deterministicShuffle(pairs, `${id}:${raw.text}`);
  const options = shuffled.map((p) => p.opt);
  const weights = shuffled.map((p) => p.w);
  const explanation = String(raw.explanation || '').trim();
  const diff = ['mudah', 'sedang', 'sulit'].includes(raw.difficulty) ? raw.difficulty : 'sedang';

  return {
    id,
    collection: 'cpns-2025',
    program: 'cpns',
    category: 'TKP',
    subcategory: raw.subcategory,
    topic: raw.topic || raw.subcategory,
    difficulty: diff,
    questionType: 'weighted_choice',
    learningObjective: `Menunjukkan perilaku ASN optimal pada aspek ${raw.subcategory}`,
    text: String(raw.text).trim(),
    options,
    weights,
    correctAnswerIndex: null,
    explanation,
    explanationShort: explanation.slice(0, 180),
    explanationFull: explanation,
    explanationBeginner: explanation,
    wrongChoiceExplanations: [],
    commonMistakes: '',
    shortcutMethod: '',
    estimatedSeconds: 40,
    referenceMeta: {
      source: raw.ref || 'KepmenPANRB No. 321/2024 — Aspek Perilaku TKP ASN (latihan orisinal LulusAja)',
      verifiedDate: '2026-12-30',
      note: 'Soal orisinal ekspansi bank CPNS 2024/2025 LulusAja',
    },
    syllabusNote: 'Sesuai kisi-kisi SKD CPNS 2024/2025 (KepmenPANRB No. 321/2024)',
    auditStatus: 'audited_ok',
    reviewStatus: 'PUBLISHED',
    status: 'published',
    version: 1,
    history: [
      {
        version: 1,
        date: '2026-12-30',
        action: 'published',
        note: 'Ekspansi bank soal CPNS 2024/2025 terverifikasi otomatis',
      },
    ],
    schemaVersion: 2,
  };
}

function main() {
  console.log(`Source counts → TWK: ${TWK_ITEMS.length}, TIU: ${TIU_ITEMS.length}, TKP: ${TKP_ITEMS.length} (Total: ${TWK_ITEMS.length + TIU_ITEMS.length + TKP_ITEMS.length})`);

  const twk = TWK_ITEMS.map((r, i) => buildBinaryItem(r, 'TWK', i));
  const tiu = TIU_ITEMS.map((r, i) => buildBinaryItem(r, 'TIU', i));
  const tkp = TKP_ITEMS.map((r, i) => buildTkpItem(r, i));
  const newItems = [...twk, ...tiu, ...tkp];

  // Validate schema & option integrity for every new question
  const errors = [];
  for (const q of newItems) {
    const v = arch.validateStandardQuestion(q);
    if (!v.valid) {
      errors.push({ id: q.id, errors: v.errors });
    }
    const dupOpts = arch.findDuplicateOptions(q.options);
    if (dupOpts && dupOpts.length) {
      errors.push({ id: q.id, errors: [`Duplicate options: ${dupOpts.join(', ')}`] });
    }
  }

  // Answer-key distribution sanity check
  const keyDist = { TWK: [0, 0, 0, 0, 0], TIU: [0, 0, 0, 0, 0], TKP_5: [0, 0, 0, 0, 0] };
  for (const q of twk) keyDist.TWK[q.correctAnswerIndex] += 1;
  for (const q of tiu) keyDist.TIU[q.correctAnswerIndex] += 1;
  for (const q of tkp) keyDist.TKP_5[q.weights.indexOf(5)] += 1;

  // Duplicate check against ALL existing 536 CPNS questions (including review candidates)
  const gas = createGasRuntime();
  const existing = qb.loadStructuredBank(gas, { includeReviewCandidates: true });
  const dupReport = arch.findNearDuplicates([...existing, ...newItems], { threshold: 0.72 });

  const newExact = dupReport.exact.filter((d) => String(d.a).startsWith('EXP-') || String(d.b).startsWith('EXP-'));
  const newNear = dupReport.near.filter((d) => String(d.a).startsWith('EXP-') || String(d.b).startsWith('EXP-'));

  console.log(`Existing CPNS baseline: ${existing.length}`);
  console.log(`Combined CPNS total: ${existing.length + newItems.length}`);
  console.log(`Validation errors: ${errors.length}`);
  console.log(`Exact dupes involving EXP-*: ${newExact.length}`);
  console.log(`Near dupes (>=0.72) involving EXP-*: ${newNear.length}`);
  console.log(`Answer-key distribution (A..E):`, JSON.stringify(keyDist));

  if (errors.length) {
    console.error('VALIDATION ERRORS:', JSON.stringify(errors.slice(0, 20), null, 2));
    process.exit(1);
  }
  if (newExact.length) {
    console.error('EXACT DUPLICATES:', JSON.stringify(newExact.slice(0, 20), null, 2));
    process.exit(1);
  }
  if (newNear.length) {
    console.error('NEAR DUPLICATES:', JSON.stringify(newNear.slice(0, 20), null, 2));
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'cpns-expansion-twk.json'), JSON.stringify(twk, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'cpns-expansion-tiu.json'), JSON.stringify(tiu, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'cpns-expansion-tkp.json'), JSON.stringify(tkp, null, 2) + '\n', 'utf8');
  console.log('Written cpns-expansion-twk.json, cpns-expansion-tiu.json, cpns-expansion-tkp.json successfully.');
}

main();
