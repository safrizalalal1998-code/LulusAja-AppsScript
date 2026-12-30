// LulusAja CAT 3.0 — Enhanced Guest Practice Layer (CAT 01–03)
// Enhances LatihanGratis.html at runtime WITHOUT altering the checksummed legacy file on disk.
// Fixes all observed guest practice UX gaps:
//   - Compact 17–24px header (replaces oversized 54px legacy title & excessive vertical gap)
//   - Free selection & changing without instant lock / reveal / auto-advance
//   - Hapus Jawaban + 5s Batalkan undo toast (keeps flag untouched)
//   - Ragu-ragu flag independent of answer state
//   - Numbered question navigation grid + filter pills + Sebelumnya / Berikutnya / Lewati
//   - Explicit Periksa Jawaban with expandable pembahasan & weighted TKP accuracy
//   - Local persistence (IndexedDB / localStorage) surviving refresh + resume prompt
//   - Preserves complete 6-button guest result screen & /api/reports/guest-pdf
(function () {
  'use strict';

  const VALID_PROGRAMS = ['cpns', 'pppk', 'school'];
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];
  const store = () => window.LulusAjaCatStorage;
  const ui = () => window.LulusAjaCatUI;

  let startedAtMs = Date.now();
  let lastResultKey = '';
  let catSession = null; // active CAT 3.0 guest session state
  let renderingSelf = false;
  let lockMgr = null;
  let multiTabWarn = false;
  let paletteFilter = 'all';
  let saveState = 'saved'; // saved | saving | offline | error

  function normalizeProgram(val) {
    const p = String(val || '').trim().toLowerCase();
    return VALID_PROGRAMS.includes(p) ? p : '';
  }

  function rememberProgram(prog) {
    if (!prog) return;
    try {
      localStorage.setItem('la_prog', prog);
      sessionStorage.setItem('la_preselect_program', prog);
    } catch (_) {}
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('program') !== prog) {
        url.searchParams.set('program', prog);
        window.history.replaceState(null, '', url.toString());
      }
    } catch (_) {}
  }

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function guestStorageKey(prog) {
    if (store()) return store().buildKey('guest_anon', prog, `gratis_${prog}`);
    return `guest_anon:${prog}:gratis_${prog}`;
  }

  async function persistGuestState() {
    if (!catSession || !store()) return;
    saveState = navigator.onLine ? 'saving' : 'offline';
    const key = guestStorageKey(catSession.program);
    const ok = await store().saveLocal(key, {
      sessionId: `gratis_${catSession.program}`,
      ownerScope: 'guest_anon',
      program: catSession.program,
      type: 'practice',
      mode: 'gratis',
      title: catSession.title,
      questionIds: catSession.order.map((i) => `q_${i}`),
      order: catSession.order,
      answers: catSession.answers,
      clearedIds: catSession.clearedIds,
      flaggedIds: catSession.flaggedIds,
      currentIndex: catSession.currentIndex,
      startedAt: catSession.startedAt,
      revision: catSession.revision,
      completed: Boolean(catSession.completed),
      retry: Boolean(catSession.retry),
      originalScore: catSession.originalScore,
      firstChecked: catSession.firstChecked,
    });
    if (ok) saveState = navigator.onLine ? 'saved' : 'offline';
    else saveState = 'error';
    updateSavePillDom();
  }

  function updateSavePillDom() {
    const slot = document.getElementById('catGuestSaveSlot');
    if (slot && ui()) {
      const label = saveState === 'saved' ? 'Tersimpan di perangkat' : '';
      slot.innerHTML = ui().renderSavePill(saveState, label);
    }
  }

  function injectStyles() {
    if (document.getElementById('laGratisEnhanceStyle')) return;
    const style = document.createElement('style');
    style.id = 'laGratisEnhanceStyle';
    style.textContent = `
      .la-guest-badge { display:inline-flex; align-items:center; gap:6px; background:#fff8e6; color:#7a5400; border:1px solid #d4a843; border-radius:999px; padding:5px 12px; font-size:12px; font-weight:700; margin-bottom:14px; }
      .la-guest-actions { display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:10px; margin:18px 0 12px; }
      .la-guest-btn { display:inline-flex; align-items:center; justify-content:center; gap:7px; min-height:46px; padding:10px 14px; border-radius:12px; font:700 14px/1.25 'Plus Jakarta Sans',system-ui,sans-serif; cursor:pointer; text-decoration:none; border:1.5px solid #cbd7e0; background:#ffffff; color:#102942; text-align:center; transition:border-color .15s, background .15s, transform .1s; box-sizing:border-box; }
      .la-guest-btn:hover:not(:disabled) { border-color:#087f63; background:#f2fbf7; }
      .la-guest-btn:focus-visible { outline:2px solid #087f63; outline-offset:2px; }
      .la-guest-btn:disabled { opacity:.55; cursor:not-allowed; }
      .la-guest-btn-primary { background:#087f63; border-color:#087f63; color:#ffffff; }
      .la-guest-btn-primary:hover:not(:disabled) { background:#066951; border-color:#066951; }
      .la-guest-btn-navy { background:#102942; border-color:#102942; color:#ffffff; }
      .la-guest-btn-navy:hover:not(:disabled) { background:#183a5c; border-color:#183a5c; }
      .la-guest-btn-gold { background:#fff8e6; border-color:#d4a843; color:#7a5400; }
      .la-guest-btn-gold:hover:not(:disabled) { background:#fdf0cb; }
      .la-guest-print-opt { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px; font-size:13px; color:#4f6477; }
      .la-guest-print-opt label { display:inline-flex; align-items:center; gap:7px; font-weight:600; cursor:pointer; color:#102942; }
      .la-guest-status { padding:10px 14px; border-radius:10px; font-size:13px; font-weight:600; margin:10px 0 0; border:1px solid #a7f3d0; background:#ecfdf3; color:#065f46; }
      .la-guest-status.is-error { border-color:#fecdca; background:#fef3f2; color:#b42318; }
      .la-guest-review { margin-top:18px; border-top:1px solid #d7e2e8; padding-top:18px; display:grid; gap:14px; }
      .la-guest-rev-item { border:1px solid #d7e2e8; border-radius:14px; padding:16px; background:#f8fafc; break-inside:avoid; page-break-inside:avoid; }
      .la-guest-rev-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px; }
      .la-guest-rev-tag { display:inline-block; padding:3px 10px; border-radius:999px; font-size:11.5px; font-weight:700; }
      .la-guest-rev-tag.ok { background:#e4f9ef; color:#066951; }
      .la-guest-rev-tag.fix { background:#fff4df; color:#8a5600; }
      .la-guest-rev-opts { list-style:none; padding:0; margin:10px 0; display:grid; gap:6px; }
      .la-guest-rev-opts li { padding:8px 10px; border-radius:10px; border:1px solid #dce6ec; background:#fff; font-size:13.5px; line-height:1.45; }
      .la-guest-rev-opts li.is-best { background:#e8f8f0; border-color:#087f63; }
      .la-guest-rev-opts li.is-pick-bad { background:#fff4df; border-color:#c8802f; }
      .la-guest-rev-meta { font-size:13px; color:#334155; line-height:1.5; margin:6px 0 0; }
      .la-print-hdr { display:none; }
      .la-guest-secondary { display:flex; flex-wrap:wrap; gap:10px; justify-content:center; margin-top:14px; }
      .la-back-home-nav { display:inline-flex; align-items:center; gap:5px; font-size:13px; font-weight:700; color:#102942; text-decoration:none; margin-right:10px; }
      .la-back-home-nav:hover { color:#087f63; text-decoration:underline; }
      .cat-guest-side { background: var(--cat-surface,#fff); border: 1px solid var(--cat-line,#e2e8f0); border-radius: 16px; padding: 14px; display: grid; gap: 10px; box-shadow: var(--cat-shadow); }
      .cat-guest-hdr { background: var(--cat-surface,#fff); border: 1px solid var(--cat-line,#e2e8f0); border-radius: 14px; padding: 10px 14px; display: grid; gap: 8px; }
      .cat-guest-dialog { border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; max-width: 420px; width: calc(100% - 28px); background: #fff; color: #0f172a; box-shadow: 0 24px 60px rgba(11,31,51,.25); }
      .cat-guest-dialog::backdrop { background: rgba(11,31,51,.55); }
      @media (max-width:520px) {
        .la-guest-actions { grid-template-columns:1fr; }
      }
      @page { size: A4 portrait; margin: 14mm; }
      @media print {
        .hubnav, .fine, .la-guest-actions, .la-guest-print-opt, .la-guest-status, .la-guest-secondary, .hubnote, #programHub .trialPaper > .actions, .cat-mobile-bar, .cat-guest-side, .cat-guest-hdr { display:none !important; }
        body, #programHub { background:#fff !important; color:#111 !important; padding:0 !important; }
        .wrap { max-width:none !important; width:100% !important; padding:0 !important; }
        .trialPaper { border:1px solid #cbd5e1 !important; box-shadow:none !important; padding:12px !important; }
        .la-print-hdr { display:flex !important; align-items:center; justify-content:space-between; border-bottom:2px solid #102942; padding-bottom:8px; margin-bottom:14px; font-size:10pt; }
        .la-guest-review { display:grid !important; }
        body.la-print-bw, body.la-print-bw * { color:#111 !important; background:#fff !important; border-color:#555 !important; filter:grayscale(100%); -webkit-print-color-adjust:exact; print-color-adjust:exact; }
        .trialScore { background:#f1f5f9 !important; color:#111 !important; border:1.5px solid #111 !important; }
        .trialScore h2, .trialScore b, .trialScore span { color:#111 !important; }
        .laDonut { background:#fff !important; border:2px solid #111 !important; }
        .laDonut b { background:#fff !important; color:#111 !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function addBackHomeLink() {
    const nav = document.querySelector('.hubnav');
    if (!nav || nav.querySelector('.la-back-home-nav')) return;
    const pill = nav.querySelector('.pill');
    const back = document.createElement('a');
    back.href = '/';
    back.className = 'la-back-home-nav';
    back.textContent = '← Beranda';
    if (pill) {
      const right = document.createElement('div');
      right.style.display = 'flex';
      right.style.alignItems = 'center';
      right.style.gap = '6px';
      pill.parentNode.insertBefore(right, pill);
      right.appendChild(back);
      right.appendChild(pill);
    }
  }

  function bindTabLock(prog) {
    if (lockMgr) lockMgr.destroy();
    if (!store()) return;
    lockMgr = store().createLockManager(`gratis_${prog}`, () => {
      multiTabWarn = true;
      if (catSession && !catSession.completed) renderGuestRunner();
    });
  }

  function createFreshSession(prog, opts = {}) {
    if (typeof sampler === 'undefined' || !sampler[prog]) return null;
    const s = sampler[prog];
    const order = Array.isArray(opts.order) && opts.order.length ? opts.order.slice() : s.questions.map((_, i) => i);
    startedAtMs = Date.now();
    return {
      program: prog,
      title: `Latihan ${s.label}`,
      order,
      answers: {}, // { [qIndex]: optionIndex }
      clearedIds: [],
      flaggedIds: [], // ['q_0', ...]
      currentIndex: 0,
      checkedMap: {}, // { [qIndex]: true } (active feedback visible)
      firstChecked: {}, // { [qIndex]: { selectedIndex, isBest, score, maxScore } } (immutable!)
      retryMode: {}, // { [qIndex]: true } when user clicks Coba Lagi
      startedAt: new Date(startedAtMs).toISOString(),
      revision: 1,
      completed: false,
      retry: Boolean(opts.retry),
      originalScore: Number.isInteger(opts.originalScore) ? opts.originalScore : null,
    };
  }

  function startCatGuestSession(prog, opts = {}) {
    const ses = createFreshSession(prog, opts);
    if (!ses) return;
    catSession = ses;
    paletteFilter = 'all';
    document.body.classList.add('la-guest-cat3');
    if (ui()) ui().applyProgramAccent(prog);
    rememberProgram(prog);
    bindTabLock(prog);
    persistGuestState();
    renderGuestRunner();
  }

  function restoreCatGuestSession(prog, saved) {
    if (typeof sampler === 'undefined' || !sampler[prog]) return false;
    const s = sampler[prog];
    const order = Array.isArray(saved.order) && saved.order.length ? saved.order.slice() : s.questions.map((_, i) => i);
    const cur = Math.max(0, Math.min(order.length - 1, Number(saved.currentIndex) || 0));
    catSession = {
      program: prog,
      title: saved.title || `Latihan ${s.label}`,
      order,
      answers: saved.answers && typeof saved.answers === 'object' ? { ...saved.answers } : {},
      clearedIds: Array.isArray(saved.clearedIds) ? saved.clearedIds.slice() : [],
      flaggedIds: Array.isArray(saved.flaggedIds) ? saved.flaggedIds.slice() : [],
      currentIndex: cur,
      checkedMap: {},
      firstChecked: saved.firstChecked && typeof saved.firstChecked === 'object' ? { ...saved.firstChecked } : {},
      retryMode: {},
      startedAt: saved.startedAt || new Date().toISOString(),
      revision: Math.max(1, Number(saved.revision) || 1),
      completed: false,
      retry: Boolean(saved.retry),
      originalScore: Number.isInteger(saved.originalScore) ? saved.originalScore : null,
    };
    startedAtMs = Date.parse(catSession.startedAt) || Date.now();
    paletteFilter = 'all';
    document.body.classList.add('la-guest-cat3');
    if (ui()) ui().applyProgramAccent(prog);
    rememberProgram(prog);
    bindTabLock(prog);
    renderGuestRunner();
    return true;
  }

  function syncLegacyDemoObject() {
    if (!catSession) return;
    if (typeof demo !== 'undefined') {
      const answersArr = [];
      const s = sampler[catSession.program];
      for (let i = 0; i < s.questions.length; i++) {
        const fc = catSession.firstChecked[i];
        const raw = fc && Number.isInteger(fc.selectedIndex) ? fc.selectedIndex : catSession.answers[i];
        if (Number.isInteger(raw)) answersArr[i] = raw;
      }
      const bad = s.questions
        .map((q, i) => (answersArr[i] === q[4] ? -1 : i))
        .filter((i) => i >= 0);
      window.demo = {
        key: catSession.program,
        order: catSession.order.slice(),
        step: catSession.currentIndex,
        answers: answersArr,
        bad,
        retry: Boolean(catSession.retry),
        original: Number.isInteger(catSession.originalScore) ? catSession.originalScore : (3 - bad.length),
      };
    }
  }

  function getAnsweredCount() {
    if (!catSession) return 0;
    return catSession.order.filter((qi) => Number.isInteger(catSession.answers[qi])).length;
  }

  function confirmRestartModal(onConfirm) {
    let dlg = document.getElementById('catGuestConfirmDlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'catGuestConfirmDlg';
      dlg.className = 'cat-guest-dialog';
      dlg.innerHTML =
        `<h2 style="margin:0 0 8px;font-size:17px;font-weight:800">Mulai ulang latihan dari awal?</h2>` +
        `<p style="margin:0 0 16px;font-size:13.5px;color:#475569;line-height:1.5">Jawaban sementara pada sesi ini akan direset dan tidak dapat dikembalikan.</p>` +
        `<div style="display:flex;justify-content:flex-end;gap:8px">` +
        `<button type="button" class="cat-btn cat-btn-sm" id="catConfirmCancel">Batal</button>` +
        `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="catConfirmOk">Ya, Mulai Ulang</button></div>`;
      document.body.appendChild(dlg);
    }
    const cancel = dlg.querySelector('#catConfirmCancel');
    const ok = dlg.querySelector('#catConfirmOk');
    const newCancel = cancel.cloneNode(true);
    const newOk = ok.cloneNode(true);
    cancel.replaceWith(newCancel);
    ok.replaceWith(newOk);
    newCancel.addEventListener('click', () => dlg.close());
    newOk.addEventListener('click', () => { dlg.close(); onConfirm(); });
    if (!dlg.open) dlg.showModal();
  }

  function renderGuestRunner() {
    const panel = document.getElementById('programPanel');
    if (!panel || !catSession || typeof sampler === 'undefined' || !sampler[catSession.program]) return;
    const u = ui();
    const s = sampler[catSession.program];
    const total = catSession.order.length;
    const curStep = Math.max(0, Math.min(total - 1, catSession.currentIndex));
    catSession.currentIndex = curStep;
    const qIdx = catSession.order[curStep];
    const q = s.questions[qIdx];
    const category = q[0];
    const stem = q[1];
    const prompt = q[2];
    const options = q[3] || [];
    const bestIdx = q[4];
    const whys = q[5] || [];
    const reasoning = q[6] || '';
    const tip = q[7] || '';
    const weights = Array.isArray(q[8]) ? q[8] : null;
    const isWeighted = Boolean(weights && weights.length === options.length);

    const picked = Number.isInteger(catSession.answers[qIdx]) ? catSession.answers[qIdx] : null;
    const isChecked = Boolean(catSession.checkedMap[qIdx]) && picked !== null;
    const isFlagged = catSession.flaggedIds.includes(`q_${qIdx}`);
    const answeredCount = getAnsweredCount();
    const answeredPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;
    const positionPct = total > 0 ? Math.round(((curStep + 1) / total) * 100) : 0;

    const pal = u.renderPaletteHtml({
      items: catSession.order.map((qi) => ({ qi, category: s.questions[qi][0] })),
      currentIndex: curStep,
      filter: paletteFilter,
      groupByCategory: false,
      program: catSession.program,
      isAnswered: (it) => Number.isInteger(catSession.answers[it.qi]),
      isFlagged: (it) => catSession.flaggedIds.includes(`q_${it.qi}`),
      getEvalState: (it) => {
        if (!catSession.checkedMap[it.qi] || !Number.isInteger(catSession.answers[it.qi])) return null;
        return catSession.answers[it.qi] === s.questions[it.qi][4] ? 'correct' : 'wrong';
      },
      jumpAttr: 'data-g-jump',
      filterAttr: 'data-g-filter',
      compactLegend: true,
    });

    const optsHtml = options
      .map((opt, oi) => {
        const cls = ['cat-opt'];
        let extra = '';
        if (isChecked) {
          if (oi === bestIdx) cls.push('is-correct');
          else if (oi === picked && isWeighted) cls.push('is-partial');
          else if (oi === picked) cls.push('is-wrong');
          if (isWeighted && Number.isFinite(weights[oi])) {
            extra = `<span class="cat-opt-weight">Skor ${weights[oi]}/5</span>`;
          }
        } else if (oi === picked) {
          cls.push('is-selected');
        }
        return (
          `<button type="button" class="${cls.join(' ')}" role="radio" aria-checked="${oi === picked ? 'true' : 'false'}" data-g-opt="${oi}" ${isChecked ? 'disabled' : ''}>` +
          `<span class="cat-opt-radio" aria-hidden="true">${LETTERS[oi] || oi + 1}</span>` +
          `<span class="cat-opt-text">${escHtml(opt)}</span>${extra}</button>`
        );
      })
      .join('');

    let feedbackHtml = '';
    if (isChecked) {
      const isBest = picked === bestIdx;
      const pickedScore = isWeighted && Number.isFinite(weights[picked]) ? weights[picked] : (isBest ? 1 : 0);
      const maxScore = isWeighted ? Math.max(...weights.filter(Number.isFinite)) : 1;
      const tone = isBest ? 'is-ok' : isWeighted && pickedScore >= maxScore - 1 ? 'is-partial' : 'is-wrong';
      const headText = isBest
        ? 'Hebat! Jawabanmu benar.'
        : isWeighted
          ? `Pilihanmu memperoleh skor ${pickedScore}/${maxScore}. Yuk, lihat opsi terbaiknya.`
          : 'Jawabanmu belum tepat. Yuk, pelajari caranya.';

      const whyRows = options
        .map((opt, oi) => {
          const w = whys[oi] || '';
          if (!w) return '';
          return `<div style="margin-bottom:6px"><strong>${LETTERS[oi]}.</strong> ${oi === bestIdx ? '<span style="color:#047857;font-weight:700">[Terbaik]</span> ' : ''}${escHtml(w)}</div>`;
        })
        .filter(Boolean)
        .join('');

      const sections = [];
      if (reasoning) {
        sections.push(
          `<details class="cat-exp-details" open><summary>Pembahasan lengkap</summary>` +
          `<div class="cat-exp-body">${escHtml(reasoning)}</div></details>`
        );
      }
      if (whyRows) {
        sections.push(
          `<details class="cat-exp-details"><summary>Alasan pilihan lainnya</summary>` +
          `<div class="cat-exp-body">${whyRows}</div></details>`
        );
      }
      if (tip) {
        sections.push(
          `<details class="cat-exp-details"><summary>Cara cepat &amp; pengingat</summary>` +
          `<div class="cat-exp-body">${escHtml(tip)}</div></details>`
        );
      }

      const firstRec = catSession.firstChecked[qIdx];
      const retryNote = catSession.retryMode[qIdx] && firstRec
        ? `<span class="cat-badge">Mencoba ulang — skor awal tetap tercatat</span>`
        : '';

      feedbackHtml =
        `<div class="cat-feedback ${tone}" role="region" aria-label="Umpan balik jawaban">` +
        `<div class="cat-feedback-head"><h3 class="cat-feedback-title">${escHtml(headText)}</h3>${retryNote}</div>` +
        `<div class="cat-exp-list">${sections.join('')}</div>` +
        `<div class="cat-ctrl-group" style="padding-top:4px">` +
        `<button type="button" class="cat-btn cat-btn-sm" id="gRetryBtn">Coba Lagi</button>` +
        (curStep < total - 1
          ? `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="gFeedbackNext">Soal Berikutnya →</button>`
          : `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="gFinishBtn">Lihat Hasil Latihan →</button>`) +
        `</div></div>`;
    }

    const tabBanner = multiTabWarn
      ? `<div class="cat-tab-warn" role="alert">` +
        `<span>Sesi ini juga terbuka di tab lain. Hindari mengisi di dua tab bersamaan agar jawaban tidak tertimpa.</span>` +
        `<button type="button" class="cat-btn cat-btn-sm" id="gTakeoverTab">Gunakan Tab Ini</button></div>`
      : '';

    renderingSelf = true;
    panel.innerHTML =
      `<div class="cat-guest-wrap">` +
      `<div class="cat-guest-hdr">` +
      `<div class="cat-focus-row">` +
      `<div class="cat-focus-left">` +
      `<h1 class="cat-focus-title">${escHtml(catSession.title)}${catSession.retry ? ' · Ulang Salah' : ''}</h1>` +
      `<span class="cat-badge cat-badge-accent">Soal ${curStep + 1} dari ${total}</span>` +
      `</div>` +
      `<div class="cat-focus-right">` +
      `<span id="catGuestSaveSlot">${u.renderSavePill(saveState, saveState === 'saved' ? 'Tersimpan di perangkat' : '')}</span>` +
      `<button type="button" class="cat-btn cat-btn-sm" id="gExitBtn">Simpan &amp; Keluar</button>` +
      `</div></div>` +
      `<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--cat-muted);font-weight:600">` +
      `<span>Posisi: Soal ${curStep + 1}/${total}</span><span>Terjawab: ${answeredCount}/${total} (${answeredPct}%)</span></div>` +
      `<div class="cat-progress-track" role="progressbar" aria-valuenow="${answeredPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progres soal terjawab">` +
      `<div class="cat-progress-position" style="width:${positionPct}%"></div>` +
      `<div class="cat-progress-answered" style="width:${answeredPct}%"></div></div>` +
      `</div>` +
      tabBanner +
      `<div class="cat-guest-layout">` +
      `<article class="cat-q-card" aria-label="Soal ${curStep + 1}">` +
      `<div class="cat-q-meta">` +
      `<div class="cat-q-badges"><span class="cat-badge cat-badge-navy">${escHtml(category)}</span>` +
      `<span class="cat-badge">Soal ${curStep + 1} dari ${total}</span>` +
      (isWeighted ? `<span class="cat-badge cat-badge-accent">Skala Berbobot</span>` : '') +
      `</div>` +
      `<button type="button" class="cat-btn cat-btn-sm cat-btn-flag ${isFlagged ? 'is-active' : ''}" id="gFlagBtn" aria-pressed="${isFlagged ? 'true' : 'false'}">${isFlagged ? u.SVG.flagFill : u.SVG.flag}<span>${isFlagged ? 'Ditandai Ragu-ragu' : 'Ragu-ragu'}</span></button>` +
      `</div>` +
      (stem ? `<p class="cat-q-stem">${escHtml(stem)}</p>` : '') +
      `<p class="cat-q-prompt">${escHtml(prompt)}</p>` +
      `<div class="cat-options" role="radiogroup" aria-label="Pilihan jawaban">${optsHtml}</div>` +
      `<div class="cat-ctrl-row">` +
      `<div class="cat-ctrl-group">` +
      `<button type="button" class="cat-btn cat-btn-sm" id="gPrevBtn" ${curStep === 0 ? 'disabled' : ''}>${u.SVG.chevronLeft}<span>Sebelumnya</span></button>` +
      `<button type="button" class="cat-btn cat-btn-sm cat-btn-clear" id="gClearBtn" ${picked === null || isChecked ? 'disabled' : ''}>${u.SVG.trash}<span>Hapus Jawaban</span></button>` +
      `</div>` +
      `<div class="cat-ctrl-group">` +
      (curStep < total - 1
        ? `<button type="button" class="cat-btn cat-btn-sm" id="gSkipBtn">${u.SVG.skip}<span>Lewati</span></button>` +
          `<button type="button" class="cat-btn cat-btn-sm" id="gNextBtn"><span>Berikutnya</span>${u.SVG.chevronRight}</button>`
        : `<button type="button" class="cat-btn cat-btn-sm" id="gReviewResultBtn">Tinjau &amp; Lihat Hasil</button>`) +
      (!isChecked
        ? `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="gCheckBtn" ${picked === null ? 'disabled' : ''}>Periksa Jawaban</button>`
        : '') +
      `</div></div>` +
      feedbackHtml +
      `</article>` +
      `<aside class="cat-guest-side" aria-label="Navigasi Nomor Soal">` +
      `<div style="display:flex;justify-content:space-between;align-items:center">` +
      `<strong style="font-size:13px">Navigasi Nomor Soal</strong>` +
      `<span style="font-size:11.5px;color:var(--cat-muted);font-weight:700">${answeredCount}/${total}</span></div>` +
      pal.html +
      `<div style="display:grid;gap:6px;padding-top:6px;border-top:1px solid var(--cat-line)">` +
      `<button type="button" class="cat-btn cat-btn-sm cat-btn-navy" id="gSideFinish">Lihat Hasil Latihan</button>` +
      `<button type="button" class="cat-btn cat-btn-sm" id="gSideRestart">Mulai Ulang</button>` +
      `</div></aside>` +
      `</div></div>`;
    renderingSelf = false;

    // Bind events
    panel.querySelectorAll('[data-g-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isChecked) return;
        const chosen = Number(btn.getAttribute('data-g-opt'));
        catSession.answers[qIdx] = chosen;
        catSession.clearedIds = catSession.clearedIds.filter((id) => id !== `q_${qIdx}`);
        catSession.revision += 1;
        persistGuestState();
        renderGuestRunner();
      });
    });

    panel.querySelectorAll('[data-g-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        catSession.currentIndex = Number(btn.getAttribute('data-g-jump'));
        catSession.revision += 1;
        persistGuestState();
        renderGuestRunner();
      });
    });

    panel.querySelectorAll('[data-g-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        paletteFilter = btn.getAttribute('data-g-filter') || 'all';
        renderGuestRunner();
      });
    });

    panel.querySelector('#gPrevBtn')?.addEventListener('click', () => {
      if (catSession.currentIndex > 0) {
        catSession.currentIndex -= 1;
        catSession.revision += 1;
        persistGuestState();
        renderGuestRunner();
      }
    });

    const goNext = () => {
      if (catSession.currentIndex < total - 1) {
        catSession.currentIndex += 1;
        catSession.revision += 1;
        persistGuestState();
        renderGuestRunner();
      }
    };
    panel.querySelector('#gNextBtn')?.addEventListener('click', goNext);
    panel.querySelector('#gSkipBtn')?.addEventListener('click', goNext);
    panel.querySelector('#gFeedbackNext')?.addEventListener('click', goNext);

    panel.querySelector('#gFlagBtn')?.addEventListener('click', () => {
      const fid = `q_${qIdx}`;
      const set = new Set(catSession.flaggedIds);
      if (set.has(fid)) set.delete(fid);
      else set.add(fid);
      catSession.flaggedIds = Array.from(set);
      catSession.revision += 1;
      persistGuestState();
      renderGuestRunner();
    });

    panel.querySelector('#gClearBtn')?.addEventListener('click', () => {
      if (picked === null || isChecked) return;
      const prevVal = picked;
      delete catSession.answers[qIdx];
      if (!catSession.clearedIds.includes(`q_${qIdx}`)) catSession.clearedIds.push(`q_${qIdx}`);
      catSession.revision += 1;
      persistGuestState();
      renderGuestRunner();
      u.showUndoToast('Jawaban dihapus.', {
        undoLabel: 'Batalkan',
        onUndo: () => {
          catSession.answers[qIdx] = prevVal;
          catSession.clearedIds = catSession.clearedIds.filter((id) => id !== `q_${qIdx}`);
          catSession.revision += 1;
          persistGuestState();
          renderGuestRunner();
        },
      });
    });

    panel.querySelector('#gCheckBtn')?.addEventListener('click', () => {
      if (picked === null) return;
      catSession.checkedMap[qIdx] = true;
      // Immutable first-attempt record!
      if (!catSession.firstChecked[qIdx] && !catSession.retryMode[qIdx]) {
        const isBest = picked === bestIdx;
        const sc = isWeighted && Number.isFinite(weights[picked]) ? weights[picked] : (isBest ? 1 : 0);
        const mx = isWeighted ? Math.max(...weights.filter(Number.isFinite)) : 1;
        catSession.firstChecked[qIdx] = { selectedIndex: picked, isBest, score: sc, maxScore: mx };
      }
      catSession.revision += 1;
      persistGuestState();
      renderGuestRunner();
    });

    panel.querySelector('#gRetryBtn')?.addEventListener('click', () => {
      catSession.retryMode[qIdx] = true;
      delete catSession.checkedMap[qIdx];
      delete catSession.answers[qIdx];
      catSession.revision += 1;
      persistGuestState();
      renderGuestRunner();
    });

    panel.querySelector('#gFinishBtn')?.addEventListener('click', finishGuestSession);
    panel.querySelector('#gReviewResultBtn')?.addEventListener('click', finishGuestSession);
    panel.querySelector('#gSideFinish')?.addEventListener('click', finishGuestSession);

    panel.querySelector('#gSideRestart')?.addEventListener('click', () => {
      confirmRestartModal(() => startCatGuestSession(catSession.program));
    });

    panel.querySelector('#gExitBtn')?.addEventListener('click', async () => {
      await persistGuestState();
      catSession = null;
      document.body.classList.remove('la-guest-cat3');
      if (lockMgr) { lockMgr.destroy(); lockMgr = null; }
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('program');
        window.history.replaceState(null, '', url.toString());
      } catch (_) {}
      if (typeof showHub === 'function') showHub();
      else window.location.href = '/?preview=gratis';
    });

    panel.querySelector('#gTakeoverTab')?.addEventListener('click', () => {
      if (lockMgr) lockMgr.takeover();
      multiTabWarn = false;
      renderGuestRunner();
    });
  }

  function finishGuestSession() {
    if (!catSession || typeof sampler === 'undefined' || !sampler[catSession.program]) return;
    const s = sampler[catSession.program];
    const progKey = catSession.program;

    // Score strictly uses immutable firstChecked when available so Coba Lagi never inflates score
    const finalAnswers = s.questions.map((_, i) => {
      const fc = catSession.firstChecked[i];
      if (fc && Number.isInteger(fc.selectedIndex)) return fc.selectedIndex;
      return Number.isInteger(catSession.answers[i]) ? catSession.answers[i] : null;
    });
    const bad = s.questions.map((q, i) => (finalAnswers[i] === q[4] ? -1 : i)).filter((i) => i >= 0);
    const totalRight = s.questions.length - bad.length;
    const origScore = Number.isInteger(catSession.originalScore) ? catSession.originalScore : totalRight;

    catSession.completed = true;
    if (store()) store().clearLocal(guestStorageKey(progKey));
    syncLegacyDemoObject();
    if (window.demo) {
      window.demo.answers = finalAnswers;
      window.demo.bad = bad;
      window.demo.original = origScore;
    }

    const panel = document.getElementById('programPanel');
    if (!panel) return;
    document.body.classList.remove('la-guest-cat3');
    if (lockMgr) { lockMgr.destroy(); lockMgr = null; }

    const pct = Math.round((totalRight / Math.max(1, s.questions.length)) * 100);
    renderingSelf = true;
    panel.innerHTML =
      `<div class="trialBox" style="--ink:${escHtml(s.color)};--wash:${escHtml(s.soft)}">` +
      `<div class="trialPaper">` +
      `<div class="trialScore">` +
      `<div><span style="text-transform:uppercase;letter-spacing:.08em;font-weight:700">Hasil Latihan · ${escHtml(s.label)}</span>` +
      `<h2>${totalRight === s.questions.length ? 'Luar biasa! Semua pilihan terbaik.' : `${totalRight} dari ${s.questions.length} pilihan terbaik`}</h2>` +
      `<span>${catSession.retry ? `Hasil ulangan (skor awal: ${origScore}/${s.questions.length})` : 'Tinjau pembahasan untuk memperkuat pemahaman.'}</span></div>` +
      `<div class="laDonut" style="--arc:${pct * 3.6}deg"><b>${pct}%</b></div>` +
      `</div>` +
      `<div class="actions"></div>` +
      `</div></div>`;
    renderingSelf = false;
    lastResultKey = '';
    enhanceResultScreen(true);
    catSession = null;
  }

  function buildReviewHtml(s, answers) {
    return (s.questions || [])
      .map((q, i) => {
        const category = q[0];
        const stem = q[1];
        const prompt = q[2];
        const options = q[3] || [];
        const bestIdx = q[4];
        const whys = q[5] || [];
        const reasoning = q[6] || '';
        const weights = Array.isArray(q[8]) ? q[8] : null;
        const picked = Number.isInteger(answers[i]) ? answers[i] : null;
        const isBest = picked === bestIdx;

        const optsHtml = options
          .map((opt, oi) => {
            const cls = oi === bestIdx ? 'is-best' : oi === picked ? 'is-pick-bad' : '';
            const letter = String.fromCharCode(65 + oi);
            const tags = [];
            if (oi === picked) tags.push('Pilihanmu');
            if (oi === bestIdx) tags.push('Terbaik');
            if (weights && Number.isFinite(weights[oi])) tags.push(`Bobot ${weights[oi]}/5`);
            return (
              `<li class="${cls}"><strong>${letter}. ${escHtml(opt)}</strong>` +
              (tags.length ? ` <span style="font-size:11.5px;font-weight:700;color:#066951">(${tags.join(' · ')})</span>` : '') +
              `<div style="margin-top:3px;color:#475569;font-size:12.5px">${escHtml(whys[oi] || '')}</div></li>`
            );
          })
          .join('');

        return (
          `<article class="la-guest-rev-item">` +
          `<div class="la-guest-rev-head"><strong>Soal ${i + 1} · ${escHtml(category)}</strong>` +
          `<span class="la-guest-rev-tag ${isBest ? 'ok' : 'fix'}">${isBest ? 'Pilihan Terbaik' : picked === null ? 'Belum Dijawab' : weights ? `Skor ${weights[picked]}/5` : 'Perlu Diulang'}</span></div>` +
          `<p style="margin:0 0 6px;font-size:13.5px;line-height:1.5">${escHtml(stem)}</p>` +
          `<p style="margin:0 0 8px;font-weight:700;font-size:14px;line-height:1.45">${escHtml(prompt)}</p>` +
          `<ul class="la-guest-rev-opts">${optsHtml}</ul>` +
          (reasoning ? `<p class="la-guest-rev-meta"><strong>Cara menalar:</strong> ${escHtml(reasoning)}</p>` : '') +
          `</article>`
        );
      })
      .join('');
  }

  async function downloadGuestPdf(payload, btn, statusEl) {
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Menyiapkan PDF…';
    statusEl.hidden = true;
    statusEl.className = 'la-guest-status';

    try {
      const res = await fetch('/api/reports/guest-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(errData.error || 'Gagal membuat PDF latihan.');
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/pdf')) {
        throw new Error('Respons server bukan file PDF yang valid.');
      }
      const blob = await res.blob();
      if (!blob || blob.size < 500) throw new Error('File PDF kosong atau tidak lengkap.');

      const cd = res.headers.get('content-disposition') || '';
      const m = /filename="([^"]+)"/i.exec(cd);
      const filename = m ? m[1] : `LulusAja_Latihan_Tamu_${payload.program.toUpperCase()}.pdf`;

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 15000);

      statusEl.hidden = false;
      statusEl.textContent = `PDF berhasil dibuat (${Math.round(blob.size / 1024)} KB). Periksa folder unduhan perangkatmu.`;
    } catch (err) {
      statusEl.hidden = false;
      statusEl.className = 'la-guest-status is-error';
      statusEl.textContent = (err && err.message) || 'Terjadi kendala saat mengunduh PDF. Silakan coba lagi.';
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }

  function enhanceResultScreen(force = false) {
    const panel = document.getElementById('programPanel');
    if (!panel) return;
    const scoreBox = panel.querySelector('.trialScore');
    const paper = panel.querySelector('.trialPaper');
    if (!scoreBox || !paper || (!force && paper.dataset.laEnhanced === '1')) return;
    const d = window.demo || (typeof demo !== 'undefined' ? demo : null);
    if (!d || typeof sampler === 'undefined' || !sampler[d.key]) return;

    paper.dataset.laEnhanced = '1';
    const progKey = d.key;
    const s = sampler[progKey];
    const answersCopy = [0, 1, 2].map((i) => (Number.isInteger(d.answers[i]) ? d.answers[i] : null));
    const bad = Array.isArray(d.bad) ? d.bad.slice() : [0, 1, 2].filter((i) => answersCopy[i] !== s.questions[i][4]);
    const totalRight = 3 - bad.length;
    const elapsedSec = Math.max(1, Math.min(3600, Math.round((Date.now() - startedAtMs) / 1000)));
    const dateText = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    const printHdr = document.createElement('div');
    printHdr.className = 'la-print-hdr';
    printHdr.innerHTML =
      `<div><strong style="font-size:13pt;color:#102942">LulusAja — Hasil Latihan Tamu (${escHtml(s.label)})</strong><br>` +
      `<span style="font-size:8.5pt;color:#4f6477">Contoh praktik publik · Bukan hasil ujian resmi</span></div>` +
      `<div style="text-align:right;font-size:8.5pt;color:#4f6477">${escHtml(dateText)}<br>Skor: ${totalRight}/3</div>`;
    paper.insertBefore(printHdr, scoreBox);

    const badge = document.createElement('div');
    badge.className = 'la-guest-badge';
    badge.textContent = 'Hasil Latihan Tamu — Tidak Tersimpan ke Akun';
    paper.insertBefore(badge, scoreBox);

    const origActions = paper.querySelector(':scope > .actions');
    if (origActions) origActions.style.display = 'none';

    const optRow = document.createElement('div');
    optRow.className = 'la-guest-print-opt';
    optRow.innerHTML =
      `<label><input type="checkbox" id="laGuestBwCheck"> Mode Hitam Putih (hemat tinta untuk cetak &amp; PDF)</label>` +
      `<span>Program: <strong>${escHtml(s.label)}</strong> · ${totalRight}/3 benar</span>`;

    const actionBar = document.createElement('div');
    actionBar.className = 'la-guest-actions';
    actionBar.setAttribute('role', 'group');
    actionBar.setAttribute('aria-label', 'Aksi hasil latihan');
    actionBar.innerHTML =
      `<button type="button" class="la-guest-btn la-guest-btn-primary" id="laGuestPdfBtn">Unduh PDF</button>` +
      `<button type="button" class="la-guest-btn" id="laGuestPrintBtn">Cetak Hasil</button>` +
      `<button type="button" class="la-guest-btn la-guest-btn-navy" id="laGuestReviewBtn" aria-expanded="false">Lihat Pembahasan</button>` +
      (bad.length
        ? `<button type="button" class="la-guest-btn la-guest-btn-gold" id="laGuestRetryWrongBtn">Ulangi Soal Salah</button>`
        : `<button type="button" class="la-guest-btn" id="laGuestRetryWrongBtn" disabled title="Semua soal sudah dijawab dengan tepat">Ulangi Soal Salah</button>`) +
      `<a class="la-guest-btn la-guest-btn-primary" href="/?auth=register&amp;program=${encodeURIComponent(progKey)}">Daftar untuk Menyimpan Hasil</a>` +
      `<a class="la-guest-btn" href="/">Kembali ke Beranda</a>`;

    const statusEl = document.createElement('div');
    statusEl.id = 'laGuestStatus';
    statusEl.className = 'la-guest-status';
    statusEl.hidden = true;
    statusEl.setAttribute('role', 'status');

    const reviewPanel = document.createElement('section');
    reviewPanel.id = 'laGuestReviewPanel';
    reviewPanel.className = 'la-guest-review';
    reviewPanel.hidden = true;
    reviewPanel.innerHTML =
      `<h3 style="margin:0;font-size:17px;color:#102942">Pembahasan Lengkap (${escHtml(s.label)})</h3>` +
      buildReviewHtml(s, answersCopy);

    const secondaryWrap = document.createElement('div');
    secondaryWrap.className = 'la-guest-secondary';
    secondaryWrap.innerHTML =
      `<button type="button" class="btn outline" id="gResRestart">Ulang dari Awal</button>` +
      `<button type="button" class="btn outline" id="gResLeave">Pilih Program Lain</button>`;

    paper.appendChild(optRow);
    paper.appendChild(actionBar);
    paper.appendChild(statusEl);
    paper.appendChild(reviewPanel);
    paper.appendChild(secondaryWrap);

    const bwCheck = optRow.querySelector('#laGuestBwCheck');
    const pdfBtn = actionBar.querySelector('#laGuestPdfBtn');
    const printBtn = actionBar.querySelector('#laGuestPrintBtn');
    const reviewBtn = actionBar.querySelector('#laGuestReviewBtn');
    const retryBtn = actionBar.querySelector('#laGuestRetryWrongBtn');

    pdfBtn.addEventListener('click', () => {
      downloadGuestPdf(
        {
          program: progKey,
          answers: answersCopy,
          retry: Boolean(d.retry),
          originalScore: Number.isInteger(d.original) ? d.original : null,
          durationSec: elapsedSec,
          bw: Boolean(bwCheck && bwCheck.checked),
        },
        pdfBtn,
        statusEl
      );
    });

    printBtn.addEventListener('click', () => {
      const useBw = Boolean(bwCheck && bwCheck.checked);
      document.body.classList.toggle('la-print-bw', useBw);
      const cleanup = () => {
        document.body.classList.remove('la-print-bw');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
      setTimeout(cleanup, 2000);
    });

    reviewBtn.addEventListener('click', () => {
      const opening = reviewPanel.hidden;
      reviewPanel.hidden = !opening;
      reviewBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      reviewBtn.textContent = opening ? 'Sembunyikan Pembahasan' : 'Lihat Pembahasan';
      if (opening) reviewPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    if (retryBtn && bad.length) {
      retryBtn.addEventListener('click', () => {
        startCatGuestSession(progKey, {
          order: bad.slice(),
          retry: true,
          originalScore: Number.isInteger(d.original) ? d.original : totalRight,
        });
      });
    }

    secondaryWrap.querySelector('#gResRestart')?.addEventListener('click', () => startCatGuestSession(progKey));
    secondaryWrap.querySelector('#gResLeave')?.addEventListener('click', () => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('program');
        window.history.replaceState(null, '', url.toString());
      } catch (_) {}
      if (typeof showHub === 'function') showHub();
      else window.location.href = '/?preview=gratis';
    });
  }

  function showResumeBannerIfNeeded(prog, saved) {
    const panel = document.getElementById('programPanel');
    if (!panel || !saved || saved.completed) return false;
    const ansCount = Object.values(saved.answers || {}).filter((v) => Number.isInteger(v)).length;
    const total = Array.isArray(saved.order) ? saved.order.length : 3;
    const step = (Number(saved.currentIndex) || 0) + 1;
    const banner = document.createElement('div');
    banner.id = 'catGuestResumeBanner';
    banner.className = 'cat-resume-card';
    banner.style.maxWidth = '980px';
    banner.style.margin = '0 auto 14px';
    banner.innerHTML =
      `<div><strong style="font-size:14px">Lanjutkan sesi sebelumnya?</strong>` +
      `<div style="font-size:12.5px;color:#475569;margin-top:2px">${escHtml(saved.title || prog.toUpperCase())} · Soal ${step}/${total} · ${ansCount} sudah dijawab</div></div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:8px">` +
      `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="catGuestResumeYes">Lanjutkan Latihan</button>` +
      `<button type="button" class="cat-btn cat-btn-sm" id="catGuestResumeReset">Mulai Ulang</button></div>`;
    panel.prepend(banner);
    banner.querySelector('#catGuestResumeYes').addEventListener('click', () => {
      restoreCatGuestSession(prog, saved);
    });
    banner.querySelector('#catGuestResumeReset').addEventListener('click', () => {
      confirmRestartModal(() => {
        if (store()) store().clearLocal(guestStorageKey(prog));
        startCatGuestSession(prog);
      });
    });
    return true;
  }

  async function init() {
    injectStyles();
    addBackHomeLink();

    window.addEventListener('online', () => {
      if (catSession) { saveState = 'saved'; updateSavePillDom(); }
    });
    window.addEventListener('offline', () => {
      if (catSession) { saveState = 'offline'; updateSavePillDom(); }
    });

    // Intercept program start clicks BEFORE legacy LatihanGratis.html inline handler locks answers
    document.addEventListener(
      'click',
      (ev) => {
        const trigger = ev.target && ev.target.closest && ev.target.closest('[data-sample]');
        if (!trigger) return;
        const act = trigger.getAttribute('data-sample') || '';
        if (act.startsWith('start-')) {
          const pk = normalizeProgram(act.slice(6));
          if (pk && typeof sampler !== 'undefined' && sampler[pk]) {
            ev.preventDefault();
            ev.stopPropagation();
            startCatGuestSession(pk);
          }
        }
      },
      true
    );

    const sp = new URLSearchParams(window.location.search);
    const progParam = normalizeProgram(sp.get('program'));
    if (progParam && typeof sampler !== 'undefined' && sampler[progParam]) {
      rememberProgram(progParam);
      let saved = null;
      if (store()) {
        try { saved = await store().loadLocal(guestStorageKey(progParam)); } catch (_) {}
      }
      if (saved && !saved.completed && (Object.keys(saved.answers || {}).length > 0 || (Number(saved.currentIndex) || 0) > 0 || (saved.flaggedIds || []).length > 0)) {
        // Show CAT 3.0 runner with non-blocking resume prompt OR clean resume card
        restoreCatGuestSession(progParam, saved);
        const wrap = document.querySelector('.cat-guest-wrap');
        if (wrap) {
          const notice = document.createElement('div');
          notice.className = 'cat-resume-card';
          notice.id = 'catGuestResumedNotice';
          const ansCnt = getAnsweredCount();
          notice.innerHTML =
            `<div><strong style="font-size:13.5px">Lanjutkan sesi sebelumnya?</strong>` +
            `<div style="font-size:12px;color:#475569">Progres terakhirmu dipulihkan di Soal ${catSession.currentIndex + 1} dari ${catSession.order.length} (${ansCnt} terjawab).</div></div>` +
            `<div style="display:flex;gap:8px;flex-wrap:wrap">` +
            `<button type="button" class="cat-btn cat-btn-sm cat-btn-primary" id="gKeepResume">Lanjutkan Latihan</button>` +
            `<button type="button" class="cat-btn cat-btn-sm" id="gFreshStart">Mulai Ulang</button></div>`;
          wrap.insertBefore(notice, wrap.children[1] || null);
          notice.querySelector('#gKeepResume').addEventListener('click', () => notice.remove());
          notice.querySelector('#gFreshStart').addEventListener('click', () => {
            confirmRestartModal(() => {
              if (store()) store().clearLocal(guestStorageKey(progParam));
              startCatGuestSession(progParam);
            });
          });
        }
      } else {
        startCatGuestSession(progParam);
      }
    } else if (store()) {
      // On hub screen, check if any program has an unfinished guest session
      for (const pk of VALID_PROGRAMS) {
        try {
          const saved = await store().loadLocal(guestStorageKey(pk));
          if (saved && !saved.completed && (Object.keys(saved.answers || {}).length > 0 || (Number(saved.currentIndex) || 0) > 0)) {
            showResumeBannerIfNeeded(pk, saved);
            break;
          }
        } catch (_) {}
      }
    }

    const panel = document.getElementById('programPanel');
    if (panel) {
      const obs = new MutationObserver(() => {
        if (renderingSelf || catSession) return;
        const d = window.demo || (typeof demo !== 'undefined' ? demo : null);
        if (d && d.key && `${d.key}:${d.retry ? 'r' : 'f'}` !== lastResultKey) {
          lastResultKey = `${d.key}:${d.retry ? 'r' : 'f'}`;
        }
        enhanceResultScreen();
      });
      obs.observe(panel, { childList: true, subtree: true });
      if (!catSession) enhanceResultScreen();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
