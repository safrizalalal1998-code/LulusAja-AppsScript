'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { createApp } = require('../server');
const {
  createFirebaseAuthVerifier,
  resolveRole,
  buildOwnerSubscription,
} = require('../lib/firebase-auth');
const {
  validateEmail,
  validateDisplayName,
  validatePassphrase,
  validateProgramChoice,
  mapAuthErrorIndonesian,
} = require('../lib/auth-policy');
const { MemoryTestRepository } = require('../lib/repository');

const PROJECT_ID = 'shining-airway-2c43l';
const OWNER_UID = 'owner-verified-uid-9988';
const OWNER_EMAIL = 'safrizalalal1998@gmail.com';
const TEST_KID = 'test-auth-urgent-kid';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const publicCert = crypto.createPublicKey(publicKey).export({ type: 'spki', format: 'pem' });

function base64UrlEncode(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function signTestJwt(claims = {}, headerOverrides = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Object.assign({ alg: 'RS256', typ: 'JWT', kid: TEST_KID }, headerOverrides);
  const payload = Object.assign(
    {
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: 'user-uid-default',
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
  const sig = signer.sign(privateKey);
  return `${unsigned}.${base64UrlEncode(sig)}`;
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

test('1. Error mapping returns exact Indonesian copy and never leaks raw Firebase messages', () => {
  assert.equal(
    mapAuthErrorIndonesian('auth/operation-not-allowed', 'register'),
    'Layanan pendaftaran sedang mengalami kendala. Silakan coba kembali beberapa saat lagi.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/email-already-in-use', 'register'),
    'Pendaftaran belum berhasil. Silakan coba masuk atau gunakan pemulihan kata sandi.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/invalid-email', 'register'),
    'Silakan masukkan alamat email yang valid.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/unverified-email'),
    'Silakan verifikasi email untuk melanjutkan.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/invalid-credential', 'login'),
    'Email atau kata sandi belum sesuai.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/weak-password'),
    'Password minimal 8 karakter.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/network-request-failed'),
    'Koneksi internet bermasalah. Silakan coba lagi.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/too-many-requests'),
    'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba kembali.'
  );
  assert.equal(
    mapAuthErrorIndonesian('auth/user-not-found', 'reset'),
    'Jika email terdaftar, kami telah mengirimkan tautan pemulihan kata sandi.'
  );
  const unknown = mapAuthErrorIndonesian('Firebase: Error (auth/something-weird)');
  assert.ok(!unknown.includes('Firebase:'));
  assert.ok(!unknown.includes('something-weird'));

  // Verify client firebase-client.js has no raw err?.message return fallback and exposes upgraded auth flows
  const clientCode = fs.readFileSync(path.join(__dirname, '../public/assets/js/firebase-client.js'), 'utf8');
  assert.ok(clientCode.includes("code === 'auth/operation-not-allowed'"));
  assert.ok(!clientCode.includes('return err?.message ||'));
  assert.ok(clientCode.includes('getCurrentUser: () => currentUser'));
  assert.ok(clientCode.includes('signOut: logOut'));
  assert.ok(clientCode.includes('setPersistence'));
  assert.ok(clientCode.includes('browserLocalPersistence'));
  assert.ok(clientCode.includes('browserSessionPersistence'));
  assert.ok(clientCode.includes('getRedirectResult'));
  assert.ok(clientCode.includes('linkEmailPasswordAccount'));
  assert.ok(clientCode.includes('isInIframe'));
});

