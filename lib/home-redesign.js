'use strict';

// LulusAja — Dedicated Public Homepage (/) Redesign Module
// Strictly presentation-only. Scoped under body.la-home / .lh-* selectors.
// Preserves all auth handlers, routes, quiz IDs, QRIS checkout triggers, and policy links.

const HOME_SVG = {
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  bank: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  timer: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6"/></svg>',
  chart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
  bulb: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>',
  target: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
  file: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  chevron: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  eye: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  calendar: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  crown: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7z"/><path d="M5 20h14"/></svg>',
};

const HOME_CSS_LINK = '<link id="la-home-redesign-css" rel="stylesheet" href="/assets/css/home-redesign.css?v=20261230b">';
const ONLINE_INLINE_CSS =
  '<style id="lh-online-inline-css">' +
  '.lh-online-wrap{position:fixed;left:16px;bottom:18px;z-index:880;font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif;}' +
  '.lh-online-btn{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 13px;border:0;border-radius:999px;background:linear-gradient(135deg,#047857 0%,#10b981 100%);color:#fff;font-size:12.5px;font-weight:700;letter-spacing:-.01em;cursor:pointer;box-shadow:0 6px 20px rgba(4,120,87,.32),0 1px 2px rgba(0,0,0,.1);font-variant-numeric:tabular-nums;transition:transform .14s ease,box-shadow .14s ease;}' +
  '.lh-online-btn:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(4,120,87,.4);}' +
  '.lh-online-btn:focus-visible{outline:2px solid #0B1F33;outline-offset:2px;}' +
  '.lh-online-dot{width:8px;height:8px;border-radius:999px;background:#ffffff;box-shadow:0 0 0 0 rgba(255,255,255,.75);animation:lhOnlinePulse 2s ease-out infinite;flex-shrink:0;}' +
  '@keyframes lhOnlinePulse{0%{box-shadow:0 0 0 0 rgba(255,255,255,.75);}70%{box-shadow:0 0 0 7px rgba(255,255,255,0);}100%{box-shadow:0 0 0 0 rgba(255,255,255,0);}}' +
  '.lh-online-pop{position:absolute;left:0;bottom:calc(100% + 10px);width:236px;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;box-shadow:0 18px 40px -12px rgba(11,31,51,.22);color:#0B1F33;display:grid;gap:8px;}' +
  '.lh-online-pop[hidden]{display:none !important;}' +
  '.lh-online-pop-head{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#047857;padding-bottom:6px;border-bottom:1px solid #f1f5f9;}' +
  '.lh-online-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;color:#475569;font-variant-numeric:tabular-nums;}' +
  '.lh-online-row strong{color:#0B1F33;font-weight:800;font-size:13.5px;}' +
  '.lh-online-row strong.is-em{color:#047857;}' +
  '.lh-online-pop-foot{font-size:11px;color:#64748b;padding-top:4px;border-top:1px solid #f1f5f9;line-height:1.35;}' +
  '@media(max-width:480px){.lh-online-wrap{left:12px;bottom:14px;}.lh-online-btn{height:34px;padding:0 11px;font-size:12px;}}' +
  '@media(prefers-reduced-motion:reduce){.lh-online-dot{animation:none !important;}.lh-online-btn{transition:none !important;}}' +
  '</style>';

