'use strict';

// Phase 08.1–08.3 Automated Acceptance Tests
// Verifies:
//   1. Centralized navigation config (exact 5 mobile items, 3 desktop groups, role/program isolation)
//   2. REQUIRED ACCEPTANCE TEST: 4-question practice session (3 correct, 1 incorrect) =>
//        1 completed session, 4 answered questions, 75% accuracy, 1 history entry, 1 wrong question
//   3. Exam mode: key stripping while active, server-authoritative deadline, duplicate finish protection,
//      cross-user 403 isolation, Free vs Premium entitlement gating
//   4. Program change preserves history; separate bookmarks/notes/material progress
//   5. All workspace page routes return HTTP 200

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const { buildNavigation } = require('../lib/navigation-config');
const { createResultsStore } = require('../lib/results-service');
const { createWorkspaceService } = require('../lib/workspace-service');
const { createApp } = require('../server');
const { loadStructuredBank } = require('../lib/question-bank');
const { createGasRuntime } = require('../gas-runtime');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('Phase 08.1 — centralized navigation config has exact 5 mobile destinations and 3 desktop groups', () => {
  const guest = buildNavigation({ authenticated: false, role: 'guest', program: 'cpns', isPremium: false, activeRoute: 'dashboard' });
  assert.equal(guest.mobileBottom.length, 5);
  assert.deepEqual(guest.mobileBottom.map((x) => x.label), ['Beranda', 'Materi', 'Latihan', 'Try Out', 'Hasil']);
  assert.deepEqual(guest.desktopGroups.map((g) => g.label), ['MENU UTAMA', 'PERKEMBANGAN', 'AKUN']);
  assert.deepEqual(guest.desktopGroups[0].items.map((x) => x.label), ['Dashboard', 'Materi Belajar', 'Latihan Soal', 'Try Out & Ujian', 'Hasil dan Analisis']);
  assert.deepEqual(guest.desktopGroups[1].items.map((x) => x.label), ['Rencana Belajar', 'Soal Tersimpan', 'Buku Kesalahan', 'Pencapaian']);
  assert.equal(guest.isAdmin, false);

  const adminPppk = buildNavigation({ authenticated: true, role: 'owner', program: 'pppk', isPremium: true, activeRoute: 'belajar' });
  assert.equal(adminPppk.isAdmin, true);
  assert.ok(adminPppk.accountDropdown.some((x) => x.label === 'Panel Admin'));
  assert.ok(adminPppk.mobileBottom.every((x) => x.href.includes('program=pppk')));
  assert.deepEqual(
    adminPppk.accountDropdown.slice(0, 6).map((x) => x.label),
    ['Profil Saya', 'Paket dan Langganan', 'Riwayat Transaksi', 'Pengaturan', 'Keamanan Akun', 'Pusat Bantuan']
  );

  const pub = guest.publicNav.find((x) => x.id === 'program');
  assert.ok(pub && Array.isArray(pub.children));
  assert.deepEqual(pub.children.map((c) => c.label), ['CPNS', 'PPPK', 'Sekolah']);
});

