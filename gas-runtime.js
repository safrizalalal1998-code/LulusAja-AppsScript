'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT_DIR = __dirname;

function colLettersToIndex(letters) {
  let n = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    n = n * 26 + (upper.charCodeAt(i) - 64);
  }
  return n;
}

function parseA1Range(a1) {
  const parts = String(a1).split(':');
  const parseCell = (ref) => {
    const m = /^([A-Za-z]+)(\d+)$/.exec(ref.trim());
    if (!m) throw new Error('Invalid A1 notation: ' + ref);
    return { col: colLettersToIndex(m[1]), row: parseInt(m[2], 10) };
  };
  const start = parseCell(parts[0]);
  const end = parts[1] ? parseCell(parts[1]) : start;
  return {
    row: start.row,
    col: start.col,
    numRows: end.row - start.row + 1,
    numCols: end.col - start.col + 1,
  };
}

function cloneCellValue(v) {
  if (v instanceof Date) return new Date(v.getTime());
  return v;
}

class InMemoryRange {
  constructor(sheet, row, col, numRows, numCols) {
    this._sheet = sheet;
    this._row = row;
    this._col = col;
    this._numRows = numRows;
    this._numCols = numCols;
  }

  getValues() {
    const out = [];
    for (let r = 0; r < this._numRows; r++) {
      const rowData = this._sheet._rows[this._row - 1 + r] || [];
      const rowOut = [];
      for (let c = 0; c < this._numCols; c++) {
        const val = rowData[this._col - 1 + c];
        rowOut.push(val === undefined ? '' : cloneCellValue(val));
      }
      out.push(rowOut);
    }
    return out;
  }

  setValues(values) {
    if (!Array.isArray(values)) throw new Error('values must be a 2D array');
    for (let r = 0; r < values.length; r++) {
      const targetRowIdx = this._row - 1 + r;
      while (this._sheet._rows.length <= targetRowIdx) {
        this._sheet._rows.push([]);
      }
      const srcRow = values[r];
      const dstRow = this._sheet._rows[targetRowIdx];
      for (let c = 0; c < srcRow.length; c++) {
        const targetColIdx = this._col - 1 + c;
        dstRow[targetColIdx] = cloneCellValue(srcRow[c]);
      }
    }
    const requiredRows = this._row - 1 + values.length;
    if (requiredRows > this._sheet._maxRows) {
      this._sheet._maxRows = requiredRows;
    }
    return this;
  }

  getFormulas() {
    const out = [];
    for (let r = 0; r < this._numRows; r++) {
      const rowData = this._sheet._rows[this._row - 1 + r] || [];
      const rowOut = [];
      for (let c = 0; c < this._numCols; c++) {
        const val = rowData[this._col - 1 + c];
        rowOut.push(typeof val === 'string' && val.startsWith('=') ? val : '');
      }
      out.push(rowOut);
    }
    return out;
  }

  setBackground() { return this; }
  setFontColor() { return this; }
  setFontWeight() { return this; }
  setHorizontalAlignment() { return this; }
}

class InMemorySheet {
  constructor(name) {
    this._name = name;
    this._rows = [];
    this._maxRows = 1000;
    this._frozenRows = 0;
  }

  getName() { return this._name; }
  setName(name) { this._name = name; return this; }
  getLastRow() { return this._rows.length; }
  getMaxRows() { return this._maxRows; }

  insertRowsAfter(afterPosition, howMany) {
    this._maxRows += Math.max(0, Number(howMany) || 0);
    return this;
  }

  appendRow(values) {
    this._rows.push(values.map(cloneCellValue));
    if (this._rows.length > this._maxRows) {
      this._maxRows = this._rows.length;
    }
    return this;
  }

  getRange(rowOrA1, col, numRows = 1, numCols = 1) {
    if (typeof rowOrA1 === 'string') {
      const parsed = parseA1Range(rowOrA1);
      return new InMemoryRange(this, parsed.row, parsed.col, parsed.numRows, parsed.numCols);
    }
    return new InMemoryRange(this, rowOrA1, col, numRows, numCols);
  }

  getDataRange() {
    const numRows = Math.max(1, this._rows.length);
    let numCols = 1;
    for (const r of this._rows) {
      if (r.length > numCols) numCols = r.length;
    }
    return new InMemoryRange(this, 1, 1, numRows, numCols);
  }

  setFrozenRows(n) { this._frozenRows = n; return this; }
  setRowHeight() { return this; }
  setColumnWidth() { return this; }
  setColumnWidths() { return this; }
  setTabColor() { return this; }
}

