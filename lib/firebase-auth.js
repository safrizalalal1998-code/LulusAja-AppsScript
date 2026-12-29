'use strict';

// Cryptographic Firebase ID token verification using Node.js built-in crypto
// against Google's public X.509 certificates. Works on Starter Tier and Cloud Run
// without requiring IAM / service-account keys.

const crypto = require('crypto');

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_OWNER_EMAIL = 'safrizalalal1998@gmail.com';
const VALID_ROLES = Object.freeze([
  'super_admin',
  'admin',
  'institution_manager',
  'teacher',
  'participant',
  'student',
]);

function base64UrlDecode(str) {
  const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64');
}

function parseMaxAgeSeconds(cacheControl) {
  const m = /max-age=(\d+)/i.exec(String(cacheControl || ''));
  return m ? Math.min(Math.max(parseInt(m[1], 10), 60), 86400) : 3600;
}

function createAuthError(code, message, status = 401) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

function createFirebaseAuthVerifier(options = {}) {
  const projectId = String(options.projectId || '').trim();
  const nowFn = options.now || (() => Date.now());
  const clockSkewSec = Number.isFinite(options.clockSkewSec) ? options.clockSkewSec : 60;
  const fetchCertsFn =
    options.fetchCerts ||
    (async () => {
      const res = await fetch(GOOGLE_CERTS_URL, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw createAuthError(
          'CERTS_UNAVAILABLE',
          'Gagal mengambil sertifikat verifikasi identitas.',
          503
        );
      }
      const certs = await res.json();
      const maxAge = parseMaxAgeSeconds(res.headers.get('cache-control'));
      return { certs, expiresAtMs: nowFn() + maxAge * 1000 };
    });

  let certCache = null;

  async function getCerts(forceRefresh = false) {
    if (!forceRefresh && certCache && certCache.expiresAtMs > nowFn()) {
      return certCache.certs;
    }
    const fetched = await fetchCertsFn();
    if (!fetched || typeof fetched.certs !== 'object') {
      throw createAuthError('CERTS_INVALID', 'Sertifikat verifikasi tidak valid.', 503);
    }
    certCache = {
      certs: fetched.certs,
      expiresAtMs: Number(fetched.expiresAtMs) || nowFn() + 3600 * 1000,
    };
    return certCache.certs;
  }

  async function verifyIdToken(idToken) {
    if (!projectId) {
      throw createAuthError(
        'FIREBASE_NOT_CONFIGURED',
        'Konfigurasi autentikasi Firebase belum tersedia.',
        503
      );
    }
    if (typeof idToken !== 'string' || !idToken.trim()) {
      throw createAuthError('MISSING_TOKEN', 'Token autentikasi diperlukan.', 401);
    }
    const token = idToken.trim();
    if (token.length > 8192) {
      throw createAuthError('MALFORMED_TOKEN', 'Format token autentikasi tidak valid.', 401);
    }
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw createAuthError('MALFORMED_TOKEN', 'Format token autentikasi tidak valid.', 401);
    }

    let header;
    let payload;
    try {
      header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
      payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
    } catch (_) {
      throw createAuthError('MALFORMED_TOKEN', 'Token autentikasi tidak dapat dibaca.', 401);
    }

    if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      throw createAuthError('INVALID_ALG', 'Algoritma atau ID kunci token tidak sah.', 401);
    }

    let certs = await getCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem || typeof certPem !== 'string') {
      throw createAuthError('UNKNOWN_KID', 'Kunci penandatangan token tidak dikenali.', 401);
    }

    const signedData = `${parts[0]}.${parts[1]}`;
    const signature = base64UrlDecode(parts[2]);
    let sigValid = false;
    try {
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(signedData);
      verifier.end();
      sigValid = verifier.verify(certPem, signature);
    } catch (_) {
      sigValid = false;
    }
    if (!sigValid) {
      throw createAuthError('INVALID_SIGNATURE', 'Tanda tangan token autentikasi tidak valid.', 401);
    }

    const nowSec = Math.floor(nowFn() / 1000);
    const expectedIss = `https://securetoken.google.com/${projectId}`;

    if (!payload || typeof payload !== 'object') {
      throw createAuthError('INVALID_CLAIMS', 'Klaim token autentikasi tidak valid.', 401);
    }
    if (payload.aud !== projectId) {
      throw createAuthError('INVALID_AUD', 'Audiens token tidak cocok dengan proyek ini.', 401);
    }
    if (payload.iss !== expectedIss) {
      throw createAuthError('INVALID_ISS', 'Penerbit token tidak valid.', 401);
    }
    if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
      throw createAuthError('INVALID_SUB', 'Identitas pengguna pada token tidak valid.', 401);
    }
    if (!Number.isFinite(payload.exp) || payload.exp <= nowSec - clockSkewSec) {
      throw createAuthError('TOKEN_EXPIRED', 'Sesi login telah berakhir. Silakan masuk kembali.', 401);
    }
    if (!Number.isFinite(payload.iat) || payload.iat > nowSec + clockSkewSec) {
      throw createAuthError('INVALID_IAT', 'Waktu penerbitan token tidak valid.', 401);
    }
    if (Number.isFinite(payload.auth_time) && payload.auth_time > nowSec + clockSkewSec) {
      throw createAuthError('INVALID_AUTH_TIME', 'Waktu autentikasi token tidak valid.', 401);
    }

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const emailVerified = payload.email_verified === true;

    return {
      uid: payload.sub,
      email,
      emailVerified,
      name: typeof payload.name === 'string' ? payload.name.slice(0, 120) : '',
      picture: typeof payload.picture === 'string' ? payload.picture.slice(0, 500) : '',
      signInProvider:
        payload.firebase && typeof payload.firebase.sign_in_provider === 'string'
          ? payload.firebase.sign_in_provider
          : '',
      exp: payload.exp,
      iat: payload.iat,
      authTime: payload.auth_time || payload.iat,
    };
  }

  return { verifyIdToken, projectId };
}

