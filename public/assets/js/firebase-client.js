// LulusAja 2.0 — Firebase Web Modular SDK Client (Phase 01 Full Auth + Profile + Firestore)
// Tokens are held strictly in memory by Firebase Auth and attached as Bearer headers.
// Zero persistent realtime listeners to minimize Firestore read costs.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  GoogleAuthProvider,
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  getRedirectResult,
  linkWithPopup,
  linkWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  reload,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const MIN_PASSPHRASE_LENGTH = 8;
const RESEND_COOLDOWN_MS = 60 * 1000;

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

let appInstance = null;
let authInstance = null;
let dbInstance = null;
let currentUser = null;
let currentSession = null;
let currentProfile = null;
let profileRecoveryNeeded = false;
let authActionInFlight = false;
let lastVerificationSentAt = 0;
let lastResetSentAt = 0;
let readyResolve = null;
const readyPromise = new Promise((resolve) => {
  readyResolve = resolve;
});
const listeners = new Set();

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn({ user: currentUser, session: currentSession, profile: currentProfile });
    } catch (_) {
      // Keep other subscribers notified.
    }
  }
}

function sanitizeName(name) {
  return String(name || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function validatePassphraseClient(password) {
  const pwd = String(password || '');
  if (!pwd) return 'Kata sandi wajib diisi.';
  if (pwd.length > 256) return 'Kata sandi maksimal 256 karakter.';
  if (pwd.length < MIN_PASSPHRASE_LENGTH) {
    return 'Password minimal 8 karakter.';
  }
  return '';
}

function isInIframe() {
  try {
    return window.self !== window.top;
  } catch (_) {
    return true;
  }
}

function logDiagnostic(code, context = '') {
  if (!code) return;
  // Safe diagnostic code only — never log passwords, tokens, or PII.
  console.info('[LulusAja Auth]', context, String(code).slice(0, 64));
}

function mapError(err, mode = 'login') {
  const code = err?.code || '';
  if (code) logDiagnostic(code, mode);
  if (code === 'auth/email-already-in-use') {
    return 'Pendaftaran belum berhasil. Silakan coba masuk atau gunakan pemulihan kata sandi.';
  }
  if (code === 'auth/invalid-email' || code === 'auth/missing-email') {
    return 'Silakan masukkan alamat email yang valid.';
  }
  if (code === 'auth/weak-password') {
    return 'Password minimal 8 karakter.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    if (mode === 'reset') {
      return 'Jika email terdaftar, kami telah mengirimkan tautan pemulihan kata sandi.';
    }
    return 'Email atau kata sandi belum sesuai.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun ini sedang dinonaktifkan. Hubungi dukungan LulusAja untuk informasi lebih lanjut.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba kembali.';
  }
  if (code === 'auth/popup-closed-by-user') return 'Jendela login Google ditutup sebelum selesai.';
  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir browser. Izinkan popup atau buka aplikasi di jendela baru.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Layanan pendaftaran sedang mengalami kendala. Silakan coba kembali beberapa saat lagi.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah. Silakan coba lagi.';
  }
  if (code === 'auth/expired-action-code') {
    return 'Tautan sudah kedaluwarsa. Silakan minta tautan baru.';
  }
  if (code === 'auth/invalid-action-code') {
    return 'Tautan tidak valid atau sudah pernah digunakan.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Demi keamanan, silakan masuk kembali sebelum melakukan perubahan ini.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Layanan pendaftaran sedang mengalami kendala. Silakan coba kembali beberapa saat lagi.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Metode masuk ini tidak didukung di jendela pratinjau. Buka aplikasi di jendela baru untuk melanjutkan.';
  }
  if (code === 'auth/unverified-email') {
    return 'Silakan verifikasi email untuk melanjutkan.';
  }
  if (code === 'auth/missing-password') {
    return 'Kata sandi wajib diisi.';
  }
  if (code === 'auth/internal-error') {
    return 'Terjadi kendala sementara pada layanan autentikasi. Silakan coba kembali beberapa saat lagi.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Email ini sudah terhubung dengan metode masuk lain. Masuk dengan metode awal terlebih dahulu untuk menautkan akun secara aman.';
  }
  if (code === 'auth/credential-already-in-use') {
    return 'Kredensial ini sudah terhubung dengan akun LulusAja lain.';
  }
  return 'Permintaan belum dapat diproses. Silakan coba beberapa saat lagi.';
}

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: authInstance?.currentUser?.uid || null,
      emailVerified: Boolean(authInstance?.currentUser?.emailVerified),
    },
    operationType,
    path,
  };
  console.warn('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

async function testConnection() {
  if (!dbInstance) return { ok: false, reason: 'not-initialized' };
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const msg = String(error?.message || '');
    if (msg.includes('client is offline')) {
      return { ok: false, reason: 'offline' };
    }
    return { ok: false, reason: error?.code || 'error' };
  }
}

