'use strict';

// Phase 08.4 + 08.5 — Comprehensive Verification & Regression Suite
// Covers: weighted TKP vs binary scoring, empty history, missing timing honesty,
// mandatory 4-question acceptance test (3 correct, 1 wrong -> 1 session, 4 answered,
// 75% accuracy, 1 history entry, 1 mistake record, matching dashboard & PDF),
// scale-safe comparison, duplicate mistake prevention, H+1..H+30 spaced review,
// 7/14/30-day learning plans, multi-page A4 PDF structure & privacy scrubber,
// ownership & Free/Premium gating, and program isolation.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const { createResultsStore, buildReportFilename, checkReportEntitlement } = require('../lib/results-service');
const { createWorkspaceService } = require('../lib/workspace-service');
const { createAnalyticsService, computeSpacedReview } = require('../lib/analytics-service');
const { generateReportPdf } = require('../lib/pdf-generator');
const { createApp } = require('../server');

function makeTempEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'la-p85-'));
  const resultsStore = createResultsStore(path.join(dir, 'results'));
  const mockCpns = [
    { id: 'Q-TWK-1', program: 'cpns', status: 'published', category: 'TWK', subcategory: 'Nasionalisme', text: 'Soal TWK 1', options: ['A', 'B', 'C', 'D', 'E'], weights: [5, 0, 0, 0, 0], correctAnswerIndex: 0, explanationFull: 'Penjelasan TWK 1' },
    { id: 'Q-TWK-2', program: 'cpns', status: 'published', category: 'TWK', subcategory: 'Integritas', text: 'Soal TWK 2', options: ['A', 'B', 'C', 'D', 'E'], weights: [0, 5, 0, 0, 0], correctAnswerIndex: 1, explanationFull: 'Penjelasan TWK 2' },
    { id: 'Q-TIU-1', program: 'cpns', status: 'published', category: 'TIU', subcategory: 'Numerik', text: 'Soal TIU 1', options: ['A', 'B', 'C', 'D', 'E'], weights: [0, 0, 5, 0, 0], correctAnswerIndex: 2, explanationFull: 'Penjelasan TIU 1' },
    { id: 'Q-TIU-2', program: 'cpns', status: 'published', category: 'TIU', subcategory: 'Verbal', text: 'Soal TIU 2', options: ['A', 'B', 'C', 'D', 'E'], weights: [0, 0, 0, 5, 0], correctAnswerIndex: 3, explanationFull: 'Penjelasan TIU 2' },
    { id: 'Q-TKP-1', program: 'cpns', status: 'published', category: 'TKP', subcategory: 'Pelayanan', text: 'Soal TKP 1', options: ['A', 'B', 'C', 'D', 'E'], weights: [1, 2, 3, 4, 5], bestOptionIndex: 4, explanationFull: 'Penjelasan TKP 1' },
  ];
  const workspaceService = createWorkspaceService({
    runtimeDir: path.join(dir, 'workspace'),
    resultsStore,
    getCpnsBank: () => mockCpns,
  });
  const analyticsService = createAnalyticsService({
    runtimeDir: path.join(dir, 'workspace'),
    resultsStore,
    workspaceService,
    getCpnsBank: () => mockCpns,
  });
  return { dir, resultsStore, workspaceService, analyticsService, mockCpns };
}

function countPdfPages(buf) {
  const txt = buf.toString('latin1');
  const m = txt.match(/\/Type\s*\/Page\b(?!s)/g);
  return m ? m.length : 0;
}

function cleanup(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
}

