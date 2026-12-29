'use strict';

// Phase 09.4 — Automated Test Suite
// Covers all 18 required verification areas without altering legacy tests or auto-approving content.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const { createGasRuntime } = require('../gas-runtime');
const qb = require('../lib/question-bank');
const pb = require('../lib/pppk-bank');
const sb = require('../lib/school-bank');
const arch = require('../lib/question-architecture');
const bp = require('../lib/cpns-blueprint');
const pkgMod = require('../lib/cpns-packages');

function loadP094Files() {
  const dir = path.join(__dirname, '..', 'data', 'question-bank');
  const twk = JSON.parse(fs.readFileSync(path.join(dir, 'batch-2026-p094-twk.json'), 'utf8'));
  const tiu = JSON.parse(fs.readFileSync(path.join(dir, 'batch-2026-p094-tiu.json'), 'utf8'));
  const tkp = JSON.parse(fs.readFileSync(path.join(dir, 'batch-2026-p094-tkp.json'), 'utf8'));
  return { twk, tiu, tkp, all: [...twk, ...tiu, ...tkp] };
}

function httpRequest(port, reqPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, raw, json });
      });
    });
    req.on('error', reject);
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

test('Phase 09.4 — 1. Inventory totals match exact authored counts (780 unique)', () => {
  const gas = createGasRuntime();
  const published = qb.loadStructuredBank(gas);
  const combined = qb.loadStructuredBank(gas, { includeReviewCandidates: true });
  const pppk = pb.defaultStore.loadBank();
  const school = sb.defaultSchoolStore.loadBank();

  assert.equal(published.length, 206, 'Published CPNS pool must remain strictly 206');
  assert.equal(combined.length, 536, 'Combined CPNS bank must be 206 + 110 + 220 = 536');
  assert.equal(pppk.length, 90, 'PPPK authored bank preserved at 90');
  assert.equal(school.length, 154, 'School editorial bank preserved at 154');
  assert.equal(combined.length + pppk.length + school.length, 780);
});

test('Phase 09.4 — 2. Exactly 220 new CPNS review questions (60 TWK / 70 TIU / 90 TKP)', () => {
  const { twk, tiu, tkp, all } = loadP094Files();
  assert.equal(twk.length, 60);
  assert.equal(tiu.length, 70);
  assert.equal(tkp.length, 90);
  assert.equal(all.length, 220);

  const tiuVerbal = tiu.filter((q) => q.subcategory === 'Verbal').length;
  const tiuNumerik = tiu.filter((q) => q.subcategory === 'Numerik').length;
  const tiuFigural = tiu.filter((q) => q.subcategory === 'Figural').length;
  assert.deepEqual({ tiuVerbal, tiuNumerik, tiuFigural }, { tiuVerbal: 25, tiuNumerik: 25, tiuFigural: 20 });

  for (const q of all) {
    assert.equal(q.status, 'in_review', `${q.id} must remain in_review`);
    assert.equal(q.reviewStatus, 'NEEDS_ACADEMIC_REVIEW', `${q.id} must require academic review`);
    assert.ok(q.referenceMeta && q.referenceMeta.source, `${q.id} missing referenceMeta.source`);
  }
});

test('Phase 09.4 — 3 & 4. Strict uniqueness & zero exact/near duplicates across all 536 CPNS items', () => {
  const combined = qb.loadStructuredBank(createGasRuntime(), { includeReviewCandidates: true });
  const ids = new Set(combined.map((q) => q.id));
  assert.equal(ids.size, combined.length, 'Every CPNS question ID must be globally unique');

  const dups = arch.findNearDuplicates(combined, { threshold: 0.72 });
  assert.equal(dups.exact.length, 0, `Exact duplicates found: ${JSON.stringify(dups.exact)}`);
  assert.equal(dups.near.length, 0, `Near duplicates found: ${JSON.stringify(dups.near)}`);
});

