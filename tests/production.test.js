'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');

const { createApp } = require('../server');
const {
  createFirebaseAuthVerifier,
  resolveRole,
} = require('../lib/firebase-auth');
const {
  FirestoreRestRepository,
  MemoryTestRepository,
} = require('../lib/repository');
const {
  computeOrderPrice,
  isAcceptedOrderAmount,
  getPublicConfig,
  MERCHANT,
} = require('../lib/pricing');
const { auditQuestionBank } = require('../scripts/audit-questions');
const {
  validateEmail,
  sanitizeDisplayName,
  validatePassphrase,
  validateProgramChoice,
  isRecentAuth,
  mapAuthErrorIndonesian,
} = require('../lib/auth-policy');

const PROJECT_ID = 'test-lulusaja-proj';
const OWNER_EMAIL = 'safrizalalal1998@gmail.com';
const OWNER_UID = 'uid-owner-001';

// Generate ephemeral RSA keypair for authentic RS256 signature verification tests
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const KID = 'test-kid-1';

function b64url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signTestJwt(claims, overrides = {}) {
  const header = Object.assign({ alg: 'RS256', typ: 'JWT', kid: KID }, overrides.header || {});
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Object.assign(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'uid-user-123',
      email: 'peserta@example.com',
      email_verified: true,
      iat: nowSec - 10,
      auth_time: nowSec - 10,
      exp: nowSec + 3600,
    },
    claims
  );
  const part1 = b64url(JSON.stringify(header));
  const part2 = b64url(JSON.stringify(payload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${part1}.${part2}`);
  signer.end();
  const sig = signer.sign(overrides.privateKey || privateKey);
  return `${part1}.${part2}.${b64url(sig)}`;
}

function makeTestVerifier(nowFn = () => Date.now()) {
  return createFirebaseAuthVerifier({
    projectId: PROJECT_ID,
    now: nowFn,
    fetchCerts: async () => ({
      certs: { [KID]: publicKey },
      expiresAtMs: Date.now() + 3600 * 1000,
    }),
  });
}

function startServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('RS256 ID token verifier accepts valid token and rejects forged/expired/wrong-aud/wrong-iss', async () => {
  const verifier = makeTestVerifier();
  const good = signTestJwt({ sub: 'u1', email: 'andi@gmail.com', email_verified: true });
  const verified = await verifier.verifyIdToken(good);
  assert.equal(verified.uid, 'u1');
  assert.equal(verified.email, 'andi@gmail.com');
  assert.equal(verified.emailVerified, true);

  // Tampered payload
  const parts = good.split('.');
  const badPayload = b64url(JSON.stringify({ sub: 'admin', aud: PROJECT_ID, iss: `https://securetoken.google.com/${PROJECT_ID}`, exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) - 10 }));
  await assert.rejects(() => verifier.verifyIdToken(`${parts[0]}.${badPayload}.${parts[2]}`), { code: 'INVALID_SIGNATURE' });

  // Expired
  const expired = signTestJwt({ exp: Math.floor(Date.now() / 1000) - 300 });
  await assert.rejects(() => verifier.verifyIdToken(expired), { code: 'TOKEN_EXPIRED' });

  // Wrong audience
  const wrongAud = signTestJwt({ aud: 'other-project' });
  await assert.rejects(() => verifier.verifyIdToken(wrongAud), { code: 'INVALID_AUD' });

  // Wrong issuer
  const wrongIss = signTestJwt({ iss: 'https://evil.example.com/proj' });
  await assert.rejects(() => verifier.verifyIdToken(wrongIss), { code: 'INVALID_ISS' });

  // Malformed
  await assert.rejects(() => verifier.verifyIdToken('not-a-jwt'), { code: 'MALFORMED_TOKEN' });
});

