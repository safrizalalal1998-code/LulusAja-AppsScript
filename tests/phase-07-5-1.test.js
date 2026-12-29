'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createApp } = require('../server');
const { MemoryTestRepository } = require('../lib/repository');
const { createResultsStore } = require('../lib/results-service');
const { A4_WIDTH, A4_HEIGHT } = require('../lib/pdf-generator');

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lulusaja-p0751-'));
}

function makeFakeVerifier() {
  const users = {
    'tok-audit-1': { uid: 'uid_audit_1', email: 'peserta1@lulusaja.local', email_verified: true, name: 'Rani Audit' },
    'tok-audit-2': { uid: 'uid_audit_2', email: 'peserta2@lulusaja.local', email_verified: true, name: 'Bima Audit' },
  };
  return {
    async verifyIdToken(tok) {
      if (users[tok]) return users[tok];
      const err = new Error('invalid token');
      err.code = 'INVALID_TOKEN';
      throw err;
    },
  };
}

async function startTestServer(app) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, base: `http://127.0.0.1:${addr.port}` };
}

test('landing page metadata, OG tags, and program-specific Coba Gratis links are accurate', async () => {
  const tmp = createTempDir();
  const { app } = createApp({
    env: { NODE_ENV: 'test' },
    repository: new MemoryTestRepository(),
    resultsStore: createResultsStore(tmp),
    authVerifier: makeFakeVerifier(),
  });
  const { server, base } = await startTestServer(app);
  try {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    const expectedTitle = 'LulusAja – Platform Belajar CPNS, PPPK, SD, SMP dan SMA';
    assert.ok(html.includes(`<title>${expectedTitle}</title>`), 'exact landing page title missing');
    assert.ok(html.includes(`property="og:title" content="${expectedTitle}"`), 'og:title missing');
    assert.ok(html.includes(`name="twitter:title" content="${expectedTitle}"`), 'twitter:title missing');
    assert.ok(html.includes('name="description"') && html.includes('SD/MI') && html.includes('SMP/MTs') && html.includes('SMA/MA/SMK'));
    assert.ok(html.includes('href="/?preview=gratis&amp;program=cpns"'), 'CPNS Coba Gratis link missing');
    assert.ok(html.includes('href="/?preview=gratis&amp;program=pppk"'), 'PPPK Coba Gratis link missing');
    assert.ok(html.includes('href="/?preview=gratis&amp;program=school"'), 'School Coba Gratis link missing');
    assert.ok(html.includes('Coba Gratis Sekarang'), 'pricing free CTA label preserved');

    // Public gratis page injects runtime enhancement script without modifying disk checksum file
    const gRes = await fetch(`${base}/?preview=gratis&program=cpns`);
    assert.equal(gRes.status, 200);
    const gHtml = await gRes.text();
    assert.ok(gHtml.includes('/assets/js/gratis-enhance.js'), 'gratis-enhance.js must be injected');
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('POST /api/reports/guest-pdf returns valid A4 PDFs for CPNS, PPPK, School (color & B&W) and rejects bad input', async () => {
  const tmp = createTempDir();
  const { app } = createApp({
    env: { NODE_ENV: 'test' },
    repository: new MemoryTestRepository(),
    resultsStore: createResultsStore(tmp),
    authVerifier: makeFakeVerifier(),
  });
  const { server, base } = await startTestServer(app);
  try {
    for (const [program, answers, bw] of [
      ['cpns', [1, 0, 2], false], // 2/3 best, TKP weight 5 -> 6/7 score
      ['pppk', [0, 2, 1], true],  // 3/3 best B&W
      ['school', [2, 1, 1], false], // 2/3 best
    ]) {
      const res = await fetch(`${base}/api/reports/guest-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ program, answers, bw, durationSec: 95 }),
      });
      assert.equal(res.status, 200, `guest-pdf failed for ${program}`);
      assert.equal(res.headers.get('content-type'), 'application/pdf');
      assert.ok((res.headers.get('content-disposition') || '').includes(`LulusAja_Latihan_Tamu_${program.toUpperCase()}_`));
      assert.equal(res.headers.get('cache-control'), 'private, no-store');

      const buf = Buffer.from(await res.arrayBuffer());
      assert.ok(buf.length > 1200, `guest PDF too small for ${program}: ${buf.length}`);
      assert.equal(buf.slice(0, 5).toString('ascii'), '%PDF-');
      const raw = buf.toString('latin1');
      assert.ok(raw.includes(`${A4_WIDTH}`) && raw.includes(`${A4_HEIGHT}`), 'must be A4 portrait PDF');
      const pageCount = (raw.match(/\/Type\s*\/Page\b/g) || []).length;
      assert.equal(pageCount, 1, `guest PDF for ${program} must fit cleanly on 1 A4 page without blank pages (got ${pageCount})`);
    }

    // Reject invalid program & invalid answers
    const badProg = await fetch(`${base}/api/reports/guest-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ program: 'unknown', answers: [0, 1, 2] }),
    });
    assert.equal(badProg.status, 400);

    const badAns = await fetch(`${base}/api/reports/guest-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ program: 'cpns', answers: 'not-an-array' }),
    });
    assert.equal(badAns.status, 400);

    // Public sample PDF (color & B&W — Phase 08.4 upgraded 'lengkap' to 3 structured A4 pages)
    for (const [qs, expectedPages] of [
      ['', 3],
      ['?bw=1', 3],
      ['?type=ringkasan&bw=1', 1],
    ]) {
      const sRes = await fetch(`${base}/api/reports/sample-pdf${qs}`);
      assert.equal(sRes.status, 200);
      assert.equal(sRes.headers.get('content-type'), 'application/pdf');
      const sBuf = Buffer.from(await sRes.arrayBuffer());
      assert.equal(sBuf.slice(0, 5).toString('ascii'), '%PDF-');
      assert.ok(sBuf.length > 1200);
      const spages = (sBuf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
      assert.equal(spages, expectedPages, `sample-pdf${qs} expected ${expectedPages} page(s), got ${spages}`);
    }
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('authenticated exam history persists across store reload, supports comparison, and handles expired membership cleanly', async () => {
  const tmp = createTempDir();
  const repo = new MemoryTestRepository();
  await repo.put('entitlements', 'uid_audit_1', {
    plan: 'Premium',
    expiresAt: Date.now() - 86400000, // Expired yesterday!
  });

  // Session 1: user records attempt #1 and attempt #2
  const store1 = createResultsStore(tmp);
  const att1 = store1.recordAttempt({
    ownerUid: 'uid_audit_1',
    displayName: 'Rani Audit',
    program: 'cpns',
    title: 'Simulasi SKD Audit #1',
    durationSec: 600,
    answers: [
      { questionId: 'Q1', category: 'TWK', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 200 },
      { questionId: 'Q2', category: 'TIU', selectedIndex: 1, score: 0, maxScore: 5, isCorrect: false, timeSpentSec: 200 },
      { questionId: 'Q3', category: 'TKP', selectedIndex: 2, score: 4, maxScore: 5, isCorrect: false, isWeighted: true, timeSpentSec: 200 },
    ],
  }).attempt;

  const att2 = store1.recordAttempt({
    ownerUid: 'uid_audit_1',
    displayName: 'Rani Audit',
    program: 'cpns',
    title: 'Simulasi SKD Audit #2',
    durationSec: 540,
    answers: [
      { questionId: 'Q1', category: 'TWK', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 180 },
      { questionId: 'Q2', category: 'TIU', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, timeSpentSec: 180 },
      { questionId: 'Q3', category: 'TKP', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true, isWeighted: true, timeSpentSec: 180 },
    ],
  }).attempt;

  // Simulate server restart / reload from persisted disk storage
  const storeReloaded = createResultsStore(tmp);
  const { app } = createApp({
    env: { NODE_ENV: 'test' },
    repository: repo,
    resultsStore: storeReloaded,
    authVerifier: makeFakeVerifier(),
  });
  const { server, base } = await startTestServer(app);
  try {
    // Unauthenticated access denied
    const unauthPdf = await fetch(`${base}/api/reports/pdf?type=ringkasan&attemptId=${att1.id}`);
    assert.equal(unauthPdf.status, 401);

    // User logs back in: BOTH attempts persist!
    const histRes = await fetch(`${base}/api/results/attempts?program=cpns`, {
      headers: { Authorization: 'Bearer tok-audit-1' },
    });
    assert.equal(histRes.status, 200);
    const histData = await histRes.json();
    assert.equal(histData.ok, true);
    assert.equal(histData.items.length, 2);

    // Score comparison works across persisted attempts
    const cmpRes = await fetch(`${base}/api/results/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-audit-1' },
      body: JSON.stringify({ attemptIds: [att1.id, att2.id] }),
    });
    assert.equal(cmpRes.status, 200);
    const cmpData = await cmpRes.json();
    assert.equal(cmpData.pointDiff, 6); // 15 - 9 = +6

    // Expired member still downloads 1-page ringkasan PDF cleanly
    const sumPdf = await fetch(`${base}/api/reports/pdf?type=ringkasan&attemptId=${att2.id}&bw=1`, {
      headers: { Authorization: 'Bearer tok-audit-1' },
    });
    assert.equal(sumPdf.status, 200);
    assert.equal(sumPdf.headers.get('content-type'), 'application/pdf');
    const sumBuf = Buffer.from(await sumPdf.arrayBuffer());
    assert.equal(sumBuf.slice(0, 5).toString('ascii'), '%PDF-');
    assert.ok(sumBuf.length > 1200);

    // Expired member is cleanly blocked on Premium-only reports
    for (const rType of ['lengkap', 'mingguan', 'bulanan']) {
      const blocked = await fetch(`${base}/api/reports/pdf?type=${rType}&attemptId=${att2.id}`, {
        headers: { Authorization: 'Bearer tok-audit-1' },
      });
      assert.equal(blocked.status, 403, `expired member must be blocked from ${rType}`);
      const bJson = await blocked.json();
      assert.equal(bJson.code, 'PREMIUM_REQUIRED');
    }

    // Other user cannot access uid_audit_1's attempt
    const crossUser = await fetch(`${base}/api/results/attempts/${att1.id}`, {
      headers: { Authorization: 'Bearer tok-audit-2' },
    });
    assert.equal(crossUser.status, 403);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('all public page routes and core static assets return HTTP 200', async () => {
  const tmp = createTempDir();
  const { app } = createApp({
    env: { NODE_ENV: 'test' },
    repository: new MemoryTestRepository(),
    resultsStore: createResultsStore(tmp),
    authVerifier: makeFakeVerifier(),
  });
  const { server, base } = await startTestServer(app);
  try {
    const routes = [
      '/',
      '/dashboard',
      '/dashboard?program=cpns',
      '/dashboard?program=pppk',
      '/dashboard?program=school',
      '/latihan',
      '/pppk',
      '/hasil',
      '/admin',
      '/gratis',
      '/peserta',
      '/?preview=gratis&program=cpns',
      '/?preview=gratis&program=pppk',
      '/?preview=gratis&program=school',
      '/health',
      '/favicon.ico',
      '/assets/js/gratis-enhance.js',
      '/assets/js/dashboard-app.js',
      '/assets/js/hasil-app.js',
      '/assets/js/auth-ui.js',
    ];
    for (const r of routes) {
      const res = await fetch(`${base}${r}`);
      assert.equal(res.status, 200, `route ${r} returned ${res.status}`);
    }
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