async function apiCall(path, method = 'GET', body = null, forceRefresh = false) {
  const token = await getIdToken(forceRefresh);
  const headers = {
    'X-Requested-With': 'LulusAja-Web',
  };
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Permintaan ke server gagal.');
    err.status = res.status;
    err.code = data.code || '';
    throw err;
  }
  return data;
}

async function syncServerSession(user) {
  if (!user) {
    currentSession = null;
    currentProfile = null;
    return null;
  }
  const token = await user.getIdToken();
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Requested-With': 'LulusAja-Web',
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data.error || 'Sesi server gagal diverifikasi.');
    err.status = res.status;
    err.code = data.code || '';
    logDiagnostic(err.code || `http-${res.status}`, 'session');
    throw err;
  }
  let data = await res.json();
  if (
    data &&
    data.ok &&
    (data.ownerClaimEligible || (data.user && data.user.ownerClaimEligible)) &&
    user.emailVerified
  ) {
    try {
      const claimRes = await fetch('/api/admin/claim-owner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Requested-With': 'LulusAja-Web',
        },
        body: JSON.stringify({}),
      });
      if (claimRes.ok) {
        const refreshRes = await fetch('/api/auth/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Requested-With': 'LulusAja-Web',
          },
          body: JSON.stringify({}),
        });
        if (refreshRes.ok) {
          data = await refreshRes.json();
        }
      }
    } catch (_) {
      // Keep verified session intact if claim-owner cannot complete right now.
    }
  }
  const merged = data.user ? Object.assign({}, data.user) : null;
  if (merged) {
    if (merged.isPremium === undefined) merged.isPremium = Boolean(data.isPremium);
    if (merged.isOwnerPremium === undefined) merged.isOwnerPremium = Boolean(data.isOwnerPremium);
    if (merged.ownerClaimEligible === undefined) merged.ownerClaimEligible = Boolean(data.ownerClaimEligible);
    if (merged.ownerVerificationNeeded === undefined) merged.ownerVerificationNeeded = Boolean(data.ownerVerificationNeeded);
  }
  currentSession = merged;
  return currentSession;
}

