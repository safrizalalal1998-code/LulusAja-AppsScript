// LulusAja CAT 3.0 — Two-Layer Session Persistence, Offline Queue, Concurrency & Multi-Tab Lock
// Strictly isolates state by `${userScope}:${program}:${sessionId}`.
// NEVER stores passwords, auth tokens, or protected exam answer keys/explanations.
(function () {
  'use strict';

  const DB_NAME = 'lulusaja_cat3';
  const DB_VERSION = 1;
  const STORE_SESSIONS = 'sessions';
  const STORE_QUEUE = 'sync_queue';
  const LOCK_PREFIX = 'la_cat3_lock:';
  const LOCAL_PREFIX = 'la_cat3_sess:';
  const LOCK_TTL_MS = 12000;
  const TAB_ID = 'tab_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);

  let dbPromise = null;
  let bc = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        if (!window.indexedDB) return resolve(null);
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
            db.createObjectStore(STORE_SESSIONS, { keyPath: 'storageKey' });
          }
          if (!db.objectStoreNames.contains(STORE_QUEUE)) {
            db.createObjectStore(STORE_QUEUE, { keyPath: 'clientOpId' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function makeOpId(prefix = 'op') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function getUserScope() {
    try {
      const fb = window.LulusAjaFirebase;
      const u = fb && typeof fb.getCurrentUser === 'function' ? fb.getCurrentUser() : null;
      if (u && u.uid) return 'uid_' + String(u.uid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    } catch (_) {}
    try {
      const cid = localStorage.getItem('la_client_id');
      if (cid && /^[a-zA-Z0-9_-]{8,64}$/.test(cid)) return 'cli_' + cid;
    } catch (_) {}
    return 'guest_anon';
  }

  function buildKey(userScope, program, sessionId) {
    const scope = String(userScope || getUserScope()).replace(/[^a-zA-Z0-9_-]/g, '');
    const prog = String(program || 'cpns').replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase();
    const sid = String(sessionId || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
    return `${scope}:${prog}:${sid}`;
  }

  // Strip any sensitive/forbidden fields before saving locally
  function sanitizeSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return null;
    const clean = {
      sessionId: String(snap.sessionId || snap.id || ''),
      ownerScope: String(snap.ownerScope || ''),
      program: String(snap.program || 'cpns'),
      type: snap.type === 'exam' ? 'exam' : 'practice',
      mode: String(snap.mode || 'latihan'),
      packageId: String(snap.packageId || ''),
      packageVersion: String(snap.packageVersion || 'v1'),
      title: String(snap.title || ''),
      questionIds: Array.isArray(snap.questionIds) ? snap.questionIds.slice() : [],
      questionVersions: snap.questionVersions && typeof snap.questionVersions === 'object' ? { ...snap.questionVersions } : {},
      optionOrders: snap.optionOrders && typeof snap.optionOrders === 'object' ? { ...snap.optionOrders } : {},
      order: Array.isArray(snap.order) ? snap.order.slice() : undefined,
      answers: snap.answers && typeof snap.answers === 'object' ? JSON.parse(JSON.stringify(snap.answers)) : {},
      clearedIds: Array.isArray(snap.clearedIds) ? snap.clearedIds.slice() : [],
      flaggedIds: Array.isArray(snap.flaggedIds) ? snap.flaggedIds.slice() : [],
      currentIndex: Math.max(0, Number(snap.currentIndex) || 0),
      startedAt: snap.startedAt || new Date().toISOString(),
      deadlineAt: snap.deadlineAt || null,
      revision: Math.max(1, Number(snap.revision) || 1),
      completed: Boolean(snap.completed),
      retry: Boolean(snap.retry),
      originalScore: Number.isInteger(snap.originalScore) ? snap.originalScore : null,
      firstChecked: snap.firstChecked && typeof snap.firstChecked === 'object' ? JSON.parse(JSON.stringify(snap.firstChecked)) : {},
      savedAt: new Date().toISOString(),
    };
    // NEVER store answer keys or explanations inside active exam snapshots
    if (clean.type === 'exam') {
      delete clean.firstChecked;
    }
    return clean;
  }

  async function saveLocal(storageKey, snapshot) {
    const clean = sanitizeSnapshot(snapshot);
    if (!clean) return false;
    const record = { storageKey, ...clean };
    let localOk = false;
    try {
      localStorage.setItem(LOCAL_PREFIX + storageKey, JSON.stringify(record));
      localOk = true;
    } catch (_) {}
    try {
      const db = await openDb();
      if (db) {
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_SESSIONS, 'readwrite');
          tx.objectStore(STORE_SESSIONS).put(record);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
        localOk = true;
      }
    } catch (_) {}
    return localOk;
  }

  async function loadLocal(storageKey) {
    try {
      const raw = localStorage.getItem(LOCAL_PREFIX + storageKey);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    try {
      const db = await openDb();
      if (db) {
        return await new Promise((resolve) => {
          const tx = db.transaction(STORE_SESSIONS, 'readonly');
          const req = tx.objectStore(STORE_SESSIONS).get(storageKey);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
      }
    } catch (_) {}
    return null;
  }

  async function clearLocal(storageKey) {
    try { localStorage.removeItem(LOCAL_PREFIX + storageKey); } catch (_) {}
    try {
      const db = await openDb();
      if (db) {
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_SESSIONS, 'readwrite');
          tx.objectStore(STORE_SESSIONS).delete(storageKey);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      }
    } catch (_) {}
  }

  // Offline Queue helpers (persisted to localStorage + IndexedDB)
  function readQueueLs(storageKey) {
    try {
      const raw = localStorage.getItem(LOCAL_PREFIX + 'q:' + storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch (_) { return []; }
  }

  function writeQueueLs(storageKey, list) {
    try {
      if (!list.length) localStorage.removeItem(LOCAL_PREFIX + 'q:' + storageKey);
      else localStorage.setItem(LOCAL_PREFIX + 'q:' + storageKey, JSON.stringify(list.slice(-150)));
    } catch (_) {}
  }

  async function enqueueOp(storageKey, op) {
    const item = {
      storageKey,
      clientOpId: op.clientOpId || makeOpId('sync'),
      clientUpdatedAt: new Date().toISOString(),
      ...op,
    };
    const list = readQueueLs(storageKey);
    list.push(item);
    writeQueueLs(storageKey, list);
    try {
      const db = await openDb();
      if (db) {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).put(item);
      }
    } catch (_) {}
    return item;
  }

  function getQueuedOps(storageKey) {
    return readQueueLs(storageKey);
  }

  async function clearQueuedOps(storageKey, opIds = null) {
    const cur = readQueueLs(storageKey);
    const idSet = Array.isArray(opIds) ? new Set(opIds) : null;
    const next = idSet ? cur.filter((x) => !idSet.has(x.clientOpId)) : [];
    writeQueueLs(storageKey, next);
    try {
      const db = await openDb();
      if (db) {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        const store = tx.objectStore(STORE_QUEUE);
        const toDel = idSet ? Array.from(idSet) : cur.map((x) => x.clientOpId);
        toDel.forEach((id) => store.delete(id));
      }
    } catch (_) {}
  }

  // Multi-tab Lock & Heartbeat (CAT 01)
  function getChannel() {
    if (bc) return bc;
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('la_cat3_lock');
      }
    } catch (_) {}
    return bc;
  }

  function readLock(lockKey) {
    try {
      const raw = localStorage.getItem(LOCK_PREFIX + lockKey);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function writeLock(lockKey, force = false) {
    const now = Date.now();
    const cur = readLock(lockKey);
    if (!force && cur && cur.tabId !== TAB_ID && now - Number(cur.ts || 0) < LOCK_TTL_MS) {
      return { acquired: false, conflict: true, holder: cur };
    }
    const next = { tabId: TAB_ID, ts: now };
    try { localStorage.setItem(LOCK_PREFIX + lockKey, JSON.stringify(next)); } catch (_) {}
    const ch = getChannel();
    if (ch) {
      try { ch.postMessage({ type: 'lock', lockKey, tabId: TAB_ID, ts: now }); } catch (_) {}
    }
    return { acquired: true, conflict: false, holder: next };
  }

  function releaseLock(lockKey) {
    const cur = readLock(lockKey);
    if (cur && cur.tabId === TAB_ID) {
      try { localStorage.removeItem(LOCK_PREFIX + lockKey); } catch (_) {}
    }
  }

  function createLockManager(lockKey, onConflict) {
    let hbTimer = null;
    const ch = getChannel();
    const onMsg = (ev) => {
      const d = ev && ev.data;
      if (d && d.type === 'lock' && d.lockKey === lockKey && d.tabId !== TAB_ID) {
        if (typeof onConflict === 'function') onConflict(d);
      }
    };
    if (ch) ch.addEventListener('message', onMsg);

    const status = writeLock(lockKey, false);
    if (status.conflict && typeof onConflict === 'function') onConflict(status.holder);

    hbTimer = setInterval(() => {
      const cur = readLock(lockKey);
      if (!cur || cur.tabId === TAB_ID || Date.now() - Number(cur.ts || 0) >= LOCK_TTL_MS) {
        writeLock(lockKey, true);
      }
    }, 4000);

    const onUnload = () => releaseLock(lockKey);
    window.addEventListener('beforeunload', onUnload);

    return {
      isConflict: () => Boolean(status.conflict),
      takeover: () => writeLock(lockKey, true),
      destroy: () => {
        if (hbTimer) clearInterval(hbTimer);
        if (ch) ch.removeEventListener('message', onMsg);
        window.removeEventListener('beforeunload', onUnload);
        releaseLock(lockKey);
      },
    };
  }

  window.LulusAjaCatStorage = {
    TAB_ID,
    makeOpId,
    getUserScope,
    buildKey,
    sanitizeSnapshot,
    saveLocal,
    loadLocal,
    clearLocal,
    enqueueOp,
    getQueuedOps,
    clearQueuedOps,
    createLockManager,
  };
})();
