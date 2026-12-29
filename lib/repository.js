'use strict';

// Persistent Firestore v1 REST API Repository (supports Cloud Firestore & Emulator)
// using the caller's verified Firebase ID token (zero IAM/service-account keys required),
// plus a strictly test-scoped MemoryTestRepository.

const crypto = require('crypto');

const SCHEMA_VERSION = 2;

const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
  TRANSACTION: 'transaction',
});

function isValidDocId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val) && Number.isSafeInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const arr = Array.isArray(val.arrayValue.values) ? val.arrayValue.values : [];
    return arr.map(fromFirestoreValue);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

function encodeDocFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function decodeDoc(rawDoc) {
  if (!rawDoc || !rawDoc.name) return null;
  const parts = String(rawDoc.name).split('/');
  const id = parts[parts.length - 1];
  const fields = rawDoc.fields || {};
  const data = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = fromFirestoreValue(v);
  }
  return {
    id,
    data,
    createTime: rawDoc.createTime || null,
    updateTime: rawDoc.updateTime || null,
    rawName: rawDoc.name,
  };
}

function makeRepoError(code, message, operationType, path, status = 500, cause = null) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  err.firestoreErrorInfo = {
    operationType,
    path: String(path || ''),
    code,
  };
  if (cause && cause.message) err.causeMessage = String(cause.message).slice(0, 200);
  return err;
}

class FirestoreRestRepository {
  constructor(options = {}) {
    this.projectId = String(options.projectId || '').trim();
    this.databaseId = String(options.databaseId || '(default)').trim();
    this.emulatorHost = String(options.emulatorHost || '').trim();
    this.fetchFn = options.fetchFn || fetch;
    this.timeoutMs = Number(options.timeoutMs) || 10000;

    if (!this.projectId) {
      throw makeRepoError(
        'CONFIG_MISSING',
        'projectId Firestore diperlukan.',
        OperationType.GET,
        '',
        503
      );
    }

    if (this.emulatorHost) {
      const host = this.emulatorHost.replace(/^https?:\/\//, '').replace(/\/+$/, '');
      this.baseOrigin = `http://${host}`;
      this.mode = 'firestore-emulator';
    } else {
      this.baseOrigin = options.baseOrigin || 'https://firestore.googleapis.com';
      this.mode = 'firestore-rest';
    }

    this.dbRootPath = `projects/${this.projectId}/databases/${this.databaseId}/documents`;
    this.dbRootUrl = `${this.baseOrigin}/v1/${this.dbRootPath}`;
  }

  _docUrl(collection, docId) {
    if (!isValidDocId(collection) || !isValidDocId(docId)) {
      throw makeRepoError(
        'INVALID_PATH',
        'Path koleksi atau dokumen tidak valid.',
        OperationType.GET,
        `${collection}/${docId}`,
        400
      );
    }
    return `${this.dbRootUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`;
  }

  _docName(collection, docId) {
    return `${this.dbRootPath}/${collection}/${docId}`;
  }

  _headers(idToken) {
    const h = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (idToken) h.Authorization = `Bearer ${idToken}`;
    return h;
  }

  async _request(url, options, operationType, path) {
    let res;
    try {
      res = await this.fetchFn(url, {
        ...options,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw makeRepoError(
        'NETWORK_ERROR',
        'Koneksi ke database sedang terganggu. Silakan coba kembali.',
        operationType,
        path,
        503,
        err
      );
    }

    if (res.status === 404 && operationType === OperationType.GET) {
      return { notFound: true, status: 404, body: null };
    }

    let body = null;
    try {
      const text = await res.text();
      body = text ? JSON.parse(text) : null;
    } catch (_) {
      body = null;
    }

    if (!res.ok) {
      const gCode = (body && body.error && body.error.status) || `HTTP_${res.status}`;
      const status = res.status === 401 || res.status === 403 ? res.status : res.status === 409 || res.status === 412 ? 409 : 502;
      const safeMsg =
        status === 403
          ? 'Akses ke data ini ditolak oleh aturan keamanan.'
          : status === 401
          ? 'Sesi autentikasi tidak valid untuk mengakses database.'
          : status === 409
          ? 'Terjadi konflik pembaruan data. Muat ulang dan coba kembali.'
          : 'Operasi database gagal diproses.';
      throw makeRepoError(gCode, safeMsg, operationType, path, status, body && body.error);
    }

    return { notFound: false, status: res.status, body };
  }

  async get(collection, docId, { idToken } = {}) {
    const path = `${collection}/${docId}`;
    const res = await this._request(
      this._docUrl(collection, docId),
      { method: 'GET', headers: this._headers(idToken) },
      OperationType.GET,
      path
    );
    if (res.notFound) return null;
    return decodeDoc(res.body);
  }

  async list(collection, { idToken, ownerId = '', pageSize = 50, pageToken = '' } = {}) {
    if (!isValidDocId(collection)) {
      throw makeRepoError('INVALID_PATH', 'Koleksi tidak valid.', OperationType.LIST, collection, 400);
    }
    const clampedSize = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 200);

    // Owner-scoped list uses structuredQuery so Firestore Rules verify `resource.data.ownerId == request.auth.uid`
    if (ownerId) {
      const url = `${this.dbRootUrl}:runQuery`;
      const query = {
        structuredQuery: {
          from: [{ collectionId: collection }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'ownerId' },
              op: 'EQUAL',
              value: { stringValue: String(ownerId) },
            },
          },
          limit: clampedSize,
        },
      };
      const res = await this._request(
        url,
        { method: 'POST', headers: this._headers(idToken), body: JSON.stringify(query) },
        OperationType.LIST,
        collection
      );
      const rows = Array.isArray(res.body) ? res.body : [];
      const docs = rows.filter((r) => r && r.document).map((r) => decodeDoc(r.document));
      return { docs, nextPageToken: '' };
    }

    const params = new URLSearchParams({ pageSize: String(clampedSize) });
    if (pageToken) params.set('pageToken', String(pageToken));
    const url = `${this.dbRootUrl}/${encodeURIComponent(collection)}?${params.toString()}`;
    const res = await this._request(
      url,
      { method: 'GET', headers: this._headers(idToken) },
      OperationType.LIST,
      collection
    );
    const rawDocs = res.body && Array.isArray(res.body.documents) ? res.body.documents : [];
    return {
      docs: rawDocs.map(decodeDoc),
      nextPageToken: (res.body && res.body.nextPageToken) || '',
    };
  }