test('Phase 09.4 — 5, 6, 7. Package composition, zero cross-package overlap, max score 550', () => {
  const combined = qb.loadStructuredBank(createGasRuntime(), { includeReviewCandidates: true });
  const manifest = pkgMod.loadPackagesManifest(combined);
  assert.equal(manifest.packages.length, 10, 'Manifest must define 10 versioned blueprint slots');
  assert.equal(manifest.summary.completePublishedPackages, 1);
  assert.equal(manifest.summary.completeReviewPackages, 3);
  assert.equal(manifest.summary.incompleteDraftSlots, 6);

  const overlaps = pkgMod.findCrossPackageOverlap(manifest.packages);
  assert.equal(overlaps.length, 0, `Cross-package overlap detected: ${JSON.stringify(overlaps)}`);

  for (const p of manifest.packages) {
    assert.equal(p.maxScore, 550);
    assert.equal(p.durationMinutes, 100);
    assert.equal(p.blindDisabilityDurationMinutes, 130);
    if (p.isComplete) {
      assert.deepEqual(p.actualCounts, { TWK: 30, TIU: 35, TKP: 45, total: 110 });
    } else {
      assert.equal(p.isPlayableForLearners, false, `Incomplete draft ${p.id} must never be playable`);
    }
    if (p.publicationStatus === 'in_review') {
      assert.equal(p.isPlayableForLearners, false, `In-review package ${p.id} must never be playable before approval`);
    }
  }
});

test('Phase 09.4 — 8. All 90 new TKP items have valid unique [1..5] weights & rubric disclaimer', () => {
  const { tkp } = loadP094Files();
  const subCounts = {};
  for (const q of tkp) {
    const sorted = [...q.weights].sort((a, b) => a - b).join(',');
    assert.equal(sorted, '1,2,3,4,5', `Invalid TKP weights in ${q.id}: ${q.weights}`);
    assert.equal(q.correctAnswerIndex, null, `TKP ${q.id} should not use binary correctAnswerIndex`);
    assert.match(q.referenceMeta.note || '', /independen/i, `TKP ${q.id} must carry independent rubric note`);
    subCounts[q.subcategory] = (subCounts[q.subcategory] || 0) + 1;
  }
  assert.deepEqual(subCounts, {
    'Pelayanan Publik': 15,
    'Jejaring Kerja': 15,
    'Sosial Kultural': 15,
    'Teknologi Informasi dan Komunikasi': 15,
    Profesionalisme: 15,
    'Anti-radikalisme': 15,
  });
});

test('Phase 09.4 — 9. All 25 new TIU Numerik & 60 TWK pass strict validation with 0 errors', () => {
  const { twk, tiu, tkp } = loadP094Files();
  for (const q of [...twk, ...tiu, ...tkp]) {
    const res = arch.validateStandardQuestion(q, { strictAcademic: true });
    assert.equal(res.valid, true, `Validation failed for ${q.id}: ${JSON.stringify(res.errors)}`);
    if (q.category !== 'TKP') {
      assert.equal(q.correctAnswerIndex, q.weights.indexOf(5), `Index mismatch in ${q.id}`);
    }
  }
  const numWithMath = tiu.filter((q) => q.subcategory === 'Numerik' && q.mathCheck);
  assert.equal(numWithMath.length, 25, 'All 25 TIU Numerik questions must have deterministic mathCheck');
  for (const q of numWithMath) {
    const actual = Function(`"use strict"; return (${q.mathCheck.expr});`)();
    assert.ok(Math.abs(actual - q.mathCheck.expected) < 1e-6, `Math check failed for ${q.id}: ${actual} vs ${q.mathCheck.expected}`);
  }
});

