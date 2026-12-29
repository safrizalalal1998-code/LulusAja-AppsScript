// LulusAja 2.0 — Phase 08.3 Practice Center (Pusat Latihan Soal)
// Enforces SINGLE-SESSION tracking:
//   Answering 4 questions (3 right, 1 wrong) commits EXACTLY 1 completed session,
//   4 answered questions, 75% accuracy, 1 history entry, and 1 wrong question for review.
(function () {
  'use strict';
  const sh = () => window.LulusAjaShell;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => sh().esc(v);
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];

  const MODES = [
    { id: 'harian', label: 'Latihan Harian' },
    { id: 'bank', label: 'Bank Soal' },
    { id: 'kategori', label: 'Per Kategori' },
    { id: 'topik', label: 'Per Topik' },
    { id: 'cepat', label: 'Latihan Cepat' },
    { id: 'bertingkat', label: 'Bertingkat' },
    { id: 'acak', label: 'Acak' },
    { id: 'kelemahan', label: 'Latihan Kelemahan' },
    { id: 'peningkatan_skor', label: 'Peningkatan Skor' },
    { id: 'kecepatan', label: 'Kecepatan' },
    { id: 'sulit', label: 'Soal Sulit' },
    { id: 'belum_dikerjakan', label: 'Belum Dikerjakan' },
    { id: 'tantangan_harian', label: 'Tantangan Harian' },
    { id: 'ulang', label: 'Ulangi Soal Salah' },
    { id: 'favorit', label: 'Soal Favorit' },
    { id: 'mandiri', label: 'Buat Sendiri' },
  ];

  const ADAPTIVE_CPNS_MODES = new Set(['kelemahan', 'peningkatan_skor', 'kecepatan', 'sulit', 'belum_dikerjakan', 'ulang', 'tantangan_harian']);

  const CATEGORIES = {
    cpns: ['TWK', 'TIU', 'TKP'],
    pppk: ['Kompetensi Teknis', 'Manajerial', 'Sosial Kultural', 'Wawancara'],
    school: ['Matematika', 'Bahasa Indonesia', 'IPAS', 'Bahasa Inggris'],
  };

  const state = {
    program: 'cpns',
    mode: 'harian',
    session: null,
    curIdx: 0,
    picked: {},      // qid -> selectedIndex
    feedback: {},    // qid -> feedback object (from immediate check — NOT a history entry!)
    simpleExp: {},   // qid -> boolean
    bookmarks: new Set(),
    notes: {},       // qid -> text
    reportingQid: '',
    timerHandle: null,
    secondsLeft: 0,
    finishing: false,
    adaptiveReason: '',
  };

  function showAlert(msg, isErr) {
    const el = $('latAlert');
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isErr ? '#dc2626' : '#047857';
    el.style.color = isErr ? '#991b1b' : '#065f46';
    setTimeout(() => { el.hidden = true; }, 4000);
  }

  function populateCategories() {
    const list = CATEGORIES[state.program] || [];
    const cur = $('latCategory').value;
    $('latCategory').innerHTML = '<option value="">Semua Kategori</option>' + list.map((c) => `<option value="${esc(c)}"${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');
  }

  function renderModes() {
    $('latModesGrid').innerHTML = MODES.map(
      (m) => `<button type="button" data-pmode="${m.id}" class="la-btn la-btn-sm shrink-0 ${state.mode === m.id ? 'la-btn-navy' : ''}">${esc(m.label)}</button>`
    ).join('');
    $('latModesGrid').querySelectorAll('[data-pmode]').forEach((b) =>
      b.addEventListener('click', () => {
        state.mode = b.dataset.pmode;
        if (state.mode === 'cepat') $('latCount').value = '5';
        renderModes();
      })
    );
  }

  function stopTimer() {
    if (state.timerHandle) { clearInterval(state.timerHandle); state.timerHandle = null; }
  }

  function startOptionalTimer(minutes) {
    stopTimer();
    if (!minutes) return;
    state.secondsLeft = Math.round(minutes * 60);
    state.timerHandle = setInterval(() => {
      state.secondsLeft = Math.max(0, state.secondsLeft - 1);
      const tEl = document.getElementById('latTimerPill');
      if (tEl) {
        const m = Math.floor(state.secondsLeft / 60);
        const s = state.secondsLeft % 60;
        tEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      }
      if (state.secondsLeft <= 0) {
        stopTimer();
        finishPracticeSession();
      }
    }, 1000);
  }

  async function loadUserMeta() {
    try {
      const [bm, nt] = await Promise.all([
        sh().apiFetch(`/api/workspace/bookmarks?program=${state.program}&kind=question`),
        sh().apiFetch(`/api/workspace/notes?program=${state.program}&kind=question`),
      ]);
      state.bookmarks = new Set((bm.items || []).map((x) => x.itemId));
      state.notes = {};
      (nt.items || []).forEach((n) => { state.notes[n.itemId] = n.text; });
    } catch (_) {}
  }

  async function startSession(override = {}) {
    try {
      const count = Number(override.count || $('latCount').value) || 10;
      const timerMin = Number($('latTimerMin').value) || null;
      const activeMode = override.mode || state.mode;
      let chosenIds = override.questionIds || undefined;
      state.adaptiveReason = '';
      if (!chosenIds && state.program === 'cpns' && ADAPTIVE_CPNS_MODES.has(activeMode)) {
        try {
          const ad = await sh().apiFetch('/api/cpns/adaptive-practice', {
            method: 'POST',
            body: JSON.stringify({ mode: activeMode, count }),
          });
          if (ad && ad.ok) {
            state.adaptiveReason = ad.reason || '';
            const ids = (ad.items || []).map((x) => x.id).filter(Boolean);
            if (!ids.length) {
              showAlert(ad.reason || 'Belum ada soal yang cocok pada mode adaptif ini.', true);
              return;
            }
            chosenIds = ids;
          }
        } catch (_) {}
      }
      const res = await sh().apiFetch('/api/workspace/sessions/start', {
        method: 'POST',
        body: JSON.stringify({
          program: state.program,
          type: 'practice',
          mode: activeMode,
          category: override.category !== undefined ? override.category : $('latCategory').value,
          topic: $('latTopic').value.trim(),
          difficulty: $('latDifficulty').value,
          count: chosenIds ? chosenIds.length : count,
          durationMin: timerMin,
          questionIds: chosenIds,
        }),
      });
      state.session = res.session;
      state.curIdx = 0;
      state.picked = {};
      state.feedback = {};
      state.simpleExp = {};
      $('latSummary').hidden = true;
      $('latStage').hidden = false;
      $('latConfigCard').hidden = true;
      startOptionalTimer(timerMin);
      renderQuestion();
    } catch (e) {
      showAlert(e.message, true);
    }
  }

  function renderQuestion() {
    const ses = state.session;
    if (!ses || !ses.questions.length) return;
    const q = ses.questions[state.curIdx];
    const total = ses.questions.length;
    const fb = state.feedback[q.id] || null;
    const sel = state.picked[q.id];
    const isSimple = Boolean(state.simpleExp[q.id]);
    const isSaved = state.bookmarks.has(q.id);
    const checkedCount = Object.keys(state.feedback).length;

    const dots = ses.questions
      .map((item, i) => {
        const f = state.feedback[item.id];
        let bg = 'var(--card)', color = 'var(--ink)', border = 'var(--line)';
        if (f) {
          bg = f.isCorrect ? 'var(--em)' : '#dc2626';
          color = '#fff';
          border = bg;
        }
        if (i === state.curIdx) border = 'var(--navy)';
        return `<button type="button" data-qjump="${i}" class="w-9 h-9 rounded-lg text-xs font-extrabold border-2 cursor-pointer" style="background:${bg};color:${color};border-color:${border}">${i + 1}</button>`;
      })
      .join('');

    const opts = (q.options || [])
      .map((opt, i) => {
        let bg = 'var(--card)', border = 'var(--line)', color = 'var(--ink)', extra = '';
        if (fb) {
          if (i === fb.bestOptionIndex) { bg = '#ecfdf5'; border = '#047857'; color = '#065f46'; }
          else if (i === fb.selectedIndex && !fb.isCorrect) { bg = '#fef2f2'; border = '#dc2626'; color = '#991b1b'; }
          if (Array.isArray(fb.weights)) extra = `<span class="ml-auto text-xs font-extrabold">[${fb.weights[i]}]</span>`;
        } else if (sel === i) {
          bg = 'var(--em-soft)'; border = 'var(--em)';
        }
        return `<button type="button" data-popt="${i}" ${fb ? 'disabled' : ''} class="w-full text-left p-3.5 rounded-xl border flex gap-2.5 items-start min-h-[48px] cursor-pointer" style="background:${bg};border-color:${border};color:${color}"><strong class="shrink-0">${LETTERS[i] || i + 1}.</strong><span class="flex-1">${esc(opt)}</span>${extra}</button>`;
      })
      .join('');

    $('latStage').innerHTML =
      `<div class="la-card p-4 flex flex-wrap items-center justify-between gap-2">` +
      `<div class="flex flex-wrap gap-1.5">${dots}</div>` +
      `<div class="flex items-center gap-2">` +
      (state.secondsLeft > 0 ? `<span id="latTimerPill" class="la-tag" style="background:var(--navy);color:#fff">${String(Math.floor(state.secondsLeft / 60)).padStart(2, '0')}:${String(state.secondsLeft % 60).padStart(2, '0')}</span>` : '') +
      `<span class="text-xs font-bold" style="color:var(--muted)">${checkedCount}/${total} diperiksa</span>` +
      `<button type="button" id="latFinishEarly" class="la-btn la-btn-sm la-btn-lime">Selesai &amp; Simpan Sesi</button>` +
      `</div></div>` +
      (state.adaptiveReason ? `<div class="la-card px-4 py-2.5 text-xs font-semibold" style="background:var(--em-soft);color:var(--em);border-color:var(--em)">Rekomendasi adaptif: ${esc(state.adaptiveReason)}</div>` : '') +
      `<article class="la-card p-5 md:p-6 grid gap-4">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div class="flex flex-wrap items-center gap-2"><span class="la-tag" style="background:var(--navy);color:#fff">${esc(q.category)}</span><span class="la-tag" style="background:var(--em-soft);color:var(--em)">${esc(q.subcategory || q.category)}</span><span class="text-xs" style="color:var(--muted)">${esc(q.difficulty || 'sedang')}</span></div>` +
      `<span class="text-xs font-bold" style="color:var(--muted)">Soal ${state.curIdx + 1} / ${total}</span></div>` +
      `<h2 class="text-base md:text-lg font-bold m-0 leading-relaxed">${esc(q.text)}</h2>` +
      (q.svgAsset ? `<div class="p-3 rounded-xl border bg-white flex justify-center" style="border-color:var(--line)"><img src="${esc(q.svgAsset)}" alt="${esc(q.svgAlt || 'Ilustrasi diagram soal')}" class="max-h-56"></div>` : '') +
      `<div class="grid gap-2.5">${opts}</div>` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div class="flex gap-2">` +
      `<button type="button" id="latPrev" class="la-btn la-btn-sm" ${state.curIdx === 0 ? 'disabled' : ''}>← Sebelumnya</button>` +
      `<button type="button" id="latNext" class="la-btn la-btn-sm" ${state.curIdx >= total - 1 ? 'disabled' : ''}>Berikutnya →</button></div>` +
      (!fb
        ? `<button type="button" id="latCheck" class="la-btn la-btn-primary" ${sel === undefined ? 'disabled' : ''}>Periksa Jawaban</button>`
        : `<button type="button" id="latRetryQ" class="la-btn la-btn-sm">Coba Lagi</button>`) +
      `</div>` +
      (fb
        ? `<div class="p-4 rounded-2xl border grid gap-3" style="border-color:${fb.isCorrect ? '#86efac' : '#fecaca'};background:${fb.isCorrect ? '#f0fdf4' : '#fef2f2'}">` +
          `<div class="flex flex-wrap items-center justify-between gap-2">` +
          `<strong class="text-sm" style="color:${fb.isCorrect ? '#065f46' : '#991b1b'}">${fb.isCorrect ? 'Tepat! Jawaban terbaik.' : 'Belum tepat — pelajari langkahnya.'} (${fb.score}/${fb.maxScore})</strong>` +
          `<button type="button" id="latToggleSimple" class="la-btn la-btn-sm">${isSimple ? 'Pembahasan Lengkap' : 'Penjelasan Lebih Mudah'}</button></div>` +
          `<p class="text-xs md:text-sm m-0 leading-relaxed">${esc(isSimple ? fb.simpleExplanation : (fb.explanation || fb.shortExplanation))}</p>` +
          (fb.solutionSteps && !isSimple ? `<p class="text-xs m-0" style="color:var(--muted)"><strong>Langkah:</strong> ${esc(fb.solutionSteps)}</p>` : '') +
          `<div class="grid gap-1.5 pt-2 border-t" style="border-color:rgba(0,0,0,.08)">` +
          `<label class="text-[11px] font-bold" for="latQNote">Catatan Pribadi untuk Soal Ini</label>` +
          `<div class="flex gap-2"><input id="latQNote" class="la-input text-xs flex-1" value="${esc(state.notes[q.id] || '')}" placeholder="Tulis trik pengingat…"><button type="button" id="latSaveQNote" class="la-btn la-btn-sm">Simpan</button></div></div>` +
          `<div class="flex flex-wrap gap-2">` +
          `<button type="button" id="latBookmarkBtn" class="la-btn la-btn-sm">${isSaved ? '★ Tersimpan' : '☆ Simpan Soal'}</button>` +
          `<button type="button" id="latSimilarBtn" class="la-btn la-btn-sm">Soal Serupa</button>` +
          `<button type="button" id="latReportBtn" class="la-btn la-btn-sm">Laporkan Soal</button>` +
          (state.curIdx < total - 1
            ? `<button type="button" id="latGoNext" class="la-btn la-btn-sm la-btn-primary">Soal Berikutnya →</button>`
            : `<button type="button" id="latGoFinish" class="la-btn la-btn-sm la-btn-lime">Selesaikan &amp; Lihat Hasil Sesi</button>`) +
          `</div></div>`
        : '') +
      `</article>`;

    $('latStage').querySelectorAll('[data-qjump]').forEach((b) => b.addEventListener('click', () => { state.curIdx = Number(b.dataset.qjump); renderQuestion(); }));
    $('latStage').querySelectorAll('[data-popt]').forEach((b) => b.addEventListener('click', () => { state.picked[q.id] = Number(b.dataset.popt); renderQuestion(); }));
    $('latPrev').onclick = () => { state.curIdx--; renderQuestion(); };
    $('latNext').onclick = () => { state.curIdx++; renderQuestion(); };
    $('latFinishEarly').onclick = () => finishPracticeSession();
    $('latCheck')?.addEventListener('click', () => checkCurrent(q));
    $('latRetryQ')?.addEventListener('click', () => { delete state.feedback[q.id]; delete state.picked[q.id]; renderQuestion(); });
    $('latToggleSimple')?.addEventListener('click', () => { state.simpleExp[q.id] = !state.simpleExp[q.id]; renderQuestion(); });
    $('latGoNext')?.addEventListener('click', () => { state.curIdx++; renderQuestion(); });
    $('latGoFinish')?.addEventListener('click', () => finishPracticeSession());
    $('latSaveQNote')?.addEventListener('click', async () => {
      try {
        const text = $('latQNote').value;
        await sh().apiFetch('/api/workspace/notes', {
          method: 'POST',
          body: JSON.stringify({ program: state.program, kind: 'question', itemId: q.id, title: `${q.category} · ${q.id}`, text }),
        });
        state.notes[q.id] = text;
        showAlert('Catatan soal tersimpan.');
      } catch (e) { showAlert(e.message, true); }
    });
    $('latBookmarkBtn')?.addEventListener('click', async () => {
      try {
        const res = await sh().apiFetch('/api/workspace/bookmarks', {
          method: 'POST',
          body: JSON.stringify({ program: state.program, kind: 'question', itemId: q.id, title: q.text.slice(0, 80), category: q.category }),
        });
        if (res.bookmarked) state.bookmarks.add(q.id);
        else state.bookmarks.delete(q.id);
        renderQuestion();
      } catch (e) { showAlert(e.message, true); }
    });
    $('latSimilarBtn')?.addEventListener('click', async () => {
      try {
        const res = await sh().apiFetch(`/api/questions/similar/${encodeURIComponent(q.id)}`);
        const ids = (res.questions || res.items || []).map((x) => x.id).filter(Boolean);
        if (!ids.length) {
          showAlert('Belum ada soal serupa tambahan yang tersedia pada paket Anda.', true);
          return;
        }
        startSession({ mode: 'bank', questionIds: ids, count: ids.length });
      } catch (e) { showAlert(e.message, true); }
    });
    $('latReportBtn')?.addEventListener('click', () => {
      state.reportingQid = q.id;
      $('latReportQid').textContent = `Soal: ${q.id} (${q.category})`;
      $('latReportDialog').showModal();
    });
  }

  async function checkCurrent(q) {
    const sel = state.picked[q.id];
    if (sel === undefined || !state.session) return;
    try {
      // Saves answer inside the in-progress session & returns immediate feedback
      // WITHOUT creating a separate completed history entry!
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/answer`, {
        method: 'POST',
        body: JSON.stringify({ questionId: q.id, selectedIndex: sel, currentIndex: state.curIdx }),
      });
      if (res.feedback) {
        state.feedback[q.id] = res.feedback;
        renderQuestion();
      }
    } catch (e) {
      showAlert(e.message, true);
    }
  }

  async function finishPracticeSession() {
    if (!state.session || state.finishing) return;
    state.finishing = true;
    stopTimer();
    try {
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/finish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      renderSummary(res.summary);
    } catch (e) {
      showAlert(e.message, true);
    } finally {
      state.finishing = false;
    }
  }

  function renderSummary(sum) {
    state.session = null;
    $('latStage').hidden = true;
    $('latConfigCard').hidden = true;
    $('latSummary').hidden = false;
    const wrongIds = (sum.reviewItems || []).filter((r) => !r.isCorrect && !r.unanswered).map((r) => r.questionId);

    $('latSummary').innerHTML =
      `<div class="la-card p-6 grid gap-4">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div><span class="la-tag" style="background:var(--em-soft);color:var(--em)">1 SESI LATIHAN SELESAI</span><h2 class="text-xl font-extrabold m-0 mt-1">${esc(sum.title)}</h2></div>` +
      `<div class="text-right"><div class="text-3xl font-extrabold" style="color:var(--em)">${sum.accuracyPct}%</div><div class="text-xs" style="color:var(--muted)">Akurasi (${sum.correctCount}/${sum.totalQuestions} benar)</div></div></div>` +
      `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Total Soal</div><div class="text-xl font-extrabold">${sum.totalQuestions}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Benar / Terbaik</div><div class="text-xl font-extrabold" style="color:var(--em)">${sum.correctCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Perlu Ulasan</div><div class="text-xl font-extrabold" style="color:#b42318">${sum.incorrectCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Entri Riwayat</div><div class="text-xl font-extrabold">1</div></div></div>` +
      `<div class="flex flex-wrap gap-2">` +
      (wrongIds.length ? `<button type="button" id="sumRetryWrong" class="la-btn la-btn-sm la-btn-lime">Ulangi ${wrongIds.length} Soal Salah</button>` : '') +
      (sum.pdfUrl ? `<a href="${esc(sum.pdfUrl)}" target="_blank" rel="noopener" class="la-btn la-btn-sm la-btn-primary">Unduh PDF</a>` : '') +
      `<button type="button" id="sumPrint" class="la-btn la-btn-sm">Cetak Hasil</button>` +
      `<a href="/dashboard?program=${state.program}" class="la-btn la-btn-sm">Kembali ke Dashboard</a>` +
      `<button type="button" id="sumNewSession" class="la-btn la-btn-sm">Latihan Baru</button>` +
      `</div></div>`;

    $('sumPrint').onclick = () => window.print();
    $('sumNewSession').onclick = () => { $('latSummary').hidden = true; $('latConfigCard').hidden = false; };
    $('sumRetryWrong')?.addEventListener('click', () => startSession({ mode: 'ulang', questionIds: wrongIds, count: wrongIds.length }));
  }

  async function init() {
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) { try { await fb.ready; } catch (_) {} }
    state.program = sh().getActiveProgram();
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('mode')) state.mode = sp.get('mode');
    await sh().mount({ activeRoute: 'latihan', program: state.program, title: 'Latihan Soal' });

    $('latProgSwitch').value = state.program;
    populateCategories();
    if (sp.get('category')) $('latCategory').value = sp.get('category');
    renderModes();
    loadUserMeta();

    $('latProgSwitch').addEventListener('change', (e) => {
      state.program = sh().setActiveProgram(e.target.value);
      sh().mount({ activeRoute: 'latihan', program: state.program, title: 'Latihan Soal' });
      populateCategories();
      loadUserMeta();
    });
    $('latStartForm').addEventListener('submit', (e) => { e.preventDefault(); startSession(); });
    $('latReportCancel').onclick = () => $('latReportDialog').close();
    $('latReportForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        await sh().apiFetch('/api/questions/report', {
          method: 'POST',
          body: JSON.stringify({ questionId: state.reportingQid, reason: $('latReportReason').value, details: $('latReportDetails').value }),
        });
        $('latReportDialog').close();
        showAlert('Laporan soal terkirim. Terima kasih!');
      } catch (e) { showAlert(e.message, true); }
    });

    if (sp.get('session')) {
      try {
        const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(sp.get('session'))}`);
        if (res.session && res.session.status === 'in_progress') {
          state.session = res.session;
          state.curIdx = res.session.currentIndex || 0;
          Object.entries(res.session.answers || {}).forEach(([k, v]) => { state.picked[k] = v.selectedIndex; });
          $('latConfigCard').hidden = true;
          $('latStage').hidden = false;
          renderQuestion();
        }
      } catch (_) {}
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
