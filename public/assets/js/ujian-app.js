// LulusAja CAT 3.0 — Professional Examination & Tryout Center (CAT 01, CAT 02, CAT 04)
// Server-authoritative HH:MM:SS timer, 15m/5m/1m non-intrusive reminders,
// two-layer persistence + offline sync queue, revision conflict protection,
// multi-tab lock, 72%/28% desktop layout + collapsible right sticky panel,
// mobile sticky bottom bar + bottom sheet palette, Hapus Jawaban + 5s undo,
// Ragu-ragu flag, CPNS TWK/TIU/TKP grouping, "Tinjau Jawabanmu" review screen,
// zero answer keys/explanations during active exam, idempotent submission.
(function () {
  'use strict';
  const sh = () => window.LulusAjaShell;
  const st = () => window.LulusAjaCatStorage;
  const ui = () => window.LulusAjaCatUI;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => sh().esc(v);
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];

  const state = {
    program: 'cpns',
    tab: 'all',
    catalog: [],
    scheduled: [],
    activeSessions: [],
    history: [],
    pendingExam: null,
    session: null,
    curIdx: 0,
    timerHandle: null,
    remainingSec: 0,
    submitting: false,
    online: navigator.onLine,
    saveState: 'saved', // saved | saving | offline | error
    packages: [],
    packageSummary: null,
    pkgFilter: 'all',
    readiness: null,
    paletteFilter: 'all',
    panelCollapsed: false,
    reviewOpen: false,
    warnedThresholds: new Set(), // 900, 300, 60
    timerReminderText: '',
    timerReminderUrgent: false,
    lockMgr: null,
    multiTabWarn: false,
  };

  function storageKeyFor(ses) {
    if (!ses || !st()) return '';
    return st().buildKey(st().getUserScope(), ses.program || state.program, ses.id);
  }

  function showAlert(msg, isErr) {
    const el = $('ujAlert');
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isErr ? '#dc2626' : '#047857';
    el.style.color = isErr ? '#991b1b' : '#065f46';
    setTimeout(() => { el.hidden = true; }, 4500);
  }

  function fmtTimer(sec) {
    if (ui()) return ui().fmtTimerHMS(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return `${p(h)}:${p(m)}:${p(r)}`;
  }

  function setSaveState(next) {
    state.saveState = next;
    const slot = document.getElementById('ujSaveSlot');
    if (slot && ui()) slot.innerHTML = ui().renderSavePill(next);
    slot?.querySelector('[data-cat-retry-sync]')?.addEventListener('click', flushSyncQueue);
  }

  function removeMobileBar() {
    document.getElementById('ujMobileBar')?.remove();
  }

  function stopTimer() {
    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
  }

  function updateTimerBanner() {
    const el = document.getElementById('ujTimerReminder');
    if (!el) return;
    if (!state.timerReminderText) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.className = `cat-timer-banner${state.timerReminderUrgent ? ' is-urgent' : ''}`;
    el.innerHTML = `<span>${esc(state.timerReminderText)}</span>` +
      `<button type="button" class="cat-btn cat-btn-sm" id="ujDismissReminder" style="min-height:28px;padding:2px 8px;font-size:11px">Tutup</button>`;
    el.querySelector('#ujDismissReminder')?.addEventListener('click', () => {
      state.timerReminderText = '';
      el.hidden = true;
    });
  }

  function startTimer() {
    stopTimer();
    const tick = () => {
      if (!state.session || !state.session.deadlineAt) return;
      state.remainingSec = Math.max(0, Math.round((state.session.deadlineAt - Date.now()) / 1000));
      const tEls = document.querySelectorAll('[data-exam-timer]');
      tEls.forEach((tEl) => {
        tEl.textContent = fmtTimer(state.remainingSec);
        const pill = tEl.closest('.cat-timer-pill');
        if (pill) {
          pill.classList.toggle('is-warn', state.remainingSec <= 300 && state.remainingSec > 60);
          pill.classList.toggle('is-urgent', state.remainingSec <= 60);
        }
      });

      // Non-intrusive reminders at 15m, 5m, 1m (NO continuous flashing, NO interrupting modal!)
      const checkThr = (sec, label, urgent) => {
        if (state.remainingSec <= sec && state.remainingSec > 0 && !state.warnedThresholds.has(sec)) {
          state.warnedThresholds.add(sec);
          state.timerReminderText = label;
          state.timerReminderUrgent = urgent;
          updateTimerBanner();
        }
      };
      if (state.session.durationLimitSec >= 1200) checkThr(900, 'Sisa waktu 15 menit lagi. Pastikan soal yang ragu sudah ditandai.', false);
      if (state.session.durationLimitSec >= 420) checkThr(300, 'Sisa waktu 5 menit lagi. Segera tinjau soal yang belum terjawab.', false);
      checkThr(60, 'Sisa waktu kurang dari 1 menit. Jawaban akan otomatis dikumpulkan saat waktu habis.', true);

      if (state.remainingSec <= 0) {
        stopTimer();
        finishCurrentSession(true);
      }
    };
    tick();
    state.timerHandle = setInterval(tick, 1000);
  }

  function countValidAnswered(answersMap) {
    if (!answersMap || typeof answersMap !== 'object') return 0;
    return Object.values(answersMap).filter((v) => v && v.selectedIndex !== null && v.selectedIndex !== undefined && Number.isInteger(Number(v.selectedIndex)) && Number(v.selectedIndex) >= 0).length;
  }

  function getUnsyncedCount() {
    if (!state.session || !st()) return 0;
    return st().getQueuedOps(storageKeyFor(state.session)).length;
  }

  async function saveLocalSnapshot() {
    if (!state.session || !st()) return;
    await st().saveLocal(storageKeyFor(state.session), {
      sessionId: state.session.id,
      ownerScope: st().getUserScope(),
      program: state.session.program || state.program,
      type: 'exam',
      mode: state.session.mode,
      packageId: state.session.packageId || '',
      packageVersion: state.session.packageVersion || 'v1',
      title: state.session.title,
      questionIds: (state.session.questions || []).map((q) => q.id),
      questionVersions: state.session.questionVersions || {},
      optionOrders: state.session.optionOrders || {},
      answers: state.session.answers || {},
      clearedIds: state.session.clearedIds || [],
      flaggedIds: state.session.flaggedIds || [],
      currentIndex: state.curIdx,
      startedAt: state.session.startedAt,
      deadlineAt: state.session.deadlineAt,
      revision: state.session.revision || 1,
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
      if (res.session && res.session.status === 'completed') {
        finishWithSummary(res.session.summary);
        return;
      }
      setSaveState('saved');
      await saveLocalSnapshot();
    } catch (e) {
      if (e.code === 'EXAM_EXPIRED') {
        finishCurrentSession(true);
      } else {
        setSaveState(navigator.onLine ? 'error' : 'offline');
      }
    }
  }

  async function persistOpToServer(op) {
    if (!state.session || !st()) return;
    const sk = storageKeyFor(state.session);
    const clientOpId = op.clientOpId || st().makeOpId('ex');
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
        if (Array.isArray(res.flaggedIds)) state.session.flaggedIds = res.flaggedIds;
      } else {
        const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/answer`, {
          method: 'POST',
          body: JSON.stringify({
            questionId: op.questionId,
            selectedIndex: op.clear ? null : op.selectedIndex,
            clear: Boolean(op.clear),
            currentIndex: state.curIdx,
            clientOpId,
          }),
        });
        if (res.revision) state.session.revision = res.revision;
      }
      setSaveState('saved');
      await saveLocalSnapshot();
    } catch (e) {
      if (e.code === 'EXAM_EXPIRED') {
        finishCurrentSession(true);
      } else if (e.code === 'STALE_REVISION' && e.data && e.data.session) {
        state.session = e.data.session;
        state.curIdx = Math.max(0, Math.min(state.session.questions.length - 1, state.session.currentIndex || 0));
        showAlert('Data ujian disinkronkan ulang dari server (terdeteksi perubahan dari tab lain).', true);
        if (state.reviewOpen) renderReviewScreen();
        else renderRunner();
      } else {
        await st().enqueueOp(sk, { ...op, clientOpId });
        setSaveState(navigator.onLine ? 'error' : 'offline');
      }
    }
  }

  function bindTabLock(sessionId) {
    if (state.lockMgr) { state.lockMgr.destroy(); state.lockMgr = null; }
    if (!st()) return;
    state.lockMgr = st().createLockManager(`ex_${sessionId}`, () => {
      state.multiTabWarn = true;
      if (state.session && !state.reviewOpen) renderRunner();
    });
  }

  function renderLobby() {
    stopTimer();
    removeMobileBar();
    sh().setExamFocusMode(false);
    $('ujLobby').hidden = false;
    $('ujRunner').hidden = true;
    $('ujReview').hidden = true;
    $('ujSummary').hidden = true;

    const tabs = [
      { id: 'all', label: 'Try Out & Ujian' },
      { id: 'history', label: 'Riwayat Ujian' },
    ];
    $('ujTabs').innerHTML = tabs
      .map((t) => `<button type="button" data-utab="${t.id}" class="la-btn la-btn-sm shrink-0 ${state.tab === t.id ? 'la-btn-navy' : ''}">${esc(t.label)}</button>`)
      .join('');
    $('ujTabs').querySelectorAll('[data-utab]').forEach((b) =>
      b.addEventListener('click', () => { state.tab = b.dataset.utab; renderLobby(); })
    );

    // Unfinished active exams banner ("Ujian masih berlangsung")
    if (state.activeSessions.length > 0) {
      $('ujActiveBanner').hidden = false;
      $('ujActiveBanner').innerHTML =
        `<div style="display:grid;gap:8px;width:100%">` +
        `<div style="font-size:13.5px;font-weight:800;color:var(--cat-amber)">Ujian masih berlangsung (${state.activeSessions.length})</div>` +
        state.activeSessions
          .map(
            (s) =>
              `<div class="flex flex-wrap items-center justify-between gap-2 text-sm">` +
              `<span><strong>${esc(s.title)}</strong> · ${s.answeredCount}/${s.totalQuestions} terjawab${s.remainingSec !== null ? ` · Sisa <strong style="font-variant-numeric:tabular-nums">${fmtTimer(s.remainingSec)}</strong>` : ''}</span>` +
              `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" data-resume="${esc(s.id)}">Kembali ke Ujian</button></div>`
          )
          .join('') +
        `</div>`;
      $('ujActiveBanner').querySelectorAll('[data-resume]').forEach((b) =>
        b.addEventListener('click', () => resumeSession(b.dataset.resume))
      );
    } else {
      $('ujActiveBanner').hidden = true;
    }

    const featuredEl = $('ujFeaturedFree');
    const catEl = $('ujCatalog');
    const extraEl = $('ujExtraSection');
    extraEl.innerHTML = '';
    if (featuredEl) featuredEl.innerHTML = '';

    // Keep blueprint drafts hidden so lobby stays clean & focused
    const pkgSec = $('ujPackagesSection');
    if (pkgSec) { pkgSec.hidden = true; pkgSec.innerHTML = ''; }

    if (state.tab === 'history') {
      catEl.innerHTML = '';
      if ($('ujReadiness')) $('ujReadiness').hidden = true;
      extraEl.innerHTML = state.history.length
        ? state.history
            .map(
              (h) =>
                `<div class="la-card p-4 flex flex-wrap items-center justify-between gap-2">` +
                `<div><div class="text-sm font-extrabold">${esc(h.title)}</div><div class="text-xs" style="color:var(--muted)">${esc(h.dayKey)} · Skor ${h.totalScore}/${h.maxPossible} (${h.percentage}%) · ${esc(h.durationLabel || '—')}</div></div>` +
                `<div class="flex gap-1.5"><a href="/hasil?attemptId=${encodeURIComponent(h.id)}&program=${state.program}" class="la-btn la-btn-sm">Detail</a><a href="/api/reports/pdf?attemptId=${encodeURIComponent(h.id)}&type=ringkasan" target="_blank" class="la-btn la-btn-sm">PDF</a></div></div>`
            )
            .join('')
        : '<div class="la-card p-6 text-sm text-center" style="color:var(--muted)">Belum ada riwayat ujian selesai.</div>';
      return;
    }

    // Separate the single daily FREE Mini Try Out from Premium packages
    const freeMini = state.catalog.find((e) => e.examType === 'mini' && !e.premiumOnly) || state.catalog.find((e) => !e.premiumOnly);
    const premiumList = state.catalog.filter((e) => !freeMini || e.id !== freeMini.id);

    if (featuredEl && freeMini) {
      featuredEl.innerHTML =
        `<article class="la-card p-5 md:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4" style="border-color:var(--em);background:var(--card)">` +
        `<div class="grid gap-1.5 min-w-0">` +
        `<div class="text-xs font-extrabold" style="color:var(--em)">Gratis Setiap Hari · ${freeMini.questionCount} soal · ${freeMini.durationMin} menit</div>` +
        `<h2 class="text-lg md:text-xl font-extrabold m-0">${esc(freeMini.title)}</h2>` +
        `<p class="text-xs md:text-sm m-0 leading-relaxed max-w-2xl" style="color:var(--muted)">${esc(freeMini.desc)}</p>` +
        `</div>` +
        `<button type="button" class="la-btn la-btn-primary px-6 shrink-0 w-full md:w-auto" data-start-id="${esc(freeMini.id)}">Mulai Mini Try Out</button>` +
        `</article>`;
      featuredEl.querySelectorAll('[data-start-id]').forEach((b) =>
        b.addEventListener('click', () => openPreDialog(b.dataset.startId))
      );
    }

    if (premiumList.length) {
      const premHeading = `<div class="md:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-2">` +
        `<h2 class="text-base md:text-lg font-extrabold m-0">Simulasi &amp; Try Out Premium</h2>` +
        `<span class="la-tag la-tag-gold">★ PREMIUM</span>` +
        `</div>`;
      catEl.innerHTML = premHeading + premiumList
        .map((e) => {
          const isLocked = Boolean(e.locked);
          return (
            `<article class="la-card la-prem-exam-card${isLocked ? ' is-locked' : ''} p-5 flex flex-col justify-between gap-3.5">` +
            `<div class="grid gap-1.5">` +
            `<div class="flex items-center justify-between gap-2 text-xs">` +
            `<span class="font-extrabold la-prem-exam-kicker">★ ${isLocked ? 'Khusus Premium' : 'Akses Premium'}</span>` +
            `<span class="font-bold" style="color:var(--muted);font-variant-numeric:tabular-nums">${e.questionCount} soal · ${e.durationMin} mnt</span></div>` +
            `<h3 class="text-base font-extrabold m-0">${esc(e.title)}</h3>` +
            `<p class="text-xs m-0 leading-relaxed" style="color:var(--muted)">${esc(e.desc)}</p></div>` +
            (isLocked
              ? `<button type="button" class="la-btn la-btn-sm la-btn-gold w-full" data-open-prem="${esc(state.program)}">Buka dengan Premium</button>`
              : `<button type="button" class="la-btn la-btn-sm la-btn-primary w-full" data-start-id="${esc(e.id)}">Mulai Try Out</button>`) +
            `</article>`
          );
        })
        .join('');
    } else {
      catEl.innerHTML = '';
    }

    catEl.querySelectorAll('[data-start-id]').forEach((b) =>
      b.addEventListener('click', () => openPreDialog(b.dataset.startId))
    );
    catEl.querySelectorAll('[data-open-prem]').forEach((b) =>
      b.addEventListener('click', () => {
        if (window.LulusAjaQRIS) window.LulusAjaQRIS.open({ program: b.dataset.openPrem || state.program });
        else window.location.href = `/akun?tab=langganan&program=${encodeURIComponent(state.program)}`;
      })
    );

    renderReadinessCard();
  }

  function renderReadinessCard() {
    const el = $('ujReadiness');
    if (!el) return;
    if (state.program !== 'cpns' || !state.readiness || !state.readiness.sufficientData || state.tab === 'history') {
      el.hidden = true;
      return;
    }
    const r = state.readiness;
    el.hidden = false;
    const toneBg = r.level === 'performa_kuat' ? '#ecfdf5' : r.level === 'cukup_konsisten' ? '#eff6ff' : r.level === 'mulai_berkembang' ? '#fef3c7' : 'var(--bg)';
    const toneFg = r.level === 'performa_kuat' ? '#065f46' : r.level === 'cukup_konsisten' ? '#1e40af' : r.level === 'mulai_berkembang' ? '#92400e' : 'var(--muted)';
    let body = '';
    if (!r.sufficientData) {
      body = `<p class="text-xs md:text-sm m-0" style="color:var(--muted)">${esc(r.note)}</p>` +
        `<div class="text-[11px]" style="color:var(--muted)">Progres data saat ini: <strong>${r.sampleSize}/${r.minRequired}</strong> simulasi sebanding.</div>`;
    } else {
      const c = r.criteria || {};
      const row = (lbl, item) => item ? `<div class="p-2.5 rounded-xl border" style="border-color:var(--line)"><div class="text-[11px]" style="color:var(--muted)">${esc(lbl)} (${item.weightPct}%)</div><div class="text-sm font-extrabold">${item.value}%</div></div>` : '';
      body =
        `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">` +
        row('Rata-rata Skor', c.recentScoreAvg) +
        row('Konsistensi', c.categoryConsistency) +
        row('Kelengkapan', c.completionRate) +
        row('Selaras Target', c.targetAlignment) +
        row('Manajemen Waktu', c.timeManagement) +
        `</div>`;
    }
    el.innerHTML =
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div><div class="text-[11px] font-bold uppercase tracking-wide" style="color:var(--muted)">Indikator Kesiapan Belajar CPNS</div>` +
      `<div class="text-base md:text-lg font-extrabold mt-0.5">${esc(r.label)}${r.sufficientData ? ` · ${r.compositeScore}/100` : ''}</div></div>` +
      `<span class="la-tag" style="background:${toneBg};color:${toneFg}">${r.sufficientData ? `${r.sampleSize} simulasi sebanding` : 'Estimasi Belum Aktif'}</span></div>` +
      body +
      `<div class="text-[11px] leading-snug" style="color:var(--muted)">${esc(r.disclaimer || '')}</div>`;
  }

  function renderPackagesSection() {
    const el = $('ujPackagesSection');
    if (!el) return;
    el.hidden = true;
    el.innerHTML = '';
  }

  function openPreDialog(examId) {
    const exam = state.catalog.find((e) => e.id === examId);
    if (!exam) return;
    state.pendingExam = exam;
    $('preTitle').textContent = exam.title;
    $('preBody').innerHTML =
      `<p class="m-0"><strong>Jumlah soal:</strong> ${exam.questionCount} soal · <strong>Durasi:</strong> ${exam.durationMin} menit</p>` +
      `<p class="m-0">Selama ujian berlangsung, navigasi disembunyikan dan tidak ada kunci jawaban maupun pembahasan hingga ujian dikumpulkan. Timer mengikuti waktu server.</p>` +
      `<p class="m-0">Jawaban tersimpan otomatis di perangkat dan server sehingga kamu dapat melanjutkan sisa waktu bila halaman termuat ulang.</p>`;
    $('ujPreDlg').showModal();
  }

  async function startExam(exam) {
    try {
      const res = await sh().apiFetch('/api/workspace/sessions/start', {
        method: 'POST',
        body: JSON.stringify({
          program: state.program,
          type: 'exam',
          examId: exam.id,
          packageId: exam.id,
          examType: exam.examType,
          title: exam.title,
          category: exam.category || '',
          count: exam.questionCount,
          durationMin: exam.durationMin,
        }),
      });
      state.session = res.session;
      state.curIdx = 0;
      state.paletteFilter = 'all';
      state.reviewOpen = false;
      state.warnedThresholds = new Set();
      state.timerReminderText = '';
      setSaveState('saved');
      const url = new URL(window.location.href);
      url.searchParams.set('session', res.session.id);
      window.history.replaceState({}, '', url.toString());
      bindTabLock(res.session.id);
      await saveLocalSnapshot();
      renderRunner();
      startTimer();
    } catch (e) {
      if (e && e.data && e.data.code === 'FREE_LIMIT_REACHED') {
        const dlg = $('ujFreeLimitDlg');
        if (dlg) {
          const m = $('ujFreeLimitMsg');
          if (m && e.data.message) m.textContent = e.data.message;
          const up = $('ujFreeLimitUpgrade');
          const cl = $('ujFreeLimitClose');
          if (up) up.onclick = () => { dlg.close(); if (window.LulusAjaQRIS) window.LulusAjaQRIS.open({ program: state.program }); };
          if (cl) cl.onclick = () => { dlg.close(); window.location.href = `/latihan?program=${encodeURIComponent(state.program)}&mode=ulang`; };
          if (!dlg.open) dlg.showModal();
          return;
        }
      }
      showAlert(e.message, true);
    }
  }

  async function resumeSession(sessionId) {
    try {
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(sessionId)}`);
      if (res.session && res.session.status === 'completed') {
        finishWithSummary(res.session.summary || res.summary);
        return;
      }
      state.session = res.session;
      state.curIdx = Math.max(0, Math.min((res.session.questions || []).length - 1, res.session.currentIndex || 0));
      state.reviewOpen = false;
      state.warnedThresholds = new Set();
      state.timerReminderText = '';

      // Merge unsynced offline operations if any exist
      if (st()) {
        const sk = storageKeyFor(res.session);
        const qOps = st().getQueuedOps(sk);
        if (qOps.length) {
          qOps.forEach((op) => {
            if (op.type === 'clear') delete state.session.answers[op.questionId];
            else if (op.type === 'flag') {
              const s = new Set(state.session.flaggedIds || []);
              if (op.flag) s.add(op.questionId); else s.delete(op.questionId);
              state.session.flaggedIds = Array.from(s);
            } else if (op.type === 'navigate') state.curIdx = op.currentIndex;
            else if (Number.isInteger(op.selectedIndex) && op.selectedIndex >= 0) {
              state.session.answers[op.questionId] = { selectedIndex: op.selectedIndex };
            }
          });
          flushSyncQueue();
        }
      }

      bindTabLock(res.session.id);
      renderRunner();
      startTimer();
    } catch (e) {
      showAlert(e.message, true);
    }
  }

  function renderFocusHeader(ses) {
    const u = ui();
    const total = ses.questions.length;
    const ansCount = countValidAnswered(ses.answers);
    const ansPct = total > 0 ? Math.round((ansCount / total) * 100) : 0;
    const posPct = total > 0 ? Math.round(((state.curIdx + 1) / total) * 100) : 0;
    const isDark = document.body.classList.contains('dark');
    const logoSrc = isDark ? '/assets/logos/lulusaja-logo-dark.svg' : '/assets/logos/lulusaja-logo.svg';
    const warnCls = state.remainingSec <= 60 ? 'is-urgent' : state.remainingSec <= 300 ? 'is-warn' : '';

    sh().setExamFocusMode(
      true,
      `<div class="cat-focus-bar">` +
      `<div class="cat-focus-row">` +
      `<div class="cat-focus-left">` +
      `<img src="${logoSrc}" alt="LulusAja" class="cat-focus-logo">` +
      `<div class="min-w-0"><h1 class="cat-focus-title">${esc(ses.title)}</h1>` +
      `<div class="cat-focus-sub">${state.reviewOpen ? 'Tinjauan Akhir' : `Soal ${state.curIdx + 1} dari ${total}`} · ${ansCount} terjawab</div></div>` +
      `</div>` +
      `<div class="cat-focus-right">` +
      `<span id="ujSaveSlot">${u.renderSavePill(state.saveState)}</span>` +
      `<span class="cat-timer-pill ${warnCls}" aria-label="Sisa waktu ujian">${u.SVG.clock}<span data-exam-timer>${fmtTimer(state.remainingSec)}</span></span>` +
      (!state.reviewOpen
        ? `<button type="button" id="ujTogglePanel" class="cat-btn cat-btn-sm hidden lg:inline-flex" aria-label="Tampilkan atau sembunyikan panel navigasi">${u.SVG.panel}</button>` +
          `<button type="button" id="exTopReview" class="cat-btn cat-btn-sm cat-btn-primary">Tinjau Jawaban</button>`
        : `<button type="button" id="exTopBack" class="cat-btn cat-btn-sm">Kembali ke Ujian</button>`) +
      `</div></div>` +
      `<div class="cat-progress-track" role="progressbar" aria-valuenow="${ansPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progres soal terjawab">` +
      `<div class="cat-progress-position" style="width:${posPct}%"></div>` +
      `<div class="cat-progress-answered" style="width:${ansPct}%"></div></div>` +
      `</div>`
    );

    document.getElementById('ujTogglePanel')?.addEventListener('click', () => {
      state.panelCollapsed = !state.panelCollapsed;
      renderRunner();
    });
    document.getElementById('ujSaveSlot')?.querySelector('[data-cat-retry-sync]')?.addEventListener('click', flushSyncQueue);
    document.getElementById('exTopReview')?.addEventListener('click', () => {
      state.reviewOpen = true;
      renderReviewScreen();
    });
    document.getElementById('exTopBack')?.addEventListener('click', () => {
      state.reviewOpen = false;
      renderRunner();
    });
  }

  function renderPaletteInto(targetEl) {
    if (!targetEl || !state.session || !ui()) return;
    const ses = state.session;
    const flaggedSet = new Set(ses.flaggedIds || []);
    const pal = ui().renderPaletteHtml({
      items: ses.questions,
      currentIndex: state.curIdx,
      filter: state.paletteFilter,
      groupByCategory: state.program === 'cpns',
      program: state.program,
      isAnswered: (pq) => {
        const a = ses.answers && ses.answers[pq.id];
        return Boolean(a && Number.isInteger(Number(a.selectedIndex)) && Number(a.selectedIndex) >= 0);
      },
      isFlagged: (pq) => flaggedSet.has(pq.id),
      getEvalState: () => null, // NEVER leak correctness during active exam!
      jumpAttr: 'data-ex-jump',
      filterAttr: 'data-ex-filter',
    });
    targetEl.innerHTML = pal.html;
    targetEl.querySelectorAll('[data-ex-jump]').forEach((b) =>
      b.addEventListener('click', () => {
        const sheet = $('ujPaletteSheet');
        if (sheet && sheet.open) sheet.close();
        jumpTo(Number(b.dataset.exJump));
      })
    );
    targetEl.querySelectorAll('[data-ex-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        state.paletteFilter = b.dataset.exFilter || 'all';
        renderPaletteInto(targetEl);
        const side = document.getElementById('ujSidePalette');
        if (side && side !== targetEl) renderPaletteInto(side);
      })
    );
  }

  function ensureMobileBar(curIdx, total) {
    let bar = document.getElementById('ujMobileBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ujMobileBar';
      bar.className = 'cat-mobile-bar';
      document.body.appendChild(bar);
    }
    const u = ui();
    bar.innerHTML =
      `<button type="button" class="cat-btn" id="ujMobPrev" ${curIdx === 0 ? 'disabled' : ''}>${u.SVG.chevronLeft}<span>Sebelumnya</span></button>` +
      `<button type="button" class="cat-btn cat-btn-navy" id="ujMobGrid" aria-label="Buka navigasi nomor soal">${u.SVG.grid}<span>Nomor Soal</span></button>` +
      (curIdx < total - 1
        ? `<button type="button" class="cat-btn cat-btn-primary" id="ujMobNext"><span>Lanjut</span>${u.SVG.chevronRight}</button>`
        : `<button type="button" class="cat-btn cat-btn-primary" id="ujMobReview"><span>Tinjau Jawaban</span></button>`);
    bar.querySelector('#ujMobPrev')?.addEventListener('click', () => { if (state.curIdx > 0) jumpTo(state.curIdx - 1); });
    bar.querySelector('#ujMobNext')?.addEventListener('click', () => { if (state.curIdx < total - 1) jumpTo(state.curIdx + 1); });
    bar.querySelector('#ujMobReview')?.addEventListener('click', () => { state.reviewOpen = true; renderReviewScreen(); });
    bar.querySelector('#ujMobGrid')?.addEventListener('click', () => {
      renderPaletteInto(document.getElementById('ujSheetBody'));
      const sheet = $('ujPaletteSheet');
      if (sheet && !sheet.open) sheet.showModal();
    });
  }

  function jumpTo(idx) {
    if (!state.session) return;
    const total = state.session.questions.length;
    state.curIdx = Math.max(0, Math.min(total - 1, idx));
    state.reviewOpen = false;
    renderRunner();
    persistOpToServer({ type: 'navigate', currentIndex: state.curIdx });
  }

  function renderRunner() {
    const ses = state.session;
    const u = ui();
    if (!ses || !u) return;
    $('ujLobby').hidden = true;
    $('ujReview').hidden = true;
    $('ujSummary').hidden = true;
    $('ujRunner').hidden = false;

    const q = ses.questions[state.curIdx];
    const total = ses.questions.length;
    const answeredMap = ses.answers || {};
    const flaggedSet = new Set(ses.flaggedIds || []);
    const picked = answeredMap[q.id] && Number.isInteger(Number(answeredMap[q.id].selectedIndex))
      ? Number(answeredMap[q.id].selectedIndex)
      : null;
    const isFlag = flaggedSet.has(q.id);
    const ansCount = countValidAnswered(answeredMap);
    const unansCount = total - ansCount;

    renderFocusHeader(ses);

    const optsHtml = (q.options || [])
      .map(
        (opt, i) =>
          `<button type="button" data-ex-opt="${i}" role="radio" aria-checked="${picked === i ? 'true' : 'false'}" class="cat-opt ${picked === i ? 'is-selected' : ''}">` +
          `<span class="cat-opt-radio" aria-hidden="true">${LETTERS[i] || i + 1}</span>` +
          `<span class="cat-opt-text">${esc(opt)}</span></button>`
      )
      .join('');

    const tabWarnHtml = state.multiTabWarn
      ? `<div class="cat-tab-warn" role="alert">` +
        `<span>Ujian ini terdeteksi terbuka di tab lain. Hindari mengisi di dua tab bersamaan agar jawaban tidak bentrok.</span>` +
        `<button type="button" id="ujTakeoverBtn" class="cat-btn cat-btn-sm">Gunakan Tab Ini</button></div>`
      : '';

    $('ujRunner').innerHTML =
      `<div id="ujTimerReminder" hidden></div>` +
      tabWarnHtml +
      `<div class="cat-exam-layout ${state.panelCollapsed ? 'is-panel-collapsed' : ''}">` +
      `<article class="cat-q-card" aria-label="Soal ${state.curIdx + 1}">` +
      `<div class="cat-q-meta">` +
      `<div class="cat-q-badges"><span class="cat-badge cat-badge-navy">${esc(q.category)}</span><span class="cat-badge">Soal ${state.curIdx + 1} dari ${total}</span></div>` +
      `<button type="button" id="exFlagBtn" class="cat-btn cat-btn-sm cat-btn-flag ${isFlag ? 'is-active' : ''}" aria-pressed="${isFlag ? 'true' : 'false'}">${isFlag ? u.SVG.flagFill : u.SVG.flag}<span>${isFlag ? 'Ditandai Ragu-ragu' : 'Ragu-ragu'}</span></button>` +
      `</div>` +
      `<p class="cat-q-prompt">${esc(q.text)}</p>` +
      (q.svgAsset
        ? `<div class="flex justify-center"><button type="button" id="exZoomBtn" class="cat-diagram-btn" aria-label="Perbesar gambar soal"><img src="${esc(q.svgAsset)}" alt="Diagram soal"><span style="font-size:11.5px;color:#475569;display:inline-flex;align-items:center;gap:4px">${u.SVG.zoom}<span>Ketuk untuk memperbesar</span></span></button></div>`
        : '') +
      `<div class="cat-options" role="radiogroup" aria-label="Pilihan jawaban">${optsHtml}</div>` +
      `<div class="cat-ctrl-row">` +
      `<div class="cat-ctrl-group">` +
      `<button type="button" id="exPrev" class="cat-btn cat-btn-sm" ${state.curIdx === 0 ? 'disabled' : ''}>${u.SVG.chevronLeft}<span>Sebelumnya</span></button>` +
      `<button type="button" id="exClearBtn" class="cat-btn cat-btn-sm cat-btn-clear" ${picked === null ? 'disabled' : ''}>${u.SVG.trash}<span>Hapus Jawaban</span></button>` +
      `</div>` +
      `<div class="cat-ctrl-group">` +
      (state.curIdx < total - 1
        ? `<button type="button" id="exSkip" class="cat-btn cat-btn-sm">${u.SVG.skip}<span>Lewati</span></button>` +
          `<button type="button" id="exNext" class="cat-btn cat-btn-sm cat-btn-primary"><span>Berikutnya</span>${u.SVG.chevronRight}</button>`
        : `<button type="button" id="exReviewBtn" class="cat-btn cat-btn-sm cat-btn-primary">Tinjau Jawaban</button>`) +
      `</div></div></article>` +
      `<aside class="cat-side-panel" aria-label="Panel Navigasi Soal">` +
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">` +
      `<strong style="font-size:13.5px">Navigasi Nomor Soal</strong>` +
      `<span class="cat-timer-pill ${state.remainingSec <= 60 ? 'is-urgent' : state.remainingSec <= 300 ? 'is-warn' : ''}" style="font-size:12.5px;padding:3px 9px"><span data-exam-timer>${fmtTimer(state.remainingSec)}</span></span></div>` +
      `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center">` +
      `<div class="cat-stat-box" style="padding:7px"><div style="font-size:15px;font-weight:800;color:var(--cat-emerald)">${ansCount}</div><div style="font-size:10.5px;color:var(--cat-muted)">Terjawab</div></div>` +
      `<div class="cat-stat-box" style="padding:7px"><div style="font-size:15px;font-weight:800">${unansCount}</div><div style="font-size:10.5px;color:var(--cat-muted)">Kosong</div></div>` +
      `<div class="cat-stat-box" style="padding:7px"><div style="font-size:15px;font-weight:800;color:var(--cat-amber)">${flaggedSet.size}</div><div style="font-size:10.5px;color:var(--cat-muted)">Ragu-ragu</div></div>` +
      `</div>` +
      `<div id="ujSidePalette" style="display:grid;gap:10px"></div>` +
      `<button type="button" id="exSideReviewBtn" class="cat-btn cat-btn-sm cat-btn-navy w-full">Tinjau Jawaban &amp; Kumpulkan</button>` +
      `</aside>` +
      `</div>`;

    updateTimerBanner();
    renderPaletteInto(document.getElementById('ujSidePalette'));
    ensureMobileBar(state.curIdx, total);

    $('exZoomBtn')?.addEventListener('click', () => u.openZoomDialog(q.svgAsset, 'Diagram soal'));
    $('exPrev')?.addEventListener('click', () => jumpTo(state.curIdx - 1));
    $('exNext')?.addEventListener('click', () => jumpTo(state.curIdx + 1));
    $('exSkip')?.addEventListener('click', () => jumpTo(state.curIdx + 1));
    $('exReviewBtn')?.addEventListener('click', () => { state.reviewOpen = true; renderReviewScreen(); });
    $('exSideReviewBtn')?.addEventListener('click', () => { state.reviewOpen = true; renderReviewScreen(); });
    document.getElementById('ujTakeoverBtn')?.addEventListener('click', () => {
      if (state.lockMgr) state.lockMgr.takeover();
      state.multiTabWarn = false;
      renderRunner();
    });

    $('exFlagBtn')?.addEventListener('click', () => {
      const nextFlag = !flaggedSet.has(q.id);
      if (nextFlag) flaggedSet.add(q.id);
      else flaggedSet.delete(q.id);
      ses.flaggedIds = Array.from(flaggedSet);
      renderRunner();
      persistOpToServer({ type: 'flag', questionId: q.id, flag: nextFlag });
    });

    $('exClearBtn')?.addEventListener('click', () => {
      if (picked === null) return;
      const prev = picked;
      delete ses.answers[q.id];
      if (!Array.isArray(ses.clearedIds)) ses.clearedIds = [];
      if (!ses.clearedIds.includes(q.id)) ses.clearedIds.push(q.id);
      renderRunner();
      persistOpToServer({ type: 'clear', questionId: q.id, clear: true });
      u.showUndoToast('Jawaban dihapus.', {
        undoLabel: 'Batalkan',
        onUndo: () => {
          ses.answers[q.id] = { selectedIndex: prev };
          ses.clearedIds = (ses.clearedIds || []).filter((id) => id !== q.id);
          renderRunner();
          persistOpToServer({ type: 'answer', questionId: q.id, selectedIndex: prev });
        },
      });
    });

    $('ujRunner').querySelectorAll('[data-ex-opt]').forEach((b) =>
      b.addEventListener('click', () => {
        const chosen = Number(b.dataset.exOpt);
        ses.answers[q.id] = { selectedIndex: chosen };
        if (Array.isArray(ses.clearedIds)) ses.clearedIds = ses.clearedIds.filter((id) => id !== q.id);
        renderRunner();
        persistOpToServer({ type: 'answer', questionId: q.id, selectedIndex: chosen });
      })
    );
  }

  // Final Pre-Submit Review Screen ("Tinjau Jawabanmu", CAT 04)
  function renderReviewScreen() {
    const ses = state.session;
    const u = ui();
    if (!ses || !u) return;
    removeMobileBar();
    $('ujLobby').hidden = true;
    $('ujRunner').hidden = true;
    $('ujSummary').hidden = true;
    $('ujReview').hidden = false;
    renderFocusHeader(ses);

    const total = ses.questions.length;
    const flaggedSet = new Set(ses.flaggedIds || []);
    const unansweredIdx = [];
    const flaggedIdx = [];
    let answeredCount = 0;

    ses.questions.forEach((pq, i) => {
      const a = ses.answers && ses.answers[pq.id];
      const hasAns = Boolean(a && Number.isInteger(Number(a.selectedIndex)) && Number(a.selectedIndex) >= 0);
      if (hasAns) answeredCount += 1;
      else unansweredIdx.push(i);
      if (flaggedSet.has(pq.id)) flaggedIdx.push(i);
    });

    const unsynced = getUnsyncedCount();
    const unsyncedHtml = unsynced > 0
      ? `<div class="cat-timer-banner is-urgent" role="alert">` +
        `<span>Ada ${unsynced} perubahan yang belum tersinkron ke server. Pastikan koneksi aktif sebelum mengumpulkan.</span>` +
        `<button type="button" id="revSyncBtn" class="cat-btn cat-btn-sm">Coba Sinkron</button></div>`
      : '';

    $('ujReview').innerHTML =
      `<div class="cat-q-card" style="max-width:820px">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div><h2 style="margin:0;font-size:20px;font-weight:800">Tinjau Jawabanmu</h2>` +
      `<p style="margin:4px 0 0;font-size:13px;color:var(--cat-muted)">Periksa ringkasan sebelum mengumpulkan. Soal ragu-ragu tetap dapat berupa soal yang sudah dijawab atau masih kosong.</p></div>` +
      `<span class="cat-timer-pill ${state.remainingSec <= 60 ? 'is-urgent' : state.remainingSec <= 300 ? 'is-warn' : ''}">${u.SVG.clock}<span data-exam-timer>${fmtTimer(state.remainingSec)}</span></span></div>` +
      unsyncedHtml +
      `<div class="cat-review-grid">` +
      `<div class="cat-stat-box"><div class="cat-stat-label">Total Soal</div><div class="cat-stat-val">${total}</div></div>` +
      `<div class="cat-stat-box"><div class="cat-stat-label">Sudah Dijawab</div><div class="cat-stat-val" style="color:var(--cat-emerald)">${answeredCount}</div></div>` +
      `<div class="cat-stat-box"><div class="cat-stat-label">Belum Dijawab</div><div class="cat-stat-val" style="color:${unansweredIdx.length ? 'var(--cat-red)' : 'var(--cat-ink)'}">${unansweredIdx.length}</div></div>` +
      `<div class="cat-stat-box"><div class="cat-stat-label">Ditandai Ragu-ragu</div><div class="cat-stat-val" style="color:var(--cat-amber)">${flaggedIdx.length}</div></div>` +
      `</div>` +
      (unansweredIdx.length
        ? `<div class="grid gap-1.5"><strong style="font-size:13px">Soal Belum Dijawab (${unansweredIdx.length}):</strong>` +
          `<div class="cat-chip-list">${unansweredIdx.map((i) => `<button type="button" class="cat-btn cat-btn-sm" data-rev-jump="${i}" style="min-height:34px;padding:4px 10px">${i + 1}</button>`).join('')}</div></div>`
        : `<div style="font-size:13px;font-weight:700;color:var(--cat-emerald)">Semua soal sudah memiliki jawaban.</div>`) +
      (flaggedIdx.length
        ? `<div class="grid gap-1.5"><strong style="font-size:13px">Soal Ditandai Ragu-ragu (${flaggedIdx.length}):</strong>` +
          `<div class="cat-chip-list">${flaggedIdx.map((i) => `<button type="button" class="cat-btn cat-btn-sm cat-btn-flag is-active" data-rev-jump="${i}" style="min-height:34px;padding:4px 10px">${i + 1}</button>`).join('')}</div></div>`
        : '') +
      `<div class="cat-ctrl-row">` +
      `<div class="cat-ctrl-group">` +
      (unansweredIdx.length ? `<button type="button" id="revCheckEmpty" class="cat-btn cat-btn-sm">Periksa Soal Kosong</button>` : '') +
      (flaggedIdx.length ? `<button type="button" id="revCheckFlag" class="cat-btn cat-btn-sm cat-btn-flag is-active">Periksa Soal Ragu-ragu</button>` : '') +
      `<button type="button" id="revBackBtn" class="cat-btn cat-btn-sm">Kembali ke Ujian</button>` +
      `</div>` +
      `<button type="button" id="revSubmitBtn" class="cat-btn cat-btn-primary">Kumpulkan Ujian</button>` +
      `</div></div>`;

    $('ujReview').querySelectorAll('[data-rev-jump]').forEach((b) =>
      b.addEventListener('click', () => jumpTo(Number(b.dataset.revJump)))
    );
    $('revCheckEmpty')?.addEventListener('click', () => jumpTo(unansweredIdx[0]));
    $('revCheckFlag')?.addEventListener('click', () => jumpTo(flaggedIdx[0]));
    $('revBackBtn')?.addEventListener('click', () => { state.reviewOpen = false; renderRunner(); });
    $('revSyncBtn')?.addEventListener('click', async () => { await flushSyncQueue(); renderReviewScreen(); });
    $('revSubmitBtn')?.addEventListener('click', openSubmitConfirm);
  }

  function openSubmitConfirm() {
    const ses = state.session;
    if (!ses) return;
    const total = ses.questions.length;
    const ans = countValidAnswered(ses.answers);
    const unanswered = total - ans;
    $('subBody').textContent = `${unanswered > 0 ? `Masih ada ${unanswered} soal belum dijawab. ` : `Semua ${total} soal sudah dijawab. `}Setelah dikumpulkan, jawaban tidak dapat diubah kembali.`;
    $('ujSubmitDlg').showModal();
  }

  function finishWithSummary(summary) {
    stopTimer();
    removeMobileBar();
    if (state.lockMgr) { state.lockMgr.destroy(); state.lockMgr = null; }
    if (state.session && st()) st().clearLocal(storageKeyFor(state.session));
    const url = new URL(window.location.href);
    url.searchParams.delete('session');
    window.history.replaceState({}, '', url.toString());
    state.session = null;
    state.reviewOpen = false;
    renderSummary(summary);
  }

  async function finishCurrentSession(expired = false) {
    if (!state.session || state.submitting) return;
    state.submitting = true;
    stopTimer();
    try {
      await flushSyncQueue();
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/finish`, {
        method: 'POST',
        body: JSON.stringify({ expired }),
      });
      finishWithSummary(res.summary);
    } catch (e) {
      showAlert(e.message, true);
    } finally {
      state.submitting = false;
    }
  }

  function renderSummary(sum) {
    sh().setExamFocusMode(false);
    removeMobileBar();
    $('ujLobby').hidden = true;
    $('ujRunner').hidden = true;
    $('ujReview').hidden = true;
    $('ujSummary').hidden = false;
    if (!sum) return;

    $('ujSummary').innerHTML =
      `<div class="la-card p-6 grid gap-4">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div><span class="la-tag" style="background:var(--em-soft);color:var(--em)">UJIAN SELESAI</span><h1 class="text-xl md:text-2xl font-extrabold m-0 mt-1">${esc(sum.title)}</h1></div>` +
      `<div class="text-right"><div class="text-3xl font-extrabold" style="color:var(--em)">${sum.totalScore} / ${sum.maxPossible}</div><div class="text-xs" style="color:var(--muted)">Akurasi ${sum.accuracyPct}% · Skor ${sum.percentage}%</div></div></div>` +
      `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Benar / Terbaik</div><div class="text-xl font-extrabold" style="color:var(--em)">${sum.correctCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Belum Tepat</div><div class="text-xl font-extrabold" style="color:#b42318">${sum.incorrectCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Tidak Dijawab</div><div class="text-xl font-extrabold">${sum.unansweredCount}</div></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Durasi</div><div class="text-xl font-extrabold">${fmtTimer(sum.durationSec)}</div></div></div>` +
      `<div class="p-4 rounded-xl text-sm" style="background:var(--bg)"><strong>Rekomendasi berikutnya:</strong> ${esc(sum.nextRecommendation)}</div>` +
      `<div class="flex flex-wrap gap-2">` +
      (sum.pdfUrl ? `<a href="${esc(sum.pdfUrl)}" target="_blank" rel="noopener" class="la-btn la-btn-sm la-btn-primary">Unduh Rapor PDF</a>` : '') +
      `<button type="button" id="sumPrintBtn" class="la-btn la-btn-sm">Cetak Hasil</button>` +
      `<a href="/hasil?attemptId=${encodeURIComponent(sum.attemptId || '')}&program=${state.program}" class="la-btn la-btn-sm">Lihat di Riwayat</a>` +
      `<button type="button" id="sumBackBtn" class="la-btn la-btn-sm la-btn-lime">Kembali ke Ruang Ujian</button></div></div>` +
      `<div class="la-card p-5 grid gap-3"><h2 class="text-base font-extrabold m-0">Pembahasan Jawaban</h2>` +
      (sum.reviewItems || [])
        .map(
          (r, i) =>
            `<div class="p-3.5 rounded-xl border grid gap-1 text-xs md:text-sm" style="border-color:${r.isCorrect ? '#86efac' : '#fecaca'}">` +
            `<div class="flex justify-between gap-2 font-bold"><span>#${i + 1} · ${esc(r.category)}</span><span style="color:${r.isCorrect ? '#047857' : '#b42318'}">${r.unanswered ? 'Tidak dijawab' : r.isCorrect ? 'Benar / Terbaik' : 'Perlu ulasan'} (${r.score}/${r.maxScore})</span></div>` +
            `<div class="font-semibold">${esc(r.prompt)}</div>` +
            `<div style="color:var(--muted)">${esc(r.explanation || r.shortExplanation || '')}</div></div>`
        )
        .join('') +
      `</div>`;

    $('sumPrintBtn').onclick = () => window.print();
    $('sumBackBtn').onclick = () => { loadCatalog(); };
  }

  async function loadCatalog() {
    try {
      const reqs = [sh().apiFetch(`/api/workspace/exams?program=${encodeURIComponent(state.program)}`)];
      if (state.program === 'cpns') {
        reqs.push(sh().apiFetch('/api/cpns/packages').catch(() => null));
      }
      const [data, pkgData] = await Promise.all(reqs);
      state.catalog = data.catalog || [];
      state.scheduled = data.scheduled || [];
      state.activeSessions = data.activeSessions || [];
      state.history = data.history || [];
      if (pkgData && pkgData.ok) {
        state.packages = pkgData.packages || [];
        state.packageSummary = pkgData.summary || null;
        state.readiness = pkgData.readiness || null;
      } else {
        state.packages = [];
        state.packageSummary = null;
        state.readiness = null;
      }
      renderLobby();
    } catch (e) {
      $('ujCatalog').innerHTML = `<div class="la-card p-6 text-sm" style="color:#991b1b">${esc(e.message)}</div>`;
    }
  }

  async function init() {
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) { try { await fb.ready; } catch (_) {} }
    state.program = sh().getActiveProgram();
    if (ui()) ui().applyProgramAccent(state.program);
    await sh().mount({ activeRoute: 'ujian', program: state.program, title: 'Try Out & Ujian' });

    $('ujProgSwitch').value = state.program;
    $('ujProgSwitch').addEventListener('change', (e) => {
      state.program = sh().setActiveProgram(e.target.value);
      if (ui()) ui().applyProgramAccent(state.program);
      sh().mount({ activeRoute: 'ujian', program: state.program, title: 'Try Out & Ujian' });
      loadCatalog();
    });
    $('preCancel').onclick = () => $('ujPreDlg').close();
    $('preConfirm').onclick = () => {
      $('ujPreDlg').close();
      if (state.pendingExam) startExam(state.pendingExam);
    };
    $('subCancel').onclick = () => $('ujSubmitDlg').close();
    $('subConfirm').onclick = () => {
      $('ujSubmitDlg').close();
      finishCurrentSession(false);
    };
    $('ujSheetClose')?.addEventListener('click', () => $('ujPaletteSheet').close());
    $('ujSheetReviewBtn')?.addEventListener('click', () => {
      $('ujPaletteSheet').close();
      state.reviewOpen = true;
      renderReviewScreen();
    });

    window.addEventListener('online', () => {
      state.online = true;
      if (state.session) flushSyncQueue();
    });
    window.addEventListener('offline', () => {
      state.online = false;
      if (state.session) setSaveState('offline');
    });

    const sp = new URLSearchParams(window.location.search);
    if (sp.get('session')) {
      resumeSession(sp.get('session'));
    } else {
      loadCatalog();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
