'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGasRuntime } = require('../gas-runtime');
const qb = require('../lib/question-bank');
const arch = require('../lib/question-architecture');
const { createWorkspaceService } = require('../lib/workspace-service');
const { buildNavPayload } = require('../lib/navigation-config');

test('Ekspansi bank soal CPNS mencapai 1.086 soal unik tanpa regresi tes lama', () => {
  const gas = createGasRuntime();
  const legacyOnly = qb.loadStructuredBank(gas);
  assert.equal(legacyOnly.length, 206, 'Default loadStructuredBank harus tetap 206');

  const expansion = qb.loadExpansionQuestions();
  assert.equal(expansion.length, 550, 'Ekspansi baru harus tepat 550 soal');

  const expByCat = expansion.reduce((acc, q) => {
    acc[q.category] = (acc[q.category] || 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(expByCat, { TWK: 150, TIU: 175, TKP: 225 });

  const publishedAll = qb.loadStructuredBank(gas, { includeExpansion: true });
  assert.equal(publishedAll.length, 756, 'Total soal terbit untuk peserta aktif harus 756');

  const allWithReview = qb.loadStructuredBank(gas, { includeReviewCandidates: true, includeExpansion: true });
  assert.equal(allWithReview.length, 1086, 'Total keseluruhan bank soal CPNS harus 1.086');

  const byCat = allWithReview.reduce((acc, q) => {
    acc[q.category] = (acc[q.category] || 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(byCat, { TWK: 302, TIU: 347, TKP: 437 });

  const dups = arch.findNearDuplicates(allWithReview, { threshold: 0.72 });
  assert.equal(dups.exact.length, 0, 'Tidak boleh ada soal duplikat persis di seluruh 1.086 soal');

  for (const q of expansion) {
    assert.equal(q.status, 'published');
    assert.equal(arch.validateStandardQuestion(q).valid, true, `Soal ${q.id} tidak valid`);
  }
});

test('Mini Try Out SKD Harian terbuka gratis setiap hari sedangkan paket lain khusus Premium', () => {
  const gas = createGasRuntime();
  const memAttempts = [];
  const memSessions = [];
  const resultsStore = {
    loadAttempts: () => memAttempts,
    saveAttempt: (a) => { memAttempts.push(a); return a; },
    listSessions: () => memSessions,
    saveSession: (s) => { memSessions.push(s); return s; },
    getSessionById: (id) => memSessions.find((s) => s.id === id) || null,
    getUserProgress: () => ({ freeAnsweredCount: 10, seenIds: [] }),
    saveUserProgress: () => ({}),
    getSavedQuestions: () => [],
    getWrongBank: () => [],
  };
  const ws = createWorkspaceService({
    resultsStore,
    getCpnsBank: () => qb.loadStructuredBank(gas, { includeExpansion: true }),
    pppkStore: { loadBank: () => [] },
    schoolStore: { loadBank: () => [] },
  });

  const catalog = ws.getExamCatalog('cpns', { isPremium: false });
  const mini = catalog.find((e) => e.id === 'cpns-mini');
  const fullCat = catalog.find((e) => e.id === 'cpns-cat-skd');
  assert.ok(mini, 'cpns-mini wajib tersedia');
  assert.equal(mini.premiumOnly, false);
  assert.equal(mini.locked, false);
  assert.equal(mini.questionCount, 10);
  assert.equal(mini.durationMin, 10);
  assert.match(mini.title, /Mini Try Out SKD Harian/i);

  assert.ok(fullCat, 'cpns-cat-skd wajib tersedia');
  assert.equal(fullCat.premiumOnly, true);
  assert.equal(fullCat.locked, true);

  const started = ws.startExamSession({
    program: 'cpns',
    examId: 'cpns-mini',
    userId: 'free-user-test',
    isPremium: false,
  });
  assert.equal(started.ok, true, 'Pengguna gratis tetap bisa memulai Mini Try Out SKD Harian');
  assert.equal(started.questions.length, 10);

  const blocked = ws.startExamSession({
    program: 'cpns',
    examId: 'cpns-cat-skd',
    userId: 'free-user-test',
    isPremium: false,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'PREMIUM_REQUIRED');
});

test('Navigasi utama jelas membedakan Materi, Latihan, dan Try Out serta menandai emas Premium', () => {
  const nav = buildNavPayload({ path: '/ujian', program: 'cpns', isAuthenticated: true, isPremium: false });
  const mainGroup = nav.sidebarGroups.find((g) => g.label === 'MENU UTAMA');
  assert.ok(mainGroup);
  const labels = mainGroup.items.map((i) => i.label);
  assert.ok(labels.includes('Materi Belajar'));
  assert.ok(labels.includes('Latihan Soal'));
  assert.ok(labels.includes('Try Out & Ujian'));

  const akunGroup = nav.sidebarGroups.find((g) => g.label === 'AKUN');
  const premItem = akunGroup.items.find((i) => i.id === 'premium');
  assert.ok(premItem);
  assert.equal(premItem.isPremiumGold, true);
});
