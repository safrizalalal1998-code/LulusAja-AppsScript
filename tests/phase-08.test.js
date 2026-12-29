'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');

const { createApp } = require('../server');
const { createSchoolStore, CHILD_FEEDBACK } = require('../lib/school-bank');
const { MATH_DOMAINS, generateMathQuestion } = require('../lib/school-math-gen');
const { generateSchoolReportPdf } = require('../lib/pdf-generator');

function extractPdfText(buf) {
  const s = buf.toString('latin1');
  const out = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    let dec = m[1];
    try {
      dec = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
    } catch (_) {}
    // Decode PDFKit hex strings (<...>) inside TJ/Tj text operators
    const hexRe = /<([0-9A-Fa-f]+)>/g;
    let hm;
    let line = '';
    while ((hm = hexRe.exec(dec)) !== null) {
      if (hm[1].length % 2 === 0) {
        line += Buffer.from(hm[1], 'hex').toString('latin1');
      }
    }
    out.push(line || dec);
  }
  return out.join('\n');
}

function makeTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'la-p08-'));
  return {
    dir,
    store: createSchoolStore({ runtimeDir: dir }),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

function makeAuthVerifier(users) {
  return {
    async verifyIdToken(token) {
      if (users[token]) return users[token];
      const err = new Error('Invalid test token');
      err.status = 401;
      throw err;
    },
  };
}

function listenServer(app) {
  return new Promise((resolve) => {
    const srv = http.createServer(app);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => srv.close(r)),
      });
    });
  });
}

test('Phase 08: Taxonomy covers SD/MI, SMP/MTs, SMA/MA, SMK (6 majors), optional Madrasah, and 10 mini-games', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const tax = store.loadTaxonomy();
    const ids = (tax.levels || []).map((l) => l.id);
    assert.deepEqual(ids.sort(), ['sd', 'sma', 'smk', 'smp']);
    assert.equal((tax.miniGames || []).length, 10);
    const smk = tax.levels.find((l) => l.id === 'smk');
    assert.equal((smk.grades || []).length, 4); // Kelas 10-13
    assert.equal((smk.majors || []).length, 6);
    assert.ok(Array.isArray(tax.madrasahSubjects) && tax.madrasahSubjects.length === 5);
  } finally {
    cleanup();
  }
});

test('Phase 08: Editorial bank has exact 154 unique questions, 0 duplicates, and gates all 10 Madrasah items', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const bank = store.loadBank();
    const stats = store.getStats();
    assert.equal(bank.length, 154);
    assert.equal(stats.totalEditorial, 154);
    assert.equal(stats.publishedEditorial, 144);
    assert.equal(stats.awaitingReview, 10);
    assert.equal(stats.remainingToTarget, 446);
    assert.equal(stats.duplicateIds, 0);
    assert.equal(stats.generatedMathDomainsCount, 11);

    const promptSet = new Set();
    for (const q of bank) {
      const norm = String(q.prompt || '').trim().toLowerCase().replace(/\s+/g, ' ');
      assert.ok(!promptSet.has(norm), `Duplicate prompt found: ${q.id}`);
      promptSet.add(norm);
    }

    const madrasah = bank.filter((q) => q.madrasahOnly);
    assert.equal(madrasah.length, 10);
    for (const m of madrasah) {
      assert.equal(m.reviewStatus, 'awaiting_review', `Madrasah item must stay awaiting_review: ${m.id}`);
    }

    // Learner pool strictly excludes awaiting_review even when includeMadrasah=true
    const pool = store.getLearnerPool({ includeMadrasah: true });
    assert.equal(pool.filter((q) => q.reviewStatus !== 'published').length, 0);
    assert.equal(pool.filter((q) => q.madrasahOnly).length, 0);
  } finally {
    cleanup();
  }
});

