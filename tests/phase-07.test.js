'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../server');
const { MemoryTestRepository } = require('../lib/repository');
const { createPppkStore, isValidPppkWeights } = require('../lib/pppk-bank');
const { normalizePromptText } = require('../lib/question-bank');

function createMockAuthVerifier(tokens) {
  return {
    async verifyIdToken(token) {
      const user = tokens[token];
      if (!user) {
        const err = new Error('Token tidak valid.');
        err.status = 401;
        throw err;
      }
      return user;
    },
  };
}

function withTempPppkStore(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lulusaja-pppk-test-'));
  const store = createPppkStore({ runtimeDir: dir });
  try {
    return fn(store, dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function withServer(options, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lulusaja-pppk-http-'));
  const pppkStore = options.pppkStore || createPppkStore({ runtimeDir: dir });
  const { app } = createApp({
    env: Object.assign({ NODE_ENV: 'test', LULUSAJA_OWNER_UID: 'owner-uid-1' }, options.env),
    repository: options.repository || new MemoryTestRepository(),
    authVerifier: options.authVerifier,
    pppkStore,
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl, pppkStore);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('Phase 07: all 90 authored PPPK questions pass integrity, uniqueness, metadata, and CAT 2024 scoring rules', () => {
  withTempPppkStore((store) => {
    const bank = store.loadBank();
    assert.equal(bank.length, 90, 'Expected 90 validated original PPPK questions across 6 batches');

    const ids = new Set();
    const prompts = new Set();
    const catCounts = {};
    const trackCounts = {};
    let clinicalPending = 0;

    for (const q of bank) {
      assert.equal(q.program, 'pppk');
      assert.ok(q.id && !ids.has(q.id), `Duplicate or missing ID: ${q.id}`);
      ids.add(q.id);

      const norm = normalizePromptText(q.text);
      assert.ok(norm.length >= 15 && !prompts.has(norm), `Duplicate or short prompt: ${q.id}`);
      prompts.add(norm);

      assert.ok(isValidPppkWeights(q.category, q.weights), `Invalid weights for ${q.id} (${q.category}): ${JSON.stringify(q.weights)}`);
      assert.equal(q.options.length, q.weights.length, `Options/weights length mismatch for ${q.id}`);
      assert.equal(q.optionExplanations.length, q.options.length, `Missing option explanations for ${q.id}`);
      assert.ok(q.explanation && q.explanation.length >= 15, `Weak explanation: ${q.id}`);
      assert.ok(q.explanationBeginner && q.explanationBeginner.length >= 10, `Missing beginner explanation: ${q.id}`);
      assert.ok(q.conceptLearned, `Missing conceptLearned: ${q.id}`);
      assert.ok(q.commonMistakes, `Missing commonMistakes: ${q.id}`);
      assert.ok(q.tips, `Missing tips: ${q.id}`);
      assert.ok(q.competency, `Missing competency: ${q.id}`);
      assert.ok(q.learningObjective, `Missing learningObjective: ${q.id}`);
      assert.ok(q.referenceMeta && q.referenceMeta.source, `Missing referenceMeta: ${q.id}`);

      if (q.reviewStatus === 'awaiting_clinical_review') {
        assert.equal(q.track, 'kesehatan');
        assert.equal(q.clinicalReviewRequired, true);
        clinicalPending += 1;
      }

      catCounts[q.category] = (catCounts[q.category] || 0) + 1;
      trackCounts[q.track] = (trackCounts[q.track] || 0) + 1;
    }

    assert.equal(catCounts.Manajerial, 15);
    assert.equal(catCounts['Sosial Kultural'], 15);
    assert.equal(catCounts.Wawancara, 15);
    assert.equal(catCounts.Teknis, 45);
    assert.equal(trackCounts.guru, 15);
    assert.equal(trackCounts.teknis, 15);
    assert.equal(trackCounts.kesehatan, 15);
    assert.equal(trackCounts.all, 45);
    assert.equal(clinicalPending, 5, 'Expected 5 clinical-adjacent Kesehatan items held awaiting_clinical_review');
  });
});

test('Phase 07: strict track isolation & clinical safety gate block unreviewed clinical items from learners', () => {
  withTempPppkStore((store) => {
    const guruPool = store.getLearnerPppkPool({ track: 'guru' });
    assert.ok(guruPool.length > 0);
    for (const q of guruPool) {
      assert.equal(q.reviewStatus, 'published');
      assert.ok(q.track === 'guru' || q.track === 'all', `Guru leaked track ${q.track}`);
    }

    const kesPool = store.getLearnerPppkPool({ track: 'kesehatan' });
    assert.equal(kesPool.some((q) => q.reviewStatus === 'awaiting_clinical_review'), false);
    assert.equal(kesPool.some((q) => q.id === 'PPPK-KES-003'), false);
    assert.equal(kesPool.some((q) => q.id === 'PPPK-KES-001'), true);
    assert.equal(kesPool.filter((q) => q.track === 'kesehatan').length, 10);
  });
});

test('Phase 07: admin clinical publish guardrail, versioning increment, and restore snapshot work reliably', () => {
  withTempPppkStore((store) => {
    // Blocked without clinical reviewer verification
    const blocked = store.updateQuestion('PPPK-KES-003', { reviewStatus: 'published' }, 'admin@test.id');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'CLINICAL_REVIEW_REQUIRED');

    // Allowed with explicit clinical reviewer verification
    const okClin = store.updateQuestion(
      'PPPK-KES-003',
      {
        reviewStatus: 'published',
        clinicalReviewerVerified: true,
        clinicalReviewerName: 'dr. Budi Santoso',
      },
      'admin@test.id'
    );
    assert.equal(okClin.ok, true);
    assert.equal(okClin.question.reviewStatus, 'published');
    assert.equal(okClin.question.version, 2);

    // Edit text to v2 on a Manajerial item, then restore v1
    const orig = store.loadBank().find((q) => q.id === 'PPPK-MAN-001');
    const edited = store.updateQuestion('PPPK-MAN-001', { text: 'Revisi teks soal sementara untuk pengujian versi.' }, 'admin@test.id');
    assert.equal(edited.ok, true);
    assert.equal(edited.question.version, 2);

    const restored = store.restoreVersion('PPPK-MAN-001', 1, 'admin@test.id');
    assert.equal(restored.ok, true);
    assert.equal(restored.question.version, 3);
    assert.equal(restored.question.text, orig.text);
  });
});

test('Phase 07: bulk import rejects duplicates/invalid weights & CSV export neutralizes formulas', () => {
  withTempPppkStore((store) => {
    const res = store.parseAndValidateBulkImport(JSON.stringify([
      {
        id: 'PPPK-MAN-001',
        category: 'Manajerial',
        text: 'Teks baru unik untuk uji duplikat ID saja.',
        options: ['A', 'B', 'C', 'D'],
        weights: [4, 3, 2, 1],
        explanation: 'Penjelasan cukup panjang untuk pengujian.',
      },
      {
        id: 'PPPK-NEW-BADW',
        category: 'Wawancara',
        text: 'Pertanyaan wawancara valid dengan bobot invalid untuk uji validasi.',
        options: ['A', 'B', 'C', 'D'],
        weights: [5, 0, 0, 0],
        explanation: 'Bobot salah karena wawancara wajib 1-4.',
      },
      {
        id: 'PPPK-NEW-OK',
        category: 'Manajerial',
        text: '=SUM(1+1) Pertanyaan uji formula netralisasi CSV di bank PPPK.',
        options: ['A', 'B', 'C', 'D'],
        weights: [4, 2, 3, 1],
        explanation: 'Penjelasan valid untuk item uji impor massal.',
      },
    ]));
    assert.equal(res.ok, true);
    assert.equal(res.rejected.length, 2);
    assert.equal(res.accepted.length, 1);

    const saved = store.createQuestion(res.accepted[0], 'owner');
    assert.equal(saved.ok, true);
    const csv = store.exportCsv();
    assert.ok(csv.startsWith('\uFEFFid,collection,'));
    assert.ok(csv.includes("'=SUM(1+1)"));
  });
});

test('Phase 07: learner grading, spaced-review H+1/H+3/H+7/H+14, and HTTP routes (/pppk, /api/pppk/*, /api/admin/pppk/*)', async () => {
  const authVerifier = createMockAuthVerifier({
    'tok-user': { uid: 'u-pppk-1', email: 'guru@example.com', emailVerified: true, name: 'Rina Guru' },
    'tok-owner': { uid: 'owner-uid-1', email: 'safrizalalal1998@gmail.com', emailVerified: true, name: 'Owner' },
  });

  await withServer({ authVerifier }, async (baseUrl) => {
    // Dedicated /pppk page has exact onboarding cards and NO CPNS/School navigation links
    const pageHtml = await (await fetch(`${baseUrl}/pppk`)).text();
    assert.ok(pageHtml.includes('PPPK'));
    assert.ok(!pageHtml.includes('/latihan'));
    assert.ok(!pageHtml.includes('program=school'));

    // Save preferences
    const prefRes = await fetch(`${baseUrl}/api/pppk/preferences`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-user' },
      body: JSON.stringify({ track: 'guru', occupation: 'guru-kelas-sd', dailyGoal: 10 }),
    });
    assert.equal(prefRes.status, 200);

    // Fetch session — verify keys are stripped!
    const sessRes = await fetch(`${baseUrl}/api/pppk/session?mode=latihan&count=5`, {
      headers: { Authorization: 'Bearer tok-user' },
    });
    assert.equal(sessRes.status, 200);
    const sess = await sessRes.json();
    assert.equal(sess.questions.length, 5);
    assert.equal('weights' in sess.questions[0], false);
    assert.equal('explanation' in sess.questions[0], false);
    assert.equal('correctAnswerIndex' in sess.questions[0], false);

    // Grade answer server-side — verify all 6 explanation sections returned & dashboard updates
    const gradeRes = await fetch(`${baseUrl}/api/pppk/grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-user' },
      body: JSON.stringify({
        mode: 'latihan',
        track: 'guru',
        occupation: 'guru-kelas-sd',
        submissions: [{ questionId: 'PPPK-MAN-001', selectedIndex: 1 }], // score 2 (not best)
      }),
    });
    assert.equal(gradeRes.status, 200);
    const graded = await gradeRes.json();
    const r = graded.results[0];
    assert.equal(r.score, 2);
    assert.equal(r.maxScore, 4);
    assert.equal(r.isBest, false);
    assert.ok(r.bestAnswer);
    assert.ok(r.explanation);
    assert.ok(r.explanationBeginner);
    assert.equal(r.optionExplanations.length, 4);
    assert.ok(r.conceptLearned);
    assert.ok(r.commonMistakes);
    assert.ok(r.tips);
    assert.equal(r.reviewSchedule.intervalDays, 1);
    assert.deepEqual(r.reviewSchedule.intervalsHint, [1, 3, 7, 14]);

    // Admin RBAC enforcement
    const denied = await fetch(`${baseUrl}/api/admin/pppk/overview`, {
      headers: { Authorization: 'Bearer tok-user' },
    });
    assert.equal(denied.status, 403);

    const adminOk = await fetch(`${baseUrl}/api/admin/pppk/overview`, {
      headers: { Authorization: 'Bearer tok-owner' },
    });
    assert.equal(adminOk.status, 200);
    const adminData = await adminOk.json();
    assert.equal(adminData.stats.total, 90);
    assert.equal(adminData.stats.awaitingClinicalReview, 5);
  });
});