test('RBAC prevents unverified spoofing and never auto-promotes first user', () => {
  const env = { LA_OWNER_UID: OWNER_UID, LA_OWNER_EMAIL: OWNER_EMAIL };

  // Spoofed unverified owner email MUST be denied
  const spoofed = resolveRole({ uid: 'attacker', email: OWNER_EMAIL, emailVerified: false }, env);
  assert.equal(spoofed.isOwner, false);
  assert.equal(spoofed.role, 'participant');

  // Wrong UID even with verified matching owner email denied when LA_OWNER_UID is explicitly set
  const wrongUid = resolveRole({ uid: 'other-uid', email: OWNER_EMAIL, emailVerified: true }, env);
  assert.equal(wrongUid.isOwner, false);
  assert.equal(wrongUid.role, 'participant');

  // Exact owner UID grants super_admin
  const realOwner = resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true }, env);
  assert.equal(realOwner.isOwner, true);
  assert.equal(realOwner.isAdmin, true);
  assert.equal(realOwner.role, 'super_admin');

  // Explicit admin registry entry grants admin
  const adminRec = resolveRole(
    { uid: 'uid-admin-2', email: 'admin@lulusaja.id', emailVerified: true },
    env,
    { 'uid-admin-2': { role: 'admin', active: true } }
  );
  assert.equal(adminRec.isAdmin, true);
  assert.equal(adminRec.isOwner, false);
  assert.equal(adminRec.role, 'admin');
});

test('Pricing 2.0 enforces CPNS 50k, PPPK 50k, School 100k, retires Max, preserves legacy receipts', () => {
  const pub = getPublicConfig();
  assert.equal(pub.merchant.nmid, MERCHANT.nmid);
  assert.equal(pub.pricingVersion, '2.0');
  assert.equal(pub.freeLimit, 10);
  assert.equal(pub.cpnsPricing.free.price, 0);
  assert.equal(pub.cpnsPricing.free.uniqueQuestionLimit, 10);
  assert.equal(pub.cpnsPricing.premium.price, 50000);
  assert.equal(pub.programPricing.cpns.price, 50000);
  assert.equal(pub.programPricing.pppk.price, 50000);
  assert.equal(pub.programPricing.school.price, 100000);
  assert.equal(pub.cpnsPricing.maxRetiredForNewOrders, true);

  assert.equal(computeOrderPrice('cpns', 'nv01').amount, 50000);
  assert.equal(computeOrderPrice('pppk', 'pppk_prem').amount, 50000);
  assert.equal(computeOrderPrice('school', 'school_prem').amount, 100000);
  assert.equal(computeOrderPrice('cpns', 'max01').allowed, false);
  assert.equal(computeOrderPrice('pppk', 'nv01').allowed, false);

  // Legacy receipts preserved
  assert.equal(isAcceptedOrderAmount('nv01', 50000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 150000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 100000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 15000, false), true);
  assert.equal(isAcceptedOrderAmount('max01', 200000, true), true);
  assert.equal(isAcceptedOrderAmount('nv01', 1, true), false);
});