test('2. Fail-closed Owner authorization rejects missing LULUSAJA_OWNER_UID, unverified email, or UID mismatch', () => {
  // Missing LULUSAJA_OWNER_UID MUST FAIL CLOSED even with verified owner email
  const missingUidEnv = { LULUSAJA_OWNER_EMAIL: OWNER_EMAIL };
  const deniedNoUid = resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true }, missingUidEnv);
  assert.equal(deniedNoUid.isOwner, false);
  assert.equal(deniedNoUid.isAdmin, false);
  assert.equal(deniedNoUid.role, 'participant');

  // Empty string LULUSAJA_OWNER_UID MUST FAIL CLOSED
  const emptyUidEnv = { LULUSAJA_OWNER_UID: '   ', LULUSAJA_OWNER_EMAIL: OWNER_EMAIL };
  assert.equal(
    resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true }, emptyUidEnv).isOwner,
    false
  );

  const configuredEnv = { LULUSAJA_OWNER_UID: OWNER_UID, LULUSAJA_OWNER_EMAIL: OWNER_EMAIL };

  // Unverified owner email MUST be denied
  assert.equal(
    resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: false }, configuredEnv).isOwner,
    false
  );

  // Correct email, wrong UID MUST be denied
  assert.equal(
    resolveRole({ uid: 'attacker-uid', email: OWNER_EMAIL, emailVerified: true }, configuredEnv).isOwner,
    false
  );

  // Correct UID, wrong email MUST be denied (defense in depth)
  assert.equal(
    resolveRole({ uid: OWNER_UID, email: 'other@gmail.com', emailVerified: true }, configuredEnv).isOwner,
    false
  );

  // Exact match (verified + UID + email) grants super_admin + owner Premium subscription
  const realOwner = resolveRole({ uid: OWNER_UID, email: OWNER_EMAIL, emailVerified: true }, configuredEnv);
  assert.equal(realOwner.isOwner, true);
  assert.equal(realOwner.isAdmin, true);
  assert.equal(realOwner.role, 'super_admin');

  const ownerSub = buildOwnerSubscription(Object.assign({ uid: OWNER_UID }, realOwner));
  assert.equal(ownerSub.label, 'Premium Pemilik — Aktif');
  assert.equal(ownerSub.isOwnerPremium, true);
  assert.equal(ownerSub.paymentRequired, false);
  assert.equal(buildOwnerSubscription({ uid: 'u1', role: 'participant', isOwner: false }), null);
});

test('3. Registration validation, password policy, and program selector integrity', () => {
  assert.equal(validateDisplayName('A').valid, false);
  const sanitized = validateDisplayName('<b>Budi</b> Santoso');
  assert.equal(sanitized.valid, true);
  assert.ok(!sanitized.value.includes('<') && !sanitized.value.includes('>'));
  assert.equal(validateEmail('bukan-email').valid, false);
  assert.equal(validateEmail('Budi@Example.COM').value, 'budi@example.com');
  assert.equal(validatePassphrase('1234567').valid, false);
  assert.equal(validatePassphrase('1234567').reasons[0], 'Password minimal 8 karakter.');
  assert.equal(validatePassphrase('abcdefgh').valid, true);
  assert.equal(validatePassphrase('12345678').valid, true);
  assert.equal(validateProgramChoice('cpns', '').valid, true);
  assert.equal(validateProgramChoice('pppk', 'guru').valid, true);
  assert.equal(validateProgramChoice('school', 'sma-11').valid, true);
  assert.equal(validateProgramChoice('invalid', '').valid, false);

  // Ensure auth-ui.js simplified registration, onboarding welcome, optional verification, and firestore.rules split are in place
  const authUi = fs.readFileSync(path.join(__dirname, '../public/assets/js/auth-ui.js'), 'utf8');
  const akunUi = fs.readFileSync(path.join(__dirname, '../public/assets/js/akun-app.js'), 'utf8');
  const clientCode = fs.readFileSync(path.join(__dirname, '../public/assets/js/firebase-client.js'), 'utf8');

  assert.ok(authUi.includes('id="laRegName"'), 'Name field must be in registration form');
  assert.ok(authUi.includes('id="laRegEmail"'), 'Email field must be in registration form');
  assert.ok(!authUi.includes('id="laRegProgram"'), 'Program selector must stay in onboarding, not registration form');
  assert.ok(authUi.includes('id="laRegPwd"'), 'Password field must be in registration form');
  assert.ok(!authUi.includes('id="laRegPwd2"'), 'Repeat password field must be removed for simple registration');
  assert.ok(authUi.includes('Buat Akun Gratis'));
  assert.ok(authUi.includes('id="laLoginHelpBox"'), 'Login error help box must guide Google/reset users');
  assert.ok(authUi.includes('id="laCopyUidBtn"'), 'Profile must include copyable UID button for owner setup');
  assert.ok(authUi.includes('Selamat datang di LulusAja! Akun kamu berhasil dibuat.'));
  assert.ok(authUi.includes('Apa tujuan belajarmu?'));
  assert.ok(authUi.includes('Verifikasi Email (Opsional)'));
  assert.ok(akunUi.includes('Verifikasi Email (Opsional)'));
  assert.ok(authUi.includes('id="laLoginRemember"'));
  assert.ok(authUi.includes('Ingat Saya'));
  assert.ok(authUi.includes('id="laLinkPwdForm"'));
  assert.ok(authUi.includes('Buka di Jendela Baru'));
  assert.ok(authUi.includes('la-nav-avatar-btn'));
  assert.ok(authUi.includes('Premium Pemilik — Aktif'));
  assert.ok(authUi.includes('Mode Pratinjau Peserta'));
  assert.ok(authUi.includes('recoverUserProfile'));

  // registerWithEmail must NOT automatically call sendEmailVerification
  const regFnMatch = clientCode.match(/async function registerWithEmail[\s\S]*?\n\}/);
  assert.ok(regFnMatch, 'registerWithEmail must exist in firebase-client.js');
  assert.ok(!regFnMatch[0].includes('sendEmailVerification('), 'registerWithEmail must not auto-send verification email');
  assert.ok(clientCode.includes('authActionInFlight'), 'Must guard against onAuthStateChanged race during signup/login');
  assert.ok(!clientCode.includes('if (res.status === 403)'), 'Must not silently swallow 403 errors on /api/auth/session');

  const rulesCode = fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8');
  const lastLoginMatches = rulesCode.match(/'lastLoginAt'/g) || [];
  assert.ok(lastLoginMatches.length >= 2, 'firestore.rules must permit lastLoginAt in schema and update affectedKeys');
  assert.ok(/function isBootstrapOwner\(\)[\s\S]*?isVerified\(\)/.test(rulesCode), 'isBootstrapOwner must require isVerified()');
  assert.ok(/function isAdmin\(\)[\s\S]*?isVerified\(\)/.test(rulesCode), 'isAdmin must require isVerified()');
  assert.ok(/match \/paymentOrders\/\{orderId\}[\s\S]*?allow create:[\s\S]*?isVerified\(\)/.test(rulesCode), 'paymentOrders create must require isVerified()');
  assert.ok(/match \/accountDeletionRequests\/\{requestId\}[\s\S]*?allow create:[\s\S]*?isVerified\(\)/.test(rulesCode), 'accountDeletionRequests create must require isVerified()');
});