function buildHeroSection() {
  return (
    `<section class="lh-hero" id="beranda">` +
    `<div class="lh-container lh-hero-grid">` +
    `<div>` +
    `<span class="lh-hero-kicker">Platform Belajar CPNS, PPPK &amp; Sekolah</span>` +
    `<h1>Belajar Lebih Terarah.<span>Raih Hasil Terbaik.</span></h1>` +
    `<p class="lh-hero-desc">Persiapkan CPNS, PPPK, dan ujian sekolah dengan latihan interaktif, pembahasan lengkap, serta analisis kemampuan personal.</p>` +
    `<div class="lh-hero-ctas">` +
    `<button type="button" class="lh-btn lh-btn-primary" data-action="register">Mulai Gratis →</button>` +
    `<a href="/?preview=gratis&amp;program=cpns" id="lhHeroTryBtn" class="lh-btn lh-btn-outline">Coba Latihan</a>` +
    `</div>` +
    `<ul class="lh-hero-trust">` +
    `<li>${HOME_SVG.check}<span>10 soal gratis</span></li>` +
    `<li>${HOME_SVG.check}<span>Tanpa kartu kredit</span></li>` +
    `<li>${HOME_SVG.check}<span>Akses dari HP</span></li>` +
    `</ul>` +
    `</div>` +
    `<div class="lh-preview" aria-label="Contoh tampilan dashboard belajar">` +
    `<div class="lh-preview-top">` +
    `<span class="lh-preview-label">Contoh Dashboard · Ilustrasi</span>` +
    `<div class="lh-seg" role="tablist" aria-label="Pilih contoh program">` +
    `<button type="button" class="is-active" data-lh-pv="cpns" role="tab" aria-selected="true">CPNS</button>` +
    `<button type="button" data-lh-pv="pppk" role="tab" aria-selected="false">PPPK</button>` +
    `<button type="button" data-lh-pv="school" role="tab" aria-selected="false">Sekolah</button>` +
    `</div></div>` +
    `<div class="lh-pv-score">` +
    `<div class="lh-pv-ring">` +
    `<svg width="78" height="78" viewBox="0 0 78 78" aria-hidden="true"><circle cx="39" cy="39" r="33" fill="none" stroke="#e2e8f0" stroke-width="7"/><circle id="lhPvArc" cx="39" cy="39" r="33" fill="none" stroke="#047857" stroke-width="7" stroke-linecap="round" stroke-dasharray="207.3" stroke-dashoffset="47.1"/></svg>` +
    `<div class="lh-pv-ring-val lh-num"><strong id="lhPvScoreVal">425</strong><small id="lhPvScoreMax">/ 550</small></div>` +
    `</div>` +
    `<div class="lh-pv-meta"><strong id="lhPvHeading">Ringkasan Simulasi SKD</strong><p id="lhPvDesc">Ilustrasi capaian latihan agar kamu bisa melihat format evaluasi sebelum mendaftar.</p></div>` +
    `</div>` +
    `<div class="lh-pv-bars lh-num" id="lhPvBars">` +
    `<div class="lh-pv-bar-row"><div class="lh-pv-bar-top"><span>TWK</span><span>110 / 150</span></div><div class="lh-pv-track"><div class="lh-pv-fill" style="width:73%;background:#047857"></div></div></div>` +
    `<div class="lh-pv-bar-row"><div class="lh-pv-bar-top"><span>TIU</span><span>125 / 175</span></div><div class="lh-pv-track"><div class="lh-pv-fill" style="width:71%;background:#2563EB"></div></div></div>` +
    `<div class="lh-pv-bar-row"><div class="lh-pv-bar-top"><span>TKP</span><span>190 / 225</span></div><div class="lh-pv-track"><div class="lh-pv-fill" style="width:84%;background:#7C3AED"></div></div></div>` +
    `</div>` +
    `<div class="lh-pv-foot"><span>Tren latihan (contoh)</span><svg width="110" height="24" viewBox="0 0 110 24" aria-hidden="true"><polyline points="2,20 26,15 50,17 74,9 106,4" fill="none" stroke="#047857" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="106" cy="4" r="3" fill="#047857"/></svg></div>` +
    `</div>` +
    `</div></section>`
  );
}

function buildOnlineFloatingWidget() {
  return (
    `<div class="lh-online-wrap" id="lhOnlineWrap">` +
    `<div class="lh-online-pop" id="lhOnlinePopover" role="dialog" aria-label="Ringkasan aktivitas langsung" hidden>` +
    `<div class="lh-online-pop-head"><span>Aktivitas Langsung</span><button type="button" id="lhOnlinePopClose" aria-label="Tutup" style="background:none;border:0;color:#64748b;font-size:16px;line-height:1;cursor:pointer;padding:0 2px;">×</button></div>` +
    `<div class="lh-online-row"><span>Sedang Online</span><strong class="is-em" id="lhPopOnline">1</strong></div>` +
    `<div class="lh-online-row"><span>Total Kunjungan</span><strong id="lhPopVisits">0</strong></div>` +
    `<div class="lh-online-row"><span>Pelanggan Aktif</span><strong id="lhPopSubs">0</strong></div>` +
    `<div class="lh-online-pop-foot">Data nyata dari sesi aktif saat ini.</div>` +
    `</div>` +
    `<button type="button" class="lh-online-btn" id="lhOnlineBtn" aria-expanded="false" aria-controls="lhOnlinePopover" aria-label="Lihat jumlah pengguna yang sedang online">` +
    `<span class="lh-online-dot" aria-hidden="true"></span>` +
    `<span id="lhOnlineCount">1 online</span>` +
    `</button>` +
    `</div>`
  );
}

