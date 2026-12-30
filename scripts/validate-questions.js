'use strict';

// Phase 09.1 & 09.2 — Reusable Question Bank Audit & Validation CLI.
// Usage:
//   node scripts/validate-questions.js
//   node scripts/validate-questions.js --json
//   node scripts/validate-questions.js --import path/to/file.json --dry-run

const fs = require('fs');
const path = require('path');
const { createGasRuntime } = require('../gas-runtime');
const qb = require('../lib/question-bank');
const pb = require('../lib/pppk-bank');
const sb = require('../lib/school-bank');
const smg = require('../lib/school-math-gen');
const arch = require('../lib/question-architecture');
const bp = require('../lib/cpns-blueprint');
const pkgMod = require('../lib/cpns-packages');

function countBy(arr, fn) {
  const out = {};
  for (const item of arr) {
    const k = fn(item) || '(kosong)';
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

function buildAuditReport() {
  const gas = createGasRuntime();
  const cpnsEmbedded = qb.getEmbeddedBank(gas, { withOverlays: true });
  const cpnsBatches = qb.loadBatchQuestions({ includeReviewCandidates: true });
  const cpnsExpansion = qb.loadExpansionQuestions();
  const cpnsAll = [...cpnsEmbedded, ...cpnsBatches, ...cpnsExpansion];
  const pppkAll = pb.defaultStore.loadBank();
  const schoolAll = sb.defaultSchoolStore.loadBank();

  const cpnsDup = arch.findNearDuplicates(cpnsAll, { threshold: 0.72 });
  const pppkDup = arch.findNearDuplicates(pppkAll, { threshold: 0.72, getText: (q) => q.text || q.prompt || '' });
  const schoolDup = arch.findNearDuplicates(schoolAll, { threshold: 0.75, getText: (q) => q.prompt || q.text || '' });

  const cpnsValidationErrors = [];
  const cpnsAcademicWarnings = [];
  const brokenSvgs = [];
  const missingRefCount = cpnsAll.filter((q) => !q.referenceMeta || !String(q.referenceMeta.source || '').trim()).length;

  for (const q of cpnsAll) {
    const v = arch.validateStandardQuestion(q, { strictAcademic: q.source && q.source.includes('p09') });
    if (!v.valid) cpnsValidationErrors.push({ id: q.id, source: q.source, errors: v.errors });
    if (v.warnings.length) cpnsAcademicWarnings.push({ id: q.id, source: q.source, warnings: v.warnings });
    if (q.svgAsset) {
      const fullPath = path.join(__dirname, '..', 'public', q.svgAsset.replace(/^\/+/, ''));
      if (!fs.existsSync(fullPath)) brokenSvgs.push({ id: q.id, svgAsset: q.svgAsset });
    }
  }

  const pppkBadWeights = pppkAll
    .filter((q) => !pb.isValidPppkWeights(q.category, q.weights))
    .map((q) => ({ id: q.id, category: q.category, weights: q.weights }));

  const readiness2026 = bp.checkBlueprintReadiness(cpnsAll, 'SKD-2026-V1');
  const pkgManifest = pkgMod.loadPackagesManifest(cpnsAll);
  const pkgOverlaps = pkgMod.findCrossPackageOverlap(pkgManifest.packages || []);

  return {
    generatedAt: new Date().toISOString(),
    dataScopeNote: 'Laporan membaca file repositori & runtime lokal. Kueri langsung Firestore produksi tidak dijalankan pada skrip CLI offline ini.',
    totals: {
      uniqueAuthoredQuestions: cpnsAll.length + pppkAll.length + schoolAll.length,
      cpnsTotal: cpnsAll.length,
      cpnsEmbeddedLegacy: cpnsEmbedded.length,
      cpnsBatchPhase06: cpnsBatches.filter((q) => !String(q.source || '').includes('p09')).length,
      cpnsBatchPhase09Review: cpnsBatches.filter((q) => String(q.source || '').includes('p09')).length,
      cpnsBatchPhase093Review: cpnsBatches.filter((q) => /^P09-/i.test(String(q.id || ''))).length,
      cpnsBatchPhase094Review: cpnsBatches.filter((q) => /^P094-/i.test(String(q.id || ''))).length,
      cpnsExpansion2025: cpnsExpansion.length,
      pppkAuthoredTotal: pppkAll.length,
      schoolEditorialTotal: schoolAll.length,
      generatedMathDomainsSeparate: Array.isArray(smg.MATH_DOMAINS) ? smg.MATH_DOMAINS.length : 0,
    },
    cpns: {
      byCategory: countBy(cpnsAll, (q) => q.category),
      byDifficulty: countBy(cpnsAll, (q) => q.difficulty),
      byStatus: countBy(cpnsAll, (q) => q.status),
      byAcademicReviewStatus: countBy(cpnsAll, (q) => arch.resolveAcademicReviewStatus(q)),
      byCollection: countBy(cpnsAll, (q) => q.collection),
      byQuestionType: countBy(cpnsAll, (q) => arch.inferQuestionType(q)),
      withSvg: cpnsAll.filter((q) => q.svgAsset).length,
      brokenSvgs,
      missingRefCount,
      regulatoryFlagged: cpnsAll.filter((q) => q.regulatoryFlag).length,
      exactDuplicates: cpnsDup.exact,
      nearDuplicates: cpnsDup.near.slice(0, 20),
      validationErrors: cpnsValidationErrors,
      academicWarningsCount: cpnsAcademicWarnings.length,
      readiness2026,
      packageSummary: pkgManifest.summary || null,
      crossPackageOverlapCount: pkgOverlaps.length,
    },
    pppk: {
      byTrack: countBy(pppkAll, (q) => q.track),
      byCategory: countBy(pppkAll, (q) => q.category),
      byDifficulty: countBy(pppkAll, (q) => q.difficulty),
      byReviewStatus: countBy(pppkAll, (q) => q.reviewStatus),
      exactDuplicates: pppkDup.exact,
      nearDuplicates: pppkDup.near.slice(0, 10),
      badWeights: pppkBadWeights,
    },
    school: {
      byLevel: countBy(schoolAll, (q) => q.level),
      byGrade: countBy(schoolAll, (q) => `Kelas ${q.grade || '?'}`),
      byFormat: countBy(schoolAll, (q) => q.format || q.type),
      byDifficulty: countBy(schoolAll, (q) => q.difficulty),
      byReviewStatus: countBy(schoolAll, (q) => q.reviewStatus),
      exactDuplicates: schoolDup.exact,
      nearDuplicates: schoolDup.near.slice(0, 10),
    },
    status:
      cpnsValidationErrors.length === 0 &&
      brokenSvgs.length === 0 &&
      cpnsDup.exact.length === 0 &&
      pppkDup.exact.length === 0 &&
      schoolDup.exact.length === 0 &&
      pppkBadWeights.length === 0 &&
      pkgOverlaps.length === 0
        ? 'PASS'
        : 'NEEDS_REVIEW',
  };
}

function runCli(argv = process.argv.slice(2)) {
  const importIdx = argv.indexOf('--import');
  if (importIdx >= 0 && argv[importIdx + 1]) {
    const targetFile = path.resolve(argv[importIdx + 1]);
    const dryRun = argv.includes('--dry-run') || true;
    const raw = JSON.parse(fs.readFileSync(targetFile, 'utf8'));
    const candidates = Array.isArray(raw) ? raw : [raw];
    const gas = createGasRuntime();
    const existing = qb.loadStructuredBank(gas, { includeReviewCandidates: true });
    const plan = arch.planIdempotentImport(candidates, existing, { dryRun });
    console.log(JSON.stringify({
      mode: dryRun ? 'dry-run' : 'apply',
      file: targetFile,
      totalInput: plan.totalInput,
      insertCount: plan.insertCount,
      skipCount: plan.skipCount,
      rejectCount: plan.rejectCount,
      rejectedSample: plan.rejected.slice(0, 10),
      skippedSample: plan.toSkip.slice(0, 10),
    }, null, 2));
    return plan.rejectCount === 0 ? 0 : 1;
  }

  const report = buildAuditReport();
  if (argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`=== LulusAja Question Bank Audit (${report.status}) ===`);
    console.log(`Total unique authored: ${report.totals.uniqueAuthoredQuestions}`);
    console.log(`  CPNS: ${report.totals.cpnsTotal} (legacy: ${report.totals.cpnsEmbeddedLegacy}, p06: ${report.totals.cpnsBatchPhase06}, p09 review: ${report.totals.cpnsBatchPhase09Review}, ekspansi 2024/2025: ${report.totals.cpnsExpansion2025})`);
    console.log(`  PPPK: ${report.totals.pppkAuthoredTotal}`);
    console.log(`  School editorial: ${report.totals.schoolEditorialTotal} (+ ${report.totals.generatedMathDomainsSeparate} math generator domains, NOT counted as authored)`);
    console.log(`CPNS Categories: ${JSON.stringify(report.cpns.byCategory)}`);
    console.log(`CPNS Review Status: ${JSON.stringify(report.cpns.byAcademicReviewStatus)}`);
    console.log(`CPNS Exact Duplicates: ${report.cpns.exactDuplicates.length} | Near: ${report.cpns.nearDuplicates.length}`);
    console.log(`CPNS Validation Errors: ${report.cpns.validationErrors.length} | Broken SVGs: ${report.cpns.brokenSvgs.length}`);
    console.log(`CPNS Missing RefMeta: ${report.cpns.missingRefCount} | Regulatory Flagged: ${report.cpns.regulatoryFlagged}`);
    console.log(`SKD-2026 Full Simulation Ready: ${report.cpns.readiness2026.readyForFullPublishedSimulation}`);
  }
  return report.status === 'PASS' ? 0 : 1;
}

if (require.main === module) {
  process.exit(runCli());
}

module.exports = { buildAuditReport, runCli };
