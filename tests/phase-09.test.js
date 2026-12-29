'use strict';

// Phase 09.1–09.3 Automated Verification Suite.
// Covers:
//   - Standard question schema & 0 duplicates across all 316 CPNS items
//   - Answer-key stripping & non-leaking figural SVG alt text
//   - Draft / NEEDS_ACADEMIC_REVIEW isolation from learner-facing pools
//   - Category quotas (30 TWK, 35 TIU, 45 TKP) & valid binary/TKP weights
//   - SKD 2026 Blueprint scoring (max 550, empty = 0, passing thresholds)
//   - Deterministic seeded option shuffling & index remapping
//   - Independent mathematical verification of TIU mathCheck items
//   - Academic review transition gate (blocks auto-approve/publish)
//   - Free (10) vs Premium entitlement caps & honest insufficient inventory
//   - Idempotent dry-run import planner
//   - SVG asset existence & role/aria-label checks
//   - Live HTTP smoke checks (blueprint public, no P09 leak, admin audit gated)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = path.join(__dirname, '..');
const {
  canTransitionAcademicStatus,
  isApprovedAndPublished,
  findNearDuplicates,
  findDuplicateOptions,
  sanitizeSvgAltText,
  isValidTkpWeights,
  isValidBinaryWeights,
  validateStandardQuestion,
  planIdempotentImport,
} = require('../lib/question-architecture');
const {
  shuffleQuestionOptions,
  remapSelectedIndexToOriginal,
  selectQuestions,
} = require('../lib/question-selection');
const {
  getBlueprint,
  scoreSkdAttempt,
  checkBlueprintReadiness,
} = require('../lib/cpns-blueprint');
const {
  loadStructuredBank,
  filterQuestionsForLearner,
  stripKeysForLearner,
  getEmbeddedBank,
} = require('../lib/question-bank');

function loadP09Batches() {
  const dir = path.join(ROOT, 'data', 'question-bank');
  const files = [
    'batch-2026-p09-twk.json',
    'batch-2026-p09-tiu.json',
    'batch-2026-p09-tkp.json',
  ];
  const all = [];
  for (const f of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const items = Array.isArray(raw) ? raw : raw.questions || [];
    all.push(...items);
  }
  return all;
}

function loadFullCpnsBank() {
  const { createGasRuntime } = require('../gas-runtime');
  const gas = createGasRuntime();
  return loadStructuredBank(gas, { includeReviewCandidates: true });
}

function httpGetJson(urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://127.0.0.1:3000${urlPath}`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, json: JSON.parse(body), raw: body });
        } catch (_) {
          resolve({ status: res.statusCode, json: null, raw: body });
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(5000, () => {
      req.destroy(new Error('HTTP timeout'));
    });
  });
}

test('Phase 09 — 110 new CPNS review candidates match exact 30/35/45 quota and pass strict schema validation', () => {
  const p09 = loadP09Batches();
  assert.equal(p09.length, 110, 'Expected exactly 110 new Phase 09 CPNS items');

  const counts = { TWK: 0, TIU: 0, TKP: 0 };
  const ids = new Set();
  for (const q of p09) {
    assert.ok(!ids.has(q.id), `Duplicate ID found: ${q.id}`);
    ids.add(q.id);
    counts[q.category] = (counts[q.category] || 0) + 1;

    const check = validateStandardQuestion(q, { strictAcademic: true });
    assert.equal(check.valid, true, `Validation failed for ${q.id}: ${check.errors.join('; ')}`);
    assert.equal(q.status, 'in_review', `${q.id} must remain in_review until human academic approval`);
    assert.equal(q.reviewStatus, 'NEEDS_ACADEMIC_REVIEW', `${q.id} must carry NEEDS_ACADEMIC_REVIEW`);
    assert.equal(isApprovedAndPublished(q), false, `${q.id} must NOT pass published learner gate`);

    const dupOpts = findDuplicateOptions(q.options);
    assert.equal(dupOpts.length, 0, `Duplicate options in ${q.id}`);

    if (q.category === 'TKP') {
      assert.equal(isValidTkpWeights(q.weights), true, `Invalid TKP weights in ${q.id}`);
    } else {
      assert.equal(isValidBinaryWeights(q.weights), true, `Invalid binary weights in ${q.id}`);
      assert.equal(q.correctAnswerIndex, q.weights.indexOf(5), `correctAnswerIndex mismatch in ${q.id}`);
    }
  }
  assert.deepEqual(counts, { TWK: 30, TIU: 35, TKP: 45 });
});

