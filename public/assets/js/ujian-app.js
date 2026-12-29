// LulusAja 2.0 — Phase 08.3 Examination Center (Ruang Ujian)
// Server-authoritative timer, autosave, refresh recovery, duplicate submit prevention,
// focus mode hiding global nav, zero answer keys/explanations during active exam.
(function () {
  'use strict';
  const sh = () => window.LulusAjaShell;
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
    packages: [],
    packageSummary: null,
    pkgFilter: 'all',
    readiness: null,
  };

  function showAlert(msg, isErr) {
    const el = $('ujAlert');
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isErr ? '#dc2626' : '#047857';
    el.style.color = isErr ? '#991b1b' : '#065f46';
    setTimeout(() => { el.hidden = true; }, 4500);
  }

  function fmtTimer(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${p(h)}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
  }

  function stopTimer() {
    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
  }

  function startTimer() {
    stopTimer();
    const tick = () => {
      if (!state.session || !state.session.deadlineAt) return;
      state.remainingSec = Math.max(0, Math.round((state.session.deadlineAt - Date.now()) / 1000));
      const tEl = document.getElementById('examTimerText');
      if (tEl) {
        tEl.textContent = fmtTimer(state.remainingSec);
        if (state.remainingSec <= 60) tEl.style.color = '#dc2626';
      }
      if (state.remainingSec <= 0) {
        stopTimer();
        finishCurrentSession(true);
      }
    };
    tick();
    state.timerHandle = setInterval(tick, 1000);
  }

  function renderLobby() {
    stopTimer();
    sh().setExamFocusMode(false);
    $('ujLobby').hidden = false;
    $('ujRunner').hidden = true;
    $('ujSummary').hidden = true;

    const tabs = [
      { id: 'all', label: 'Semua Ujian' },
      { id: 'simulasi', label: 'Simulasi CAT' },
      { id: 'tryout-mandiri', label: 'Tryout Mandiri' },
      { id: 'scheduled', label: 'Tryout Terjadwal' },
      { id: 'mini', label: 'Mini Tryout' },
      { id: 'diagnostik', label: 'Tes Diagnostik' },
      { id: 'kategori', label: 'Ujian per Kategori' },
      { id: 'active', label: 'Ujian Berlangsung' },
      { id: 'history', label: 'Riwayat Ujian' },
    ];
    $('ujTabs').innerHTML = tabs
      .map((t) => `<button type="button" data-utab="${t.id}" class="la-btn la-btn-sm shrink-0 ${state.tab === t.id ? 'la-btn-navy' : ''}">${esc(t.label)}</button>`)
      .join('');
    $('ujTabs').querySelectorAll('[data-utab]').forEach((b) =>
      b.addEventListener('click', () => { state.tab = b.dataset.utab; renderLobby(); })
    );

    // Unfinished active sessions banner
    if (state.activeSessions.length > 0) {
      $('ujActiveBanner').hidden = false;
      $('ujActiveBanner').innerHTML =
        `<div class="text-xs font-extrabold" style="color:#92400e">Ujian Berlangsung (${state.activeSessions.length})</div>` +
        state.activeSessions
          .map(
            (s) =>
              `<div class="flex flex-wrap items-center justify-between gap-2 text-sm">` +
              `<span><strong>${esc(s.title)}</strong> · ${s.answeredCount}/${s.totalQuestions} terjawab</span>` +
              `<button type="button" class="la-btn la-btn-sm la-btn-lime" data-resume="${esc(s.id)}">Lanjutkan Ujian</button></div>`
          )
          .join('');
      $('ujActiveBanner').querySelectorAll('[data-resume]').forEach((b) =>
        b.addEventListener('click', () => resumeSession(b.dataset.resume))
      );
    } else {
      $('ujActiveBanner').hidden = true;
    }

    renderReadinessCard();
    renderPackagesSection();

    const catEl = $('ujCatalog');
    const extraEl = $('ujExtraSection');
    extraEl.innerHTML = '';

    if (state.tab === 'history') {
      catEl.innerHTML = '';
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

    if (state.tab === 'scheduled') {
      catEl.innerHTML = '';
      extraEl.innerHTML = state.scheduled
        .map(
          (sc) =>
            `<div class="la-card p-5 flex flex-wrap items-center justify-between gap-3">` +
            `<div><span class="la-tag" style="background:var(--em-soft);color:var(--em)">JADWAL</span><h2 class="text-base font-extrabold m-0 mt-1">${esc(sc.title)}</h2><p class="text-xs m-0 mt-1" style="color:var(--muted)">${esc(sc.scheduleLabel)} · ${esc(sc.note)}</p></div>` +
            `<button type="button" class="la-btn la-btn-sm la-btn-primary" data-start-id="${esc(sc.examId)}">Ikuti Sekarang</button></div>`
        )
        .join('');
      extraEl.querySelectorAll('[data-start-id]').forEach((b) =>
        b.addEventListener('click', () => openPreDialog(b.dataset.startId))
      );
      return;
    }

    if (state.tab === 'active') {
      catEl.innerHTML = state.activeSessions.length ? '' : '<div class="la-card p-6 md:col-span-3 text-sm text-center" style="color:var(--muted)">Tidak ada ujian yang sedang berlangsung.</div>';
      return;
    }

    const filtered = state.tab === 'all' ? state.catalog : state.catalog.filter((e) => e.examType === state.tab);
    catEl.innerHTML = filtered.length
      ? filtered
          .map(
            (e) =>
              `<article class="la-card p-5 flex flex-col justify-between gap-3">` +
              `<div class="grid gap-1.5">` +
              `<div class="flex items-center justify-between gap-2"><span class="la-tag" style="background:${e.locked ? '#fef3c7' : 'var(--em-soft)'};color:${e.locked ? '#92400e' : 'var(--em)'}">${e.locked ? 'PREMIUM' : 'TERSEDIA'}</span><span class="text-xs font-bold" style="color:var(--muted)">${e.questionCount} soal · ${e.durationMin} mnt</span></div>` +
              `<h2 class="text-base font-extrabold m-0">${esc(e.title)}</h2>` +
              `<p class="text-xs m-0 leading-relaxed" style="color:var(--muted)">${esc(e.desc)}</p></div>` +
              (e.locked
                ? `<a href="/akun?tab=langganan&program=${state.program}" class="la-btn la-btn-sm">Buka dengan Premium</a>`
                : `<button type="button" class="la-btn la-btn-sm la-btn-primary" data-start-id="${esc(e.id)}">Mulai Ujian</button>`) +
              `</article>`
          )
          .join('')
      : '<div class="la-card p-6 md:col-span-3 text-sm text-center" style="color:var(--muted)">Belum ada paket ujian pada kategori ini.</div>';

    catEl.querySelectorAll('[data-start-id]').forEach((b) =>
      b.addEventListener('click', () => openPreDialog(b.dataset.startId))
    );
  }

  function renderReadinessCard() {
    const el = $('ujReadiness');
    if (!el) return;
    if (state.program !== 'cpns' || !state.readiness || state.tab === 'history' || state.tab === 'active') {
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
    if (state.program !== 'cpns' || !state.packages.length || !['all', 'simulasi'].includes(state.tab)) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    const filters = [
      { id: 'all', label: 'Semua' },
      { id: 'belum_dikerjakan', label: 'Belum Dikerjakan' },
      { id: 'sedang_berlangsung', label: 'Sedang Berlangsung' },
      { id: 'selesai', label: 'Selesai' },
      { id: 'favorit', label: 'Favorit' },
    ];
    const sum = state.packageSummary || {};
    const list = state.packages.filter((p) => {
      if (state.pkgFilter === 'all') return true;
      if (state.pkgFilter === 'favorit') return p.isFavorite;
      return p.completionStatus === state.pkgFilter;
    });
    const statusBadge = (p) => {
      if (p.isPlayableForLearners) return { text: p.locked ? 'PREMIUM' : 'SIAP DIGUNAKAN', bg: p.locked ? '#fef3c7' : 'var(--em-soft)', fg: p.locked ? '#92400e' : 'var(--em)' };
      if (p.publicationStatus === 'in_review') return { text: 'MENUNGGU TINJAUAN', bg: '#eff6ff', fg: '#1e40af' };
      return { text: 'CETAK BIRU', bg: 'var(--bg)', fg: 'var(--muted)' };
    };
    const compLabel = {
      belum_dikerjakan: 'Belum Dikerjakan',
      sedang_berlangsung: 'Sedang Berlangsung',
      selesai: 'Selesai',
    };
    const cards = list.length
      ? list.map((p) => {
          const st = statusBadge(p);
          const action = p.isPlayableForLearners
            ? (p.activeSessionId
              ? `<button type="button" class="la-btn la-btn-sm la-btn-lime" data-pkg-resume="${esc(p.activeSessionId)}">Lanjutkan</button>`
              : (p.locked
                ? `<a href="/akun?tab=langganan&program=cpns" class="la-btn la-btn-sm">Buka dengan Premium</a>`
                : `<button type="button" class="la-btn la-btn-sm la-btn-primary" data-pkg-start="${esc(p.id)}">Mulai Simulasi</button>`))
            : `<button type="button" disabled class="la-btn la-btn-sm opacity-60 cursor-not-allowed">${p.publicationStatus === 'in_review' ? 'Menunggu Persetujuan Akademik' : 'Belum Tersedia'}</button>`;
          return (
            `<article class="la-card p-4 flex flex-col justify-between gap-2.5 min-w-0">` +
            `<div class="grid gap-1.5">` +
            `<div class="flex items-center justify-between gap-2 flex-wrap">` +
            `<span class="la-tag" style="background:${st.bg};color:${st.fg}">${esc(st.text)}</span>` +
            `<button type="button" data-pkg-fav="${esc(p.id)}" class="text-sm font-bold bg-transparent border-0 cursor-pointer px-1" style="color:${p.isFavorite ? '#d97706' : 'var(--muted)'}" aria-label="Favorit ${esc(p.title)}">${p.isFavorite ? '★' : '☆'}</button></div>` +
            `<h3 class="text-sm md:text-base font-extrabold m-0">${esc(p.id)} · ${esc(p.title)}</h3>` +
            `<div class="text-[11px] font-semibold" style="color:var(--muted)">${p.questionCount}/${p.targetQuestionCount} soal · ${p.durationMinutes} mnt · ${esc(p.difficultyProfile)}</div>` +
            `<p class="text-xs m-0 leading-relaxed" style="color:var(--muted)">${esc(p.description)}</p>` +
            `<div class="flex flex-wrap gap-x-3 gap-y-1 text-[11px] pt-1" style="color:var(--muted)">` +
            `<span>Status: <strong>${esc(compLabel[p.completionStatus] || p.completionStatus)}</strong></span>` +
            `<span>Terakhir: <strong>${p.lastScore ? `${p.lastScore.totalScore}/${p.lastScore.maxPossible}` : '—'}</strong></span>` +
            `<span>Terbaik: <strong>${p.bestScore ? `${p.bestScore.totalScore}/${p.bestScore.maxPossible}` : '—'}</strong></span>` +
            `<span>Akses: <strong>${esc(p.entitlementLabel)}</strong></span>` +
            `</div></div>` +
            `<div class="pt-1">${action}</div></article>`
          );
        }).join('')
      : `<div class="la-card p-5 md:col-span-2 lg:col-span-3 text-xs md:text-sm text-center" style="color:var(--muted)">Tidak ada paket SKD yang cocok dengan filter ini.</div>`;

    el.innerHTML =
      `<div class="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2 min-w-0 w-full max-w-full">` +
      `<div class="min-w-0 max-w-full"><h2 class="text-base md:text-lg font-extrabold m-0 break-words">Seri Paket Simulasi SKD 2026 (Persiapan CPNS 2027)</h2>` +
      `<p class="text-[11px] md:text-xs m-0 mt-0.5 break-words" style="color:var(--muted)">${sum.completePublishedPackages || 0} siap digunakan · ${sum.completeReviewPackages || 0} menunggu tinjauan akademik · ${sum.incompleteDraftSlots || 0} slot cetak biru. Nol soal berulang antar paket. (130 mnt khusus disabilitas sensorik netra sesuai formasi khusus.)</p></div>` +
      `<div class="flex gap-1.5 overflow-x-auto pb-1 min-w-0 w-full max-w-full">${filters.map((f) => `<button type="button" data-pkg-filter="${f.id}" class="la-btn la-btn-sm shrink-0 ${state.pkgFilter === f.id ? 'la-btn-navy' : ''}">${esc(f.label)}</button>`).join('')}</div></div>` +
      `<div class="grid md:grid-cols-2 lg:grid-cols-3 gap-3 min-w-0 w-full max-w-full">${cards}</div>`;

    el.querySelectorAll('[data-pkg-filter]').forEach((b) =>
      b.addEventListener('click', () => { state.pkgFilter = b.dataset.pkgFilter; renderPackagesSection(); })
    );
    el.querySelectorAll('[data-pkg-resume]').forEach((b) =>
      b.addEventListener('click', () => resumeSession(b.dataset.pkgResume))
    );
    el.querySelectorAll('[data-pkg-start]').forEach((b) =>
      b.addEventListener('click', () => {
        const simExam = state.catalog.find((e) => e.examType === 'simulasi' && e.questionCount >= 100) || state.catalog.find((e) => e.examType === 'simulasi');
        if (simExam) openPreDialog(simExam.id);
        else showAlert('Paket simulasi belum siap dimulai pada akun ini.', true);
      })
    );
    el.querySelectorAll('[data-pkg-fav]').forEach((b) =>
      b.addEventListener('click', async () => {
        const pid = b.dataset.pkgFav;
        try {
          const res = await sh().apiFetch('/api/workspace/bookmarks', {
            method: 'POST',
            body: JSON.stringify({ program: 'cpns', kind: 'package', itemId: pid, title: pid }),
          });
          const target = state.packages.find((x) => x.id === pid);
          if (target) target.isFavorite = Boolean(res.bookmarked);
          renderPackagesSection();
        } catch (e) {
          showAlert(e.message || 'Masuk akun untuk menyimpan favorit paket.', true);
        }
      })
    );
  }

  function openPreDialog(examId) {
    const exam = state.catalog.find((e) => e.id === examId);
    if (!exam) return;
    state.pendingExam = exam;
    $('preTitle').textContent = exam.title;
    $('preBody').innerHTML =
      `<p class="m-0"><strong>Jumlah soal:</strong> ${exam.questionCount} soal · <strong>Durasi:</strong> ${exam.durationMin} menit</p>` +
      `<p class="m-0">Selama ujian berlangsung, menu navigasi disembunyikan dan pembahasan tidak ditampilkan hingga ujian selesai. Timer disinkronkan dengan server.</p>` +
      `<p class="m-0">Jika halaman termuat ulang, jawabanmu tetap tersimpan dan kamu dapat melanjutkan sisa waktu yang ada.</p>`;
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
          examType: exam.examType,
          title: exam.title,
          category: exam.category || '',
          count: exam.questionCount,
          durationMin: exam.durationMin,
        }),
      });
      state.session = res.session;
      state.curIdx = 0;
      const url = new URL(window.location.href);
      url.searchParams.set('session', res.session.id);
      window.history.replaceState({}, '', url.toString());
      renderRunner();
      startTimer();
    } catch (e) {
      showAlert(e.message, true);
    }
  }

  async function resumeSession(sessionId) {
    try {
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(sessionId)}`);
      if (res.session && res.session.status === 'completed') {
        renderSummary(res.session.summary || res.summary);
        return;
      }
      state.session = res.session;
      state.curIdx = res.session.currentIndex || 0;
      renderRunner();
      startTimer();
    } catch (e) {
      showAlert(e.message, true);
    }
  }

  function renderRunner() {
    const ses = state.session;
    if (!ses) return;
    $('ujLobby').hidden = true;
    $('ujSummary').hidden = true;
    $('ujRunner').hidden = false;

    const q = ses.questions[state.curIdx];
    const total = ses.questions.length;
    const answeredMap = ses.answers || {};
    const flaggedSet = new Set(ses.flaggedIds || []);
    const picked = answeredMap[q.id] ? answeredMap[q.id].selectedIndex : -1;
    const answeredCount = Object.keys(answeredMap).length;

    sh().setExamFocusMode(
      true,
      `<div class="flex flex-wrap items-center justify-between gap-2 py-1">` +
      `<div class="min-w-0"><strong class="text-sm">${esc(ses.title)}</strong> <span class="text-xs ml-2" style="color:var(--muted)">${answeredCount}/${total} terjawab</span></div>` +
      `<div class="flex items-center gap-2">` +
      `<span class="la-tag" style="background:${state.online ? 'var(--em-soft)' : '#fee2e2'};color:${state.online ? 'var(--em)' : '#991b1b'}">${state.online ? 'Tersambung' : 'Luring'}</span>` +
      `<span id="examTimerText" class="la-tag" style="background:var(--navy);color:#fff;font-variant-numeric:tabular-nums">${fmtTimer(state.remainingSec)}</span>` +
      `<button type="button" id="exTopSubmit" class="la-btn la-btn-sm la-btn-lime">Selesai</button>` +
      `</div></div>`
    );

    const optsHtml = (q.options || [])
      .map(
        (opt, i) =>
          `<button type="button" data-ex-opt="${i}" class="w-full text-left p-3.5 rounded-xl border flex gap-2.5 items-start min-h-[48px] cursor-pointer" style="background:${picked === i ? 'var(--em-soft)' : 'var(--card)'};border-color:${picked === i ? 'var(--em)' : 'var(--line)'};color:var(--ink)">` +
          `<strong class="shrink-0">${LETTERS[i] || i + 1}.</strong><span>${esc(opt)}</span></button>`
      )
      .join('');

    const paletteHtml = ses.questions
      .map((pq, i) => {
        const isCur = i === state.curIdx;
        const isAns = answeredMap[pq.id] !== undefined && answeredMap[pq.id].selectedIndex >= 0;
        const isFlag = flaggedSet.has(pq.id);
        let bg = 'var(--card)', color = 'var(--ink)', border = 'var(--line)';
        if (isFlag) { bg = '#fef3c7'; color = '#92400e'; border = '#d97706'; }
        else if (isAns) { bg = 'var(--em)'; color = '#fff'; border = 'var(--em)'; }
        if (isCur) border = 'var(--navy)';
        return `<button type="button" data-ex-jump="${i}" class="h-10 rounded-lg font-extrabold text-xs border-2 cursor-pointer" style="background:${bg};color:${color};border-color:${border}">${i + 1}</button>`;
      })
      .join('');

    $('ujRunner').innerHTML =
      `<article class="la-card p-5 lg:col-span-3 grid gap-4">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<span class="text-xs font-extrabold" style="color:var(--muted)">Soal ${state.curIdx + 1} dari ${total} · ${esc(q.category)}</span>` +
      `<button type="button" id="exFlagBtn" class="la-btn la-btn-sm">${flaggedSet.has(q.id) ? '★ Ditandai Ragu' : '☆ Tandai Ragu'}</button></div>` +
      `<h2 class="text-base md:text-lg font-bold leading-relaxed m-0">${esc(q.text)}</h2>` +
      (q.svgAsset ? `<div class="p-3 rounded-xl border bg-white flex justify-center" style="border-color:var(--line)"><img src="${esc(q.svgAsset)}" alt="Gambar soal" class="max-h-56"></div>` : '') +
      `<div class="grid gap-2.5">${optsHtml}</div>` +
      `<div class="flex flex-wrap justify-between gap-2 pt-2">` +
      `<button type="button" id="exPrev" class="la-btn la-btn-sm" ${state.curIdx === 0 ? 'disabled' : ''}>← Sebelumnya</button>` +
      (state.curIdx < total - 1
        ? `<button type="button" id="exNext" class="la-btn la-btn-sm la-btn-primary">Berikutnya →</button>`
        : `<button type="button" id="exFinishBtn" class="la-btn la-btn-sm la-btn-lime">Kumpulkan Ujian</button>`) +
      `</div></article>` +
      `<aside class="la-card p-4 h-fit grid gap-3">` +
      `<div class="text-xs font-extrabold">Navigasi Nomor Soal</div>` +
      `<div class="grid grid-cols-5 gap-1.5">${paletteHtml}</div>` +
      `<div class="text-[11px] grid gap-1 pt-2 border-t" style="border-color:var(--line);color:var(--muted)">` +
      `<span>■ Hijau: Sudah dijawab</span><span>■ Kuning: Ditandai ragu</span><span>■ Putih: Belum dijawab</span></div>` +
      `</aside>`;

    document.getElementById('exTopSubmit')?.addEventListener('click', openSubmitConfirm);
    $('exFinishBtn')?.addEventListener('click', openSubmitConfirm);
    $('exPrev')?.addEventListener('click', () => { state.curIdx--; renderRunner(); });
    $('exNext')?.addEventListener('click', () => { state.curIdx++; renderRunner(); });
    $('exFlagBtn')?.addEventListener('click', async () => {
      try {
        const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(ses.id)}/flag`, {
          method: 'POST',
          body: JSON.stringify({ questionId: q.id }),
        });
        ses.flaggedIds = res.flaggedIds || [];
        renderRunner();
      } catch (e) { showAlert(e.message, true); }
    });
    $('ujRunner').querySelectorAll('[data-ex-jump]').forEach((b) =>
      b.addEventListener('click', () => { state.curIdx = Number(b.dataset.exJump); renderRunner(); })
    );
    $('ujRunner').querySelectorAll('[data-ex-opt]').forEach((b) =>
      b.addEventListener('click', async () => {
        const chosen = Number(b.dataset.exOpt);
        ses.answers[q.id] = { selectedIndex: chosen };
        renderRunner();
        try {
          await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(ses.id)}/answer`, {
            method: 'POST',
            body: JSON.stringify({ questionId: q.id, selectedIndex: chosen, currentIndex: state.curIdx }),
          });
        } catch (e) {
          if (e.code === 'EXAM_EXPIRED') finishCurrentSession(true);
          else showAlert('Gagal menyimpan otomatis: ' + e.message, true);
        }
      })
    );
  }

  function openSubmitConfirm() {
    const ses = state.session;
    const total = ses.questions.length;
    const ans = Object.keys(ses.answers || {}).length;
    const unanswered = total - ans;
    $('subBody').textContent = `Kamu telah menjawab ${ans} dari ${total} soal.${unanswered > 0 ? ` Masih ada ${unanswered} soal belum dijawab.` : ''} Setelah dikumpulkan, jawaban tidak dapat diubah.`;
    $('ujSubmitDlg').showModal();
  }

  async function finishCurrentSession(expired = false) {
    if (!state.session || state.submitting) return;
    state.submitting = true;
    stopTimer();
    try {
      const res = await sh().apiFetch(`/api/workspace/sessions/${encodeURIComponent(state.session.id)}/finish`, {
        method: 'POST',
        body: JSON.stringify({ expired }),
      });
      const url = new URL(window.location.href);
      url.searchParams.delete('session');
      window.history.replaceState({}, '', url.toString());
      state.session = null;
      renderSummary(res.summary);
    } catch (e) {
      showAlert(e.message, true);
    } finally {
      state.submitting = false;
    }
  }

  function renderSummary(sum) {
    sh().setExamFocusMode(false);
    $('ujLobby').hidden = true;
    $('ujRunner').hidden = true;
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
    await sh().mount({ activeRoute: 'ujian', program: state.program, title: 'Ruang Ujian' });

    $('ujProgSwitch').value = state.program;
    $('ujProgSwitch').addEventListener('change', (e) => {
      state.program = sh().setActiveProgram(e.target.value);
      sh().mount({ activeRoute: 'ujian', program: state.program, title: 'Ruang Ujian' });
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
    window.addEventListener('online', () => { state.online = true; if (state.session) renderRunner(); });
    window.addEventListener('offline', () => { state.online = false; if (state.session) renderRunner(); });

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