test('4. End-to-end API: instant unverified participant access, privileged gates enforced, Owner auto-Premium, Free 10 cap, Premium access', async () => {
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-placeholder', firestoreDatabaseId: '(default)' },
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
    const ownerTok = signTestJwt({ sub: OWNER_UID, email: OWNER_EMAIL, email_verified: true, name: 'Safrizal' });
    const unvOwnerTok = signTestJwt({ sub: OWNER_UID, email: OWNER_EMAIL, email_verified: false, name: 'Safrizal' });
    const freeTok = signTestJwt({ sub: 'uid-free-1', email: 'free@example.com', email_verified: true, name: 'Peserta Gratis' });
    const premTok = signTestJwt({ sub: 'uid-prem-1', email: 'prem@example.com', email_verified: true, name: 'Peserta Premium' });
    const unvTok = signTestJwt({ sub: 'uid-unv-1', email: 'unv@example.com', email_verified: false, name: 'Belum Verif' });
    const expiredTok = signTestJwt({
      sub: 'uid-exp-1',
      email: 'exp@example.com',
      email_verified: true,
      iat: Math.floor(Date.now() / 1000) - 7200,
      exp: Math.floor(Date.now() / 1000) - 3600,
    });

    // Unverified ordinary participant CAN immediately create session & learn
    const unvRes = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${unvTok}` },
    });
    assert.equal(unvRes.status, 200);
    const unvBody = await unvRes.json();
    assert.equal(unvBody.ok, true);
    assert.equal(unvBody.user.emailVerified, false);
    assert.equal(unvBody.user.isOwner, false);
    assert.equal(unvBody.user.isAdmin, false);
    assert.equal(unvBody.isPremium, false);

    assert.equal(
      (await fetch(`${baseUrl}/api/profile/program`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unvTok}` },
        body: JSON.stringify({ program: 'cpns', programCode: '' }),
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/learning/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unvTok}` },
        body: JSON.stringify({ program: 'cpns', questionId: 'q-1', category: 'TWK', isCorrect: true }),
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/sync/bookmarks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unvTok}` },
        body: JSON.stringify({ program: 'cpns', questionId: 'q-1', note: 'Ulangi lagi' }),
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/sync/mistakes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unvTok}` },
        body: JSON.stringify({ program: 'cpns', questionId: 'q-1', category: 'TWK', note: 'Perlu latihan', resolved: false }),
      })).status,
      200
    );
    const unvQ = await (await fetch(`${baseUrl}/api/questions/public?program=cpns`, {
      headers: { Authorization: `Bearer ${unvTok}` },
    })).json();
    assert.equal(unvQ.isPremium, false);
    assert.ok(unvQ.count <= 10);

    // Unverified ordinary participant STILL blocked from admin & deletion requests
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/status`, { headers: { Authorization: `Bearer ${unvTok}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/profile/delete-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unvTok}` },
        body: JSON.stringify({ reason: 'hapus akun' }),
      })).status,
      403
    );

    // Unverified owner email MUST stay ordinary participant (no admin/owner Premium)
    const unvOwnerSess = await (await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${unvOwnerTok}` },
    })).json();
    assert.equal(unvOwnerSess.user.role, 'participant');
    assert.equal(unvOwnerSess.user.isOwner, false);
    assert.equal(unvOwnerSess.user.isAdmin, false);
    assert.equal(unvOwnerSess.isOwnerPremium, false);
    assert.equal(unvOwnerSess.isPremium, false);
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/status`, { headers: { Authorization: `Bearer ${unvOwnerTok}` } })).status,
      403
    );

    // Expired token rejected with TOKEN_EXPIRED
    const expRes = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${expiredTok}` },
    });
    assert.equal(expRes.status, 401);
    assert.equal((await expRes.json()).code, 'TOKEN_EXPIRED');

    // Missing profile signals profileRecoveryNeeded: true (safe recovery without re-registering)
    const firstProf = await (await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${freeTok}` },
    })).json();
    assert.equal(firstProf.ok, true);
    assert.equal(firstProf.profileRecoveryNeeded, true);
    assert.equal(firstProf.isPremium, false);

    // Client tries privilege/subscription escalation via POST /api/profile -> strictly ignored
    const escRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freeTok}` },
      body: JSON.stringify({
        displayName: 'Peserta Jujur',
        role: 'super_admin',
        isOwner: true,
        isAdmin: true,
        isPremium: true,
        isOwnerPremium: true,
        subscription: { plan: 'Premium Pemilik' },
      }),
    });
    assert.equal(escRes.status, 200);
    const afterEsc = await (await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${freeTok}` },
    })).json();
    assert.equal(afterEsc.profileRecoveryNeeded, false);
    assert.equal(afterEsc.profile.role, 'participant');
    assert.equal(afterEsc.profile.isOwner, undefined);
    assert.equal(afterEsc.profile.isPremium, undefined);
    assert.equal(afterEsc.user.isOwner, false);
    assert.equal(afterEsc.isPremium, false);

    // Login updates lastLoginAt safely without losing profile fields
    await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${freeTok}` },
    });
    const storedFree = await repo.get('users', 'uid-free-1');
    assert.ok(storedFree && storedFree.data && storedFree.data.lastLoginAt);
    assert.equal(storedFree.data.displayName, 'Peserta Jujur');

    // Non-owner / non-admin denied admin endpoints
    assert.equal((await fetch(`${baseUrl}/api/admin/status`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/status`, { headers: { Authorization: `Bearer ${freeTok}` } })).status,
      403
    );

    // Free user capped at max 10 unique CPNS questions
    const freeQ = await (await fetch(`${baseUrl}/api/questions/public?program=cpns`, {
      headers: { Authorization: `Bearer ${freeTok}` },
    })).json();
    assert.equal(freeQ.isPremium, false);
    assert.ok(freeQ.count <= 10);

    // Active paid Premium entitlement unlocks full CPNS bank
    await repo.put('entitlements', 'uid-prem-1', {
      plan: 'Premium',
      expiresAt: Date.now() + 86400 * 1000 * 30,
    });
    const premQ = await (await fetch(`${baseUrl}/api/questions/public?program=cpns`, {
      headers: { Authorization: `Bearer ${premTok}` },
    })).json();
    assert.equal(premQ.isPremium, true);
    assert.ok(premQ.count > 10);

    // Verified Owner automatically receives Super Admin + Full Premium ("Premium Pemilik — Aktif")
    // WITHOUT needing any manual entitlements doc in Firestore!
    const ownerSess = await (await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerTok}` },
    })).json();
    assert.equal(ownerSess.ok, true);
    assert.equal(ownerSess.user.role, 'super_admin');
    assert.equal(ownerSess.user.isOwner, true);
    assert.equal(ownerSess.isPremium, true);
    assert.equal(ownerSess.isOwnerPremium, true);
    assert.equal(ownerSess.subscription.label, 'Premium Pemilik — Aktif');
    assert.equal(ownerSess.subscription.paymentRequired, false);

    const ownerProf = await (await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    })).json();
    assert.equal(ownerProf.isPremium, true);
    assert.equal(ownerProf.isOwnerPremium, true);
    assert.equal(ownerProf.subscription.label, 'Premium Pemilik — Aktif');

    const ownerQ = await (await fetch(`${baseUrl}/api/questions/public?program=cpns`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    })).json();
    assert.equal(ownerQ.isPremium, true);
    assert.ok(ownerQ.count > 10);

    const ownerNav = await (await fetch(`${baseUrl}/api/nav-config?program=cpns`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    })).json();
    assert.equal(ownerNav.isOwner, true);
    assert.equal(ownerNav.isOwnerPremium, true);
    assert.equal(ownerNav.subscriptionLabel, 'Premium Pemilik — Aktif');
    assert.ok(ownerNav.desktopGroups[2].items.some((i) => i.label === 'Premium Pemilik — Aktif'));

    const ownerAdmin = await (await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${ownerTok}` },
    })).json();
    assert.equal(ownerAdmin.ok, true);
    assert.equal(ownerAdmin.role, 'super_admin');
    assert.equal(ownerAdmin.ownerUidConfigured, true);
    assert.ok(!JSON.stringify(ownerAdmin).includes(OWNER_UID));
  } finally {
    server.close();
  }
});

