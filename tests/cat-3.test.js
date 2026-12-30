'use strict';

// CAT 01–05 (CAT 3.0) Automated Acceptance & Regression Tests
// Covers TEST 01–11 backend/API contracts, optimistic concurrency, offline batch sync,
// idempotent finalization, active exam key stripping, abandon flow, dashboard resume cards,
// cross-account 403 isolation, and scoped asset injection.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const { createResultsStore } = require('../lib/results-service');
const { createWorkspaceService } = require('../lib/workspace-service');
const { createApp } = require('../server');
const { loadStructuredBank } = require('../lib/question-bank');
const { createGasRuntime } = require('../gas-runtime');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeFixture(prefix) {
  const dir = makeTempDir(prefix);
  const resultsStore = createResultsStore(path.join(dir, 'results'));
  const gas = createGasRuntime();
  const allBank = loadStructuredBank(gas);
  const cpnsBank = allBank.filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');
  const cpnsBinary = cpnsBank.filter((q) => q.category === 'TWK' || q.category === 'TIU');
  const wsDir = path.join(dir, 'ws');
  const ws = createWorkspaceService({
    runtimeDir: wsDir,
    resultsStore,
    getCpnsBank: () => cpnsBank,
  });
  return { dir, wsDir, resultsStore, cpnsBank, cpnsBinary, ws };
}

