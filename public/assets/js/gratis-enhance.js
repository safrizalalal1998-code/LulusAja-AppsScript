// LulusAja 2.0 — Phase 07.5.1 Public Practice Enhancement Layer
// Enhances LatihanGratis.html at runtime without altering the checksummed legacy file on disk.
// Provides:
//   1. Direct program start via ?program=cpns|pppk|school (preserving selection across refreshes).
//   2. Complete guest result actions: Unduh PDF, Cetak Hasil, Lihat Pembahasan,
//      Ulangi Soal Salah, Daftar untuk Menyimpan Hasil, Kembali ke Beranda.
//   3. Clean A4 print & black-and-white print styling.
(function () {
  'use strict';

  const VALID_PROGRAMS = ['cpns', 'pppk', 'school'];
  let startedAtMs = Date.now();
  let lastSessionKey = '';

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
      @media (max-width:520px) {
        .la-guest-actions { grid-template-columns:1fr; }
      }
      @page { size: A4 portrait; margin: 14mm; }
      @media print {
        .hubnav, .fine, .la-guest-actions, .la-guest-print-opt, .la-guest-status, .la-guest-secondary, .hubnote, #programHub .trialPaper > .actions { display:none !important; }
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
      if (!blob || blob.size < 500) {
        throw new Error('File PDF kosong atau tidak lengkap.');
      }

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
      // Keep object URL alive for 15 seconds so mobile Safari/Android finish downloading.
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

  function enhanceResultScreen() {
    const panel = document.getElementById('programPanel');
    if (!panel) return;
    const scoreBox = panel.querySelector('.trialScore');
    const paper = panel.querySelector('.trialPaper');
    if (!scoreBox || !paper || paper.dataset.laEnhanced === '1') return;
    if (typeof demo === 'undefined' || !demo || typeof sampler === 'undefined' || !sampler[demo.key]) return;

    paper.dataset.laEnhanced = '1';
    const progKey = demo.key;
    const s = sampler[progKey];
    const answersCopy = [0, 1, 2].map((i) => (Number.isInteger(demo.answers[i]) ? demo.answers[i] : null));
    const bad = Array.isArray(demo.bad) ? demo.bad.slice() : [0, 1, 2].filter((i) => answersCopy[i] !== s.questions[i][4]);
    const totalRight = 3 - bad.length;
    const elapsedSec = Math.max(1, Math.min(3600, Math.round((Date.now() - startedAtMs) / 1000)));
    const dateText = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    // Inject print-only header
    const printHdr = document.createElement('div');
    printHdr.className = 'la-print-hdr';
    printHdr.innerHTML =
      `<div><strong style="font-size:13pt;color:#102942">LulusAja — Hasil Latihan Tamu (${escHtml(s.label)})</strong><br>` +
      `<span style="font-size:8.5pt;color:#4f6477">Contoh praktik publik · Bukan hasil ujian resmi</span></div>` +
      `<div style="text-align:right;font-size:8.5pt;color:#4f6477">${escHtml(dateText)}<br>Skor: ${totalRight}/3</div>`;
    paper.insertBefore(printHdr, scoreBox);

    // Clear guest practice badge above score card
    const badge = document.createElement('div');
    badge.className = 'la-guest-badge';
    badge.textContent = 'Hasil Latihan Tamu — Tidak Tersimpan ke Akun';
    paper.insertBefore(badge, scoreBox);

    // Hide original minimal button strip and replace with complete 6-button bar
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
      `<button type="button" class="btn outline" data-sample="restart">Ulang dari Awal</button>` +
      `<button type="button" class="btn outline" data-sample="leave">Pilih Program Lain</button>`;

    paper.appendChild(optRow);
    paper.appendChild(actionBar);
    paper.appendChild(statusEl);
    paper.appendChild(reviewPanel);

    const outerLeave = panel.querySelector('.trialBox > .actions');
    if (outerLeave) outerLeave.replaceWith(secondaryWrap);
    else paper.appendChild(secondaryWrap);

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
          retry: Boolean(demo.retry),
          originalScore: Number.isInteger(demo.original) ? demo.original : null,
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
        const origAgain = paper.querySelector('[data-sample="again"]');
        if (origAgain) {
          origAgain.click();
        } else if (typeof demo !== 'undefined' && demo && typeof trialQuestion === 'function') {
          demo.order = bad.slice();
          demo.order.forEach((i) => delete demo.answers[i]);
          demo.step = 0;
          demo.retry = true;
          trialQuestion();
        }
      });
    }
  }

  function trackSessionAndTimer() {
    if (typeof demo !== 'undefined' && demo && demo.key) {
      const key = `${demo.key}:${demo.retry ? 'r' : 'f'}`;
      if (key !== lastSessionKey) {
        lastSessionKey = key;
        startedAtMs = Date.now();
        rememberProgram(demo.key);
      }
    } else if (lastSessionKey) {
      lastSessionKey = '';
    }
  }

  function init() {
    injectStyles();
    addBackHomeLink();

    const sp = new URLSearchParams(window.location.search);
    const progParam = normalizeProgram(sp.get('program'));
    if (progParam) {
      rememberProgram(progParam);
      if (typeof trialStart === 'function' && typeof sampler !== 'undefined' && sampler[progParam]) {
        startedAtMs = Date.now();
        trialStart(progParam);
      } else {
        const btn = document.querySelector(`[data-sample="start-${progParam}"]`);
        if (btn) btn.click();
      }
    }

    document.addEventListener('click', (ev) => {
      const trigger = ev.target && ev.target.closest && ev.target.closest('[data-sample]');
      if (!trigger) return;
      const act = trigger.getAttribute('data-sample') || '';
      if (act.startsWith('start-')) {
        const pk = normalizeProgram(act.slice(6));
        if (pk) {
          startedAtMs = Date.now();
          rememberProgram(pk);
        }
      } else if (act === 'leave') {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('program');
          window.history.replaceState(null, '', url.toString());
        } catch (_) {}
      } else if (act === 'restart') {
        startedAtMs = Date.now();
      }
    });

    const panel = document.getElementById('programPanel');
    if (panel) {
      const obs = new MutationObserver(() => {
        trackSessionAndTimer();
        enhanceResultScreen();
      });
      obs.observe(panel, { childList: true, subtree: true });
      enhanceResultScreen();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