  async put(collection, docId, data, { idToken, serverTimestampFields = ['updatedAt'], exists } = {}) {
    const path = `${collection}/${docId}`;
    const docName = this._docName(collection, docId);
    const url = `${this.dbRootUrl}:commit`;

    const fieldTransforms = serverTimestampFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));

    const writeOp = {
      update: {
        name: docName,
        fields: encodeDocFields(data),
      },
    };
    if (fieldTransforms.length) writeOp.updateTransforms = fieldTransforms;
    if (typeof exists === 'boolean') writeOp.currentDocument = { exists };

    const res = await this._request(
      url,
      {
        method: 'POST',
        headers: this._headers(idToken),
        body: JSON.stringify({ writes: [writeOp] }),
      },
      exists === false ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
    return {
      id: docId,
      commitTime: (res.body && res.body.commitTime) || null,
      writeResults: (res.body && res.body.writeResults) || [],
    };
  }

  async delete(collection, docId, { idToken } = {}) {
    const path = `${collection}/${docId}`;
    await this._request(
      this._docUrl(collection, docId),
      { method: 'DELETE', headers: this._headers(idToken) },
      OperationType.DELETE,
      path
    );
    return { deleted: true, id: docId };
  }

  async commitWrites(writes, { idToken } = {}) {
    const url = `${this.dbRootUrl}:commit`;
    const mapped = (writes || []).map((w) => {
      if (w.type === 'delete') {
        return { delete: this._docName(w.collection, w.docId) };
      }
      const op = {
        update: {
          name: this._docName(w.collection, w.docId),
          fields: encodeDocFields(w.data),
        },
      };
      if (Array.isArray(w.serverTimestampFields) && w.serverTimestampFields.length) {
        op.updateTransforms = w.serverTimestampFields.map((fieldPath) => ({
          fieldPath,
          setToServerValue: 'REQUEST_TIME',
        }));
      }
      if (w.currentDocument) op.currentDocument = w.currentDocument;
      return op;
    });
    const res = await this._request(
      url,
      {
        method: 'POST',
        headers: this._headers(idToken),
        body: JSON.stringify({ writes: mapped }),
      },
      OperationType.TRANSACTION,
      'batch'
    );
    return res.body;
  }

  async runTransaction(fn, { idToken } = {}) {
    const beginUrl = `${this.dbRootUrl}:beginTransaction`;
    const beginRes = await this._request(
      beginUrl,
      {
        method: 'POST',
        headers: this._headers(idToken),
        body: JSON.stringify({ options: { readWrite: {} } }),
      },
      OperationType.TRANSACTION,
      'beginTransaction'
    );
    const txId = beginRes.body && beginRes.body.transaction;
    if (!txId) {
      throw makeRepoError('TX_BEGIN_FAILED', 'Gagal memulai transaksi database.', OperationType.TRANSACTION, '', 502);
    }

    const stagedWrites = [];
    const tx = {
      id: txId,
      get: async (collection, docId) => {
        const path = `${collection}/${docId}`;
        const url = `${this._docUrl(collection, docId)}?transaction=${encodeURIComponent(txId)}`;
        const res = await this._request(
          url,
          { method: 'GET', headers: this._headers(idToken) },
          OperationType.GET,
          path
        );
        return res.notFound ? null : decodeDoc(res.body);
      },
      put: (collection, docId, data, opts = {}) => {
        const write = {
          update: {
            name: this._docName(collection, docId),
            fields: encodeDocFields(data),
          },
        };
        if (Array.isArray(opts.serverTimestampFields) && opts.serverTimestampFields.length) {
          write.updateTransforms = opts.serverTimestampFields.map((fieldPath) => ({
            fieldPath,
            setToServerValue: 'REQUEST_TIME',
          }));
        }
        if (opts.currentDocument) write.currentDocument = opts.currentDocument;
        stagedWrites.push(write);
      },
      delete: (collection, docId) => {
        stagedWrites.push({ delete: this._docName(collection, docId) });
      },
    };

    try {
      const result = await fn(tx);
      const commitUrl = `${this.dbRootUrl}:commit`;
      await this._request(
        commitUrl,
        {
          method: 'POST',
          headers: this._headers(idToken),
          body: JSON.stringify({ transaction: txId, writes: stagedWrites }),
        },
        OperationType.TRANSACTION,
        'commit'
      );
      return result;
    } catch (err) {
      // Best-effort rollback
      try {
        await this.fetchFn(`${this.dbRootUrl}:rollback`, {
          method: 'POST',
          headers: this._headers(idToken),
          body: JSON.stringify({ transaction: txId }),
          signal: AbortSignal.timeout(4000),
        });
      } catch (_) {
        // Ignore rollback failure; original error takes priority.
      }
      throw err;
    }
  }
}