function buildProgramsSection() {
  return (
    `<section class="lh-sec lh-sec-soft" id="program"><div class="lh-container">` +
    `<div class="lh-sec-head"><span class="lh-kicker">Tiga Jalur Belajar</span><h2>Pilih Program Belajarmu</h2><p>Temukan latihan yang sesuai dengan tujuanmu. Setiap program memiliki ruang belajar yang terpisah.</p></div>` +
    `<div class="lh-prog-grid">` +
    `<article class="lh-prog-card" data-accent="cpns">` +
    `<div class="lh-prog-top"><img src="/assets/logos/icon-cpns.svg" alt="Ikon CPNS" loading="lazy"><div><h3>Persiapan CPNS</h3><span class="lh-prog-accent">TWK · TIU · TKP</span></div></div>` +
    `<p>Kuasai TWK, TIU, dan TKP dengan latihan terarah dan simulasi CAT.</p>` +
    `<ul class="lh-prog-list"><li>${HOME_SVG.check}<span>Latihan SKD</span></li><li>${HOME_SVG.check}<span>Simulasi CAT</span></li><li>${HOME_SVG.check}<span>Analisis kemampuan</span></li></ul>` +
    `<div class="lh-prog-actions"><a class="lh-prog-go" href="/?auth=register&amp;program=cpns">Mulai CPNS →</a><a class="lh-prog-try" href="/?preview=gratis&amp;program=cpns">Coba Gratis</a></div>` +
    `</article>` +
    `<article class="lh-prog-card" data-accent="pppk">` +
    `<div class="lh-prog-top"><img src="/assets/logos/icon-pppk.svg" alt="Ikon PPPK" loading="lazy"><div><h3>Persiapan PPPK</h3><span class="lh-prog-accent">Guru · Teknis · Kesehatan</span></div></div>` +
    `<p>Pelajari kompetensi sesuai bidang dan persiapkan seleksimu dengan lebih percaya diri.</p>` +
    `<ul class="lh-prog-list"><li>${HOME_SVG.check}<span>Kompetensi teknis</span></li><li>${HOME_SVG.check}<span>Manajerial dan sosial kultural</span></li><li>${HOME_SVG.check}<span>Latihan sesuai bidang</span></li></ul>` +
    `<div class="lh-prog-actions"><a class="lh-prog-go" href="/pppk">Mulai PPPK →</a><a class="lh-prog-try" href="/?preview=gratis&amp;program=pppk">Coba Gratis</a></div>` +
    `</article>` +
    `<article class="lh-prog-card" data-accent="school">` +
    `<div class="lh-prog-top"><img src="/assets/logos/icon-sekolah.svg" alt="Ikon Sekolah" loading="lazy"><div><h3>Belajar untuk Sekolah</h3><span class="lh-prog-accent">SD · SMP · SMA · SMK</span></div></div>` +
    `<p>Belajar sesuai jenjang dan kelas dengan materi yang mudah dipahami.</p>` +
    `<ul class="lh-prog-list"><li>${HOME_SVG.check}<span>SD, SMP, SMA dan SMK</span></li><li>${HOME_SVG.check}<span>Latihan interaktif</span></li><li>${HOME_SVG.check}<span>Rapor belajar</span></li></ul>` +
    `<div class="lh-prog-actions"><a class="lh-prog-go" href="/sekolah">Mulai Sekolah →</a><a class="lh-prog-try" href="/?preview=gratis&amp;program=school">Coba Gratis</a></div>` +
    `</article>` +
    `</div></div></section>`
  );
}

