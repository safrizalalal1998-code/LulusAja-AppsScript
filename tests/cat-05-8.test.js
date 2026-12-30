'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

const { createApp } = require('../server');
const {
  PROGRAM_PRICING,
  FREE_QUESTION_LIMIT,
  computeOrderPrice,
  isAcceptedOrderAmount,
  hasProgramEntitlement,
  formatIdr,
  getPublicConfig,
} = require('../lib/pricing');
const {
  REVIEW_INTERVALS_DAYS,
  canShuffleOptions,
  buildSafeOptionOrder,
  applyOptionOrder,
  remapDisplayedToOriginal,
  remapOriginalToDisplayed,
  isWeightedQuestion,
  computeNextReviewSchedule,
  computeAdaptiveLevel,
  createExposureStore,
} = require('../lib/question-rotation');
const { MemoryTestRepository } = require('../lib/repository');
const { createWorkspaceService } = require('../lib/workspace-service');
const { createResultsStore } = require('../lib/results-service');

function mkTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function make100QuestionsFixture(program = 'cpns') {
  const cats = ['TWK', 'TIU', 'TKP'];
  const diffs = ['mudah', 'sedang', 'sulit'];
  return Array.from({ length: 100 }, (_, i) => {
    const cat = cats[i % cats.length];
    const diff = diffs[i % diffs.length];
    return {
      id: `fx_${program}_${String(i + 1).padStart(3, '0')}`,
      familyId: `fam_${program}_${String(i + 1).padStart(3, '0')}`,
      program,
      category: cat,
      topic: `${cat} Topik ${(i % 4) + 1}`,
      difficulty: diff,
      text: `Pertanyaan uji rotasi #${i + 1} (${cat})`,
      options: ['Opsi 1', 'Opsi 2', 'Opsi 3', 'Opsi 4', 'Opsi 5'],
      correctAnswerIndex: i % 5,
      weights: cat === 'TKP'
        ? [1, 2, 3, 4, 5].map((_, j) => ((j + i) % 5) + 1)
        : [0, 1, 2, 3, 4].map((j) => (j === i % 5 ? 5 : 0)),
      explanation: `Pembahasan soal #${i + 1}`,
      isFree: i < 10,
      status: 'published',
    };
  });
}

function signTestJwt(claims) {
  const hdr = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${hdr}.${body}.sig`;
}

function makeTestVerifier() {
  return {
    configured: true,
    async verifyIdToken(token) {
      const parts = String(token || '').split('.');
      if (parts.length !== 3) throw new Error('Token tidak valid');
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return {
        uid: claims.sub,
        email: claims.email,
        emailVerified: Boolean(claims.email_verified),
        name: claims.name || 'Peserta Uji',
        authTime: Math.floor(Date.now() / 1000),
        signInProvider: 'password',
      };
    },
  };
}

function startServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

// ---------------------------------------------------------------------------
// 1. MANDATORY PRICING 2.0 TEST (integer IDR, server-authoritative, snapshots)
// ---------------------------------------------------------------------------
test('Pricing 2.0: CPNS 50000, PPPK 50000, Sekolah 100000 + server-authoritative snapshots', () => {
  assert.equal(FREE_QUESTION_LIMIT, 10);
  assert.equal(PROGRAM_PRICING.cpns.price, 50000);
  assert.equal(PROGRAM_PRICING.pppk.price, 50000);
  assert.equal(PROGRAM_PRICING.school.price, 100000);
  assert.equal(formatIdr(50000), 'Rp50.000');
  assert.equal(formatIdr(100000), 'Rp100.000');

  const cpnsOrder = computeOrderPrice('cpns', 'nv01');
  const pppkOrder = computeOrderPrice('pppk', 'pppk_prem');
  const schoolOrder = computeOrderPrice('school', 'school_prem');
  assert.equal(cpnsOrder.amount, 50000);
  assert.equal(cpnsOrder.priceSnapshot.amount, 50000);
  assert.equal(cpnsOrder.pricingVersion, '2.0');
  assert.equal(pppkOrder.amount, 50000);
  assert.equal(pppkOrder.priceSnapshot.amount, 50000);
  assert.equal(schoolOrder.amount, 100000);
  assert.equal(schoolOrder.priceSnapshot.amount, 100000);

  // Retired Max blocked for new orders
  assert.equal(computeOrderPrice('cpns', 'max01').allowed, false);
  // Historical order amounts stay accepted
  assert.equal(isAcceptedOrderAmount('nv01', 150000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 100000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 15000, false), true);
  assert.equal(isAcceptedOrderAmount('max01', 200000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 999, true), false);

  const pub = getPublicConfig();
  assert.equal(pub.pricingVersion, '2.0');
  assert.equal(pub.programPricing.cpns.price, 50000);
  assert.equal(pub.programPricing.pppk.price, 50000);
  assert.equal(pub.programPricing.school.price, 100000);
});

test('Pricing 2.0 HTTP: order endpoint enforces per-program server prices & ignores client tampering', async () => {
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: 'shining-airway-2c43l',
    databaseId: '(default)',
    firebaseConfig: { projectId: 'shining-airway-2c43l', apiKey: 'pub-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: repo,
    env: { NODE_ENV: 'test', LULUSAJA_OWNER_UID: 'owner-uid-1', LULUSAJA_OWNER_EMAIL: 'safrizalalal1998@gmail.com' },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    const tok = signTestJwt({ sub: 'u_price_v2', email: 'buyer@example.com', email_verified: true, name: 'Pembeli' });
    const cases = [
      { program: 'cpns', packId: 'nv01', expected: 50000 },
      { program: 'pppk', packId: 'pppk_prem', expected: 50000 },
      { program: 'school', packId: 'school_prem', expected: 100000 },
    ];
    for (const c of cases) {
      const r = await fetch(`${baseUrl}/api/payments/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ program: c.program, packId: c.packId, amount: 1, price: 1, discount: 99999 }),
      });
      assert.equal(r.status, 201);
      const data = await r.json();
      assert.equal(data.pendingOrderCreated, true);
      assert.equal(data.order.program, c.program);
      assert.equal(data.order.amount, c.expected);
      assert.equal(data.order.priceSnapshot.amount, c.expected);
      assert.equal(data.order.status, 'Menunggu');
    }

    // Verify rendered homepage displays Pricing 2.0 and no legacy strikeout
    const home = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(home.includes('Pilih Paket Belajarmu'));
    assert.ok(home.includes('Rp50.000'));
    assert.ok(home.includes('Rp100.000'));
    assert.ok(home.includes('Aktifkan Premium CPNS'));
    assert.ok(!home.includes('Rp150.000'));
    assert.ok(!home.includes('Rp180.000'));
    assert.ok(!home.includes('HEMAT Rp30.000'));
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    server.close();
  }
});