test('CAT 3.0 — TEST 01–04: recovery, answer change, clear preserves flag, undo restores, monotonic revision', () => {
  const fx = makeFixture('la-cat3-0104-');
  try {
    const picked = fx.cpnsBinary.slice(0, 4);
    const started = fx.ws.startSession('uid_a', {
      program: 'cpns',
      type: 'practice',
      mode: 'latihan',
      isPremium: true,
      questionIds: picked.map((q) => q.id),
      count: 4,
    });
    assert.equal(started.ok, true);
    const sid = started.session.id;
    const rev0 = started.session.revision;
    assert.ok(rev0 >= 1);
    assert.ok(Array.isArray(started.session.clearedIds));
    assert.ok(started.session.questionVersions && typeof started.session.questionVersions === 'object');

    // Silent select on Q0 (A -> B) must not reveal feedback or create history
    const s1 = fx.ws.submitAnswerInSession('uid_a', sid, {
      questionId: picked[0].id,
      selectedIndex: 0,
      checkNow: false,
      clientOpId: 'op_q0_a',
    });
    assert.equal(s1.ok, true);
    assert.equal(s1.feedback, null);
    assert.equal(s1.answeredCount, 1);
    assert.ok(s1.revision > rev0);

    const s2 = fx.ws.submitAnswerInSession('uid_a', sid, {
      questionId: picked[0].id,
      selectedIndex: 1,
      checkNow: false,
      clientOpId: 'op_q0_b',
    });
    assert.equal(s2.ok, true);
    assert.equal(s2.answeredCount, 1);
    assert.equal(s2.feedback, null);

    // Navigate to Q1, select option 2, flag Q1
    const nav = fx.ws.navigateSession('uid_a', sid, { currentIndex: 1, clientOpId: 'op_nav_1' });
    assert.equal(nav.ok, true);
    assert.equal(nav.currentIndex, 1);
    const s3 = fx.ws.submitAnswerInSession('uid_a', sid, {
      questionId: picked[1].id,
      selectedIndex: 2,
      checkNow: false,
      clientOpId: 'op_q1_c',
    });
    assert.equal(s3.ok, true);
    assert.equal(s3.answeredCount, 2);
    const fl = fx.ws.toggleFlagInSession('uid_a', sid, picked[1].id, { flag: true, clientOpId: 'op_flag_q1' });
    assert.equal(fl.ok, true);
    assert.deepEqual(fl.flaggedIds, [picked[1].id]);

    // Clear Q1 — answer removed, clearedIds populated, flag MUST remain intact!
    const clr = fx.ws.submitAnswerInSession('uid_a', sid, {
      questionId: picked[1].id,
      selectedIndex: null,
      clear: true,
      checkNow: false,
      clientOpId: 'op_clr_q1',
    });
    assert.equal(clr.ok, true);
    assert.equal(clr.cleared, true);
    assert.equal(clr.answeredCount, 1);
    assert.ok(clr.clearedIds.includes(picked[1].id));

    // Reload / recover session state
    const rec1 = fx.ws.getSession('uid_a', sid);
    assert.equal(rec1.ok, true);
    assert.equal(rec1.session.currentIndex, 1);
    assert.equal(rec1.session.answers[picked[0].id].selectedIndex, 1);
    assert.equal(rec1.session.answers[picked[1].id], undefined);
    assert.ok(rec1.session.flaggedIds.includes(picked[1].id));
    assert.ok(rec1.session.clearedIds.includes(picked[1].id));
    assert.equal(fx.resultsStore.listUserAttempts('uid_a', { program: 'cpns' }).total, 0);

    // Undo clear by restoring option 2
    const undo = fx.ws.submitAnswerInSession('uid_a', sid, {
      questionId: picked[1].id,
      selectedIndex: 2,
      checkNow: false,
      clientOpId: 'op_undo_q1',
    });
    assert.equal(undo.ok, true);
    assert.equal(undo.cleared, false);
    assert.equal(undo.answeredCount, 2);
    assert.equal(undo.clearedIds.includes(picked[1].id), false);

    // Optimistic concurrency: stale expectedRevision -> 409 STALE_REVISION
    const stale = fx.ws.submitAnswerInSession('uid_a', sid, {
      questionId: picked[0].id,
      selectedIndex: 0,
      expectedRevision: rev0,
      checkNow: false,
      clientOpId: 'op_stale',
    });
    assert.equal(stale.ok, false);
    assert.equal(stale.status, 409);
    assert.equal(stale.code, 'STALE_REVISION');
    assert.ok(stale.session);
  } finally {
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('CAT 3.0 — TEST 05: practice explicit check stores immutable firstEvaluations; retry does not alter score', () => {
  const fx = makeFixture('la-cat3-05-');
  try {
    const picked = fx.cpnsBinary.slice(0, 4);
    const started = fx.ws.startSession('uid_p', {
      program: 'cpns',
      type: 'practice',
      mode: 'latihan',
      isPremium: true,
      questionIds: picked.map((q) => q.id),
      count: 4,
    });
    const sid = started.session.id;

    // First 3 correct, 4th deliberately wrong on first checked attempt
    for (let i = 0; i < 4; i++) {
      const raw = picked[i];
      const best = Number(raw.correctAnswerIndex);
      const chosen = i < 3 ? best : (best + 1) % raw.options.length;
      const silent = fx.ws.submitAnswerInSession('uid_p', sid, {
        questionId: raw.id,
        selectedIndex: chosen,
        checkNow: false,
      });
      assert.equal(silent.feedback, null);
      const checked = fx.ws.submitAnswerInSession('uid_p', sid, {
        questionId: raw.id,
        selectedIndex: chosen,
        checkNow: true,
      });
      assert.equal(checked.ok, true);
      assert.equal(checked.feedback.isCorrect, i < 3);
    }

    // Retry Q3 with the RIGHT answer (isRetry: true)
    const q3 = picked[3];
    const retry = fx.ws.submitAnswerInSession('uid_p', sid, {
      questionId: q3.id,
      selectedIndex: Number(q3.correctAnswerIndex),
      checkNow: true,
      isRetry: true,
    });
    assert.equal(retry.ok, true);
    assert.equal(retry.isRetry, true);
    assert.equal(retry.firstAttemptPreserved, true);
    assert.equal(retry.feedback.isCorrect, true);

    // Finish session: MUST score 3/4 (75%) using immutable firstEvaluations!
    const done = fx.ws.finishSession('uid_p', sid, { displayName: 'Tester CAT3' });
    assert.equal(done.ok, true);
    assert.equal(done.summary.totalQuestions, 4);
    assert.equal(done.summary.answeredCount, 4);
    assert.equal(done.summary.correctCount, 3);
    assert.equal(done.summary.incorrectCount, 1);
    assert.equal(done.summary.accuracyPct, 75);

    // Duplicate finish idempotent
    const dup = fx.ws.finishSession('uid_p', sid, { displayName: 'Tester CAT3' });
    assert.equal(dup.alreadyCompleted, true);
    assert.equal(fx.resultsStore.listUserAttempts('uid_p', { program: 'cpns' }).total, 1);
  } finally {
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('CAT 3.0 — TEST 06–07: active exam strips keys; offline syncSessionBatch applies atomically and deduplicates opIds', () => {
  const fx = makeFixture('la-cat3-0607-');
  try {
    const started = fx.ws.startSession('uid_ex', {
      program: 'cpns',
      type: 'exam',
      examId: 'cpns-mini',
      isPremium: false,
      count: 6,
      durationMin: 15,
    });
    assert.equal(started.ok, true);
    const sid = started.session.id;
    const qs = started.session.questions;

    // Active exam must strip answer keys, weights, explanations, firstEvaluations
    for (const q of qs) {
      assert.equal(q.answerIndex, undefined);
      assert.equal(q.correctIndex, undefined);
      assert.equal(q.correctAnswerIndex, undefined);
      assert.equal(q.explanation, undefined);
      assert.equal(q.optionWeights, undefined);
      assert.equal(q.weights, undefined);
    }
    assert.equal(started.session.firstEvaluations, undefined);

    // Single answer returns NO feedback
    const ans0 = fx.ws.submitAnswerInSession('uid_ex', sid, {
      questionId: qs[0].id,
      selectedIndex: 1,
      clientOpId: 'ex_op_0',
    });
    assert.equal(ans0.ok, true);
    assert.equal(ans0.feedback, undefined);

    // Batch sync offline ops (answer Q1, flag Q1, clear Q0, navigate to Q2) + repeated opId
    const sync1 = fx.ws.syncSessionBatch('uid_ex', sid, {
      ops: [
        { type: 'answer', questionId: qs[1].id, selectedIndex: 2, clientOpId: 'batch_1' },
        { type: 'flag', questionId: qs[1].id, flag: true, clientOpId: 'batch_2' },
        { type: 'clear', questionId: qs[0].id, clientOpId: 'batch_3' },
        { type: 'navigate', currentIndex: 2, clientOpId: 'batch_4' },
        { type: 'answer', questionId: qs[1].id, selectedIndex: 0, clientOpId: 'batch_1' }, // duplicate opId!
      ],
    });
    assert.equal(sync1.ok, true);
    assert.equal(sync1.applied, 4);
    assert.equal(sync1.skipped, 1);
    assert.equal(sync1.answeredCount, 1); // only Q1 answered (Q0 cleared)
    assert.equal(sync1.session.currentIndex, 2);
    assert.equal(sync1.session.answers[qs[1].id].selectedIndex, 2); // duplicate did not overwrite!
    assert.ok(sync1.session.flaggedIds.includes(qs[1].id));
    assert.ok(sync1.session.clearedIds.includes(qs[0].id));
    assert.equal(sync1.session.firstEvaluations, undefined);
    for (const q of sync1.session.questions) {
      assert.equal(q.explanation, undefined);
      assert.equal(q.correctAnswerIndex, undefined);
    }

    // Re-send same clientOpId via single endpoint -> deduplicated
    const dupSingle = fx.ws.submitAnswerInSession('uid_ex', sid, {
      questionId: qs[1].id,
      selectedIndex: 3,
      clientOpId: 'batch_1',
    });
    assert.equal(dupSingle.ok, true);
    assert.equal(dupSingle.duplicate, true);
  } finally {
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('CAT 3.0 — TEST 08–09: server-authoritative deadline rejects late ops and auto-finalizes once', () => {
  const fx = makeFixture('la-cat3-0809-');
  try {
    const started = fx.ws.startSession('uid_dl', {
      program: 'cpns',
      type: 'exam',
      examId: 'cpns-mini',
      isPremium: false,
      count: 4,
      durationMin: 10,
    });
    const sid = started.session.id;
    const qs = started.session.questions;

    // Answer Q0 before expiry
    assert.equal(fx.ws.submitAnswerInSession('uid_dl', sid, { questionId: qs[0].id, selectedIndex: 0 }).ok, true);

    // Force deadlineAt into the past on disk to simulate expiry
    const sessionsFile = path.join(fx.wsDir, 'sessions.json');
    const sessions = JSON.parse(fs.readFileSync(sessionsFile, 'utf8'));
    const target = sessions.find((s) => s.id === sid);
    target.deadlineAt = Date.now() - 5000;
    fs.writeFileSync(sessionsFile, JSON.stringify(sessions, null, 2));

    // Late answer -> 409 EXAM_EXPIRED + auto-finalize
    const lateAns = fx.ws.submitAnswerInSession('uid_dl', sid, { questionId: qs[1].id, selectedIndex: 1 });
    assert.equal(lateAns.ok, false);
    assert.equal(lateAns.status, 409);
    assert.equal(lateAns.code, 'EXAM_EXPIRED');
    assert.equal(lateAns.session.status, 'completed');

    // Subsequent late ops -> 409 SESSION_CLOSED
    const lateFlag = fx.ws.toggleFlagInSession('uid_dl', sid, qs[1].id, { flag: true });
    assert.equal(lateFlag.ok, false);
    assert.equal(lateFlag.status, 409);

    const lateNav = fx.ws.navigateSession('uid_dl', sid, { currentIndex: 2 });
    assert.equal(lateNav.ok, false);
    assert.equal(lateNav.status, 409);

    const lateSync = fx.ws.syncSessionBatch('uid_dl', sid, {
      ops: [{ type: 'answer', questionId: qs[2].id, selectedIndex: 0, clientOpId: 'late_sync_1' }],
    });
    assert.equal(lateSync.ok, false);
    assert.equal(lateSync.status, 409);

    // Exactly 1 finalized attempt recorded
    const hist = fx.resultsStore.listUserAttempts('uid_dl', { program: 'cpns' });
    assert.equal(hist.total, 1);
  } finally {
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('CAT 3.0 — TEST 10–11: cross-account 403 isolation, abandon practice only, dashboard active cards', () => {
  const fx = makeFixture('la-cat3-1011-');
  try {
    const p = fx.ws.startSession('uid_owner', {
      program: 'cpns',
      type: 'practice',
      mode: 'latihan',
      isPremium: true,
      count: 4,
    });
    const ex = fx.ws.startSession('uid_owner', {
      program: 'cpns',
      type: 'exam',
      examId: 'cpns-mini',
      isPremium: false,
      count: 4,
      durationMin: 15,
    });
    const psid = p.session.id;
    const esid = ex.session.id;
    const q0 = p.session.questions[0].id;

    // Cross-account access must return 403 everywhere
    assert.equal(fx.ws.getSession('uid_intruder', psid).status, 403);
    assert.equal(fx.ws.submitAnswerInSession('uid_intruder', psid, { questionId: q0, selectedIndex: 0 }).status, 403);
    assert.equal(fx.ws.navigateSession('uid_intruder', psid, { currentIndex: 1 }).status, 403);
    assert.equal(fx.ws.toggleFlagInSession('uid_intruder', psid, q0, { flag: true }).status, 403);
    assert.equal(fx.ws.syncSessionBatch('uid_intruder', psid, { ops: [] }).status, 403);
    assert.equal(fx.ws.abandonSession('uid_intruder', psid).status, 403);
    assert.equal(fx.ws.finishSession('uid_intruder', psid).status, 403);

    // Owner dashboard sees activeExams & activePractices; intruder sees none
    const dashOwner = fx.ws.buildDashboardPayload({ ownerUid: 'uid_owner', displayName: 'Owner', program: 'cpns', isPremium: true });
    assert.equal(dashOwner.activeExams.length, 1);
    assert.equal(dashOwner.activeExams[0].id, esid);
    assert.equal(dashOwner.activePractices.length, 1);
    assert.equal(dashOwner.activePractices[0].id, psid);

    const dashIntruder = fx.ws.buildDashboardPayload({ ownerUid: 'uid_intruder', displayName: 'Other', program: 'cpns', isPremium: false });
    assert.equal(dashIntruder.activeExams.length, 0);
    assert.equal(dashIntruder.activePractices.length, 0);

    // Cannot abandon active exam (400)
    const abEx = fx.ws.abandonSession('uid_owner', esid);
    assert.equal(abEx.ok, false);
    assert.equal(abEx.status, 400);

    // Can abandon unfinished practice cleanly
    const abPr = fx.ws.abandonSession('uid_owner', psid);
    assert.equal(abPr.ok, true);
    assert.equal(abPr.abandoned, true);
    const dashAfter = fx.ws.buildDashboardPayload({ ownerUid: 'uid_owner', displayName: 'Owner', program: 'cpns', isPremium: true });
    assert.equal(dashAfter.activePractices.length, 0);
    assert.equal(dashAfter.activeExams.length, 1);
  } finally {
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('CAT 3.0 — HTTP asset scoping: cat3-theme.css on workspace & guest gratis, NOT on /', async () => {
  const fx = makeFixture('la-cat3-http-');
  const { app } = createApp({ resultsStore: fx.resultsStore, workspaceService: fx.ws });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const get = (p) =>
    new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}${p}`, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }).on('error', reject);
    });

  try {
    // Public homepage MUST stay untouched (no cat3-theme.css)
    const home = await get('/');
    assert.equal(home.status, 200);
    assert.equal(home.body.includes('cat3-theme.css'), false, 'Public homepage / must NOT load cat3-theme.css');

    // Workspace routes MUST load cat3-theme.css
    for (const r of ['/dashboard', '/latihan', '/ujian', '/belajar', '/hasil', '/akun', '/sekolah']) {
      const res = await get(r);
      assert.equal(res.status, 200, `${r} should return 200`);
      assert.equal(res.body.includes('cat3-theme.css'), true, `${r} should include cat3-theme.css`);
    }

    // Guest gratis preview MUST inject cat3-theme.css, cat-storage.js, cat-ui.js, gratis-enhance.js
    const gratis = await get('/?preview=gratis');
    assert.equal(gratis.status, 200);
    assert.equal(gratis.body.includes('cat3-theme.css'), true);
    assert.equal(gratis.body.includes('cat-storage.js'), true);
    assert.equal(gratis.body.includes('cat-ui.js'), true);
    assert.equal(gratis.body.includes('gratis-enhance.js'), true);
  } finally {
    server.close();
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});
