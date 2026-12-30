'use strict';

// Persistent one-time owner UID binding (atomic JSON file + Firestore sync helper).
// Never hardcodes passwords or secrets, never trusts unverified emails,
// and always yields precedence to process.env.LULUSAJA_OWNER_UID / LA_OWNER_UID.

const fs = require('fs');
const path = require('path');
const { DEFAULT_OWNER_EMAIL } = require('./firebase-auth');

const BINDING_FILENAME = 'owner-binding.json';
const VALID_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function getConfiguredOwnerEmail(env = process.env) {
  return normalizeEmail(
    env.LULUSAJA_OWNER_EMAIL || env.LA_OWNER_EMAIL || DEFAULT_OWNER_EMAIL
  );
}

function getConfiguredOwnerUid(env = process.env) {
  return String(env.LULUSAJA_OWNER_UID || env.LA_OWNER_UID || '').trim();
}

function createOwnerBindingStore(options = {}) {
  const runtimeDir = path.resolve(
    options.runtimeDir || path.join(__dirname, '..', 'data', 'runtime')
  );
  const filePath = path.join(runtimeDir, BINDING_FILENAME);

  function ensureDir() {
    if (!fs.existsSync(runtimeDir)) {
      fs.mkdirSync(runtimeDir, { recursive: true });
    }
  }

  function sanitizeBinding(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const uid = String(raw.uid || '').trim();
    const email = normalizeEmail(raw.email);
    if (!uid || !VALID_UID_RE.test(uid) || !email) return null;
    return {
      uid,
      email,
      role: 'super_admin',
      active: true,
      source: raw.source === 'firestore' ? 'firestore' : 'claim',
      boundAt: typeof raw.boundAt === 'string' && raw.boundAt ? raw.boundAt : new Date().toISOString(),
    };
  }

  function getBinding() {
    try {
      if (!fs.existsSync(filePath)) return null;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return sanitizeBinding(parsed);
    } catch (_) {
      return null;
    }
  }

  function saveAtomic(record) {
    ensureDir();
    const tmpPath = path.join(
      runtimeDir,
      `${BINDING_FILENAME}.${process.pid}.${Date.now()}.tmp`
    );
    fs.writeFileSync(tmpPath, JSON.stringify(record, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  }

  function bindOwner({ uid, email, source = 'claim', boundAt = null } = {}) {
    const cleanUid = String(uid || '').trim();
    const cleanEmail = normalizeEmail(email);
    if (!cleanUid || !VALID_UID_RE.test(cleanUid)) {
      return { ok: false, status: 400, error: 'UID akun pemilik tidak valid.' };
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return { ok: false, status: 400, error: 'Email akun pemilik tidak valid.' };
    }

    const existing = getBinding();
    if (existing) {
      if (existing.uid === cleanUid && existing.email === cleanEmail) {
        return { ok: true, binding: existing, alreadyBound: true };
      }
      return {
        ok: false,
        status: 409,
        code: 'OWNER_ALREADY_BOUND',
        error: 'Akun pemilik sudah terikat ke identitas Firebase terverifikasi lain.',
      };
    }

    const record = {
      uid: cleanUid,
      email: cleanEmail,
      role: 'super_admin',
      active: true,
      source: source === 'firestore' ? 'firestore' : 'claim',
      boundAt: typeof boundAt === 'string' && boundAt ? boundAt : new Date().toISOString(),
    };
    saveAtomic(record);
    return { ok: true, binding: record, alreadyBound: false };
  }

  return {
    filePath,
    getBinding,
    bindOwner,
  };
}

/**
 * Returns an env object with effective LULUSAJA_OWNER_UID / LULUSAJA_OWNER_EMAIL.
 * Explicit environment secrets ALWAYS take precedence over persisted claim bindings.
 * When neither env UID nor a verified claim binding exists, returns env unchanged
 * so resolveRole() strictly fails closed.
 */
function getEffectiveOwnerEnv(env = process.env, binding = null) {
  const envUid = getConfiguredOwnerUid(env);
  if (envUid) return env;
  if (!binding || !binding.uid || !binding.email || binding.active === false) {
    return env;
  }
  const configuredEmail = getConfiguredOwnerEmail(env);
  if (normalizeEmail(binding.email) !== configuredEmail) {
    return env;
  }
  return Object.assign({}, env, {
    LULUSAJA_OWNER_UID: binding.uid,
    LULUSAJA_OWNER_EMAIL: configuredEmail,
  });
}

/**
 * Evaluates whether a verified/unverified user matches the configured owner email
 * and returns safe boolean flags (never leaks raw UIDs).
 */
function isEligibleOwnerCandidate(verifiedUser, env = process.env, binding = null) {
  const ownerEmail = getConfiguredOwnerEmail(env);
  const envUid = getConfiguredOwnerUid(env);
  const envConfigured = Boolean(envUid);
  const userEmail = normalizeEmail(verifiedUser && verifiedUser.email);
  const userUid = String((verifiedUser && verifiedUser.uid) || '').trim();
  const emailVerified = Boolean(verifiedUser && verifiedUser.emailVerified);
  const matchesOwnerEmail = Boolean(ownerEmail && userEmail && userEmail === ownerEmail);

  const boundUid = envUid || (binding && binding.active !== false ? String(binding.uid || '').trim() : '');
  const alreadyBoundToSelf = Boolean(
    boundUid && userUid && boundUid === userUid && matchesOwnerEmail && emailVerified
  );
  const alreadyBoundToOther = Boolean(boundUid && userUid && boundUid !== userUid);
  const ownerVerificationNeeded = Boolean(matchesOwnerEmail && !emailVerified && !alreadyBoundToOther);
  const ownerClaimEligible = Boolean(
    matchesOwnerEmail && emailVerified && !envConfigured && !boundUid
  );

  return {
    matchesOwnerEmail,
    emailVerified,
    envConfigured,
    bindingSource: envConfigured ? 'env' : (binding ? 'claim' : 'none'),
    alreadyBoundToSelf,
    alreadyBoundToOther,
    ownerVerificationNeeded,
    ownerClaimEligible,
  };
}

module.exports = {
  BINDING_FILENAME,
  normalizeEmail,
  getConfiguredOwnerEmail,
  getConfiguredOwnerUid,
  createOwnerBindingStore,
  getEffectiveOwnerEnv,
  isEligibleOwnerCandidate,
};
