'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createGasRuntime } = require('../gas-runtime');
const { createApp, repairAndCompactIndexHtml } = require('../server');

const fs = require('node:fs');

test('all built-in Pratinjau.gs verification suites pass', () => {
  const gas = createGasRuntime();
  assert.equal(gas.context.laManualChecks_(), '11/11');
  assert.equal(gas.context.laFlowChecks_(), '15/15');
  assert.equal(gas.context.laPortalChecks_(), '17/17');
  assert.equal(gas.context.laTierChecks_(), '16/16');
  assert.equal(gas.context.laMonthlyChecks_(), '16/16');
});

test('program isolation and grade checks are enforced server-side', () => {
  const gas = createGasRuntime();
  gas.setActiveEmail('peserta@example.com');

  // Choose CPNS -> schoolDesk must be rejected
  gas.context.laPortal('programChoose', { program: 'cpns', code: '' }, '');
  assert.throws(() => {
    gas.context.laPortal('schoolDesk', { op: 'read', grade: '7' }, '');
  });

  // Choose Sekolah grade 7 -> CPNS read must redirect with programChanged
  gas.context.laPortal('programChoose', { program: 'school', code: '7' }, '');
  assert.deepEqual(JSON.parse(JSON.stringify(gas.context.laPortal('read', {}, ''))), { programChanged: true });

  // Wrong grade must be rejected
  assert.throws(() => {
    gas.context.laPortal('schoolDesk', { op: 'read', grade: '8' }, '');
  });
  // Matching grade succeeds
  const desk = gas.context.laPortal('schoolDesk', { op: 'read', grade: '7' }, '');
  assert.equal(desk.route, 'desk');

  // PPPK isolation remains intact
  gas.context.laPortal('programChoose', { program: 'pppk', code: 'guru' }, '');
  assert.deepEqual(JSON.parse(JSON.stringify(gas.context.laPortal('read', {}, ''))), { programChanged: true });
});

test('answer keys remain hidden until exam submission and scoring is server-side', () => {
  const gas = createGasRuntime();
  gas.setActiveEmail('peserta@example.com');
  gas.context.laPortal('programChoose', { program: 'cpns', code: '' }, '');

  const started = gas.context.laPortal('start', { id: 'self-free10' }, '');
  assert.equal(started.questions.length, 10);
  assert.equal(started.done, false);
  for (const q of started.questions) {
    assert.equal('w' in q, false);
    assert.equal('why' in q, false);
    assert.equal('feedback' in q, false);
  }

  // Submitting wrong-version edit fails optimistic concurrency check
  assert.throws(() => {
    gas.context.laPortal('answer', {
      id: 'self-free10',
      i: 0,
      v: 3,
      flag: false,
      version: 999,
      deadline: started.until,
      compact: true,
    }, '');
  });

  const saved = gas.context.laPortal('answer', {
    id: 'self-free10',
    i: 0,
    v: 3,
    flag: false,
    version: started.version,
    deadline: started.until,
    compact: true,
  }, '');
  assert.equal(saved.questions, null);
  assert.equal(saved.a[0], 3);

  const finished = gas.context.laPortal('finish', {
    id: 'self-free10',
    version: saved.version,
    deadline: started.until,
  }, '');
  assert.equal(finished.done, true);
  assert.equal(finished.summary.total, 5);
  assert.ok(Array.isArray(finished.questions[0].w));
  assert.ok(typeof finished.questions[0].why === 'string');
});