async function upsertUserProfile(user, fallbackName = '', opts = {}) {
  if (!dbInstance || !user) return null;
  try {
    const ref = doc(dbInstance, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const displayName = sanitizeName(user.displayName || fallbackName) || 'Peserta LulusAja';
      const initialProgram =
        opts.program === 'cpns' || opts.program === 'pppk' || opts.program === 'school'
          ? opts.program
          : '';
      const initial = {
        uid: user.uid,
        email: String(user.email || '').toLowerCase(),
        displayName,
        photoURL: String(user.photoURL || '').slice(0, 500),
        program: initialProgram,
        programCode: initialProgram === 'cpns' ? '' : String(opts.programCode || ''),
        role: 'participant',
        schemaVersion: 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      await setDoc(ref, initial);
      profileRecoveryNeeded = false;
      currentProfile = Object.assign({}, initial, {
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      });
      return currentProfile;
    }
    const existingData = snap.data();
    if (opts.touchLogin) {
      try {
        await updateDoc(ref, { lastLoginAt: serverTimestamp(), updatedAt: serverTimestamp() });
      } catch (_) {
        // Non-fatal metadata update.
      }
    }
    profileRecoveryNeeded = false;
    currentProfile = existingData;
    return currentProfile;
  } catch (err) {
    profileRecoveryNeeded = true;
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    return null;
  }
}

async function recoverUserProfile() {
  if (!authInstance || !authInstance.currentUser) return null;
  let pendingProg = '';
  try {
    const raw = sessionStorage.getItem('la_reg_program');
    if (raw === 'cpns' || raw === 'pppk' || raw === 'school') pendingProg = raw;
  } catch (_) {}
  const profile = await upsertUserProfile(authInstance.currentUser, '', {
    program: pendingProg,
    touchLogin: true,
  });
  if (profile && pendingProg === 'cpns' && !profile.program) {
    try {
      await apiCall('/api/profile/program', 'POST', { program: 'cpns', programCode: '' });
      profile.program = 'cpns';
      profile.programCode = '';
      sessionStorage.removeItem('la_reg_program');
    } catch (_) {}
  }
  notifyListeners();
  return profile;
}

async function getIdToken(forceRefresh = false) {
  if (!authInstance || !authInstance.currentUser) return '';
  try {
    return await authInstance.currentUser.getIdToken(forceRefresh);
  } catch (_) {
    return '';
  }
}

async function registerWithEmail({
  fullName,
  email,
  program = '',
  programCode = '',
  password,
  confirmPassword,
  acceptedTerms = true,
  rememberMe = true,
}) {
  await readyPromise;
  if (!authInstance) throw new Error('Layanan autentikasi belum dikonfigurasi.');
  const cleanName = sanitizeName(fullName);
  if (cleanName.length < 2) throw new Error('Nama lengkap minimal 2 karakter.');
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Silakan masukkan alamat email yang valid.');
  }
  const cleanProg =
    program === 'cpns' || program === 'pppk' || program === 'school' ? program : '';
  const pwdErr = validatePassphraseClient(password);
  if (pwdErr) throw new Error(pwdErr);
  if (confirmPassword !== undefined && password !== confirmPassword) {
    throw new Error('Ulangi kata sandi belum sama.');
  }
  if (!acceptedTerms) {
    throw new Error('Setujui syarat penggunaan dan kebijakan privasi terlebih dahulu.');
  }
  authActionInFlight = true;
  try {
    await applyPersistence(rememberMe);
    const cred = await createUserWithEmailAndPassword(authInstance, cleanEmail, password);
    currentUser = cred.user;
    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch (_) {
      // Non-fatal: profile save still stores displayName.
    }
    try {
      await cred.user.getIdToken(true);
    } catch (_) {}
    if (cleanProg) {
      try {
        sessionStorage.setItem('la_reg_program', cleanProg);
        localStorage.setItem('la_prog', cleanProg);
      } catch (_) {}
    }
    await upsertUserProfile(cred.user, cleanName, {
      program: cleanProg,
      programCode: cleanProg === 'cpns' ? '' : String(programCode || ''),
      touchLogin: true,
    });
    if (profileRecoveryNeeded) {
      // Fallback: ensure profile (& optional selected program) are persisted through backend API.
      try {
        await apiCall('/api/profile', 'POST', { displayName: cleanName });
        if (cleanProg) {
          await apiCall('/api/profile/program', 'POST', {
            program: cleanProg,
            programCode: cleanProg === 'cpns' ? '' : String(programCode || ''),
          });
        }
        profileRecoveryNeeded = false;
      } catch (_) {}
    }
    let session = null;
    try {
      session = await syncServerSession(cred.user);
    } catch (_) {
      session = null;
    }
    notifyListeners();
    return {
      user: cred.user,
      session,
      program: cleanProg,
      needsVerification: false,
      isNewUser: true,
      profileRecoveryNeeded,
    };
  } catch (err) {
    const wrapped = new Error(mapError(err, 'register'));
    wrapped.code = err?.code || '';
    throw wrapped;
  } finally {
    authActionInFlight = false;
  }
}

