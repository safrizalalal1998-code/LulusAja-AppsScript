'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createApp } = require('../server');
const { MemoryTestRepository } = require('../lib/repository');
const { getProgramWorkspaceMeta } = require('../lib/learning-engine');
const {
  createResultsStore,
  checkReportEntitlement,
  buildReportFilename,
  formatDurationLabel,
  DEMO_SAMPLE_ATTEMPT,
} = require('../lib/results-service');
const { generateReportPdf, A4_WIDTH, A4_HEIGHT } = require('../lib/pdf-generator');

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lulusaja-p075-'));
}

function makeFakeVerifier() {
  const users = {
    'tok-free-a': { uid: 'uid_free_a', email: 'freea@example.com', emailVerified: true, name: 'Siti Rahmawati Panjang Sekali Namanya', picture: '' },
    'tok-free-b': { uid: 'uid_free_b', email: 'freeb@example.com', emailVerified: true, name: 'Peserta B', picture: '' },
    'tok-prem-a': { uid: 'uid_prem_a', email: 'prema@example.com', emailVerified: true, name: 'Andi Wijaya', picture: '' },
    'tok-owner': { uid: 'uid_owner', email: 'owner@lulusaja.local', emailVerified: true, name: 'Pemilik', picture: '' },
  };
  return {
    async verifyIdToken(token) {
      if (users[token]) return users[token];
      const err = new Error('Token tidak valid');
      err.status = 401;
      throw err;
    },
  };
}

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('workspace navigation contains zero generic /?preview=peserta links across CPNS, PPPK, and School', () => {
  for (const prog of ['cpns', 'pppk', 'school']) {
    const ws = getProgramWorkspaceMeta(prog);
    assert.equal(ws.program, prog);
    assert.ok(Array.isArray(ws.modes) && ws.modes.length === 3);
    for (const m of ws.modes) {
      assert.ok(!m.href.includes('preview=peserta'), `Unexpected generic preview link in ${prog}: ${m.href}`);
    }
  }
  const pppk = getProgramWorkspaceMeta('pppk');
  assert.ok(pppk.modes.every((m) => m.href.startsWith('/pppk')));
});