test('CPNS Rp150.000 Premium gating, retired Max rejection, duplicate prevention, and owner authorization', () => {
  const gas = createGasRuntime();
  gas.setActiveEmail('peserta@example.com');
  gas.context.laPortal('programChoose', { program: 'cpns', code: '' }, '');

  // Paid packs locked for free user
  assert.throws(() => gas.context.laPortal('start', { id: 'self-nv01' }, ''));
  assert.throws(() => gas.context.laPortal('start', { id: 'self-max01' }, ''));
  assert.throws(() => gas.context.laPortal('start', { id: 'self-speed05' }, ''));
  assert.throws(() => gas.context.laPortal('start', { id: 'self-skd26a' }, ''));

  // Non-owner cannot approve orders or view owner overview
  assert.throws(() => gas.context.laPortal('ownerOverview', {}, ''));
  assert.throws(() => gas.context.laPortal('approveStatic', { id: 'FAKE' }, ''));

  // New Max orders are rejected server-side
  assert.throws(() => {
    gas.context.laPortal('order', { pack: 'max01', schedule: 'self-max01', amount: 200000 }, '');
  }, /digabung|Premium/i);

  // Create Premium order twice returns same pending invoice and server-determined Rp150.000 price
  gas.context.laPortal('order', { pack: 'nv01', schedule: 'self-nv01', amount: 1 }, '');
  const state1 = gas.context.laPortal('read', { section: 'Transaksi' }, '');
  assert.equal(state1.orders.length, 1);
  assert.equal(state1.orders[0].amount, 150000);
  assert.equal(state1.orders[0].status, 'Menunggu');
  assert.equal(state1.monthly.level, 'Gratis');

  gas.context.laPortal('order', { pack: 'nv01', schedule: 'self-nv01', amount: 1 }, '');
  const state2 = gas.context.laPortal('read', { section: 'Transaksi' }, '');
  assert.equal(state2.orders.length, 1);
  assert.equal(state2.orders[0].id, state1.orders[0].id);

  // After owner manual approval, Premium Rp150.000 unlocks nv01, max01, speed05, and skd26a
  gas.setActiveEmail('safrizalalal1998@gmail.com');
  const now = Date.now();
  const basePack = { id: 'nv01', price: 150000 };
  const approved = gas.context.laManualApprove_(
    true,
    {
      id: state1.orders[0].id,
      gateway: 'qris-static',
      mode: gas.getStage(),
      merchant: 'ID1026521503486',
      who: 'peserta@example.com',
      pack: 'nv01',
      schedule: 'self-nv01',
      amount: 150000,
      status: 'Menunggu',
      time: now - 1000,
      monthly: true,
      upgradeEnd: 0,
    },
    basePack,
    { amount: 150000, reference: 'REF150000', checked: 'yes' },
    [],
    now
  );
  assert.equal(approved.status, 'Lunas');
  assert.ok(approved.expiresAt > now);
  const member = gas.context.laMembership_('peserta@example.com', [approved], now + 1000);
  assert.equal(member.level, 'Premium');
  assert.equal(member.daily.length, 5);
  const expired = gas.context.laMembership_('peserta@example.com', [approved], approved.expiresAt);
  assert.equal(expired.level, 'Gratis');
});

test('Index.html repair closes Style.html tag, keeps scripts valid, and removes whitespace bloat', () => {
  const gas = createGasRuntime();
  const raw = gas.context.doGet({ parameter: {} }).getContent();
  const repaired = repairAndCompactIndexHtml(raw);

  assert.ok(raw.length > 2_000_000);
  assert.ok(repaired.length < 100_000, `Expected <100KB, got ${repaired.length}`);
  assert.equal((repaired.match(/<style\b/gi) || []).length, (repaired.match(/<\/style>/gi) || []).length);
  assert.equal((repaired.match(/<base\s+target=/gi) || []).length, 0);

  const scriptMatch = repaired.match(/<script>([\s\S]*)<\/script>/i);
  assert.ok(scriptMatch, 'Expected inline script inside repaired Index.html');
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1]));
});

test('Brand SVG assets, unified 2-card pricing copy, and retired Max removal are reflected across all pages', () => {
  const v2 = fs.readFileSync('LulusAjaV2.html', 'utf8');
  const lg = fs.readFileSync('LatihanGratis.html', 'utf8');

  assert.ok(v2.includes('/assets/logos/favicon.svg'));
  assert.ok(v2.includes('/assets/logos/lulusaja-logo.svg'));
  assert.ok(v2.includes('/assets/logos/lulusaja-logo-dark.svg'));
  assert.ok(v2.includes('/assets/logos/icon-cpns.svg'));
  assert.ok(v2.includes('/assets/logos/icon-pppk.svg'));
  assert.ok(v2.includes('/assets/logos/icon-sekolah.svg'));
  assert.equal(/Max\s*·\s*tantangan/i.test(v2), false);
  assert.equal(/Rp100\.000\s*\/\s*bulan/i.test(v2), false);
  assert.equal(/Rp200\.000\s*\/\s*bulan/i.test(v2), false);
  assert.ok(v2.includes('HEMAT Rp30.000'));
  assert.ok(v2.includes('Buka Semua Fitur Premium'));
  assert.ok(v2.includes('Coba Gratis Sekarang'));

  assert.ok(lg.includes('/assets/logos/favicon.svg'));
  assert.ok(lg.includes('/assets/logos/lulusaja-logo.svg'));
  assert.ok(lg.includes('/assets/logos/icon-cpns.svg'));
  assert.ok(lg.includes('/assets/logos/icon-pppk.svg'));
  assert.ok(lg.includes('/assets/logos/icon-sekolah.svg'));
  assert.ok(lg.includes('Premium Rp150.000/bulan'));
});

