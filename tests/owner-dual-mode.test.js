'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../server');
const { createFirebaseAuthVerifier, resolveRole } = require('../lib/firebase-auth');
const { MemoryTestRepository } = require('../lib/repository');
const {
  createOwnerBindingStore,
  getEffectiveOwnerEnv,
  isEligibleOwnerCandidate,
} = require('../lib/owner-binding');

const PROJECT_ID = 'shining-airway-2c43l';
const OWNER_EMAIL = 'safrizalalal1998@gmail.com';
const OWNER_UID = 'owner-claim-uid-7788';
const OTHER_UID = 'attacker-uid-1122';
const ENV_OWNER_UID = 'env-locked-owner-uid-5544';
const TEST_KID = 'test-owner-dual-mode-kid';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const publicCert = crypto.createPublicKey(publicKey).export({ type: 'spki', format: 'pem' });

function base64UrlEncode(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function signTestJwt(claims = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT', kid: TEST_KID };
  const payload = Object.assign(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'user-default',
      email: 'peserta@example.com',
      email_verified: true,
      name: 'Peserta Uji',
      iat: nowSec - 5,
      auth_time: nowSec - 5,
      exp: nowSec + 3600,
    },
    claims
  );
  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${base64UrlEncode(signer.sign(privateKey))}`;
}

function makeTestVerifier() {
  return createFirebaseAuthVerifier({
    projectId: PROJECT_ID,
    fetchCerts: async () => ({
      certs: { [TEST_KID]: publicCert },
      expiresAtMs: Date.now() + 3600 * 1000,
    }),
  });
}

async function startServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('1. owner-binding unit: atomic binding, idempotency, 409 conflict, env precedence, zero UID leak', () => {
  const tmpDir = makeTempDir('la-owner-unit-');
  try {
    const store = createOwnerBindingStore({ runtimeDir: tmpDir });
    const baseEnv = { LULUSAJA_OWNER_EMAIL: OWNER_EMAIL };

    assert.equal(store.getBinding(), null);

    // Unbound env must stay unchanged (fail-closed)
    assert.equal(getEffectiveOwnerEnv(baseEnv, null), baseEnv);
    assert.equal(
      resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true }, baseEnv).isOwner,
      false
    );

    // Candidate flags before binding
    const unvCandidate = isEligibleOwnerCandidate(
      { uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: false },
      baseEnv,
      null
    );
    assert.equal(unvCandidate.ownerVerificationNeeded, true);
    assert.equal(unvCandidate.ownerClaimEligible, false);
    assert.ok(!JSON.stringify(unvCandidate).includes(OWNER_UID));

    const verCandidate = isEligibleOwnerCandidate(
      { uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true },
      baseEnv,
      null
    );
    assert.equal(verCandidate.ownerClaimEligible, true);
    assert.equal(verCandidate.ownerVerificationNeeded, false);
    assert.equal(verCandidate.bindingSource, 'none');
    assert.ok(!JSON.stringify(verCandidate).includes(OWNER_UID));

    // Reject invalid UID / email
    assert.equal(store.bindOwner({ uid: 'bad uid!', email: OWNER_EMAIL }).ok, false);
    assert.equal(store.bindOwner({ uid: OWNER_UID, email: 'invalid-email' }).ok, false);

    // Bind owner UID
    const first = store.bindOwner({ uid: OWNER_UID, email: OWNER_EMAIL, source: 'claim' });
    assert.equal(first.ok, true);
    assert.equal(first.alreadyBound, false);
    assert.equal(store.getBinding().uid, OWNER_UID);

    // Idempotent for identical UID + email
    const repeat = store.bindOwner({ uid: OWNER_UID, email: OWNER_EMAIL, source: 'claim' });
    assert.equal(repeat.ok, true);
    assert.equal(repeat.alreadyBound, true);

    // Reject different UID with 409 conflict
    const conflict = store.bindOwner({ uid: OTHER_UID, email: OWNER_EMAIL, source: 'claim' });
    assert.equal(conflict.ok, false);
    assert.equal(conflict.status, 409);
    assert.equal(conflict.code, 'OWNER_ALREADY_BOUND');

    // Bound env grants role only to matching UID + verified email
    const effEnv = getEffectiveOwnerEnv(baseEnv, store.getBinding());
    assert.equal(effEnv.LULUSAJA_OWNER_UID, OWNER_UID);
    assert.equal(
      resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true }, effEnv).role,
      'super_admin'
    );
    assert.equal(
      resolveRole({ uid: OTHER_UID, email: OWNER_EMAIL, emailVerified: true }, effEnv).isOwner,
      false
    );

    // Explicit env secret ALWAYS overrides persisted binding
    const envWithSecret = { LULUSAJA_OWNER_EMAIL: OWNER_EMAIL, LULUSAJA_OWNER_UID: ENV_OWNER_UID };
    const overridden = getEffectiveOwnerEnv(envWithSecret, store.getBinding());
    assert.equal(overridden.LULUSAJA_OWNER_UID, ENV_OWNER_UID);
    const selfCandidate = isEligibleOwnerCandidate(
      { uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true },
      envWithSecret,
      store.getBinding()
    );
    assert.equal(selfCandidate.bindingSource, 'env');
    assert.equal(selfCandidate.alreadyBoundToOther, true);
    assert.equal(selfCandidate.ownerClaimEligible, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('2. HTTP integration: claim-owner lifecycle, fail-closed gates, dual-mode & Premium Pemilik across CPNS/PPPK/Sekolah', async () => {
  const tmpDir = makeTempDir('la-owner-http-');
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: repo,
    runtimeDir: tmpDir,
    env: {
      NODE_ENV: 'test',
      LULUSAJA_OWNER_EMAIL: OWNER_EMAIL,
      // LULUSAJA_OWNER_UID intentionally omitted to exercise verified claim flow
    },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    const nonOwnerTok = signTestJwt({ sub: 'user-regular-1', email: 'biasa@example.com', email_verified: true, name: 'Peserta Biasa' });
    const unvOwnerTok = signTestJwt({ sub: OWNER_UID, email: OWNER_EMAIL, email_verified: false, name: 'Safrizal' });
    const ownerTok = signTestJwt({ sub: OWNER_UID, email: OWNER_EMAIL, email_verified: true, name: 'Safrizal' });
    const impostorTok = signTestJwt({ sub: OTHER_UID, email: OWNER_EMAIL, email_verified: true, name: 'Peniru' });

    // Unauthenticated claim rejected
    assert.equal((await fetch(`${baseUrl}/api/admin/claim-owner`, { method: 'POST' })).status, 401);

    // Non-owner claim rejected with OWNER_EMAIL_MISMATCH
    const rMismatch = await fetch(`${baseUrl}/api/admin/claim-owner`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${nonOwnerTok}` },
    });
    assert.equal(rMismatch.status, 403);
    assert.equal((await rMismatch.json()).code, 'OWNER_EMAIL_MISMATCH');

    // Unverified owner claim rejected with OWNER_EMAIL_UNVERIFIED
    const rUnvClaim = await fetch(`${baseUrl}/api/admin/claim-owner`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${unvOwnerTok}` },
    });
    assert.equal(rUnvClaim.status, 403);
    const dUnvClaim = await rUnvClaim.json();
    assert.equal(dUnvClaim.code, 'OWNER_EMAIL_UNVERIFIED');
    assert.equal(dUnvClaim.ownerVerificationNeeded, true);

    // Unclaimed verified owner is STILL fail-closed on /api/admin/status, with ownerClaimEligible: true
    const rPreStatus = await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rPreStatus.status, 403);
    const dPreStatus = await rPreStatus.json();
    assert.equal(dPreStatus.code, 'OWNER_CLAIM_REQUIRED');
    assert.equal(dPreStatus.ownerClaimEligible, true);

    // Session & nav-config also advertise safe claim flag before activation without granting admin yet
    const rPreSess = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rPreSess.status, 200);
    const dPreSess = await rPreSess.json();
    assert.equal(dPreSess.user.isOwner, false);
    assert.equal(dPreSess.user.isAdmin, false);
    assert.equal(dPreSess.ownerClaimEligible, true);

    // Verified owner activates dual-mode binding via POST /api/admin/claim-owner
    const rClaim = await fetch(`${baseUrl}/api/admin/claim-owner`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rClaim.status, 200);
    const dClaim = await rClaim.json();
    assert.equal(dClaim.ok, true);
    assert.equal(dClaim.role, 'super_admin');
    assert.equal(dClaim.isOwner, true);
    assert.equal(dClaim.isAdmin, true);
    assert.equal(dClaim.isOwnerPremium, true);
    assert.equal(dClaim.subscriptionLabel, 'Premium Pemilik — Aktif');
    assert.ok(!JSON.stringify(dClaim).includes(OWNER_UID));

    // Firestore ownerBinding/primary was synced best-effort
    const firestoreDoc = await repo.get('ownerBinding', 'primary');
    assert.ok(firestoreDoc && firestoreDoc.data && firestoreDoc.data.uid === OWNER_UID);

    // Impostor with SAME email but different UID gets 409 conflict
    const rConflict = await fetch(`${baseUrl}/api/admin/claim-owner`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${impostorTok}` },
    });
    assert.equal(rConflict.status, 409);
    assert.equal((await rConflict.json()).code, 'OWNER_ALREADY_BOUND');

    // Impostor is denied admin status
    const rImpStatus = await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${impostorTok}` },
    });
    assert.equal(rImpStatus.status, 403);
    assert.equal((await rImpStatus.json()).code, 'ADMIN_FORBIDDEN');

    // Bound owner calling claim-owner again is idempotent (200)
    const rClaimAgain = await fetch(`${baseUrl}/api/admin/claim-owner`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rClaimAgain.status, 200);
    assert.equal((await rClaimAgain.json()).alreadyBound, true);

    // Admin status succeeds with dual modes and never leaks raw UID
    const rStatus = await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rStatus.status, 200);
    const dStatus = await rStatus.json();
    assert.equal(dStatus.ok, true);
    assert.equal(dStatus.isOwner, true);
    assert.equal(dStatus.isAdmin, true);
    assert.equal(dStatus.isOwnerPremium, true);
    assert.equal(dStatus.ownerBindingSource, 'claim');
    assert.deepEqual(dStatus.modes, ['admin', 'participant']);
    assert.ok(!JSON.stringify(dStatus).includes(OWNER_UID));

    // Nav config reflects dual mode & Premium Pemilik without leaking UID
    const rNav = await fetch(`${baseUrl}/api/nav-config?program=cpns`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rNav.status, 200);
    const dNav = await rNav.json();
    assert.equal(dNav.isOwner, true);
    assert.equal(dNav.isAdmin, true);
    assert.equal(dNav.isOwnerPremium, true);
    assert.equal(dNav.subscriptionLabel, 'Premium Pemilik — Aktif');
    assert.ok(!JSON.stringify(dNav).includes(OWNER_UID));

    // Entitlements returns exempt free allowance & owner premium without leaking UID
    const rEnt = await fetch(`${baseUrl}/api/entitlements`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rEnt.status, 200);
    const dEnt = await rEnt.json();
    assert.equal(dEnt.isOwner, true);
    assert.equal(dEnt.isAdmin, true);
    assert.equal(dEnt.isOwnerPremium, true);
    assert.equal(dEnt.isPremium, true);
    assert.equal(dEnt.subscriptionLabel, 'Premium Pemilik — Aktif');
    assert.equal(dEnt.freeAllowance.isExempt, true);
    assert.ok(!JSON.stringify(dEnt).includes(OWNER_UID));

    // Learning workspace dashboard grants Premium Pemilik across CPNS, PPPK, and Sekolah
    for (const prog of ['cpns', 'pppk', 'school']) {
      const rDash = await fetch(`${baseUrl}/api/workspace/dashboard?program=${prog}`, {
        headers: { Authorization: `Bearer ${ownerTok}` },
      });
      assert.equal(rDash.status, 200, `Dashboard should return 200 for ${prog}`);
      const dDash = await rDash.json();
      assert.equal(dDash.isOwner, true);
      assert.equal(dDash.isAdmin, true);
      assert.equal(dDash.isOwnerPremium, true);
      assert.equal(dDash.isPremium, true);
      assert.equal(dDash.greeting.isPremium, true);
      assert.equal(dDash.greeting.planLabel, 'Premium Pemilik — Aktif');
      const dashCheckCopy = Object.assign({}, dDash, {
        preferences: dDash.preferences ? Object.assign({}, dDash.preferences, { ownerUid: undefined }) : null,
      });
      assert.ok(!JSON.stringify(dashCheckCopy).includes(OWNER_UID));
    }

    // Non-owner dashboard never receives owner privileges or OWNER_UID
    const rNonDash = await fetch(`${baseUrl}/api/workspace/dashboard?program=cpns`, {
      headers: { Authorization: `Bearer ${nonOwnerTok}` },
    });
    assert.equal(rNonDash.status, 200);
    const dNonDash = await rNonDash.json();
    assert.equal(dNonDash.isOwner, false);
    assert.equal(dNonDash.isAdmin, false);
    assert.equal(dNonDash.isOwnerPremium, false);
    assert.ok(!JSON.stringify(dNonDash).includes(OWNER_UID));

    // Question bank unlocks >10 questions for owner automatically
    const rQ = await fetch(`${baseUrl}/api/questions/public?program=cpns`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    });
    assert.equal(rQ.status, 200);
    const dQ = await rQ.json();
    assert.equal(dQ.isPremium, true);
    assert.ok(dQ.count > 10);
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('3. UI dual-mode switcher and activation hooks present across admin, nav, dashboard, and auth-ui', () => {
  const adminHtml = fs.readFileSync(path.join(__dirname, '../public/admin.html'), 'utf8');
  const adminJs = fs.readFileSync(path.join(__dirname, '../public/assets/js/admin-app.js'), 'utf8');
  const navJs = fs.readFileSync(path.join(__dirname, '../public/assets/js/app-nav.js'), 'utf8');
  const dashJs = fs.readFileSync(path.join(__dirname, '../public/assets/js/dashboard-app.js'), 'utf8');
  const authUi = fs.readFileSync(path.join(__dirname, '../public/assets/js/auth-ui.js'), 'utf8');

  assert.ok(adminHtml.includes('adm-mode-switch'), 'admin.html must include topbar dual-mode switcher');
  assert.ok(adminHtml.includes('Mode Peserta (Premium)'), 'admin.html sidebar must link to learning mode');
  assert.ok(adminJs.includes('/api/admin/claim-owner'), 'admin-app.js must support 1-click owner claim');
  assert.ok(adminJs.includes('OWNER_CLAIM_REQUIRED'), 'admin-app.js must handle OWNER_CLAIM_REQUIRED');
  assert.ok(adminJs.includes('OWNER_EMAIL_UNVERIFIED'), 'admin-app.js must handle OWNER_EMAIL_UNVERIFIED');
  assert.ok(adminJs.includes('Aktifkan Mode Admin & Premium Pemilik'));

  assert.ok(navJs.includes('la-mode-switch'), 'app-nav.js must render Peserta/Admin switcher');
  assert.ok(navJs.includes('la-top-prem-badge'), 'app-nav.js must display PREMIUM pill at top of learning mode');
  assert.ok(navJs.includes('★ PREMIUM'), 'app-nav.js must render visible PREMIUM text at topbar');
  assert.ok(navJs.includes('/api/admin/claim-owner'), 'app-nav.js must support owner activation CTA');
  assert.ok(navJs.includes('onAuthChange'), 'app-nav.js must re-hydrate after Firebase auth settles');

  assert.ok(dashJs.includes('Premium Pemilik — Aktif'), 'dashboard-app.js must show Premium Pemilik label');
  assert.ok(dashJs.includes('Buka Mode Admin'), 'dashboard-app.js must show Buka Mode Admin action for owner');
  assert.ok(dashJs.includes('dashGoogleOwnerBtn'), 'dashboard-app.js must prompt unverified owner to activate via Google');

  assert.ok(authUi.includes('Mode Admin (Super Admin)'), 'auth-ui.js must expose Mode Admin link');
  assert.ok(authUi.includes('Aktifkan Mode Admin & Premium Pemilik'), 'auth-ui.js must expose owner claim CTA');
  assert.ok(authUi.includes('laNavGoogleOwnerBtn'), 'auth-ui.js navbar dropdown must guide unverified owner to Google sign-in');
  assert.ok(authUi.includes('laGoogleVerifyOwnerProfBtn'), 'auth-ui.js profile modal must guide unverified owner to Google sign-in');

  const fbClient = fs.readFileSync(path.join(__dirname, '../public/assets/js/firebase-client.js'), 'utf8');
  assert.ok(fbClient.includes('/api/admin/claim-owner'), 'firebase-client.js must auto-claim verified eligible owner');
  assert.ok(fbClient.includes('user.emailVerified'), 'firebase-client.js auto-claim must require user.emailVerified');

  const serverSrc = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const dashHtml = fs.readFileSync(path.join(__dirname, '../public/dashboard.html'), 'utf8');
  assert.ok(/\/assets\/js\/auth-ui\.js\?v=20261230[c-z]/.test(serverSrc), 'server.js must cache-bust auth-ui.js');
  assert.ok(/\/assets\/js\/admin-app\.js\?v=20261230[c-z]/.test(adminHtml), 'admin.html must cache-bust admin-app.js');
  assert.ok(/\/assets\/js\/app-nav\.js\?v=20261230[c-z]/.test(dashHtml), 'dashboard.html must cache-bust app-nav.js');
  assert.ok(/\/assets\/js\/dashboard-app\.js\?v=20261230[c-z]/.test(dashHtml), 'dashboard.html must cache-bust dashboard-app.js');
});
