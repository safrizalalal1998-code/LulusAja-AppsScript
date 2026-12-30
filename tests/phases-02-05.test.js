'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createApp } = require('../server');
const { MemoryTestRepository } = require('../lib/repository');
const {
  sanitizeCmsPayload,
  aggregateDashboardMetrics,
  csvEscapeCell,
  buildOrdersCsv,
  validateVoucherInput,
  addOneCalendarMonthWib,
} = require('../lib/admin-service');
const {
  computeNextReviewState,
  getDueReviewItems,
  analyzeProgress,
  buildLearningReport,
} = require('../lib/learning-engine');
const {
  validateQuestionDraft,
  isValidStatusTransition,
  stripKeysForLearner,
  filterQuestionsForLearner,
} = require('../lib/question-bank');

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

async function withServer(options, fn) {
  const { app } = createApp({
    env: Object.assign({ NODE_ENV: 'test', LULUSAJA_OWNER_UID: 'owner-uid-1' }, options.env),
    repository: options.repository || new MemoryTestRepository(),
    authVerifier: options.authVerifier,
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Phase 02: sanitizeCmsPayload strips scripts, event handlers, and javascript: URLs', () => {
  const out = sanitizeCmsPayload({
    headline: '<script>alert(1)</script>Belajar Aman',
    description: 'javascript:evil() onclick=steal() <b>OK</b>',
    supportWhatsapp: 'invalid-wa',
    maintenanceMode: 1,
  });
  assert.equal(out.headline, 'Belajar Aman');
  assert.ok(!/script|javascript:|onclick|<|>/i.test(out.description));
  assert.equal(out.supportWhatsapp, '6281265028078');
  assert.equal(out.maintenanceMode, true);
});

test('Phase 02: csvEscapeCell neutralizes spreadsheet formula injection', () => {
  assert.equal(csvEscapeCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvEscapeCell('+123'), "'+123");
  assert.equal(csvEscapeCell('-cmd'), "'-cmd");
  assert.equal(csvEscapeCell('@evil'), "'@evil");
  const csv = buildOrdersCsv([{ orderId: 'ORD-1', email: '=cmd|x', amount: 150000, status: 'Menunggu' }]);
  assert.ok(csv.includes("'=cmd|x"));
  assert.ok(csv.startsWith('\uFEFFOrderID,Email,'));
});

test('Phase 02: validateVoucherInput enforces bounds and future expiry', () => {
  const badPrice = validateVoucherInput({
    code: 'DISC999',
    discountAmount: 150000,
    maxUses: 10,
    expiresAt: Date.now() + 86400000,
  });
  assert.equal(badPrice.valid, false);

  const ok = validateVoucherInput({
    code: 'belajar 20!',
    discountAmount: 20000,
    maxUses: 50,
    expiresAt: Date.now() + 86400000 * 10,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.voucher.code, 'BELAJAR20');
  assert.equal(ok.voucher.program, 'cpns');
  assert.equal(ok.voucher.packId, 'nv01');
});

test('Phase 02: aggregateDashboardMetrics returns honest zeros on empty data and accurate totals on populated data', () => {
  const empty = aggregateDashboardMetrics({ questionsCount: 131 });
  assert.equal(empty.hasData, false);
  assert.equal(empty.totals.registeredUsers, 0);
  assert.equal(empty.totals.averageScore, null);
  assert.equal(empty.totals.publishedQuestions, 131);

  const nowMs = Date.now();
  const filled = aggregateDashboardMetrics({
    users: [
      { program: 'cpns', createdAt: nowMs, updatedAt: nowMs },
      { program: 'pppk', createdAt: nowMs, updatedAt: nowMs },
    ],
    orders: [
      { status: 'Menunggu', amount: 150000, createdAt: nowMs, updatedAt: nowMs },
      { status: 'Lunas', amount: 150000, createdAt: nowMs, updatedAt: nowMs },
    ],
    entitlements: [{ plan: 'Premium', expiresAt: nowMs + 86400000 * 3 }],
    questionsCount: 132,
    attempts: [{ finished: true, score: 420, weakTopics: ['TIU'] }],
    range: 'today',
    nowMs,
  });
  assert.equal(filled.hasData, true);
  assert.equal(filled.totals.registeredUsers, 2);
  assert.equal(filled.totals.premiumUsers, 1);
  assert.equal(filled.totals.freeUsers, 1);
  assert.equal(filled.totals.expiringSoon, 1);
  assert.equal(filled.totals.pendingPayments, 1);
  assert.equal(filled.totals.revenueToday, 150000);
  assert.equal(filled.totals.averageScore, 420);
  assert.equal(filled.popularPrograms[0].count, 1);
  assert.equal(filled.challengingTopics[0].topic, 'TIU');
});

test('Phase 02: addOneCalendarMonthWib clamps month-end cleanly', () => {
  const jan31 = Date.UTC(2026, 0, 31, 5, 0, 0); // 2026-01-31 12:00 WIB
  const next = new Date(addOneCalendarMonthWib(jan31) + 7 * 3600 * 1000);
  assert.equal(next.getUTCFullYear(), 2026);
  assert.equal(next.getUTCMonth(), 1); // Feb
  assert.equal(next.getUTCDate(), 28);
});

test('Phase 02: /api/admin/* denies non-admin (403) and enforces atomic QRIS approval + duplicate ref lock', async () => {
  const repo = new MemoryTestRepository();
  await repo.put('paymentOrders', 'ORD-TEST-1', {
    orderId: 'ORD-TEST-1',
    ownerId: 'user-uid-1',
    email: 'peserta@example.com',
    program: 'cpns',
    packId: 'nv01',
    amount: 150000,
    monthly: true,
    status: 'Menunggu',
  });
  await repo.put('paymentOrders', 'ORD-TEST-2', {
    orderId: 'ORD-TEST-2',
    ownerId: 'user-uid-2',
    email: 'peserta2@example.com',
    program: 'cpns',
    packId: 'nv01',
    amount: 150000,
    monthly: true,
    status: 'Menunggu',
  });

  const authVerifier = createMockAuthVerifier({
    'tok-user': { uid: 'user-uid-1', email: 'peserta@example.com', emailVerified: true, name: 'Peserta' },
    'tok-owner': { uid: 'owner-uid-1', email: 'safrizalalal1998@gmail.com', emailVerified: true, name: 'Owner' },
  });

  await withServer({ repository: repo, authVerifier }, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/api/admin/metrics`, {
      headers: { Authorization: 'Bearer tok-user' },
    });
    assert.equal(denied.status, 403);

    const okMetrics = await fetch(`${baseUrl}/api/admin/metrics`, {
      headers: { Authorization: 'Bearer tok-owner' },
    });
    assert.equal(okMetrics.status, 200);
    const mJson = await okMetrics.json();
    assert.equal(mJson.metrics.totals.pendingPayments, 2);

    // Approve first order atomically
    const app1 = await fetch(`${baseUrl}/api/admin/orders/ORD-TEST-1/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-owner' },
      body: JSON.stringify({ reference: 'DANA-REF-001' }),
    });
    assert.equal(app1.status, 200);
    const ent = await repo.get('entitlements', 'user-uid-1');
    assert.equal(ent.data.plan, 'Premium');

    // Duplicate reference rejected on second order
    const dup = await fetch(`${baseUrl}/api/admin/orders/ORD-TEST-2/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-owner' },
      body: JSON.stringify({ reference: 'DANA-REF-001' }),
    });
    assert.equal(dup.status, 409);

    // Re-approving terminal order rejected
    const twice = await fetch(`${baseUrl}/api/admin/orders/ORD-TEST-1/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-owner' },
      body: JSON.stringify({ reference: 'DANA-REF-002' }),
    });
    assert.equal(twice.status, 409);
  });
});