test('FirestoreRestRepository persists across restart, supports runQuery & atomic transactions', async () => {
  const docs = new Map();
  let txCounter = 1;
  const mockServer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const body = raw ? JSON.parse(raw) : {};
      res.setHeader('Content-Type', 'application/json');

      if (url.pathname.endsWith(':beginTransaction')) {
        res.end(JSON.stringify({ transaction: `tx-${txCounter++}` }));
        return;
      }
      if (url.pathname.endsWith(':rollback')) {
        res.end(JSON.stringify({}));
        return;
      }
      if (url.pathname.endsWith(':commit')) {
        for (const w of body.writes || []) {
          if (w.delete) {
            docs.delete(w.delete);
          } else if (w.update) {
            if (w.currentDocument && w.currentDocument.exists === false && docs.has(w.update.name)) {
              res.statusCode = 409;
              res.end(JSON.stringify({ error: { status: 'ALREADY_EXISTS' } }));
              return;
            }
            const ts = new Date().toISOString();
            const fields = Object.assign({}, w.update.fields);
            for (const t of w.updateTransforms || []) {
              if (t.setToServerValue === 'REQUEST_TIME') {
                fields[t.fieldPath] = { timestampValue: ts };
              }
            }
            docs.set(w.update.name, { name: w.update.name, fields, updateTime: ts });
          }
        }
        res.end(JSON.stringify({ commitTime: new Date().toISOString() }));
        return;
      }
      if (url.pathname.endsWith(':runQuery')) {
        const colId = body.structuredQuery.from[0].collectionId;
        const ownerVal = body.structuredQuery.where.fieldFilter.value.stringValue;
        const out = [];
        for (const doc of docs.values()) {
          if (!doc.name.includes(`/documents/${colId}/`)) continue;
          if (doc.fields.ownerId && doc.fields.ownerId.stringValue === ownerVal) {
            out.push({ document: doc });
          }
        }
        res.end(JSON.stringify(out));
        return;
      }
      const docPath = url.pathname.replace(/^\/v1\//, '');
      if (req.method === 'GET') {
        const found = docs.get(docPath);
        if (!found) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: { status: 'NOT_FOUND' } }));
          return;
        }
        res.end(JSON.stringify(found));
        return;
      }
      if (req.method === 'DELETE') {
        docs.delete(docPath);
        res.end(JSON.stringify({}));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: { status: 'UNHANDLED' } }));
    });
  });

  await new Promise((r) => mockServer.listen(0, '127.0.0.1', r));
  const port = mockServer.address().port;
  try {
    const repo1 = new FirestoreRestRepository({
      projectId: PROJECT_ID,
      databaseId: '(default)',
      emulatorHost: `127.0.0.1:${port}`,
    });
    await repo1.put('bookmarks', 'bm_1', { ownerId: 'u1', program: 'cpns', questionId: 'SKD1', note: 'ulang' }, { idToken: 'tok', exists: false });

    // Duplicate create rejected
    await assert.rejects(
      () => repo1.put('bookmarks', 'bm_1', { ownerId: 'u1', program: 'cpns', questionId: 'SKD1', note: 'dup' }, { idToken: 'tok', exists: false }),
      { code: 'ALREADY_EXISTS' }
    );

    // Simulate server restart with a fresh repository instance
    const repo2 = new FirestoreRestRepository({
      projectId: PROJECT_ID,
      databaseId: '(default)',
      emulatorHost: `127.0.0.1:${port}`,
    });
    const loaded = await repo2.get('bookmarks', 'bm_1', { idToken: 'tok' });
    assert.equal(loaded.data.note, 'ulang');
    assert.equal(loaded.data.ownerId, 'u1');

    // Owner-scoped query isolates users
    const mine = await repo2.list('bookmarks', { idToken: 'tok', ownerId: 'u1' });
    const other = await repo2.list('bookmarks', { idToken: 'tok', ownerId: 'u2' });
    assert.equal(mine.docs.length, 1);
    assert.equal(other.docs.length, 0);

    // Transaction commits atomically
    await repo2.runTransaction(async (tx) => {
      tx.put('bookmarks', 'bm_2', { ownerId: 'u1', program: 'cpns', questionId: 'SKD2', note: 'tx' }, { currentDocument: { exists: false } });
    }, { idToken: 'tok' });
    const loadedTx = await repo2.get('bookmarks', 'bm_2', { idToken: 'tok' });
    assert.equal(loadedTx.data.note, 'tx');
  } finally {
    mockServer.close();
  }
});