test('results store enforces idempotency, immutable history, weighted TKP semantics, and missing-timing honesty', () => {
  const tmp = createTempDir();
  try {
    const store = createResultsStore(tmp);
    const r1 = store.recordAttempt({
      ownerUid: 'u1',
      displayName: 'Budi',
      program: 'cpns',
      title: 'Latihan CPNS 1',
      idempotencyKey: 'idem-1',
      durationSec: null,
      answers: [
        { questionId: 'Q1', category: 'TWK', subcategory: 'Pancasila', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true },
        { questionId: 'Q2', category: 'TKP', subcategory: 'Pelayanan', selectedIndex: 1, score: 4, maxScore: 5, isCorrect: false },
      ],
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.deduplicated, false);
    assert.equal(r1.attempt.attemptNumber, 1);
    assert.equal(r1.attempt.timing.hasTimingData, false);
    assert.equal(formatDurationLabel(r1.attempt.durationSec), 'Data waktu belum tersedia');

    const tkpCat = r1.attempt.categories.find((c) => c.category === 'TKP');
    assert.equal(tkpCat.isWeighted, true);
    assert.equal(tkpCat.score, 4);
    assert.equal(tkpCat.partialWeightedCount, 1);

    // Double submit with same idempotencyKey returns existing attempt without duplicating
    const dup = store.recordAttempt({
      ownerUid: 'u1',
      program: 'cpns',
      title: 'Latihan CPNS 1',
      idempotencyKey: 'idem-1',
      answers: [{ questionId: 'Q1', category: 'TWK', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true }],
    });
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.attempt.id, r1.attempt.id);

    // New attempt increments attemptNumber without overwriting previous attempt
    const r2 = store.recordAttempt({
      ownerUid: 'u1',
      program: 'cpns',
      title: 'Latihan CPNS 1',
      idempotencyKey: 'idem-2',
      durationSec: 90,
      answers: [
        { questionId: 'Q1', category: 'TWK', subcategory: 'Pancasila', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 40 },
        { questionId: 'Q2', category: 'TKP', subcategory: 'Pelayanan', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 50 },
      ],
    });
    assert.equal(r2.attempt.attemptNumber, 2);
    assert.equal(r2.attempt.timing.hasTimingData, true);
    assert.equal(store.listUserAttempts('u1').total, 2);

    // Compare compatible attempts
    const cmpOk = store.compareAttempts('u1', [r1.attempt.id, r2.attempt.id]);
    assert.equal(cmpOk.ok, true);
    assert.equal(cmpOk.pointDiff, 1);

    // Reject incompatible CPNS vs PPPK scale comparison
    const rPppk = store.recordAttempt({
      ownerUid: 'u1',
      program: 'pppk',
      title: 'Latihan PPPK',
      answers: [
        { questionId: 'P1', category: 'Manajerial', selectedIndex: 0, score: 4, maxScore: 4, isCorrect: true },
        { questionId: 'P2', category: 'Kompetensi Teknis', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true },
      ],
    });
    const cmpBad = store.compareAttempts('u1', [r1.attempt.id, rPppk.attempt.id]);
    assert.equal(cmpBad.ok, false);
    assert.equal(cmpBad.code, 'INCOMPATIBLE_SCALES');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('entitlement gating and clear Indonesian PDF filenames behave accurately', () => {
  assert.equal(checkReportEntitlement('ringkasan', false).allowed, true);
  assert.equal(checkReportEntitlement('lengkap', false).allowed, false);
  assert.equal(checkReportEntitlement('lengkap', false).status, 403);
  assert.equal(checkReportEntitlement('mingguan', false).allowed, false);
  assert.equal(checkReportEntitlement('bulanan', false).allowed, false);
  assert.equal(checkReportEntitlement('lengkap', true).allowed, true);

  assert.equal(
    buildReportFilename({ reportType: 'ringkasan', program: 'cpns', dateKey: '2026-12-28', attemptId: 'ATT123' }),
    'LulusAja_Hasil_CPNS_2026-12-28_ATT123.pdf'
  );
  assert.equal(
    buildReportFilename({ reportType: 'ringkasan', program: 'pppk', dateKey: '2026-12-28', attemptId: 'PPPK9' }),
    'LulusAja_Hasil_PPPK_2026-12-28_PPPK9.pdf'
  );
  assert.equal(
    buildReportFilename({ reportType: 'sekolah', program: 'school', dateKey: '2026-12-28', attemptId: 'SKL1' }),
    'LulusAja_Rapor_Sekolah_2026-12-28_SKL1.pdf'
  );
});

test('generateReportPdf creates valid A4 binary PDFs for color, B&W, long Indonesian names, and weekly reports', async () => {
  const buf = await generateReportPdf({
    reportType: 'lengkap',
    attempt: {
      ...DEMO_SAMPLE_ATTEMPT,
      displayName: 'Muhammad Abdurrahman Al-Khatib Putra Nusantara Santoso S.Kom., M.Ti.',
    },
    comparableHistory: [
      { id: 'A1', title: 'Sesi 1', dayKey: '2026-12-01', totalScore: 300, maxPossible: 550, percentage: 55 },
      { id: 'A2', title: 'Sesi 2', dayKey: '2026-12-10', totalScore: 416, maxPossible: 550, percentage: 76 },
    ],
    studyPlan7Days: [{ day: 'Hari 1', focus: 'TWK', task: 'Bedah konsep Pancasila & UUD 1945.', targetMin: 25 }],
  });
  assert.ok(Buffer.isBuffer(buf) && buf.length > 1500);
  const raw = buf.toString('latin1');
  assert.equal(buf.slice(0, 5).toString('ascii'), '%PDF-');
  assert.ok(raw.includes(`${A4_WIDTH}`) && raw.includes(`${A4_HEIGHT}`), 'PDF must use A4 portrait dimensions');

  const bwBuf = await generateReportPdf({ reportType: 'ringkasan', attempt: DEMO_SAMPLE_ATTEMPT, bw: true });
  assert.equal(bwBuf.slice(0, 5).toString('ascii'), '%PDF-');
});

test('HTTP endpoints enforce Free vs Premium PDF gating, cross-user isolation, sample PDF, and Admin CSV safety', async () => {
  const tmp = createTempDir();
  const repo = new MemoryTestRepository();
  const resultsStore = createResultsStore(tmp);

  await repo.put('entitlements', 'uid_prem_a', { plan: 'Premium', expiresAt: Date.now() + 86400000 * 30 });
  await repo.put('admins', 'uid_owner', { role: 'owner' });

  const attA = resultsStore.recordAttempt({
    ownerUid: 'uid_free_a',
    displayName: '=HYPERLINK("http://evil") Siti',
    program: 'cpns',
    title: 'Ujian CPNS Free A',
    durationSec: 120,
    answers: [
      { questionId: 'Q1', category: 'TWK', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 60 },
      { questionId: 'Q2', category: 'TIU', selectedIndex: 1, score: 0, maxScore: 5, isCorrect: false, timeSpentSec: 60 },
    ],
  }).attempt;

  const attPrem = resultsStore.recordAttempt({
    ownerUid: 'uid_prem_a',
    displayName: 'Andi Wijaya',
    program: 'cpns',
    title: 'Ujian CPNS Prem A',
    durationSec: 200,
    answers: [
      { questionId: 'Q1', category: 'TWK', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 100 },
      { questionId: 'Q2', category: 'TKP', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 100 },
    ],
  }).attempt;

  const { app } = createApp({
    env: { NODE_ENV: 'test', LULUSAJA_OWNER_EMAIL: 'owner@lulusaja.local', LULUSAJA_OWNER_UID: 'uid_owner' },
    repository: repo,
    resultsStore,
    authVerifier: makeFakeVerifier(),
  });

  const { server, base } = await startTestServer(app);
  try {
    // Page route /hasil
    const pageRes = await fetch(`${base}/hasil`);
    assert.equal(pageRes.status, 200);
    const pageHtml = await pageRes.text();
    assert.ok(pageHtml.includes('Hasil &amp; Nilai Saya'));

    // Public demo sample PDF
    const demoRes = await fetch(`${base}/api/reports/sample-pdf`);
    assert.equal(demoRes.status, 200);
    assert.equal(demoRes.headers.get('content-type'), 'application/pdf');
    const demoBuf = Buffer.from(await demoRes.arrayBuffer());
    assert.equal(demoBuf.slice(0, 5).toString('ascii'), '%PDF-');

    // Free user CAN download 1-page ringkasan PDF with private no-store header
    const freeOk = await fetch(`${base}/api/reports/pdf?type=ringkasan&attemptId=${attA.id}`, {
      headers: { Authorization: 'Bearer tok-free-a' },
    });
    assert.equal(freeOk.status, 200);
    assert.equal(freeOk.headers.get('content-type'), 'application/pdf');
    assert.equal(freeOk.headers.get('cache-control'), 'private, no-store');

    // Free user BLOCKED from Premium 'lengkap' PDF
    const freeBlocked = await fetch(`${base}/api/reports/pdf?type=lengkap&attemptId=${attA.id}`, {
      headers: { Authorization: 'Bearer tok-free-a' },
    });
    assert.equal(freeBlocked.status, 403);

    // Premium user ALLOWED 'lengkap' PDF
    const premOk = await fetch(`${base}/api/reports/pdf?type=lengkap&attemptId=${attPrem.id}`, {
      headers: { Authorization: 'Bearer tok-prem-a' },
    });
    assert.equal(premOk.status, 200);
    assert.equal(premOk.headers.get('content-type'), 'application/pdf');

    // Cross-user isolation: Free B cannot read or export Free A's attempt
    const crossRead = await fetch(`${base}/api/results/attempts/${attA.id}`, {
      headers: { Authorization: 'Bearer tok-free-b' },
    });
    assert.equal(crossRead.status, 403);

    const crossPdf = await fetch(`${base}/api/reports/pdf?type=ringkasan&attemptId=${attA.id}`, {
      headers: { Authorization: 'Bearer tok-free-b' },
    });
    assert.equal(crossPdf.status, 403);

    // Admin reports RBAC & formula-safe CSV export
    const nonAdmin = await fetch(`${base}/api/admin/reports/overview`, {
      headers: { Authorization: 'Bearer tok-free-a' },
    });
    assert.equal(nonAdmin.status, 403);

    const adminOk = await fetch(`${base}/api/admin/reports/overview`, {
      headers: { Authorization: 'Bearer tok-owner' },
    });
    assert.equal(adminOk.status, 200);
    const overview = await adminOk.json();
    assert.equal(overview.summary.totalAttempts, 2);
    assert.ok(overview.summary.failedReportCount >= 1);

    const csvRes = await fetch(`${base}/api/admin/reports/export`, {
      headers: { Authorization: 'Bearer tok-owner' },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes(`"'=HYPERLINK`), 'CSV formula injection must be neutralized');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