test('Phase 08.3 — REQUIRED ACCEPTANCE: 4-question practice session (3 right, 1 wrong) = 1 session, 4 answered, 75% accuracy, 1 history entry, 1 wrong for review', () => {
  const dir = makeTempDir('la-p083-');
  const resultsStore = createResultsStore(path.join(dir, 'results'));
  const gas = createGasRuntime();
  const cpnsBank = loadStructuredBank(gas).filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published' && (q.category === 'TWK' || q.category === 'TIU'));
  assert.ok(cpnsBank.length >= 4, 'Need at least 4 published binary CPNS questions');
  const pickedRaw = cpnsBank.slice(0, 4);

  const ws = createWorkspaceService({
    runtimeDir: path.join(dir, 'ws'),
    resultsStore,
    getCpnsBank: () => cpnsBank,
  });

  const started = ws.startSession('uid_learner_a', {
    program: 'cpns',
    type: 'practice',
    mode: 'latihan',
    isPremium: true,
    questionIds: pickedRaw.map((q) => q.id),
    count: 4,
  });
  assert.equal(started.ok, true);
  const sid = started.session.id;

  // Verify answer keys are stripped from session questions
  for (const q of started.session.questions) {
    assert.equal(q.answerIndex, undefined);
    assert.equal(q.correctIndex, undefined);
    assert.equal(q.explanation, undefined);
  }

  // Answer 3 correctly, 1 incorrectly — immediate feedback must NOT create history entries yet!
  for (let i = 0; i < 4; i++) {
    const raw = pickedRaw[i];
    const bestIdx = Number(raw.correctAnswerIndex);
    const chosenIdx = i < 3 ? bestIdx : (bestIdx + 1) % raw.options.length;
    const ans = ws.submitAnswerInSession('uid_learner_a', sid, { questionId: raw.id, selectedIndex: chosenIdx });
    assert.equal(ans.ok, true);
    assert.equal(ans.feedback.isCorrect, i < 3);
  }

  // Before finishing, history must STILL have 0 completed entries!
  assert.equal(resultsStore.listUserAttempts('uid_learner_a', { program: 'cpns' }).total, 0);

  // Finish session
  const done = ws.finishSession('uid_learner_a', sid, { displayName: 'Budi Uji' });
  assert.equal(done.ok, true);
  assert.equal(done.alreadyCompleted, false);
  assert.equal(done.summary.totalQuestions, 4);
  assert.equal(done.summary.answeredCount, 4);
  assert.equal(done.summary.correctCount, 3);
  assert.equal(done.summary.incorrectCount, 1);
  assert.equal(done.summary.accuracyPct, 75);

  // Duplicate finish must NOT create a second entry!
  const dup = ws.finishSession('uid_learner_a', sid, { displayName: 'Budi Uji' });
  assert.equal(dup.ok, true);
  assert.equal(dup.alreadyCompleted, true);
  assert.equal(dup.attemptId, done.attemptId);

  // History has EXACTLY 1 entry!
  const hist = resultsStore.listUserAttempts('uid_learner_a', { program: 'cpns' });
  assert.equal(hist.total, 1);

  // Dashboard summary reflects exact real stats: 1 completed session, 4 answered, 75% accuracy, 1 wrong
  const dash = ws.buildDashboardPayload({ ownerUid: 'uid_learner_a', displayName: 'Budi Uji', program: 'cpns', isPremium: true });
  assert.equal(dash.summary.completedSessions, 1);
  assert.equal(dash.summary.totalQuestionsAnswered, 4);
  assert.equal(dash.summary.avgAccuracy, 75);
  assert.equal(dash.summary.wrongCount, 1);
  assert.equal(dash.recentResults.length, 1);

  // Wrong question available for review
  const wrongIds = ws.getIncorrectQuestionIds('uid_learner_a', 'cpns');
  assert.equal(wrongIds.size, 1);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('Phase 08.3 — exam mode hides keys, enforces ownership, and preserves history on program change', () => {
  const dir = makeTempDir('la-p083-ex-');
  const resultsStore = createResultsStore(path.join(dir, 'results'));
  const gas = createGasRuntime();
  const cpnsBank = loadStructuredBank(gas).filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');
  const ws = createWorkspaceService({
    runtimeDir: path.join(dir, 'ws'),
    resultsStore,
    getCpnsBank: () => cpnsBank,
  });

  // Free user blocked from Premium-only CAT full simulation
  const locked = ws.startSession('uid_free', {
    program: 'cpns',
    type: 'exam',
    examId: 'cpns-cat-skd',
    isPremium: false,
    count: 110,
    durationMin: 100,
  });
  assert.equal(locked.ok, false);
  assert.equal(locked.status, 403);

  // Allowed mini exam
  const ex = ws.startSession('uid_free', {
    program: 'cpns',
    type: 'exam',
    examId: 'cpns-mini',
    isPremium: false,
    count: 4,
    durationMin: 10,
  });
  assert.equal(ex.ok, true);
  assert.ok(ex.session.deadlineAt > Date.now());

  // Exam answer MUST NOT leak correctness or explanation
  const q0 = ex.session.questions[0];
  const saved = ws.submitAnswerInSession('uid_free', ex.session.id, { questionId: q0.id, selectedIndex: 0 });
  assert.equal(saved.ok, true);
  assert.equal(saved.feedback, undefined);

  // Cross-user access denied
  const stolen = ws.getSession('uid_other', ex.session.id);
  assert.equal(stolen.ok, false);
  assert.equal(stolen.status, 403);

  // Refresh recovery returns saved answer
  const recovered = ws.getSession('uid_free', ex.session.id);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.session.answers[q0.id].selectedIndex, 0);

  // Finish exam & switch program — history MUST remain intact
  ws.finishSession('uid_free', ex.session.id, { displayName: 'Siti' });
  ws.savePreferences('uid_free', { activeProgram: 'pppk', onboardingCompleted: true });
  assert.equal(resultsStore.listUserAttempts('uid_free', { program: 'cpns' }).total, 1);

  // Separate bookmarks, notes & material progress
  const b1 = ws.toggleBookmark('uid_free', { program: 'cpns', kind: 'material', itemId: 'MAT-CPNS-TWK-01', title: 'TWK' });
  assert.equal(b1.bookmarked, true);
  const n1 = ws.saveNote('uid_free', { program: 'cpns', kind: 'material', itemId: 'MAT-CPNS-TWK-01', title: 'TWK', text: 'Catatan penting' });
  assert.equal(n1.text, 'Catatan penting');
  const p1 = ws.recordMaterialProgress('uid_free', { program: 'cpns', materialId: 'MAT-CPNS-TWK-01', completed: true });
  assert.equal(p1.activity.completed, true);
  assert.equal(ws.listBookmarks('uid_free', { program: 'cpns', kind: 'material' }).length, 1);
  assert.equal(ws.listNotes('uid_free', { program: 'cpns', kind: 'material' }).length, 1);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('Phase 08.1–08.3 — all workspace routes and /api/nav-config return HTTP 200', async () => {
  const dir = makeTempDir('la-p083-http-');
  const resultsStore = createResultsStore(path.join(dir, 'results'));
  const gas = createGasRuntime();
  const ws = createWorkspaceService({
    runtimeDir: path.join(dir, 'ws'),
    resultsStore,
    getCpnsBank: () => loadStructuredBank(gas),
  });
  const { app } = createApp({ resultsStore, workspaceService: ws });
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
    for (const route of ['/', '/dashboard', '/belajar', '/latihan', '/ujian', '/hasil', '/akun', '/pppk', '/sekolah', '/admin']) {
      const r = await get(route);
      assert.equal(r.status, 200, `${route} should return 200`);
    }
    const idx = await get('/');
    assert.ok(idx.body.includes('Program Belajar'), 'Public nav should include Program Belajar dropdown');
    const nav = await get('/api/nav-config?program=cpns&active=dashboard');
    assert.equal(nav.status, 200);
    const parsed = JSON.parse(nav.body);
    assert.equal(parsed.mobileBottom.length, 5);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