function buildFeaturesAndStepsSection() {
  const feats = [
    { ic: HOME_SVG.bank, t: 'Bank Soal', d: 'Latihan berdasarkan kategori dan topik.' },
    { ic: HOME_SVG.timer, t: 'Simulasi Ujian', d: 'Berlatih dengan suasana ujian yang terstruktur.' },
    { ic: HOME_SVG.chart, t: 'Analisis Kemampuan', d: 'Kenali kelebihan dan materi yang perlu diperbaiki.' },
    { ic: HOME_SVG.bulb, t: 'Pembahasan Lengkap', d: 'Pahami cara menyelesaikan setiap soal.' },
    { ic: HOME_SVG.target, t: 'Latihan Personal', d: 'Belajar sesuai perkembangan kemampuanmu.' },
    { ic: HOME_SVG.file, t: 'Laporan PDF', d: 'Simpan dan cetak hasil belajarmu.' },
  ];
  return (
    `<section class="lh-sec lh-sec-tint" id="materi"><div class="lh-container">` +
    `<div class="lh-sec-head"><span class="lh-kicker">Fitur Utama</span><h2>Semua yang Kamu Butuhkan untuk Belajar</h2></div>` +
    `<div class="lh-feat-grid">` +
    feats.map((f) => `<article class="lh-feat"><span class="lh-feat-ic">${f.ic}</span><div><h3>${f.t}</h3><p>${f.d}</p></div></article>`).join('') +
    `</div>` +
    `<div class="lh-steps-bar" id="cara-kerja">` +
    `<div class="lh-step"><div><span class="lh-step-badge">01 — DAFTAR GRATIS</span><h3>Buat Akun Aman</h3><p>Daftar email atau Google untuk menyimpan progres.</p></div></div>` +
    `<div class="lh-step"><div><span class="lh-step-badge">02 — PILIH PROGRAM</span><h3>Tentukan Tujuanmu</h3><p>Pilih CPNS, PPPK, atau Sekolah sesuai kebutuhan.</p></div></div>` +
    `<div class="lh-step"><div><span class="lh-step-badge">03 — MULAI BELAJAR</span><h3>Latihan &amp; Evaluasi</h3><p>Uji kemampuan, baca pembahasan, dan pantau skor.</p></div></div>` +
    `</div>` +
    `<div class="lh-cpns-facts lh-num"><span><strong>Acuan Format SKD CPNS:</strong> ketentuan seleksi resmi dapat berubah.</span><div class="lh-cpns-nums"><span><strong>110</strong> soal</span><span><strong>100</strong> menit</span><span><strong>550</strong> skor maks.</span><span><strong>3</strong> kategori (TWK, TIU, TKP)</span></div></div>` +
    `</div></section>`
  );
}

function buildQuizSection() {
  return (
    `<section class="section quiz-section" id="tryout"><div class="lh-container">` +
    `<div class="lh-sec-head"><span class="lh-kicker">Coba Sekarang · Contoh CPNS</span><h2>Coba Soal Gratis Sekarang</h2><p>Rasakan pengalaman belajar sebelum mendaftar.</p></div>` +
    `<div class="quiz-card">` +
    `<div class="quiz-header"><span class="quiz-category">TIU · Numerik (CPNS)</span><span class="quiz-number">Contoh Soal</span></div>` +
    `<h3 class="quiz-question">Tentukan angka berikutnya dari deret bilangan berikut.</h3>` +
    `<div class="number-series">3, 7, 15, 31, 63, ...</div>` +
    `<div class="quiz-options" id="quizOptions">` +
    `<button type="button" class="quiz-option" data-answer="A"><span>A</span>95</button>` +
    `<button type="button" class="quiz-option" data-answer="B"><span>B</span>111</button>` +
    `<button type="button" class="quiz-option" data-answer="C"><span>C</span>125</button>` +
    `<button type="button" class="quiz-option" data-answer="D"><span>D</span>127</button>` +
    `<button type="button" class="quiz-option" data-answer="E"><span>E</span>129</button>` +
    `</div>` +
    `<div id="quizResult" class="quiz-result" aria-live="polite" hidden></div>` +
    `<div class="lh-quiz-actions">` +
    `<button type="button" class="btn btn-primary" id="checkAnswer">Periksa Jawaban</button>` +
    `<a href="/?preview=gratis&amp;program=cpns" style="font-size:13.5px;font-weight:700;color:#047857;text-decoration:none">Lanjut 10 Soal Gratis →</a>` +
    `</div></div></div></section>`
  );
}