test('Phase 08.5: Mandatory 4-question acceptance test (3 correct, 1 wrong -> matching dashboard, history, mistake & PDF)', async () => {
  const env = makeTempEnv();
  try {
    const uid = 'user_accept_01';
    const start = env.workspaceService.startSession(uid, {
      program: 'cpns',
      type: 'practice',
      mode: 'latihan',
      questionIds: ['Q-TWK-1', 'Q-TWK-2', 'Q-TIU-1', 'Q-TIU-2'],
      count: 4,
      isPremium: true,
    });
    assert.equal(start.ok, true);
    const sid = start.session.id;

    // 3 correct, 1 wrong
    assert.equal(env.workspaceService.submitAnswerInSession(uid, sid, { questionId: 'Q-TWK-1', selectedIndex: 0, timeSpentSec: 30 }).ok, true);
    assert.equal(env.workspaceService.submitAnswerInSession(uid, sid, { questionId: 'Q-TWK-2', selectedIndex: 1, timeSpentSec: 25 }).ok, true);
    assert.equal(env.workspaceService.submitAnswerInSession(uid, sid, { questionId: 'Q-TIU-1', selectedIndex: 2, timeSpentSec: 40 }).ok, true);
    assert.equal(env.workspaceService.submitAnswerInSession(uid, sid, { questionId: 'Q-TIU-2', selectedIndex: 0, timeSpentSec: 50 }).ok, true); // wrong (correct=3)

    // Before finish: 0 completed history entries
    assert.equal(env.resultsStore.listUserAttempts(uid, { program: 'cpns' }).total, 0);

    // Finish session (+ duplicate submit must stay idempotent)
    const fin1 = env.workspaceService.finishSession(uid, sid, { displayName: 'Budi Pratama' });
    const fin2 = env.workspaceService.finishSession(uid, sid, { displayName: 'Budi Pratama' });
    assert.equal(fin1.ok, true);
    assert.equal(fin2.alreadyCompleted, true);
    assert.equal(fin1.attemptId, fin2.attemptId);

    // History check: EXACTLY 1 completed entry
    const hist = env.resultsStore.listUserAttempts(uid, { program: 'cpns' });
    assert.equal(hist.total, 1);
    assert.equal(hist.items[0].answeredCount, 4);
    assert.equal(hist.items[0].correctCount, 3);
    assert.equal(hist.items[0].totalScore, 15);
    assert.equal(hist.items[0].maxPossible, 20);
    assert.equal(hist.items[0].percentage, 75);

    // Dashboard / Analytics check
    const an = env.analyticsService.buildAdvancedAnalytics({ ownerUid: uid, program: 'cpns', range: 'all' });
    assert.equal(an.overview.completedPracticeSessions, 1);
    assert.equal(an.overview.completedExams, 0);
    assert.equal(an.overview.totalAnsweredQuestions, 4);
    assert.equal(an.overview.accuracyPct, 75);
    assert.equal(an.overview.latestScore.value, 15);
    assert.equal(an.overview.latestScore.max, 20);

    // Mistake Notebook check: EXACTLY 1 mistake review record (Q-TIU-2)
    const mistakes = env.analyticsService.listMistakes(uid, { program: 'cpns' });
    assert.equal(mistakes.total, 1);
    assert.equal(mistakes.items[0].questionId, 'Q-TIU-2');

    // PDF check: generates valid A4 buffer with 1 page for ringkasan and 3+ pages for lengkap
    const detail = env.resultsStore.getAttemptDetail(uid, fin1.attemptId);
    const pdfSummary = await generateReportPdf({ reportType: 'ringkasan', attempt: detail.attempt, displayName: 'Budi Pratama', program: 'cpns' });
    assert.ok(pdfSummary.subarray(0, 5).toString('latin1') === '%PDF-');
    assert.equal(countPdfPages(pdfSummary), 1);

    const pdfFull = await generateReportPdf({ reportType: 'lengkap', attempt: detail.attempt, displayName: 'Budi Pratama', program: 'cpns' });
    assert.ok(pdfFull.subarray(0, 5).toString('latin1') === '%PDF-');
    assert.equal(countPdfPages(pdfFull), 3);

    const pdfWithReview = await generateReportPdf({
      reportType: 'lengkap',
      attempt: detail.attempt,
      reviewItems: detail.attempt.answers,
      displayName: 'Budi Pratama',
      program: 'cpns',
    });
    assert.equal(countPdfPages(pdfWithReview), 4);
  } finally {
    cleanup(env.dir);
  }
});

test('Phase 08.5: Weighted TKP partial answers (1-4) are NOT counted as ordinary wrong answers', () => {
  const env = makeTempEnv();
  try {
    const uid = 'user_tkp_01';
    env.resultsStore.recordAttempt({
      ownerUid: uid,
      program: 'cpns',
      mode: 'latihan',
      answers: [
        { questionId: 'Q-TKP-1', category: 'TKP', subcategory: 'Pelayanan', selectedIndex: 3, score: 4, maxScore: 5, isCorrect: false },
        { questionId: 'Q-TWK-1', category: 'TWK', subcategory: 'Nasionalisme', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true },
        { questionId: 'Q-TWK-2', category: 'TWK', subcategory: 'Integritas', selectedIndex: 0, score: 0, maxScore: 5, isCorrect: false },
      ],
    });
    const an = env.analyticsService.buildAdvancedAnalytics({ ownerUid: uid, program: 'cpns', range: 'all' });
    assert.equal(an.charts.answerDistribution.best, 1);
    assert.equal(an.charts.answerDistribution.partialWeighted, 1);
    assert.equal(an.charts.answerDistribution.incorrect, 1);
    assert.equal(an.charts.answerDistribution.unanswered, 0);
    assert.equal(an.programSpecific.type, 'cpns');
    assert.ok(an.programSpecific.disclaimer.includes('321/2024'));
  } finally {
    cleanup(env.dir);
  }
});

