'use strict';

// Persistent Real Site Visitor Statistics, Subscriber Aggregate Counter & Dynamic Admin Pricing Store.
// Zero fabricated numbers: all counts start honestly at 0 and reflect real persisted events.
// Raw IP addresses are NEVER written to disk — only salted daily SHA-256 visitor hashes.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sanitizePricingOverrides } = require('./pricing');

const DEFAULT_RUNTIME_DIR = path.join(__dirname, '..', 'data', 'runtime');
const WIB_OFFSET_MS = 7 * 3600 * 1000;
const BOT_UA_RE = /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|lighthouse|pingdom|uptime/i;

function getWibDateKey(ms = Date.now()) {
  const d = new Date(ms + WIB_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function atomicWriteJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return raw && typeof raw === 'object' ? raw : fallback;
  } catch (_) {
    return fallback;
  }
}

function countActiveSubscribersFromEntitlements(entitlements, nowMs = Date.now()) {
  if (!Array.isArray(entitlements)) return 0;
  const activeOwners = new Set();
  for (let i = 0; i < entitlements.length; i += 1) {
    const raw = entitlements[i];
    if (!raw || typeof raw !== 'object') continue;
    const ownerKey = String(raw.ownerId || raw.id || `idx_${i}`);
    let isActive = false;

    const map = raw.programs && typeof raw.programs === 'object' ? raw.programs : null;
    if (map) {
      for (const prog of ['cpns', 'pppk', 'school']) {
        const entry = map[prog];
        if (!entry || typeof entry !== 'object') continue;
        const st = String(entry.status || '').toLowerCase();
        const expMs = typeof entry.expiresAt === 'number'
          ? entry.expiresAt
          : entry.expiresAt
            ? Date.parse(entry.expiresAt)
            : 0;
        if ((st === 'active' || st === 'aktif' || st === 'lunas' || st === 'paid') && (!expMs || expMs > nowMs)) {
          isActive = true;
          break;
        }
      }
    }

    if (!isActive && (raw.plan === 'Premium' || raw.plan === 'Max')) {
      const expMs = typeof raw.expiresAt === 'number'
        ? raw.expiresAt
        : raw.expiresAt
          ? Date.parse(raw.expiresAt)
          : 0;
      if (!expMs || expMs > nowMs) {
        isActive = true;
      }
    }

    if (isActive) activeOwners.add(ownerKey);
  }
  return activeOwners.size;
}

function createSiteStatsStore(options = {}) {
  const runtimeDir = options.runtimeDir || DEFAULT_RUNTIME_DIR;
  const filePath = path.join(runtimeDir, 'site-stats.json');
  const salt = String(options.salt || process.env.SITE_STATS_SALT || 'lulusaja-stats-v1');
  const maxHashesPerDay = Number(options.maxHashesPerDay) || 5000;

  function loadState(nowMs = Date.now()) {
    const today = getWibDateKey(nowMs);
    const saved = readJsonSafe(filePath, null);
    if (!saved) {
      return {
        totalVisits: 0,
        uniqueVisitors: 0,
        todayKey: today,
        todayVisits: 0,
        todayHashes: [],
        activeSubscribers: 0,
        subscribersUpdatedAt: null,
        updatedAt: null,
      };
    }
    const todayVisits = saved.todayKey === today ? Math.max(0, Math.trunc(Number(saved.todayVisits) || 0)) : 0;
    const todayHashes = saved.todayKey === today && Array.isArray(saved.todayHashes) ? saved.todayHashes.slice(0, maxHashesPerDay) : [];
    return {
      totalVisits: Math.max(0, Math.trunc(Number(saved.totalVisits) || 0)),
      uniqueVisitors: Math.max(0, Math.trunc(Number(saved.uniqueVisitors) || 0)),
      todayKey: today,
      todayVisits,
      todayHashes,
      activeSubscribers: Math.max(0, Math.trunc(Number(saved.activeSubscribers) || 0)),
      subscribersUpdatedAt: saved.subscribersUpdatedAt || null,
      updatedAt: saved.updatedAt || null,
    };
  }

  function formatPublic(state, subscribersOverride) {
    const subs = Number.isInteger(subscribersOverride) && subscribersOverride >= 0
      ? subscribersOverride
      : state.activeSubscribers;
    return {
      totalVisits: state.totalVisits,
      todayVisits: state.todayVisits,
      uniqueVisitors: state.uniqueVisitors,
      activeSubscribers: subs,
      todayKey: state.todayKey,
      updatedAt: state.updatedAt || state.subscribersUpdatedAt || null,
    };
  }

  function hashVisitor(ip, userAgent, dayKey, visitorId = '') {
    const raw = `${salt}|${dayKey}|${String(visitorId || '').slice(0, 64)}|${String(ip || 'unknown')}|${String(userAgent || '').slice(0, 120)}`;
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 20);
  }

  function isLikelyBot(userAgent) {
    return BOT_UA_RE.test(String(userAgent || ''));
  }

  return {
    filePath,
    getStats(opts = {}) {
      const state = loadState(opts.nowMs);
      return formatPublic(state, opts.activeSubscribers);
    },
    recordVisit(meta = {}) {
      const nowMs = Number.isFinite(meta.nowMs) ? meta.nowMs : Date.now();
      const state = loadState(nowMs);
      const userAgent = String(meta.userAgent || '');
      if (!meta.allowBots && isLikelyBot(userAgent)) {
        return { counted: false, reason: 'bot_filtered', stats: formatPublic(state) };
      }

      const dayHash = hashVisitor(meta.ip, userAgent, state.todayKey, meta.visitorId);
      const alreadySeenToday = state.todayHashes.includes(dayHash);
      if (alreadySeenToday && !meta.forceCount) {
        return { counted: false, reason: 'duplicate_daily', stats: formatPublic(state) };
      }

      state.totalVisits += 1;
      state.todayVisits += 1;
      if (!alreadySeenToday) {
        state.uniqueVisitors += 1;
        if (state.todayHashes.length < maxHashesPerDay) {
          state.todayHashes.push(dayHash);
        }
      }
      state.updatedAt = new Date(nowMs).toISOString();
      atomicWriteJson(filePath, state);
      return { counted: true, isUniqueToday: !alreadySeenToday, stats: formatPublic(state) };
    },
    setActiveSubscribers(count, nowMs = Date.now()) {
      const safeCount = Math.max(0, Math.trunc(Number(count) || 0));
      const state = loadState(nowMs);
      if (state.activeSubscribers !== safeCount || !state.subscribersUpdatedAt) {
        state.activeSubscribers = safeCount;
        state.subscribersUpdatedAt = new Date(nowMs).toISOString();
        atomicWriteJson(filePath, state);
      }
      return formatPublic(state);
    },
  };
}

