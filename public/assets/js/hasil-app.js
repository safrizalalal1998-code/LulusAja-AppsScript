// LulusAja 2.0 — Phase 08.4 Unified Results Center Client
// Real data only, 6 tabs, 7 responsive SVG charts with accessible summaries,
// Mistake Notebook (H+1..H+30), Configurable 7/14/30-day Study Plans,
// Scale-safe Comparison, and A4 PDF Download + Print Management.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const esc = (v) =>
    window.LulusAjaShell && window.LulusAjaShell.esc
      ? window.LulusAjaShell.esc(v)
      : String(v == null ? '' : v)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

  const state = {
    tab: 'ringkasan',
    program: 'cpns',
    range: 'all',
    attemptId: '',
    selectedPdfAttemptId: '',
    compareIds: [],
    latPage: 1,
    ujPage: 1,
    allAttempts: [],
    analytics: null,
    plan: null,
  };

  async function apiReq(url, opts = {}) {
    const shell = window.LulusAjaShell;
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (shell && shell.getClientId) headers['X-LA-Client'] = shell.getClientId();
    try {
      const fb = window.LulusAjaFirebase;
      if (fb && typeof fb.getIdToken === 'function') {
        const tok = await fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
    } catch (_) {}
    const res = await fetch(url, Object.assign({}, opts, { headers }));
    const data = await res.json().catch(() => ({ ok: false, error: `Respons tidak valid (HTTP ${res.status}).` }));
    return { status: res.status, ok: res.ok && data.ok !== false, data };
  }

  function showStatus(msg, isError = false) {
    const el = $('hasilStatusMsg');
    if (!el) return;
    if (!msg) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isError ? '#fca5a5' : '#6ee7b7';
    el.style.background = isError ? '#fef2f2' : 'var(--em-soft)';
    el.style.color = isError ? '#991b1b' : 'var(--em)';
  }

  function mapLegacyTab(raw) {
    const t = String(raw || '').toLowerCase();
    if (t === 'riwayat') return 'ujian';
    if (t === 'perbandingan') return 'analisis';
    if (t === 'rapor') return 'laporan';
    if (['ringkasan', 'latihan', 'ujian', 'analisis', 'kesalahan', 'laporan'].includes(t)) return t;
    return 'ringkasan';
  }

  function switchTab(tab, scrollTarget = '') {
    state.tab = mapLegacyTab(tab);
    document.querySelectorAll('[data-h-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-h-tab') === state.tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-h-panel]').forEach((p) => {
      p.hidden = p.getAttribute('data-h-panel') !== state.tab;
    });
    if (state.tab === 'latihan') loadAttemptsList('latihan');
    if (state.tab === 'ujian') loadAttemptsList('ujian');
    if (state.tab === 'analisis') {
      loadAnalytics();
      loadCompareList();
    }
    if (state.tab === 'kesalahan') loadMistakes();
    if (state.tab === 'laporan') loadStudyPlan();
    if (scrollTarget) {
      setTimeout(() => {
        const el = $(scrollTarget);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }

  // ---------- 7 Responsive SVG Chart Renderers ----------
  function renderLineChart(series) {
    if (!series || series.length < 2) {
      return '<p class="m-0 text-sm" style="color:var(--muted)">Belum cukup riwayat sebanding untuk grafik tren (minimal 2 percobaan dengan skala sama).</p>';
    }
    const w = 620, h = 185, padL = 42, padR = 18, padT = 20, padB = 34;
    const pw = w - padL - padR, ph = h - padT - padB;
    const pts = series.map((item, i) => ({
      x: padL + (i / (series.length - 1)) * pw,
      y: padT + ph - (ph * Math.max(0, Math.min(100, Number(item.percentage) || 0))) / 100,
      item,
    }));
    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const grid = [0, 50, 100]
      .map((val) => {
        const y = padT + ph - (ph * val) / 100;
        return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="currentColor" stroke-opacity="0.14"/><text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.7">${val}%</text>`;
      })
      .join('');
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#0F2338"/>` +
          `<text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#047857">${p.item.percentage}%</text>` +
          `<text x="${p.x.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity="0.65">${esc(String(p.item.dayKey || '').slice(5))}</text>`
      )
      .join('');
    return (
      `<svg role="img" aria-label="Grafik garis perkembangan skor" viewBox="0 0 ${w} ${h}" class="w-full h-auto block">` +
      grid +
      `<polyline fill="none" stroke="#047857" stroke-width="2.5" points="${poly}"/>` +
      dots +
      `</svg>` +
      `<details class="mt-2 text-xs"><summary class="cursor-pointer font-bold" style="color:var(--em)">Lihat ringkasan tabel</summary>` +
      `<ul class="mt-1.5 pl-4 grid gap-1">${series.map((s) => `<li>${esc(s.dayKey)} · ${esc(s.title)}: <strong>${s.totalScore}/${s.maxPossible} (${s.percentage}%)</strong></li>`).join('')}</ul></details>`
    );
  }

  function renderBarChart(categories) {
    if (!categories || !categories.length) {
      return '<p class="m-0 text-sm" style="color:var(--muted)">Belum ada data kategori pada rentang waktu ini.</p>';
    }
    const list = categories.slice(0, 6);
    const w = 480, h = 195, padL = 38, padR = 12, padT = 18, padB = 42;
    const pw = w - padL - padR, ph = h - padT - padB;
    const slotW = pw / list.length;
    const barW = Math.min(44, Math.max(20, slotW * 0.54));
    const grid = [0, 50, 100]
      .map((v) => {
        const y = padT + ph - (ph * v) / 100;
        return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="currentColor" stroke-opacity="0.12"/><text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="currentColor" fill-opacity="0.65">${v}%</text>`;
      })
      .join('');
    const bars = list
      .map((c, i) => {
        const pct = Math.max(0, Math.min(100, Number(c.pct) || 0));
        const bh = (ph * pct) / 100;
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = padT + ph - bh;
        const fill = pct >= 75 ? '#047857' : pct >= 55 ? '#D4A843' : '#dc2626';
        return (
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="4" fill="${fill}"/>` +
          `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${pct}%</text>` +
          `<text x="${(padL + i * slotW + slotW / 2).toFixed(1)}" y="${h - 14}" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity="0.8">${esc(String(c.category).slice(0, 12))}</text>`
        );
      })
      .join('');
    return (
      `<svg role="img" aria-label="Grafik batang perbandingan kategori" viewBox="0 0 ${w} ${h}" class="w-full h-auto block">${grid}${bars}</svg>` +
      `<details class="mt-2 text-xs"><summary class="cursor-pointer font-bold" style="color:var(--em)">Lihat rincian angka</summary>` +
      `<ul class="mt-1.5 pl-4 grid gap-1">${list.map((c) => `<li><strong>${esc(c.category)}</strong>: ${c.score}/${c.maxScore} (${c.pct}%)${c.isWeighted ? ` · ${c.partialWeighted || 0} bobot positif` : ''}</li>`).join('')}</ul></details>`
    );
  }

  function renderRadarChart(axes) {
    if (!axes || axes.length < 3) {
      return '<p class="m-0 text-sm text-center" style="color:var(--muted)">Radar kompetensi aktif setelah minimal 3 kategori/kompetensi terisi.</p>';
    }
    const cx = 135, cy = 120, rMax = 80, n = axes.length;
    const pt = (i, val) => {
      const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
      const rad = (rMax * Math.max(0, Math.min(100, val))) / 100;
      return [cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad];
    };
    const rings = [25, 50, 75, 100]
      .map((v) => {
        const poly = axes.map((_, i) => pt(i, v).map((x) => x.toFixed(1)).join(',')).join(' ');
        return `<polygon points="${poly}" fill="none" stroke="currentColor" stroke-opacity="0.16"/>`;
      })
      .join('');
    const spokes = axes
      .map((a, i) => {
        const [x, y] = pt(i, 100);
        const [lx, ly] = pt(i, 122);
        return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.16"/>` +
          `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">${esc(String(a.label).slice(0, 10))}</text>`;
      })
      .join('');
    const dataPoly = axes.map((a, i) => pt(i, a.value).map((x) => x.toFixed(1)).join(',')).join(' ');
    return (
      `<svg role="img" aria-label="Diagram radar kompetensi" viewBox="0 0 270 245" class="w-full max-w-[270px] h-auto block">` +
      rings + spokes +
      `<polygon points="${dataPoly}" fill="#047857" fill-opacity="0.28" stroke="#047857" stroke-width="2"/>` +
      `</svg>` +
      `<details class="mt-1 text-xs w-full"><summary class="cursor-pointer font-bold" style="color:var(--em)">Lihat nilai radar</summary>` +
      `<ul class="mt-1 pl-4 grid gap-0.5">${axes.map((a) => `<li>${esc(a.label)}: <strong>${a.value}%</strong></li>`).join('')}</ul></details>`
    );
  }

  function renderDistributionChart(dist) {
    if (!dist || !dist.total) {
      return '<p class="m-0 text-sm" style="color:var(--muted)">Belum ada jawaban tercatat.</p>';
    }
    const items = [
      { label: 'Benar / Skor Tertinggi', val: dist.best || 0, color: '#047857' },
      { label: 'Bobot Positif (1–4)', val: dist.partialWeighted || 0, color: '#D4A843' },
      { label: 'Salah', val: dist.incorrect || 0, color: '#dc2626' },
      { label: 'Tidak Dijawab', val: dist.unanswered || 0, color: '#64748b' },
    ];
    const bar = items
      .filter((x) => x.val > 0)
      .map((x) => {
        const w = (x.val / dist.total) * 100;
        return `<div title="${esc(x.label)}: ${x.val}" style="width:${w.toFixed(1)}%;background:${x.color}" class="h-full"></div>`;
      })
      .join('');
    return (
      `<div class="h-4 rounded-full overflow-hidden flex" style="background:var(--line)">${bar}</div>` +
      `<div class="grid grid-cols-2 gap-2 mt-3 text-xs">` +
      items
        .map(
          (x) =>
            `<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border" style="border-color:var(--line)">` +
            `<span class="flex items-center gap-1.5"><span style="width:9px;height:9px;border-radius:3px;background:${x.color};display:inline-block"></span>${esc(x.label)}</span>` +
            `<strong>${x.val}</strong></div>`
        )
        .join('') +
      `</div>`
    );
  }

  function renderWeeklyChart(days) {
    if (!days || !days.length) return '<p class="m-0 text-sm" style="color:var(--muted)">Belum ada aktivitas mingguan.</p>';
    const maxQ = Math.max(5, ...days.map((d) => Number(d.questions) || 0));
    const bars = days
      .map((d) => {
        const h = Math.round(((Number(d.questions) || 0) / maxQ) * 100);
        return (
          `<div class="flex flex-col items-center gap-1 flex-1 min-w-0">` +
          `<div class="text-[11px] font-bold" style="color:var(--muted)">${d.questions}</div>` +
          `<div class="w-full h-24 rounded-lg flex items-end overflow-hidden" style="background:var(--bg);border:1px solid var(--line)">` +
          `<div style="width:100%;height:${Math.max(d.questions > 0 ? 10 : 0, h)}%;background:var(--em)"></div></div>` +
          `<div class="text-[11px] font-bold" style="color:var(--muted)">${esc(d.label)}</div></div>`
        );
      })
      .join('');
    return `<div class="flex items-end gap-2">${bars}</div>`;
  }

  function renderScoreRing(pct, size = 104, label = 'CAPAIAN') {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    const r = 42, c = 2 * Math.PI * r, off = c - (p / 100) * c;
    return (
      `<svg viewBox="0 0 110 110" width="${size}" height="${size}" class="shrink-0" role="img" aria-label="${label} ${p} persen">` +
      `<circle cx="55" cy="55" r="${r}" fill="none" stroke="var(--line)" stroke-width="9"/>` +
      `<circle cx="55" cy="55" r="${r}" fill="none" stroke="var(--em)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 55 55)"/>` +
      `<text x="55" y="54" text-anchor="middle" font-size="20" font-weight="800" fill="currentColor">${p}%</text>` +
      `<text x="55" y="70" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" fill-opacity="0.6">${esc(label)}</text></svg>`
    );
  }

  // ---------- Load & Render Analytics (Ringkasan + Analisis) ----------
  async function loadAnalytics() {
    const res = await apiReq(`/api/results/analytics?program=${encodeURIComponent(state.program)}&range=${encodeURIComponent(state.range)}`);
    if (!res.ok) {
      if (res.status === 401) {
        showStatus('Masuk untuk melihat analitik personal, atau coba Latihan Gratis terlebih dahulu.');
        renderEmptyOverview();
        return;
      }
      showStatus(res.data.error || 'Gagal memuat analitik belajar.', true);
      return;
    }
    showStatus('');
    state.analytics = res.data;
    renderOverview(res.data);
    renderAnalysisTab(res.data);
    loadRecentList();
  }

  function renderEmptyOverview() {
    $('ovKpiGrid').innerHTML =
      ['Skor Terakhir', 'Akurasi', 'Sesi Latihan', 'Sesi Ujian', 'Streak']
        .map((l) => `<div class="la-card p-4"><div class="text-xs font-semibold" style="color:var(--muted)">${l}</div><div class="text-xl font-extrabold mt-1">—</div></div>`)
        .join('');
    $('ovTrendChart').innerHTML = '<p class="text-sm m-0" style="color:var(--muted)">Belum ada data pada akun ini.</p>';
    $('ovTargetBox').innerHTML = '<p class="text-xs m-0" style="color:var(--muted)">Target belajar muncul setelah kamu masuk.</p>';
    $('ovDistChart').innerHTML = '<p class="text-sm m-0" style="color:var(--muted)">Belum ada jawaban tercatat.</p>';
    $('ovWeeklyChart').innerHTML = '<p class="text-sm m-0" style="color:var(--muted)">Belum ada aktivitas mingguan.</p>';
    $('ovRecList').innerHTML = `<a href="/latihan?program=${esc(state.program)}" class="la-card p-4 no-underline"><strong class="text-sm" style="color:var(--ink)">Mulai Latihan Gratis →</strong></a>`;
    $('ovRecentList').innerHTML = '';
  }

  function renderOverview(data) {
    const ov = data.overview || {};
    const tp = ov.targetProgress || {};
    const cards = [
      { label: 'Skor Terakhir', value: ov.latestScore ? ov.latestScore.label : '—', sub: ov.latestScore ? `${ov.latestScore.pct}%` : 'Belum ada sesi' },
      { label: 'Tertinggi Sebanding', value: ov.highestComparableScore ? ov.highestComparableScore.label : '—', sub: ov.averageComparableScore ? `Rata-rata ${ov.averageComparableScore.pct}%` : 'Skala sama' },
      { label: 'Akurasi Jawaban', value: ov.accuracyPct !== null ? `${ov.accuracyPct}%` : '—', sub: `${ov.totalAnsweredQuestions || 0} soal dijawab` },
      { label: 'Sesi Latihan / Ujian', value: `${ov.completedPracticeSessions || 0} / ${ov.completedExams || 0}`, sub: `${ov.totalLearningActivities || 0} materi dibaca` },
      { label: 'Streak & Durasi', value: `${ov.streakDays || 0} hari`, sub: ov.totalStudyLabel || 'Data waktu belum tersedia' },
    ];
    $('ovKpiGrid').innerHTML = cards
      .map(
        (c) =>
          `<div class="la-card p-4 min-w-0">` +
          `<div class="text-xs font-semibold" style="color:var(--muted)">${esc(c.label)}</div>` +
          `<div class="text-lg md:text-xl font-extrabold mt-1 truncate">${esc(c.value)}</div>` +
          `<div class="text-[11px] mt-0.5 truncate" style="color:var(--muted)">${esc(c.sub)}</div></div>`
      )
      .join('');

    const notice = $('ovInsufficientNotice');
    if (notice) {
      if (data.insufficientData) {
        notice.hidden = false;
        notice.innerHTML = '<strong>Catatan Data:</strong> ' + (data.hasData
          ? 'Jumlah sesi masih sedikit sehingga analisis lanjutan belum final. Selesaikan minimal 2 sesi (5+ soal) agar tren dan rekomendasi makin akurat.'
          : 'Belum ada riwayat pada program &amp; rentang waktu ini. Mulai satu sesi latihan untuk melihat grafik progresmu.');
      } else {
        notice.hidden = true;
      }
    }

    $('ovTrendChart').innerHTML = renderLineChart(data.charts && data.charts.scoreProgression);
    $('ovDistChart').innerHTML = renderDistributionChart(data.charts && data.charts.answerDistribution);
    $('ovWeeklyChart').innerHTML = renderWeeklyChart(data.charts && data.charts.weeklyActivity);

    $('ovTargetBox').innerHTML =
      `<div class="flex items-center gap-3">` +
      renderScoreRing(tp.dailyPct || 0, 92, 'HARIAN') +
      `<div class="min-w-0 text-xs grid gap-1">` +
      `<div class="font-extrabold text-sm">${tp.todayAnswered || 0} / ${tp.dailyGoal || 10} soal hari ini</div>` +
      `<div style="color:var(--muted)">${esc(tp.targetScoreNote || 'Target pribadi')}</div>` +
      (tp.targetScore && tp.targetScorePct !== null
        ? `<div class="mt-1 font-bold" style="color:var(--em)">Target Skor ${tp.targetScore}: ${tp.targetScorePct}% tercapai</div>`
        : '') +
      `</div></div>`;

    const recs = data.recommendations || [];
    $('ovRecList').innerHTML = recs.length
      ? recs
          .map(
            (r) =>
              `<div class="p-3.5 rounded-xl border flex flex-col gap-2" style="border-color:var(--line);background:var(--bg)">` +
              `<div class="text-sm font-extrabold">${esc(r.title)}</div>` +
              `<p class="text-xs m-0 flex-1" style="color:var(--muted)">${esc(r.reason)}</p>` +
              `<a href="${esc(r.href)}" class="la-btn la-btn-sm la-btn-primary self-start">${esc(r.ctaLabel)}</a></div>`
          )
          .join('')
      : '<p class="text-sm m-0" style="color:var(--muted)">Belum ada rekomendasi khusus.</p>';
  }

  function renderAnalysisTab(data) {
    const ps = data.programSpecific || {};
    const psBox = $('programSpecificBox');
    if (ps.type === 'school') {
      psBox.innerHTML =
        `<div class="flex flex-wrap items-center justify-between gap-2 mb-2">` +
        `<h2 class="text-base font-extrabold m-0">Raporku — ${esc(ps.levelLabel)} Kelas ${esc(ps.grade)}</h2>` +
        `<a href="/api/reports/school-pdf?period=semua" target="_blank" rel="noopener" class="la-btn la-btn-sm la-btn-primary no-print">Unduh PDF Raporku</a></div>` +
        `<p class="text-sm m-0 mb-3">${esc(ps.parentSummary)}</p>` +
        `<div class="grid sm:grid-cols-2 gap-3 text-xs">` +
        `<div class="p-3 rounded-xl" style="background:var(--em-soft)"><strong>Hal yang Sudah Baik:</strong><ul class="mt-1 pl-4 m-0">${(ps.achievements || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>` +
        `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><strong>Topik untuk Diulangi:</strong><ul class="mt-1 pl-4 m-0">${(ps.topicsToReview || []).length ? ps.topicsToReview.map((a) => `<li>${esc(a)}</li>`).join('') : '<li>Semua topik yang dicoba berjalan baik!</li>'}</ul></div></div>` +
        `<p class="text-[11px] m-0 mt-3 italic" style="color:var(--muted)">${esc(ps.disclaimer)}</p>`;
    } else {
      const secs = ps.sections || [];
      psBox.innerHTML =
        `<h2 class="text-base font-extrabold m-0 mb-2">${ps.type === 'pppk' ? 'Rincian Kompetensi PPPK' : 'Rincian SKD CPNS (TWK · TIU · TKP)'}</h2>` +
        `<div class="grid sm:grid-cols-${Math.min(4, Math.max(1, secs.length))} gap-3">` +
        secs
          .map(
            (s) =>
              `<div class="p-3.5 rounded-xl border" style="border-color:var(--line);background:var(--bg)">` +
              `<div class="text-xs font-extrabold" style="color:var(--muted)">${esc(s.category)}</div>` +
              `<div class="text-xl font-extrabold mt-1">${s.score}/${s.maxScore || 0} <span class="text-xs font-bold" style="color:var(--em)">(${s.pct}%)</span></div>` +
              `<div class="text-[11px] mt-1" style="color:var(--muted)">` +
              (s.isWeighted ? `Bobot positif: ${s.partialWeighted || 0} · Maks: ${s.correct || 0}` : `Benar: ${s.correct || 0} · Salah: ${s.incorrect || 0}`) +
              (s.passingRef ? ` · Acuan 2024*: ${s.passingRef}` : '') +
              `</div></div>`
          )
          .join('') +
        `</div>` +
        (ps.tkpNote ? `<p class="text-xs m-0 mt-2.5" style="color:var(--muted)">${esc(ps.tkpNote)}</p>` : '') +
        `<p class="text-[11px] m-0 mt-2 italic" style="color:var(--muted)">*${esc(ps.disclaimer || '')}</p>`;
    }

    $('anBarChart').innerHTML = renderBarChart(data.charts && data.charts.categoryComparison);
    $('anRadarChart').innerHTML = renderRadarChart(data.charts && data.charts.competencyRadar);

    const hm = (data.charts && data.charts.topicMasteryHeatmap) || [];
    $('anHeatmapGrid').innerHTML = hm.length
      ? hm
          .map((t) => {
            const cls = t.pct >= 80 ? 'heat-strong' : t.pct >= 60 ? 'heat-mid' : 'heat-weak';
            const lbl = t.pct >= 80 ? 'Kuat' : t.pct >= 60 ? 'Berkembang' : 'Perlu Latihan';
            return `<div class="heat-cell ${cls}"><div class="text-xs font-extrabold truncate">${esc(t.category)} · ${esc(t.subcategory)}</div><div class="flex items-center justify-between text-xs mt-1"><strong>${t.pct}%</strong><span>${lbl} (${t.answered} soal)</span></div></div>`;
          })
          .join('')
      : '<p class="text-sm m-0 col-span-full" style="color:var(--muted)">Belum ada data subtopik pada rentang ini.</p>';

    const tm = data.timeManagement || {};
    $('anTimeBox').innerHTML = !tm.hasTimingData
      ? `<p class="text-sm m-0" style="color:var(--muted)">${esc(tm.note || 'Data waktu belum tersedia.')}</p>`
      : `<div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">` +
        `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div>Total Durasi</div><strong class="text-base block mt-0.5">${esc(tm.totalDurationLabel || '—')}</strong></div>` +
        `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div>Rata-rata / Soal</div><strong class="text-base block mt-0.5">${esc(tm.avgSecLabel || '—')}</strong></div>` +
        `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div>Efisiensi Waktu</div><strong class="text-base block mt-0.5" style="color:var(--em)">${tm.efficiencyPct !== null ? tm.efficiencyPct + '%' : '—'}</strong></div>` +
        `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div>Ritme Anjuran</div><strong class="text-base block mt-0.5">≤ ${tm.recommendedPacingSec || 60} dtk/soal</strong></div></div>` +
        (tm.slowestQuestion ? `<p class="text-xs m-0 mt-2" style="color:var(--muted)">Paling lama: <strong>${esc(tm.slowestQuestion.category)}</strong> (${tm.slowestQuestion.sec} dtk) · Paling cepat: <strong>${esc(tm.fastestQuestion.category)}</strong> (${tm.fastestQuestion.sec} dtk) · Kosong: <strong>${tm.unansweredCount}</strong> soal.</p>` : '');
  }

  // ---------- History Lists (Practice vs Exam separated) ----------
  async function loadRecentList() {
    const res = await apiReq(`/api/results/attempts?program=${encodeURIComponent(state.program)}&page=1&pageSize=5`);
    if (!res.ok) return;
    const items = res.data.items || [];
    state.allAttempts = items;
    $('ovRecentList').innerHTML = items.length
      ? items
          .map(
            (a) =>
              `<div class="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2" style="border-color:var(--line)">` +
              `<div class="min-w-0"><div class="text-sm font-bold truncate">${esc(a.title)}</div>` +
              `<div class="text-xs" style="color:var(--muted)">${esc(a.dayKey)} · ${a.mode === 'exam' ? 'Ujian' : 'Latihan'} · ${a.answeredCount} soal · ${esc(a.durationLabel)}</div></div>` +
              `<div class="flex items-center gap-2"><strong class="text-sm" style="color:var(--em)">${a.totalScore}/${a.maxPossible} (${a.percentage}%)</strong>` +
              `<a href="/hasil?attempt=${encodeURIComponent(a.id)}&program=${encodeURIComponent(a.program)}" class="la-btn la-btn-sm">Detail</a></div></div>`
          )
          .join('')
      : '<p class="text-sm m-0" style="color:var(--muted)">Belum ada sesi yang selesai.</p>';
  }

  async function loadAttemptsList(kind) {
    const isLat = kind === 'latihan';
    const page = isLat ? state.latPage : state.ujPage;
    const q = new URLSearchParams({
      program: state.program,
      mode: isLat ? 'latihan' : 'exam',
      page: String(page),
      pageSize: '10',
      sort: (isLat ? $('latSort') : $('ujSort')).value || 'latest',
      search: (isLat ? $('latSearch') : $('ujSearch')).value || '',
    });
    if (isLat && $('latCategory').value !== 'all') q.set('category', $('latCategory').value);
    if (!isLat && $('ujRange').value !== 'all') q.set('range', $('ujRange').value);

    const res = await apiReq(`/api/results/attempts?${q.toString()}`);
    const tbody = isLat ? $('latTableBody') : $('ujTableBody');
    const mob = isLat ? $('latMobileList') : $('ujMobileList');
    const pag = isLat ? $('latPagination') : $('ujPagination');
    if (!res.ok) {
      tbody.innerHTML = `<tr><td colspan="5" class="p-4 text-center text-sm" style="color:var(--muted)">${esc(res.data.error || 'Masuk untuk melihat riwayat.')}</td></tr>`;
      mob.innerHTML = `<p class="text-sm m-0">${esc(res.data.error || 'Masuk untuk melihat riwayat.')}</p>`;
      pag.innerHTML = '';
      return;
    }
    const items = res.data.items || [];
    if (!items.length) {
      const emptyMsg = isLat ? 'Belum ada riwayat latihan pada filter ini.' : 'Belum ada riwayat ujian selesai pada filter ini.';
      tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-sm" style="color:var(--muted)">${emptyMsg}</td></tr>`;
      mob.innerHTML = `<p class="text-sm text-center m-0 py-4" style="color:var(--muted)">${emptyMsg}</p>`;
      pag.innerHTML = '';
      return;
    }
    tbody.innerHTML = items
      .map(
        (a) =>
          `<tr class="border-t" style="border-color:var(--line)">` +
          `<td class="p-3"><div class="font-bold">${esc(a.title)}</div><div class="text-xs" style="color:var(--muted)">${esc(a.dayKey)} · ${esc(a.id)}</div></td>` +
          `<td class="p-3 text-xs">${isLat ? `${a.answeredCount} soal` : esc(a.program.toUpperCase())}</td>` +
          `<td class="p-3 font-extrabold" style="color:var(--em)">${a.totalScore}/${a.maxPossible} (${a.percentage}%)</td>` +
          `<td class="p-3 text-xs" style="color:var(--muted)">${esc(a.durationLabel)}</td>` +
          `<td class="p-3 text-right whitespace-nowrap"><a href="/hasil?attempt=${encodeURIComponent(a.id)}&program=${encodeURIComponent(a.program)}" class="la-btn la-btn-sm">Lihat Detail</a></td></tr>`
      )
      .join('');
    mob.innerHTML = items
      .map(
        (a) =>
          `<div class="p-3 rounded-xl border grid gap-2" style="border-color:var(--line)">` +
          `<div class="flex justify-between gap-2"><strong class="text-sm">${esc(a.title)}</strong><strong class="text-sm shrink-0" style="color:var(--em)">${a.percentage}%</strong></div>` +
          `<div class="text-xs" style="color:var(--muted)">${esc(a.dayKey)} · ${a.totalScore}/${a.maxPossible} · ${esc(a.durationLabel)}</div>` +
          `<a href="/hasil?attempt=${encodeURIComponent(a.id)}&program=${encodeURIComponent(a.program)}" class="la-btn la-btn-sm">Lihat Detail</a></div>`
      )
      .join('');
    pag.innerHTML =
      `<span>Halaman ${res.data.page} dari ${res.data.totalPages} (${res.data.total} sesi)</span>` +
      `<div class="flex gap-2">` +
      `<button type="button" class="la-btn la-btn-sm" ${res.data.page <= 1 ? 'disabled' : ''} data-pg="${kind}:${res.data.page - 1}">Sebelumnya</button>` +
      `<button type="button" class="la-btn la-btn-sm" ${res.data.page >= res.data.totalPages ? 'disabled' : ''} data-pg="${kind}:${res.data.page + 1}">Berikutnya</button></div>`;
    pag.querySelectorAll('[data-pg]').forEach((b) => {
      b.addEventListener('click', () => {
        const [k, p] = b.getAttribute('data-pg').split(':');
        if (k === 'latihan') state.latPage = Number(p);
        else state.ujPage = Number(p);
        loadAttemptsList(k);
      });
    });
  }

  // ---------- Comparison Tool ----------
  async function loadCompareList() {
    const res = await apiReq(`/api/results/attempts?program=${encodeURIComponent(state.program)}&page=1&pageSize=20`);
    const box = $('comparePickList');
    if (!res.ok || !(res.data.items || []).length) {
      box.innerHTML = '<p class="text-xs m-0" style="color:var(--muted)">Selesaikan minimal 2 sesi untuk membandingkan perkembangan nilai.</p>';
      return;
    }
    box.innerHTML = res.data.items
      .map(
        (a) =>
          `<label class="p-2.5 rounded-xl border flex items-start gap-2 cursor-pointer text-xs" style="border-color:var(--line)">` +
          `<input type="checkbox" value="${esc(a.id)}" class="mt-0.5 cmp-chk">` +
          `<span class="min-w-0"><strong class="block truncate">${esc(a.title)}</strong>` +
          `<span style="color:var(--muted)">${esc(a.dayKey)} · ${a.totalScore}/${a.maxPossible} (${a.percentage}%)</span></span></label>`
      )
      .join('');
  }

  async function runComparison() {
    const ids = Array.from(document.querySelectorAll('.cmp-chk:checked')).map((el) => el.value);
    const out = $('compareResultBox');
    const pdfBtn = $('dlComparePdfBtn');
    if (ids.length < 2) {
      out.innerHTML = '<p class="text-xs font-semibold m-0" style="color:#b42318">Pilih minimal 2 percobaan untuk dibandingkan.</p>';
      pdfBtn.hidden = true;
      return;
    }
    const res = await apiReq('/api/results/compare', { method: 'POST', body: JSON.stringify({ attemptIds: ids }) });
    if (!res.ok) {
      out.innerHTML = `<p class="text-xs font-semibold m-0" style="color:#b42318">${esc(res.data.error)}</p>`;
      pdfBtn.hidden = true;
      return;
    }
    const d = res.data;
    state.compareIds = [d.baseline.id, d.latest.id];
    pdfBtn.hidden = false;
    const pSign = d.pointDiff >= 0 ? '+' : '';
    const ppSign = d.pctPointDiff >= 0 ? '+' : '';
    out.innerHTML =
      `<div class="grid sm:grid-cols-3 gap-2 mb-3 text-xs">` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)">Awal: <strong class="block text-sm mt-0.5">${d.baseline.totalScore}/${d.baseline.maxPossible} (${d.baseline.percentage}%)</strong></div>` +
      `<div class="p-3 rounded-xl border" style="border-color:var(--line)">Terbaru: <strong class="block text-sm mt-0.5">${d.latest.totalScore}/${d.latest.maxPossible} (${d.latest.percentage}%)</strong></div>` +
      `<div class="p-3 rounded-xl" style="background:var(--em-soft)">Perubahan: <strong class="block text-sm mt-0.5" style="color:var(--em)">${pSign}${d.pointDiff} poin (${ppSign}${d.pctPointDiff} pp)</strong></div></div>` +
      `<div class="grid gap-1.5 text-xs">${(d.categoryDeltas || []).map((c) => `<div class="flex justify-between p-2 rounded-lg border" style="border-color:var(--line)"><strong>${esc(c.category)}</strong><span>${c.baselinePct}% → ${c.latestPct}% (<strong style="color:${c.pctPointDiff >= 0 ? 'var(--em)' : '#b42318'}">${c.pctPointDiff >= 0 ? '+' : ''}${c.pctPointDiff} pp</strong>)</span></div>`).join('')}</div>`;
  }

  // ---------- Mistake Notebook (H+1..H+30) ----------
  async function loadMistakes() {
    const q = new URLSearchParams({
      program: state.program,
      category: $('mstCategory').value || 'all',
      status: $('mstStatus').value || 'all',
      search: $('mstSearch').value || '',
    });
    const res = await apiReq(`/api/results/mistakes?${q.toString()}`);
    if (!res.ok) {
      $('mistakeListBox').innerHTML = `<div class="la-card p-5 text-sm" style="color:var(--muted)">${esc(res.data.error || 'Masuk untuk membuka Buku Kesalahan.')}</div>`;
      return;
    }
    const { items = [], summary = {}, filtersAvailable = {}, dueCount = 0 } = res.data;
    $('mistakeRetryAllLink').href = `/latihan?program=${encodeURIComponent(state.program)}&mode=ulang`;

    const curCat = $('mstCategory').value;
    $('mstCategory').innerHTML = `<option value="all">Semua Kategori</option>` +
      (filtersAvailable.categories || []).map((c) => `<option value="${esc(c)}"${c === curCat ? ' selected' : ''}>${esc(c)}</option>`).join('');

    $('mistakeSummaryStrip').innerHTML = [
      { label: 'Jatuh Tempo', val: dueCount, color: '#b42318' },
      { label: 'Perlu Diulang', val: (summary.belum_dipelajari || 0) + (summary.perlu_diulang || 0), color: '#92400e' },
      { label: 'Sudah Dipahami', val: summary.sudah_dipahami || 0, color: 'var(--em)' },
      { label: 'Dikuasai (H+30)', val: summary.dikuasai || 0, color: 'var(--navy)' },
    ]
      .map((s) => `<div class="p-3 rounded-xl border" style="border-color:var(--line);background:var(--bg)"><div class="text-[11px] font-semibold" style="color:var(--muted)">${s.label}</div><div class="text-lg font-extrabold" style="color:${s.color}">${s.val}</div></div>`)
      .join('');

    if (!items.length) {
      $('mistakeListBox').innerHTML = `<div class="la-card p-6 text-center text-sm" style="color:var(--muted)">Tidak ada soal dalam Buku Kesalahan pada filter ini. Hebat — terus jaga konsistensi!</div>`;
      return;
    }

    $('mistakeListBox').innerHTML = items
      .map(
        (it) =>
          `<article class="la-card p-4 md:p-5 grid gap-2.5">` +
          `<div class="flex flex-wrap items-center justify-between gap-2">` +
          `<div class="flex flex-wrap items-center gap-1.5 text-xs">` +
          `<span class="la-tag" style="background:var(--em-soft);color:var(--em)">${esc(it.category)} · ${esc(it.topic)}</span>` +
          `<span class="la-tag" style="background:var(--bg);border:1px solid var(--line)">${esc(it.intervalLabel)} · ${esc(it.nextReviewDate)}</span>` +
          (it.isPartialWeighted ? `<span class="la-tag" style="background:#fffbeb;color:#92400e">Bobot Positif (${it.userScore}/${it.maxScore})</span>` : '') +
          (it.isDue ? `<span class="la-tag" style="background:#fef2f2;color:#991b1b">Jatuh Tempo</span>` : '') +
          `</div>` +
          `<select class="la-input text-xs font-bold py-1 min-h-[34px] mst-status-sel" style="width:auto" data-qid="${esc(it.questionId)}" data-prog="${esc(it.program)}">` +
          `<option value="belum_dipelajari"${it.status === 'belum_dipelajari' ? ' selected' : ''}>Belum Dipelajari</option>` +
          `<option value="perlu_diulang"${it.status === 'perlu_diulang' ? ' selected' : ''}>Perlu Diulang (H+1)</option>` +
          `<option value="sudah_dipahami"${it.status === 'sudah_dipahami' ? ' selected' : ''}>Sudah Dipahami (H+3/7/14)</option>` +
          `<option value="dikuasai"${it.status === 'dikuasai' ? ' selected' : ''}>Dikuasai (H+30)</option></select></div>` +
          `<div class="text-sm font-bold leading-snug">${esc(it.prompt)}</div>` +
          `<div class="grid sm:grid-cols-2 gap-2 text-xs">` +
          `<div class="p-2.5 rounded-lg border" style="border-color:var(--line)"><strong>Jawabanmu:</strong> ${esc(it.userAnswerLabel)}</div>` +
          `<div class="p-2.5 rounded-lg" style="background:var(--em-soft)"><strong>Kunci Terbaik:</strong> ${esc(it.correctAnswerLabel)}</div></div>` +
          `<details class="text-xs"><summary class="cursor-pointer font-bold" style="color:var(--em)">Lihat Pembahasan &amp; Jebakan Umum</summary>` +
          `<div class="mt-2 p-3 rounded-lg grid gap-1.5" style="background:var(--bg);border:1px solid var(--line)">` +
          `<div><strong>Pembahasan:</strong> ${esc(it.explanation)}</div>` +
          (it.simpleExplanation && it.simpleExplanation !== it.explanation ? `<div><strong>Penjelasan Sederhana:</strong> ${esc(it.simpleExplanation)}</div>` : '') +
          `<div><strong>Kesalahan Umum:</strong> ${esc(it.commonMistake)}</div>` +
          (it.note ? `<div><strong>Catatanmu:</strong> ${esc(it.note)}</div>` : '') +
          `</div></details>` +
          `<div class="flex flex-wrap gap-2 pt-1 no-print">` +
          `<a href="${esc(it.retryHref)}" class="la-btn la-btn-sm la-btn-primary">Coba Ulang</a>` +
          `<a href="${esc(it.similarHref)}" class="la-btn la-btn-sm">Latihan Serupa</a></div></article>`
      )
      .join('');

    document.querySelectorAll('.mst-status-sel').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const qid = sel.getAttribute('data-qid');
        const prog = sel.getAttribute('data-prog');
        const upd = await apiReq(`/api/results/mistakes/${encodeURIComponent(qid)}/status`, {
          method: 'POST',
          body: JSON.stringify({ program: prog, status: sel.value }),
        });
        if (!upd.ok) showStatus(upd.data.error || 'Gagal memperbarui status.', true);
        else {
          showStatus(`Status diperbarui ke "${upd.data.statusLabel}". Ulasan berikutnya: ${upd.data.nextReviewDate} (${upd.data.intervalLabel}).`);
          loadMistakes();
        }
      });
    });
  }

  // ---------- Configurable 7/14/30-Day Personal Learning Plan ----------
  async function loadStudyPlan() {
    const res = await apiReq(`/api/results/plan?program=${encodeURIComponent(state.program)}`);
    if (!res.ok || !res.data.plan) {
      $('planMetaBar').textContent = 'Masuk untuk menyimpan dan menyesuaikan rencana belajar pribadi.';
      $('planDaysList').innerHTML = '';
      return;
    }
    state.plan = res.data.plan;
    renderStudyPlan(res.data.plan);
  }

  function renderStudyPlan(plan) {
    $('planDurationSel').value = String(plan.durationDays || 7);
    $('planMinutesSel').value = String(plan.dailyMinutes || 30);
    const pauseBtn = $('planPauseBtn');
    pauseBtn.textContent = plan.status === 'paused' ? 'Lanjutkan' : 'Jeda';
    const done = (plan.days || []).filter((d) => d.completed).length;
    const total = (plan.days || []).length || 1;
    $('planMetaBar').textContent =
      `Status: ${plan.status === 'paused' ? 'Dijeda' : 'Aktif'} · ${done}/${total} hari selesai · ${plan.weeklyEvaluation || ''}`;
    $('planDaysList').innerHTML = (plan.days || [])
      .map(
        (d) =>
          `<div class="p-3 rounded-xl border grid gap-1.5" style="border-color:${d.completed ? 'var(--em)' : 'var(--line)'};background:${d.completed ? 'var(--em-soft)' : 'var(--bg)'}">` +
          `<div class="flex items-center justify-between gap-2">` +
          `<label class="flex items-center gap-2 text-xs font-extrabold cursor-pointer"><input type="checkbox" class="plan-day-chk" data-day="${d.dayNumber}" ${d.completed ? 'checked' : ''}> ${esc(d.label)} · ${esc(d.focus)}</label>` +
          `<span class="text-[11px] font-bold" style="color:var(--em)">${d.targetMin} mnt</span></div>` +
          `<p class="text-[11.5px] m-0" style="color:var(--muted)">${esc(d.materialSuggestion)} (${d.practiceQty} soal)</p>` +
          `<a href="${esc(d.href)}" class="text-[11.5px] font-bold no-underline" style="color:var(--em)">Buka Tugas →</a></div>`
      )
      .join('');
    document.querySelectorAll('.plan-day-chk').forEach((chk) => {
      chk.addEventListener('change', async () => {
        const res = await apiReq('/api/results/plan', {
          method: 'POST',
          body: JSON.stringify({ program: state.program, action: 'toggle_day', dayNumber: Number(chk.getAttribute('data-day')), completed: chk.checked }),
        });
        if (res.ok && res.data.plan) renderStudyPlan(res.data.plan);
      });
    });
  }

  // ---------- Attempt Detail View ----------
  async function loadAttemptDetail(id) {
    $('hasilOverviewShell').hidden = true;
    const box = $('attemptDetailView');
    box.hidden = false;
    box.innerHTML = '<div class="la-card p-6 text-sm">Memuat rincian hasil ujian…</div>';
    const res = await apiReq(`/api/results/attempts/${encodeURIComponent(id)}`);
    if (!res.ok) {
      box.innerHTML = `<div class="la-card p-6 grid gap-3"><h2 class="text-base font-extrabold m-0">Hasil Tidak Dapat Dibuka</h2><p class="text-sm m-0" style="color:var(--muted)">${esc(res.data.error)}</p><a href="/hasil?program=${encodeURIComponent(state.program)}" class="la-btn self-start">Kembali ke Hasil</a></div>`;
      return;
    }
    const a = res.data.attempt;
    state.selectedPdfAttemptId = a.id;
    state.program = a.program;
    const cats = a.categories || [];
    box.innerHTML =
      `<div class="flex flex-wrap items-center justify-between gap-2 no-print">` +
      `<a href="/hasil?program=${encodeURIComponent(a.program)}" class="la-btn la-btn-sm">← Kembali</a>` +
      `<div class="flex flex-wrap gap-2">` +
      `<button type="button" class="la-btn la-btn-sm" id="detPrintColor">Cetak Hasil</button>` +
      `<button type="button" class="la-btn la-btn-sm" id="detPrintBw">Cetak Hitam Putih</button>` +
      `<button type="button" class="la-btn la-btn-sm la-btn-primary" id="detPdfBtn">Unduh PDF</button></div></div>` +
      `<div class="la-card p-5 md:p-6 flex flex-wrap items-center gap-5">` +
      renderScoreRing(a.percentage, 114, 'SKOR') +
      `<div class="min-w-0 flex-1 grid gap-1">` +
      `<div class="text-xs font-extrabold uppercase" style="color:var(--em)">${esc(a.program.toUpperCase())} · ${esc(a.dayKey)} (WIB)</div>` +
      `<h1 class="text-xl md:text-2xl font-extrabold m-0">${esc(a.title)}</h1>` +
      `<div class="text-sm font-bold">${a.totalScore} / ${a.maxPossible} poin · ${a.correctCount} terbaik/benar · ${a.unansweredCount || 0} kosong · ${esc(a.durationLabel)}</div>` +
      `<div class="text-xs" style="color:var(--muted)">Peserta: ${esc(a.displayName)} · Kode: ${esc(a.id)}</div></div></div>` +
      `<div class="la-card p-5 grid gap-2">` +
      `<h2 class="text-base font-extrabold m-0">Rincian per Kategori</h2>` +
      cats.map((c) => `<div class="p-3 rounded-xl border flex flex-wrap justify-between gap-2 text-sm" style="border-color:var(--line)"><strong>${esc(c.category)}</strong><span>${c.score}/${c.maxScore} (${c.pct}%)${c.isWeighted ? ` · ${c.partialWeightedCount || 0} bobot positif` : ''}</span></div>`).join('') +
      `</div>` +
      `<div class="grid md:grid-cols-2 gap-4">` +
      `<div class="la-card p-5"><h3 class="text-sm font-extrabold m-0 mb-2" style="color:var(--em)">Kekuatan</h3><ul class="m-0 pl-4 text-xs grid gap-1">${(a.strengths || ['Terus tingkatkan latihan.']).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` +
      `<div class="la-card p-5"><h3 class="text-sm font-extrabold m-0 mb-2" style="color:#92400e">Perlu Ditingkatkan</h3><ul class="m-0 pl-4 text-xs grid gap-1">${(a.weaknesses || ['Tidak ada kelemahan menonjol.']).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div></div>` +
      `<div class="la-card p-5 flex flex-wrap gap-2 no-print">` +
      `<a href="/hasil?program=${encodeURIComponent(a.program)}&tab=kesalahan" class="la-btn la-btn-sm la-btn-primary">Lihat Pembahasan</a>` +
      `<a href="/latihan?program=${encodeURIComponent(a.program)}&mode=kelemahan" class="la-btn la-btn-sm">Latihan Kelemahan</a>` +
      `<a href="/latihan?program=${encodeURIComponent(a.program)}" class="la-btn la-btn-sm">Ulangi Latihan</a>` +
      `<a href="/hasil?program=${encodeURIComponent(a.program)}&tab=perbandingan" class="la-btn la-btn-sm">Bandingkan Nilai</a></div>`;

    $('detPrintColor')?.addEventListener('click', () => {
      document.body.classList.remove('print-bw');
      window.print();
    });
    $('detPrintBw')?.addEventListener('click', () => {
      document.body.classList.add('print-bw');
      window.print();
      setTimeout(() => document.body.classList.remove('print-bw'), 1200);
    });
    $('detPdfBtn')?.addEventListener('click', () => openPdfModal('ringkasan', a.id));
  }

  // ---------- PDF Modal & Download ----------
  function openPdfModal(type = 'ringkasan', attemptId = '') {
    if (attemptId) state.selectedPdfAttemptId = attemptId;
    if ($('pdfTypeSelect')) $('pdfTypeSelect').value = type;
    if ($('pdfModalStatus')) $('pdfModalStatus').hidden = true;
    $('pdfModal').showModal();
  }

  async function downloadPdf(type, bw = false, includeReview = false, extraIds = []) {
    const statusBox = $('pdfModalStatus');
    const setModalMsg = (msg, err = false) => {
      if (!statusBox) return;
      statusBox.hidden = false;
      statusBox.textContent = msg;
      statusBox.style.background = err ? '#fef2f2' : 'var(--em-soft)';
      statusBox.style.color = err ? '#991b1b' : 'var(--em)';
    };
    const params = new URLSearchParams({ type, program: state.program });
    if (bw) params.set('bw', '1');
    if (includeReview) params.set('includeReview', '1');
    if (type === 'perbandingan' && extraIds.length >= 2) {
      params.set('ids', extraIds.join(','));
    } else if (!['mingguan', 'bulanan'].includes(type)) {
      const aid = state.selectedPdfAttemptId || (state.allAttempts[0] && state.allAttempts[0].id) || '';
      if (!aid) {
        setModalMsg('Belum ada percobaan ujian yang bisa diunduh. Selesaikan 1 latihan terlebih dahulu.', true);
        return;
      }
      params.set('attemptId', aid);
    }

    setModalMsg('Menyiapkan file PDF A4…');
    const headers = {};
    if (window.LulusAjaShell && window.LulusAjaShell.getClientId) headers['X-LA-Client'] = window.LulusAjaShell.getClientId();
    try {
      const fb = window.LulusAjaFirebase;
      if (fb && typeof fb.getIdToken === 'function') {
        const tok = await fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
    } catch (_) {}

    const res = await fetch(`/api/reports/pdf?${params.toString()}`, { headers });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({ error: 'Gagal membuat PDF.' }));
      setModalMsg(errData.error || 'Gagal mengunduh PDF.', true);
      showStatus(errData.error || 'Gagal mengunduh PDF.', true);
      return;
    }
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const m = /filename="?([^";]+)"?/.exec(disp);
    const filename = (m && m[1]) || `LulusAja_Hasil_${state.program.toUpperCase()}.pdf`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setModalMsg(`PDF berhasil diunduh: ${filename}`);
    showStatus(`PDF berhasil diunduh: ${filename}`);
  }

  // ---------- Wire Events & Bootstrap ----------
  function initEvents() {
    document.querySelectorAll('[data-h-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-h-tab')));
    });
    document.querySelectorAll('[data-h-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.range = btn.getAttribute('data-h-range');
        document.querySelectorAll('[data-h-range]').forEach((b) => b.classList.toggle('active', b === btn));
        loadAnalytics();
      });
    });
    document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-goto-tab')));
    });
    document.querySelectorAll('[data-goto-compare]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab('analisis', 'compareSection'));
    });
    document.querySelectorAll('[data-dl-report]').forEach((btn) => {
      btn.addEventListener('click', () => openPdfModal(btn.getAttribute('data-dl-report')));
    });
    $('progFilter')?.addEventListener('change', (e) => {
      state.program = e.target.value;
      if (window.LulusAjaShell) window.LulusAjaShell.setActiveProgram(state.program);
      state.latPage = 1;
      state.ujPage = 1;
      loadAnalytics();
      if (state.tab === 'latihan') loadAttemptsList('latihan');
      if (state.tab === 'ujian') loadAttemptsList('ujian');
      if (state.tab === 'kesalahan') loadMistakes();
      if (state.tab === 'laporan') loadStudyPlan();
    });
    $('latApplyBtn')?.addEventListener('click', () => { state.latPage = 1; loadAttemptsList('latihan'); });
    $('ujApplyBtn')?.addEventListener('click', () => { state.ujPage = 1; loadAttemptsList('ujian'); });
    $('mstApplyBtn')?.addEventListener('click', loadMistakes);
    $('runCompareBtn')?.addEventListener('click', runComparison);
    $('dlComparePdfBtn')?.addEventListener('click', () => downloadPdf('perbandingan', false, false, state.compareIds));
    $('openPdfModalBtn')?.addEventListener('click', () => openPdfModal('ringkasan'));
    $('pdfModalClose')?.addEventListener('click', () => $('pdfModal').close());
    $('pdfCancelBtn')?.addEventListener('click', () => $('pdfModal').close());
    $('pdfDownloadConfirmBtn')?.addEventListener('click', () => {
      downloadPdf($('pdfTypeSelect').value, $('pdfBwCheck').checked, $('pdfIncludeReviewCheck').checked);
    });
    $('planGenerateBtn')?.addEventListener('click', async () => {
      const res = await apiReq('/api/results/plan', {
        method: 'POST',
        body: JSON.stringify({ program: state.program, action: 'generate', durationDays: Number($('planDurationSel').value), dailyMinutes: Number($('planMinutesSel').value) }),
      });
      if (!res.ok) showStatus(res.data.error || 'Gagal membuat rencana belajar.', true);
      else {
        showStatus(`Rencana belajar ${res.data.plan.durationDays} hari berhasil diperbarui.`);
        renderStudyPlan(res.data.plan);
      }
    });
    $('planPauseBtn')?.addEventListener('click', async () => {
      const next = state.plan && state.plan.status === 'paused' ? 'active' : 'paused';
      const res = await apiReq('/api/results/plan', {
        method: 'POST',
        body: JSON.stringify({ program: state.program, action: 'status', status: next }),
      });
      if (res.ok && res.data.plan) renderStudyPlan(res.data.plan);
    });
  }

  async function boot() {
    const sp = new URLSearchParams(window.location.search);
    const prog = (window.LulusAjaShell && window.LulusAjaShell.getActiveProgram()) || sp.get('program') || 'cpns';
    state.program = ['cpns', 'pppk', 'school'].includes(prog) ? prog : 'cpns';
    if ($('progFilter')) $('progFilter').value = state.program;
    if ($('printMetaDate')) $('printMetaDate').textContent = new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long' });

    if (window.LulusAjaShell) {
      await window.LulusAjaShell.mount({ activeRoute: 'hasil', title: 'Hasil & Analisis', program: state.program });
    }
    initEvents();

    const attemptParam = sp.get('attempt') || sp.get('attemptId');
    if (attemptParam) {
      state.attemptId = attemptParam;
      await loadAttemptDetail(attemptParam);
      return;
    }

    const rawTab = sp.get('tab') || 'ringkasan';
    const scrollTarget = rawTab === 'perbandingan' ? 'compareSection' : '';
    await loadAnalytics();
    switchTab(rawTab, scrollTarget);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
