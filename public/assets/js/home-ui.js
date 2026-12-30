// LulusAja — Presentation-only Homepage Interactions (/)
// Zero backend calls, zero auth logic changes, zero fake user data.
(function () {
  'use strict';

  const PREVIEWS = {
    cpns: {
      score: 425,
      max: 550,
      pct: 77,
      heading: 'Ringkasan Simulasi SKD',
      desc: 'Ilustrasi capaian latihan agar kamu bisa melihat format evaluasi sebelum mendaftar.',
      tryHref: '/?preview=gratis&program=cpns',
      bars: [
        { label: 'TWK', val: '110 / 150', w: 73, color: '#047857' },
        { label: 'TIU', val: '125 / 175', w: 71, color: '#2563EB' },
        { label: 'TKP', val: '190 / 225', w: 84, color: '#7C3AED' },
      ],
    },
    pppk: {
      score: 365,
      max: 450,
      pct: 81,
      heading: 'Ringkasan Latihan PPPK',
      desc: 'Contoh evaluasi kompetensi Teknis, Manajerial, dan Sosial Kultural sesuai bidang.',
      tryHref: '/?preview=gratis&program=pppk',
      bars: [
        { label: 'Kompetensi Teknis', val: '210 / 270', w: 78, color: '#2563EB' },
        { label: 'Manajerial', val: '85 / 100', w: 85, color: '#047857' },
        { label: 'Sosial Kultural', val: '70 / 80', w: 88, color: '#7C3AED' },
      ],
    },
    school: {
      score: 84,
      max: 100,
      pct: 84,
      heading: 'Ringkasan Belajar Sekolah',
      desc: 'Contoh rapor latihan SD, SMP, hingga SMA/SMK yang mudah dipahami siswa & orang tua.',
      tryHref: '/?preview=gratis&program=school',
      bars: [
        { label: 'Matematika', val: '82 / 100', w: 82, color: '#7C3AED' },
        { label: 'Bahasa Indonesia', val: '88 / 100', w: 88, color: '#047857' },
        { label: 'Pengetahuan Umum', val: '82 / 100', w: 82, color: '#2563EB' },
      ],
    },
  };

  function bindPreviewTabs() {
    const btns = document.querySelectorAll('[data-lh-pv]');
    if (!btns.length) return;
    const scoreEl = document.getElementById('lhPvScoreVal');
    const maxEl = document.getElementById('lhPvScoreMax');
    const arcEl = document.getElementById('lhPvArc');
    const headEl = document.getElementById('lhPvHeading');
    const descEl = document.getElementById('lhPvDesc');
    const barsEl = document.getElementById('lhPvBars');
    const tryBtn = document.getElementById('lhHeroTryBtn');
    const circ = 207.3;

    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.lhPv;
        const d = PREVIEWS[key];
        if (!d) return;
        btns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        if (scoreEl) scoreEl.textContent = String(d.score);
        if (maxEl) maxEl.textContent = '/ ' + d.max;
        if (arcEl) arcEl.setAttribute('stroke-dashoffset', String((circ * (1 - d.pct / 100)).toFixed(1)));
        if (headEl) headEl.textContent = d.heading;
        if (descEl) descEl.textContent = d.desc;
        if (tryBtn) tryBtn.href = d.tryHref;
        if (barsEl) {
          barsEl.innerHTML = d.bars
            .map(
              (b) =>
                '<div class="lh-pv-bar-row"><div class="lh-pv-bar-top"><span>' +
                b.label +
                '</span><span>' +
                b.val +
                '</span></div><div class="lh-pv-track"><div class="lh-pv-fill" style="width:' +
                b.w +
                '%;background:' +
                b.color +
                '"></div></div></div>'
            )
            .join('');
        }
      });
    });
  }

  function bindSampleReportModal() {
    const btn = document.getElementById('lhOpenSamplePdf');
    if (!btn) return;
    btn.addEventListener('click', () => {
      let dlg = document.getElementById('lhSampleRepDlg');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'lhSampleRepDlg';
        dlg.className = 'lh-rep-dlg';
        dlg.setAttribute('aria-modal', 'true');
        dlg.setAttribute('aria-labelledby', 'lhSampleRepTitle');
        dlg.innerHTML =
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px">' +
          '<div><span style="font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#047857">Contoh Ilustrasi · Bukan Data Peserta</span>' +
          '<h3 id="lhSampleRepTitle" style="margin:4px 0 0;font-size:19px;font-weight:800;color:#0B1F33">Format Laporan Hasil Belajar (PDF A4)</h3></div>' +
          '<button type="button" id="lhRepClose" aria-label="Tutup" style="width:34px;height:34px;border:0;border-radius:999px;background:#f1f5f9;color:#0B1F33;font-size:20px;cursor:pointer">×</button></div>' +
          '<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#f8fafc;display:grid;gap:10px;font-size:13px;font-variant-numeric:tabular-nums">' +
          '<div style="display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:8px"><strong>Simulasi SKD CPNS (Contoh)</strong><strong>Skor: 425 / 550</strong></div>' +
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center">' +
          '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px"><div style="color:#475569;font-size:11.5px">TWK</div><strong style="font-size:17px;color:#047857">110</strong></div>' +
          '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px"><div style="color:#475569;font-size:11.5px">TIU</div><strong style="font-size:17px;color:#2563EB">125</strong></div>' +
          '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:10px"><div style="color:#475569;font-size:11.5px">TKP</div><strong style="font-size:17px;color:#7C3AED">190</strong></div>' +
          '</div>' +
          '<div style="font-size:12.5px;color:#475569;line-height:1.5"><strong>Rekomendasi contoh:</strong> Fokus mengulang soal TIU Numerik yang masuk ke Buku Kesalahan dan kerjakan satu sesi tantangan kecepatan 3 menit sebelum simulasi berikutnya.</div>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;margin-top:16px">' +
          '<button type="button" class="lh-btn lh-btn-outline" id="lhRepOk">Tutup</button>' +
          '<button type="button" class="lh-btn lh-btn-primary" data-action="register">Daftar untuk Rapor Aslimu</button></div>';
        document.body.appendChild(dlg);
        const close = () => dlg.close();
        dlg.querySelector('#lhRepClose').addEventListener('click', close);
        dlg.querySelector('#lhRepOk').addEventListener('click', close);
        dlg.querySelector('[data-action="register"]').addEventListener('click', close);
        dlg.addEventListener('click', (ev) => {
          if (ev.target === dlg) close();
        });
      }
      if (!dlg.open) dlg.showModal();
    });
  }

  function syncMobileAuthLabel() {
    const btn = document.querySelector('.lh-mob-login');
    const fb = window.LulusAjaFirebase;
    if (!btn || !fb) return;
    const u = fb.getUser && fb.getUser();
    btn.textContent = u ? 'Akun' : 'Masuk';
  }

  const CHECK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  const PRICING_V2 = {
    cpns: {
      title: 'CPNS Premium',
      sub: 'Akses penuh program CPNS dalam satu paket bulanan tanpa debit otomatis.',
      price: 'Rp50.000',
      daily: 'Setara sekitar Rp1.667 per hari (30 hari)',
      cta: 'Aktifkan Premium CPNS',
      top: [
        'Seluruh bank soal CPNS yang tersedia',
        'Latihan TWK, TIU dan TKP',
        'Simulasi CAT lengkap',
        'Rotasi soal otomatis & latihan adaptif',
        'Pembahasan langkah demi langkah',
        'Laporan PDF & buku kesalahan',
      ],
      more: [
        'Tryout yang tersedia',
        'Teknik cepat penyelesaian soal',
        'Analisis kemampuan',
        'Analisis waktu pengerjaan',
        'Grafik perkembangan nilai',
        'Rencana belajar personal',
        'Pembaruan soal selama masa aktif',
      ],
    },
    pppk: {
      title: 'PPPK Premium',
      sub: 'Akses penuh program PPPK dalam satu paket bulanan tanpa debit otomatis.',
      price: 'Rp50.000',
      daily: 'Setara sekitar Rp1.667 per hari (30 hari)',
      cta: 'Aktifkan Premium PPPK',
      top: [
        'Bank soal PPPK yang tersedia',
        'Kompetensi teknis, manajerial & sosial kultural',
        'Latihan wawancara & formasi tersedia',
        'Simulasi ujian PPPK',
        'Rotasi soal otomatis & latihan adaptif',
        'Pembahasan lengkap & laporan PDF',
      ],
      more: [
        'Analisis kompetensi',
        'Buku kesalahan',
        'Rencana belajar personal',
        'Pembaruan soal selama masa aktif',
      ],
    },
    school: {
      title: 'Sekolah Premium',
      sub: 'Akses penuh belajar jenjang SD/MI, SMP/MTs, SMA/MA & SMK tanpa debit otomatis.',
      price: 'Rp100.000',
      daily: 'Setara sekitar Rp3.333 per hari (30 hari)',
      cta: 'Aktifkan Premium Sekolah',
      top: [
        'Materi sesuai jenjang SD/MI, SMP/MTs, SMA/MA & SMK',
        'Mata pelajaran yang tersedia & latihan harian',
        'Kuis interaktif & permainan edukatif',
        'Latihan matematika otomatis & soal bergambar',
        'Persiapan ulangan & TKA sesuai jenjang',
        'Rapor perkembangan & unduh PDF',
      ],
      more: [
        'Tingkat kesulitan adaptif',
        'Pembahasan ramah anak',
        'Pengulangan materi',
        'Laporan orang tua terotorisasi',
        'Lencana pencapaian',
        'Pembaruan materi dan soal selama masa aktif',
      ],
    },
  };

  let applyPricingTabFn = null;
  let currentPricingTab = 'cpns';

  function bindPricingTabs() {
    const tabs = document.querySelectorAll('[data-lh-price-tab]');
    if (!tabs.length) return;
    const titleEl = document.getElementById('lhPricePremTitle');
    const subEl = document.getElementById('lhPricePremSub');
    const valEl = document.getElementById('lhPricePremVal');
    const dailyEl = document.getElementById('lhPriceDaily');
    const topEl = document.getElementById('lhPriceTopList');
    const moreEl = document.getElementById('lhPriceMoreList');
    const premBtn = document.getElementById('lhPricePremBtn');
    const moreDetails = document.getElementById('lhPriceMoreDetails');
    const unitEl = valEl && valEl.parentElement ? valEl.parentElement.querySelector('.lh-price-unit') : null;

    function esc(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function applyTab(prog) {
      const d = PRICING_V2[prog];
      if (!d) return;
      currentPricingTab = prog;
      tabs.forEach((b) => {
        const active = b.dataset.lhPriceTab === prog;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (titleEl) titleEl.textContent = d.title;
      if (subEl) subEl.textContent = d.sub;
      if (valEl) valEl.textContent = d.price;
      if (unitEl) unitEl.textContent = d.isFreePromo ? '/ promo sementara' : '/ bulan';
      if (dailyEl) dailyEl.textContent = d.daily;
      if (topEl) topEl.innerHTML = d.top.map((t) => '<li>' + CHECK_SVG + '<span>' + esc(t) + '</span></li>').join('');
      if (moreEl) moreEl.innerHTML = d.more.map((t) => '<li>' + esc(t) + '</li>').join('');
      if (moreDetails) moreDetails.open = false;
      if (premBtn) {
        premBtn.textContent = d.cta;
        premBtn.dataset.laOpenQris = prog;
      }
    }

    applyPricingTabFn = applyTab;

    tabs.forEach((btn) => {
      btn.addEventListener('click', () => applyTab(btn.dataset.lhPriceTab));
    });

    const params = new URLSearchParams(window.location.search);
    const qp = String(params.get('program') || '').toLowerCase();
    if (qp === 'pppk' || qp === 'school' || qp === 'cpns') {
      applyTab(qp);
    }
  }

  function hydrateLivePricing() {
    fetch('/api/config/public', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const pp = data && data.ok && data.config && data.config.programPricing;
        if (!pp) return;
        ['cpns', 'pppk', 'school'].forEach((prog) => {
          const item = pp[prog];
          if (!item || !PRICING_V2[prog]) return;
          PRICING_V2[prog].isFreePromo = Boolean(item.isFreePromo || item.price === 0);
          PRICING_V2[prog].price = item.priceLabel || ('Rp' + Number(item.price || 0).toLocaleString('id-ID'));
          PRICING_V2[prog].daily = item.dailyText || PRICING_V2[prog].daily;
          PRICING_V2[prog].cta = item.ctaLabel || PRICING_V2[prog].cta;
          if (item.price === 0) {
            PRICING_V2[prog].sub = 'Sedang digratiskan sementara oleh admin — akses tanpa pembayaran QRIS.';
          }
        });
        if (typeof applyPricingTabFn === 'function') applyPricingTabFn(currentPricingTab);
        const noteEl = document.getElementById('lhPriceNote');
        if (noteEl && pp.cpns && pp.pppk && pp.school) {
          const cLbl = pp.cpns.price === 0 ? 'Gratis' : pp.cpns.priceLabel + '/bulan';
          const pLbl = pp.pppk.price === 0 ? 'Gratis' : pp.pppk.priceLabel + '/bulan';
          const sLbl = pp.school.price === 0 ? 'Gratis' : pp.school.priceLabel + '/bulan';
          noteEl.textContent =
            'Setiap program berlangganan secara terpisah (CPNS ' + cLbl +
            ' · PPPK ' + pLbl +
            ' · Sekolah ' + sLbl +
            '). Pembayaran via QRIS DANA Bisnis (a.n. safrizal · NMID ID1026521503486) dengan aktivasi manual setelah konfirmasi.';
        }
      })
      .catch(() => {});
  }

  function animateNumber(el, target) {
    if (!el) return;
    const end = Math.max(0, Math.trunc(Number(target) || 0));
    const fmt = new Intl.NumberFormat('id-ID');
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || end === 0) {
      el.textContent = fmt.format(end);
      return;
    }
    const start = 0;
    const duration = Math.min(900, Math.max(420, end * 18));
    const t0 = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(start + (end - start) * eased);
      el.textContent = fmt.format(val);
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = fmt.format(end);
    }
    requestAnimationFrame(tick);
  }

  function getOrCreateVisitorId() {
    try {
      const key = 'la_anon_vid';
      let id = localStorage.getItem(key);
      if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
        const rand = (window.crypto && window.crypto.getRandomValues)
          ? Array.from(window.crypto.getRandomValues(new Uint8Array(10))).map((b) => b.toString(16).padStart(2, '0')).join('')
          : Math.random().toString(36).slice(2) + Date.now().toString(36);
        id = 'v_' + rand;
        localStorage.setItem(key, id);
      }
      return id;
    } catch (_) {
      return '';
    }
  }

  function initOnlineWidget() {
    const wrap = document.getElementById('lhOnlineWrap');
    const btn = document.getElementById('lhOnlineBtn');
    const pop = document.getElementById('lhOnlinePopover');
    const closeBtn = document.getElementById('lhOnlinePopClose');
    const countEl = document.getElementById('lhOnlineCount');
    const popOnline = document.getElementById('lhPopOnline');
    const popVisits = document.getElementById('lhPopVisits');
    const popSubs = document.getElementById('lhPopSubs');
    if (!btn || !pop) return;

    const fmt = new Intl.NumberFormat('id-ID');
    const visitorId = getOrCreateVisitorId();
    let hbTimer = null;

    function applyStats(stats) {
      if (!stats) return;
      const online = Math.max(0, Math.trunc(Number(stats.onlineCount) || 0));
      if (countEl) countEl.textContent = fmt.format(online) + ' online';
      if (popOnline) popOnline.textContent = fmt.format(online);
      if (popVisits) popVisits.textContent = fmt.format(Math.max(0, Math.trunc(Number(stats.totalVisits) || 0)));
      if (popSubs) popSubs.textContent = fmt.format(Math.max(0, Math.trunc(Number(stats.activeSubscribers) || 0)));
    }

    function sendHeartbeat() {
      if (document.visibilityState === 'hidden') return;
      fetch('/api/public/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId }),
      })
        .then((r) => r.json())
        .then((data) => { if (data && data.ok) applyStats(data.stats || { onlineCount: data.onlineCount }); })
        .catch(() => {});
    }

    function setOpen(open) {
      pop.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) sendHeartbeat();
    }

    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setOpen(pop.hidden);
    });
    if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));
    document.addEventListener('click', (ev) => {
      if (!pop.hidden && wrap && !wrap.contains(ev.target)) setOpen(false);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !pop.hidden) setOpen(false);
    });

    const todayKey = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const sessFlag = 'la_visit_logged_' + todayKey;
    let alreadyLogged = false;
    try { alreadyLogged = sessionStorage.getItem(sessFlag) === '1'; } catch (_) {}

    if (alreadyLogged) {
      sendHeartbeat();
    } else {
      fetch('/api/public/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data && data.ok) {
            try { sessionStorage.setItem(sessFlag, '1'); } catch (_) {}
            applyStats(data.stats);
          }
        })
        .catch(sendHeartbeat);
    }

    hbTimer = setInterval(sendHeartbeat, 45000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') sendHeartbeat();
    });
    window.addEventListener('pagehide', () => {
      if (hbTimer) clearInterval(hbTimer);
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([JSON.stringify({ visitorId })], { type: 'application/json' });
          navigator.sendBeacon('/api/public/leave', blob);
        }
      } catch (_) {}
    });
  }

  function init() {
    bindPreviewTabs();
    bindPricingTabs();
    bindSampleReportModal();
    initOnlineWidget();
    hydrateLivePricing();
    syncMobileAuthLabel();
    if (window.LulusAjaFirebase && window.LulusAjaFirebase.onAuthChange) {
      window.LulusAjaFirebase.onAuthChange(syncMobileAuthLabel);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