test('Express API enforces auth, owner RBAC, restricted CORS, retired Max block, and bookmark isolation', async () => {
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-key-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: repo,
    env: {
      NODE_ENV: 'test',
      LA_OWNER_UID: OWNER_UID,
      LA_OWNER_EMAIL: OWNER_EMAIL,
      ALLOWED_ORIGINS: 'https://lulusaja.id',
    },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    const ownerToken = signTestJwt({ sub: OWNER_UID, email: OWNER_EMAIL, email_verified: true });
    const userToken = signTestJwt({ sub: 'uid-u1', email: 'u1@gmail.com', email_verified: true });
    const user2Token = signTestJwt({ sub: 'uid-u2', email: 'u2@gmail.com', email_verified: true });

    // Public config & health
    const cfgRes = await fetch(`${baseUrl}/api/config/public`);
    assert.equal(cfgRes.status, 200);
    const cfgBody = await cfgRes.json();
    assert.equal(cfgBody.config.cpnsPricing.premium.price, 50000);
    assert.equal(cfgBody.config.programPricing.pppk.price, 50000);
    assert.equal(cfgBody.config.programPricing.school.price, 100000);
    assert.equal(cfgBody.auth.firebaseEnabled, true);

    const healthRes = await fetch(`${baseUrl}/health`);
    const health = await healthRes.json();
    assert.equal(health.persistenceMode, 'memory-test');
    assert.equal(health.firebaseConfigured, true);

    // Restricted CORS rejects disallowed origin on mutating endpoint & never sends wildcard
    const corsBad = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(corsBad.status, 403);
    assert.equal(corsBad.headers.get('access-control-allow-origin'), null);

    // Auth session distinguishes owner vs participant
    const ownerSess = await (await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    })).json();
    assert.equal(ownerSess.user.isOwner, true);
    assert.equal(ownerSess.user.role, 'super_admin');

    const userSess = await (await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    })).json();
    assert.equal(userSess.user.isOwner, false);
    assert.equal(userSess.user.role, 'participant');

    // Non-owner blocked from ownerOverview & approveStatic with HTTP 403
    const deniedOverview = await fetch(`${baseUrl}/api/rpc/laPortal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ args: ['ownerOverview', {}] }),
    });
    assert.equal(deniedOverview.status, 403);

    const deniedApprove = await fetch(`${baseUrl}/api/rpc/laPortal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ args: ['approveStatic', {}] }),
    });
    assert.equal(deniedApprove.status, 403);

    // Malformed Bearer token rejected with HTTP 401
    const badBearer = await fetch(`${baseUrl}/api/rpc/laPortal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake.invalid.token' },
      body: JSON.stringify({ args: ['programRead', {}] }),
    });
    assert.equal(badBearer.status, 401);

    // Retired Max order blocked server-side with HTTP 400
    const maxBlocked = await fetch(`${baseUrl}/api/rpc/laPortal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ args: ['order', { pack: 'max01', schedule: 'test' }] }),
    });
    assert.equal(maxBlocked.status, 400);

    // Bookmarks user isolation (user2 cannot delete user1 bookmark)
    const createBm = await fetch(`${baseUrl}/api/sync/bookmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ program: 'cpns', questionId: 'SKD1', note: 'pelajari lagi' }),
    });
    assert.equal(createBm.status, 200);
    const { id: bmId } = await createBm.json();

    const delOther = await fetch(`${baseUrl}/api/sync/bookmarks/${bmId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${user2Token}` },
    });
    assert.equal(delOther.status, 403);

    const listU1 = await (await fetch(`${baseUrl}/api/sync/bookmarks`, {
      headers: { Authorization: `Bearer ${userToken}` },
    })).json();
    assert.equal(listU1.items.length, 1);

    const listU2 = await (await fetch(`${baseUrl}/api/sync/bookmarks`, {
      headers: { Authorization: `Bearer ${user2Token}` },
    })).json();
    assert.equal(listU2.items.length, 0);

    // Owner access to ownerOverview succeeds
    const okOverview = await fetch(`${baseUrl}/api/rpc/laPortal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ args: ['ownerOverview', {}] }),
    });
    assert.equal(okOverview.status, 200);
    const okOverviewBody = await okOverview.json();
    assert.equal(okOverviewBody.ok, true);
  } finally {
    server.close();
  }
});