class InMemorySpreadsheet {
  constructor(id, name) {
    this._id = id;
    this._name = name;
    this._timeZone = 'Asia/Jakarta';
    this._sheets = [new InMemorySheet('Sheet1')];
  }

  getId() { return this._id; }
  getName() { return this._name; }
  getUrl() { return ''; }
  getSheets() { return this._sheets.slice(); }
  getSheetByName(name) { return this._sheets.find((s) => s._name === name) || null; }

  insertSheet(name) {
    const existing = this.getSheetByName(name);
    if (existing) throw new Error('Sheet already exists: ' + name);
    const sh = new InMemorySheet(name);
    this._sheets.push(sh);
    return sh;
  }

  setSpreadsheetTimeZone(tz) { this._timeZone = tz; return this; }
}

function formatDateWithTz(date, timeZone, pattern) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone || 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return pattern
    .replace(/'([^']*)'/g, '$1')
    .replace(/yyyy/g, map.year)
    .replace(/MM/g, map.month)
    .replace(/dd/g, map.day)
    .replace(/HH/g, hour)
    .replace(/mm/g, map.minute)
    .replace(/ss/g, map.second);
}

function createHtmlOutputWrapper(html) {
  let content = html;
  let title = 'LulusAja';
  const api = {
    getContent() { return content; },
    setTitle(t) { title = t; return api; },
    getTitle() { return title; },
    addMetaTag() { return api; },
    setXFrameOptionsMode() { return api; },
  };
  return api;
}