test('Express RPC endpoint enforces allowlist, headers, validation, static SVG assets, and rate limiting', async () => {
  const { app } = createApp({ rpcRateLimitMax: 3, authRateLimitMax: 2 });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    const healthRes = await fetch(base + '/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const health = await healthRes.json();
    assert.ok(['firestore-rest', 'firestore-emulator', 'in-memory-preview'].includes(health.persistenceMode));
    assert.equal(typeof health.firebaseConfigured, 'boolean');

    // All 9 SVG brand assets + /favicon.ico serve HTTP 200 image/svg+xml
    const assets = [
      '/favicon.ico',
      '/assets/logos/favicon.svg',
      '/assets/logos/lulusaja-logo.svg',
      '/assets/logos/lulusaja-logo-dark.svg',
      '/assets/logos/icon-cpns.svg',
      '/assets/logos/icon-cpns-dark.svg',
      '/assets/logos/icon-pppk.svg',
      '/assets/logos/icon-pppk-dark.svg',
      '/assets/logos/icon-sekolah.svg',
      '/assets/logos/icon-sekolah-dark.svg',
    ];
    for (const urlPath of assets) {
      const r = await fetch(base + urlPath);
      assert.equal(r.status, 200, `Expected 200 for ${urlPath}`);
      assert.match(r.headers.get('content-type') || '', /image\/svg\+xml/);
    }

    // Disallowed private RPC function
    const privRes = await fetch(base + '/api/rpc/laOwner_', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: [] }),
    });
    assert.equal(privRes.status, 404);

    // Invalid body shape
    const badRes = await fetch(base + '/api/rpc/getPublicConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: 'nope' }),
    });
    assert.equal(badRes.status, 400);

    // Valid calls until rate limit trips
    const ok1 = await fetch(base + '/api/rpc/getPublicConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: [] }),
    });
    assert.equal(ok1.status, 200);
    const ok2 = await fetch(base + '/api/rpc/getPublicConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: [] }),
    });
    assert.equal(ok2.status, 200);
    const limited = await fetch(base + '/api/rpc/getPublicConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: [] }),
    });
    assert.equal(limited.status, 429);

    // Repaired homepage serves updated branding & 2-card pricing without legacy strings
    const homeRes = await fetch(base + '/');
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.ok(homeHtml.length < 100_000);
    assert.ok(homeHtml.includes('</style>'));
    assert.ok(homeHtml.includes('/assets/logos/favicon.svg'));
    assert.ok(homeHtml.includes('/assets/logos/lulusaja-logo.svg'));
    assert.ok(homeHtml.includes('/assets/logos/lulusaja-logo-dark.svg'));
    assert.ok(homeHtml.includes('Rp50.000'));
    assert.ok(homeHtml.includes('Rp100.000'));
    assert.ok(homeHtml.includes('Pilih Paket Belajarmu'));
    assert.ok(homeHtml.includes('Coba Gratis Sekarang'));
    assert.ok(homeHtml.includes('Aktifkan Premium CPNS'));
    assert.equal(homeHtml.includes('Rp150.000'), false);
    assert.equal(homeHtml.includes('Rp180.000'), false);
    assert.equal(homeHtml.includes('HEMAT Rp30.000'), false);
    assert.equal(homeHtml.includes('Rp19.000'), false);
    assert.equal(homeHtml.includes('Rp200.000'), false);
    assert.equal(homeHtml.includes('Ranking peserta'), false);

    // Peserta & Gratis routes serve HTTP 200 with brand assets
    for (const route of ['/?preview=peserta', '/?preview=gratis']) {
      const rr = await fetch(base + route);
      assert.equal(rr.status, 200);
      const body = await rr.text();
      assert.ok(body.includes('/assets/logos/favicon.svg'));
      assert.ok(body.includes('/assets/logos/lulusaja-logo.svg'));
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