// Strictly for unit tests (NODE_ENV === 'test'). Never used as a silent prod fallback.
class MemoryTestRepository {
  constructor() {
    this.mode = 'memory-test';
    this.store = new Map();
  }

  _key(collection, docId) {
    return `${collection}/${docId}`;
  }

  async get(collection, docId) {
    const rec = this.store.get(this._key(collection, docId));
    if (!rec) return null;
    return {
      id: docId,
      data: JSON.parse(JSON.stringify(rec.data)),
      updateTime: rec.updateTime,
    };
  }

  async list(collection, { ownerId = '', pageSize = 50 } = {}) {
    const prefix = `${collection}/`;
    const docs = [];
    for (const [k, rec] of this.store.entries()) {
      if (!k.startsWith(prefix)) continue;
      if (ownerId && rec.data.ownerId !== ownerId) continue;
      docs.push({
        id: k.slice(prefix.length),
        data: JSON.parse(JSON.stringify(rec.data)),
        updateTime: rec.updateTime,
      });
      if (docs.length >= pageSize) break;
    }
    return { docs, nextPageToken: '' };
  }

  async put(collection, docId, data, { exists } = {}) {
    const k = this._key(collection, docId);
    const has = this.store.has(k);
    if (exists === false && has) {
      throw makeRepoError('ALREADY_EXISTS', 'Dokumen sudah ada.', OperationType.CREATE, k, 409);
    }
    if (exists === true && !has) {
      throw makeRepoError('NOT_FOUND', 'Dokumen tidak ditemukan.', OperationType.UPDATE, k, 404);
    }
    const nowIso = new Date().toISOString();
    this.store.set(k, {
      data: { ...JSON.parse(JSON.stringify(data)), updatedAt: nowIso },
      updateTime: nowIso,
    });
    return { id: docId, commitTime: nowIso };
  }

  async delete(collection, docId) {
    this.store.delete(this._key(collection, docId));
    return { deleted: true, id: docId };
  }

  async runTransaction(fn) {
    const snapshot = new Map(this.store);
    const tx = {
      id: crypto.randomUUID(),
      get: (c, d) => this.get(c, d),
      put: (c, d, data, opts = {}) => {
        const k = this._key(c, d);
        if (opts.currentDocument && opts.currentDocument.exists === false && this.store.has(k)) {
          throw makeRepoError('ALREADY_EXISTS', 'Dokumen sudah ada.', OperationType.CREATE, k, 409);
        }
        const nowIso = new Date().toISOString();
        this.store.set(k, {
          data: { ...JSON.parse(JSON.stringify(data)), updatedAt: nowIso },
          updateTime: nowIso,
        });
      },
      delete: (c, d) => {
        this.store.delete(this._key(c, d));
      },
    };
    try {
      return await fn(tx);
    } catch (err) {
      this.store = snapshot;
      throw err;
    }
  }
}

module.exports = {
  SCHEMA_VERSION,
  OperationType,
  isValidDocId,
  toFirestoreValue,
  fromFirestoreValue,
  FirestoreRestRepository,
  MemoryTestRepository,
};