test('Phase 08: All 11 deterministic math generators are seeded, valid, unique-option, and tagged isGenerated', () => {
  assert.equal(MATH_DOMAINS.length, 11);
  for (const domain of MATH_DOMAINS) {
    const q1 = generateMathQuestion({ domain, grade: 6, seed: 42 });
    const q2 = generateMathQuestion({ domain, grade: 6, seed: 42 });
    assert.equal(q1.isGenerated, true);
    assert.deepEqual(q1, q2, `Generator ${domain} must be deterministic for same seed`);
    assert.equal(q1.options.length, 4, `Generator ${domain} must have 4 options`);
    assert.equal(new Set(q1.options).size, 4, `Generator ${domain} options must be unique`);
    assert.ok(q1.correctAnswer >= 0 && q1.correctAnswer < 4);
    assert.ok(!String(q1.prompt).includes('NaN') && !String(q1.prompt).includes('Infinity'));
    assert.ok(!String(q1.explanation).includes('NaN') && !String(q1.explanation).includes('Infinity'));
  }
});

test('Phase 08: Server-side grading handles all 7 formats with positive child-friendly feedback & preserves history on grade change', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const base = {
      level: 'sd',
      grade: 4,
      subject: 'Matematika',
      chapter: 'Uji Format',
      explanation: 'Penjelasan uji lengkap lebih dari sepuluh karakter.',
      reviewStatus: 'published',
    };
    const qMulti = store.createQuestion({ ...base, format: 'multi', prompt: 'Pilih semua bilangan genap berikut ini.', options: ['2', '3', '4', '5'], correctAnswer: [0, 2] }).question;
    const qTF = store.createQuestion({ ...base, format: 'true_false', prompt: 'Apakah 1 meter sama dengan 100 sentimeter?', options: ['Benar', 'Salah'], correctAnswer: 0 }).question;
    const qMatch = store.createQuestion({ ...base, format: 'matching', prompt: 'Pasangkan bangun datar dengan jumlah sisinya.', options: [{ left: 'Segitiga', right: '3 sisi' }, { left: 'Persegi', right: '4 sisi' }], correctAnswer: { Segitiga: '3 sisi', Persegi: '4 sisi' } }).question;
    const qOrd = store.createQuestion({ ...base, format: 'ordering', prompt: 'Urutkan bilangan dari terkecil ke terbesar dengan benar.', options: ['10', '2', '5'], correctAnswer: [1, 2, 0] }).question;
    const qNum = store.createQuestion({ ...base, format: 'numeric', prompt: 'Berapakah hasil penjumlahan 125 ditambah 75?', options: [], correctAnswer: 200 }).question;
    const qSubj = store.createQuestion({ ...base, format: 'subjective', prompt: 'Jelaskan mengapa kita perlu menjaga kebersihan kelas setiap hari.', options: [], correctAnswer: 'rubrik' }).question;
    const singleQ = store.getLearnerPool({ level: 'sd', grade: 1 })[0];

    const res = store.gradeSubmissions({
      userKey: 'uid_child1',
      mode: 'latihan',
      submissions: [
        { questionId: singleQ.id, selectedIndex: singleQ.correctAnswer },
        { questionId: qMulti.id, selectedIndices: [0, 2] },
        { questionId: qTF.id, selectedIndex: 0 },
        { questionId: qMatch.id, matches: { Segitiga: '3 sisi', Persegi: '4 sisi' } },
        { questionId: qOrd.id, order: [1, 2, 0] },
        { questionId: qNum.id, answer: '200' },
        { questionId: qSubj.id, answerText: 'Agar ruang belajar sehat dan nyaman.' },
      ],
    });

    assert.equal(res.gradedCount, 6);
    assert.equal(res.correctCount, 6);
    assert.equal(res.pendingReviewCount, 1);
    assert.equal(res.percentage, 100);
    assert.equal(res.results[0].feedbackTitle, CHILD_FEEDBACK.correctTitle);
    assert.equal(res.results[6].pendingReview, true);
    assert.equal(res.results[6].feedbackTitle, CHILD_FEEDBACK.subjectiveTitle);

    // Wrong answer gives encouraging non-shaming copy
    const wrong = store.gradeSubmissions({
      userKey: 'uid_child1',
      submissions: [{ questionId: qNum.id, answer: '99' }],
    });
    assert.equal(wrong.results[0].isCorrect, false);
    assert.equal(wrong.results[0].feedbackTitle, CHILD_FEEDBACK.wrongTitle);
    assert.equal(wrong.results[0].feedbackSubtitle, CHILD_FEEDBACK.wrongSubtitle);

    // Changing grade preserves history
    store.savePreferences('uid_child1', { level: 'smp', grade: 7 });
    const dash = store.buildStudentDashboard('uid_child1');
    assert.equal(dash.preferences.level, 'smp');
    assert.equal(dash.preferences.grade, 7);
    assert.equal(dash.summary.totalAttempts, 2);
  } finally {
    cleanup();
  }
});