test('Phase 03: / serves unified multi-program hero, 3 program cards, 3 steps, footer refs, and 2-card pricing without Max', async () => {
  await withServer({ authVerifier: createMockAuthVerifier({}) }, async (baseUrl) => {
    const html = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(html.includes('Satu Platform Belajar,'));
    assert.ok(html.includes('Beragam Jalan Menuju Masa Depan.'));
    assert.ok(html.includes('Persiapan CPNS'));
    assert.ok(html.includes('Persiapan PPPK'));
    assert.ok(html.includes('Belajar untuk Sekolah'));
    assert.ok(html.includes('01 — DAFTAR GRATIS'));
    assert.ok(html.includes('02 — PILIH PROGRAM'));
    assert.ok(html.includes('03 — MULAI BELAJAR'));
    assert.ok(html.includes('https://www.menpan.go.id/'));
    assert.ok(html.includes('https://www.kemendikdasmen.go.id/'));
    assert.ok(html.includes('Rp50.000'));
    assert.ok(!html.includes('Rp150.000'));
    assert.ok(!html.includes('Rp200.000'));
  });
});

test('Phase 04: Spaced-review H+1/H+3/H+7 resets on mistake and reports insufficient data honestly', async () => {
  const now = Date.UTC(2026, 11, 28, 3, 0, 0);
  const s1 = computeNextReviewState(null, { program: 'cpns', questionId: 'tiu1', category: 'TIU', isCorrect: false, nowMs: now });
  assert.equal(s1.stage, 0);
  assert.equal(s1.intervalDays, 1);
  assert.equal(s1.status, 'due');

  const s2 = computeNextReviewState(s1, { program: 'cpns', questionId: 'tiu1', category: 'TIU', isCorrect: true, nowMs: now });
  assert.equal(s2.stage, 1);
  assert.equal(s2.intervalDays, 3);

  const s3 = computeNextReviewState(s2, { program: 'cpns', questionId: 'tiu1', category: 'TIU', isCorrect: true, nowMs: now });
  assert.equal(s3.stage, 2);
  assert.equal(s3.intervalDays, 7);

  // Mistake at H+7 resets back to H+1
  const reset = computeNextReviewState(s3, { program: 'cpns', questionId: 'tiu1', category: 'TIU', isCorrect: false, nowMs: now });
  assert.equal(reset.stage, 0);
  assert.equal(reset.intervalDays, 1);
  assert.equal(reset.mistakeCount, 2);

  // Duplicate prevention
  const due = getDueReviewItems([s1, s1], now + 2 * 86400000);
  assert.equal(due.length, 1);

  const emptyAnalysis = analyzeProgress({ program: 'cpns', attempts: [], reviewItems: [], nowMs: now });
  assert.equal(emptyAnalysis.insufficientData, true);
  assert.equal(buildLearningReport(emptyAnalysis).insufficientData, true);

  const authVerifier = createMockAuthVerifier({
    'tok-u': { uid: 'u1', email: 'u1@example.com', emailVerified: true, name: 'Siti Rahma' },
  });
  await withServer({ authVerifier }, async (baseUrl) => {
    const unauth = await fetch(`${baseUrl}/api/learning/dashboard`);
    assert.equal(unauth.status, 401);

    const authed = await fetch(`${baseUrl}/api/learning/dashboard`, {
      headers: { Authorization: 'Bearer tok-u' },
    });
    assert.equal(authed.status, 200);
    const data = await authed.json();
    assert.equal(data.user.name, 'Siti Rahma');
    assert.equal(data.report.insufficientData, true);
  });
});