function createPricingStore(options = {}) {
  const runtimeDir = options.runtimeDir || DEFAULT_RUNTIME_DIR;
  const filePath = path.join(runtimeDir, 'pricing-override.json');

  function loadRaw() {
    const saved = readJsonSafe(filePath, null);
    if (!saved) return { overrides: {}, updatedAt: null, updatedBy: null };
    return {
      overrides: sanitizePricingOverrides(saved.overrides || {}),
      updatedAt: saved.updatedAt || null,
      updatedBy: saved.updatedBy || null,
    };
  }

  return {
    filePath,
    getState() {
      const raw = loadRaw();
      return {
        overrides: raw.overrides,
        isCustomized: Object.keys(raw.overrides).length > 0,
        updatedAt: raw.updatedAt,
        updatedBy: raw.updatedBy,
      };
    },
    getOverrides() {
      return loadRaw().overrides;
    },
    saveOverrides(input, meta = {}) {
      const sanitized = sanitizePricingOverrides(input || {});
      const nowIso = new Date().toISOString();
      const next = {
        overrides: sanitized,
        updatedAt: nowIso,
        updatedBy: String(meta.updatedBy || '').slice(0, 128) || null,
      };
      atomicWriteJson(filePath, next);
      return {
        overrides: next.overrides,
        isCustomized: Object.keys(next.overrides).length > 0,
        updatedAt: next.updatedAt,
        updatedBy: next.updatedBy,
      };
    },
    reset(meta = {}) {
      const nowIso = new Date().toISOString();
      const next = {
        overrides: {},
        updatedAt: nowIso,
        updatedBy: String(meta.updatedBy || '').slice(0, 128) || null,
      };
      atomicWriteJson(filePath, next);
      return {
        overrides: {},
        isCustomized: false,
        updatedAt: nowIso,
        updatedBy: next.updatedBy,
      };
    },
  };
}

function createPresenceTracker(options = {}) {
  const ttlMs = Math.max(15000, Number(options.ttlMs) || 90000);
  const maxEntries = Math.max(100, Number(options.maxEntries) || 10000);
  const active = new Map();

  function prune(nowMs = Date.now()) {
    const cutoff = nowMs - ttlMs;
    for (const [key, seenAt] of active.entries()) {
      if (seenAt < cutoff) active.delete(key);
    }
  }

  function sanitizeKey(raw) {
    return String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }

  return {
    ttlMs,
    touch(visitorId, meta = {}) {
      const nowMs = Number.isFinite(meta.nowMs) ? meta.nowMs : Date.now();
      prune(nowMs);
      const userAgent = String(meta.userAgent || '');
      if (!meta.allowBots && BOT_UA_RE.test(userAgent)) {
        return { active: false, onlineCount: active.size };
      }
      const key = sanitizeKey(visitorId);
      if (!key) {
        return { active: false, onlineCount: active.size };
      }
      if (!active.has(key) && active.size >= maxEntries) {
        const oldestKey = active.keys().next().value;
        if (oldestKey) active.delete(oldestKey);
      }
      active.delete(key);
      active.set(key, nowMs);
      return { active: true, onlineCount: active.size };
    },
    leave(visitorId, nowMs = Date.now()) {
      const key = sanitizeKey(visitorId);
      if (key) active.delete(key);
      prune(nowMs);
      return active.size;
    },
    getOnlineCount(nowMs = Date.now()) {
      prune(nowMs);
      return active.size;
    },
  };
}

module.exports = {
  getWibDateKey,
  countActiveSubscribersFromEntitlements,
  createSiteStatsStore,
  createPricingStore,
  createPresenceTracker,
};