test('Phase 08.5: Empty history & missing timing data handled honestly without fake numbers', () => {
  const env = makeTempEnv();
  try {
    const anEmpty = env.analyticsService.buildAdvancedAnalytics({ ownerUid: 'user_empty', program: 'cpns', range: '30d' });
    assert.equal(anEmpty.hasData, false);
    assert.equal(anEmpty.insufficientData, true);
    assert.equal(anEmpty.overview.accuracyPct, null);
    assert.equal(anEmpty.overview.totalStudyDurationSec, null);
    assert.equal(anEmpty.overview.totalStudyLabel, 'Data waktu belum tersedia');
    assert.equal(anEmpty.timeManagement.hasTimingData, false);

    // Record attempt with NO duration/timing
    env.resultsStore.recordAttempt({
      ownerUid: 'user_notime',
      program: 'school',
      mode: 'latihan',
      durationSec: null,
      answers: [{ questionId: 'S-1', category: 'Matematika', subcategory: 'Pecahan', selectedIndex: 0, score: 1, maxScore: 1, isCorrect: true, timeSpentSec: null }],
    });
    const anNoTime = env.analyticsService.buildAdvancedAnalytics({ ownerUid: 'user_notime', program: 'school', range: 'all' });
    assert.equal(anNoTime.timeManagement.hasTimingData, false);
    assert.ok(anNoTime.timeManagement.note.includes('Data waktu belum tersedia'));
    assert.equal(anNoTime.programSpecific.type, 'school');
    assert.ok(anNoTime.programSpecific.disclaimer.includes('BUKAN transkrip'));
  } finally {
    cleanup(env.dir);
  }
});

test('Phase 08.5: Mistake deduplication, H+1..H+30 spaced review transitions, and 7/14/30-day plans', () => {
  const env = makeTempEnv();
  try {
    const uid = 'user_mst_01';
    // Record same wrong question TWICE -> must deduplicate to 1 mistake entry
    for (let i = 0; i < 2; i++) {
      env.resultsStore.recordAttempt({
        ownerUid: uid,
        program: 'cpns',
        mode: 'latihan',
        answers: [{ questionId: 'Q-TWK-2', category: 'TWK', subcategory: 'Integritas', selectedIndex: 0, score: 0, maxScore: 5, isCorrect: false }],
      });
    }
    const list1 = env.analyticsService.listMistakes(uid, { program: 'cpns' });
    assert.equal(list1.total, 1);

    // Transition statuses -> verify H+1, H+3, H+7, H+30 intervals
    const u1 = env.analyticsService.updateMistakeStatus(uid, { program: 'cpns', questionId: 'Q-TWK-2', status: 'perlu_diulang' });
    assert.equal(u1.intervalLabel, 'H+1');
    const u2 = env.analyticsService.updateMistakeStatus(uid, { program: 'cpns', questionId: 'Q-TWK-2', status: 'sudah_dipahami' });
    assert.equal(u2.intervalLabel, 'H+3');
    const u3 = env.analyticsService.updateMistakeStatus(uid, { program: 'cpns', questionId: 'Q-TWK-2', status: 'sudah_dipahami' });
    assert.equal(u3.intervalLabel, 'H+7');
    const u4 = env.analyticsService.updateMistakeStatus(uid, { program: 'cpns', questionId: 'Q-TWK-2', status: 'dikuasai' });
    assert.equal(u4.intervalLabel, 'H+30');

    // Configurable 7, 14, 30 day plans + toggle + pause/resume
    for (const d of [7, 14, 30]) {
      const p = env.analyticsService.savePlan(uid, { program: 'cpns', action: 'generate', durationDays: d, dailyMinutes: 30 });
      assert.equal(p.ok, true);
      assert.equal(p.plan.days.length, d);
    }
    const toggled = env.analyticsService.savePlan(uid, { program: 'cpns', action: 'toggle_day', dayNumber: 1, completed: true });
    assert.equal(toggled.plan.completedDays, 1);
    const paused = env.analyticsService.savePlan(uid, { program: 'cpns', action: 'status', status: 'paused' });
    assert.equal(paused.plan.status, 'paused');

    // Spaced review helper sanity
    assert.equal(computeSpacedReview('dikuasai', 0).intervalLabel, 'H+30');
  } finally {
    cleanup(env.dir);
  }
});

