(function () {
  'use strict';

  const CLIENT_KEY = 'la_pppk_client_id_v1';
  const state = {
    taxonomy: null,
    stats: null,
    dashboard: null,
    selectedTrack: '',
    selectedOccupation: '',
    mode: 'latihan',
    questions: [],
    currentIndex: 0,
    answers: {},
    gradedMap: {},
    simpleModeMap: {},
    catSummary: null,
    catTimerId: null,
    catSecondsLeft: 0,
    sessionStartMs: 0,
    reportTargetId: '',
  };

  function el(id) { return document.getElementById(id); }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getClientId() {
    try {
      let id = localStorage.getItem(CLIENT_KEY);
      if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
        id = 'pppk_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        localStorage.setItem(CLIENT_KEY, id);
      }
      return id;
    } catch (_) {
      return 'pppk_session_fallback';
    }
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign({ 'X-PPPK-Client': getClientId() }, options.headers || {});
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    try {
      if (window.LulusAjaFirebase && typeof window.LulusAjaFirebase.getIdToken === 'function') {
        const tok = await window.LulusAjaFirebase.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
    } catch (_) {}
    const res = await fetch(url, Object.assign({}, options, { headers }));
    const data = await res.json().catch(() => ({ ok: false, error: 'Respons server tidak valid.' }));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Permintaan gagal.');
    return data;
  }

  function showAlert(msg, kind = 'info') {
    const box = el('pppkAlert');
    if (!msg) { box.hidden = true; return; }
    box.hidden = false;
    box.textContent = msg;
    box.style.borderColor = kind === 'error' ? '#fecdca' : kind === 'success' ? '#abefc6' : '#dbe6ec';
    box.style.background = kind === 'error' ? '#fef3f2' : kind === 'success' ? '#ecfdf3' : '#f8fafc';
    box.style.color = kind === 'error' ? '#b42318' : kind === 'success' ? '#067647' : '#102942';
  }

  function stopTimer() {
    if (state.catTimerId) {
      clearInterval(state.catTimerId);
      state.catTimerId = null;
    }
    el('pracTimer').hidden = true;
  }

  function switchView(view) {
    if (view !== 'practice') stopTimer();
    el('pppkOnboarding').hidden = view !== 'onboarding';
    el('pppkDashboard').hidden = view !== 'dashboard';
    el('pppkPractice').hidden = view !== 'practice';
    document.querySelectorAll('[data-pppk-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-pppk-view') === view);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderOnboarding() {
    const tracks = (state.taxonomy && state.taxonomy.tracks) || [];
    const pubByOcc = (state.stats && state.stats.publishedByOcc) || {};
    const grid = el('pppkTrackGrid');
    grid.innerHTML = tracks.map((t) => {
      const readyCount = (t.occupations || []).filter((o) => o.ready).length;
      const isSelected = state.selectedTrack === t.id;
      return `<button type="button" class="p-track-card ${isSelected ? 'selected' : ''}" data-pick-track="${esc(t.id)}">
        <div class="flex items-center justify-between gap-2 w-full">
          <img src="/assets/logos/icon-pppk.svg" alt="${esc(t.title)}" class="w-10 h-10 object-contain">
          <span class="p-badge" style="background:var(--em-soft);color:var(--em)">${readyCount} Bidang Siap</span>
        </div>
        <h2 class="text-lg font-extrabold m-0" style="color:var(--ink)">${esc(t.title)}</h2>
        <p class="text-xs sm:text-sm m-0 leading-relaxed" style="color:var(--muted)">${esc(t.tagline)}</p>
        <p class="text-[11px] font-bold m-0 mt-auto pt-1" style="color:var(--em)">Acuan: ${esc(t.regulation)}</p>
      </button>`;
    }).join('');

    grid.querySelectorAll('[data-pick-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedTrack = btn.getAttribute('data-pick-track');
        state.selectedOccupation = '';
        renderOnboarding();
      });
    });

    const occPanel = el('pppkOccPanel');
    if (!state.selectedTrack) {
      occPanel.hidden = true;
      return;
    }
    const trackMeta = tracks.find((t) => t.id === state.selectedTrack);
    if (!trackMeta) { occPanel.hidden = true; return; }
    occPanel.hidden = false;
    el('pppkOccHeading').textContent = `Pilih Bidang / Jabatan — ${trackMeta.title}`;
    const occGrid = el('pppkOccGrid');
    occGrid.innerHTML = (trackMeta.occupations || []).map((o) => {
      const cnt = pubByOcc[`${trackMeta.id}:${o.id}`] || 0;
      const isReady = Boolean(o.ready);
      const selected = state.selectedOccupation === o.id;
      return `<button type="button" class="p-occ-btn ${selected ? 'selected' : ''}" data-pick-occ="${esc(o.id)}" ${isReady ? '' : 'disabled'}>
        <span class="truncate">${esc(o.label)}</span>
        <span class="p-badge shrink-0" style="background:${selected ? 'rgba(255,255,255,.2)' : isReady ? '#e8f5ef' : '#f1f5f9'};color:${selected ? '#fff' : isReady ? '#065f46' : '#64748b'}">${isReady ? (cnt > 0 ? cnt + ' soal' : 'Siap') : 'Segera Hadir'}</span>
      </button>`;
    }).join('');

    occGrid.querySelectorAll('[data-pick-occ]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedOccupation = btn.getAttribute('data-pick-occ');
        renderOnboarding();
      });
    });

    const saveBtn = el('pppkSaveOnboarding');
    saveBtn.disabled = !state.selectedOccupation;
    const pickedOcc = (trackMeta.occupations || []).find((o) => o.id === state.selectedOccupation);
    el('pppkOccNote').textContent = pickedOcc
      ? `Dipilih: ${trackMeta.title} — ${pickedOcc.label} (termasuk materi umum Manajerial, Sosial Kultural & Wawancara).`
      : 'Pilih salah satu jabatan bertanda siap untuk melanjutkan.';
  }

  function updateQuantityOptions(avail) {
    const sel = el('fltCount');
    const maxAvail = Math.max(0, Number(avail) || 0);
    const candidates = [5, 10, 15, 20, 30, 50].filter((n) => n <= maxAvail);
    if (maxAvail > 0 && !candidates.includes(maxAvail) && maxAvail < 50) candidates.push(maxAvail);
    candidates.sort((a, b) => a - b);
    if (!candidates.length) {
      sel.innerHTML = '<option value="0">0 tersedia</option>';
      el('fltStartBtn').disabled = true;
      return;
    }
    el('fltStartBtn').disabled = false;
    sel.innerHTML = candidates.map((n) => `<option value="${n}" ${n === 10 || (maxAvail < 10 && n === candidates[candidates.length - 1]) ? 'selected' : ''}>${n} soal</option>`).join('');
  }

  function renderDashboard() {
    const d = state.dashboard;
    if (!d) return;
    const trackMeta = d.trackMeta;
    const occMeta = d.occupationMeta;
    el('dashTrackBadge').textContent = trackMeta ? trackMeta.title : 'PPPK';
    el('dashRegBadge').textContent = trackMeta ? trackMeta.regulation : 'KepmenPANRB 2024';
    el('dashHeading').textContent = occMeta ? `${trackMeta.title} · ${occMeta.label}` : (trackMeta ? trackMeta.title : 'Dashboard PPPK');
    el('dashSubtitle').textContent = trackMeta ? trackMeta.tagline : '';

    const rec = (d.analysis && d.analysis.recommendation) || {};
    el('dashRecText').textContent = rec.message || 'Mulai sesi latihan pertamamu hari ini.';
    el('dashRecBtn').textContent = rec.actionLabel || 'Mulai Latihan';
    el('dashRecBtn').onclick = () => {
      if (rec.type === 'review_due') startSession({ mode: 'ulang' });
      else startSession({ mode: 'latihan', category: rec.category || '' });
    };
    el('dashDueBadge').textContent = `Antrean H+1/H+3/H+7/H+14: ${d.analysis?.dueReviewCount || 0} soal`;

    const dp = d.dailyProgress || { todayAnswered: 0, dailyGoal: 10 };
    const pct = Math.min(100, Math.round((dp.todayAnswered / Math.max(1, dp.dailyGoal)) * 100));
    el('dashGoalStatus').textContent = `${dp.todayAnswered} / ${dp.dailyGoal} soal`;
    el('dashGoalBar').style.width = `${pct}%`;
    el('dashStreak').textContent = `${d.analysis?.streakDays || 0} hari`;
    el('dashAcc').textContent = d.analysis?.overallAccuracy != null ? `${d.analysis.overallAccuracy}%` : '—';
    el('dashGoalSelect').value = String(dp.dailyGoal || 10);

    const avail = d.availableCounts || {};
    el('dashPoolInfo').textContent = `${avail.allTrackPublished || 0} soal terpublikasi tersedia (${avail.unattempted || 0} belum dikerjakan · ${avail.incorrect || 0} perlu diulang)`;
    updateQuantityOptions(avail.allTrackPublished || 0);

    // Mastery list
    const mList = el('dashMasteryList');
    const cats = (d.analysis && d.analysis.categoryBreakdown) || [];
    if (!cats.length) {
      mList.innerHTML = `<p class="m-0 py-2" style="color:var(--muted)">Belum ada data latihan. Selesaikan minimal 1 sesi untuk melihat tingkat penguasaan per kompetensi.</p>`;
    } else {
      mList.innerHTML = cats.map((c) => {
        const color = c.accuracy >= 80 ? '#087f63' : c.accuracy >= 55 ? '#d4a843' : '#b42318';
        return `<div class="grid gap-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold">${esc(c.category)}</span>
            <span class="font-semibold" style="color:${color}">${c.accuracy}% (${c.correct}/${c.answered})</span>
          </div>
          <div class="p-bar-bg"><div class="p-bar-fill" style="width:${c.accuracy}%;background:${color}"></div></div>
        </div>`;
      }).join('');
    }

    // Study Plan
    const pList = el('dashPlanList');
    pList.innerHTML = (d.studyPlan || []).map((item) => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border" style="border-color:var(--line)">
        <div><strong>${esc(item.day)}:</strong> <span style="color:var(--muted)">${esc(item.focus)}</span></div>
        <span class="p-badge" style="background:var(--em-soft);color:var(--em)">${item.target} soal</span>
      </div>`).join('');

    // Recent Mistakes
    const misList = el('dashMistakesList');
    const mistakes = d.recentMistakes || [];
    if (!mistakes.length) {
      misList.innerHTML = `<p class="m-0 py-2" style="color:var(--muted)">Belum ada catatan kesalahan aktif. Pertahankan konsistensi latihanmu!</p>`;
    } else {
      misList.innerHTML = mistakes.map((m) => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border" style="border-color:var(--line)">
          <div class="min-w-0"><strong class="block truncate">${esc(m.questionId)} · ${esc(m.category)}</strong><span style="color:var(--muted)">Jadwal ulang WIB: ${esc(m.dueDateKey || 'Segera')}</span></div>
          <span class="p-badge shrink-0" style="background:#fef3f2;color:#b42318">${m.mistakeCount}x keliru</span>
        </div>`).join('');
    }

    // Exam History
    const histList = el('dashHistoryList');
    const hist = d.examHistory || [];
    if (!hist.length) {
      histList.innerHTML = `<p class="m-0 py-2" style="color:var(--muted)">Belum ada riwayat sesi. Coba Mode Belajar atau Simulasi CAT untuk memulai.</p>`;
    } else {
      histList.innerHTML = hist.slice(0, 5).map((h) => `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border" style="border-color:var(--line)">
          <div class="min-w-0"><strong class="uppercase text-[11px]" style="color:var(--em)">${esc(h.mode)}</strong> · <strong>${h.totalScore}/${h.maxPossible}</strong><span class="block text-[11px]" style="color:var(--muted)">${esc(h.dayKey)} · ${h.answeredCount} soal (${h.accuracy}% skor maks)</span></div>
          <span class="p-badge shrink-0" style="background:var(--em-soft);color:var(--em)">${h.bestCount}/${h.answeredCount} terbaik</span>
        </div>`).join('');
    }

    if (d.disclaimer) el('pppkFooterDisclaimer').textContent = d.disclaimer;
  }

  function refreshFilterCount() {
    if (!state.dashboard) return;
    const cat = el('fltCategory').value;
    const avail = state.dashboard.availableCounts || {};
    let count = avail.allTrackPublished || 0;
    if (cat && avail.byCategory) count = avail.byCategory[cat] || 0;
    if (el('fltType').value === 'incorrect') count = Math.min(count, avail.incorrect || 0);
    if (el('fltType').value === 'unattempted') count = Math.min(count, avail.unattempted || 0);
    updateQuantityOptions(count);
  }

  async function startSession({ mode = 'latihan', category = '', occupation = '', difficulty = '', filterType = 'all', count = 0 } = {}) {
    showAlert('');
    stopTimer();
    const prefs = state.dashboard?.preferences || {};
    const track = state.selectedTrack || prefs.track;
    if (!track) { switchView('onboarding'); return; }

    const params = new URLSearchParams({
      mode,
      track,
      occupation: occupation || (el('fltScope')?.value === 'occupation' ? prefs.occupation || '' : ''),
      category,
      difficulty,
      filterType,
      count: String(count || Number(el('fltCount')?.value) || 10),
    });

    try {
      const data = await apiFetch(`/api/pppk/session?${params.toString()}`);
      if (!data.questions || !data.questions.length) {
        showAlert('Tidak ada soal tervalidasi yang cocok dengan filter ini. Silakan longgarkan filter atau ganti mode.', 'info');
        return;
      }
      state.mode = mode;
      state.questions = data.questions;
      state.currentIndex = 0;
      state.answers = {};
      state.gradedMap = {};
      state.simpleModeMap = {};
      state.catSummary = null;
      state.sessionStartMs = Date.now();
      el('pracSimilarBox').hidden = true;

      const modeNames = { belajar: 'Mode Belajar', latihan: 'Mode Latihan', cat: 'Mode Simulasi CAT', ulang: 'Mode Ulang Kesalahan' };
      el('pracModeBadge').textContent = modeNames[mode] || 'Mode Latihan';
      el('pracFinishCatBtn').hidden = mode !== 'cat';

      if (mode === 'cat') {
        state.catSecondsLeft = Math.max(60, (Number(data.durationMinutes) || 10) * 60);
        startCatTimer();
      }
      switchView('practice');
      renderPracticeQuestion();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  function startCatTimer() {
    const timerEl = el('pracTimer');
    timerEl.hidden = false;
    const draw = () => {
      const m = Math.floor(state.catSecondsLeft / 60);
      const s = state.catSecondsLeft % 60;
      timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    draw();
    state.catTimerId = setInterval(() => {
      state.catSecondsLeft -= 1;
      draw();
      if (state.catSecondsLeft <= 0) {
        stopTimer();
        showAlert('Waktu Simulasi CAT habis! Jawaban dikirim otomatis.', 'info');
        submitCatSession();
      }
    }, 1000);
  }

  function renderNavGrid() {
    const navCard = el('pracNavCard');
    const navGrid = el('pracNavGrid');
    if (state.questions.length <= 1 || state.catSummary) {
      navCard.hidden = true;
      return;
    }
    navCard.hidden = false;
    navGrid.innerHTML = state.questions.map((q, i) => {
      const answered = state.answers[q.id] !== undefined;
      const graded = state.gradedMap[q.id];
      let bg = 'var(--card)', color = 'var(--ink)', border = 'var(--line)';
      if (i === state.currentIndex) { border = '#102942'; bg = '#102942'; color = '#fff'; }
      else if (graded) { bg = graded.isBest ? '#e8f5ef' : '#fef3f2'; color = graded.isBest ? '#065f46' : '#b42318'; border = bg; }
      else if (answered) { bg = 'var(--em-soft)'; border = '#087f63'; color = '#065f46'; }
      return `<button type="button" class="p-btn min-h-[38px] w-10 p-0 text-xs" style="background:${bg};color:${color};border-color:${border}" data-goto-idx="${i}">${i + 1}</button>`;
    }).join('');
    navGrid.querySelectorAll('[data-goto-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        state.currentIndex = Number(b.getAttribute('data-goto-idx'));
        renderPracticeQuestion();
      });
    });
  }

  async function checkSingleAnswer(q) {
    const selectedIndex = state.answers[q.id];
    if (selectedIndex === undefined) {
      showAlert('Pilih salah satu jawaban terlebih dahulu.', 'info');
      return;
    }
    try {
      const res = await apiFetch('/api/pppk/grade', {
        method: 'POST',
        body: JSON.stringify({
          mode: state.mode,
          track: state.selectedTrack || state.dashboard?.preferences?.track,
          occupation: state.dashboard?.preferences?.occupation || '',
          submissions: [{ questionId: q.id, selectedIndex }],
        }),
      });
      if (res.results && res.results[0]) {
        state.gradedMap[q.id] = res.results[0];
        renderPracticeQuestion();
        loadDashboardQuietly();
      }
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  async function submitCatSession() {
    stopTimer();
    const durationSec = Math.round((Date.now() - state.sessionStartMs) / 1000);
    const submissions = state.questions.map((q) => ({
      questionId: q.id,
      selectedIndex: state.answers[q.id] !== undefined ? state.answers[q.id] : -1,
    }));
    try {
      const res = await apiFetch('/api/pppk/grade', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'cat',
          track: state.selectedTrack || state.dashboard?.preferences?.track,
          occupation: state.dashboard?.preferences?.occupation || '',
          idempotencyKey: `pppk_cat_${state.sessionStartMs}_${submissions.length}`,
          durationSec,
          submissions,
        }),
      });
      (res.results || []).forEach((r) => { state.gradedMap[r.questionId] = r; });
      state.catSummary = res;
      renderCatSummary();
      loadDashboardQuietly();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  function renderCatSummary() {
    const s = state.catSummary;
    if (!s) return;
    el('pracFinishCatBtn').hidden = true;
    el('pracNavCard').hidden = true;
    el('pracProgressText').textContent = 'Hasil Simulasi CAT';
    const byCat = {};
    (s.results || []).forEach((r) => {
      if (!byCat[r.category]) byCat[r.category] = { score: 0, max: 0, count: 0 };
      byCat[r.category].score += r.score;
      byCat[r.category].max += r.maxScore;
      byCat[r.category].count += 1;
    });
    const rows = Object.entries(byCat).map(([cat, v]) => `
      <div class="flex items-center justify-between gap-2 p-3 rounded-xl border" style="border-color:var(--line)">
        <strong>${esc(cat)} (${v.count} soal)</strong>
        <span class="font-extrabold" style="color:var(--em)">${v.score} / ${v.max}</span>
      </div>`).join('');

    el('pracStage').innerHTML = `
      <div class="p-card p-5 sm:p-6 grid gap-4">
        <div>
          <span class="p-badge" style="background:var(--gold-soft);color:#7a5400">Simulasi CAT Selesai</span>
          <h2 class="text-2xl font-extrabold m-0 mt-2">Skor Total: ${s.totalScore} / ${s.maxPossible}</h2>
          <p class="text-xs sm:text-sm m-0 mt-1" style="color:var(--muted)">Skor maksimal dicapai pada ${s.bestCount} dari ${s.answeredCount} soal (${s.accuracy}%). Kelulusan PPPK resmi memakai sistem peringkat terbaik sesuai regulasi CAT 2024.</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${rows}</div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="p-btn p-btn-primary" id="catReviewBtn">Tinjau Pembahasan Soal</button>
          ${s.attemptId ? `<a href="/hasil?attempt=${encodeURIComponent(s.attemptId)}" class="p-btn p-btn-navy">Lihat Hasil &amp; PDF</a>` : ''}
          <button type="button" class="p-btn" data-pppk-view="dashboard">Kembali ke Dashboard</button>
        </div>
      </div>`;
    el('catReviewBtn').onclick = () => {
      state.catSummary = null;
      state.currentIndex = 0;
      renderPracticeQuestion();
    };
    el('pracStage').querySelectorAll('[data-pppk-view]').forEach((b) => {
      b.addEventListener('click', () => switchView(b.getAttribute('data-pppk-view')));
    });
  }

  function renderPracticeQuestion() {
    const q = state.questions[state.currentIndex];
    if (!q) return;
    const total = state.questions.length;
    el('pracProgressText').textContent = `Soal ${state.currentIndex + 1} / ${total}`;
    const selected = state.answers[q.id];
    const graded = state.gradedMap[q.id] || null;
    const prefs = state.dashboard?.preferences || {};
    const isSaved = (prefs.savedIds || []).includes(q.id);
    const isUnderstood = (prefs.understoodIds || []).includes(q.id);
    const simpleOn = Boolean(state.simpleModeMap[q.id]);

    const scoreHint = q.scoringType === 'weighted_1_4' ? 'Bobot 1–4 (tanpa jawaban nol)' : 'Benar 5 / Salah 0';
    const optsHtml = (q.options || []).map((opt, idx) => {
      const letter = String.fromCharCode(65 + idx);
      let cls = '';
      if (graded) {
        if (idx === graded.bestOptionIndex) cls = 'best';
        else if (idx === selected && !graded.isBest) cls = 'wrong';
      } else if (selected === idx) {
        cls = 'selected';
      }
      const wTag = graded && Array.isArray(graded.weights)
        ? `<span class="p-badge ml-auto shrink-0" style="background:rgba(16,41,66,.08);color:var(--ink)">Skor ${graded.weights[idx]}</span>`
        : '';
      return `<button type="button" class="p-opt ${cls}" data-opt-idx="${idx}" ${graded ? 'disabled' : ''}>
        <strong class="shrink-0">${letter}.</strong>
        <span class="min-w-0 flex-1">${esc(opt)}</span>
        ${wTag}
      </button>`;
    }).join('');

    let expHtml = '';
    if (graded) {
      const optExpList = (graded.optionExplanations || []).map((txt, idx) => `
        <li class="p-2 rounded-lg border text-xs leading-relaxed" style="border-color:var(--line)">
          <strong>${String.fromCharCode(65 + idx)}:</strong> ${esc(txt)}
        </li>`).join('');

      expHtml = `
        <div class="p-card p-4 sm:p-5 grid gap-3.5" style="border-color:${graded.isBest ? '#087f63' : '#d4a843'}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="p-badge" style="background:${graded.isBest ? '#e8f5ef' : '#fff8e6'};color:${graded.isBest ? '#065f46' : '#7a5400'}">
              ${graded.isBest ? 'Skor Maksimal' : 'Bisa Ditingkatkan'} · ${graded.score} / ${graded.maxScore} Poin
            </span>
            <span class="text-[11px] font-semibold" style="color:var(--muted)">Ulasan berikutnya: H+${graded.reviewSchedule?.intervalDays || 1} (${esc(graded.reviewSchedule?.dueDateKey || 'WIB')})</span>
          </div>

          <div class="p-3 rounded-xl" style="background:var(--em-soft)">
            <p class="text-[11px] font-extrabold uppercase tracking-wider m-0" style="color:var(--em)">Jawaban Terbaik</p>
            <p class="text-sm font-bold m-0 mt-1">${String.fromCharCode(65 + Math.max(0, graded.bestOptionIndex))}. ${esc(graded.bestAnswer)}</p>
          </div>

          <div>
            <p class="text-[11px] font-extrabold uppercase tracking-wider m-0" style="color:var(--muted)">Alasan Jawaban ${simpleOn ? '(Versi Sederhana)' : ''}</p>
            <p class="text-sm leading-relaxed m-0 mt-1">${esc(simpleOn ? graded.explanationBeginner : graded.explanation)}</p>
          </div>

          <div>
            <p class="text-[11px] font-extrabold uppercase tracking-wider m-0 mb-1.5" style="color:var(--muted)">Analisis Setiap Pilihan</p>
            <ul class="list-none m-0 p-0 grid gap-1.5">${optExpList}</ul>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <div class="p-3 rounded-xl border" style="border-color:var(--line)">
              <strong class="block mb-1" style="color:var(--em)">Konsep yang Dipelajari</strong>
              <span>${esc(graded.conceptLearned || q.competency)}</span>
            </div>
            <div class="p-3 rounded-xl border" style="border-color:var(--line)">
              <strong class="block mb-1" style="color:#b42318">Kesalahan yang Harus Dihindari</strong>
              <span>${esc(graded.commonMistakes || 'Membaca opsi terburu-buru tanpa menilai dampak utama.')}</span>
            </div>
            <div class="p-3 rounded-xl border" style="border-color:var(--line)">
              <strong class="block mb-1" style="color:#7a5400">Tips Menjawab</strong>
              <span>${esc(graded.tips || 'Prioritaskan opsi paling objektif, etis, dan berdampak berkelanjutan.')}</span>
            </div>
          </div>

          <div class="flex flex-wrap gap-2 pt-2 border-t" style="border-color:var(--line)">
            <button type="button" class="p-btn ${isUnderstood ? 'p-btn-primary' : ''} text-xs" id="btnUnderstood">${isUnderstood ? '✓ Sudah Dipahami' : 'Saya Sudah Paham'}</button>
            <button type="button" class="p-btn p-btn-gold text-xs" id="btnSimpler">${simpleOn ? 'Tampilkan Pembahasan Lengkap' : 'Jelaskan Lebih Sederhana'}</button>
            <button type="button" class="p-btn text-xs" id="btnSimilar">Latihan Soal Serupa</button>
            <button type="button" class="p-btn text-xs" id="btnSaveQ">${isSaved ? '★ Tersimpan' : 'Simpan Soal'}</button>
            <button type="button" class="p-btn text-xs" id="btnReportQ">Laporkan Kesalahan</button>
          </div>
          ${graded.referenceMeta?.source ? `<p class="text-[11px] m-0" style="color:var(--muted)">Sumber: ${esc(graded.referenceMeta.source)}${graded.referenceMeta.isPredictive ? ' · (Materi Prediktif)' : ''}</p>` : ''}
        </div>`;
    }

    el('pracStage').innerHTML = `
      <article class="p-card p-4 sm:p-6 grid gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1.5">
            <span class="p-badge" style="background:#102942;color:#fff">${esc(q.category)}</span>
            <span class="p-badge" style="background:var(--em-soft);color:var(--em)">${esc(q.competency)}</span>
            <span class="p-badge" style="background:#f1f5f9;color:#334155">${esc(q.difficulty)}</span>
            ${q.referenceMeta?.isPredictive ? '<span class="p-badge" style="background:var(--gold-soft);color:#7a5400">Prediktif</span>' : ''}
          </div>
          <span class="text-[11px] font-bold" style="color:var(--muted)">${esc(q.id)} · ${scoreHint}</span>
        </div>

        <p class="text-sm sm:text-base font-semibold leading-relaxed m-0">${esc(q.text)}</p>
        <div class="grid gap-2">${optsHtml}</div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style="border-color:var(--line)">
          <div class="flex gap-2">
            <button type="button" class="p-btn text-xs" id="btnPrev" ${state.currentIndex === 0 ? 'disabled' : ''}>← Sebelumnya</button>
            <button type="button" class="p-btn text-xs" id="btnNext" ${state.currentIndex >= total - 1 ? 'disabled' : ''}>Berikutnya →</button>
          </div>
          <div class="flex gap-2">
            ${!graded && state.mode !== 'cat' ? '<button type="button" class="p-btn p-btn-primary text-xs sm:text-sm" id="btnCheckAns">Periksa Jawaban</button>' : ''}
            ${state.mode === 'cat' && state.currentIndex === total - 1 ? '<button type="button" class="p-btn p-btn-navy text-xs sm:text-sm" id="btnSubmitCatInline">Selesai &amp; Kumpulkan</button>' : ''}
          </div>
        </div>
      </article>
      ${expHtml}`;

    el('pracStage').querySelectorAll('[data-opt-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.answers[q.id] = Number(btn.getAttribute('data-opt-idx'));
        renderPracticeQuestion();
      });
    });
    const prev = el('btnPrev'); if (prev) prev.onclick = () => { state.currentIndex--; renderPracticeQuestion(); };
    const next = el('btnNext'); if (next) next.onclick = () => { state.currentIndex++; renderPracticeQuestion(); };
    const chk = el('btnCheckAns'); if (chk) chk.onclick = () => checkSingleAnswer(q);
    const subCat = el('btnSubmitCatInline'); if (subCat) subCat.onclick = submitCatSession;

    if (graded) {
      el('btnUnderstood').onclick = async () => {
        const list = new Set(state.dashboard?.preferences?.understoodIds || []);
        if (list.has(q.id)) list.delete(q.id); else list.add(q.id);
        const res = await apiFetch('/api/pppk/preferences', { method: 'POST', body: JSON.stringify({ understoodIds: Array.from(list) }) });
        if (state.dashboard) state.dashboard.preferences = res.preferences;
        renderPracticeQuestion();
      };
      el('btnSimpler').onclick = () => {
        state.simpleModeMap[q.id] = !state.simpleModeMap[q.id];
        renderPracticeQuestion();
      };
      el('btnSaveQ').onclick = async () => {
        const list = new Set(state.dashboard?.preferences?.savedIds || []);
        if (list.has(q.id)) list.delete(q.id); else list.add(q.id);
        const res = await apiFetch('/api/pppk/preferences', { method: 'POST', body: JSON.stringify({ savedIds: Array.from(list) }) });
        if (state.dashboard) state.dashboard.preferences = res.preferences;
        renderPracticeQuestion();
      };
      el('btnSimilar').onclick = async () => {
        try {
          const data = await apiFetch(`/api/pppk/similar/${encodeURIComponent(q.id)}?track=${encodeURIComponent(state.selectedTrack)}`);
          const box = el('pracSimilarBox');
          const listEl = el('pracSimilarList');
          box.hidden = false;
          if (!data.items || !data.items.length) {
            listEl.innerHTML = `<p class="text-xs m-0" style="color:var(--muted)">Belum ada soal serupa tambahan untuk kompetensi ini.</p>`;
            return;
          }
          listEl.innerHTML = data.items.map((item) => `
            <button type="button" class="p-card p-3 text-left cursor-pointer hover:border-[#087f63]" data-sim-id="${esc(item.id)}">
              <strong class="text-xs block">${esc(item.id)} · ${esc(item.category)} — ${esc(item.competency)}</strong>
              <span class="text-xs" style="color:var(--muted)">${esc(item.text.slice(0, 115))}…</span>
            </button>`).join('');
          listEl.querySelectorAll('[data-sim-id]').forEach((b) => {
            b.addEventListener('click', () => {
              const target = data.items.find((x) => x.id === b.getAttribute('data-sim-id'));
              if (!target) return;
              state.questions.splice(state.currentIndex + 1, 0, target);
              state.currentIndex += 1;
              box.hidden = true;
              renderPracticeQuestion();
            });
          });
        } catch (err) {
          showAlert(err.message, 'error');
        }
      };
      el('btnReportQ').onclick = () => {
        state.reportTargetId = q.id;
        el('pppkReportQid').textContent = `ID Soal: ${q.id} (${q.category})`;
        el('pppkReportDetails').value = '';
        el('pppkReportDialog').showModal();
      };
    }

    renderNavGrid();
  }

  async function loadDashboardQuietly() {
    try {
      const dash = await apiFetch('/api/pppk/dashboard');
      state.dashboard = dash;
      if (dash.preferences?.track) state.selectedTrack = dash.preferences.track;
      if (dash.preferences?.occupation) state.selectedOccupation = dash.preferences.occupation;
      renderDashboard();
    } catch (_) {}
  }

  async function init() {
    // Theme & Text Size
    el('pppkThemeBtn').onclick = () => {
      document.body.classList.toggle('dark');
      el('pppkLogo').src = document.body.classList.contains('dark')
        ? '/assets/logos/lulusaja-logo-dark.svg'
        : '/assets/logos/lulusaja-logo.svg';
    };
    el('pppkTextBtn').onclick = () => document.body.classList.toggle('text-lg-mode');

    // View nav (with confirmation before leaving an active CAT exam)
    let pendingView = '';
    const leaveDlg = el('pppkLeaveCatDialog');
    if (el('pppkLeaveCancel')) el('pppkLeaveCancel').onclick = () => leaveDlg && leaveDlg.close();
    if (el('pppkLeaveConfirm')) {
      el('pppkLeaveConfirm').onclick = () => {
        stopTimer();
        if (leaveDlg) leaveDlg.close();
        if (pendingView === 'onboarding') renderOnboarding();
        switchView(pendingView || 'dashboard');
        pendingView = '';
      };
    }

    document.querySelectorAll('[data-pppk-view]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.getAttribute('data-pppk-view');
        if (state.catTimerId && v !== 'practice' && leaveDlg && typeof leaveDlg.showModal === 'function') {
          pendingView = v;
          leaveDlg.showModal();
          return;
        }
        if (v === 'practice' && !state.questions.length) {
          startSession({ mode: 'latihan' });
        } else {
          if (v === 'onboarding') renderOnboarding();
          switchView(v);
        }
      });
    });

    // Save Onboarding
    el('pppkSaveOnboarding').onclick = async () => {
      try {
        await apiFetch('/api/pppk/preferences', {
          method: 'POST',
          body: JSON.stringify({ track: state.selectedTrack, occupation: state.selectedOccupation }),
        });
        await loadDashboardQuietly();
        switchView('dashboard');
      } catch (err) {
        showAlert(err.message, 'error');
      }
    };

    // Quick modes & filters
    document.querySelectorAll('[data-quick-mode]').forEach((b) => {
      b.addEventListener('click', () => startSession({ mode: b.getAttribute('data-quick-mode') }));
    });
    el('fltCategory').onchange = refreshFilterCount;
    el('fltType').onchange = refreshFilterCount;
    el('fltStartBtn').onclick = () => startSession({
      mode: 'latihan',
      category: el('fltCategory').value,
      difficulty: el('fltDifficulty').value,
      filterType: el('fltType').value,
      count: Number(el('fltCount').value) || 10,
    });
    el('dashGoalSelect').onchange = async (e) => {
      try {
        await apiFetch('/api/pppk/preferences', { method: 'POST', body: JSON.stringify({ dailyGoal: Number(e.target.value) }) });
        await loadDashboardQuietly();
      } catch (err) { showAlert(err.message, 'error'); }
    };

    el('pracFinishCatBtn').onclick = submitCatSession;
    el('pracCloseSimilar').onclick = () => { el('pracSimilarBox').hidden = true; };

    // Report dialog
    el('pppkReportCancel').onclick = () => el('pppkReportDialog').close();
    el('pppkReportForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/pppk/report', {
          method: 'POST',
          body: JSON.stringify({
            questionId: state.reportTargetId,
            reason: el('pppkReportReason').value,
            details: el('pppkReportDetails').value,
          }),
        });
        el('pppkReportDialog').close();
        showAlert('Laporan soal PPPK berhasil dikirim ke tim redaksi.', 'success');
      } catch (err) {
        showAlert(err.message, 'error');
      }
    };

    // Initial load
    try {
      const [taxRes, dashRes] = await Promise.all([
        apiFetch('/api/pppk/taxonomy'),
        apiFetch('/api/pppk/dashboard'),
      ]);
      state.taxonomy = taxRes.taxonomy;
      state.stats = taxRes.stats;
      state.dashboard = dashRes;
      if (dashRes.preferences?.track && dashRes.preferences?.occupation) {
        state.selectedTrack = dashRes.preferences.track;
        state.selectedOccupation = dashRes.preferences.occupation;
        renderDashboard();
        switchView('dashboard');
      } else {
        renderOnboarding();
        switchView('onboarding');
      }
    } catch (err) {
      showAlert('Gagal memuat modul PPPK: ' + err.message, 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