test('5. Server without LULUSAJA_OWNER_UID fails closed even for verified owner email', async () => {
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: repo,
    env: {
      NODE_ENV: 'production',
      LULUSAJA_OWNER_EMAIL: OWNER_EMAIL,
      // LULUSAJA_OWNER_UID intentionally omitted!
    },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    const ownerEmailOnlyTok = signTestJwt({ sub: 'some-uid-123', email: OWNER_EMAIL, email_verified: true });
    const sess = await (await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerEmailOnlyTok}` },
    })).json();
    assert.equal(sess.user.isOwner, false);
    assert.equal(sess.user.isAdmin, false);
    assert.equal(sess.user.role, 'participant');
    assert.equal(sess.isOwnerPremium, false);
    assert.equal(sess.isPremium, false);

    const admRes = await fetch(`${baseUrl}/api/admin/status`, {
      headers: { Authorization: `Bearer ${ownerEmailOnlyTok}` },
    });
    assert.equal(admRes.status, 403);
  } finally {
    server.close();
  }
});

test('6. Regression: LulusAja origins pass CSRF check (evil origin still 403) and Firestore timestamp fields stay Date instances', async () => {
  const capturedPuts = [];
  const isoCreated = '2026-12-28T10:00:00.000Z';
  const isoLastLogin = '2026-12-28T12:00:00.000Z';
  const spyRepo = {
    async get(col, id) {
      if (col === 'users' && id === 'uid-ts-1') {
        return {
          id,
          data: {
            uid: id,
            email: 'ts@example.com',
            displayName: 'User TS',
            photoURL: '',
            program: '',
            programCode: '',
            role: 'participant',
            schemaVersion: 2,
            createdAt: isoCreated,
            updatedAt: isoLastLogin,
            lastLoginAt: isoLastLogin,
          },
        };
      }
      return null;
    },
    async put(col, id, data, opts) {
      capturedPuts.push({ col, id, data, opts });
      return { id };
    },
  };
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: spyRepo,
    env: { NODE_ENV: 'test', LULUSAJA_OWNER_UID: OWNER_UID, LULUSAJA_OWNER_EMAIL: OWNER_EMAIL },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    const tok = signTestJwt({ sub: 'uid-ts-1', email: 'ts@example.com', email_verified: false, name: 'User TS' });

    // Known production & dev origins are allowed
    const rProd = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}`, Origin: 'https://lulusaja-appsscript.ai.studio' },
    });
    assert.equal(rProd.status, 200);

    const rDev = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tok}`,
        Origin: 'https://ais-dev-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app',
      },
    });
    assert.equal(rDev.status, 200);

    // Forwarded proto/host match is allowed
    const rFwd = await fetch(`${baseUrl}/api/profile/program`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tok}`,
        'Content-Type': 'application/json',
        Origin: 'https://custom-preview.example.com',
        'X-Forwarded-Proto': 'https',
        'X-Forwarded-Host': 'custom-preview.example.com',
      },
      body: JSON.stringify({ program: 'cpns', programCode: '' }),
    });
    assert.equal(rFwd.status, 200);

    // Update profile also preserves createdAt and lastLoginAt as real Date instances
    const rName = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tok}`,
        'Content-Type': 'application/json',
        Origin: 'https://lulusaja-appsscript.ai.studio',
      },
      body: JSON.stringify({ displayName: 'User TS Baru' }),
    });
    assert.equal(rName.status, 200);

    // Unknown evil cross-site origin is still strictly rejected (403)
    const rEvil = await fetch(`${baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}`, Origin: 'https://evil.example.com' },
    });
    assert.equal(rEvil.status, 403);

    // Every captured users/{uid} write must preserve createdAt and lastLoginAt as Date objects (timestampValue)
    const userPuts = capturedPuts.filter((p) => p.col === 'users');
    assert.ok(userPuts.length >= 3);
    for (const p of userPuts) {
      assert.ok(p.data.createdAt instanceof Date, 'createdAt must be a Date instance for Firestore timestampValue');
      assert.ok(p.data.lastLoginAt instanceof Date, 'lastLoginAt must be a Date instance for Firestore timestampValue');
      assert.equal(p.data.createdAt.toISOString(), isoCreated);
    }
  } finally {
    server.close();
  }
});

test('7. Premium onboarding badges, dashboard quick-start guide, and real QRIS DANA Bisnis payment flow', async () => {
  const qrisWebPath = '/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg';
  const qrisDiskPath = path.join(__dirname, '../public/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg');
  assert.ok(fs.existsSync(qrisDiskPath), 'Real QRIS DANA Bisnis image must exist in public/assets/aistudio');

  const qrisJs = fs.readFileSync(path.join(__dirname, '../public/assets/js/qris-modal.js'), 'utf8');
  const authUi = fs.readFileSync(path.join(__dirname, '../public/assets/js/auth-ui.js'), 'utf8');
  const dashHtml = fs.readFileSync(path.join(__dirname, '../public/dashboard.html'), 'utf8');
  const dashJs = fs.readFileSync(path.join(__dirname, '../public/assets/js/dashboard-app.js'), 'utf8');
  const akunJs = fs.readFileSync(path.join(__dirname, '../public/assets/js/akun-app.js'), 'utf8');

  assert.ok(qrisJs.includes(qrisWebPath), 'qris-modal.js must embed real QRIS image');
  assert.ok(qrisJs.includes('ID1026521503486'), 'qris-modal.js must show merchant NMID');
  assert.ok(qrisJs.includes('safrizal'), 'qris-modal.js must show merchant name safrizal');
  assert.ok(qrisJs.includes('6281265028078'), 'qris-modal.js must link WhatsApp confirmation');

  assert.ok(authUi.includes('la-ob-prem-tag'), 'Onboarding modal must display Premium tags on program cards');
  assert.ok(authUi.includes('laObOpenQrisBtn'), 'Onboarding modal must include direct QRIS upgrade button');
  assert.ok(authUi.includes('LulusAjaQRIS'), 'Onboarding modal must open LulusAjaQRIS modal');

  assert.ok(dashHtml.includes('id="secQuickGuide"'), 'Dashboard must include beginner 3-step guide');
  assert.ok(dashHtml.includes('id="secPremiumShowcase"'), 'Dashboard must include Premium facilities showcase');
  assert.ok(dashHtml.includes('/assets/js/qris-modal.js'), 'Dashboard must load qris-modal.js');
  assert.ok(dashJs.includes('guideStep1') && dashJs.includes('LulusAjaQRIS'), 'dashboard-app.js must sync guide & QRIS CTA');
  assert.ok(akunJs.includes(qrisWebPath) && akunJs.includes('data-la-open-qris'), 'akun-app.js langganan tab must display real QRIS image & trigger');

  // Server endpoint tests: strictly server-priced, never auto-approves Lunas, rejects retired max01
  const repo = new MemoryTestRepository();
  const { app } = createApp({
    projectId: PROJECT_ID,
    databaseId: '(default)',
    firebaseConfig: { projectId: PROJECT_ID, apiKey: 'pub-placeholder', firestoreDatabaseId: '(default)' },
    authVerifier: makeTestVerifier(),
    repository: repo,
    env: { NODE_ENV: 'test', LULUSAJA_OWNER_UID: OWNER_UID, LULUSAJA_OWNER_EMAIL: OWNER_EMAIL },
  });
  const { server, baseUrl } = await startServer(app);
  try {
    // Reject retired max01
    const rMax = await fetch(`${baseUrl}/api/payments/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ program: 'cpns', packId: 'max01' }),
    });
    assert.equal(rMax.status, 400);

    // Guest still receives real merchant QRIS info without writing DB
    const rGuest = await fetch(`${baseUrl}/api/payments/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ program: 'cpns', packId: 'nv01', amount: 1 }),
    });
    assert.equal(rGuest.status, 200);
    const dGuest = await rGuest.json();
    assert.equal(dGuest.pendingOrderCreated, false);
    assert.equal(dGuest.amount, 50000);
    assert.equal(dGuest.merchant.qrisUrl, qrisWebPath);
    assert.equal(dGuest.merchant.nmid, 'ID1026521503486');

    // Unverified user gets QRIS details without bypassing isVerified() paymentOrders rule
    const unvTok = signTestJwt({ sub: 'unv_qris_1', email: 'unvq@example.com', email_verified: false, name: 'Calon Peserta' });
    const rUnv = await fetch(`${baseUrl}/api/payments/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unvTok}` },
      body: JSON.stringify({ program: 'cpns', packId: 'nv01', amount: 500 }),
    });
    assert.equal(rUnv.status, 200);
    const dUnv = await rUnv.json();
    assert.equal(dUnv.pendingOrderCreated, false);
    assert.equal(dUnv.amount, 50000);

    // Verified user creates server-priced pending order (ignores client amount=1 and stays Menunggu)
    const verTok = signTestJwt({ sub: 'ver_qris_1', email: 'verq@example.com', email_verified: true, name: 'Peserta Verified' });
    const rVer = await fetch(`${baseUrl}/api/payments/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${verTok}` },
      body: JSON.stringify({ program: 'cpns', packId: 'nv01', amount: 1 }),
    });
    assert.equal(rVer.status, 201);
    const dVer = await rVer.json();
    assert.equal(dVer.pendingOrderCreated, true);
    assert.equal(dVer.order.amount, 50000);
    assert.equal(dVer.order.status, 'Menunggu');
    assert.equal(dVer.order.merchantId, 'ID1026521503486');
    const savedOrder = await repo.get('paymentOrders', dVer.order.orderId);
    assert.ok(savedOrder);
    assert.equal(savedOrder.data.status, 'Menunggu');
    assert.equal(savedOrder.data.amount, 50000);

    // Submitting proof note keeps order Menunggu (completed: false) — never auto-approves
    const rProof = await fetch(`${baseUrl}/api/payments/orders/${dVer.order.orderId}/submit-proof`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${verTok}` },
      body: JSON.stringify({ proofNote: 'Budi DANA 0812' }),
    });
    assert.equal(rProof.status, 200);
    const dProof = await rProof.json();
    assert.equal(dProof.completed, false);
    assert.equal(dProof.order.status, 'Menunggu');
    assert.equal(dProof.order.proofNote, 'Budi DANA 0812');

    // Status endpoint returns completed: false while Menunggu and 403 for another user
    const rStatusOwner = await fetch(`${baseUrl}/api/payments/orders/${dVer.order.orderId}`, {
      headers: { Authorization: `Bearer ${verTok}` },
    });
    assert.equal(rStatusOwner.status, 200);
    const dStatusOwner = await rStatusOwner.json();
    assert.equal(dStatusOwner.completed, false);
    assert.equal(dStatusOwner.order.status, 'Menunggu');

    const rStatusOther = await fetch(`${baseUrl}/api/payments/orders/${dVer.order.orderId}`, {
      headers: { Authorization: `Bearer ${unvTok}` },
    });
    assert.equal(rStatusOther.status, 403);
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    server.close();
  }
});