test('Phase 05: question bank detects duplicates, validates transitions, and strips keys for learners', async () => {
  const dup = validateQuestionDraft(
    {
      program: 'cpns',
      category: 'TIU',
      text: 'Berapakah hasil dari 12 ditambah 15 pada deret berikut?',
      explanation: 'Penjumlahan sederhana menghasilkan angka 27.',
      options: ['25', '26', '27', '28', '29'],
      weights: [0, 0, 5, 0, 0],
    },
    new Set(['berapakah hasil dari 12 ditambah 15 pada deret berikut'])
  );
  assert.equal(dup.valid, false);

  assert.equal(isValidStatusTransition('draft', 'in_review'), true);
  assert.equal(isValidStatusTransition('draft', 'published'), false);
  assert.equal(isValidStatusTransition('in_review', 'published'), true);

  const stripped = stripKeysForLearner([
    { id: 'q1', program: 'cpns', category: 'TWK', text: 'Contoh', options: ['A', 'B', 'C', 'D'], weights: [5, 0, 0, 0], explanation: 'Rahasia' },
  ]);
  assert.equal('weights' in stripped[0], false);
  assert.equal('explanation' in stripped[0], false);

  const capped = filterQuestionsForLearner(
    Array.from({ length: 20 }, (_, i) => ({
      id: `q${i}`,
      program: 'cpns',
      status: 'published',
      category: 'TWK',
      text: `Soal ${i}`,
      options: ['A', 'B', 'C', 'D'],
      weights: [5, 0, 0, 0],
    })),
    { program: 'cpns', isPremium: false }
  );
  assert.equal(capped.length, 10);

  await withServer({ authVerifier: createMockAuthVerifier({}) }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/questions/public?program=cpns`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.count, 10);
    assert.equal('weights' in json.questions[0], false);
    assert.equal('explanation' in json.questions[0], false);
  });
});