function extractBearerToken(req) {
  const authHeader = (req && req.headers && req.headers.authorization) || '';
  if (typeof authHeader !== 'string' || !authHeader) return '';
  const m = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return m ? m[1].trim() : '';
}

function resolveRole(verifiedUser, env = process.env, adminRecords = {}) {
  if (!verifiedUser || !verifiedUser.uid || !verifiedUser.emailVerified) {
    return { role: 'participant', isOwner: false, isAdmin: false };
  }

  const configuredOwnerUid = String(env.LULUSAJA_OWNER_UID || env.LA_OWNER_UID || '').trim();
  const configuredOwnerEmail = String(
    env.LULUSAJA_OWNER_EMAIL || env.LA_OWNER_EMAIL || DEFAULT_OWNER_EMAIL
  )
    .trim()
    .toLowerCase();

  const matchesUid = configuredOwnerUid && verifiedUser.uid === configuredOwnerUid;
  const matchesEmail =
    configuredOwnerEmail && verifiedUser.email && verifiedUser.email === configuredOwnerEmail;

  // Never auto-promote the first registered user and never escalate based on email string alone.
  // Fail closed when LULUSAJA_OWNER_UID is not configured: require valid verified token +
  // exact UID match + matching configured owner email.
  const isOwner = Boolean(configuredOwnerUid && matchesUid && matchesEmail);
  if (isOwner) {
    return { role: 'super_admin', isOwner: true, isAdmin: true };
  }

  const entry = adminRecords && adminRecords[verifiedUser.uid];
  if (entry && entry.active === true && VALID_ROLES.includes(entry.role)) {
    const isAdmin = entry.role === 'admin' || entry.role === 'super_admin';
    return { role: entry.role, isOwner: false, isAdmin };
  }

  return { role: 'participant', isOwner: false, isAdmin: false };
}

function buildOwnerSubscription(user) {
  if (!user || (!user.isOwner && user.role !== 'super_admin')) return null;
  return {
    plan: 'Premium Pemilik',
    status: 'Aktif',
    label: 'Premium Pemilik — Aktif',
    isOwnerPremium: true,
    paymentRequired: false,
    expiresAt: null,
  };
}

module.exports = {
  GOOGLE_CERTS_URL,
  DEFAULT_OWNER_EMAIL,
  VALID_ROLES,
  createFirebaseAuthVerifier,
  extractBearerToken,
  resolveRole,
  buildOwnerSubscription,
};