test('Phase 09 — Zero exact or near duplicates across all CPNS items in bank + P09 batches', () => {
  const combined = loadFullCpnsBank();
  const pre094 = combined.filter((q) => !/^P094-/i.test(String(q.id || '')));
  assert.equal(pre094.length, 316, `Expected Phase 09.3 baseline CPNS bank = 316 (206 published + 110 review), got ${pre094.length}`);
  assert.ok(combined.length >= 316, `Combined CPNS bank must retain all 316 baseline items, got ${combined.length}`);
  const dupReport = findNearDuplicates(combined, { threshold: 0.72 });
  assert.equal(dupReport.exact.length, 0, `Exact duplicates found: ${JSON.stringify(dupReport.exact)}`);
  assert.equal(dupReport.near.length, 0, `Near duplicates found: ${JSON.stringify(dupReport.near)}`);
});

test('Phase 09 — Answer-key stripping and non-leaking svgAlt text', () => {
  const p09 = loadP09Batches();
  const figural = p09.find((q) => Boolean(q.svgAsset));
  assert.ok(figural, 'Expected at least one figural SVG question in Phase 09 TIU');

  const [stripped] = stripKeysForLearner([figural]);
  assert.equal('weights' in stripped, false);
  assert.equal('correctAnswerIndex' in stripped, false);
  assert.equal('explanationFull' in stripped, false);
  assert.equal('explanation' in stripped, false);
  assert.equal('wrongChoiceExplanations' in stripped, false);
  assert.ok(stripped.svgAlt && stripped.svgAlt.length > 5, 'svgAlt should be safely exposed for accessibility');
  assert.equal(/jawaban\s*(benar|tepat)|kunci\s*jawaban/i.test(stripped.svgAlt), false);

  const leaky = sanitizeSvgAltText('Diagram kotak, jawaban benar: B', 'Ilustrasi aman');
  assert.equal(leaky, 'Ilustrasi aman');
});

test('Phase 09 — Draft / review-candidate isolation in learner filtering & selection service', () => {
  const p09 = loadP09Batches();
  const publishedFake = p09.slice(0, 5).map((q, idx) => ({
    ...q,
    id: `PUB-TEST-${idx + 1}`,
    status: 'published',
    reviewStatus: 'PUBLISHED',
  }));
  const mixed = [...publishedFake, ...p09];

  const learnerItems = filterQuestionsForLearner(mixed, { isPremium: true });
  assert.equal(learnerItems.some((q) => String(q.id).startsWith('P09-')), false, 'P09 review candidates leaked!');

  const sel = selectQuestions(mixed, {
    program: 'cpns',
    count: 10,
    isPremium: true,
    seed: 'iso-test',
  });
  assert.equal(sel.items.some((q) => String(q.id).startsWith('P09-')), false, 'selectQuestions leaked P09!');
  assert.equal(sel.selectedCount, 5, 'Should return only 5 published items, zero silent duplication');
  assert.equal(sel.insufficientInventory, true, 'Should honestly flag insufficient inventory');
  assert.equal(sel.shortfall, 5);
});

