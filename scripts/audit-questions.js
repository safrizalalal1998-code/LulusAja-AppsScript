'use strict';

// Programmatic quality audit of the embedded question bank in Pratinjau.gs.
// Read-only: does not alter any question text, weights, or keys.

const { createGasRuntime } = require('../gas-runtime');

function auditQuestionBank() {
  const gas = createGasRuntime();
  const seed = gas.context.laSeed_();
  const skd = gas.context.laSkd_();
  const diag = gas.context.laDiag_();
  const sets = gas.context.laSets_(skd);

  const collected = [];
  const pushAll = (arr, source, prog) => {
    if (!Array.isArray(arr)) return;
    for (const q of arr) {
      collected.push({ source, program: prog, ...q });
    }
  };

  pushAll(seed, 'seed', 'cpns');
  pushAll(diag, 'diag', 'cpns');
  pushAll(skd, 'skd', 'cpns');

  // Include PPPK and Sekolah module items where defined.
  const programItemStats = {};
  for (const prog of ['pppk', 'school']) {
    try {
      const mods = gas.context.laModules_(prog);
      let count = 0;
      if (Array.isArray(mods)) {
        for (const m of mods) {
          if (Array.isArray(m.items)) count += m.items.length;
        }
      }
      programItemStats[prog] = count;
    } catch (_) {
      programItemStats[prog] = 0;
    }
  }

  const ids = new Set();
  const duplicateIds = [];
  const textSeen = new Map();
  const duplicateTexts = [];
  const missingExplanation = [];
  const shortExplanation = [];
  const invalidWeights = [];
  const invalidOptions = [];
  const categoryCounts = {};
  const sourceCounts = {};
  const regulatoryFlagged = [];

  const regulatoryPattern =
    /\b(UUD|UU\s+No|Perpres|Permen|PP\s+No|ASN|CPNS|PPPK|pasal\s+\d+|202[0-9]|batas\s+usia|ambang\s+batas|passing\s+grade)\b/i;

  for (const q of collected) {
    const id = q.id || '(no-id)';
    if (ids.has(id)) duplicateIds.push(id);
    ids.add(id);

    sourceCounts[q.source] = (sourceCounts[q.source] || 0) + 1;
    const cat = q.t || q.cat || 'Lainnya';
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

    const text = String(q.q || '');
    const normText = text.trim().toLowerCase().replace(/\s+/g, ' ');
    if (normText) {
      if (textSeen.has(normText)) {
        duplicateTexts.push([textSeen.get(normText), id]);
      } else {
        textSeen.set(normText, id);
      }
    }

    const opts = q.a || q.o || [];
    if (!Array.isArray(opts) || opts.length < 4 || opts.length > 5) {
      invalidOptions.push({ id, source: q.source, count: Array.isArray(opts) ? opts.length : 0 });
    }

    const weights = q.w || [];
    if (
      !Array.isArray(weights) ||
      weights.length !== opts.length ||
      weights.some((w) => !Number.isFinite(w) || w < 0 || w > 5) ||
      Math.max(...weights) <= 0
    ) {
      invalidWeights.push({ id, source: q.source, weights });
    }

    const exp = String(q.why || q.e || '').trim();
    if (!exp) {
      missingExplanation.push(id);
    } else if (exp.length < 25) {
      shortExplanation.push({ id, length: exp.length });
    }

    if (regulatoryPattern.test(text + ' ' + exp)) {
      regulatoryFlagged.push(id);
    }
  }

  return {
    totalCpnsBankItems: collected.length,
    uniqueIds: ids.size,
    sourceCounts,
    categoryCounts,
    setsCount: Array.isArray(sets) ? sets.length : Object.keys(sets || {}).length,
    programItemStats,
    duplicateIds,
    duplicateTextsCount: duplicateTexts.length,
    duplicateTextsSample: duplicateTexts.slice(0, 10),
    invalidOptions,
    invalidWeights,
    missingExplanation,
    shortExplanationCount: shortExplanation.length,
    regulatoryReviewNeededCount: regulatoryFlagged.length,
    regulatorySampleIds: regulatoryFlagged.slice(0, 12),
    status:
      duplicateIds.length === 0 &&
      invalidOptions.length === 0 &&
      invalidWeights.length === 0 &&
      missingExplanation.length === 0
        ? 'PASS'
        : 'NEEDS_REVIEW',
  };
}

if (require.main === module) {
  const report = auditQuestionBank();
  console.log(JSON.stringify(report, null, 2));
}

module.exports = { auditQuestionBank };