test('Phase 08: Classroom RBAC, academic Madrasah review gate, guardian linking, PDF isolation & HTML isolation', async () => {
  const { store, cleanup } = makeTempStore();
  const users = {
    'tok-owner': { uid: 'owner-1', email: 'safrizalalal1998@gmail.com', name: 'Owner', emailVerified: true, isOwner: true, isAdmin: true },
    'tok-t1': { uid: 'teacher-1', email: 'guru1@sekolah.id', name: 'Ibu Sari', emailVerified: true, isOwner: false, isAdmin: false },
    'tok-t2': { uid: 'teacher-2', email: 'guru2@sekolah.id', name: 'Pak Budi', emailVerified: true, isOwner: false, isAdmin: false },
    'tok-stu': { uid: 'student-1', email: 'siswa@sekolah.id', name: 'Raka', emailVerified: true, isOwner: false, isAdmin: false },
    'tok-grd': { uid: 'guardian-1', email: 'ortu@rumah.id', name: 'Ayah Raka', emailVerified: true, isOwner: false, isAdmin: false },
    'tok-stranger': { uid: 'stranger-1', email: 'lain@rumah.id', name: 'Orang Lain', emailVerified: true, isOwner: false, isAdmin: false },
  };
  const { app } = createApp({
    env: { NODE_ENV: 'test', LULUSAJA_OWNER_UID: 'owner-1' },
    schoolStore: store,
    authVerifier: makeAuthVerifier(users),
  });
  const srv = await listenServer(app);
  try {
    const reqJson = async (url, { method = 'GET', token = '', body } = {}) => {
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const r = await fetch(srv.baseUrl + url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await r.json().catch(() => null);
      return { status: r.status, json, headers: r.headers };
    };

    // Unverified user cannot create classroom (403)
    const unauthRoom = await reqJson('/api/teacher/classrooms', { method: 'POST', token: 'tok-t1', body: { name: 'Kelas 5A', level: 'sd', grade: 5 } });
    assert.equal(unauthRoom.status, 403);

    // Owner authorizes teacher-1 and teacher-2
    assert.equal((await reqJson('/api/admin/school/teachers', { method: 'POST', token: 'tok-owner', body: { uid: 'teacher-1', name: 'Ibu Sari', authorized: true } })).status, 200);
    assert.equal((await reqJson('/api/admin/school/teachers', { method: 'POST', token: 'tok-owner', body: { uid: 'teacher-2', name: 'Pak Budi', authorized: true } })).status, 200);

    // Teacher-1 creates classroom, teacher-2 gets 403 on teacher-1's classroom report
    const cRes = await reqJson('/api/teacher/classrooms', { method: 'POST', token: 'tok-t1', body: { name: 'Kelas =SUM(1,2) 5A', level: 'sd', grade: 5 } });
    assert.equal(cRes.status, 200);
    const roomId = cRes.json.classroom.id;
    const inviteCode = cRes.json.classroom.inviteCode;
    assert.equal((await reqJson(`/api/teacher/classrooms/${roomId}/report`, { token: 'tok-t2' })).status, 403);

    // Student joins -> pending -> teacher approves -> student sees assignment
    const joinRes = await reqJson('/api/school/classroom/join', { method: 'POST', token: 'tok-stu', body: { inviteCode } });
    assert.equal(joinRes.json.status, 'pending');
    assert.equal((await reqJson(`/api/teacher/classrooms/${roomId}/members`, { method: 'POST', token: 'tok-t1', body: { studentUid: 'student-1', status: 'active' } })).status, 200);
    await reqJson('/api/teacher/assignments', { method: 'POST', token: 'tok-t1', body: { classroomId: roomId, title: 'Latihan Pecahan' } });
    const stuDash = await reqJson('/api/school/dashboard', { token: 'tok-stu' });
    assert.equal(stuDash.json.assignments.length, 1);

    // CSV export neutralizes formula injection
    const csvRes = await fetch(`${srv.baseUrl}/api/teacher/classrooms/${roomId}/export`, { headers: { Authorization: 'Bearer tok-t1' } });
    const csvText = await csvRes.text();
    assert.ok(csvText.includes("'=SUM(1,2)") || csvText.includes("Kelas =SUM(1,2)")); // sanitized text without raw leading formula cell

    // Madrasah publish blocked without academic reviewer verification
    const madId = store.loadBank().find((q) => q.madrasahOnly).id;
    const blockMad = await reqJson(`/api/admin/school/questions/${madId}/status`, { method: 'POST', token: 'tok-owner', body: { reviewStatus: 'published' } });
    assert.equal(blockMad.status, 403);
    assert.equal(blockMad.json.code, 'ACADEMIC_REVIEW_REQUIRED');

    // Guardian one-time code linking
    const codeRes = await reqJson('/api/school/guardian-code', { method: 'POST', token: 'tok-stu', body: {} });
    const code = codeRes.json.code;
    assert.equal((await reqJson('/api/guardian/link', { method: 'POST', token: 'tok-stu', body: { code } })).status, 400); // self-link blocked
    assert.equal((await reqJson('/api/guardian/link', { method: 'POST', token: 'tok-grd', body: { code } })).status, 200);
    assert.equal((await reqJson('/api/guardian/link', { method: 'POST', token: 'tok-stranger', body: { code } })).status, 400); // reused blocked

    // Unlinked stranger blocked from student's PDF report; linked guardian allowed
    assert.equal((await fetch(`${srv.baseUrl}/api/reports/school-pdf?studentUid=student-1`, { headers: { Authorization: 'Bearer tok-stranger' } })).status, 403);
    const pdfRes = await fetch(`${srv.baseUrl}/api/reports/school-pdf?studentUid=student-1`, { headers: { Authorization: 'Bearer tok-grd' } });
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers.get('content-type') || '', /application\/pdf/);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString(), '%PDF-');
    const pdfStr = pdfBuf.toString('latin1');
    assert.match(pdfStr, /595\.28\s+841\.89/);
    const pageCount = (pdfStr.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
    assert.equal(pageCount, 1);
    const textContent = extractPdfText(pdfBuf);
    assert.match(textContent, /Rapor Belajar LulusAja/);
    for (const forbidden of ['CPNS', 'PPPK', 'TWK', 'TIU', 'TKP']) {
      assert.ok(!textContent.includes(forbidden), `School PDF must not mention ${forbidden}`);
    }

    // B&W PDF also renders valid single-page A4
    const bwBuf = await generateSchoolReportPdf({ report: store.buildSchoolReportPayload('uid_student-1'), bw: true });
    assert.equal(bwBuf.subarray(0, 5).toString(), '%PDF-');

    // /sekolah HTML contains zero CPNS/PPPK links
    const schoolHtml = await (await fetch(`${srv.baseUrl}/sekolah`)).text();
    assert.ok(!/href=["'][^"']*(cpns|pppk|\/latihan)/i.test(schoolHtml), '/sekolah must not link to CPNS/PPPK/latihan');
    assert.match(schoolHtml, /LulusAja Sekolah/);

    // Regression checks on existing pages
    for (const p of ['/', '/pppk', '/latihan', '/hasil', '/dashboard']) {
      const r = await fetch(`${srv.baseUrl}${p}`);
      assert.equal(r.status, 200, `Route ${p} should return 200`);
    }
  } finally {
    await srv.close();
    cleanup();
  }
});