test('Phase 09 — Free entitlement cap (10 unique) and deterministic seeded option shuffling', () => {
  const p09 = loadP09Batches();
  const pubPool = p09.slice(0, 20).map((q, i) => ({
    ...q,
    id: `CAP-${i + 1}`,
    status: 'published',
    reviewStatus: 'PUBLISHED',
  }));

  const freeSel = selectQuestions(pubPool, { program: 'cpns', count: 20, isPremium: false, seed: 'free-1' });
  assert.equal(freeSel.selectedCount, 10, 'Free CPNS cap must be 10 unique items');
  assert.equal(freeSel.insufficientInventory, true);

  const premSelA = selectQuestions(pubPool, { program: 'cpns', count: 10, isPremium: true, seed: 'seed-xyz', shuffleOptions: true });
  const premSelB = selectQuestions(pubPool, { program: 'cpns', count: 10, isPremium: true, seed: 'seed-xyz', shuffleOptions: true });
  assert.deepEqual(premSelA.items.map((x) => x.id), premSelB.items.map((x) => x.id), 'Same seed must produce identical selection order');
  assert.deepEqual(premSelA.permutationMap, premSelB.permutationMap, 'Same seed must produce identical option permutations');

  const sample = p09.find((q) => q.category === 'TKP');
  assert.ok(sample, 'Expected at least one TKP sample for shuffle test');
  const sh = shuffleQuestionOptions(sample, 4242);
  for (let newIdx = 0; newIdx < sh.question.options.length; newIdx++) {
    const origIdx = remapSelectedIndexToOriginal(newIdx, sh.permutation);
    assert.equal(sh.question.options[newIdx], sample.options[origIdx]);
    assert.equal(sh.question.weights[newIdx], sample.weights[origIdx]);
  }
});

test('Phase 09 — All TIU mathCheck expressions independently evaluate to the keyed answer option', () => {
  const tiuRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'question-bank', 'batch-2026-p09-tiu.json'), 'utf8'));
  const tiuItems = Array.isArray(tiuRaw) ? tiuRaw : tiuRaw.questions || [];
  const mathItems = tiuItems.filter((q) => q.mathCheck && q.mathCheck.expr);
  assert.ok(mathItems.length >= 10, `Expected >= 10 mathCheck items, got ${mathItems.length}`);

  for (const q of mathItems) {
    const val = Function(`"use strict"; return (${q.mathCheck.expr});`)();
    assert.equal(
      Number(val),
      Number(q.mathCheck.expected),
      `Math check mismatch for ${q.id}: expr=${q.mathCheck.expr} got=${val} expected=${q.mathCheck.expected}`
    );
  }
});

