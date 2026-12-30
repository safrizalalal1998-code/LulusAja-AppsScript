// LulusAja CAT 3.0 — Distraction-Free Practice Center (CAT 01–03)
// Single-session tracking, two-layer autosave + offline retry queue,
// revision concurrency, multi-tab lock, Hapus Jawaban + 5s Batalkan undo,
// Ragu-ragu flag, numbered palette with filters, weighted TKP accuracy,
// immutable first-attempt score preservation on "Coba Lagi".
(function () {
  'use strict';
  const sh = () => window.LulusAjaShell;
  const st = () => window.LulusAjaCatStorage;
  const ui = () => window.LulusAjaCatUI;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => sh().esc(v);
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];

  const MODES = [
    { id: 'soal_baru', label: 'Soal Baru' },
    { id: 'adaptif', label: 'Latihan Adaptif' },
    { id: 'kelemahan', label: 'Latihan Kelemahan' },
    { id: 'tantangan', label: 'Tantangan Berikutnya' },
    { id: 'belum_dikerjakan', label: 'Belum Pernah Dikerjakan' },
    { id: 'kecepatan', label: 'Latihan Kecepatan' },
    { id: 'ulang', label: 'Ulangi Soal Salah' },
    { id: 'ulasan_terjadwal', label: 'Ulasan Terjadwal' },
    { id: 'harian', label: 'Latihan Harian' },
    { id: 'bank', label: 'Bank Soal' },
    { id: 'kategori', label: 'Per Kategori' },
    { id: 'topik', label: 'Per Topik' },
    { id: 'cepat', label: 'Latihan Cepat' },
    { id: 'acak', label: 'Acak' },
    { id: 'favorit', label: 'Soal Favorit' },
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
    picked: {},      // qid -> selectedIndex (integer)
    feedback: {},    // qid -> feedback object (only after explicit Periksa Jawaban!)
    firstChecked: {}, // qid -> immutable first feedback from server
    retryMode: {},   // qid -> boolean
    flagged: new Set(),
    clearedIds: new Set(),
    bookmarks: new Set(),
    notes: {},       // qid -> text
    reportingQid: '',
    timerHandle: null,
    secondsLeft: 0,
    finishing: false,
    adaptiveReason: '',
    paletteFilter: 'all',
    panelCollapsed: false,
    saveState: 'saved', // saved | saving | offline | error
    online: navigator.onLine,
    lockMgr: null,
    multiTabWarn: false,
    pendingAbandonId: '',
  };

  function storageKeyFor(ses) {
    if (!ses || !st()) return '';
    return st().buildKey(st().getUserScope(), ses.program || state.program, ses.id);
  }

  function setSaveState(next) {
    state.saveState = next;
    const slot = document.getElementById('latSaveSlot');
    if (slot && ui()) slot.innerHTML = ui().renderSavePill(next);
    slot?.querySelector('[data-cat-retry-sync]')?.addEventListener('click', flushSyncQueue);
  }

  function showAlert(msg, isErr) {
    const el = $('latAlert');
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isErr ? '#dc2626' : '#047857';
    el.style.color = isErr ? '#991b1b' : '#065f46';
    setTimeout(() => { el.hidden = true; }, 4200);
  }

  function setPracticeFocus(active, headerHtml = '') {
    document.body.classList.toggle('practice-focus-mode', Boolean(active));
    const bar = document.getElementById('laExamFocusBar');
    if (bar) {
      bar.hidden = !active;
      bar.innerHTML = active ? headerHtml : '';
    }
    const mobBar = document.getElementById('latMobileBar');
    if (!active && mobBar) mobBar.remove();
  }

  function populateCategories() {
    const list = CATEGORIES[state.program] || [];
    const selEl = $('latCategory');
    const cur = selEl ? selEl.value : '';
    if (selEl) {
      selEl.innerHTML = '<option value="">Semua</option>' + list.map((c) => `<option value="${esc(c)}"${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');
    }
    const pillsEl = $('latCategoryPills');
    if (pillsEl) {
      const options = [{ val: '', label: 'Semua (Campuran)' }, ...list.map((c) => ({ val: c, label: c }))];
      pillsEl.innerHTML = options
        .map((o) => {
          const active = (cur || '') === o.val;
          return `<button type="button" data-cat-pill="${esc(o.val)}" class="la-btn la-btn-sm ${active ? 'la-btn-navy' : ''}" role="radio" aria-checked="${active ? 'true' : 'false'}">${esc(o.label)}</button>`;
        })
        .join('');
      pillsEl.querySelectorAll('[data-cat-pill]').forEach((b) =>
        b.addEventListener('click', () => {
          if (selEl) selEl.value = b.dataset.catPill;
          state.mode = b.dataset.catPill ? 'kategori' : 'harian';
          populateCategories();
        })
      );
    }
    const exLink = $('latShortcutExam');
    if (exLink) exLink.href = `/ujian?program=${encodeURIComponent(state.program)}`;
  }

  function renderModes() {
    const grid = $('latModesGrid');
    if (!grid) return;
    grid.innerHTML = MODES.map(
      (m) => `<button type="button" data-pmode="${m.id}" class="la-btn la-btn-sm shrink-0 ${state.mode === m.id ? 'la-btn-navy' : ''}">${esc(m.label)}</button>`
    ).join('');
    grid.querySelectorAll('[data-pmode]').forEach((b) =>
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
    if (!minutes) { state.secondsLeft = 0; return; }
    state.secondsLeft = Math.round(minutes * 60);
    state.timerHandle = setInterval(() => {
      state.secondsLeft = Math.max(0, state.secondsLeft - 1);
      const tEl = document.getElementById('latTimerPill');
      if (tEl && ui()) tEl.textContent = ui().fmtTimerHMS(state.secondsLeft);
      if (state.secondsLeft <= 0) {
        stopTimer();
        finishPracticeSession();
      }
    }, 1000);
  }

  async function saveLocalSnapshot() {
    if (!state.session || !st()) return;
    const answers = {};
    Object.entries(state.picked).forEach(([k, v]) => {
      if (Number.isInteger(v) && v >= 0) answers[k] = { selectedIndex: v };
    });
    await st().saveLocal(storageKeyFor(state.session), {
      sessionId: state.session.id,
      ownerScope: st().getUserScope(),
      program: state.session.program || state.program,
      type: 'practice',
      mode: state.session.mode,
      title: state.session.title,
      questionIds: (state.session.questions || []).map((q) => q.id),
      questionVersions: state.session.questionVersions || {},
      optionOrders: state.session.optionOrders || {},
      answers,
      clearedIds: Array.from(state.clearedIds),
      flaggedIds: Array.from(state.flagged),
      currentIndex: state.curIdx,
      startedAt: state.session.startedAt,
      revision: state.session.revision || 1,
      firstChecked: state.firstChecked,
    });
  }

  async function flushSyncQueue() {
    if (!state.session || !st()) return;
    const sk = storageKeyFor(state.session);
    const ops = st().getQueuedOps(sk);
    if (!ops.length) {
      if (state.online) setSaveState('saved');
      return;
    }
    if (!navigator.onLine) {
      setSaveState('offline');
      return;
    }
    setSaveState('saving');
    try {
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/sync`, {
        method: 'POST',
        body: JSON.stringify({ ops, currentIndex: state.curIdx }),
      });
      await st().clearQueuedOps(sk, ops.map((o) => o.clientOpId));
      if (res.revision) state.session.revision = res.revision;
      setSaveState('saved');
    } catch (_) {
      setSaveState(navigator.onLine ? 'error' : 'offline');
    }
  }

  async function persistOpToServer(op) {
    if (!state.session || !st()) return;
    const sk = storageKeyFor(state.session);
    const clientOpId = op.clientOpId || st().makeOpId('lat');
    await saveLocalSnapshot();
    if (!navigator.onLine) {
      await st().enqueueOp(sk, { ...op, clientOpId });
      setSaveState('offline');
      return;
    }
    setSaveState('saving');
    try {
      if (op.type === 'navigate') {
        const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/navigate`, {
          method: 'POST',
          body: JSON.stringify({ currentIndex: op.currentIndex, clientOpId }),
        });
        if (res.revision) state.session.revision = res.revision;
      } else if (op.type === 'flag') {
        const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/flag`, {
          method: 'POST',
          body: JSON.stringify({ questionId: op.questionId, flag: op.flag, clientOpId }),
        });
        if (res.revision) state.session.revision = res.revision;
      } else {
        const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/answer`, {
          method: 'POST',
          body: JSON.stringify({
            questionId: op.questionId,
            selectedIndex: op.clear ? null : op.selectedIndex,
            clear: Boolean(op.clear),
            currentIndex: state.curIdx,
            checkNow: false,
            clientOpId,
          }),
        });
        if (res.revision) state.session.revision = res.revision;
      }
      setSaveState('saved');
      await saveLocalSnapshot();
    } catch (e) {
      if (e.code === 'STALE_REVISION' && e.data && e.data.session) {
        hydrateSession(e.data.session);
        showAlert('Sesi diperbarui dari tab lain. Data terbaru telah dimuat.', true);
      } else {
        await st().enqueueOp(sk, { ...op, clientOpId });
        setSaveState(navigator.onLine ? 'error' : 'offline');
      }
    }
  }

  function bindTabLock(sessionId) {
    if (state.lockMgr) { state.lockMgr.destroy(); state.lockMgr = null; }
    if (!st()) return;
    state.lockMgr = st().createLockManager(`lat_${sessionId}`, () => {
      state.multiTabWarn = true;
      if (state.session) renderQuestion();
    });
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

  async function loadPendingResumeBanner() {
    const box = $('latResumeBanner');
    if (!box || state.session) { if (box) box.hidden = true; return; }
    try {
      const data = await sh().apiFetch(`/api/workspace/dashboard?program=${encodeURIComponent(state.program)}`);
      const list = data.activePractices || [];
      if (!list.length) { box.hidden = true; return; }
      const item = list[0];
      box.hidden = false;
      box.innerHTML =
        `<div><strong style="font-size:14px">Lanjutkan sesi sebelumnya?</strong>` +
        `<div style="font-size:12.5px;color:var(--cat-muted);margin-top:2px">${esc(item.title)} · Soal ${(item.currentIndex || 0) + 1}/${item.totalQuestions} · ${item.answeredCount} terjawab</div></div>` +
        `<div class="cat-ctrl-group">` +
        `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="latResumeYes">Lanjutkan Latihan</button>` +
        `<button type="button" class="cat-btn cat-btn-sm" id="latResumeReset">Mulai Ulang</button></div>`;
      $('latResumeYes').onclick = () => resumeSession(item.id);
      $('latResumeReset').onclick = () => {
        state.pendingAbandonId = item.id;
        $('latRestartDlg').showModal();
      };
    } catch (_) {
      box.hidden = true;
    }
  }

  function hydrateSession(ses) {
    state.session = ses;
    state.curIdx = Math.max(0, Math.min((ses.questions || []).length - 1, Number(ses.currentIndex) || 0));
    state.picked = {};
    state.feedback = {};
    state.firstChecked = ses.firstEvaluations && typeof ses.firstEvaluations === 'object' ? { ...ses.firstEvaluations } : {};
    state.retryMode = {};
    state.flagged = new Set(ses.flaggedIds || []);
    state.clearedIds = new Set(ses.clearedIds || []);
    Object.entries(ses.answers || {}).forEach(([k, v]) => {
      if (v && Number.isInteger(Number(v.selectedIndex)) && Number(v.selectedIndex) >= 0) {
        state.picked[k] = Number(v.selectedIndex);
      }
    });
    // Restore already-checked explanations safely in practice mode
    Object.entries(state.firstChecked).forEach(([qid, fb]) => {
      state.feedback[qid] = fb;
    });
  }

  async function resumeSession(sessionId) {
    try {
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(sessionId)}`);
      if (!res.session || res.session.status !== 'in_progress') {
        if (res.session && res.session.summary) renderSummary(res.session.summary);
        else showAlert('Sesi latihan tersebut sudah selesai.', true);
        return;
      }
      hydrateSession(res.session);
      // Merge any unsynced local ops saved while offline
      if (st()) {
        const sk = storageKeyFor(res.session);
        const qOps = st().getQueuedOps(sk);
        if (qOps.length) {
          qOps.forEach((op) => {
            if (op.type === 'clear') delete state.picked[op.questionId];
            else if (op.type === 'flag') {
              if (op.flag) state.flagged.add(op.questionId);
              else state.flagged.delete(op.questionId);
            } else if (op.type === 'navigate') state.curIdx = op.currentIndex;
            else if (Number.isInteger(op.selectedIndex) && op.selectedIndex >= 0) state.picked[op.questionId] = op.selectedIndex;
          });
          flushSyncQueue();
        }
      }
      const url = new URL(window.location.href);
      url.searchParams.set('session', res.session.id);
      window.history.replaceState({}, '', url.toString());
      $('latResumeBanner').hidden = true;
      $('latConfigCard').hidden = true;
      $('latSummary').hidden = true;
      $('latStage').hidden = false;
      bindTabLock(res.session.id);
      renderQuestion();
    } catch (e) {
      showAlert(e.message, true);
    }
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
          difficulty: override.difficulty !== undefined ? override.difficulty : $('latDifficulty').value,
          count: chosenIds ? chosenIds.length : count,
          durationMin: timerMin,
          questionIds: chosenIds,
        }),
      });
      hydrateSession(res.session);
      state.paletteFilter = 'all';
      setSaveState('saved');
      const url = new URL(window.location.href);
      url.searchParams.set('session', res.session.id);
      window.history.replaceState({}, '', url.toString());
      $('latResumeBanner').hidden = true;
      $('latSummary').hidden = true;
      $('latStage').hidden = false;
      $('latConfigCard').hidden = true;
      bindTabLock(res.session.id);
      await saveLocalSnapshot();
      startOptionalTimer(timerMin);
      renderQuestion();
      const notice = (res.rotation && res.rotation.notice) || (res.session && res.session.rotation && res.session.rotation.notice) || '';
      if (notice) {
        showAlert(notice, false);
      }
    } catch (e) {
      if (e && (e.code === 'FREE_LIMIT_REACHED' || e.status === 403) && e.data && e.data.code === 'FREE_LIMIT_REACHED') {
        openFreeLimitDialog(e.data.message);
        return;
      }
      showAlert(e.message, true);
    }
  }

  function openFreeLimitDialog(msg) {
    const dlg = $('latFreeLimitDlg');
    if (!dlg) {
      showAlert(msg || 'Kamu sudah menyelesaikan 10 soal gratis. Lanjutkan perjalanan belajarmu dengan Premium untuk membuka lebih banyak latihan.', true);
      return;
    }
    const msgEl = $('latFreeLimitMsg');
    if (msgEl && msg) msgEl.textContent = msg;
    const upBtn = $('latFreeLimitUpgrade');
    const repBtn = $('latFreeLimitRepeat');
    if (upBtn) {
      upBtn.onclick = () => {
        dlg.close();
        if (window.LulusAjaQRIS) window.LulusAjaQRIS.open({ program: state.program });
        else window.location.href = `/akun?tab=langganan&program=${encodeURIComponent(state.program)}`;
      };
    }
    if (repBtn) {
      repBtn.onclick = () => {
        dlg.close();
        startSession({ mode: 'ulang', count: 10 });
      };
    }
    if (!dlg.open) dlg.showModal();
  }

  function countAnswered() {
    if (!state.session) return 0;
    return (state.session.questions || []).filter((q) => Number.isInteger(state.picked[q.id]) && state.picked[q.id] >= 0).length;
  }

  function buildFeedbackHtml(q, fb, total) {
    const isWeighted = Array.isArray(fb.weights) && fb.weights.length > 0;
    const isBest = Boolean(fb.isCorrect);
    const tone = isBest ? 'is-ok' : isWeighted && fb.score >= fb.maxScore - 1 ? 'is-partial' : 'is-wrong';
    const title = isBest
      ? 'Hebat! Jawabanmu benar.'
      : isWeighted
        ? `Pilihanmu memperoleh ${fb.score}/${fb.maxScore} poin. Yuk, bandingkan dengan opsi terbaik.`
        : 'Jawabanmu belum tepat. Yuk, pelajari caranya.';

    const sections = [];
    if (fb.explanation || fb.shortExplanation) {
      sections.push(
        `<details class="cat-exp-details" open><summary>Pembahasan lengkap</summary>` +
        `<div class="cat-exp-body">${esc(fb.explanation || fb.shortExplanation)}</div></details>`
      );
    }
    if (fb.simpleExplanation && fb.simpleExplanation !== fb.explanation) {
      sections.push(
        `<details class="cat-exp-details"><summary>Penjelasan lebih mudah</summary>` +
        `<div class="cat-exp-body">${esc(fb.simpleExplanation)}</div></details>`
      );
    }
    if (fb.solutionSteps) {
      sections.push(
        `<details class="cat-exp-details"><summary>Cara cepat &amp; langkah penyelesaian</summary>` +
        `<div class="cat-exp-body">${esc(fb.solutionSteps)}</div></details>`
      );
    }
    if (fb.commonMistake) {
      sections.push(
        `<details class="cat-exp-details"><summary>Kesalahan umum yang perlu dihindari</summary>` +
        `<div class="cat-exp-body">${esc(fb.commonMistake)}</div></details>`
      );
    }

    const isSaved = state.bookmarks.has(q.id);
    const retryNote = state.retryMode[q.id] && state.firstChecked[q.id]
      ? `<span class="cat-badge">Mencoba ulang — skor percobaan pertama tetap tersimpan</span>`
      : `<span class="cat-badge">${fb.score}/${fb.maxScore} poin</span>`;

    return (
      `<div class="cat-feedback ${tone}" role="region" aria-label="Pembahasan jawaban">` +
      `<div class="cat-feedback-head"><h3 class="cat-feedback-title">${esc(title)}</h3>${retryNote}</div>` +
      `<div class="cat-exp-list">${sections.join('')}</div>` +
      `<div class="grid gap-1.5 pt-2 border-t" style="border-color:rgba(0,0,0,.08)">` +
      `<label class="text-[11px] font-bold" for="latQNote">Catatan Pribadi</label>` +
      `<div class="flex gap-2"><input id="latQNote" class="la-input text-xs flex-1" value="${esc(state.notes[q.id] || '')}" placeholder="Tulis trik pengingat untuk soal ini…"><button type="button" id="latSaveQNote" class="cat-btn cat-btn-sm">Simpan</button></div></div>` +
      `<div class="cat-ctrl-group pt-1">` +
      `<button type="button" id="latRetryQ" class="cat-btn cat-btn-sm">Coba Lagi</button>` +
      `<button type="button" id="latSimilarBtn" class="cat-btn cat-btn-sm">Soal Serupa</button>` +
      `<button type="button" id="latBookmarkBtn" class="cat-btn cat-btn-sm">${isSaved ? '★ Tersimpan' : '☆ Simpan Soal'}</button>` +
      `<button type="button" id="latReportBtn" class="cat-btn cat-btn-sm">Laporkan Soal</button>` +
      (state.curIdx < total - 1
        ? `<button type="button" id="latGoNext" class="cat-btn cat-btn-sm cat-btn-primary">Soal Berikutnya →</button>`
        : `<button type="button" id="latGoFinish" class="cat-btn cat-btn-sm cat-btn-primary">Lihat Hasil Sesi →</button>`) +
      `</div></div>`
    );
  }

  function ensureMobileBar(curIdx, total, onJumpSheet) {
    let bar = document.getElementById('latMobileBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'latMobileBar';
      bar.className = 'cat-mobile-bar';
      document.body.appendChild(bar);
    }
    const u = ui();
    bar.innerHTML =
      `<button type="button" class="cat-btn" id="latMobPrev" ${curIdx === 0 ? 'disabled' : ''}>${u.SVG.chevronLeft}<span>Sebelumnya</span></button>` +
      `<button type="button" class="cat-btn cat-btn-navy" id="latMobGrid" aria-label="Buka navigasi nomor soal">${u.SVG.grid}<span>${curIdx + 1}/${total}</span></button>` +
      (curIdx < total - 1
        ? `<button type="button" class="cat-btn cat-btn-primary" id="latMobNext"><span>Lanjut</span>${u.SVG.chevronRight}</button>`
        : `<button type="button" class="cat-btn cat-btn-primary" id="latMobFinish"><span>Selesai</span></button>`);
    bar.querySelector('#latMobPrev')?.addEventListener('click', () => { if (state.curIdx > 0) jumpTo(state.curIdx - 1); });
    bar.querySelector('#latMobNext')?.addEventListener('click', () => { if (state.curIdx < total - 1) jumpTo(state.curIdx + 1); });
    bar.querySelector('#latMobFinish')?.addEventListener('click', finishPracticeSession);
    bar.querySelector('#latMobGrid')?.addEventListener('click', onJumpSheet);
  }

  function jumpTo(idx) {
    if (!state.session) return;
    const total = state.session.questions.length;
    state.curIdx = Math.max(0, Math.min(total - 1, idx));
    persistOpToServer({ type: 'navigate', currentIndex: state.curIdx });
    renderQuestion();
  }

  function renderPaletteInto(targetEl) {
    if (!targetEl || !state.session || !ui()) return;
    const pal = ui().renderPaletteHtml({
      items: state.session.questions,
      currentIndex: state.curIdx,
      filter: state.paletteFilter,
      groupByCategory: state.program === 'cpns' && state.session.questions.length >= 15,
      program: state.program,
      isAnswered: (item) => Number.isInteger(state.picked[item.id]) && state.picked[item.id] >= 0,
      isFlagged: (item) => state.flagged.has(item.id),
      getEvalState: (item) => {
        const f = state.feedback[item.id];
        if (!f) return null;
        return f.isCorrect ? 'correct' : 'wrong';
      },
      jumpAttr: 'data-qjump',
      filterAttr: 'data-qfilter',
    });
    targetEl.innerHTML = pal.html;
    targetEl.querySelectorAll('[data-qjump]').forEach((b) =>
      b.addEventListener('click', () => {
        const sheet = $('latPaletteSheet');
        if (sheet && sheet.open) sheet.close();
        jumpTo(Number(b.dataset.qjump));
      })
    );
    targetEl.querySelectorAll('[data-qfilter]').forEach((b) =>
      b.addEventListener('click', () => {
        state.paletteFilter = b.dataset.qfilter || 'all';
        renderPaletteInto(targetEl);
        const side = document.getElementById('latSidePalette');
        if (side && side !== targetEl) renderPaletteInto(side);
      })
    );
  }

  function renderQuestion() {
    const ses = state.session;
    const u = ui();
    if (!ses || !ses.questions.length || !u) return;
    const q = ses.questions[state.curIdx];
    const total = ses.questions.length;
    const fb = state.feedback[q.id] || null;
    const sel = Number.isInteger(state.picked[q.id]) ? state.picked[q.id] : null;
    const isFlag = state.flagged.has(q.id);
    const ansCount = countAnswered();
    const ansPct = Math.round((ansCount / total) * 100);
    const posPct = Math.round(((state.curIdx + 1) / total) * 100);
    const isDark = document.body.classList.contains('dark');
    const logoSrc = isDark ? '/assets/logos/lulusaja-logo-dark.svg' : '/assets/logos/lulusaja-logo.svg';

    // Compact Distraction-Free Header
    setPracticeFocus(
      true,
      `<div class="cat-focus-bar">` +
      `<div class="cat-focus-row">` +
      `<div class="cat-focus-left">` +
      `<img src="${logoSrc}" alt="LulusAja" class="cat-focus-logo">` +
      `<div class="min-w-0"><h1 class="cat-focus-title">${esc(ses.title)}</h1>` +
      `<div class="cat-focus-sub">Soal ${state.curIdx + 1} dari ${total} · ${ansCount} terjawab</div></div>` +
      `</div>` +
      `<div class="cat-focus-right">` +
      (state.secondsLeft > 0 ? `<span id="latTimerPill" class="cat-timer-pill">${u.SVG.clock}<span>${u.fmtTimerHMS(state.secondsLeft)}</span></span>` : '') +
      `<span id="latSaveSlot">${u.renderSavePill(state.saveState)}</span>` +
      `<button type="button" id="latTogglePanel" class="cat-btn cat-btn-sm hidden lg:inline-flex" aria-label="Tampilkan atau sembunyikan panel nomor soal">${u.SVG.panel}</button>` +
      `<button type="button" id="latSaveExit" class="cat-btn cat-btn-sm">Simpan dan Keluar</button>` +
      `</div></div>` +
      `<div class="cat-progress-track" role="progressbar" aria-valuenow="${ansPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progres latihan terjawab">` +
      `<div class="cat-progress-position" style="width:${posPct}%"></div>` +
      `<div class="cat-progress-answered" style="width:${ansPct}%"></div></div>` +
      `</div>`
    );

    const opts = (q.options || [])
      .map((opt, i) => {
        const cls = ['cat-opt'];
        let extra = '';
        if (fb) {
          if (i === fb.bestOptionIndex) cls.push('is-correct');
          else if (i === fb.selectedIndex && Array.isArray(fb.weights)) cls.push('is-partial');
          else if (i === fb.selectedIndex && !fb.isCorrect) cls.push('is-wrong');
          if (Array.isArray(fb.weights) && Number.isFinite(fb.weights[i])) {
            extra = `<span class="cat-opt-weight">Skor ${fb.weights[i]}/${fb.maxScore || 5}</span>`;
          }
        } else if (sel === i) {
          cls.push('is-selected');
        }
        return (
          `<button type="button" class="${cls.join(' ')}" role="radio" aria-checked="${sel === i ? 'true' : 'false'}" data-popt="${i}" ${fb ? 'disabled' : ''}>` +
          `<span class="cat-opt-radio" aria-hidden="true">${LETTERS[i] || i + 1}</span>` +
          `<span class="cat-opt-text">${esc(opt)}</span>${extra}</button>`
        );
      })
      .join('');

    const tabWarnHtml = state.multiTabWarn
      ? `<div class="cat-tab-warn" role="alert">` +
        `<span>Sesi latihan ini juga terbuka di tab lain. Hindari menjawab bersamaan agar revisi tetap sinkron.</span>` +
        `<button type="button" id="latTakeoverBtn" class="cat-btn cat-btn-sm">Gunakan Tab Ini</button></div>`
      : '';

    $('latStage').innerHTML =
      tabWarnHtml +
      (state.adaptiveReason ? `<div class="la-card px-4 py-2.5 text-xs font-semibold" style="background:var(--cat-accent-soft);color:var(--cat-accent);border-color:var(--cat-accent)">Rekomendasi adaptif: ${esc(state.adaptiveReason)}</div>` : '') +
      `<div class="cat-exam-layout ${state.panelCollapsed ? 'is-panel-collapsed' : ''}">` +
      `<article class="cat-q-card" aria-label="Soal ${state.curIdx + 1}">` +
      `<div class="cat-q-meta">` +
      `<div class="cat-q-badges"><span class="cat-badge cat-badge-navy">${esc(q.category)}</span><span class="cat-badge cat-badge-accent">${esc(q.subcategory || q.category)}</span><span class="cat-badge">${esc(q.difficulty || 'sedang')}</span></div>` +
      `<button type="button" id="latFlagBtn" class="cat-btn cat-btn-sm cat-btn-flag ${isFlag ? 'is-active' : ''}" aria-pressed="${isFlag ? 'true' : 'false'}">${isFlag ? u.SVG.flagFill : u.SVG.flag}<span>${isFlag ? 'Ditandai Ragu-ragu' : 'Ragu-ragu'}</span></button>` +
      `</div>` +
      `<p class="cat-q-prompt">${esc(q.text)}</p>` +
      (q.svgAsset
        ? `<div class="flex justify-center"><button type="button" id="latZoomImgBtn" class="cat-diagram-btn" aria-label="Perbesar gambar diagram soal"><img src="${esc(q.svgAsset)}" alt="${esc(q.svgAlt || 'Diagram soal')}"><span style="font-size:11.5px;color:#475569;display:inline-flex;align-items:center;gap:4px">${u.SVG.zoom}<span>Ketuk untuk memperbesar</span></span></button></div>`
        : '') +
      `<div class="cat-options" role="radiogroup" aria-label="Pilihan jawaban">${opts}</div>` +
      `<div class="cat-ctrl-row">` +
      `<div class="cat-ctrl-group">` +
      `<button type="button" id="latPrev" class="cat-btn cat-btn-sm" ${state.curIdx === 0 ? 'disabled' : ''}>${u.SVG.chevronLeft}<span>Sebelumnya</span></button>` +
      `<button type="button" id="latClearBtn" class="cat-btn cat-btn-sm cat-btn-clear" ${sel === null || fb ? 'disabled' : ''}>${u.SVG.trash}<span>Hapus Jawaban</span></button>` +
      `</div>` +
      `<div class="cat-ctrl-group">` +
      (state.curIdx < total - 1
        ? `<button type="button" id="latSkip" class="cat-btn cat-btn-sm">${u.SVG.skip}<span>Lewati</span></button>` +
          `<button type="button" id="latNext" class="cat-btn cat-btn-sm"><span>Berikutnya</span>${u.SVG.chevronRight}</button>`
        : `<button type="button" id="latFinishEarly" class="cat-btn cat-btn-sm">Tinjau &amp; Selesai</button>`) +
      (!fb
        ? `<button type="button" id="latCheck" class="cat-btn cat-btn-sm cat-btn-primary" ${sel === null ? 'disabled' : ''}>Periksa Jawaban</button>`
        : '') +
      `</div></div>` +
      (fb ? buildFeedbackHtml(q, fb, total) : '') +
      `</article>` +
      `<aside class="cat-side-panel" aria-label="Panel Navigasi Soal">` +
      `<div style="display:flex;justify-content:space-between;align-items:center">` +
      `<strong style="font-size:13.5px">Navigasi Nomor Soal</strong>` +
      `<span style="font-size:11.5px;font-weight:700;color:var(--cat-muted)">${ansCount}/${total} terjawab</span></div>` +
      `<div id="latSidePalette" style="display:grid;gap:10px"></div>` +
      `<div style="display:grid;gap:6px;padding-top:6px;border-top:1px solid var(--cat-line)">` +
      `<button type="button" id="latSideFinish" class="cat-btn cat-btn-sm cat-btn-primary">Selesai &amp; Simpan Sesi</button>` +
      `<button type="button" id="latSideExit" class="cat-btn cat-btn-sm">Simpan dan Keluar</button>` +
      `</div></aside>` +
      `</div>`;

    renderPaletteInto(document.getElementById('latSidePalette'));
    ensureMobileBar(state.curIdx, total, () => {
      renderPaletteInto(document.getElementById('latSheetBody'));
      const sheet = $('latPaletteSheet');
      if (sheet && !sheet.open) sheet.showModal();
    });

    // Header events
    document.getElementById('latTogglePanel')?.addEventListener('click', () => {
      state.panelCollapsed = !state.panelCollapsed;
      renderQuestion();
    });
    document.getElementById('latSaveSlot')?.querySelector('[data-cat-retry-sync]')?.addEventListener('click', flushSyncQueue);
    const saveAndExit = async () => {
      stopTimer();
      await saveLocalSnapshot();
      await flushSyncQueue();
      if (state.lockMgr) { state.lockMgr.destroy(); state.lockMgr = null; }
      window.location.href = `/dashboard?program=${encodeURIComponent(state.program)}`;
    };
    document.getElementById('latSaveExit')?.addEventListener('click', saveAndExit);
    document.getElementById('latSideExit')?.addEventListener('click', saveAndExit);
    document.getElementById('latTakeoverBtn')?.addEventListener('click', () => {
      if (state.lockMgr) state.lockMgr.takeover();
      state.multiTabWarn = false;
      renderQuestion();
    });

    // Question events (free selection — NO instant lock/reveal!)
    $('latStage').querySelectorAll('[data-popt]').forEach((b) =>
      b.addEventListener('click', () => {
        if (fb) return;
        const chosen = Number(b.dataset.popt);
        state.picked[q.id] = chosen;
        state.clearedIds.delete(q.id);
        renderQuestion();
        persistOpToServer({ type: 'answer', questionId: q.id, selectedIndex: chosen });
      })
    );
    $('latZoomImgBtn')?.addEventListener('click', () => u.openZoomDialog(q.svgAsset, q.svgAlt || 'Diagram soal'));
    $('latPrev')?.addEventListener('click', () => jumpTo(state.curIdx - 1));
    $('latNext')?.addEventListener('click', () => jumpTo(state.curIdx + 1));
    $('latSkip')?.addEventListener('click', () => jumpTo(state.curIdx + 1));
    $('latFlagBtn')?.addEventListener('click', () => {
      const nextFlag = !state.flagged.has(q.id);
      if (nextFlag) state.flagged.add(q.id);
      else state.flagged.delete(q.id);
      renderQuestion();
      persistOpToServer({ type: 'flag', questionId: q.id, flag: nextFlag });
    });
    $('latClearBtn')?.addEventListener('click', () => {
      if (sel === null || fb) return;
      const prev = sel;
      delete state.picked[q.id];
      state.clearedIds.add(q.id);
      renderQuestion();
      persistOpToServer({ type: 'clear', questionId: q.id, clear: true });
      u.showUndoToast('Jawaban dihapus.', {
        undoLabel: 'Batalkan',
        onUndo: () => {
          state.picked[q.id] = prev;
          state.clearedIds.delete(q.id);
          renderQuestion();
          persistOpToServer({ type: 'answer', questionId: q.id, selectedIndex: prev });
        },
      });
    });

    $('latCheck')?.addEventListener('click', () => checkCurrent(q));
    $('latFinishEarly')?.addEventListener('click', finishPracticeSession);
    $('latSideFinish')?.addEventListener('click', finishPracticeSession);
    $('latRetryQ')?.addEventListener('click', () => {
      state.retryMode[q.id] = true;
      delete state.feedback[q.id];
      delete state.picked[q.id];
      renderQuestion();
    });
    $('latGoNext')?.addEventListener('click', () => jumpTo(state.curIdx + 1));
    $('latGoFinish')?.addEventListener('click', finishPracticeSession);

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
    if (!Number.isInteger(sel) || sel < 0 || !state.session) return;
    setSaveState('saving');
    try {
      const isRetry = Boolean(state.retryMode[q.id] && state.firstChecked[q.id]);
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          questionId: q.id,
          selectedIndex: sel,
          currentIndex: state.curIdx,
          checkNow: true,
          isRetry,
          clientOpId: st() ? st().makeOpId('chk') : undefined,
        }),
      });
      if (res.revision) state.session.revision = res.revision;
      setSaveState('saved');
      if (res.feedback) {
        state.feedback[q.id] = res.feedback;
        if (!state.firstChecked[q.id] && !isRetry) {
          state.firstChecked[q.id] = res.feedback;
        }
        await saveLocalSnapshot();
        renderQuestion();
      }
    } catch (e) {
      setSaveState(navigator.onLine ? 'error' : 'offline');
      showAlert(e.message, true);
    }
  }

  async function finishPracticeSession() {
    if (!state.session || state.finishing) return;
    state.finishing = true;
    stopTimer();
    try {
      await flushSyncQueue();
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/finish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (st()) await st().clearLocal(storageKeyFor(state.session));
      if (state.lockMgr) { state.lockMgr.destroy(); state.lockMgr = null; }
      const url = new URL(window.location.href);
      url.searchParams.delete('session');
      window.history.replaceState({}, '', url.toString());
      renderSummary(res.summary);
    } catch (e) {
      showAlert(e.message, true);
    } finally {
      state.finishing = false;
    }
  }

  function renderSummary(sum) {
    state.session = null;
    setPracticeFocus(false);
    $('latStage').hidden = true;
    $('latConfigCard').hidden = true;
    $('latSummary').hidden = false;
    if (!sum) return;
    const wrongIds = (sum.reviewItems || []).filter((r) => !r.isCorrect && !r.unanswered).map((r) => r.questionId);
    const reviewHtml = (sum.reviewItems || [])
      .map(
        (r, i) =>
          `<div class="p-3 rounded-xl border text-xs grid gap-1" style="border-color:var(--line)">` +
          `<div class="flex items-center justify-between gap-2"><strong>#${i + 1} · ${esc(r.category || '')}</strong>` +
          `<span style="color:${r.isCorrect ? 'var(--em)' : r.unanswered ? 'var(--muted)' : '#b42318'};font-weight:700">${r.isCorrect ? 'Benar' : r.unanswered ? 'Kosong' : 'Perlu Ulasan'}</span></div>` +
          (r.explanation ? `<p class="m-0" style="color:var(--muted)">${esc(r.explanation)}</p>` : '') +
          `</div>`
      )
      .join('');

    $('latSummary').innerHTML =
      `<div class="la-card p-6 grid gap-4">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div><span class="la-tag" style="background:var(--em-soft);color:var(--em)">LATIHAN SELESAI</span><h2 class="text-xl font-extrabold m-0 mt-1">Latihan Selesai!</h2><p class="text-xs m-0 mt-0.5" style="color:var(--muted)">${esc(sum.title)}</p></div>` +
      `<div class="text-right"><div class="text-3xl font-extrabold" style="color:var(--em);font-variant-numeric:tabular-nums">${sum.accuracyPct}%</div><div class="text-xs" style="color:var(--muted)">Akurasi (${sum.correctCount}/${sum.totalQuestions} benar)</div></div></div>` +
      `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Total Soal</div><div class="text-xl font-extrabold">${sum.totalQuestions}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Benar / Terbaik</div><div class="text-xl font-extrabold" style="color:var(--em)">${sum.correctCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Perlu Ulasan</div><div class="text-xl font-extrabold" style="color:#b42318">${sum.incorrectCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Entri Riwayat</div><div class="text-xl font-extrabold">1</div></div></div>` +
      `<div class="flex flex-wrap gap-2">` +
      `<button type="button" id="sumContinueNew" class="la-btn la-btn-primary">Lanjutkan dengan Soal Baru</button>` +
      `<button type="button" id="sumLevelUp" class="la-btn la-btn-sm">Naik Tingkat</button>` +
      (wrongIds.length ? `<button type="button" id="sumRetryWrong" class="la-btn la-btn-sm">Ulangi Soal Salah</button>` : '') +
      `<button type="button" id="sumToggleReview" class="la-btn la-btn-sm">Lihat Pembahasan</button>` +
      (sum.pdfUrl ? `<a href="${esc(sum.pdfUrl)}" target="_blank" rel="noopener" class="la-btn la-btn-sm">Unduh PDF</a>` : '') +
      `<a href="/dashboard?program=${state.program}" class="la-btn la-btn-sm">Kembali ke Dashboard</a>` +
      `<button type="button" id="sumNewSession" class="la-btn la-btn-sm">Atur Sesi Baru</button>` +
      `</div>` +
      `<div id="sumReviewPanel" hidden class="grid gap-2 pt-3 border-t" style="border-color:var(--line)">${reviewHtml || '<p class="text-xs m-0" style="color:var(--muted)">Pembahasan lengkap tersedia pada halaman hasil.</p>'}</div>` +
      `</div>`;

    $('sumContinueNew')?.addEventListener('click', () => startSession({ mode: 'soal_baru' }));
    $('sumLevelUp')?.addEventListener('click', () => startSession({ mode: 'tantangan' }));
    $('sumToggleReview')?.addEventListener('click', () => {
      const p = $('sumReviewPanel');
      if (p) p.hidden = !p.hidden;
    });
    $('sumNewSession')?.addEventListener('click', () => { $('latSummary').hidden = true; $('latConfigCard').hidden = false; loadPendingResumeBanner(); });
    $('sumRetryWrong')?.addEventListener('click', () => startSession({ mode: 'ulang', questionIds: wrongIds, count: wrongIds.length }));
  }

  async function init() {
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) { try { await fb.ready; } catch (_) {} }
    state.program = sh().getActiveProgram();
    if (ui()) ui().applyProgramAccent(state.program);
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
      if (ui()) ui().applyProgramAccent(state.program);
      sh().mount({ activeRoute: 'latihan', program: state.program, title: 'Latihan Soal' });
      populateCategories();
      loadUserMeta();
      loadPendingResumeBanner();
    });
    $('latStartForm').addEventListener('submit', (e) => { e.preventDefault(); startSession(); });
    $('latShortcutWrong')?.addEventListener('click', () => startSession({ mode: 'ulang', category: '', count: 10 }));
    $('latShortcutFav')?.addEventListener('click', () => startSession({ mode: 'favorit', category: '', count: 10 }));
    $('latSheetClose')?.addEventListener('click', () => $('latPaletteSheet').close());
    $('latRestartCancel')?.addEventListener('click', () => { state.pendingAbandonId = ''; $('latRestartDlg').close(); });
    $('latRestartConfirm')?.addEventListener('click', async () => {
      const aid = state.pendingAbandonId;
      state.pendingAbandonId = '';
      $('latRestartDlg').close();
      if (aid) {
        try { await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(aid)}/abandon`, { method: 'POST', body: '{}' }); } catch (_) {}
      }
      loadPendingResumeBanner();
    });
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

    window.addEventListener('online', () => {
      state.online = true;
      if (state.session) flushSyncQueue();
    });
    window.addEventListener('offline', () => {
      state.online = false;
      if (state.session) setSaveState('offline');
    });

    if (sp.get('session')) {
      resumeSession(sp.get('session'));
    } else {
      loadPendingResumeBanner();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