async function applyPersistence(rememberMe = true) {
  if (!authInstance) return;
  try {
    await setPersistence(
      authInstance,
      rememberMe ? browserLocalPersistence : browserSessionPersistence
    );
  } catch (err) {
    logDiagnostic(err?.code || 'persistence-fallback', 'persistence');
  }
}

async function signInWithEmail({ email, password, rememberMe = true }) {
  await readyPromise;
  if (!authInstance) throw new Error('Layanan autentikasi belum dikonfigurasi.');
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Silakan masukkan alamat email yang valid.');
  }
  if (!password) {
    throw new Error('Email atau kata sandi belum sesuai.');
  }
  authActionInFlight = true;
  try {
    await applyPersistence(rememberMe);
    const cred = await signInWithEmailAndPassword(authInstance, cleanEmail, password);
    currentUser = cred.user;
    await upsertUserProfile(cred.user, '', { touchLogin: true });
    let session = null;
    try {
      session = await syncServerSession(cred.user);
    } catch (_) {
      session = null;
    }
    if (profileRecoveryNeeded || (session && session.profileRecoveryNeeded)) {
      await recoverUserProfile();
    }
    notifyListeners();
    return { user: cred.user, session, needsVerification: false };
  } catch (err) {
    const wrapped = new Error(mapError(err, 'login'));
    wrapped.code = err?.code || '';
    throw wrapped;
  } finally {
    authActionInFlight = false;
  }
}