test('Phase 08.5: Comparison rejects incompatible scales, builds perbandingan PDF, sanitizes private emails', async () => {
  const env = makeTempEnv();
  try {
    const uid = 'user_cmp_01';
    const a1 = env.resultsStore.recordAttempt({
      ownerUid: uid,
      program: 'cpns',
      displayName: 'rahasia@example.com',
      title: 'Sesi 1',
      answers: [{ questionId: 'Q-TWK-1', category: 'TWK', subcategory: 'Nasionalisme', selectedIndex: 1, score: 0, maxScore: 5, isCorrect: false }],
    }).attempt;
    const a2 = env.resultsStore.recordAttempt({
      ownerUid: uid,
      program: 'cpns',
      displayName: 'rahasia@example.com',
      title: 'Sesi 2',
      answers: [{ questionId: 'Q-TWK-1', category: 'TWK', subcategory: 'Nasionalisme', selectedIndex: 0, score: 5, maxScore: 5, isCorrect: true }],
    }).attempt;
    const pppkAtt = env.resultsStore.recordAttempt({
      ownerUid: uid,
      program: 'pppk',
      title: 'Sesi PPPK',
      answers: [{ questionId: 'P-1', category: 'Manajerial', subcategory: 'Integritas', selectedIndex: 0, score: 4, maxScore: 4, isCorrect: true }],
    }).attempt;

    // Cross-program comparison rejected
    const bad = env.resultsStore.compareAttempts(uid, [a1.id, pppkAtt.id]);
    assert.equal(bad.ok, false);
    assert.equal(bad.code, 'INCOMPATIBLE_SCALES');

    // Valid comparison succeeds & generates perbandingan PDF without leaking email
    const good = env.resultsStore.compareAttempts(uid, [a1.id, a2.id]);
    assert.equal(good.ok, true);
    assert.equal(good.pointDiff, 5);
    const pdfCmp = await generateReportPdf({ reportType: 'perbandingan', comparisonData: good, displayName: 'rahasia@example.com', program: 'cpns', bw: true });
    assert.ok(pdfCmp.subarray(0, 5).toString('latin1') === '%PDF-');
    assert.ok(!pdfCmp.toString('latin1').includes('rahasia@example.com'));

    // Entitlement & filename checks
    assert.equal(checkReportEntitlement('perbandingan', false).allowed, false);
    assert.equal(checkReportEntitlement('perbandingan', true).allowed, true);
    assert.ok(buildReportFilename({ reportType: 'perbandingan', program: 'cpns', dateKey: '2026-12-29' }).includes('Perbandingan_CPNS'));
  } finally {
    cleanup(env.dir);
  }
});

test('Phase 08.5: Live HTTP integration for /hasil and Phase 08.4 APIs (analytics, mistakes, plan, ownership 403)', async () => {
  const env = makeTempEnv();
  const { app } = createApp({ resultsStore: env.resultsStore, workspaceService: env.workspaceService, analyticsService: env.analyticsService });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    // /hasil serves unified shell markup with 6 tabs
    const pageRes = await fetch(`${base}/hasil`);
    assert.equal(pageRes.status, 200);
    const html = await pageRes.text();
    assert.ok(html.includes('app-nav.js'));
    assert.ok(html.includes('Riwayat Latihan'));
    assert.ok(html.includes('Riwayat Ujian'));
    assert.ok(html.includes('Buku Kesalahan'));
    assert.ok(html.includes('Laporan'));

    // Authenticated via guest clientId header
    const cidA = 'client_alpha_001';
    const cidB = 'client_beta_002';
    const attA = env.resultsStore.recordAttempt({
      ownerUid: `anon_${cidA}`,
      program: 'cpns',
      answers: [{ questionId: 'Q-TWK-1', category: 'TWK', subcategory: 'Nasionalisme', selectedIndex: 1, score: 0, maxScore: 5, isCorrect: false }],
    }).attempt;

    const anRes = await fetch(`${base}/api/results/analytics?program=cpns&range=30d`, { headers: { 'X-LA-Client': cidA } });
    assert.equal(anRes.status, 200);
    const anData = await anRes.json();
    assert.equal(anData.ok, true);
    assert.equal(anData.overview.totalAnsweredQuestions, 1);

    const mstRes = await fetch(`${base}/api/results/mistakes?program=cpns`, { headers: { 'X-LA-Client': cidA } });
    assert.equal(mstRes.status, 200);
    const mstData = await mstRes.json();
    assert.equal(mstData.total, 1);

    const planRes = await fetch(`${base}/api/results/plan?program=cpns`, { headers: { 'X-LA-Client': cidA } });
    assert.equal(planRes.status, 200);
    const planData = await planRes.json();
    assert.equal(planData.plan.days.length, 7);

    // Cross-user access strictly 403
    const crossRes = await fetch(`${base}/api/results/attempts/${attA.id}`, { headers: { 'X-LA-Client': cidB } });
    assert.equal(crossRes.status, 403);
  } finally {
    server.close();
    cleanup(env.dir);
  }
});