test('Question bank audit passes structural integrity checks', () => {
  const report = auditQuestionBank();
  assert.equal(report.status, 'PASS');
  assert.equal(report.duplicateIds.length, 0);
  assert.equal(report.invalidOptions.length, 0);
  assert.equal(report.invalidWeights.length, 0);
  assert.equal(report.missingExplanation.length, 0);
  assert.ok(report.totalCpnsBankItems >= 131);
});

test('Phase 01 auth policy enforces 8+ char password without complexity rules, XSS sanitization, program validation, and anti-enumeration', () => {
  const fs = require('node:fs');
  const path = require('node:path');

  assert.equal(validateEmail('user@lulusaja.id').valid, true);
  assert.equal(validateEmail('bad-email').valid, false);

  const bName = sanitizeDisplayName('  <b>Budi</b>\nSantoso  ');
  assert.ok(!bName.includes('<') && !bName.includes('>') && bName.includes('Budi') && bName.includes('Santoso'));
  const cleanName = sanitizeDisplayName('<script>alert(1)</script> Sari');
  assert.ok(!cleanName.includes('<') && !cleanName.includes('>'));

  assert.equal(validatePassphrase('').valid, false);
  const shortRes = validatePassphrase('abc1234');
  assert.equal(shortRes.valid, false);
  assert.ok(shortRes.reasons.includes('Password minimal 8 karakter.'));
  assert.equal(validatePassphrase('1234567').valid, false);
  assert.equal(validatePassphrase('a'.repeat(257)).valid, false);

  // Any 8+ character combination is accepted without complexity requirements
  assert.equal(validatePassphrase('abcdefgh').valid, true);
  assert.equal(validatePassphrase('ABCDEFGH').valid, true);
  assert.equal(validatePassphrase('12345678').valid, true);
  assert.equal(validatePassphrase('!@#$%^&*').valid, true);
  assert.equal(validatePassphrase('aaaaaaaa').valid, true);
  assert.equal(validatePassphrase('pendek123').valid, true);
  assert.equal(validatePassphrase('a'.repeat(20)).valid, true);
  assert.equal(validatePassphrase('kopi susu gula aren 2026').valid, true);
  assert.equal(validatePassphrase('frasa sandi unicode 🚀✨ belajar').valid, true);

  assert.equal(mapAuthErrorIndonesian('auth/weak-password', 'register'), 'Password minimal 8 karakter.');

  const authUiSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'assets', 'js', 'auth-ui.js'), 'utf8');
  const fbClientSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'assets', 'js', 'firebase-client.js'), 'utf8');
  assert.ok(authUiSrc.includes('const MIN_PASS = 8;'));
  assert.ok(!authUiSrc.includes('minlength="15"'));
  assert.ok(authUiSrc.includes('Minimal 8 karakter'));
  assert.ok(authUiSrc.includes('Password minimal 8 karakter.'));
  assert.ok(fbClientSrc.includes('const MIN_PASSPHRASE_LENGTH = 8;'));
  assert.ok(fbClientSrc.includes('Password minimal 8 karakter.'));
  assert.ok(!fbClientSrc.includes('/^(.)\\1+$/'));

  assert.equal(validateProgramChoice('cpns', '').valid, true);
  assert.equal(validateProgramChoice('cpns', 'extra').valid, false);
  assert.equal(validateProgramChoice('pppk', 'guru').valid, true);
  assert.equal(validateProgramChoice('pppk', 'teknis').valid, true);
  assert.equal(validateProgramChoice('pppk', 'kesehatan').valid, true);
  assert.equal(validateProgramChoice('pppk', 'invalid').valid, false);
  assert.equal(validateProgramChoice('school', 'sd-5').valid, true);
  assert.equal(validateProgramChoice('school', 'smp-8').valid, true);
  assert.equal(validateProgramChoice('school', 'sma-11').valid, true);
  assert.equal(validateProgramChoice('school', 'smk-12').valid, true);
  assert.equal(validateProgramChoice('school', 'sd-12').valid, false);

  assert.equal(
    mapAuthErrorIndonesian('auth/user-not-found', 'login'),
    mapAuthErrorIndonesian('auth/wrong-password', 'login')
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/user-not-found', 'reset'),
    'Jika email terdaftar, kami telah mengirimkan tautan pemulihan kata sandi.'
  );

  const nowSec = Math.floor(Date.now() / 1000);
  assert.equal(isRecentAuth(nowSec - 60, nowSec, 300), true);
  assert.equal(isRecentAuth(nowSec - 600, nowSec, 300), false);
});