async function signInWithGoogle({ rememberMe = true } = {}) {
  await readyPromise;
  if (!authInstance) {
    throw new Error('Autentikasi Google Firebase belum dikonfigurasi pada server ini.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  authActionInFlight = true;
  try {
    await applyPersistence(rememberMe);
    const cred = await signInWithPopup(authInstance, provider);
    currentUser = cred.user;
    await upsertUserProfile(cred.user, '', { touchLogin: true });
    let session = null;
    try {
      session = await syncServerSession(cred.user);
    } catch (_) {
      session = null;
    }
    if (profileRecoveryNeeded || (session && session.profileRecoveryNeeded)) {
      await recoverUserProfile();
    }
    notifyListeners();
    return { user: cred.user, session, needsVerification: false };
  } catch (err) {
    const code = err?.code || '';
    const wrapped = new Error(mapError(err, 'login'));
    wrapped.code = code;
    if (
      isInIframe() ||
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      wrapped.openStandalone = true;
    }
    throw wrapped;
  } finally {
    authActionInFlight = false;
  }
}

async function linkGoogleAccount() {
  await readyPromise;
  if (!authInstance || !authInstance.currentUser) {
    throw new Error('Silakan masuk terlebih dahulu sebelum menautkan akun Google.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await linkWithPopup(authInstance.currentUser, provider);
    currentUser = result.user;
    await result.user.getIdToken(true);
    notifyListeners();
    return { linked: true, providers: result.user.providerData.map((p) => p.providerId) };
  } catch (err) {
    throw new Error(mapError(err, 'link'));
  }
}

async function linkEmailPasswordAccount({ password, confirmPassword }) {
  await readyPromise;
  const user = authInstance && authInstance.currentUser;
  if (!user || !user.email) {
    throw new Error('Silakan masuk terlebih dahulu sebelum menautkan kata sandi.');
  }
  if (!user.emailVerified) {
    throw new Error('Silakan verifikasi email untuk melanjutkan.');
  }
  const pwdErr = validatePassphraseClient(password);
  if (pwdErr) throw new Error(pwdErr);
  if (password !== confirmPassword) {
    throw new Error('Konfirmasi kata sandi belum sesuai.');
  }
  try {
    const googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    await reauthenticateWithPopup(user, googleProvider);
    const cred = EmailAuthProvider.credential(user.email, password);
    const result = await linkWithCredential(user, cred);
    currentUser = result.user;
    await result.user.getIdToken(true);
    notifyListeners();
    return { linked: true, providers: result.user.providerData.map((p) => p.providerId) };
  } catch (err) {
    const wrapped = new Error(mapError(err, 'link'));
    wrapped.code = err?.code || '';
    if (isInIframe() || err?.code === 'auth/popup-blocked') {
      wrapped.openStandalone = true;
    }
    throw wrapped;
  }
}

async function resendVerificationEmail() {
  if (!authInstance || !authInstance.currentUser) {
    throw new Error('Silakan masuk terlebih dahulu.');
  }
  const elapsed = Date.now() - lastVerificationSentAt;
  if (elapsed < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
    throw new Error(`Tunggu ${waitSec} detik sebelum mengirim ulang email verifikasi.`);
  }
  try {
    await sendEmailVerification(authInstance.currentUser);
    lastVerificationSentAt = Date.now();
    return { sent: true, cooldownMs: RESEND_COOLDOWN_MS };
  } catch (err) {
    throw new Error(mapError(err, 'verify'));
  }
}

async function refreshVerificationStatus() {
  if (!authInstance || !authInstance.currentUser) {
    return { verified: false };
  }
  await reload(authInstance.currentUser);
  currentUser = authInstance.currentUser;
  if (currentUser.emailVerified) {
    await currentUser.getIdToken(true);
    await upsertUserProfile(currentUser);
    const session = await syncServerSession(currentUser);
    notifyListeners();
    return { verified: true, user: currentUser, session };
  }
  return { verified: false };
}

async function requestPasswordReset(email) {
  await readyPromise;
  if (!authInstance) throw new Error('Layanan autentikasi belum dikonfigurasi.');
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Format alamat email belum valid.');
  }
  const elapsed = Date.now() - lastResetSentAt;
  if (elapsed < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
    throw new Error(`Tunggu ${waitSec} detik sebelum mengirim ulang permintaan pemulihan.`);
  }
  lastResetSentAt = Date.now();
  try {
    await sendPasswordResetEmail(authInstance, cleanEmail);
  } catch (err) {
    const code = err?.code || '';
    if (code === 'auth/too-many-requests' || code === 'auth/network-request-failed') {
      throw new Error(mapError(err, 'reset'));
    }
    // Always show generic confirmation for non-network errors (anti-enumeration).
  }
  return {
    sent: true,
    cooldownMs: RESEND_COOLDOWN_MS,
    message: 'Jika email terdaftar, kami telah mengirimkan tautan pemulihan kata sandi.',
  };
}

async function verifyResetCode(oobCode) {
  await readyPromise;
  if (!authInstance) throw new Error('Layanan autentikasi belum dikonfigurasi.');
  try {
    const email = await verifyPasswordResetCode(authInstance, oobCode);
    return { valid: true, email };
  } catch (err) {
    throw new Error(mapError(err, 'reset'));
  }
}

async function confirmPasswordResetWithCode(oobCode, newPassword, confirmPassword) {
  await readyPromise;
  if (!authInstance) throw new Error('Layanan autentikasi belum dikonfigurasi.');
  const pwdErr = validatePassphraseClient(newPassword);
  if (pwdErr) throw new Error(pwdErr);
  if (newPassword !== confirmPassword) throw new Error('Konfirmasi kata sandi belum sama.');
  try {
    await confirmPasswordReset(authInstance, oobCode, newPassword);
    return { ok: true };
  } catch (err) {
    throw new Error(mapError(err, 'reset'));
  }
}

async function changePassword({ currentPassword, newPassword, confirmPassword }) {
  await readyPromise;
  if (!authInstance || !authInstance.currentUser || !authInstance.currentUser.email) {
    throw new Error('Silakan masuk kembali untuk mengganti kata sandi.');
  }
  const pwdErr = validatePassphraseClient(newPassword);
  if (pwdErr) throw new Error(pwdErr);
  if (newPassword !== confirmPassword) throw new Error('Konfirmasi kata sandi baru belum sama.');
  try {
    const cred = EmailAuthProvider.credential(authInstance.currentUser.email, currentPassword);
    await reauthenticateWithCredential(authInstance.currentUser, cred);
    await updatePassword(authInstance.currentUser, newPassword);
    await authInstance.currentUser.getIdToken(true);
    return { ok: true };
  } catch (err) {
    throw new Error(mapError(err, 'login'));
  }
}

async function getUserProfile() {
  if (!authInstance || !authInstance.currentUser) return null;
  try {
    const data = await apiCall('/api/profile', 'GET');
    currentProfile = data.profile || null;
    if (data.user) currentSession = data.user;
    notifyListeners();
    return data;
  } catch (_) {
    if (dbInstance) {
      try {
        const snap = await getDoc(doc(dbInstance, 'users', authInstance.currentUser.uid));
        if (snap.exists()) {
          currentProfile = snap.data();
          return { ok: true, profile: currentProfile, user: currentSession };
        }
      } catch (e) {
        handleFirestoreError(e, OperationType.GET, `users/${authInstance.currentUser.uid}`);
      }
    }
    return null;
  }
}

async function updateDisplayName(fullName) {
  if (!authInstance || !authInstance.currentUser) {
    throw new Error('Silakan masuk terlebih dahulu.');
  }
  const clean = sanitizeName(fullName);
  if (clean.length < 2) throw new Error('Nama lengkap minimal 2 karakter.');
  await updateProfile(authInstance.currentUser, { displayName: clean });
  await apiCall('/api/profile', 'POST', { displayName: clean });
  if (dbInstance && authInstance.currentUser) {
    try {
      await updateDoc(doc(dbInstance, 'users', authInstance.currentUser.uid), {
        displayName: clean,
        updatedAt: serverTimestamp(),
      });
    } catch (_) {
      // Server write already persisted.
    }
  }
  if (currentProfile) currentProfile.displayName = clean;
  if (currentSession) currentSession.name = clean;
  notifyListeners();
  return { ok: true, displayName: clean };
}

async function saveProgramPreference({ program, programCode = '' }) {
  if (!authInstance || !authInstance.currentUser) {
    throw new Error('Silakan masuk terlebih dahulu.');
  }
  const cleanProg =
    program === 'cpns' || program === 'pppk' || program === 'school' ? program : '';
  const cleanCode = cleanProg === 'cpns' ? '' : String(programCode || '').slice(0, 32);
  let saved = { ok: true, program: cleanProg, programCode: cleanCode };
  try {
    saved = await apiCall('/api/profile/program', 'POST', {
      program: cleanProg,
      programCode: cleanCode,
    });
  } catch (apiErr) {
    if (!dbInstance || !cleanProg) throw apiErr;
    await updateDoc(doc(dbInstance, 'users', authInstance.currentUser.uid), {
      program: cleanProg,
      programCode: cleanCode,
      updatedAt: serverTimestamp(),
    });
  }
  if (currentProfile) {
    currentProfile.program = saved.program;
    currentProfile.programCode = saved.programCode;
  } else {
    currentProfile = { program: saved.program, programCode: saved.programCode };
  }
  notifyListeners();
  return saved;
}

async function requestAccountDeletion({ reason = '', currentPassword = '' }) {
  if (!authInstance || !authInstance.currentUser) {
    throw new Error('Silakan masuk terlebih dahulu.');
  }
  // If password provider is attached and currentPassword supplied, reauthenticate for fresh auth_time.
  if (currentPassword && authInstance.currentUser.email) {
    const cred = EmailAuthProvider.credential(authInstance.currentUser.email, currentPassword);
    await reauthenticateWithCredential(authInstance.currentUser, cred);
    await authInstance.currentUser.getIdToken(true);
  }
  return apiCall('/api/profile/delete-request', 'POST', { reason }, true);
}

async function logOut() {
  if (authInstance) {
    await signOut(authInstance);
  }
  currentUser = null;
  currentSession = null;
  currentProfile = null;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': 'LulusAja-Web' },
    });
  } catch (_) {
    // Ignore offline logout notification error.
  }
  notifyListeners();
}