test('Phase 09.4 — 10. All 20 new TIU Figural SVGs (fig-15..34) exist, clean, no scripts/URLs', () => {
  const { tiu } = loadP094Files();
  const figItems = tiu.filter((q) => q.subcategory === 'Figural');
  assert.equal(figItems.length, 20);
  const assets = new Set();
  for (const q of figItems) {
    assert.ok(q.svgAsset, `${q.id} missing svgAsset`);
    assets.add(q.svgAsset);
    const fullPath = path.join(__dirname, '..', 'public', q.svgAsset.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(fullPath), true, `Missing SVG file: ${fullPath}`);
    const svg = fs.readFileSync(fullPath, 'utf8');
    assert.equal(/<script/i.test(svg), false, `Unsafe <script> in ${q.svgAsset}`);
    const svgNoNs = svg.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
    assert.equal(/https?:\/\//i.test(svgNoNs), false, `External URL in ${q.svgAsset}`);
    assert.equal(/jawaban\s*(benar|tepat)|kunci\s*jawaban/i.test(q.svgAlt || ''), false, `Key leaked in svgAlt for ${q.id}`);
  }
  assert.equal(assets.size, 20, 'Each figural question must use a unique SVG asset');
});

test('Phase 09.4 — 11, 12, 13, 14, 15, 16. Adaptive practice, Free cap, key-stripping, draft isolation', () => {
  const combined = qb.loadStructuredBank(createGasRuntime(), { includeReviewCandidates: true });
  // Free cap enforced at 10 unique
  const freeSel = pkgMod.selectAdaptivePractice(combined, {
    mode: 'tantangan_harian',
    count: 25,
    isPremium: false,
    dayKey: '2026-12-29',
  });
  assert.equal(freeSel.selectedCount, 10, 'Free users must remain capped at 10 unique questions');
  for (const item of freeSel.items) {
    assert.equal(/^P09(4)?-/i.test(item.id), false, `Draft/review item leaked to adaptive practice: ${item.id}`);
    assert.equal('weights' in item, false);
    assert.equal('correctAnswerIndex' in item, false);
    assert.equal('explanationFull' in item, false);
  }

  // Deterministic reproducibility
  const detA = pkgMod.selectAdaptivePractice(combined, { mode: 'kelemahan', topicAccuracy: { TIU: 30, TWK: 80, TKP: 75 }, count: 10, isPremium: true, dayKey: '2026-12-29' });
  const detB = pkgMod.selectAdaptivePractice(combined, { mode: 'kelemahan', topicAccuracy: { TIU: 30, TWK: 80, TKP: 75 }, count: 10, isPremium: true, dayKey: '2026-12-29' });
  assert.deepEqual(detA.items.map((x) => x.id), detB.items.map((x) => x.id), 'Adaptive practice must be deterministic for same seed/day');
  assert.ok(detA.items.every((x) => x.category === 'TIU'), 'kelemahan mode must target lowest category (TIU)');

  // Premium gets requested count > 10
  const premSel = pkgMod.selectAdaptivePractice(combined, { mode: 'peningkatan_skor', count: 20, isPremium: true, dayKey: '2026-12-29' });
  assert.equal(premSel.selectedCount, 20);

  // Honest shortfall on scarce wrong list (no silent fake padding)
  const retryEmpty = pkgMod.selectAdaptivePractice(combined, { mode: 'ulang', wrongIds: [], count: 10, isPremium: true });
  assert.equal(retryEmpty.insufficientData, true);
  assert.equal(retryEmpty.selectedCount, 0);
});

test('Phase 09.4 — 17. Exam readiness indicator requires >=2 comparable simulations & stays honest', () => {
  const one = pkgMod.computeExamReadinessIndicator([
    { program: 'cpns', totalQuestions: 110, maxPossible: 550, percentage: 75, answeredCount: 110, durationSec: 5000 },
  ]);
  assert.equal(one.sufficientData, false);
  assert.equal(one.label, 'Data Belum Cukup');

  const multi = pkgMod.computeExamReadinessIndicator([
    { program: 'cpns', totalQuestions: 110, maxPossible: 550, percentage: 86, answeredCount: 110, durationSec: 5200, categories: [{ pct: 85 }, { pct: 88 }, { pct: 84 }] },
    { program: 'cpns', totalQuestions: 110, maxPossible: 550, percentage: 84, answeredCount: 108, durationSec: 5400, categories: [{ pct: 82 }, { pct: 86 }, { pct: 84 }] },
  ], { personalTargetPct: 75 });
  assert.equal(multi.sufficientData, true);
  assert.equal(multi.label, 'Performa Kuat');
  assert.match(multi.disclaimer, /bukan probabilitas kelulusan/i);
});

test('Phase 09.4 — 18. Admin question quality analytics enforces min sample >=5 & separates TKP', () => {
  const combined = qb.loadStructuredBank(createGasRuntime(), { includeReviewCandidates: true });
  const twkQ = combined.find((q) => q.category === 'TWK' && q.status === 'published');
  const tkpQ = combined.find((q) => q.category === 'TKP' && q.status === 'published');
  const events = [
    ...Array.from({ length: 6 }, () => ({ questionId: twkQ.id, selectedIndex: 0, score: 0, isCorrect: false, timeSec: 40 })),
    ...Array.from({ length: 3 }, () => ({ questionId: tkpQ.id, selectedIndex: 1, score: 4, isCorrect: false, timeSec: 35 })),
  ];
  const res = pkgMod.computeAdminQuestionAnalytics(combined, { answerEvents: events, reports: [{ questionId: twkQ.id }], minSample: 5 });
  const twkItem = res.items.find((i) => i.questionId === twkQ.id);
  const tkpItem = res.items.find((i) => i.questionId === tkpQ.id);
  assert.equal(twkItem.meetsMinSample, true);
  assert.equal(twkItem.isWeighted, false);
  assert.equal(twkItem.correctPct, 0);
  assert.ok(twkItem.flags.includes('frequently_misunderstood'));
  assert.ok(twkItem.flags.includes('has_issue_report'));
  assert.equal(tkpItem.meetsMinSample, false, 'TKP item with 3 exposures must not emit premature quality flags');
  assert.equal(tkpItem.isWeighted, true);
  assert.equal(tkpItem.avgWeight, null);
  assert.match(res.privacyNote, /tanpa identitas/i);
});

test('Phase 09.4 — Blueprint reference preserves 130-min special disability wording', () => {
  const bp26 = bp.getBlueprint('SKD-2026-V1');
  assert.equal(bp26.durationMinutes, 100);
  assert.equal(bp26.accommodations.blindSensoryDisabilityMinutes, 130);
  assert.match(bp26.accommodations.note, /disabilitas sensorik netra/i);
});

test('Phase 09.4 — Live server endpoints enforce draft isolation, Free cap, and admin auth', async () => {
  const pkgRes = await httpRequest(3000, '/api/cpns/packages');
  assert.equal(pkgRes.status, 200);
  assert.equal(pkgRes.json.ok, true);
  assert.equal(pkgRes.json.packages.length, 10);
  assert.equal('questionRefs' in pkgRes.json.packages[1], false, 'Public package catalog must never expose draft questionRefs');

  const readyRes = await httpRequest(3000, '/api/cpns/readiness');
  assert.equal(readyRes.status, 200);
  assert.equal(readyRes.json.readiness.sufficientData, false);

  const adaptRes = await httpRequest(3000, '/api/cpns/adaptive-practice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { mode: 'tantangan_harian', count: 25 },
  });
  assert.equal(adaptRes.status, 200);
  assert.equal(adaptRes.json.selectedCount, 10, 'Guest/Free adaptive endpoint capped at 10');
  for (const it of adaptRes.json.items) {
    assert.equal('weights' in it, false);
    assert.equal(/^P09(4)?-/i.test(it.id), false);
  }

  const admAnalytics = await httpRequest(3000, '/api/admin/questions/analytics');
  assert.ok([401, 403].includes(admAnalytics.status), 'Admin analytics must require admin auth');
  const admPkgs = await httpRequest(3000, '/api/admin/cpns/packages');
  assert.ok([401, 403].includes(admPkgs.status), 'Admin packages must require admin auth');
});