test('Phase 01 API handles profile, onboarding, recent-auth deletion request, LULUSAJA_OWNER_UID, and auth scripts on /', async () => {
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-key-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: repo,
    env: {
      NODE_ENV: 'test',
      LULUSAJA_OWNER_UID: OWNER_UID,
      LULUSAJA_OWNER_EMAIL: OWNER_EMAIL,
    },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const ownerToken = signTestJwt({ sub: OWNER_UID, email: OWNER_EMAIL, email_verified: true, auth_time: nowSec - 10 });
    const userToken = signTestJwt({ sub: 'uid-p01', email: 'p01@gmail.com', email_verified: true, auth_time: nowSec - 10 });
    const staleToken = signTestJwt({ sub: 'uid-p01', email: 'p01@gmail.com', email_verified: true, auth_time: nowSec - 3600 });
    const unverifiedToken = signTestJwt({ sub: 'uid-unv', email: 'unv@gmail.com', email_verified: false, auth_time: nowSec - 10 });

    // Landing page injects Firebase client & auth-ui replacing placeholder dialogs
    const homeHtml = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(homeHtml.includes('/assets/js/firebase-client.js'));
    assert.ok(homeHtml.includes('/assets/js/auth-ui.js'));

    // Profile requires auth
    assert.equal((await fetch(`${baseUrl}/api/profile`)).status, 401);

    // Update display name sanitizes XSS and cannot escalate role
    const updRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ displayName: '<b>Andi</b> Pratama', role: 'super_admin' }),
    });
    assert.equal(updRes.status, 200);
    const profBody = await (await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${userToken}` },
    })).json();
    assert.equal(profBody.profile.role, 'participant');
    assert.ok(!profBody.profile.displayName.includes('<'));

    // Unverified ordinary participant can save program preference (instant onboarding)
    const unvProg = await fetch(`${baseUrl}/api/profile/program`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unverifiedToken}` },
      body: JSON.stringify({ program: 'cpns', programCode: '' }),
    });
    assert.equal(unvProg.status, 200);
    // Sensitive account deletion & admin routes still require verified email
    const unvDel = await fetch(`${baseUrl}/api/profile/delete-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unverifiedToken}` },
      body: JSON.stringify({ reason: 'test' }),
    });
    assert.equal(unvDel.status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${unverifiedToken}` },
    })).status, 403);

    // Verified user saves PPPK Kesehatan onboarding preference
    const okProg = await fetch(`${baseUrl}/api/profile/program`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ program: 'pppk', programCode: 'kesehatan' }),
    });
    assert.equal(okProg.status, 200);
    const profAfter = await (await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${userToken}` },
    })).json();
    assert.equal(profAfter.profile.program, 'pppk');
    assert.equal(profAfter.profile.programCode, 'kesehatan');

    // Deletion request enforces recent authentication
    const staleDel = await fetch(`${baseUrl}/api/profile/delete-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staleToken}` },
      body: JSON.stringify({ reason: 'test' }),
    });
    assert.equal(staleDel.status, 401);

    const freshDel = await fetch(`${baseUrl}/api/profile/delete-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ reason: 'selesai belajar' }),
    });
    assert.equal(freshDel.status, 200);

    // Admin status protected by LULUSAJA_OWNER_UID
    assert.equal((await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${userToken}` },
    })).status, 403);
    const admRes = await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(admRes.status, 200);
    const admBody = await admRes.json();
    assert.equal(admBody.role, 'super_admin');
    assert.equal(admBody.ownerUidConfigured, true);
  } finally {
    server.close();
  }
});