// ---------------------------------------------------------------------------
// 2. INDEPENDENT PER-PROGRAM ENTITLEMENTS & OWNER BYPASS
// ---------------------------------------------------------------------------
test('Entitlements: independent per program, switching never transfers, owner bypasses all', () => {
  const future = Date.now() + 86400000 * 30;
  const expired = Date.now() - 86400000;
  const ents = {
    pppk: { status: 'active', activatedAt: Date.now(), expiresAt: future, paymentRef: 'REF-1', priceSnapshot: 50000 },
    cpns: { status: 'active', activatedAt: Date.now() - 86400000 * 40, expiresAt: expired },
  };
  assert.equal(hasProgramEntitlement(ents, 'pppk').active, true);
  assert.equal(hasProgramEntitlement(ents, 'cpns').active, false);
  assert.equal(hasProgramEntitlement(ents, 'cpns').status, 'expired');
  assert.equal(hasProgramEntitlement(ents, 'school').active, false);

  // Owner bypass grants all programs
  for (const p of ['cpns', 'pppk', 'school']) {
    const o = hasProgramEntitlement({}, p, { isOwner: true });
    assert.equal(o.active, true);
    assert.equal(o.source, 'owner');
  }
});

// ---------------------------------------------------------------------------
// 3. CROSS-PROGRAM FREE 10-QUESTION LIMIT
// ---------------------------------------------------------------------------
test('Cross-program free cap allows 10 unique total, allows repeats, blocks 11th new question', () => {
  const dir = mkTempDir('la-free-cap-');
  const store = createExposureStore(dir);
  const uid = 'free_user_1';

  assert.equal(store.allocateFreeQuestions(uid, 'cpns', ['c1', 'c2', 'c3', 'c4']).blockedCount, 0);
  assert.equal(store.allocateFreeQuestions(uid, 'pppk', ['p1', 'p2', 'p3']).blockedCount, 0);
  assert.equal(store.allocateFreeQuestions(uid, 'school', ['s1', 's2', 's3']).blockedCount, 0);
  assert.equal(store.getFreeAllowance(uid).used, 10);
  assert.equal(store.getFreeAllowance(uid).remaining, 0);

  // Repeating already-allocated questions works anytime
  const rep = store.allocateFreeQuestions(uid, 'cpns', ['c1']);
  assert.equal(rep.blockedCount, 0);
  assert.deepEqual(rep.allowedIds, ['c1']);

  // 11th unique question across ANY program is blocked
  const blocked = store.allocateFreeQuestions(uid, 'school', ['s4']);
  assert.equal(blocked.blockedCount, 1);
  assert.equal(blocked.allowedIds.length, 0);
  assert.equal(blocked.limitReached, true);
});