function buildResultsPreviewSection() {
  return (
    `<section class="lh-sec lh-sec-soft" id="hasil-preview"><div class="lh-container lh-res-grid">` +
    `<div class="lh-res-copy">` +
    `<span class="lh-kicker">Evaluasi &amp; Rapor Belajar</span>` +
    `<h2>Kenali Kemampuanmu, Tingkatkan Hasilmu.</h2>` +
    `<p>Pantau perkembangan nilai dan temukan materi yang perlu kamu pelajari kembali melalui ringkasan otomatis.</p>` +
    `<ul class="lh-res-list">` +
    `<li>${HOME_SVG.check}<span>Grafik perkembangan skor per sesi latihan</span></li>` +
    `<li>${HOME_SVG.check}<span>Daftar kekuatan dan topik yang perlu diulang</span></li>` +
    `<li>${HOME_SVG.check}<span>Rekomendasi belajar dan ekspor laporan PDF A4</span></li>` +
    `</ul>` +
    `<button type="button" id="lhOpenSamplePdf" class="lh-btn lh-btn-outline">Lihat Contoh Laporan</button>` +
    `</div>` +
    `<div class="lh-rep-card lh-num" aria-label="Contoh ilustrasi laporan hasil belajar">` +
    `<div class="lh-rep-head"><strong>Ringkasan Analisis Belajar</strong><span>Contoh Ilustrasi · Bukan Data Peserta</span></div>` +
    `<div class="lh-rep-body">` +
    `<div><svg viewBox="0 0 260 112" style="width:100%;height:auto;display:block" role="img" aria-label="Contoh grafik perkembangan skor">` +
    `<line x1="16" y1="90" x2="246" y2="90" stroke="#e2e8f0" stroke-width="1"/>` +
    `<line x1="16" y1="54" x2="246" y2="54" stroke="#f1f5f9" stroke-width="1" stroke-dasharray="3 3"/>` +
    `<line x1="16" y1="18" x2="246" y2="18" stroke="#f1f5f9" stroke-width="1" stroke-dasharray="3 3"/>` +
    `<polyline points="24,78 86,62 148,50 212,26" fill="none" stroke="#047857" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="24" cy="78" r="4" fill="#fff" stroke="#047857" stroke-width="2.5"/>` +
    `<circle cx="86" cy="62" r="4" fill="#fff" stroke="#047857" stroke-width="2.5"/>` +
    `<circle cx="148" cy="50" r="4" fill="#fff" stroke="#047857" stroke-width="2.5"/>` +
    `<circle cx="212" cy="26" r="4.5" fill="#047857"/>` +
    `<text x="24" y="106" text-anchor="middle" font-size="10" fill="#64748b">Sesi 1</text>` +
    `<text x="86" y="106" text-anchor="middle" font-size="10" fill="#64748b">Sesi 2</text>` +
    `<text x="148" y="106" text-anchor="middle" font-size="10" fill="#64748b">Sesi 3</text>` +
    `<text x="212" y="106" text-anchor="middle" font-size="10" fill="#0B1F33" font-weight="700">Sesi 4</text>` +
    `<text x="212" y="16" text-anchor="middle" font-size="10" fill="#047857" font-weight="700">425</text>` +
    `</svg></div>` +
    `<div class="lh-rep-stats">` +
    `<div class="lh-rep-row"><span>Kekuatan</span><span class="is-up">TKP · 84%</span></div>` +
    `<div class="lh-rep-row"><span>Perlu Ulasan</span><span class="is-warn">TIU Numerik</span></div>` +
    `<div class="lh-rep-row"><span>Rekomendasi</span><strong>Ulang Buku Kesalahan</strong></div>` +
    `<div class="lh-rep-row"><span>Format Unduhan</span><strong>PDF A4 Siap Cetak</strong></div>` +
    `</div></div></div></div></section>`
  );
}

