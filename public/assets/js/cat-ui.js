// LulusAja CAT 3.0 — Shared Accessible UI Components (CAT 01–05)
// Status pills, numbered question palette with filters & category grouping,
// undo toast (Hapus Jawaban -> Batalkan), HH:MM:SS timer, diagram zoom modal.
(function () {
  'use strict';

  const SVG = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    wifiOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55M5 12.55a10.94 10.94 0 0 1 5.17-2.39M10.71 5.05A16 16 0 0 1 22.58 9M1.42 9a15.91 15.91 0 0 1 4.7-2.88M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    flagFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>',
    chevronLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>',
    skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
    zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>',
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Exact HH:MM:SS tabular format (CAT 04)
  function fmtTimerHMS(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return `${p(h)}:${p(m)}:${p(r)}`;
  }

  // Honest save status pill (NEVER fake "Tersimpan" when offline/unconfirmed)
  function renderSavePill(state = 'saved', customLabel = '') {
    const st = ['saved', 'saving', 'offline', 'error'].includes(state) ? state : 'saved';
    const meta = {
      saved: { cls: 'is-saved', icon: SVG.check, text: customLabel || 'Tersimpan' },
      saving: { cls: 'is-saving', icon: SVG.cloud, text: customLabel || 'Menyimpan...' },
      offline: { cls: 'is-offline', icon: SVG.wifiOff, text: customLabel || 'Offline — tersimpan di perangkat' },
      error: { cls: 'is-error', icon: SVG.alert, text: customLabel || 'Gagal menyimpan' },
    }[st];
    const retryBtn = st === 'error'
      ? `<button type="button" class="cat-save-retry" data-cat-retry-sync>Coba Lagi</button>`
      : '';
    return `<span class="cat-save-pill ${meta.cls}" role="status" aria-live="polite" data-cat-save-state="${st}">${meta.icon}<span>${esc(meta.text)}</span>${retryBtn}</span>`;
  }

  // Undo toast (~5s) for "Hapus Jawaban" (CAT 02)
  let toastTimer = null;
  function showUndoToast(message, { undoLabel = 'Batalkan', onUndo = null, durationMs = 5500 } = {}) {
    let wrap = document.getElementById('catToastWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'catToastWrap';
      wrap.className = 'cat-toast-wrap';
      wrap.setAttribute('aria-live', 'polite');
      document.body.appendChild(wrap);
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    wrap.innerHTML =
      `<div class="cat-toast" role="status">` +
      `<span>${esc(message)}</span>` +
      (typeof onUndo === 'function'
        ? `<button type="button" class="cat-toast-undo" id="catToastUndoBtn">${esc(undoLabel)}</button>`
        : '') +
      `</div>`;
    const btn = document.getElementById('catToastUndoBtn');
    if (btn && typeof onUndo === 'function') {
      btn.addEventListener('click', () => {
        if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
        wrap.innerHTML = '';
        onUndo();
      });
    }
    toastTimer = setTimeout(() => {
      wrap.innerHTML = '';
      toastTimer = null;
    }, durationMs);
  }

  function clearToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    const wrap = document.getElementById('catToastWrap');
    if (wrap) wrap.innerHTML = '';
  }

  // Diagram Zoom Dialog
  function openZoomDialog(src, alt = 'Diagram soal') {
    if (!src) return;
    let dlg = document.getElementById('catZoomDialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'catZoomDialog';
      dlg.className = 'cat-zoom-dlg';
      dlg.setAttribute('aria-label', 'Perbesar gambar soal');
      dlg.innerHTML =
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">` +
        `<strong style="font-size:14px">Tampilan Diagram Diperbesar</strong>` +
        `<button type="button" class="cat-btn cat-btn-sm" id="catZoomClose">Tutup</button></div>` +
        `<div style="text-align:center;background:#fff;border-radius:12px;padding:12px;overflow:auto">` +
        `<img id="catZoomImg" src="" alt="" style="max-width:100%;height:auto"></div>`;
      document.body.appendChild(dlg);
      dlg.querySelector('#catZoomClose').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
    }
    const img = dlg.querySelector('#catZoomImg');
    img.src = src;
    img.alt = alt;
    if (!dlg.open) dlg.showModal();
  }

  // Numbered Question Palette with Filters & Category Grouping (CAT 02)
  function computePaletteCounts(items, { isAnswered, isFlagged }) {
    let answered = 0;
    let flagged = 0;
    let unanswered = 0;
    for (let i = 0; i < items.length; i++) {
      const a = isAnswered(items[i], i);
      const f = isFlagged(items[i], i);
      if (a) answered += 1;
      else unanswered += 1;
      if (f) flagged += 1;
    }
    return { all: items.length, unanswered, flagged, answered };
  }

  function renderPaletteHtml({
    items = [],
    currentIndex = 0,
    filter = 'all',
    groupByCategory = false,
    program = 'cpns',
    isAnswered = () => false,
    isFlagged = () => false,
    getEvalState = () => null, // 'correct' | 'wrong' | null
    getCategory = (q) => (q && q.category) || '',
    jumpAttr = 'data-cat-jump',
    filterAttr = 'data-cat-filter',
    compactLegend = true,
  } = {}) {
    const counts = computePaletteCounts(items, { isAnswered, isFlagged });
    const filters = [
      { id: 'all', label: `Semua (${counts.all})` },
      { id: 'unanswered', label: `Belum Dijawab (${counts.unanswered})` },
      { id: 'flagged', label: `Ragu-ragu (${counts.flagged})` },
      { id: 'answered', label: `Sudah Dijawab (${counts.answered})` },
    ];

    const filterBtns = filters
      .map(
        (f) =>
          `<button type="button" class="cat-filter-btn ${filter === f.id ? 'is-active' : ''}" ${filterAttr}="${f.id}" aria-pressed="${filter === f.id ? 'true' : 'false'}">${esc(f.label)}</button>`
      )
      .join('');

    const matchesFilter = (q, i) => {
      if (filter === 'unanswered') return !isAnswered(q, i);
      if (filter === 'flagged') return isFlagged(q, i);
      if (filter === 'answered') return isAnswered(q, i);
      return true;
    };

    const renderBtn = (q, i) => {
      const ans = isAnswered(q, i);
      const flg = isFlagged(q, i);
      const cur = i === currentIndex;
      const ev = getEvalState(q, i);
      const cls = ['cat-grid-btn'];
      if (ev === 'correct') cls.push('is-correct');
      else if (ev === 'wrong') cls.push('is-wrong');
      else if (ans) cls.push('is-answered');
      if (cur) cls.push('is-current');
      const statusText = [
        `Soal ${i + 1}`,
        ev === 'correct' ? 'benar' : ev === 'wrong' ? 'belum tepat' : ans ? 'sudah dijawab' : 'belum dijawab',
        flg ? 'ditandai ragu-ragu' : '',
        cur ? 'sedang dibuka' : '',
      ].filter(Boolean).join(', ');
      return (
        `<button type="button" class="${cls.join(' ')}" ${jumpAttr}="${i}" aria-label="${esc(statusText)}"${cur ? ' aria-current="true"' : ''}>` +
        (ans || ev === 'correct' ? `<span class="cat-grid-check" aria-hidden="true">✓</span>` : '') +
        `<span>${i + 1}</span>` +
        (flg ? `<span class="cat-grid-flag" aria-hidden="true">${SVG.flagFill}</span>` : '') +
        `</button>`
      );
    };

    const visibleIndices = [];
    for (let i = 0; i < items.length; i++) {
      if (matchesFilter(items[i], i)) visibleIndices.push(i);
    }

    let gridHtml = '';
    if (!visibleIndices.length) {
      gridHtml = `<div style="font-size:12px;color:var(--cat-muted);padding:10px 4px;text-align:center">Tidak ada soal pada filter ini.</div>`;
    } else if (groupByCategory) {
      const orderMap = new Map();
      if (program === 'cpns') {
        ['TWK', 'TIU', 'TKP'].forEach((k) => orderMap.set(k, []));
      }
      for (const idx of visibleIndices) {
        const cat = String(getCategory(items[idx]) || 'Lainnya').trim();
        if (!orderMap.has(cat)) orderMap.set(cat, []);
        orderMap.get(cat).push(idx);
      }
      const chunks = [];
      for (const [cat, idxs] of orderMap.entries()) {
        if (!idxs.length) continue;
        chunks.push(
          `<div><div class="cat-qgroup-label">${esc(cat)} (${idxs.length})</div>` +
          `<div class="cat-grid">${idxs.map((i) => renderBtn(items[i], i)).join('')}</div></div>`
        );
      }
      gridHtml = chunks.join('');
    } else {
      gridHtml = `<div class="cat-grid">${visibleIndices.map((i) => renderBtn(items[i], i)).join('')}</div>`;
    }

    const legendHtml = compactLegend
      ? `<div class="cat-legend" aria-label="Keterangan warna nomor soal">` +
        `<span class="cat-legend-item"><span class="cat-legend-swatch" style="background:var(--cat-emerald);border-color:var(--cat-emerald)"></span>Sudah dijawab</span>` +
        `<span class="cat-legend-item"><span class="cat-legend-swatch" style="background:var(--cat-surface);border:2px solid var(--cat-blue)"></span>Sedang dibuka</span>` +
        `<span class="cat-legend-item"><span class="cat-legend-swatch" style="background:var(--cat-surface)"></span>Belum dijawab</span>` +
        `<span class="cat-legend-item"><span class="cat-legend-swatch" style="background:var(--cat-amber-border);border-color:var(--cat-amber-border)"></span>Ragu-ragu</span>` +
        `</div>`
      : '';

    return {
      counts,
      html: `<div class="cat-filters" role="group" aria-label="Filter nomor soal">${filterBtns}</div>${gridHtml}${legendHtml}`,
    };
  }

  // Apply subtle program accent class to body (CAT 05)
  function applyProgramAccent(program) {
    document.body.classList.remove('la-prog-cpns', 'la-prog-pppk', 'la-prog-school');
    const p = program === 'pppk' ? 'pppk' : program === 'school' || program === 'sekolah' ? 'school' : 'cpns';
    document.body.classList.add(`la-prog-${p}`);
  }

  window.LulusAjaCatUI = {
    SVG,
    esc,
    fmtTimerHMS,
    renderSavePill,
    showUndoToast,
    clearToast,
    openZoomDialog,
    computePaletteCounts,
    renderPaletteHtml,
    applyProgramAccent,
  };
})();