// ---------------------------------------------------------------------------
// 4. MANDATORY ROTATION ACCEPTANCE TEST (100-question fixture, 3x10 = 30 distinct)
// ---------------------------------------------------------------------------
test('MANDATORY ROTATION: 3x10 sessions yield 30 distinct IDs, zero overlap, mid-S2 reload & immutable S3', () => {
  const dir = mkTempDir('la-rot-100-');
  const fixture = make100QuestionsFixture('cpns');
  const resultsStore = createResultsStore(path.join(dir, 'results'));
  const ws = createWorkspaceService({
    runtimeDir: path.join(dir, 'ws'),
    getCpnsBank: () => fixture,
    resultsStore,
  });
  const uid = 'prem_learner_rot';

  // Session 1: 10 questions
  const s1Start = ws.startSession(uid, { program: 'cpns', type: 'practice', mode: 'soal_baru', count: 10, isPremium: true });
  assert.equal(s1Start.ok, true);
  const s1Ids = s1Start.session.questions.map((q) => q.id);
  assert.equal(new Set(s1Ids).size, 10);
  const s1Fin = ws.finishSession(uid, s1Start.session.id, { displayName: 'Tester' });
  assert.equal(s1Fin.ok, true);

  // Session 2: 10 questions — zero overlap with S1
  const s2Start = ws.startSession(uid, { program: 'cpns', type: 'practice', mode: 'soal_baru', count: 10, isPremium: true });
  assert.equal(s2Start.ok, true);
  const s2Ids = s2Start.session.questions.map((q) => q.id);
  const s2Orders = JSON.stringify(s2Start.session.optionOrders);
  assert.equal(new Set(s2Ids).size, 10);
  assert.equal(s2Ids.filter((id) => s1Ids.includes(id)).length, 0);

  // Answer Q1 and flag Q2, then simulate refresh mid-S2
  const q1 = s2Start.session.questions[0];
  const q2 = s2Start.session.questions[1];
  ws.submitAnswerInSession(uid, s2Start.session.id, { questionId: q1.id, selectedIndex: 2 });
  ws.toggleFlagInSession(uid, s2Start.session.id, q2.id, { flag: true });

  const s2Reload = ws.getSession(uid, s2Start.session.id);
  assert.equal(s2Reload.ok, true);
  assert.deepEqual(s2Reload.session.questions.map((q) => q.id), s2Ids);
  assert.equal(JSON.stringify(s2Reload.session.optionOrders), s2Orders);
  assert.equal(s2Reload.session.answers[q1.id].selectedIndex, 2);
  assert.equal(s2Reload.session.flaggedIds.includes(q2.id), true);

  ws.finishSession(uid, s2Start.session.id, { displayName: 'Tester' });

  // Session 3: 10 questions — zero overlap with S1 & S2 (30 distinct total)
  const s3Start = ws.startSession(uid, { program: 'cpns', type: 'practice', mode: 'soal_baru', count: 10, isPremium: true });
  assert.equal(s3Start.ok, true);
  const s3Ids = s3Start.session.questions.map((q) => q.id);
  assert.equal(new Set(s3Ids).size, 10);
  const all30 = new Set([...s1Ids, ...s2Ids, ...s3Ids]);
  assert.equal(all30.size, 30);

  const s3Fin = ws.finishSession(uid, s3Start.session.id, { displayName: 'Tester' });
  const snapScore = s3Fin.summary.totalScore;
  const s3After = ws.getSession(uid, s3Start.session.id);
  assert.equal(s3After.session.status, 'completed');
  assert.equal(s3After.session.summary.totalScore, snapScore);
  // Attempting to mutate completed session rejected
  const mut = ws.submitAnswerInSession(uid, s3Start.session.id, { questionId: s3Ids[0], selectedIndex: 0 });
  assert.equal(mut.ok, false);
});