function buildPricingSection() {
  return (
    `<section class="section pricing-section" id="paket"><div class="lh-container">` +
    `<div class="lh-sec-head"><span class="lh-kicker">Pricing 2.0</span><h2>Pilih Paket Belajarmu</h2><p>Mulai gratis dengan 10 soal unik lintas program atau aktifkan Premium sesuai program pilihanmu. Perpanjangan manual tanpa tagihan otomatis.</p></div>` +
    `<div class="lh-price-tabs" role="tablist" aria-label="Pilih program paket belajar">` +
    `<button type="button" class="lh-price-tab is-active" data-lh-price-tab="cpns" role="tab" aria-selected="true">CPNS</button>` +
    `<button type="button" class="lh-price-tab" data-lh-price-tab="pppk" role="tab" aria-selected="false">PPPK</button>` +
    `<button type="button" class="lh-price-tab" data-lh-price-tab="school" role="tab" aria-selected="false">Sekolah</button>` +
    `</div>` +
    `<div class="lh-price-grid lh-num">` +
    `<article class="lh-plan-free">` +
    `<span class="lh-plan-kicker">GRATIS</span>` +
    `<h3>Gratis</h3>` +
    `<p class="lh-plan-sub">Kenali alur belajar, skor, dan pembahasan sebelum meningkatkan akses.</p>` +
    `<div class="lh-price-row"><span class="lh-price-big">Rp0</span><span class="lh-price-unit">/ tanpa batas waktu</span></div>` +
    `<p class="lh-plan-limit">Maksimal 10 soal unik di seluruh platform</p>` +
    `<ul class="lh-plan-ul">` +
    `<li>${HOME_SVG.check}<span>Maksimal 10 soal unik</span></li>` +
    `<li>${HOME_SVG.check}<span>Pembahasan soal</span></li>` +
    `<li>${HOME_SVG.check}<span>Penilaian otomatis</span></li>` +
    `<li>${HOME_SVG.check}<span>Progres belajar</span></li>` +
    `<li>${HOME_SVG.check}<span>Riwayat latihan dasar</span></li>` +
    `<li>${HOME_SVG.check}<span>Latihan ulang soal yang tersedia</span></li>` +
    `<li>${HOME_SVG.check}<span>Akses HP dan laptop</span></li>` +
    `</ul>` +
    `<div class="lh-plan-cta"><button type="button" id="lhPriceFreeBtn" class="lh-btn lh-btn-outline" data-action="register">Coba Gratis Sekarang</button></div>` +
    `</article>` +
    `<article class="lh-plan-prem">` +
    `<span class="lh-plan-kicker">AKSES LENGKAP</span>` +
    `<h3 id="lhPricePremTitle">CPNS Premium</h3>` +
    `<p class="lh-plan-sub" id="lhPricePremSub">Akses penuh program CPNS dalam satu paket bulanan tanpa debit otomatis.</p>` +
    `<div class="lh-price-row"><span class="lh-price-big" id="lhPricePremVal">Rp50.000</span><span class="lh-price-unit">/ bulan</span></div>` +
    `<p class="lh-daily-eq" id="lhPriceDaily">Setara sekitar Rp1.667 per hari (30 hari)</p>` +
    `<ul class="lh-plan-ul" id="lhPriceTopList">` +
    `<li>${HOME_SVG.check}<span>Seluruh bank soal CPNS yang tersedia</span></li>` +
    `<li>${HOME_SVG.check}<span>Latihan TWK, TIU dan TKP</span></li>` +
    `<li>${HOME_SVG.check}<span>Simulasi CAT lengkap</span></li>` +
    `<li>${HOME_SVG.check}<span>Rotasi soal otomatis &amp; latihan adaptif</span></li>` +
    `<li>${HOME_SVG.check}<span>Pembahasan langkah demi langkah</span></li>` +
    `<li>${HOME_SVG.check}<span>Laporan PDF &amp; buku kesalahan</span></li>` +
    `</ul>` +
    `<details class="lh-more-ben" id="lhPriceMoreDetails"><summary><span>Lihat Semua Keuntungan</span>${HOME_SVG.chevron}</summary>` +
    `<ul id="lhPriceMoreList">` +
    `<li>Tryout yang tersedia</li>` +
    `<li>Teknik cepat penyelesaian soal</li>` +
    `<li>Analisis kemampuan</li>` +
    `<li>Analisis waktu pengerjaan</li>` +
    `<li>Grafik perkembangan nilai</li>` +
    `<li>Rencana belajar personal</li>` +
    `<li>Pembaruan soal selama masa aktif</li>` +
    `</ul>` +
    `</details>` +
    `<div class="lh-plan-cta"><button type="button" id="lhPricePremBtn" class="lh-btn lh-btn-gold" data-la-open-qris="cpns">Aktifkan Premium CPNS</button></div>` +
    `</article>` +
    `</div>` +
    `<p class="lh-price-note" id="lhPriceNote">Setiap program berlangganan secara terpisah (CPNS Rp50.000/bulan · PPPK Rp50.000/bulan · Sekolah Rp100.000/bulan). Pembayaran via QRIS DANA Bisnis (a.n. safrizal · NMID ID1026521503486) dengan aktivasi manual setelah konfirmasi.</p>` +
    `</div></section>`
  );
}