function createGasRuntime() {
  const spreadsheets = new Map();
  const scriptProps = new Map();
  const cacheMap = new Map();
  let lockHeld = false;
  let activeEmail = '';
  let verifiedIdentity = null;

  const envKeys = [
    'LA_GOOGLE_CLIENT_ID',
    'LA_GOOGLE_CLIENT_SECRET',
    'LA_GOOGLE_REDIRECT',
    'LA_DANA_MODE',
    'LA_DANA_LIVE_MERCHANT_ID',
    'LA_DANA_LIVE_STORE_ID',
    'LA_DANA_LIVE_CHANNEL_ID',
    'LA_DANA_LIVE_CLIENT_ID',
    'LA_DANA_LIVE_PRIVATE_KEY',
    'LA_DANA_SANDBOX_MERCHANT_ID',
    'LA_DANA_SANDBOX_STORE_ID',
    'LA_DANA_SANDBOX_CHANNEL_ID',
    'LA_DANA_SANDBOX_CLIENT_ID',
    'LA_DANA_SANDBOX_PRIVATE_KEY',
  ];
  for (const key of envKeys) {
    if (process.env[key]) scriptProps.set(key, process.env[key]);
  }

  const SpreadsheetApp = {
    create(name) {
      const id = 'mem-db-' + crypto.randomUUID();
      const ss = new InMemorySpreadsheet(id, name);
      spreadsheets.set(id, ss);
      return ss;
    },
    openById(id) {
      const ss = spreadsheets.get(id);
      if (!ss) throw new Error('Spreadsheet not found for ID: ' + id);
      return ss;
    },
    flush() {},
  };

  const PropertiesService = {
    getScriptProperties() {
      return {
        getProperty(key) {
          return scriptProps.has(key) ? scriptProps.get(key) : null;
        },
        setProperty(key, value) {
          scriptProps.set(key, String(value));
        },
        deleteProperty(key) {
          scriptProps.delete(key);
        },
        getProperties() {
          return Object.fromEntries(scriptProps.entries());
        },
      };
    },
  };

  const CacheService = {
    getScriptCache() {
      return {
        get(key) {
          const entry = cacheMap.get(key);
          if (!entry) return null;
          if (Date.now() > entry.exp) {
            cacheMap.delete(key);
            return null;
          }
          return entry.val;
        },
        put(key, value, expirationInSeconds = 600) {
          cacheMap.set(key, {
            val: String(value),
            exp: Date.now() + Number(expirationInSeconds) * 1000,
          });
        },
        remove(key) {
          cacheMap.delete(key);
        },
      };
    },
  };

  const LockService = {
    getScriptLock() {
      return {
        waitLock() {
          lockHeld = true;
          return true;
        },
        tryLock() {
          lockHeld = true;
          return true;
        },
        hasLock() {
          return lockHeld;
        },
        releaseLock() {
          lockHeld = false;
        },
      };
    },
  };

  const Utilities = {
    Charset: { UTF_8: 'utf8' },
    DigestAlgorithm: { SHA_256: 'sha256' },
    getUuid() { return crypto.randomUUID(); },
    formatDate(date, tz, pattern) {
      return formatDateWithTz(date, tz, pattern);
    },
    computeDigest(alg, value) {
      const hashAlg = alg === 'sha256' ? 'sha256' : 'sha256';
      const buf = Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'utf8');
      return Array.from(crypto.createHash(hashAlg).update(buf).digest());
    },
    base64Encode(data) {
      if (Array.isArray(data)) {
        return Buffer.from(Uint8Array.from(data.map((b) => (b < 0 ? b + 256 : b)))).toString('base64');
      }
      return Buffer.from(String(data), 'utf8').toString('base64');
    },
    base64EncodeWebSafe(data) {
      return Utilities.base64Encode(data).replace(/\+/g, '-').replace(/\//g, '_');
    },
    computeRsaSha256Signature(value, key) {
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(String(value));
      signer.end();
      return Array.from(signer.sign(key));
    },
  };

  const Session = {
    getActiveUser() {
      return {
        getEmail() {
          if (verifiedIdentity && verifiedIdentity.emailVerified && verifiedIdentity.email) {
            return verifiedIdentity.email;
          }
          return activeEmail;
        },
      };
    },
  };

  const HtmlService = {
    createHtmlOutputFromFile(filename) {
      const filePath = path.join(ROOT_DIR, filename.endsWith('.html') ? filename : filename + '.html');
      const raw = fs.readFileSync(filePath, 'utf8');
      return createHtmlOutputWrapper(raw);
    },
    createTemplateFromFile(filename) {
      const filePath = path.join(ROOT_DIR, filename.endsWith('.html') ? filename : filename + '.html');
      const raw = fs.readFileSync(filePath, 'utf8');
      const tpl = {
        evaluate() {
          const rendered = raw.replace(/<\?!=?\s*include_\(['"]([^'"]+)['"]\);\s*\?>/g, (_, name) => {
            return context.include_(name);
          });
          return createHtmlOutputWrapper(rendered);
        },
      };
      return tpl;
    },
  };

  const UrlFetchApp = {
    fetch() {
      throw new Error('Synchronous UrlFetchApp is unavailable in Node.js; use async Express handlers.');
    },
  };

  const context = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Map,
    Set,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    SpreadsheetApp,
    PropertiesService,
    CacheService,
    LockService,
    Utilities,
    Session,
    HtmlService,
    UrlFetchApp,
  };

  vm.createContext(context);

  const gsFiles = ['Config.gs.gs', 'Database.gs', 'Kode.gs', 'Pratinjau.gs'];
  for (const file of gsFiles) {
    const filePath = path.join(ROOT_DIR, file);
    if (fs.existsSync(filePath)) {
      const code = fs.readFileSync(filePath, 'utf8');
      vm.runInContext(code, context, { filename: file });
    }
  }

  // Bootstrap the in-memory Portal spreadsheet so ?preview=peserta works immediately.
  const storeKey = context.laStoreKey_();
  if (!scriptProps.get(storeKey)) {
    const db = context.laNewStore_('LulusAja 2.0 • Produksi');
    scriptProps.set(storeKey, db.getId());
  }

  return {
    context,
    cache: CacheService.getScriptCache(),
    props: PropertiesService.getScriptProperties(),
    setActiveEmail(email) {
      activeEmail = String(email || '').trim().toLowerCase();
      verifiedIdentity = null;
    },
    setVerifiedIdentity(identity) {
      if (identity && identity.emailVerified && identity.email && identity.uid) {
        verifiedIdentity = {
          uid: String(identity.uid),
          email: String(identity.email).trim().toLowerCase(),
          emailVerified: true,
          role: String(identity.role || 'participant'),
          isOwner: Boolean(identity.isOwner),
          isAdmin: Boolean(identity.isAdmin),
        };
        activeEmail = verifiedIdentity.email;
      } else {
        verifiedIdentity = null;
        activeEmail = '';
      }
    },
    getVerifiedIdentity() {
      return verifiedIdentity ? Object.assign({}, verifiedIdentity) : null;
    },
    clearIdentity() {
      verifiedIdentity = null;
      activeEmail = '';
    },
    getStage() {
      return vm.runInContext('LA2_STAGE_', context);
    },
  };
}

module.exports = { createGasRuntime };
