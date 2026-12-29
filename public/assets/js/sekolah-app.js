// LulusAja Sekolah — Phase 08 Interactive Learning Client
// Strictly isolated from CPNS/PPPK navigation, formulas, and scoring.
// Zero runtime AI, lazy-loads mini-games module on demand.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = {
    tab: 'home',
    taxonomy: null,
    dashboard: null,
    modules: [],
    authUser: null,
    session: null,
    curIdx: 0,
    curAnswer: null,
    curFeedback: null,
    simpleMode: false,
    gamesLoaded: false,
    activeGameId: '',
    obDraft: { level: '', grade: null, major: '', includeMadrasah: false, displayName: '' },
    teacherInfo: null,
    guardianInfo: null,
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getClientId() {
    try {
      let id = localStorage.getItem('la_school_cid');
      if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
        id = 'sch_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem('la_school_cid', id);
      }
      return id;
    } catch (_) {
      return 'sch_guest_local';
    }
  }

  async function api(path, method = 'GET', body = null) {
    const headers = { 'X-School-Client': getClientId() };
    if (body !== null) headers['Content-Type'] = 'application/json';
    const fb = window.LulusAjaFirebase;
    if (fb && fb.getUser && fb.getUser() && fb.getIdToken) {
      try {
        const tok = await fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      } catch (_) {}
    }
    const res = await fetch(path, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({ ok: false, error: `Respons tidak valid (${res.status}).` }));
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `Gagal (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function showAlert(msg, kind = 'ok') {
    const el = $('schAlert');
    if (!msg) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = msg;
    el.style.background = kind === 'error' ? '#fff7ed' : 'var(--em-soft)';
    el.style.color = kind === 'error' ? '#9a3412' : '#065f46';
    el.style.borderColor = kind === 'error' ? '#fdba74' : 'var(--em)';
  }

  function applyAgeTheme(level) {
    const band = level === 'sd' ? 'sd' : level === 'smp' ? 'smp' : level === 'sma' || level === 'smk' ? 'sma' : 'sd';
    document.body.setAttribute('data-age-band', band);
  }

  function renderVisualSvg(vis) {
    if (!vis || typeof vis !== 'object') return '';
    if (vis.type === 'fruits') {
      const dots = (count, color) => {
        const n = Math.min(12, Math.max(0, Number(count) || 0));
        let s = '';
        for (let i = 0; i < n; i++) {
          const cx = 18 + (i % 6) * 26;
          const cy = 20 + Math.floor(i / 6) * 26;
          s += `<circle cx="${cx}" cy="${cy}" r="10" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
        }
        return s;
      };
      return `<div class="my-3 p-3 rounded-2xl flex flex-wrap items-center justify-center gap-3" style="background:var(--surface)">
        <svg viewBox="0 0 170 60" width="170" height="60" aria-label="Kelompok pertama ${vis.left}">${dots(vis.left, '#ef4444')}</svg>
        <span class="text-2xl font-extrabold" style="color:var(--em)">${esc(vis.op || '+')}</span>
        <svg viewBox="0 0 170 60" width="170" height="60" aria-label="Kelompok kedua ${vis.right}">${dots(vis.right, '#10b981')}</svg>
      </div>`;
    }
    if (vis.type === 'fraction') {
      const den = Math.max(2, Math.min(12, Number(vis.denominator) || 4));
      const pA = Math.max(0, Math.min(den, Number(vis.partA) || 0));
      const pB = Math.max(0, Math.min(den - pA, Number(vis.partB) || 0));
      const w = 240 / den;
      let rects = '';
      for (let i = 0; i < den; i++) {
        const fill = i < pA ? '#059669' : i < pA + pB ? '#d4a843' : '#e2e8f0';
        rects += `<rect x="${(10 + i * w).toFixed(1)}" y="14" width="${(w - 2).toFixed(1)}" height="42" rx="4" fill="${fill}" stroke="#fff" stroke-width="1.5"/>`;
      }
      return `<div class="my-3 flex justify-center"><svg viewBox="0 0 260 72" width="260" height="72" role="img" aria-label="Visual pecahan ${pA + pB} per ${den}">${rects}</svg></div>`;
    }
    if (vis.type === 'clock') {
      const h = Number(vis.hour) || 12;
      const m = Number(vis.minute) || 0;
      const hA = ((h % 12) + m / 60) * 30 - 90;
      const mA = m * 6 - 90;
      let ticks = '';
      for (let i = 1; i <= 12; i++) {
        const a = (i * 30 - 90) * (Math.PI / 180);
        ticks += `<text x="${(60 + 44 * Math.cos(a)).toFixed(1)}" y="${(64 + 44 * Math.sin(a)).toFixed(1)}" font-size="9" font-weight="700" text-anchor="middle" fill="#102942">${i}</text>`;
      }
      return `<div class="my-3 flex justify-center"><svg viewBox="0 0 120 120" width="140" height="140" role="img" aria-label="Jam analog">
        <circle cx="60" cy="60" r="54" fill="#fff" stroke="#087f63" stroke-width="4"/>${ticks}
        <line x1="60" y1="60" x2="${(60 + 24 * Math.cos((hA * Math.PI) / 180)).toFixed(1)}" y2="${(60 + 24 * Math.sin((hA * Math.PI) / 180)).toFixed(1)}" stroke="#102942" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="60" y1="60" x2="${(60 + 36 * Math.cos((mA * Math.PI) / 180)).toFixed(1)}" y2="${(60 + 36 * Math.sin((mA * Math.PI) / 180)).toFixed(1)}" stroke="#087f63" stroke-width="3" stroke-linecap="round"/>
        <circle cx="60" cy="60" r="4" fill="#d4a843"/>
      </svg></div>`;
    }
    if (vis.type === 'shape') {
      let inner = '<rect x="30" y="18" width="60" height="60" rx="4" fill="#e8f5ef" stroke="#087f63" stroke-width="4"/>';
      if (vis.shape === 'triangle') inner = '<polygon points="60,12 108,82 12,82" fill="#fff8e6" stroke="#d4a843" stroke-width="4"/>';
      if (vis.shape === 'rectangle') inner = '<rect x="14" y="24" width="112" height="48" rx="4" fill="#eff6ff" stroke="#1d4ed8" stroke-width="4"/>';
      return `<div class="my-3 flex flex-col items-center"><svg viewBox="0 0 140 96" width="140" height="96" role="img" aria-label="Bangun datar">${inner}</svg>${vis.label ? `<span class="text-xs font-bold" style="color:var(--muted)">${esc(vis.label)}</span>` : ''}</div>`;
    }
    if (vis.type === 'bar' && Array.isArray(vis.values)) {
      const vals = vis.values.map((n) => Math.max(0, Number(n) || 0));
      const maxV = Math.max(1, ...vals);
      const bw = Math.floor(200 / Math.max(1, vals.length));
      const bars = vals.map((v, i) => {
        const h = Math.round((v / maxV) * 58);
        const x = 16 + i * bw;
        return `<rect x="${x}" y="${72 - h}" width="${Math.max(12, bw - 8)}" height="${h}" rx="3" fill="#087f63"/>
                <text x="${x + Math.max(12, bw - 8) / 2}" y="${Math.max(10, 68 - h)}" font-size="9" font-weight="700" text-anchor="middle" fill="#102942">${v}</text>`;
      }).join('');
      return `<div class="my-3 flex justify-center"><svg viewBox="0 0 240 84" width="240" height="84" role="img" aria-label="Diagram batang">${bars}</svg></div>`;
    }
    return '';
  }

  function updateNavActive() {
    document.querySelectorAll('[data-sch-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.schTab === state.tab);
    });
  }

  function renderOnboarding() {
    const view = $('schView');
    const levels = (state.taxonomy && state.taxonomy.levels) || [];
    const selectedLv = levels.find((l) => l.id === state.obDraft.level) || null;

    view.innerHTML = `
      <section class="sch-card p-6 md:p-8 max-w-4xl mx-auto">
        <div class="text-center mb-6">
          <img src="/assets/logos/icon-sekolah.svg" alt="LulusAja Sekolah" class="w-14 h-14 mx-auto mb-3">
          <h1 class="text-2xl md:text-3xl font-extrabold m-0">Selamat Datang di LulusAja Sekolah</h1>
          <p class="text-sm md:text-base m-0 mt-2" style="color:var(--muted)">Belajar lebih mudah dan menyenangkan, sesuai dengan kelasmu.</p>
        </div>

        <div class="mb-5">
          <label class="text-xs font-bold block mb-1" for="obName">Nama Panggilanmu (opsional)</label>
          <input id="obName" class="sch-input max-w-sm" maxlength="50" placeholder="Contoh: Raka" value="${esc(state.obDraft.displayName)}">
        </div>

        <p class="text-xs font-bold uppercase tracking-wider m-0 mb-2" style="color:var(--em)">1. Pilih Jenjang Sekolah</p>
        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          ${levels.map((lv) => `
            <button type="button" class="sch-level-card ${state.obDraft.level === lv.id ? 'selected' : ''}" data-ob-lv="${esc(lv.id)}">
              <strong class="text-lg">${esc(lv.label)}</strong>
              <span class="text-xs leading-relaxed" style="color:var(--muted)">${esc(lv.description)}</span>
            </button>`).join('')}
        </div>

        ${selectedLv ? `
          <div class="pt-4 border-t grid gap-4" style="border-color:var(--line)">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider m-0 mb-2" style="color:var(--em)">2. Pilih Kelas (${esc(selectedLv.label)})</p>
              <div class="flex flex-wrap gap-2">
                ${(selectedLv.grades || []).map((g) => `
                  <button type="button" class="sch-btn ${Number(state.obDraft.grade) === Number(g.grade) ? 'sch-btn-primary' : ''}" data-ob-grade="${g.grade}">
                    ${esc(g.label)} <span class="text-[11px] opacity-80">Fase ${esc(g.phase)}</span>
                  </button>`).join('')}
              </div>
            </div>

            ${selectedLv.id === 'smk' ? `
              <div>
                <p class="text-xs font-bold uppercase tracking-wider m-0 mb-2" style="color:var(--em)">3. Pilih Konsentrasi Keahlian SMK</p>
                <div class="grid sm:grid-cols-2 gap-2">
                  ${(selectedLv.majors || []).map((m) => `
                    <button type="button" class="sch-btn justify-start ${state.obDraft.major === m.id ? 'sch-btn-primary' : ''}" data-ob-major="${esc(m.id)}">${esc(m.label)}</button>`).join('')}
                </div>
              </div>` : ''}

            ${selectedLv.id !== 'smk' ? `
              <label class="flex items-start gap-2 text-sm cursor-pointer p-3 rounded-xl" style="background:var(--surface)">
                <input id="obMadrasah" type="checkbox" class="mt-1 w-4 h-4" ${state.obDraft.includeMadrasah ? 'checked' : ''}>
                <span><strong>Aktifkan pilihan mata pelajaran Madrasah (MI/MTs/MA)</strong><br><span class="text-xs" style="color:var(--muted)">Al-Qur'an Hadis, Akidah Akhlak, Fikih, SKI, dan Bahasa Arab (dukungan teks Arab RTL). Catatan: butir awal masih menunggu tinjauan akademik ahli.</span></span>
              </label>` : ''}

            <div class="flex flex-wrap gap-2 justify-end pt-2">
              <button id="obSaveBtn" type="button" class="sch-btn sch-btn-primary" ${!state.obDraft.grade ? 'disabled' : ''}>Mulai Belajar Sekarang →</button>
            </div>
          </div>` : ''}
      </section>`;

    view.querySelectorAll('[data-ob-lv]').forEach((b) => {
      b.onclick = () => {
        state.obDraft.displayName = ($('obName') && $('obName').value) || '';
        state.obDraft.level = b.dataset.obLv;
        state.obDraft.grade = null;
        state.obDraft.major = '';
        applyAgeTheme(state.obDraft.level);
        renderOnboarding();
      };
    });
    view.querySelectorAll('[data-ob-grade]').forEach((b) => {
      b.onclick = () => {
        state.obDraft.displayName = ($('obName') && $('obName').value) || '';
        state.obDraft.grade = Number(b.dataset.obGrade);
        renderOnboarding();
      };
    });
    view.querySelectorAll('[data-ob-major]').forEach((b) => {
      b.onclick = () => {
        state.obDraft.displayName = ($('obName') && $('obName').value) || '';
        state.obDraft.major = b.dataset.obMajor;
        renderOnboarding();
      };
    });
    if ($('obMadrasah')) {
      $('obMadrasah').onchange = (e) => { state.obDraft.includeMadrasah = e.target.checked; };
    }
    if ($('obSaveBtn')) {
      $('obSaveBtn').onclick = async () => {
        try {
          const name = ($('obName') && $('obName').value.trim()) || '';
          await api('/api/school/preferences', 'POST', {
            onboarded: true,
            displayName: name,
            level: state.obDraft.level,
            grade: state.obDraft.grade,
            major: state.obDraft.major,
            includeMadrasah: state.obDraft.includeMadrasah,
          });
          showAlert('Pilihan kelasmu tersimpan! Selamat belajar.');
          await refreshDashboard();
          state.tab = 'home';
          render();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      };
    }
  }

  function renderHome() {
    const view = $('schView');
    const d = state.dashboard;
    if (!d || !d.preferences || !d.preferences.onboarded) {
      renderOnboarding();
      return;
    }
    const p = d.preferences;
    const s = d.summary || {};
    const name = p.displayName || (state.authUser && state.authUser.displayName) || 'Teman Belajar';
    const lvMeta = d.levelMeta || {};
    const subjects = lvMeta.subjects || [];
    const wkPct = Math.min(100, Math.round(((s.weeklyDone || 0) / Math.max(1, s.weeklyGoal || 5)) * 100));

    view.innerHTML = `
      <section class="sch-card p-5 md:p-6" style="background:linear-gradient(135deg,var(--em-soft),var(--card))">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="sch-badge" style="background:var(--card);border:1px solid var(--line);color:var(--em)">${esc(lvMeta.label || p.level.toUpperCase())} · Kelas ${esc(p.grade)}${p.major ? ` · ${esc(p.major.toUpperCase())}` : ''}</span>
            <h1 class="text-xl md:text-2xl font-extrabold m-0 mt-2">Halo, ${esc(name)}! Siap belajar hari ini?</h1>
            <p class="text-sm m-0 mt-1" style="color:var(--muted)">${esc((d.recommendations && d.recommendations[0]) || 'Pilih mata pelajaran atau mainkan mini-game edukatif.')}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="sch-btn sch-btn-primary" id="homeStartPractice">Lanjut Latihan →</button>
            <button type="button" class="sch-btn" id="homeOpenGames">Main Mini-Game</button>
          </div>
        </div>
      </section>

      <section class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="sch-card p-4">
          <div class="text-xs font-bold" style="color:var(--muted)">Latihan Selesai</div>
          <div class="text-2xl font-extrabold mt-1">${s.totalAttempts || 0}</div>
          <div class="text-xs mt-0.5" style="color:var(--muted)">${s.totalExercises || 0} soal dikerjakan</div>
        </div>
        <div class="sch-card p-4">
          <div class="text-xs font-bold" style="color:var(--muted)">Rata-rata Capaian</div>
          <div class="text-2xl font-extrabold mt-1" style="color:var(--em)">${s.avgPct || 0}%</div>
          <div class="text-xs mt-0.5" style="color:var(--muted)">Tetap semangat!</div>
        </div>
        <div class="sch-card p-4">
          <div class="text-xs font-bold" style="color:var(--muted)">Target Mingguan</div>
          <div class="text-2xl font-extrabold mt-1">${s.weeklyDone || 0} / ${s.weeklyGoal || 5}</div>
          <div class="sch-bar-bg mt-2"><div class="sch-bar-fill" style="width:${wkPct}%"></div></div>
        </div>
        <div class="sch-card p-4">
          <div class="text-xs font-bold" style="color:var(--muted)">Ulasan Hari Ini</div>
          <div class="text-2xl font-extrabold mt-1" style="color:#b45309">${s.dueReviewCount || 0}</div>
          <div class="text-xs mt-0.5" style="color:var(--muted)">Soal siap diulang</div>
        </div>
      </section>

      <section class="sch-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 class="text-base font-extrabold m-0">Pilih Mata Pelajaran</h2>
          <button type="button" class="sch-btn min-h-[36px] text-xs" id="homeOpenGen">Latihan Hitung Otomatis</button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          ${subjects.map((sub) => `
            <button type="button" class="sch-opt justify-center text-center font-bold" data-pick-sub="${esc(sub)}">${esc(sub)}</button>`).join('')}
        </div>
      </section>

      <section class="grid md:grid-cols-2 gap-4">
        <div class="sch-card p-5">
          <h2 class="text-base font-extrabold m-0 mb-3">Lencana Pencapaian</h2>
          <div class="grid grid-cols-2 gap-2">
            ${(d.badges || []).map((b) => `
              <div class="p-3 rounded-xl border ${b.earned ? '' : 'opacity-50'}" style="border-color:${b.earned ? 'var(--em)' : 'var(--line)'};background:${b.earned ? 'var(--em-soft)' : 'var(--surface)'}">
                <div class="text-xs font-extrabold">${b.earned ? '★ ' : ''}${esc(b.title)}</div>
                <div class="text-[11px] mt-0.5" style="color:var(--muted)">${esc(b.desc)}</div>
              </div>`).join('')}
          </div>
        </div>
        <div class="sch-card p-5">
          <h2 class="text-base font-extrabold m-0 mb-3">Buku Kesalahan &amp; Tugas Guru</h2>
          ${(d.assignments || []).length ? `<div class="grid gap-2 mb-3">${d.assignments.slice(0, 3).map((a) => `<div class="p-3 rounded-xl border" style="border-color:var(--em)"><strong>${esc(a.title)}</strong><div class="text-xs" style="color:var(--muted)">${esc(a.classroomName)} · ${a.submitted ? 'Sudah dikumpulkan' : 'Belum dikerjakan'}</div></div>`).join('')}</div>` : ''}
          ${(d.mistakeNotebook || []).length
            ? `<div class="grid gap-2">${d.mistakeNotebook.slice(0, 3).map((m) => `<div class="p-2.5 rounded-xl text-xs" style="background:var(--surface)"><strong>${esc(m.category)}</strong>: ${esc(String(m.prompt || '').slice(0, 80))}…</div>`).join('')}</div>
               <button type="button" class="sch-btn mt-3 w-full" id="homeRetryMistakes">Ulangi Soal yang Belum Tepat</button>`
            : `<p class="text-sm m-0" style="color:var(--muted)">Belum ada catatan kesalahan. Yuk coba satu latihan!</p>`}
        </div>
      </section>`;

    $('homeStartPractice').onclick = () => startPractice({});
    $('homeOpenGames').onclick = () => { state.tab = 'games'; render(); };
    $('homeOpenGen').onclick = () => startPractice({ mode: 'generator' });
    if ($('homeRetryMistakes')) $('homeRetryMistakes').onclick = () => startPractice({ mode: 'mistake' });
    view.querySelectorAll('[data-pick-sub]').forEach((b) => {
      b.onclick = () => startPractice({ subject: b.dataset.pickSub });
    });
  }

  async function renderLearn() {
    const view = $('schView');
    const p = (state.dashboard && state.dashboard.preferences) || {};
    view.innerHTML = '<div class="sch-card p-6 text-sm" style="color:var(--muted)">Memuat modul pembelajaran…</div>';
    try {
      const qs = new URLSearchParams();
      if (p.level) qs.set('level', p.level);
      const data = await api('/api/school/modules?' + qs.toString());
      const mods = data.modules || [];
      if (!mods.length) {
        view.innerHTML = '<div class="sch-card p-6"><p class="m-0 font-bold">Modul untuk jenjang ini sedang dilengkapi.</p><button type="button" class="sch-btn sch-btn-primary mt-3" id="modGoPrac">Langsung Latihan Soal</button></div>';
        $('modGoPrac').onclick = () => startPractice({});
        return;
      }
      view.innerHTML = `
        <div class="grid gap-4">
          ${mods.map((m) => `
            <article class="sch-card p-5 md:p-6">
              <div class="flex flex-wrap items-center gap-2 mb-2">
                <span class="sch-badge" style="background:var(--em-soft);color:var(--em)">${esc(m.subject)}</span>
                <span class="sch-badge" style="background:var(--surface)">Kelas ${m.grade} · Fase ${esc(m.phase)}</span>
              </div>
              <h2 class="text-lg font-extrabold m-0">${esc(m.chapter)}: ${esc(m.topic)}</h2>
              <p class="text-xs font-bold mt-2 mb-1" style="color:var(--em)">TUJUAN PEMBELAJARAN</p>
              <p class="text-sm m-0">${esc(m.objective)}</p>
              <p class="text-xs font-bold mt-3 mb-1" style="color:var(--em)">RINGKASAN MATERI</p>
              <p class="text-sm m-0 leading-relaxed">${esc(m.summary)}</p>
              ${renderVisualSvg(m.visual)}
              <div class="p-3.5 rounded-xl mt-3" style="background:var(--surface)">
                <p class="text-xs font-bold m-0 mb-1">CONTOH TERPANDU</p>
                <p class="text-sm m-0">${esc(m.workedExample)}</p>
                <ol class="text-sm pl-5 mt-2 mb-0 grid gap-1">${(m.steps || []).map((st) => `<li>${esc(st)}</li>`).join('')}</ol>
              </div>
              <div class="grid sm:grid-cols-2 gap-3 mt-3 text-xs">
                <div class="p-3 rounded-xl border" style="border-color:var(--line)"><strong>Tips Penjelasan:</strong> ${esc(m.explanationTip)}</div>
                <div class="p-3 rounded-xl border" style="border-color:var(--line)"><strong>Kegiatan Perbaikan:</strong> ${esc(m.remedialActivity)}</div>
              </div>
              <div class="mt-4 flex flex-wrap gap-2">
                <button type="button" class="sch-btn sch-btn-primary" data-mod-prac="${esc(m.subject)}">Latih Topik Ini →</button>
              </div>
            </article>`).join('')}
        </div>`;
      view.querySelectorAll('[data-mod-prac]').forEach((b) => {
        b.onclick = () => startPractice({ subject: b.dataset.modPrac });
      });
    } catch (err) {
      view.innerHTML = `<div class="sch-card p-6 text-sm" style="color:#9a3412">Gagal memuat modul: ${esc(err.message)}</div>`;
    }
  }

  async function startPractice({ subject = '', mode = 'latihan', onlyTka = false } = {}) {
    const p = (state.dashboard && state.dashboard.preferences) || {};
    state.tab = 'practice';
    updateNavActive();
    const qs = new URLSearchParams({ mode, count: '6' });
    if (p.level) qs.set('level', p.level);
    if (p.grade) qs.set('grade', String(p.grade));
    if (p.major) qs.set('major', p.major);
    if (subject) qs.set('subject', subject);
    if (onlyTka) qs.set('onlyTka', '1');
    try {
      const data = await api('/api/school/session?' + qs.toString());
      state.session = data;
      state.curIdx = 0;
      state.curAnswer = null;
      state.curFeedback = null;
      state.simpleMode = false;
      renderPractice();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  function renderPractice() {
    const view = $('schView');
    const ses = state.session;
    if (!ses || !(ses.questions || []).length) {
      const p = (state.dashboard && state.dashboard.preferences) || {};
      const lvMeta = (state.dashboard && state.dashboard.levelMeta) || {};
      const mathDoms = (state.taxonomy && state.taxonomy.mathDomains) || [];
      view.innerHTML = `
        <section class="sch-card p-5 md:p-6">
          <h1 class="text-xl font-extrabold m-0">Pusat Latihan Sekolah</h1>
          <p class="text-sm m-0 mt-1 mb-4" style="color:var(--muted)">Pilih latihan soal kurikulum atau generator matematika deterministik.</p>
          <div class="flex flex-wrap gap-2 mb-5">
            <button type="button" class="sch-btn sch-btn-primary" id="prStartAll">Latihan Sesuai Kelasku</button>
            <button type="button" class="sch-btn sch-btn-gold" id="prStartTka">Latihan Persiapan TKA</button>
            <button type="button" class="sch-btn" id="prStartMistake">Ulangi Kesalahan</button>
          </div>
          <h2 class="text-sm font-extrabold uppercase tracking-wider m-0 mb-2" style="color:var(--em)">Generator Matematika (${mathDoms.length} Topik · Terpisah dari Bank Editorial)</h2>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            ${mathDoms.filter((m) => !p.grade || p.grade >= m.minGrade).map((m) => `
              <button type="button" class="sch-btn justify-start text-xs" data-gen-dom="${esc(m.id)}">${esc(m.label)}</button>`).join('')}
          </div>
          ${(lvMeta.subjects || []).length ? `<h2 class="text-sm font-extrabold uppercase tracking-wider m-0 mt-5 mb-2" style="color:var(--em)">Latih per Mata Pelajaran</h2><div class="flex flex-wrap gap-2">${lvMeta.subjects.map((sub) => `<button type="button" class="sch-btn text-xs" data-pr-sub="${esc(sub)}">${esc(sub)}</button>`).join('')}</div>` : ''}
        </section>`;
      $('prStartAll').onclick = () => startPractice({});
      $('prStartTka').onclick = () => startPractice({ onlyTka: true });
      $('prStartMistake').onclick = () => startPractice({ mode: 'mistake' });
      view.querySelectorAll('[data-gen-dom]').forEach((b) => b.onclick = () => startPractice({ mode: 'generator', subject: b.dataset.genDom }));
      view.querySelectorAll('[data-pr-sub]').forEach((b) => b.onclick = () => startPractice({ subject: b.dataset.prSub }));
      return;
    }

    const q = ses.questions[state.curIdx];
    const fb = state.curFeedback;
    const saved = ((state.dashboard && state.dashboard.preferences && state.dashboard.preferences.savedIds) || []).includes(q.id);

    let inputHtml = '';
    const fmt = q.format || 'single';
    if (fmt === 'single' || fmt === 'true_false') {
      inputHtml = `<div class="grid gap-2.5">${(q.options || []).map((opt, idx) => `
        <button type="button" class="sch-opt ${state.curAnswer === idx ? 'selected' : ''} ${fb && Number(fb.correctAnswer) === idx ? 'correct' : ''} ${fb && !fb.isCorrect && state.curAnswer === idx ? 'wrong' : ''}" data-opt-idx="${idx}" ${fb ? 'disabled' : ''}>
          <span class="font-extrabold shrink-0">${String.fromCharCode(65 + idx)}.</span><span>${esc(opt)}</span>
        </button>`).join('')}</div>`;
    } else if (fmt === 'multi') {
      const picked = Array.isArray(state.curAnswer) ? state.curAnswer : [];
      inputHtml = `<p class="text-xs font-semibold m-0 mb-2" style="color:var(--muted)">Pilih semua jawaban yang benar (boleh lebih dari satu):</p>
        <div class="grid gap-2">${(q.options || []).map((opt, idx) => `
          <label class="sch-opt cursor-pointer ${picked.includes(idx) ? 'selected' : ''}">
            <input type="checkbox" class="w-5 h-5" data-multi-idx="${idx}" ${picked.includes(idx) ? 'checked' : ''} ${fb ? 'disabled' : ''}>
            <span>${esc(opt)}</span>
          </label>`).join('')}</div>`;
    } else if (fmt === 'numeric') {
      inputHtml = `<input id="schNumAns" type="text" inputmode="decimal" class="sch-input max-w-xs text-lg font-bold" placeholder="Ketik jawaban angka…" value="${esc(state.curAnswer || '')}" ${fb ? 'disabled' : ''}>`;
    } else if (fmt === 'subjective') {
      inputHtml = `<textarea id="schSubjAns" rows="4" class="sch-input" placeholder="Tuliskan jawabanmu di sini dengan rapi…" ${fb ? 'disabled' : ''}>${esc(state.curAnswer || '')}</textarea>`;
    } else if (fmt === 'ordering') {
      const ord = Array.isArray(state.curAnswer) ? state.curAnswer : [];
      inputHtml = `<p class="text-xs font-semibold m-0 mb-2" style="color:var(--muted)">Ketuk pilihan secara berurutan dari yang pertama sampai terakhir:</p>
        <div class="grid gap-2 mb-2">${(q.options || []).map((opt, idx) => {
          const pos = ord.indexOf(idx);
          return `<button type="button" class="sch-opt ${pos >= 0 ? 'selected' : ''}" data-ord-idx="${idx}" ${fb || pos >= 0 ? 'disabled' : ''}>
            <span class="sch-badge" style="background:var(--surface)">${pos >= 0 ? pos + 1 : '—'}</span><span>${esc(opt)}</span>
          </button>`;
        }).join('')}</div>
        ${!fb && ord.length ? `<button type="button" class="sch-btn text-xs" id="schOrdReset">Reset Urutan</button>` : ''}`;
    } else if (fmt === 'matching') {
      const map = state.curAnswer && typeof state.curAnswer === 'object' ? state.curAnswer : {};
      const rights = q.matchingRight || [];
      inputHtml = `<div class="grid gap-2.5">${(q.matchingLeft || []).map((left) => `
        <div class="p-3 rounded-xl border grid sm:grid-cols-2 gap-2 items-center" style="border-color:var(--line)">
          <strong class="text-sm">${esc(left)}</strong>
          <select class="sch-input" data-match-left="${esc(left)}" ${fb ? 'disabled' : ''}>
            <option value="">— Pilih pasangan —</option>
            ${rights.map((r) => `<option value="${esc(r)}" ${map[left] === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
          </select>
        </div>`).join('')}</div>`;
    }

    view.innerHTML = `
      <section class="sch-card p-5 md:p-6 max-w-3xl mx-auto w-full">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="sch-badge" style="background:var(--em-soft);color:var(--em)">Soal ${state.curIdx + 1} / ${ses.questions.length}</span>
            <span class="sch-badge" style="background:var(--surface)">${esc(q.subject)}</span>
            ${q.isGenerated ? '<span class="sch-badge" style="background:var(--gold-soft);color:#7a5400">Generator Matematika</span>' : ''}
            ${q.tkaPrep ? '<span class="sch-badge" style="background:#eff6ff;color:#1d4ed8">Latihan TKA</span>' : ''}
          </div>
          <button type="button" class="sch-btn min-h-[36px] text-xs" id="prExit">Ganti Latihan</button>
        </div>
        ${ses.broadened ? '<p class="text-xs m-0 mb-2 p-2 rounded-lg" style="background:var(--surface);color:var(--muted)">Menampilkan soal lintas kelas dalam jenjang yang sama agar latihanmu tetap beragam.</p>' : ''}

        <p class="text-base md:text-lg font-bold m-0 mb-3 leading-relaxed ${q.rtl ? 'sch-rtl' : ''}">${esc(q.prompt).replace(/\n/g, '<br>')}</p>
        ${renderVisualSvg(q.visual)}
        ${inputHtml}

        ${!fb ? `
          <div class="mt-4 flex flex-wrap gap-2 justify-end">
            <button type="button" class="sch-btn sch-btn-primary" id="prCheckBtn">Periksa Jawaban</button>
          </div>` : `
          <div class="mt-5 p-4 md:p-5 rounded-2xl border-2" style="border-color:${fb.isCorrect ? '#059669' : fb.pendingReview ? 'var(--em)' : '#d97706'};background:${fb.isCorrect ? '#e6faf1' : fb.pendingReview ? 'var(--em-soft)' : '#fff7ed'}">
            <h3 class="text-base md:text-lg font-extrabold m-0">${esc(fb.feedbackTitle)}</h3>
            <p class="text-sm m-0 mt-0.5 mb-3">${esc(fb.feedbackSubtitle)}</p>
            <div class="p-3 rounded-xl text-sm bg-white/80">
              <p class="m-0"><strong>${state.simpleMode ? 'Penjelasan Lebih Mudah:' : 'Pembahasan:'}</strong> ${esc(state.simpleMode ? fb.simpleExplanation : fb.explanation)}</p>
              ${fb.correctLabel && !fb.isCorrect && !fb.pendingReview ? `<p class="m-0 mt-2"><strong>Jawaban tepat:</strong> ${esc(fb.correctLabel)}</p>` : ''}
              ${fb.commonMistake ? `<p class="m-0 mt-2 text-xs" style="color:var(--muted)"><strong>Yang perlu diperhatikan:</strong> ${esc(fb.commonMistake)}</p>` : ''}
            </div>
            <!-- Exact 6 Required Child-Friendly Explanation Buttons -->
            <div class="flex flex-wrap gap-2 mt-4">
              <button type="button" class="sch-btn sch-btn-primary text-xs" id="fbUnderstand">Saya Sudah Paham</button>
              <button type="button" class="sch-btn text-xs" id="fbSimpler">Jelaskan Lebih Mudah</button>
              <button type="button" class="sch-btn text-xs" id="fbRetry">Coba Lagi</button>
              <button type="button" class="sch-btn text-xs" id="fbSimilar">Soal Serupa</button>
              <button type="button" class="sch-btn sch-btn-gold text-xs" id="fbNext">Lanjut Belajar</button>
              <button type="button" class="sch-btn text-xs" id="fbSave">${saved ? '✓ Tersimpan' : 'Simpan Soal'}</button>
            </div>
          </div>`}
      </section>`;

    $('prExit').onclick = () => { state.session = null; state.sessionSubmissions = []; renderPractice(); };
    view.querySelectorAll('[data-opt-idx]').forEach((b) => {
      b.onclick = () => { state.curAnswer = Number(b.dataset.optIdx); renderPractice(); };
    });
    view.querySelectorAll('[data-multi-idx]').forEach((cb) => {
      cb.onchange = () => {
        const set = new Set(Array.isArray(state.curAnswer) ? state.curAnswer : []);
        const idx = Number(cb.dataset.multiIdx);
        if (cb.checked) set.add(idx); else set.delete(idx);
        state.curAnswer = Array.from(set);
      };
    });
    view.querySelectorAll('[data-ord-idx]').forEach((b) => {
      b.onclick = () => {
        const arr = Array.isArray(state.curAnswer) ? state.curAnswer.slice() : [];
        arr.push(Number(b.dataset.ordIdx));
        state.curAnswer = arr;
        renderPractice();
      };
    });
    if ($('schOrdReset')) $('schOrdReset').onclick = () => { state.curAnswer = []; renderPractice(); };
    view.querySelectorAll('[data-match-left]').forEach((sel) => {
      sel.onchange = () => {
        const map = state.curAnswer && typeof state.curAnswer === 'object' ? { ...state.curAnswer } : {};
        map[sel.dataset.matchLeft] = sel.value;
        state.curAnswer = map;
      };
    });
    if ($('schNumAns')) $('schNumAns').oninput = (e) => { state.curAnswer = e.target.value; };
    if ($('schSubjAns')) $('schSubjAns').oninput = (e) => { state.curAnswer = e.target.value; };

    if ($('prCheckBtn')) {
      $('prCheckBtn').onclick = async () => {
        const payload = { questionId: q.id };
        if (fmt === 'single' || fmt === 'true_false') payload.selectedIndex = state.curAnswer;
        else if (fmt === 'multi') payload.selectedIndices = Array.isArray(state.curAnswer) ? state.curAnswer : [];
        else if (fmt === 'ordering') payload.order = Array.isArray(state.curAnswer) ? state.curAnswer : [];
        else if (fmt === 'matching') payload.matches = state.curAnswer || {};
        else if (fmt === 'numeric') payload.answer = state.curAnswer;
        else if (fmt === 'subjective') payload.answerText = state.curAnswer || '';
        try {
          if (!Array.isArray(state.sessionSubmissions)) state.sessionSubmissions = [];
          const prevIdx = state.sessionSubmissions.findIndex((s) => s.questionId === payload.questionId);
          if (prevIdx >= 0) state.sessionSubmissions[prevIdx] = payload;
          else state.sessionSubmissions.push(payload);

          const graded = await api('/api/school/grade', 'POST', {
            mode: ses.mode || 'latihan',
            subject: q.subject,
            submissions: [payload],
            record: false,
          });
          state.curFeedback = (graded.results && graded.results[0]) || null;
          state.simpleMode = false;
          renderPractice();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      };
    }

    if (fb) {
      $('fbUnderstand').onclick = async () => {
        const cur = new Set(((state.dashboard && state.dashboard.preferences && state.dashboard.preferences.understoodIds) || []));
        cur.add(q.id);
        await api('/api/school/preferences', 'POST', { understoodIds: Array.from(cur) });
        showAlert('Mantap! Konsep ini ditandai sudah dipahami.');
        await refreshDashboard();
      };
      $('fbSimpler').onclick = () => { state.simpleMode = !state.simpleMode; renderPractice(); };
      $('fbRetry').onclick = () => { state.curFeedback = null; state.curAnswer = null; renderPractice(); };
      $('fbSimilar').onclick = async () => {
        try {
          const sim = await api(`/api/school/similar/${encodeURIComponent(q.id)}`);
          if (sim.items && sim.items.length) {
            state.session.questions.splice(state.curIdx + 1, 0, sim.items[0]);
            state.curIdx += 1;
            state.curFeedback = null;
            state.curAnswer = null;
            renderPractice();
          } else {
            showAlert('Belum ada soal serupa tambahan untuk topik ini.');
          }
        } catch (err) {
          showAlert(err.message, 'error');
        }
      };
      $('fbNext').onclick = async () => {
        if (state.curIdx + 1 < ses.questions.length) {
          state.curIdx += 1;
          state.curFeedback = null;
          state.curAnswer = null;
          state.simpleMode = false;
          renderPractice();
        } else {
          // Commit EXACTLY 1 completed session record containing all answers in this session
          const subs = Array.isArray(state.sessionSubmissions) ? state.sessionSubmissions.slice() : [];
          if (subs.length > 0) {
            try {
              await api('/api/school/grade', 'POST', {
                mode: ses.mode || 'latihan',
                subject: q.subject,
                submissions: subs,
                record: true,
              });
            } catch (_) {}
          }
          state.sessionSubmissions = [];
          state.session = null;
          await refreshDashboard();
          state.tab = 'results';
          render();
        }
      };
      $('fbSave').onclick = async () => {
        const cur = new Set(((state.dashboard && state.dashboard.preferences && state.dashboard.preferences.savedIds) || []));
        if (cur.has(q.id)) cur.delete(q.id); else cur.add(q.id);
        await api('/api/school/preferences', 'POST', { savedIds: Array.from(cur) });
        await refreshDashboard();
        renderPractice();
      };
    }
  }

  function ensureGamesLoaded() {
    if (state.gamesLoaded && window.LulusAjaSchoolGames) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/assets/js/sekolah-games.js';
      s.onload = () => { state.gamesLoaded = true; resolve(); };
      s.onerror = () => reject(new Error('Gagal memuat modul mini-game.'));
      document.head.appendChild(s);
    });
  }

  async function renderGames() {
    const view = $('schView');
    const games = ((state.taxonomy && state.taxonomy.miniGames) || []).filter((g) => g.enabled !== false);
    if (state.activeGameId) {
      const meta = games.find((g) => g.id === state.activeGameId) || { title: state.activeGameId };
      view.innerHTML = `
        <section class="sch-card p-5 md:p-6 max-w-2xl mx-auto w-full">
          <div class="flex items-center justify-between gap-2 mb-4">
            <h1 class="text-xl font-extrabold m-0">${esc(meta.title)}</h1>
            <button type="button" class="sch-btn min-h-[36px] text-xs" id="gmBackList">← Daftar Gim</button>
          </div>
          <div id="gmStage"></div>
        </section>`;
      $('gmBackList').onclick = () => { state.activeGameId = ''; renderGames(); };
      try {
        await ensureGamesLoaded();
        window.LulusAjaSchoolGames.mount(state.activeGameId, $('gmStage'), {
          onComplete: async (res) => {
            try { await api('/api/school/game-result', 'POST', res); await refreshDashboard(); } catch (_) {}
          },
          onClose: () => { state.activeGameId = ''; renderGames(); },
        });
      } catch (err) {
        $('gmStage').textContent = err.message;
      }
      return;
    }

    view.innerHTML = `
      <section class="sch-card p-5 md:p-6">
        <h1 class="text-xl font-extrabold m-0">Mini-Game Edukatif (10 Permainan)</h1>
        <p class="text-sm m-0 mt-1 mb-4" style="color:var(--muted)">Belajar sambil bermain dengan sentuhan, klik, maupun keyboard!</p>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          ${games.map((g, i) => `
            <button type="button" class="sch-level-card" data-play-gm="${esc(g.id)}">
              <span class="sch-badge" style="background:var(--em-soft);color:var(--em)">Gim #${i + 1} · Kelas ${g.minGrade}–${g.maxGrade}</span>
              <strong class="text-base">${esc(g.title)}</strong>
              <span class="text-xs" style="color:var(--muted)">${esc(g.desc)}</span>
            </button>`).join('')}
        </div>
      </section>`;
    view.querySelectorAll('[data-play-gm]').forEach((b) => {
      b.onclick = () => { state.activeGameId = b.dataset.playGm; renderGames(); };
    });
  }

  async function downloadSchoolPdf(period = 'semua', bw = false, btn = null) {
    const orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Menyiapkan PDF…'; }
    try {
      const headers = { 'X-School-Client': getClientId() };
      const fb = window.LulusAjaFirebase;
      if (fb && fb.getUser && fb.getUser() && fb.getIdToken) {
        const tok = await fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
      const qs = new URLSearchParams({ period, bw: bw ? '1' : '0' });
      const res = await fetch('/api/reports/school-pdf?' + qs.toString(), { headers });
      if (!res.ok) throw new Error('Gagal membuat PDF Rapor Belajar.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Rapor_Belajar_LulusAja_${period}${bw ? '_BW' : ''}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      showAlert('Rapor Belajar LulusAja (PDF A4) berhasil diunduh!');
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  }

  function renderResults() {
    const view = $('schView');
    const d = state.dashboard || {};
    const mastery = d.topicMastery || [];
    const attempts = d.recentAttempts || [];

    view.innerHTML = `
      <section class="sch-card p-5 md:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 class="text-xl font-extrabold m-0">Rapor Belajar LulusAja</h1>
            <p class="text-xs m-0 mt-1" style="color:var(--muted)">Dokumen perkembangan belajar mandiri — bukan transkrip nilai resmi sekolah.</p>
          </div>
          <div class="flex flex-wrap gap-2 no-print">
            <button type="button" class="sch-btn sch-btn-primary text-xs" id="pdfAllBtn">Unduh PDF</button>
            <button type="button" class="sch-btn text-xs" id="pdfWeekBtn">Rapor Mingguan</button>
            <button type="button" class="sch-btn text-xs" id="pdfMonthBtn">Rapor Bulanan</button>
            <button type="button" class="sch-btn text-xs" id="pdfBwBtn">PDF Hitam Putih</button>
            <button type="button" class="sch-btn text-xs" id="printBtn">Cetak A4</button>
          </div>
        </div>

        <h2 class="text-sm font-extrabold uppercase tracking-wider m-0 mb-2" style="color:var(--em)">Penguasaan per Mata Pelajaran</h2>
        ${mastery.length ? `<div class="grid gap-2.5 mb-5">${mastery.map((m) => `
          <div class="p-3 rounded-xl border" style="border-color:var(--line)">
            <div class="flex justify-between text-sm font-bold mb-1"><span>${esc(m.subject)}</span><span>${m.pct}% (${m.correct}/${m.total}) · ${esc(m.status)}</span></div>
            <div class="sch-bar-bg"><div class="sch-bar-fill" style="width:${m.pct}%"></div></div>
          </div>`).join('')}</div>` : '<p class="text-sm mb-5" style="color:var(--muted)">Belum ada data latihan. Yuk kerjakan satu sesi untuk melihat grafikmu!</p>'}

        <h2 class="text-sm font-extrabold uppercase tracking-wider m-0 mb-2" style="color:var(--em)">Riwayat Latihan Terbaru</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-sm border-collapse">
            <thead><tr class="border-b text-left text-xs uppercase" style="border-color:var(--line);color:var(--muted)"><th class="py-2 pr-3">Tanggal</th><th class="py-2 pr-3">Mata Pelajaran</th><th class="py-2 pr-3">Soal</th><th class="py-2">Capaian</th></tr></thead>
            <tbody>
              ${attempts.length ? attempts.map((a) => `<tr class="border-b" style="border-color:var(--line)"><td class="py-2 pr-3">${esc(a.dayKey)}</td><td class="py-2 pr-3 font-bold">${esc(a.subject)}</td><td class="py-2 pr-3">${a.answeredCount}</td><td class="py-2 font-extrabold" style="color:var(--em)">${a.percentage}%</td></tr>`).join('') : '<tr><td colspan="4" class="py-3" style="color:var(--muted)">Belum ada riwayat sesi.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>`;

    $('pdfAllBtn').onclick = (e) => downloadSchoolPdf('semua', false, e.target);
    $('pdfWeekBtn').onclick = (e) => downloadSchoolPdf('mingguan', false, e.target);
    $('pdfMonthBtn').onclick = (e) => downloadSchoolPdf('bulanan', false, e.target);
    $('pdfBwBtn').onclick = (e) => downloadSchoolPdf('semua', true, e.target);
    $('printBtn').onclick = () => window.print();
  }

  async function renderAccount() {
    const view = $('schView');
    const p = (state.dashboard && state.dashboard.preferences) || {};
    const isSignedIn = Boolean(state.authUser);

    let guardianHtml = '<p class="text-xs m-0" style="color:var(--muted)">Masuk dengan akun LulusAja untuk membuat atau menukarkan kode tautan orang tua/wali yang aman (tidak pernah memakai nama atau email saja).</p>';
    let teacherHtml = '<p class="text-xs m-0" style="color:var(--muted)">Masuk untuk bergabung ke kelas dengan kode undangan guru.</p>';

    if (isSignedIn) {
      guardianHtml = `
        <div class="grid sm:grid-cols-2 gap-3 mt-2">
          <div class="p-3 rounded-xl border" style="border-color:var(--line)">
            <strong class="text-sm block mb-1">Untuk Siswa: Buat Kode Orang Tua</strong>
            <p class="text-xs m-0 mb-2" style="color:var(--muted)">Kode berlaku 24 jam dan hanya dapat dipakai 1 kali.</p>
            <button type="button" class="sch-btn sch-btn-primary text-xs" id="accGenGuardian">Buat Kode Tautan</button>
            <div id="accGuardianOut" class="mt-2 text-sm font-extrabold"></div>
          </div>
          <div class="p-3 rounded-xl border" style="border-color:var(--line)">
            <strong class="text-sm block mb-1">Untuk Orang Tua/Wali: Tautkan Siswa</strong>
            <input id="accRedeemCode" class="sch-input mb-2" placeholder="Masukkan kode ORTU-XXXXXX">
            <button type="button" class="sch-btn text-xs" id="accRedeemBtn">Hubungkan Akun</button>
            <div id="accLinkedList" class="mt-2 text-xs"></div>
          </div>
        </div>`;

      teacherHtml = `
        <div class="grid gap-3 mt-2">
          <div class="flex flex-wrap gap-2 items-center">
            <input id="accJoinCode" class="sch-input max-w-xs" placeholder="Kode kelas dari guru (KLS-XXXXXX)">
            <button type="button" class="sch-btn sch-btn-primary text-xs" id="accJoinBtn">Ajukan Gabung Kelas</button>
          </div>
          <div id="accTeacherArea" class="text-xs" style="color:var(--muted)">Memeriksa status guru terverifikasi…</div>
        </div>`;
    }

    view.innerHTML = `
      <div class="grid gap-4">
        <section class="sch-card p-5">
          <h1 class="text-xl font-extrabold m-0 mb-1">Pengaturan Sekolah &amp; Akun</h1>
          <p class="text-xs m-0 mb-3" style="color:var(--muted)">Kamu dapat mengubah jenjang atau kelas kapan saja tanpa menghapus riwayat belajarmu.</p>
          <div class="flex flex-wrap gap-2 items-center">
            <span class="sch-badge" style="background:var(--em-soft);color:var(--em)">Aktif: ${esc((p.level || '—').toUpperCase())} Kelas ${esc(p.grade || '—')}</span>
            <button type="button" class="sch-btn text-xs" id="accChangeGrade">Ubah Jenjang / Kelas</button>
            ${!isSignedIn ? '<a href="/?auth=login" class="sch-btn sch-btn-primary text-xs no-underline">Masuk / Daftar Akun</a>' : ''}
          </div>
        </section>

        <section class="sch-card p-5">
          <h2 class="text-base font-extrabold m-0 mb-1">Kelas &amp; Guru</h2>
          ${teacherHtml}
        </section>

        <section class="sch-card p-5">
          <h2 class="text-base font-extrabold m-0 mb-1">Laporan Orang Tua / Wali (Tautan Terverifikasi)</h2>
          ${guardianHtml}
        </section>
      </div>`;

    $('accChangeGrade').onclick = () => {
      state.obDraft = { level: p.level || '', grade: p.grade || null, major: p.major || '', includeMadrasah: Boolean(p.includeMadrasah), displayName: p.displayName || '' };
      renderOnboarding();
    };

    if (isSignedIn) {
      $('accJoinBtn').onclick = async () => {
        try {
          const r = await api('/api/school/classroom/join', 'POST', { inviteCode: $('accJoinCode').value });
          showAlert(r.message || 'Permintaan terkirim.');
        } catch (err) { showAlert(err.message, 'error'); }
      };
      $('accGenGuardian').onclick = async () => {
        try {
          const r = await api('/api/school/guardian-code', 'POST', {});
          $('accGuardianOut').textContent = `Kode: ${r.code}`;
        } catch (err) { showAlert(err.message, 'error'); }
      };
      $('accRedeemBtn').onclick = async () => {
        try {
          const r = await api('/api/guardian/link', 'POST', { code: $('accRedeemCode').value });
          showAlert(`Berhasil terhubung dengan akun belajar ${r.studentName}.`);
          loadGuardianStudents();
        } catch (err) { showAlert(err.message, 'error'); }
      };
      loadGuardianStudents();
      loadTeacherPanel();
    }
  }

  async function loadGuardianStudents() {
    const el = $('accLinkedList');
    if (!el) return;
    try {
      const r = await api('/api/guardian/students');
      if (!(r.students || []).length) { el.textContent = 'Belum ada akun siswa yang ditautkan.'; return; }
      el.innerHTML = r.students.map((s) => `<div class="p-2 rounded-lg mt-1" style="background:var(--surface)"><strong>${esc(s.studentName)}</strong> · ${esc((s.level || '').toUpperCase())} Kelas ${esc(s.grade || '—')} · Rata-rata ${s.summary.avgPct}% (${s.summary.totalAttempts} sesi)</div>`).join('');
    } catch (_) {
      el.textContent = '';
    }
  }

  async function loadTeacherPanel() {
    const el = $('accTeacherArea');
    if (!el) return;
    try {
      const r = await api('/api/teacher/classrooms');
      if (!r.authorized) {
        el.textContent = 'Akses ruang guru hanya diberikan kepada akun guru yang diverifikasi oleh Super Admin.';
        return;
      }
      el.innerHTML = `
        <div class="p-3 rounded-xl border mt-2" style="border-color:var(--em);background:var(--em-soft)">
          <strong class="text-sm">Ruang Guru Terverifikasi (${(r.classrooms || []).length} Kelas)</strong>
          <div class="flex flex-wrap gap-2 mt-2">
            <input id="tRoomName" class="sch-input max-w-xs" placeholder="Nama kelas baru (mis. 5A SDN 1)">
            <select id="tRoomLv" class="sch-input max-w-[120px]"><option value="sd">SD/MI</option><option value="smp">SMP/MTs</option><option value="sma">SMA/MA</option><option value="smk">SMK</option></select>
            <input id="tRoomGr" type="number" min="1" max="13" value="5" class="sch-input max-w-[80px]">
            <button type="button" class="sch-btn sch-btn-primary text-xs" id="tCreateBtn">Buat Kelas</button>
          </div>
          <div class="grid gap-2 mt-3">
            ${(r.classrooms || []).map((c) => `<div class="p-3 rounded-xl bg-white border" style="border-color:var(--line)"><strong>${esc(c.name)}</strong> · Kode: <code>${esc(c.inviteCode)}</code> · ${(c.members || []).length} anggota</div>`).join('')}
          </div>
        </div>`;
      $('tCreateBtn').onclick = async () => {
        try {
          await api('/api/teacher/classrooms', 'POST', { name: $('tRoomName').value, level: $('tRoomLv').value, grade: Number($('tRoomGr').value) });
          loadTeacherPanel();
        } catch (err) { showAlert(err.message, 'error'); }
      };
    } catch (_) {
      el.textContent = 'Akses ruang guru memerlukan otorisasi Super Admin.';
    }
  }

  async function refreshDashboard() {
    const data = await api('/api/school/dashboard');
    state.dashboard = data;
    if (data.preferences && data.preferences.level) {
      applyAgeTheme(data.preferences.level);
    }
  }

  function render() {
    updateNavActive();
    if (state.tab === 'home') renderHome();
    else if (state.tab === 'learn') renderLearn();
    else if (state.tab === 'practice') renderPractice();
    else if (state.tab === 'games') renderGames();
    else if (state.tab === 'results') renderResults();
    else if (state.tab === 'account') renderAccount();
  }

  function bindChrome() {
    document.querySelectorAll('[data-sch-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        showAlert('');
        state.tab = b.dataset.schTab;
        if (state.tab !== 'games') state.activeGameId = '';
        render();
      });
    });
    $('schThemeBtn').onclick = () => {
      const dark = document.body.classList.toggle('dark');
      $('schLogo').src = dark ? '/assets/logos/lulusaja-logo-dark.svg' : '/assets/logos/lulusaja-logo.svg';
    };
    $('schTextBtn').onclick = () => {
      document.body.classList.toggle('text-lg-mode');
    };
  }

  async function init() {
    bindChrome();
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) {
      try { await fb.ready; } catch (_) {}
      state.authUser = fb.getUser ? fb.getUser() : null;
    }
    try {
      const tax = await api('/api/school/taxonomy');
      state.taxonomy = tax.taxonomy;
      await refreshDashboard();
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab');
      if (['home', 'learn', 'practice', 'games', 'results', 'account'].includes(t)) state.tab = t;
      render();
    } catch (err) {
      $('schView').innerHTML = `<div class="sch-card p-6 text-sm" style="color:#9a3412">Gagal memuat LulusAja Sekolah: ${esc(err.message)}</div>`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