function buildFaqSection() {
  const items = [
    ['Apakah LulusAja gratis?', 'Ya. Kamu bisa mendaftar gratis dan mengerjakan hingga 10 soal unik lintas program (CPNS, PPPK, dan Sekolah), lengkap dengan pembahasan serta penilaian otomatis tanpa kartu kredit.'],
    ['Bagaimana cara mendaftar?', 'Klik tombol "Daftar Gratis", isi nama, email, dan kata sandi — atau langsung masuk menggunakan akun Google.'],
    ['Apa keuntungan dan harga Premium?', 'Harga Premium per program: CPNS Rp50.000/bulan, PPPK Rp50.000/bulan, dan Sekolah Rp100.000/bulan. Setiap paket aktif terpisah untuk program yang dipilih dan membuka bank soal, rotasi soal otomatis, latihan adaptif, buku kesalahan, serta rapor PDF.'],
    ['Apakah bisa digunakan di HP?', 'Bisa. LulusAja dirancang responsif agar nyaman dibuka dari browser HP, tablet, maupun laptop.'],
    ['Bagaimana cara melakukan pembayaran?', 'Klik "Aktifkan Premium", scan QRIS DANA Bisnis (a.n. safrizal), lalu kirim bukti transfer melalui WhatsApp untuk aktivasi manual. Tidak ada debit otomatis.'],
    ['Apakah laporan bisa dicetak?', 'Bisa. Ringkasan dan laporan hasil evaluasi tersedia dalam format PDF ukuran A4 yang rapi untuk disimpan atau dicetak.'],
    ['Apakah LulusAja merupakan website resmi pemerintah?', 'Bukan. LulusAja adalah platform belajar independen Indonesia dan tidak berafiliasi dengan BKN, KemenPANRB, atau instansi pemerintah.'],
  ];
  return (
    `<section class="section faq-section" id="faq"><div class="lh-container">` +
    `<div class="lh-sec-head"><span class="lh-kicker">Bantuan</span><h2>Pertanyaan yang Sering Diajukan</h2></div>` +
    `<div class="lh-faq-grid">` +
    items.map(([q, a]) => `<details class="lh-faq-item"><summary><span>${q}</span>${HOME_SVG.chevron}</summary><p>${a}</p></details>`).join('') +
    `</div></div></section>`
  );
}

function buildFinalCtaAndFooter(whatsapp) {
  return (
    `<section class="lh-cta-sec"><div class="lh-container">` +
    `<div class="lh-cta-banner">` +
    `<div><h2>Mulai Langkahmu Hari Ini.</h2><p>Belajar lebih terarah dan pantau perkembanganmu bersama LulusAja.</p></div>` +
    `<button type="button" class="lh-btn lh-btn-light" data-action="register">Daftar Gratis →</button>` +
    `</div></div></section>`
  );
}