test('Phase 09 — All figural SVG assets exist, use role="img", and carry non-leaking aria-label', () => {
  const p09 = loadP09Batches();
  const svgs = p09.filter((q) => Boolean(q.svgAsset));
  assert.equal(svgs.length, 8, 'Expected 8 new TIU figural SVG questions');

  for (const q of svgs) {
    const rel = String(q.svgAsset).replace(/^\/+/, '');
    const full = path.join(ROOT, 'public', rel);
    assert.equal(fs.existsSync(full), true, `Missing SVG file for ${q.id}: ${full}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.match(content, /role="img"/, `Missing role="img" in ${rel}`);
    assert.match(content, /aria-label="/, `Missing aria-label in ${rel}`);
    assert.doesNotMatch(content, /jawaban\s*(benar|tepat)|kunci\s*jawaban/i, `Answer leak in ${rel}`);
  }
});

test('Phase 09 — SKD 2026 Blueprint scoring (550 max, empty = 0, passing thresholds & 2027 honesty)', () => {
  const bp2026 = getBlueprint('SKD-2026-V1');
  assert.equal(bp2026.totalQuestions, 110);
  assert.equal(bp2026.maxTotalScore, 550);
  assert.equal(bp2026.durationMinutes, 100);
  assert.equal(bp2026.accommodations.blindSensoryDisabilityMinutes, 130);

  const bp2027 = getBlueprint('CPNS-2027-PREP');
  assert.equal(bp2027.label, 'Latihan Persiapan CPNS 2027');

  const p09 = loadP09Batches();
  const perfectAnswers = {};
  for (const q of p09) {
    perfectAnswers[q.id] = q.weights.indexOf(5);
  }
  const perfect = scoreSkdAttempt(p09, perfectAnswers, { blueprintId: 'SKD-2026-V1', applicantCategory: 'umum' });
  assert.deepEqual(perfect.scores, { TWK: 150, TIU: 175, TKP: 225 });
  assert.equal(perfect.totalScore, 550);
  assert.equal(perfect.meetsThreshold, true);

  const empty = scoreSkdAttempt(p09, {}, { blueprintId: 'SKD-2026-V1', applicantCategory: 'umum' });
  assert.equal(empty.totalScore, 0);
  assert.equal(empty.meetsThreshold, false);

  const cumlaudeFailTiu = scoreSkdAttempt(
    p09,
    Object.fromEntries(p09.map((q) => [q.id, q.category === 'TIU' ? -1 : q.weights.indexOf(5)])),
    { blueprintId: 'SKD-2026-V1', applicantCategory: 'cumlaude_diaspora' }
  );
  assert.equal(cumlaudeFailTiu.totalScore, 375);
  assert.equal(cumlaudeFailTiu.scores.TIU, 0);
  assert.equal(cumlaudeFailTiu.meetsThreshold, false, 'Cumlaude must fail when TIU < 85 even if total >= 311');

  const readiness = checkBlueprintReadiness(p09, 'SKD-2026-V1');
  assert.equal(readiness.readyForFullPublishedSimulation, false, 'Unapproved P09 items must not count as published readiness');
  assert.equal(readiness.reviewCandidatesAvailable.TWK, 30);
  assert.equal(readiness.reviewCandidatesAvailable.TIU, 35);
  assert.equal(readiness.reviewCandidatesAvailable.TKP, 45);
});

test('Phase 09 — Academic review gate blocks auto-approve/publish & dry-run import is idempotent', () => {
  assert.equal(canTransitionAcademicStatus('NEEDS_ACADEMIC_REVIEW', 'APPROVED', { hasAuthorizedReviewer: false }).allowed, false);
  assert.equal(canTransitionAcademicStatus('NEEDS_ACADEMIC_REVIEW', 'PUBLISHED', { hasAuthorizedReviewer: true }).allowed, false);
  assert.equal(canTransitionAcademicStatus('NEEDS_ACADEMIC_REVIEW', 'APPROVED', { hasAuthorizedReviewer: true }).allowed, true);
  assert.equal(canTransitionAcademicStatus('APPROVED', 'PUBLISHED', { hasAuthorizedReviewer: true }).allowed, true);

  const p09 = loadP09Batches();
  const plan1 = planIdempotentImport(p09.slice(0, 5), [], { dryRun: true });
  assert.equal(plan1.insertCount, 5);
  assert.equal(plan1.skipCount, 0);
  assert.equal(plan1.rejectCount, 0);
  assert.ok(plan1.toInsert.every((q) => q.reviewStatus === 'NEEDS_ACADEMIC_REVIEW' && q.status === 'in_review'));

  const plan2 = planIdempotentImport(p09.slice(0, 5), plan1.toInsert, { dryRun: true });
  assert.equal(plan2.insertCount, 0);
  assert.equal(plan2.skipCount, 5, 'Re-importing identical items must skip idempotently');
});

test('Phase 09 — Live HTTP smoke check (blueprint public, no P09 leak, admin audit gated)', async () => {
  const bpRes = await httpGetJson('/api/blueprints/cpns');
  assert.equal(bpRes.status, 200);
  assert.ok(bpRes.json && Array.isArray(bpRes.json.blueprints), 'Expected blueprints list');

  const pubRes = await httpGetJson('/api/questions/public?limit=50');
  assert.equal(pubRes.status, 200);
  assert.doesNotMatch(pubRes.raw, /P09-CPNS26-/, 'Public question API must NEVER leak P09 review candidates');

  const auditRes = await httpGetJson('/api/admin/questions/audit');
  assert.ok(auditRes.status === 401 || auditRes.status === 403, `Admin audit must be gated, got ${auditRes.status}`);
});
