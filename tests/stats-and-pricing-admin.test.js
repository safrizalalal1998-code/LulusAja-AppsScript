'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const {
  createSiteStatsStore,
  createPricingStore,
  createPresenceTracker,
  countActiveSubscribersFromEntitlements,
} = require('../lib/site-stats');
const {
  PROGRAM_PRICING,
  validatePricingOverrideInput,
  buildProgramPricing,
  computeOrderPrice,
  getPublicConfig,
} = require('../lib/pricing');
const { applyHomeRedesign } = require('../lib/home-redesign');
const { createApp } = require('../server');
const { MemoryTestRepository } = require('../lib/repository');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lulusaja-stats-'));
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

test('Site stats start honestly at 0, deduplicate daily visits, filter bots, and persist', () => {
  const dir = makeTempDir();
  const store = createSiteStatsStore({ runtimeDir: dir });
  const initial = store.getStats();
  assert.equal(initial.totalVisits, 0);
  assert.equal(initial.todayVisits, 0);
  assert.equal(initial.activeSubscribers, 0);

  // Bots are filtered out
  const botRes = store.recordVisit({ ip: '1.2.3.4', userAgent: 'Googlebot/2.1' });
  assert.equal(botRes.counted, false);
  assert.equal(botRes.reason, 'bot_filtered');
  assert.equal(botRes.stats.totalVisits, 0);

  // Real visit counted once per visitor/day
  const t1 = Date.parse('2026-12-30T03:00:00Z');
  const v1 = store.recordVisit({ ip: '10.0.0.1', userAgent: 'Mozilla/5.0 Chrome', visitorId: 'v_abc12345', nowMs: t1 });
  assert.equal(v1.counted, true);
  assert.equal(v1.stats.totalVisits, 1);
  assert.equal(v1.stats.todayVisits, 1);

  const dup = store.recordVisit({ ip: '10.0.0.1', userAgent: 'Mozilla/5.0 Chrome', visitorId: 'v_abc12345', nowMs: t1 + 5000 });
  assert.equal(dup.counted, false);
  assert.equal(dup.reason, 'duplicate_daily');
  assert.equal(dup.stats.totalVisits, 1);

  // Second distinct visitor counts
  const v2 = store.recordVisit({ ip: '10.0.0.2', userAgent: 'Mozilla/5.0 Safari', visitorId: 'v_xyz98765', nowMs: t1 + 10000 });
  assert.equal(v2.counted, true);
  assert.equal(v2.stats.totalVisits, 2);
  assert.equal(v2.stats.todayVisits, 2);
  assert.equal(v2.stats.uniqueVisitors, 2);

  // Next WIB day rolls todayVisits back to 0, keeps totalVisits cumulative
  const tNextDay = Date.parse('2026-12-31T03:00:00Z');
  const v3 = store.recordVisit({ ip: '10.0.0.1', userAgent: 'Mozilla/5.0 Chrome', visitorId: 'v_abc12345', nowMs: tNextDay });
  assert.equal(v3.counted, true);
  assert.equal(v3.stats.totalVisits, 3);
  assert.equal(v3.stats.todayVisits, 1);

  // Real persistence across new store instance
  const reloaded = createSiteStatsStore({ runtimeDir: dir });
  assert.equal(reloaded.getStats({ nowMs: tNextDay }).totalVisits, 3);

  // Active subscriber count updates cleanly
  reloaded.setActiveSubscribers(4, tNextDay);
  assert.equal(reloaded.getStats({ nowMs: tNextDay }).activeSubscribers, 4);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('countActiveSubscribersFromEntitlements counts only active non-expired owners distinctly', () => {
  const now = Date.now();
  const list = [
    { ownerId: 'u1', program: 'cpns', plan: 'Free', programs: { cpns: { status: 'active', expiresAt: now + 86400000 } } },
    { ownerId: 'u1', program: 'pppk', plan: 'Free', programs: { pppk: { status: 'active', expiresAt: now + 86400000 } } }, // same owner, counted once
    { ownerId: 'u2', program: 'cpns', plan: 'Premium', expiresAt: now - 1000 }, // expired
    { ownerId: 'u3', program: 'school', plan: 'Free', programs: { school: { status: 'active', expiresAt: now + 50000 } } }, // active
    { ownerId: 'u4', program: 'cpns', plan: 'Free' }, // free only
  ];
  assert.equal(countActiveSubscribersFromEntitlements(list, now), 2);
  assert.equal(countActiveSubscribersFromEntitlements([], now), 0);
});

test('Dynamic pricing overrides support raising, lowering, setting to 0 (Gratis), and resetting', () => {
  // Invalid values rejected
  assert.equal(validatePricingOverrideInput({ cpns: -1 }).ok, false);
  assert.equal(validatePricingOverrideInput({ cpns: 123.45 }).ok, false);
  assert.equal(validatePricingOverrideInput({ pppk: 999999999 }).ok, false);

  // Valid custom overrides (raise cpns, set pppk to 0, lower school)
  const valid = validatePricingOverrideInput({ cpns: 75000, pppk: 0, school: 25000 });
  assert.equal(valid.ok, true);

  const built = buildProgramPricing(valid.overrides);
  assert.equal(built.cpns.price, 75000);
  assert.equal(built.cpns.priceLabel, 'Rp75.000');
  assert.equal(built.cpns.isOverridden, true);
  assert.equal(built.pppk.price, 0);
  assert.equal(built.pppk.isFreePromo, true);
  assert.equal(built.pppk.priceLabel, 'Gratis (Rp0)');
  assert.equal(built.school.price, 25000);

  // computeOrderPrice reflects overrides authoritatively
  const cpnsOrder = computeOrderPrice('cpns', 'nv01', valid.overrides);
  assert.equal(cpnsOrder.amount, 75000);
  const pppkOrder = computeOrderPrice('pppk', 'pppk_prem', valid.overrides);
  assert.equal(pppkOrder.amount, 0);
  assert.equal(pppkOrder.isFreePromo, true);

  // Defaults remain preserved when no override passed
  const cfgDefault = getPublicConfig();
  assert.equal(cfgDefault.programPricing.cpns.price, PROGRAM_PRICING.cpns.price);
  assert.equal(cfgDefault.pricingMeta.isCustomized, false);
});

test('Presence tracker counts real active sessions, filters bots, expires stale sessions, and handles leave', () => {
  const tracker = createPresenceTracker({ ttlMs: 60000 });
  const t0 = 1000000;
  assert.equal(tracker.getOnlineCount(t0), 0);
  assert.equal(tracker.touch('bot_1', { userAgent: 'Googlebot', nowMs: t0 }).active, false);
  assert.equal(tracker.touch('v_1', { userAgent: 'Mozilla/5.0', nowMs: t0 }).onlineCount, 1);
  assert.equal(tracker.touch('v_2', { userAgent: 'Mozilla/5.0', nowMs: t0 + 1000 }).onlineCount, 2);
  // Stale session v_1 expires after ttlMs
  assert.equal(tracker.getOnlineCount(t0 + 60500), 1);
  // Explicit leave drops v_2 immediately
  assert.equal(tracker.leave('v_2', t0 + 60600), 0);
});

test('Homepage redesign uses compact green floating online button (no cluttered stats banner) with cache-busted assets', () => {
  const sampleHtml = '<html><head></head><body><main><div>old</div></main><footer class="footer"></footer></body></html>';
  const rendered = applyHomeRedesign(sampleHtml);
  assert.equal(rendered.includes('id="statistik"'), false);
  assert.match(rendered, /id="lhOnlineBtn"/);
  assert.match(rendered, /id="lhOnlineCount"/);
  assert.match(rendered, /id="lhOnlinePopover"/);
  assert.match(rendered, /id="lh-online-inline-css"/);
  assert.match(rendered, /home-redesign\.css\?v=/);
  assert.match(rendered, /id="lhPriceNote"/);
});

test('API endpoints enforce admin-only pricing writes, propagate live prices, and serve honest public stats', async () => {
  const dir = makeTempDir();
  const repo = new MemoryTestRepository();
  const ownerUid = 'owner_uid_1';
  const userUid = 'user_uid_1';
  const siteStatsStore = createSiteStatsStore({ runtimeDir: dir });
  const pricingStore = createPricingStore({ runtimeDir: dir });

  const mockVerifier = {
    async verifyIdToken(token) {
      if (token === 'owner-tok') {
        return { uid: ownerUid, email: 'safrizalalal1998@gmail.com', emailVerified: true };
      }
      if (token === 'user-tok') {
        return { uid: userUid, email: 'peserta@example.com', emailVerified: true };
      }
      const err = new Error('Invalid token');
      err.status = 401;
      throw err;
    },
  };

  const { app } = createApp({
    projectId: 'lulusaja-test',
    databaseId: '(default)',
    firebaseConfig: { projectId: 'lulusaja-test', apiKey: 'test-key', firestoreDatabaseId: '(default)' },
    env: { NODE_ENV: 'test', LULUSAJA_OWNER_UID: ownerUid },
    repository: repo,
    authVerifier: mockVerifier,
    runtimeDir: dir,
    siteStatsStore,
    pricingStore,
  });

  const { server, baseUrl } = await startServer(app);
  try {
    // 1. Initial public stats are honestly 0
    let r = await fetch(`${baseUrl}/api/public/stats`).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.equal(r.stats.totalVisits, 0);
    assert.equal(r.stats.activeSubscribers, 0);

    // 2. Record visit increments totalVisits, todayVisits, and onlineCount
    r = await fetch(`${baseUrl}/api/public/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      body: JSON.stringify({ visitorId: 'vis_test_001' }),
    }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.equal(r.counted, true);
    assert.equal(r.stats.totalVisits, 1);
    assert.equal(r.stats.onlineCount, 1);

    // 2b. Second active session heartbeat brings onlineCount to 2, leave drops back to 1
    r = await fetch(`${baseUrl}/api/public/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      body: JSON.stringify({ visitorId: 'vis_test_002' }),
    }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.equal(r.onlineCount, 2);

    r = await fetch(`${baseUrl}/api/public/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: 'vis_test_002' }),
    }).then((x) => x.json());
    assert.equal(r.ok, true);
    assert.equal(r.onlineCount, 1);

    // 3. Unauthenticated & regular users cannot access or mutate /api/admin/pricing
    let res = await fetch(`${baseUrl}/api/admin/pricing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prices: { cpns: 0 } }),
    });
    assert.equal(res.status, 401);

    res = await fetch(`${baseUrl}/api/admin/pricing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-tok' },
      body: JSON.stringify({ prices: { cpns: 0 } }),
    });
    assert.equal(res.status, 403);

    // 4. Owner updates pricing: raise CPNS to 75000, set PPPK to 0 (Gratis), lower Sekolah to 20000
    res = await fetch(`${baseUrl}/api/admin/pricing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-tok' },
      body: JSON.stringify({ prices: { cpns: 75000, pppk: 0, school: 20000 } }),
    });
    assert.equal(res.status, 200);
    let data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.programPricing.cpns.price, 75000);
    assert.equal(data.programPricing.pppk.price, 0);

    // 5. Public config immediately reflects live admin prices
    data = await fetch(`${baseUrl}/api/config/public`).then((x) => x.json());
    assert.equal(data.config.programPricing.cpns.price, 75000);
    assert.equal(data.config.programPricing.pppk.isFreePromo, true);
    assert.equal(data.config.programPricing.school.price, 20000);

    // 6. Order creation uses server price (ignores client tampered amount) and handles Rp0 cleanly
    data = await fetch(`${baseUrl}/api/payments/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-tok' },
      body: JSON.stringify({ program: 'cpns', packId: 'nv01', amount: 100 }),
    }).then((x) => x.json());
    assert.equal(data.ok, true);
    assert.equal(data.order.amount, 75000);

    data = await fetch(`${baseUrl}/api/payments/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-tok' },
      body: JSON.stringify({ program: 'pppk', packId: 'pppk_prem' }),
    }).then((x) => x.json());
    assert.equal(data.ok, true);
    assert.equal(data.freePromo, true);
    assert.equal(data.pendingOrderCreated, false);
    assert.equal(data.amount, 0);

    // 7. Reset returns everything back to Pricing 2.0 defaults
    data = await fetch(`${baseUrl}/api/admin/pricing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner-tok' },
      body: JSON.stringify({ reset: true }),
    }).then((x) => x.json());
    assert.equal(data.ok, true);
    assert.equal(data.programPricing.cpns.price, 50000);
    assert.equal(data.programPricing.pppk.price, 50000);
    assert.equal(data.programPricing.school.price, 100000);

    // 8. Seed one active subscriber entitlement & check /api/admin/metrics syncs public stats
    await repo.put('entitlements', 'sub_1', {
      ownerId: 'sub_1',
      program: 'cpns',
      plan: 'Premium',
      legacyMax: false,
      expiresAt: Date.now() + 86400000,
      programs: { cpns: { status: 'active', expiresAt: Date.now() + 86400000 } },
      updatedAt: new Date(),
    });
    const mRes = await fetch(`${baseUrl}/api/admin/metrics`, {
      headers: { Authorization: 'Bearer owner-tok' },
    }).then((x) => x.json());
    assert.equal(mRes.ok, true);
    assert.equal(mRes.siteStats.activeSubscribers, 1);

    const pubAfter = await fetch(`${baseUrl}/api/public/stats`).then((x) => x.json());
    assert.equal(pubAfter.stats.activeSubscribers, 1);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