// ---------------------------------------------------------------------------
// 5. SHORTFALL NOTICE, SAFE SHUFFLE, ADAPTIVE LEVEL, SPACED REPETITION, PROGRESS
// ---------------------------------------------------------------------------
test('Shortfall notice reports exact remaining unseen count honestly', () => {
  const dir = mkTempDir('la-shortfall-');
  const store = createExposureStore(dir);
  const pool = Array.from({ length: 10 }, (_, i) => ({
    id: `sf_${i}`,
    familyId: `sf_${i}`,
    program: 'cpns',
    category: 'TWK',
    topic: 'Pilar',
    difficulty: 'sedang',
  }));
  // Mark 3 as seen
  store.recordExposures('u_sf', 'cpns', pool.slice(0, 3).map((q) => ({ questionId: q.id, isCorrect: true, category: 'TWK' })));
  const pick = store.selectRotatedQuestions('u_sf', 'cpns', pool, { count: 10, mode: 'soal_baru' });
  assert.equal(pick.notice, 'Tersedia 7 soal baru untuk kategori ini.');
  assert.equal(pick.newAvailable, 7);
});

test('Safe option shuffling skips position-dependent options and remaps index accurately', () => {
  const fixedQ = { options: ['Jakarta', 'Bandung', 'A dan B benar', 'Surabaya'] };
  assert.equal(canShuffleOptions(fixedQ), false);
  const fixedRes = buildSafeOptionOrder(fixedQ, 'seed-fixed');
  assert.equal(fixedRes.shuffled, false);
  assert.deepEqual(fixedRes.order, [0, 1, 2, 3]);

  const normQ = { options: ['Nol', 'Satu', 'Dua', 'Tiga', 'Empat'], answerIndex: 3 };
  assert.equal(canShuffleOptions(normQ), true);
  const res = buildSafeOptionOrder(normQ, 'seed-shuffle-42');
  const shown = applyOptionOrder(normQ.options, res.order);
  const dispIdx = remapOriginalToDisplayed(normQ.answerIndex, res.order);
  assert.equal(shown[dispIdx], 'Tiga');
  assert.equal(remapDisplayedToOriginal(dispIdx, res.order), normQ.answerIndex);
});

test('Adaptive level excludes weighted categories and spaced repetition uses H+1/3/7/14/30', () => {
  assert.deepEqual(REVIEW_INTERVALS_DAYS, [1, 3, 7, 14, 30]);
  assert.equal(isWeightedQuestion({ category: 'TKP' }), true);
  assert.equal(isWeightedQuestion({ category: 'Manajerial' }), true);
  assert.equal(isWeightedQuestion({ category: 'TIU' }), false);

  assert.equal(computeAdaptiveLevel([]).recommendedBand, 'sedang');
  const weightedOnly = Array.from({ length: 10 }, (_, i) => ({ category: 'TKP', attemptCount: 1, correctAttempts: 1, weightedScoreSum: 5, maxScore: 5, lastExposureAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` }));
  assert.equal(computeAdaptiveLevel(weightedOnly).sampleSize, 0);

  const high = Array.from({ length: 6 }, (_, i) => ({ category: 'TIU', attemptCount: 1, correctAttempts: 1, incorrectAttempts: 0, lastExposureAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` }));
  assert.equal(computeAdaptiveLevel(high).recommendedBand, 'lanjutan');
  const low = Array.from({ length: 6 }, (_, i) => ({ category: 'TWK', attemptCount: 1, correctAttempts: i === 0 ? 1 : 0, incorrectAttempts: i === 0 ? 0 : 1, lastExposureAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` }));
  assert.equal(computeAdaptiveLevel(low).recommendedBand, 'dasar');

  const r1 = computeNextReviewSchedule(null, true, 1000);
  assert.equal(r1.intervalDays, 1);
  const r2 = computeNextReviewSchedule(r1, true, 2000);
  assert.equal(r2.intervalDays, 3);
  const rReset = computeNextReviewSchedule(r2, false, 3000);
  assert.equal(rReset.intervalDays, 1);
});

test('Bank progress computes aggregate stats accurately across filters without leaking question text', () => {
  const dir = mkTempDir('la-bp-');
  const store = createExposureStore(dir);
  const pool = make100QuestionsFixture('cpns');
  store.recordExposures('u_bp', 'cpns', [
    { questionId: pool[0].id, category: 'TWK', topic: pool[0].topic, attempted: true, isCorrect: true },
    { questionId: pool[0].id, category: 'TWK', topic: pool[0].topic, attempted: true, isCorrect: true },
    { questionId: pool[1].id, category: 'TIU', topic: pool[1].topic, attempted: true, isCorrect: false },
  ]);
  const res = store.computeBankProgress('u_bp', 'cpns', pool, { category: 'TWK' });
  assert.equal(res.seenCount, 1);
  assert.equal(res.masteredCount, 1);
  assert.equal(res.totalAvailable, pool.filter((q) => q.category === 'TWK').length);
  assert.equal(Object.prototype.hasOwnProperty.call(res, 'questions'), false);
});
