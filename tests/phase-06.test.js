'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const { createGasRuntime } = require('../gas-runtime');
const { createApp } = require('../server');
const {
  REVIEW_INTERVALS_DAYS,
  computeNextReviewState,
  computeTopicMastery,
  detectRepeatedMistakes,
  selectAdaptiveQuestions,
} = require('../lib/learning-engine');
const {
  normalizePromptText,
  loadStructuredBank,
  getCollectionSummary,
  isValidTkpWeights,
  isValidBinaryWeights,
  stripKeysForLearner,
  gradeSubmittedAnswers,
  findSimilarQuestions,
  parseAndValidateBulkImport,
  exportQuestionsCsv,
} = require('../lib/question-bank');

const ROOT = path.join(__dirname, '..');

function startServer() {
  const { app } = createApp({ repository: null });
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('Structured CPNS bank totals 206 unique questions with zero duplicate IDs or texts', () => {
  const gas = createGasRuntime();
  const bank = loadStructuredBank(gas);
  assert.equal(bank.length, 206, `Expected 131 + 75 = 206 questions, got ${bank.length}`);

  const ids = new Set();
  const texts = new Set();
  for (const q of bank) {
    assert.ok(q.id, 'Question ID must exist');
    assert.equal(ids.has(q.id), false, `Duplicate ID found: ${q.id}`);
    ids.add(q.id);

    const norm = normalizePromptText(q.text);
    assert.ok(norm.length >= 10, `Text too short for ${q.id}`);
    assert.equal(texts.has(norm), false, `Duplicate normalized text for ${q.id}`);
    texts.add(norm);
  }
});

test('All 206 questions have valid options, weights, TKP 1-5 permutations, and TWK/TIU single-5 keys', () => {
  const gas = createGasRuntime();
  const bank = loadStructuredBank(gas);

  for (const q of bank) {
    assert.ok(Array.isArray(q.options) && q.options.length === 5, `Expected 5 options on ${q.id}`);
    assert.ok(Array.isArray(q.weights) && q.weights.length === 5, `Expected 5 weights on ${q.id}`);
    if (q.category === 'TKP') {
      assert.equal(isValidTkpWeights(q.weights), true, `Invalid TKP weights on ${q.id}: ${q.weights}`);
    } else {
      assert.equal(isValidBinaryWeights(q.weights), true, `Invalid binary weights on ${q.id}: ${q.weights}`);
    }
    assert.ok((q.explanationShort || '').length >= 25, `Short explanation too brief on ${q.id}`);
    assert.ok((q.explanationFull || '').length >= 50, `Full explanation too brief on ${q.id}`);
  }
});

test('All 75 new CPNS 2026 questions contain full educational metadata fields', () => {
  const gas = createGasRuntime();
  const bank = loadStructuredBank(gas).filter((q) => q.id.startsWith('CPNS26-'));
  assert.equal(bank.length, 75);

  for (const q of bank) {
    assert.equal(q.collection, 'cpns-2026');
    assert.equal(q.status, 'published', `${q.id} should be published`);
    assert.ok(q.subcategory, `${q.id} missing subcategory`);
    assert.ok(q.learningObjective, `${q.id} missing learningObjective`);
    assert.ok(q.explanationShort.length >= 25, `${q.id} missing explanationShort`);
    assert.ok(q.explanationFull.length >= 60, `${q.id} missing explanationFull`);
    assert.ok(q.explanationBeginner.length >= 30, `${q.id} missing explanationBeginner`);
    assert.equal(q.wrongChoiceExplanations.length, 5, `${q.id} must explain all 5 choices`);
    assert.ok(q.commonMistakes, `${q.id} missing commonMistakes`);
    assert.ok(q.shortcutMethod, `${q.id} missing shortcutMethod`);
    assert.ok(q.estimatedSeconds >= 15 && q.estimatedSeconds <= 180, `${q.id} invalid estimatedSeconds`);
    assert.ok(q.referenceMeta && q.referenceMeta.source, `${q.id} missing referenceMeta`);
  }
});

test('Independent mathematical verification for batch-2026-tiu-01 numeric answers', () => {
  const gas = createGasRuntime();
  const byId = new Map(loadStructuredBank(gas).map((q) => [q.id, q]));

  // Helper returning selected option text for answer key index
  const keyText = (id) => {
    const q = byId.get(id);
    assert.ok(q, `Missing ${id}`);
    return q.options[q.weights.indexOf(5)];
  };

  // TIU-007: 4, 7, 13, 22, 34 -> +3,+6,+9,+12,+15 = 49
  assert.equal(Number(keyText('CPNS26-TIU-007')), 34 + 15);
  // TIU-008: 12,5,16,10,20,15 -> 24, 20
  assert.equal(keyText('CPNS26-TIU-008'), `${20 + 4}, ${15 + 5}`);
  // TIU-009: P = 3/8*240 = 90, Q = 0.45*200 = 90 => P = Q
  assert.equal((3 / 8) * 240, 0.45 * 200);
  assert.equal(keyText('CPNS26-TIU-009'), 'P = Q');
  // TIU-010: x+y=10, x,y>0 => max xy = 25 => P <= Q
  assert.equal(keyText('CPNS26-TIU-010'), 'P ≤ Q');
  // TIU-011: 64^2 - 36^2 = 2800
  assert.equal(64 * 64 - 36 * 36, 2800);
  assert.equal(keyText('CPNS26-TIU-011'), '2.800');
  // TIU-012: 07:45 + (150/60)*60 + 20 = 07:45 + 170 min = 10:35
  const arrivalMin = 7 * 60 + 45 + (150 / 60) * 60 + 20;
  assert.equal(`${String(Math.floor(arrivalMin / 60)).padStart(2, '0')}.${String(arrivalMin % 60).padStart(2, '0')}`, '10.35');
  assert.equal(keyText('CPNS26-TIU-012'), '10.35');
  // TIU-013: (8*15)/12 - 8 = 2
  assert.equal((8 * 15) / 12 - 8, 2);
  assert.equal(keyText('CPNS26-TIU-013'), '2 teknisi');
  // TIU-014: 800000 * 0.75 * 0.90 = 540000
  assert.equal(Math.round(800000 * 0.75 * 0.9), 540000);
  assert.equal(keyText('CPNS26-TIU-014'), 'Rp540.000');
  // TIU-015: (3+5)/(4+3+5) = 8/12 = 2/3
  assert.equal(keyText('CPNS26-TIU-015'), '2/3');
  // TIU-016: (10*78 + 15*88) / 25 = 84
  assert.equal((10 * 78 + 15 * 88) / 25, 84);
  assert.equal(keyText('CPNS26-TIU-016'), '84');
  // TIU-017: ((5-3)/(3+5)) * 1200000 = 300000
  assert.equal(((5 - 3) / (3 + 5)) * 1200000, 300000);
  assert.equal(keyText('CPNS26-TIU-017'), 'Rp300.000');
  // TIU-018: R:S:T = 8:12:15 (sum 35), Tono = (15/35)*70 = 30
  assert.equal((15 / 35) * 70, 30);
  assert.equal(keyText('CPNS26-TIU-018'), '30 tahun');
  // TIU-024: unique schedule Sen=X, Sel=Z, Rab=W, Kam=Y
  assert.equal(keyText('CPNS26-TIU-024'), 'Z');
  // TIU-025: (160-104)/160 = 35%
  assert.equal(Math.round(((160 - 104) / 160) * 100), 35);
  assert.equal(keyText('CPNS26-TIU-025'), '35%');
});

test('All svgAsset figural references point to valid lightweight SVG files', () => {
  const gas = createGasRuntime();
  const figural = loadStructuredBank(gas).filter((q) => q.svgAsset);
  assert.equal(figural.length, 6);

  for (const q of figural) {
    const filePath = path.join(ROOT, 'public', q.svgAsset.replace(/^\//, ''));
    assert.equal(fs.existsSync(filePath), true, `Missing SVG file: ${filePath}`);
    const xml = fs.readFileSync(filePath, 'utf8');
    assert.match(xml, /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(xml, /<\/svg>\s*$/);
    assert.equal(xml.includes('<script'), false, `SVG must not contain scripts: ${q.svgAsset}`);
    assert.ok(Buffer.byteLength(xml) < 10000, `SVG should stay lightweight: ${q.svgAsset}`);
  }
});

test('Enriched audit overlays improve the 7 previously short TKP explanations without modifying Pratinjau.gs', () => {
  const gas = createGasRuntime();
  const byId = new Map(loadStructuredBank(gas).map((q) => [q.id, q]));
  const ids = ['SKD26v1TKP4', 'SKD26v1TKP6', 'SKD26v1TKP7', 'SKD26v1TKP16', 'SKD26v1TKP21', 'SKD26v1TKP22', 'SKD26v1TKP28'];
  for (const id of ids) {
    const q = byId.get(id);
    assert.ok(q, `Missing ${id}`);
    assert.ok(q.explanationFull.length >= 160, `${id} full explanation should be enriched`);
    assert.equal(q.version, 2);
  }
  const summary = getCollectionSummary(Array.from(byId.values()));
  assert.equal(summary.targetTotalCpns, 440);
  assert.equal(summary.totalCpns, 206);
  assert.equal(summary.remainingToTarget, 234);
});

test('Spaced review supports H+1, H+3, H+7, H+14 plus topic mastery, repeated mistakes, and adaptive selection', () => {
  assert.deepEqual(Array.from(REVIEW_INTERVALS_DAYS), [1, 3, 7, 14]);
  const now = Date.UTC(2026, 11, 28, 3, 0, 0);
  const s0 = computeNextReviewState(null, { program: 'cpns', questionId: 'Q1', category: 'TIU', isCorrect: false, nowMs: now });
  const s1 = computeNextReviewState(s0, { program: 'cpns', questionId: 'Q1', category: 'TIU', isCorrect: true, nowMs: now });
  const s2 = computeNextReviewState(s1, { program: 'cpns', questionId: 'Q1', category: 'TIU', isCorrect: true, nowMs: now });
  const s3 = computeNextReviewState(s2, { program: 'cpns', questionId: 'Q1', category: 'TIU', isCorrect: true, nowMs: now });
  const s4 = computeNextReviewState(s3, { program: 'cpns', questionId: 'Q1', category: 'TIU', isCorrect: true, nowMs: now });
  assert.equal(s0.intervalDays, 1);
  assert.equal(s1.intervalDays, 3);
  assert.equal(s2.intervalDays, 7);
  assert.equal(s3.intervalDays, 14);
  assert.equal(s4.status, 'mastered');

  const mastery = computeTopicMastery([
    { program: 'cpns', answers: [{ category: 'TIU', subcategory: 'Deret', correct: false }, { category: 'TIU', subcategory: 'Deret', correct: false }, { category: 'TWK', subcategory: 'UUD', correct: true }] },
  ]);
  assert.equal(mastery[0].subcategory, 'Deret');
  assert.equal(mastery[0].masteryLevel, 'lemah');

  const rep = detectRepeatedMistakes([{ program: 'cpns', questionId: 'Q1', category: 'TIU', mistakeCount: 3 }]);
  assert.equal(rep.length, 1);

  const pool = [
    { id: 'A', category: 'TWK', collection: 'cpns-2024' },
    { id: 'B', category: 'TIU', collection: 'cpns-2026' },
    { id: 'Q1', category: 'TIU', collection: 'cpns-2026' },
  ];
  const sel = selectAdaptiveQuestions(pool, { dueReviews: [{ questionId: 'Q1' }], weakestCategory: 'TIU' }, { count: 2, isPremium: true });
  assert.equal(sel[0].id, 'Q1');
  assert.equal(sel[1].id, 'B');
});

test('stripKeysForLearner leaks zero keys; bulk import rejects duplicates; CSV export neutralizes formulas', () => {
  const gas = createGasRuntime();
  const bank = loadStructuredBank(gas);
  const stripped = stripKeysForLearner(bank.slice(0, 5));
  for (const item of stripped) {
    assert.equal('weights' in item, false);
    assert.equal('correctAnswerIndex' in item, false);
    assert.equal('explanation' in item, false);
    assert.equal('explanationFull' in item, false);
    assert.equal('wrongChoiceExplanations' in item, false);
  }

  const graded = gradeSubmittedAnswers(bank, [{ questionId: 'CPNS26-TIU-007', selectedIndex: 1 }]);
  assert.equal(graded.correctCount, 1);
  assert.equal(graded.totalScore, 5);
  assert.ok(graded.results[0].explanationBeginner.length > 20);

  const similar = findSimilarQuestions(bank, 'CPNS26-TIU-001', { limit: 3, isPremium: true });
  assert.ok(similar.length >= 1);
  assert.equal('weights' in similar[0], false);

  const dupImport = parseAndValidateBulkImport('json', [bank[0]], bank);
  assert.equal(dupImport.ok, true);
  assert.equal(dupImport.accepted.length, 0);
  assert.equal(dupImport.rejected.length, 1);

  const csv = exportQuestionsCsv([{ id: '=CMD()', collection: 'cpns-2026', program: 'cpns', category: 'TWK', text: '+1+1', options: ['a', 'b', 'c', 'd', 'e'], weights: [5, 0, 0, 0, 0], explanation: 'test', status: 'draft' }]);
  assert.ok(csv.includes("'=CMD()"));
  assert.ok(csv.includes("'+1+1"));
});

test('HTTP endpoints: /latihan, collections, session free cap, post-submit grade, and similar lookup', async () => {
  const { server, base } = await startServer();
  try {
    const htmlRes = await fetch(base + '/latihan');
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('Latihan Interaktif'));
    assert.equal(html.includes('SKD26v1TWK'), false, 'HTML must not embed full question bank');

    const colRes = await fetch(base + '/api/questions/collections').then((r) => r.json());
    assert.equal(colRes.ok, true);
    assert.equal(colRes.totalCpns, 756); // 206 legacy+p06 + 550 CPNS 2024/2025 expansion
    assert.equal(colRes.targetTotalCpns, 440);

    const sesRes = await fetch(base + '/api/questions/session?collection=cpns-2026&count=25').then((r) => r.json());
    assert.equal(sesRes.ok, true);
    assert.equal(sesRes.count, 10, 'Free learner must be capped at 10 unique questions');
    assert.ok(sesRes.lockedCount > 0);
    assert.equal('weights' in sesRes.questions[0], false);
    assert.equal('explanationFull' in sesRes.questions[0], false);

    const gradeRes = await fetch(base + '/api/questions/grade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: [{ questionId: 'CPNS26-TIU-001', selectedIndex: 0 }] }),
    }).then((r) => r.json());
    assert.equal(gradeRes.ok, true);
    assert.equal(gradeRes.results[0].isCorrect, true);
    assert.equal(gradeRes.results[0].score, 5);
    assert.ok(gradeRes.results[0].explanationFull.length > 40);

    const figRes = await fetch(base + '/assets/figural/fig-01.svg');
    assert.equal(figRes.status, 200);
  } finally {
    server.close();
  }
});