function buildFooter(whatsapp) {
  return (
    `<footer class="footer"><div class="lh-container"><div class="footer-grid">` +
    `<div class="footer-brand"><img class="footer-logo" src="/assets/logos/lulusaja-logo-dark.svg" alt="LulusAja" loading="lazy"><p>Satu Platform Belajar, Beragam Jalan Menuju Masa Depan. Persiapan independen CPNS, PPPK, dan Sekolah di Indonesia.</p></div>` +
    `<div class="footer-links"><h4>Program Belajar</h4><a href="/dashboard?program=cpns">CPNS</a><a href="/dashboard?program=pppk">PPPK</a><a href="/sekolah">Sekolah</a></div>` +
    `<div class="footer-links"><h4>Bantuan</h4><a href="#cara-kerja">Panduan</a><a href="#faq">FAQ</a><a data-la-wa-link href="https://wa.me/${whatsapp}" target="_blank" rel="noopener noreferrer">Kontak WhatsApp</a></div>` +
    `<div class="footer-links"><h4>Kebijakan</h4><button type="button" class="la-footer-btn" data-la-policy="privacy">Privasi</button><button type="button" class="la-footer-btn" data-la-policy="terms">Syarat dan Ketentuan</button><button type="button" class="la-footer-btn" data-la-policy="refund">Pengembalian Dana</button></div>` +
    `</div>` +
    `<div class="lh-ref-row"><span>Referensi resmi:</span><a href="https://www.bkn.go.id/" target="_blank" rel="noopener noreferrer">BKN</a><a href="https://sscasn.bkn.go.id/" target="_blank" rel="noopener noreferrer">SSCASN</a><a href="https://www.menpan.go.id/" target="_blank" rel="noopener noreferrer">Kementerian PANRB</a><a href="https://www.kemendikdasmen.go.id/" target="_blank" rel="noopener noreferrer">Kemendikdasmen</a></div>` +
    `<div class="footer-bottom"><p>© <span id="currentYear">2026</span> LulusAja. Hak cipta dilindungi.</p><p>Platform belajar independen — bukan situs resmi pemerintah.</p></div>` +
    `</div></footer>`
  );
}

function applyHomeRedesign(html, opts = {}) {
  const whatsapp = opts.merchantWhatsapp || '6281265028078';
  let out = html;

  // Mark only public homepage body with .la-home for strict CSS scoping
  out = out.replace(/<body([^>]*)>/i, (m, attrs) => {
    if (/class=/i.test(attrs)) {
      return m.replace(/class=["']([^"']*)["']/i, 'class="$1 la-home"');
    }
    return `<body${attrs} class="la-home">`;
  });

  // Inject compact visible mobile Masuk button next to hamburger without breaking existing .nav-actions
  out = out.replace(
    /<button([^>]*class=["'][^"']*mobile-menu[^"']*["'][^>]*)>[\s\S]*?<\/button>/i,
    '<div class="lh-mob-actions"><button type="button" class="lh-mob-login" data-action="login">Masuk</button><button$1>☰</button></div>'
  );

  // Replace homepage sections strictly inside <main>...</main>
  const mainBody =
    buildHeroSection() +
    buildProgramsSection() +
    buildFeaturesAndStepsSection() +
    buildQuizSection() +
    buildResultsPreviewSection() +
    buildPricingSection() +
    buildFaqSection() +
    buildFinalCtaAndFooter(whatsapp);

  if (/<main[^>]*>[\s\S]*?<\/main>/i.test(out)) {
    out = out.replace(/<main([^>]*)>[\s\S]*?<\/main>/i, `<main$1>${mainBody}</main>`);
  }

  // Replace footer + append discreet floating green online button
  out = out.replace(/<footer class="footer">[\s\S]*?<\/footer>/i, buildFooter(whatsapp) + buildOnlineFloatingWidget());

  // Inject scoped homepage CSS (cache-busted), inline widget CSS fallback & presentation-only JS
  if (!out.includes('id="la-home-redesign-css"') && /<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, HOME_CSS_LINK + '\n' + ONLINE_INLINE_CSS + '\n<script defer src="/assets/js/home-ui.js?v=20261230b"></script>\n</head>');
  }

  return out;
}

module.exports = { applyHomeRedesign };