function getCooldownRemaining(kind = 'verify') {
  const ref = kind === 'reset' ? lastResetSentAt : lastVerificationSentAt;
  const rem = RESEND_COOLDOWN_MS - (Date.now() - ref);
  return rem > 0 ? Math.ceil(rem / 1000) : 0;
}

function onAuthChange(cb) {
  if (typeof cb === 'function') {
    listeners.add(cb);
    cb({ user: currentUser, session: currentSession, profile: currentProfile });
  }
  return () => listeners.delete(cb);
}

async function init() {
  try {
    const res = await fetch('/firebase-applet-config.json', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      readyResolve({ enabled: false, reason: 'config-missing' });
      return;
    }
    const cfg = await res.json();
    if (!cfg || !cfg.projectId || !cfg.apiKey) {
      readyResolve({ enabled: false, reason: 'config-incomplete' });
      return;
    }
    appInstance = initializeApp(cfg);
    authInstance = getAuth(appInstance);
    dbInstance = cfg.firestoreDatabaseId
      ? getFirestore(appInstance, cfg.firestoreDatabaseId)
      : getFirestore(appInstance);

    testConnection();

    // Handle redirect result cleanly if a mobile browser returned from Google redirect.
    getRedirectResult(authInstance)
      .then(async (res) => {
        if (res && res.user) {
          await upsertUserProfile(res.user, '', { touchLogin: true });
          await syncServerSession(res.user);
          notifyListeners();
        }
      })
      .catch((err) => logDiagnostic(err?.code, 'redirect'));

    let firstAuthResolved = false;
    onAuthStateChanged(authInstance, async (user) => {
      currentUser = user || null;
      if (user) {
        if (!authActionInFlight) {
          try {
            await syncServerSession(user);
          } catch (_) {
            currentSession = null;
          }
          try {
            await upsertUserProfile(user);
          } catch (_) {}
        }
      } else {
        currentSession = null;
        currentProfile = null;
      }
      notifyListeners();
      if (!firstAuthResolved) {
        firstAuthResolved = true;
        readyResolve({ enabled: true, projectId: cfg.projectId });
      }
    });
  } catch (err) {
    logDiagnostic(err?.code || 'init-error', 'init');
    readyResolve({ enabled: false, reason: 'init-error' });
  }
}

window.LulusAjaFirebase = {
  ready: readyPromise,
  isEnabled: () => Boolean(authInstance),
  isInIframe,
  getUser: () => currentUser,
  getCurrentUser: () => currentUser,
  getSession: () => currentSession,
  getProfile: () => currentProfile,
  isProfileRecoveryNeeded: () => profileRecoveryNeeded,
  getIdToken,
  getCooldownRemaining,
  mapError,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
  linkGoogleAccount,
  linkEmailPasswordAccount,
  resendVerificationEmail,
  refreshVerificationStatus,
  requestPasswordReset,
  verifyResetCode,
  confirmPasswordResetWithCode,
  changePassword,
  getUserProfile,
  recoverUserProfile,
  updateDisplayName,
  saveProgramPreference,
  requestAccountDeletion,
  logOut,
  signOut: logOut,
  onAuthChange,
  testConnection,
  handleFirestoreError,
  apiCall,
};

init();
