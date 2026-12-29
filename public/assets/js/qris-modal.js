// LulusAja 2.0 — Reusable Premium Benefits & Real QRIS DANA Bisnis Payment Modal
// Merchant: safrizal | NMID: ID1026521503486 | Static QRIS | Manual Owner Verification
(function () {
  'use strict';

  const QRIS_IMAGE_URL = '/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg';
  const MERCHANT = Object.freeze({
    name: 'safrizal',
    nmid: 'ID1026521503486',
    whatsapp: '6281265028078',
    priceLabel: 'Rp150.000',
    regularLabel: 'Rp180.000',
    savingsLabel: 'Hemat Rp30.000',
    dailyLabel: '~Rp5.000/hari',
  });

  const PROGRAM_INFO = Object.freeze({
    cpns: {
      title: 'CPNS SKD Premium',
      short: 'CPNS',
      priceText: 'Rp150.000 / bulan',
      regularText: 'Reguler Rp180.000 · Hemat Rp30.000',
      dailyText: 'Setara ~Rp5.000 per hari (30 hari kalender)',
      freeNote: 'Gratis Rp0: maks. 10 soal unik CPNS & simulasi dasar 10 menit.',
      isFixedPrice: true,
    },
    pppk: {
      title: 'PPPK Premium',
      short: 'PPPK',
      priceText: 'Akses Premium · Konfirmasi via WhatsApp',
      regularText: 'Kompetensi Teknis, Manajerial, Sosial Kultural & Wawancara',
      dailyText: 'Hubungi admin via WhatsApp untuk konfirmasi nominal paket PPPK sebelum transfer.',
      freeNote: 'Gratis Rp0: latihan pengantar & ringkasan materi dasar.',
      isFixedPrice: false,
    },
    school: {
      title: 'Sekolah Premium',
      short: 'Sekolah',
      priceText: 'Akses Premium · Konfirmasi via WhatsApp',
      regularText: 'SD/MI, SMP/MTs, SMA/MA & SMK · Latihan & Rapor A4',
      dailyText: 'Hubungi admin via WhatsApp untuk konfirmasi nominal paket Sekolah sebelum transfer.',
      freeNote: 'Gratis Rp0: ringkasan belajar & latihan dasar tanpa peringkat publik.',
      isFixedPrice: false,
    },
  });

  const PREMIUM_BENEFITS = [
    { title: 'Simulasi SKD Penuh 110 Soal', desc: 'Format 100 menit (TWK, TIU, TKP) mirip ujian CAT sebenarnya.' },
    { title: 'Bank Soal & Pembahasan Lengkap', desc: 'Latihan terarah semua kategori lengkap dengan pembahasan jelas.' },
    { title: 'Tes Diagnostik & Kuis Harian', desc: 'Tes awal 15 soal, kuis numerik harian, dan tantangan kecepatan 3 menit.' },
    { title: 'Buku Kesalahan Otomatis', desc: 'Setiap soal yang keliru masuk antrean ulasan agar tidak terulang.' },
    { title: 'Analisis & Grafik Perkembangan', desc: 'Pantau kekuatan, kelemahan per topik, dan progres skor dari waktu ke waktu.' },
    { title: 'Rencana Belajar 7 Hari & PDF A4', desc: 'Panduan harian otomatis plus rapor hasil siap cetak/unduh PDF.' },
  ];

  let dialogEl = null;
  let styleInjected = false;
  let activeProgram = 'cpns';
  let currentOrder = null;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normProgram(raw) {
    const p = String(raw || '').trim().toLowerCase();
    if (p === 'pppk') return 'pppk';
    if (p === 'school' || p === 'sekolah') return 'school';
    return 'cpns';
  }

  function injectStyles() {
    if (styleInjected || document.getElementById('la-qris-styles')) {
      styleInjected = true;
      return;
    }
    styleInjected = true;
    const st = document.createElement('style');
    st.id = 'la-qris-styles';
    st.textContent = `
      .la-qris-dlg{margin:auto;width:calc(100% - 20px);max-width:780px;max-height:94vh;max-height:calc(100dvh - 20px);overflow-y:auto;overscroll-behavior:contain;padding:0;border:1px solid #cbd5e1;border-radius:22px;background:#ffffff;color:#0F2338;box-shadow:0 28px 72px rgba(15,35,56,.32);font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;}
      .la-qris-dlg::backdrop{background:rgba(15,35,56,.62);backdrop-filter:blur(4px);}
      .la-qris-wrap{position:relative;padding:22px 22px 20px;}
      .la-qris-close{position:absolute;top:14px;right:14px;width:36px;height:36px;border:0;border-radius:999px;background:#f1f5f9;color:#0F2338;font-size:22px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;}
      .la-qris-close:hover{background:#e2e8f0;}
      .la-qris-head{padding-right:42px;margin-bottom:16px;}
      .la-qris-eyebrow{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;}
      .la-qris-head h2{margin:8px 0 4px;font-size:22px;font-weight:800;line-height:1.2;color:#0F2338;}
      .la-qris-head p{margin:0;font-size:13.5px;color:#4f6477;line-height:1.45;}
      .la-qris-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;}
      .la-qris-tab{min-height:36px;padding:6px 14px;border-radius:10px;border:1.5px solid #dbe4ea;background:#f8fafc;color:#334155;font-size:12.5px;font-weight:800;cursor:pointer;}
      .la-qris-tab.active{border-color:#047857;background:#ecfdf5;color:#047857;}
      .la-qris-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:18px;align-items:start;}
      @media(max-width:700px){.la-qris-grid{grid-template-columns:1fr;}.la-qris-pay{order:-1;}.la-qris-wrap{padding:18px 16px 16px;}}
      .la-qris-panel{border:1px solid #dbe4ea;border-radius:16px;padding:16px;background:#f8fafc;}
      .la-qris-pay{border:2px solid #047857;border-radius:16px;padding:16px;background:#ffffff;text-align:center;}
      .la-qris-price-box{background:linear-gradient(135deg,#0F2338,#065f46);color:#fff;border-radius:14px;padding:14px 16px;margin-bottom:14px;}
      .la-qris-strike{font-size:12px;color:#d1fae5 !important;text-decoration:line-through;}
      .la-qris-save{display:inline-flex;margin-left:6px;padding:2px 7px;border-radius:6px;background:#A3E635;color:#0F2338 !important;font-size:10.5px;font-weight:800;}
      .la-qris-price{font-size:24px;font-weight:800;line-height:1.15;margin:4px 0 2px;color:#ffffff !important;}
      .la-qris-daily{font-size:12px;color:#e2f5ec !important;}
      .la-qris-list{display:grid;gap:9px;margin:0;padding:0;list-style:none;}
      .la-qris-item{display:flex;gap:9px;align-items:flex-start;text-align:left;}
      .la-qris-chk{flex-shrink:0;width:20px;height:20px;border-radius:6px;background:#047857;color:#ffffff !important;font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;margin-top:1px;}
      .la-qris-item strong{display:block;font-size:13px;color:#0F2338;line-height:1.3;}
      .la-qris-item span{display:block;font-size:12px;color:#4f6477;line-height:1.4;}
      .la-qris-free-note{margin-top:12px;padding:10px 12px;border-radius:10px;background:#fff;border:1px dashed #cbd5e1;font-size:12px;color:#4f6477;line-height:1.45;}
      .la-qris-img-frame{background:#fff;border:1.5px solid #cbd5e1;border-radius:14px;padding:8px;margin:10px auto;max-width:290px;}
      .la-qris-img-frame img{display:block;width:100%;height:auto;border-radius:8px;object-fit:contain;}
      .la-qris-merchant{background:#f8fafc;border:1px solid #dbe4ea;border-radius:12px;padding:10px 12px;text-align:left;font-size:12.5px;display:grid;gap:4px;margin:10px 0;}
      .la-qris-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}
      .la-qris-copy{border:1px solid #cbd5e1;background:#fff;color:#0F2338;border-radius:7px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;}
      .la-qris-copy:hover{border-color:#047857;color:#047857;}
      .la-qris-steps{text-align:left;font-size:12px;color:#334155;margin:10px 0 12px;padding-left:18px;line-height:1.55;}
      .la-qris-actions{display:grid;gap:8px;}
      .la-qris-btn-wa{min-height:46px;padding:10px 14px;border-radius:12px;border:0;background:linear-gradient(135deg,#047857,#10b981);color:#fff;font-size:13.5px;font-weight:800;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;box-sizing:border-box;width:100%;}
      .la-qris-btn-wa:hover{filter:brightness(1.06);}
      .la-qris-btn-sec{min-height:40px;padding:8px 12px;border-radius:11px;border:1.5px solid #cbd5e1;background:#fff;color:#0F2338;font-size:12.5px;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;box-sizing:border-box;width:100%;}
      .la-qris-btn-sec:hover{border-color:#047857;background:#f4fbf8;}
      .la-qris-order-box{margin:8px 0 10px;padding:9px 11px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:12px;text-align:left;line-height:1.45;}
      .la-qris-order-warn{background:#fffbeb;border-color:#fcd34d;color:#92400e;}
      .la-qris-owner{padding:18px;border-radius:16px;border:2px solid #d4a028;background:#fffaf0;color:#5c3d00;text-align:left;display:grid;gap:8px;}
      .la-qris-footnote{margin-top:10px;font-size:11.5px;color:#64748b;line-height:1.45;text-align:left;}
    `;
    document.head.appendChild(st);
  }

  function getAuthContext() {
    const fb = window.LulusAjaFirebase;
    const user = (fb && typeof fb.getUser === 'function' && fb.getUser()) || null;
    const sess = (fb && typeof fb.getSession === 'function' && fb.getSession()) || {};
    const prof = (fb && typeof fb.getProfile === 'function' && fb.getProfile()) || {};
    const isOwner = Boolean(sess.isOwner || sess.role === 'super_admin');
    const isOwnerPremium = Boolean(sess.isOwnerPremium || isOwner);
    const name = prof.displayName || (user && user.displayName) || sess.name || '';
    const email = (user && user.email) || sess.email || '';
    const verified = Boolean(user && user.emailVerified);
    return { fb, user, sess, prof, isOwner, isOwnerPremium, name, email, verified };
  }

  function buildWhatsAppUrl(program, orderId) {
    const info = PROGRAM_INFO[normProgram(program)];
    const ctx = getAuthContext();
    const lines = [
      'Halo Admin LulusAja, saya ingin konfirmasi aktivasi *' + info.title + '*.',
      '',
      'Nama: ' + (ctx.name || '(isi nama lengkap)'),
      'Email Akun: ' + (ctx.email || '(isi email akun LulusAja)'),
      'Program: ' + info.short,
      info.isFixedPrice ? 'Nominal Transfer: ' + MERCHANT.priceLabel + ' (1 bulan)' : 'Mohon info nominal paket ' + info.short + '.',
    ];
    if (orderId) lines.push('ID Pesanan: ' + orderId);
    lines.push('Tujuan QRIS: DANA Bisnis a.n. ' + MERCHANT.name + ' (NMID ' + MERCHANT.nmid + ')');
    lines.push('');
    lines.push('Berikut saya lampirkan bukti transfernya. Terima kasih!');
    return 'https://wa.me/' + MERCHANT.whatsapp + '?text=' + encodeURIComponent(lines.join('\n'));
  }

  async function requestOrderIfEligible(program) {
    const statusBox = dialogEl && dialogEl.querySelector('#laQrisOrderStatus');
    const waBtn = dialogEl && dialogEl.querySelector('#laQrisWaBtn');
    const p = normProgram(program);
    const ctx = getAuthContext();

    if (p !== 'cpns') {
      currentOrder = null;
      if (statusBox) {
        statusBox.hidden = false;
        statusBox.className = 'la-qris-order-box la-qris-order-warn';
        statusBox.innerHTML = '<strong>Konfirmasi Paket ' + esc(PROGRAM_INFO[p].short) + ':</strong> Silakan chat WhatsApp admin untuk memastikan nominal paket sebelum scan QRIS.';
      }
      if (waBtn) waBtn.href = buildWhatsAppUrl(p, '');
      return;
    }

    if (!ctx.user) {
      currentOrder = null;
      if (statusBox) {
        statusBox.hidden = false;
        statusBox.className = 'la-qris-order-box la-qris-order-warn';
        statusBox.innerHTML = 'Anda bisa langsung scan QRIS sekarang, lalu cantumkan email akun saat konfirmasi via WhatsApp. <a href="/?auth=register&amp;program=cpns" style="color:#92400e;font-weight:800">Daftar gratis dulu</a> agar progres tersimpan.';
      }
      return;
    }

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (ctx.fb && typeof ctx.fb.getIdToken === 'function') {
        const tok = await ctx.fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
      const res = await fetch('/api/payments/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({ program: 'cpns', packId: 'nv01' }),
      });
      const data = await res.json().catch(() => null);
      if (data && data.ok && data.order && data.order.orderId) {
        currentOrder = data.order;
        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = 'la-qris-order-box';
          statusBox.innerHTML =
            '<strong>ID Pesanan: ' + esc(currentOrder.orderId) + '</strong><br>' +
            'Status: <strong>' + esc(currentOrder.status || 'Menunggu') + '</strong> · Nominal server: <strong>' + MERCHANT.priceLabel + '</strong>';
        }
        if (waBtn) waBtn.href = buildWhatsAppUrl(p, currentOrder.orderId);
      } else if (data && data.ok && data.pendingOrderCreated === false) {
        currentOrder = null;
        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = 'la-qris-order-box la-qris-order-warn';
          statusBox.innerHTML = esc(data.reason || 'Scan QRIS di atas lalu kirim bukti transfer ke WhatsApp untuk aktivasi manual.');
        }
      }
    } catch (_) {
      // Non-blocking: user can still see the real QRIS image and confirm via WhatsApp.
    }
  }

  function ensureDialog() {
    injectStyles();
    if (dialogEl) return dialogEl;
    dialogEl = document.createElement('dialog');
    dialogEl.id = 'laQrisDialog';
    dialogEl.className = 'la-qris-dlg';
    dialogEl.setAttribute('aria-modal', 'true');
    dialogEl.setAttribute('aria-labelledby', 'laQrisTitle');
    dialogEl.addEventListener('click', (ev) => {
      if (ev.target === dialogEl) close();
    });
    document.body.appendChild(dialogEl);
    return dialogEl;
  }

  function render() {
    const dlg = ensureDialog();
    const ctx = getAuthContext();
    const p = normProgram(activeProgram);
    const info = PROGRAM_INFO[p];

    if (ctx.isOwnerPremium) {
      dlg.innerHTML =
        '<div class="la-qris-wrap">' +
        '<button type="button" class="la-qris-close" id="laQrisClose" aria-label="Tutup jendela">×</button>' +
        '<div class="la-qris-head">' +
        '<span class="la-qris-eyebrow">Akses Pemilik</span>' +
        '<h2 id="laQrisTitle">Premium Pemilik — Aktif</h2>' +
        '<p>Akun pemilik terverifikasi tidak memerlukan pembayaran.</p>' +
        '</div>' +
        '<div class="la-qris-owner">' +
        '<strong>Seluruh fasilitas Premium terbuka otomatis</strong>' +
        '<span style="font-size:13px">CPNS, PPPK, Sekolah, simulasi CAT 110 soal, analisis lengkap, dan laporan PDF aktif tanpa batas waktu.</span>' +
        '</div>' +
        '<div class="la-qris-actions" style="margin-top:14px">' +
        '<button type="button" class="la-qris-btn-sec" id="laQrisOkBtn">Tutup</button>' +
        '</div></div>';
      dlg.querySelector('#laQrisClose').addEventListener('click', close);
      dlg.querySelector('#laQrisOkBtn').addEventListener('click', close);
      return;
    }

    const tabsHtml = ['cpns', 'pppk', 'school']
      .map(
        (key) =>
          '<button type="button" class="la-qris-tab' +
          (p === key ? ' active' : '') +
          '" data-la-qris-prog="' + key + '">' +
          esc(PROGRAM_INFO[key].short) +
          ' Premium</button>'
      )
      .join('');

    const benefitsHtml = PREMIUM_BENEFITS.map(
      (b) =>
        '<li class="la-qris-item">' +
        '<span class="la-qris-chk" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>' +
        '<div><strong>' + esc(b.title) + '</strong><span>' + esc(b.desc) + '</span></div>' +
        '</li>'
    ).join('');

    const priceBoxHtml = info.isFixedPrice
      ? '<div class="la-qris-price-box">' +
        '<div><span class="la-qris-strike">Reguler ' + MERCHANT.regularLabel + '</span><span class="la-qris-save">' + MERCHANT.savingsLabel.toUpperCase() + '</span></div>' +
        '<div class="la-qris-price">' + MERCHANT.priceLabel + ' <span style="font-size:13px;font-weight:600;opacity:.9">/ bulan</span></div>' +
        '<div class="la-qris-daily">' + esc(info.dailyText) + '</div>' +
        '</div>'
      : '<div class="la-qris-price-box">' +
        '<div style="font-size:11.5px;font-weight:800;opacity:.9">' + esc(info.short.toUpperCase()) + ' PREMIUM</div>' +
        '<div class="la-qris-price" style="font-size:19px">' + esc(info.priceText) + '</div>' +
        '<div class="la-qris-daily">' + esc(info.dailyText) + '</div>' +
        '</div>';

    dlg.innerHTML =
      '<div class="la-qris-wrap">' +
      '<button type="button" class="la-qris-close" id="laQrisClose" aria-label="Tutup jendela">×</button>' +
      '<div class="la-qris-head">' +
      '<span class="la-qris-eyebrow">Akses Premium · Pembayaran QRIS DANA Bisnis</span>' +
      '<h2 id="laQrisTitle" tabindex="-1" style="outline:none">' + esc(info.title) + '</h2>' +
      '<p>Bayar langsung ke QRIS DANA Bisnis a.n. <strong>' + esc(MERCHANT.name) + '</strong>. Perpanjangan manual tanpa tagihan otomatis.</p>' +
      '</div>' +
      '<div class="la-qris-tabs" role="tablist" aria-label="Pilih Program Premium">' + tabsHtml + '</div>' +
      '<div class="la-qris-grid">' +
      '<div class="la-qris-panel">' +
      priceBoxHtml +
      '<div style="font-size:12px;font-weight:800;color:#0F2338;margin-bottom:8px;text-transform:uppercase;letter-spacing:.03em">Fasilitas Premium yang Kamu Dapat</div>' +
      '<ul class="la-qris-list">' + benefitsHtml + '</ul>' +
      '<div class="la-qris-free-note"><strong>Bandingkan dengan Gratis:</strong> ' + esc(info.freeNote) + '</div>' +
      '</div>' +
      '<div class="la-qris-pay">' +
      '<div style="font-size:12px;font-weight:800;color:#047857;text-transform:uppercase;letter-spacing:.03em">Scan Langsung · QRIS DANA Bisnis</div>' +
      '<div class="la-qris-img-frame">' +
      '<img src="' + QRIS_IMAGE_URL + '" alt="QRIS DANA Bisnis a.n. ' + esc(MERCHANT.name) + ' NMID ' + esc(MERCHANT.nmid) + '" loading="eager">' +
      '</div>' +
      '<div class="la-qris-merchant">' +
      '<div class="la-qris-row"><span>Nama Merchant</span><strong>' + esc(MERCHANT.name) + ' (DANA Bisnis)</strong></div>' +
      '<div class="la-qris-row"><span>NMID</span><span><strong>' + esc(MERCHANT.nmid) + '</strong> <button type="button" class="la-qris-copy" id="laQrisCopyNmid">Salin</button></span></div>' +
      '<div class="la-qris-row"><span>Nominal</span><strong style="color:#047857">' + (info.isFixedPrice ? MERCHANT.priceLabel : 'Sesuai konfirmasi WA') + '</strong></div>' +
      '</div>' +
      '<div id="laQrisOrderStatus" class="la-qris-order-box" hidden></div>' +
      '<ol class="la-qris-steps">' +
      '<li>Buka aplikasi <strong>DANA</strong>, BCA, BRI, Mandiri, GoPay, OVO, atau ShopeePay berlogo <strong>QRIS</strong>.</li>' +
      '<li>Scan QR di atas (atau unduh gambar QR lalu pilih dari galeri).</li>' +
      '<li>Pastikan nama merchant <strong>' + esc(MERCHANT.name) + '</strong>, masukkan nominal <strong>' + (info.isFixedPrice ? MERCHANT.priceLabel : 'sesuai konfirmasi') + '</strong>, lalu bayar.</li>' +
      '<li>Klik tombol WhatsApp di bawah untuk kirim bukti &amp; aktivasi akun.</li>' +
      '</ol>' +
      '<div class="la-qris-actions">' +
      '<a id="laQrisWaBtn" class="la-qris-btn-wa" href="' + esc(buildWhatsAppUrl(p, '')) + '" target="_blank" rel="noopener noreferrer">Konfirmasi Pembayaran via WhatsApp</a>' +
      '<a class="la-qris-btn-sec" href="' + QRIS_IMAGE_URL + '" download="QRIS-DANA-LulusAja-safrizal.jpg" target="_blank" rel="noopener noreferrer">Unduh / Perbesar Gambar QRIS</a>' +
      '</div>' +
      '<p class="la-qris-footnote">Dana masuk langsung ke QRIS DANA Bisnis a.n. <strong>' + esc(MERCHANT.name) + '</strong>. Status pesanan tercatat sebagai <strong>Menunggu</strong> hingga pembayaran diverifikasi secara manual oleh pemilik (tidak otomatis lunas).</p>' +
      '</div>' +
      '</div></div>';

    dlg.querySelector('#laQrisClose').addEventListener('click', close);
    dlg.querySelectorAll('[data-la-qris-prog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeProgram = normProgram(btn.dataset.laQrisProg);
        render();
        requestOrderIfEligible(activeProgram);
      });
    });
    const copyBtn = dlg.querySelector('#laQrisCopyNmid');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(MERCHANT.nmid);
          copyBtn.textContent = 'Tersalin!';
          setTimeout(() => { copyBtn.textContent = 'Salin'; }, 1800);
        } catch (_) {
          copyBtn.textContent = MERCHANT.nmid;
        }
      });
    }
  }

  function open(opts = {}) {
    activeProgram = normProgram(opts.program || 'cpns');
    currentOrder = null;
    const dlg = ensureDialog();
    render();
    if (!dlg.open) dlg.showModal();
    const t = dlg.querySelector('#laQrisTitle');
    if (t) t.focus({ preventScroll: true });
    requestOrderIfEligible(activeProgram);
  }

  function close() {
    if (dialogEl && dialogEl.open) dialogEl.close();
  }

  // Global delegated trigger so any button/link with [data-la-open-qris] works immediately.
  document.addEventListener('click', (ev) => {
    const trigger = ev.target.closest('[data-la-open-qris]');
    if (!trigger) return;
    ev.preventDefault();
    const prog = trigger.dataset.laOpenQris || 'cpns';
    open({ program: prog });
  });

  window.LulusAjaQRIS = {
    open,
    close,
    QRIS_IMAGE_URL,
    MERCHANT,
    PREMIUM_BENEFITS,
    PROGRAM_INFO,
    buildWhatsAppUrl,
  };
})();
