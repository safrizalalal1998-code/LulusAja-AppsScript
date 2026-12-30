// LulusAja 2.0 — Reusable Premium Benefits & Real QRIS DANA Bisnis Payment Modal
// Merchant: safrizal | NMID: ID1026521503486 | Static QRIS | Manual Owner Verification
(function () {
  'use strict';

  const QRIS_IMAGE_URL = '/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg';
  const MERCHANT = Object.freeze({
    name: 'safrizal',
    nmid: 'ID1026521503486',
    whatsapp: '6281265028078',
  });

  const PROGRAM_INFO = {
    cpns: {
      title: 'CPNS Premium',
      short: 'CPNS',
      packId: 'nv01',
      price: 50000,
      priceLabel: 'Rp50.000',
      priceText: 'Rp50.000 / bulan',
      dailyText: 'Setara sekitar Rp1.667 per hari (30 hari)',
      freeNote: 'Gratis Rp0: maks. 10 soal unik lintas seluruh program.',
      isFixedPrice: true,
      benefits: [
        { title: 'Bank Soal & Latihan TWK, TIU, TKP', desc: 'Akses seluruh bank soal CPNS yang tersedia beserta kategori lengkap.' },
        { title: 'Simulasi CAT Lengkap', desc: 'Latihan berbatas waktu sesuai format SKD CPNS.' },
        { title: 'Rotasi Soal & Latihan Adaptif', desc: 'Prioritas soal baru, acak opsi aman, dan tingkat kesulitan adaptif.' },
        { title: 'Pembahasan Langkah demi Langkah', desc: 'Pahami alasan jawaban benar & strategi cepat penyelesaian.' },
        { title: 'Buku Kesalahan & Ulasan Terjadwal', desc: 'Soal keliru otomatis dijadwalkan ulang pada interval H+1 s.d. H+30.' },
        { title: 'Grafik Nilai & Laporan PDF', desc: 'Pantau progres kemampuan dan unduh rapor evaluasi siap cetak.' },
      ],
    },
    pppk: {
      title: 'PPPK Premium',
      short: 'PPPK',
      packId: 'pppk_prem',
      price: 50000,
      priceLabel: 'Rp50.000',
      priceText: 'Rp50.000 / bulan',
      dailyText: 'Setara sekitar Rp1.667 per hari (30 hari)',
      freeNote: 'Gratis Rp0: maks. 10 soal unik lintas seluruh program.',
      isFixedPrice: true,
      benefits: [
        { title: 'Bank Soal PPPK Tersedia', desc: 'Latihan sesuai formasi Guru, Teknis, maupun Kesehatan.' },
        { title: 'Teknis, Manajerial & Sosial Kultural', desc: 'Cakupan materi kompetensi utama dan latihan wawancara.' },
        { title: 'Simulasi Ujian PPPK', desc: 'Berlatih terstruktur dengan penanda soal dan penyimpanan otomatis.' },
        { title: 'Rotasi Soal & Latihan Adaptif', desc: 'Prioritas soal yang belum pernah dikerjakan sesuai perkembanganmu.' },
        { title: 'Pembahasan Lengkap & Buku Kesalahan', desc: 'Ulasan terarah agar topik yang lemah cepat teratasi.' },
        { title: 'Rencana Belajar & Laporan PDF', desc: 'Pantau kesiapan kompetensi dan simpan hasil dalam PDF A4.' },
      ],
    },
    school: {
      title: 'Sekolah Premium',
      short: 'Sekolah',
      packId: 'school_prem',
      price: 100000,
      priceLabel: 'Rp100.000',
      priceText: 'Rp100.000 / bulan',
      dailyText: 'Setara sekitar Rp3.333 per hari (30 hari)',
      freeNote: 'Gratis Rp0: maks. 10 soal unik lintas seluruh program.',
      isFixedPrice: true,
      benefits: [
        { title: 'SD/MI, SMP/MTs, SMA/MA & SMK', desc: 'Materi terstruktur sesuai jenjang, kelas, dan mata pelajaran tersedia.' },
        { title: 'Kuis Interaktif & Latihan Harian', desc: 'Latihan matematika otomatis, soal bergambar, dan permainan edukatif.' },
        { title: 'Persiapan Ulangan & TKA', desc: 'Simulasi sesuai jenjang dengan pembahasan ramah anak.' },
        { title: 'Tingkat Kesulitan Adaptif', desc: 'Soal menyesuaikan kemampuan peserta secara bertahap.' },
        { title: 'Pengulangan Materi & Lencana', desc: 'Bantu kebiasaan belajar konsisten dengan pencapaian nyata.' },
        { title: 'Rapor Orang Tua & Unduh PDF', desc: 'Laporan perkembangan belajar rapi tanpa peringkat publik.' },
      ],
    },
  };

  const PREMIUM_BENEFITS = PROGRAM_INFO.cpns.benefits;

  let dialogEl = null;
  let styleInjected = false;
  let activeProgram = 'cpns';
  let currentOrder = null;
  let checkoutStep = 'pay'; // 'pay' | 'waiting' | 'done'
  let pollTimer = null;
  let proofDraft = '';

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
      .la-qris-stepper{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px;}
      .la-qris-step-pill{display:flex;align-items:center;gap:6px;padding:7px 10px;border-radius:10px;border:1px solid #dbe4ea;background:#f8fafc;color:#64748b;font-size:11.5px;font-weight:700;}
      .la-qris-step-pill.is-active{border-color:#047857;background:#ecfdf5;color:#065f46;}
      .la-qris-step-pill.is-done{border-color:#10b981;background:#d1fae5;color:#065f46;}
      .la-qris-step-num{width:19px;height:19px;border-radius:999px;background:#cbd5e1;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}
      .la-qris-step-pill.is-active .la-qris-step-num,.la-qris-step-pill.is-done .la-qris-step-num{background:#047857;}
      .la-qris-proof-wrap{text-align:left;margin:10px 0;}
      .la-qris-proof-wrap label{display:block;font-size:12px;font-weight:700;color:#0F2338;margin-bottom:4px;}
      .la-qris-proof-wrap input{width:100%;min-height:42px;box-sizing:border-box;padding:8px 11px;border-radius:10px;border:1.5px solid #cbd5e1;font-size:13px;color:#0F2338;background:#fff;}
      .la-qris-proof-wrap input:focus{outline:none;border-color:#047857;}
      .la-qris-status-card{padding:18px;border-radius:16px;border:1.5px solid #fcd34d;background:#fffbeb;color:#78350f;text-align:center;display:grid;gap:10px;}
      .la-qris-status-card.is-done{border-color:#10b981;background:#ecfdf5;color:#065f46;}
      .la-qris-status-card h3{margin:0;font-size:18px;font-weight:800;}
      .la-qris-status-card p{margin:0;font-size:13px;line-height:1.5;}
      .la-qris-status-meta{background:#fff;border:1px solid rgba(15,35,56,.1);border-radius:12px;padding:10px 12px;text-align:left;font-size:12.5px;display:grid;gap:4px;}
      @media(max-width:480px){.la-qris-stepper{grid-template-columns:1fr;gap:5px;}}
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
      'Nominal Transfer: ' + info.priceLabel + ' (1 bulan)',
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
    const info = PROGRAM_INFO[p];
    const ctx = getAuthContext();

    if (waBtn) waBtn.href = buildWhatsAppUrl(p, '');

    if (!ctx.user) {
      currentOrder = null;
      if (statusBox) {
        statusBox.hidden = false;
        statusBox.className = 'la-qris-order-box la-qris-order-warn';
        statusBox.innerHTML = 'Scan QRIS <strong>' + esc(info.priceLabel) + '</strong> sekarang, lalu cantumkan email akun saat konfirmasi via WhatsApp. <a href="/?auth=register&amp;program=' + esc(p) + '" style="color:#92400e;font-weight:800">Daftar gratis dulu</a> agar progres tersimpan.';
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
        body: JSON.stringify({ program: p, packId: info.packId }),
      });
      const data = await res.json().catch(() => null);
      if (data && data.ok && data.order && data.order.orderId) {
        currentOrder = data.order;
        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = 'la-qris-order-box';
          statusBox.innerHTML =
            '<strong>ID Pesanan: ' + esc(currentOrder.orderId) + '</strong><br>' +
            'Status: <strong>' + esc(currentOrder.status || 'Menunggu') + '</strong> · Nominal server: <strong>' + esc(currentOrder.priceLabel || info.priceLabel) + '</strong>';
        }
        if (waBtn) waBtn.href = buildWhatsAppUrl(p, currentOrder.orderId);
      } else if (data && data.ok && data.freePromo) {
        currentOrder = null;
        info.price = 0;
        info.isFreePromo = true;
        info.priceLabel = 'Gratis (Rp0)';
        info.priceText = 'Gratis (Rp0)';
        render();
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

  async function refreshLivePricing() {
    try {
      const res = await fetch('/api/config/public', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      const pp = data && data.ok && data.config && data.config.programPricing;
      if (!pp) return;
      ['cpns', 'pppk', 'school'].forEach((k) => {
        const item = pp[k];
        if (!item || !PROGRAM_INFO[k]) return;
        const pVal = Math.max(0, Math.trunc(Number(item.price) || 0));
        PROGRAM_INFO[k].price = pVal;
        PROGRAM_INFO[k].isFreePromo = pVal === 0;
        PROGRAM_INFO[k].priceLabel = item.priceLabel || (pVal === 0 ? 'Gratis (Rp0)' : ('Rp' + pVal.toLocaleString('id-ID')));
        PROGRAM_INFO[k].priceText = pVal === 0 ? 'Gratis (Rp0)' : (PROGRAM_INFO[k].priceLabel + ' / bulan');
        PROGRAM_INFO[k].dailyText = item.dailyText || PROGRAM_INFO[k].dailyText;
      });
    } catch (_) {}
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function checkOrderCompletion(program) {
    const p = normProgram(program);
    const ctx = getAuthContext();
    const noteEl = dialogEl && dialogEl.querySelector('#laQrisCheckNote');
    try {
      const headers = {};
      if (ctx.fb && typeof ctx.fb.getIdToken === 'function') {
        const tok = await ctx.fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
      if (currentOrder && currentOrder.orderId && headers.Authorization) {
        const res = await fetch('/api/payments/orders/' + encodeURIComponent(currentOrder.orderId), { headers });
        const data = await res.json().catch(() => null);
        if (data && data.ok && data.order) {
          currentOrder = Object.assign({}, currentOrder, data.order);
          if (data.completed || data.order.status === 'Lunas') {
            stopPolling();
            checkoutStep = 'done';
            render();
            return true;
          }
          if (noteEl) {
            noteEl.textContent = 'Status saat ini: ' + (data.order.status || 'Menunggu') + ' — belum terverifikasi lunas.';
          }
          return false;
        }
      }
      if (headers.Authorization) {
        const eRes = await fetch('/api/entitlements', { headers });
        const eData = await eRes.json().catch(() => null);
        const progEnt = eData && eData.programs && eData.programs[p];
        if (progEnt && progEnt.isPremium) {
          stopPolling();
          checkoutStep = 'done';
          render();
          return true;
        }
      }
      if (noteEl) {
        noteEl.textContent = 'Status masih Menunggu Verifikasi. Jika sudah transfer, kirim bukti via WhatsApp agar cepat diaktifkan.';
      }
    } catch (_) {
      if (noteEl) noteEl.textContent = 'Belum dapat memeriksa status. Coba lagi beberapa saat.';
    }
    return false;
  }

  function startPolling(program) {
    stopPolling();
    pollTimer = setInterval(() => {
      if (!dialogEl || !dialogEl.open || checkoutStep !== 'waiting') {
        stopPolling();
        return;
      }
      checkOrderCompletion(program);
    }, 8000);
  }

  async function submitCheckoutDone(program) {
    const p = normProgram(program);
    const ctx = getAuthContext();
    const inp = dialogEl && dialogEl.querySelector('#laQrisProofNote');
    proofDraft = inp ? String(inp.value || '').trim().slice(0, 160) : proofDraft;

    if (currentOrder && currentOrder.orderId && ctx.user && ctx.verified) {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (ctx.fb && typeof ctx.fb.getIdToken === 'function') {
          const tok = await ctx.fb.getIdToken();
          if (tok) headers.Authorization = 'Bearer ' + tok;
        }
        const res = await fetch('/api/payments/orders/' + encodeURIComponent(currentOrder.orderId) + '/submit-proof', {
          method: 'POST',
          headers,
          body: JSON.stringify({ proofNote: proofDraft }),
        });
        const data = await res.json().catch(() => null);
        if (data && data.ok && data.completed) {
          stopPolling();
          checkoutStep = 'done';
          render();
          return;
        }
        if (data && data.ok && data.order) {
          currentOrder = Object.assign({}, currentOrder, data.order);
        }
      } catch (_) {
        // Stay honestly in waiting state.
      }
    }

    checkoutStep = 'waiting';
    render();
    startPolling(p);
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
    dialogEl.addEventListener('close', () => {
      stopPolling();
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

    const benefitsHtml = (info.benefits || PREMIUM_BENEFITS).map(
      (b) =>
        '<li class="la-qris-item">' +
        '<span class="la-qris-chk" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>' +
        '<div><strong>' + esc(b.title) + '</strong><span>' + esc(b.desc) + '</span></div>' +
        '</li>'
    ).join('');

    const priceBoxHtml =
      '<div class="la-qris-price-box">' +
      '<div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#fcd34d !important">AKSES LENGKAP · ' + esc(info.short.toUpperCase()) + '</div>' +
      '<div class="la-qris-price">' + esc(info.priceLabel) + ' <span style="font-size:13px;font-weight:600;opacity:.9">/ bulan</span></div>' +
      '<div class="la-qris-daily">' + esc(info.dailyText) + '</div>' +
      '</div>';

    const stepperHtml =
      '<div class="la-qris-stepper" aria-label="Tahap checkout">' +
      '<div class="la-qris-step-pill ' + (checkoutStep === 'pay' ? 'is-active' : 'is-done') + '"><span class="la-qris-step-num">1</span><span>Scan &amp; Bayar</span></div>' +
      '<div class="la-qris-step-pill ' + (checkoutStep === 'waiting' ? 'is-active' : (checkoutStep === 'done' ? 'is-done' : '')) + '"><span class="la-qris-step-num">2</span><span>Menunggu Verifikasi</span></div>' +
      '<div class="la-qris-step-pill ' + (checkoutStep === 'done' ? 'is-done' : '') + '"><span class="la-qris-step-num">3</span><span>Selesai</span></div>' +
      '</div>';

    let rightPanelHtml = '';
    if (checkoutStep === 'done') {
      const targetHref = p === 'pppk' ? '/pppk' : (p === 'school' ? '/sekolah' : '/dashboard?program=cpns');
      rightPanelHtml =
        '<div class="la-qris-pay" style="border-color:#10b981;">' +
        '<div class="la-qris-status-card is-done">' +
        '<div style="width:48px;height:48px;border-radius:999px;background:#047857;color:#fff;font-size:24px;display:inline-flex;align-items:center;justify-content:center;margin:0 auto;">✓</div>' +
        '<h3>Selesai — ' + esc(info.title) + ' Aktif!</h3>' +
        '<p>Pembayaranmu telah terverifikasi. Seluruh fasilitas Premium <strong>' + esc(info.short) + '</strong> sekarang sudah terbuka.</p>' +
        (currentOrder && currentOrder.orderId
          ? '<div class="la-qris-status-meta"><div>ID Pesanan: <strong>' + esc(currentOrder.orderId) + '</strong></div><div>Status: <strong>Lunas / Aktif</strong></div><div>Nominal: <strong>' + esc(info.priceLabel) + '</strong></div></div>'
          : '') +
        '<div class="la-qris-actions" style="margin-top:6px;">' +
        '<a class="la-qris-btn-wa" href="' + esc(targetHref) + '">Mulai Belajar Sekarang</a>' +
        '<button type="button" class="la-qris-btn-sec" id="laQrisDoneClose">Tutup</button>' +
        '</div></div></div>';
    } else if (info.price === 0 || info.isFreePromo) {
      const targetHref = p === 'pppk' ? '/pppk' : (p === 'school' ? '/sekolah' : '/dashboard?program=cpns');
      rightPanelHtml =
        '<div class="la-qris-pay" style="border-color:#10b981;">' +
        '<div class="la-qris-status-card is-done">' +
        '<h3>Gratis Sementara — Rp0</h3>' +
        '<p>Saat ini admin menggratiskan akses program <strong>' + esc(info.short) + '</strong>. Kamu tidak perlu melakukan pembayaran atau scan QRIS.</p>' +
        '<div class="la-qris-actions" style="margin-top:6px;">' +
        '<a class="la-qris-btn-wa" href="' + esc(targetHref) + '">Mulai Belajar Sekarang</a>' +
        '<button type="button" class="la-qris-btn-sec" id="laQrisDoneClose">Tutup</button>' +
        '</div></div></div>';
    } else if (checkoutStep === 'waiting') {
      const orderIdText = currentOrder && currentOrder.orderId ? currentOrder.orderId : '';
      rightPanelHtml =
        '<div class="la-qris-pay" style="border-color:#f59e0b;">' +
        '<div class="la-qris-status-card">' +
        '<h3>Menunggu Verifikasi</h3>' +
        '<p>Checkout belum dinyatakan <strong>Selesai</strong> sampai pembayaran benar-benar terverifikasi oleh admin. Halaman ini otomatis memeriksa status setiap beberapa detik.</p>' +
        '<div class="la-qris-status-meta">' +
        (orderIdText ? '<div>ID Pesanan: <strong>' + esc(orderIdText) + '</strong></div>' : '') +
        '<div>Program: <strong>' + esc(info.title) + '</strong></div>' +
        '<div>Nominal: <strong>' + esc(info.priceLabel) + '</strong></div>' +
        '<div>Status: <strong>Menunggu Verifikasi</strong></div>' +
        (proofDraft ? '<div>Catatan Transfer: <strong>' + esc(proofDraft) + '</strong></div>' : '') +
        '</div>' +
        '<div id="laQrisCheckNote" style="font-size:12px;font-weight:700;color:#92400e;"></div>' +
        '<div class="la-qris-actions" style="margin-top:4px;">' +
        '<button type="button" class="la-qris-btn-wa" id="laQrisCheckNow">Cek Status Pembayaran</button>' +
        '<a id="laQrisWaBtn" class="la-qris-btn-sec" href="' + esc(buildWhatsAppUrl(p, orderIdText)) + '" target="_blank" rel="noopener noreferrer">Kirim Bukti via WhatsApp</a>' +
        '<button type="button" class="la-qris-btn-sec" id="laQrisBackToQr">Kembali ke Gambar QRIS</button>' +
        '</div></div></div>';
    } else {
      rightPanelHtml =
        '<div class="la-qris-pay">' +
        '<div style="font-size:12px;font-weight:800;color:#047857;text-transform:uppercase;letter-spacing:.03em">Scan Langsung · QRIS DANA Bisnis</div>' +
        '<div class="la-qris-img-frame">' +
        '<img src="' + QRIS_IMAGE_URL + '" alt="QRIS DANA Bisnis a.n. ' + esc(MERCHANT.name) + ' NMID ' + esc(MERCHANT.nmid) + '" loading="eager">' +
        '</div>' +
        '<div class="la-qris-merchant">' +
        '<div class="la-qris-row"><span>Nama Merchant</span><strong>' + esc(MERCHANT.name) + ' (DANA Bisnis)</strong></div>' +
        '<div class="la-qris-row"><span>NMID</span><span><strong>' + esc(MERCHANT.nmid) + '</strong> <button type="button" class="la-qris-copy" id="laQrisCopyNmid">Salin</button></span></div>' +
        '<div class="la-qris-row"><span>Nominal</span><strong style="color:#047857">' + esc(info.priceLabel) + '</strong></div>' +
        '</div>' +
        '<div id="laQrisOrderStatus" class="la-qris-order-box" hidden></div>' +
        '<ol class="la-qris-steps">' +
        '<li>Buka aplikasi <strong>DANA</strong>, BCA, BRI, Mandiri, GoPay, OVO, atau ShopeePay berlogo <strong>QRIS</strong>.</li>' +
        '<li>Scan QR di atas (atau unduh gambar QR lalu pilih dari galeri).</li>' +
        '<li>Pastikan nama merchant <strong>' + esc(MERCHANT.name) + '</strong>, masukkan nominal <strong>' + esc(info.priceLabel) + '</strong>, lalu selesaikan pembayaran.</li>' +
        '<li>Setelah transfer berhasil, tekan <strong>Saya Sudah Bayar</strong>. Status <strong>Selesai</strong> muncul otomatis setelah pembayaran terverifikasi.</li>' +
        '</ol>' +
        '<div class="la-qris-proof-wrap">' +
        '<label for="laQrisProofNote">Nama Pengirim / Catatan Transfer (opsional)</label>' +
        '<input id="laQrisProofNote" type="text" maxlength="160" placeholder="Contoh: Budi / DANA 0812xxxx" value="' + esc(proofDraft) + '">' +
        '</div>' +
        '<div class="la-qris-actions">' +
        '<button type="button" class="la-qris-btn-wa" id="laQrisPaidBtn">Saya Sudah Bayar</button>' +
        '<a id="laQrisWaBtn" class="la-qris-btn-sec" href="' + esc(buildWhatsAppUrl(p, (currentOrder && currentOrder.orderId) || '')) + '" target="_blank" rel="noopener noreferrer">Kirim Bukti via WhatsApp</a>' +
        '<a class="la-qris-btn-sec" href="' + QRIS_IMAGE_URL + '" download="QRIS-DANA-LulusAja-safrizal.jpg" target="_blank" rel="noopener noreferrer">Unduh / Perbesar Gambar QRIS</a>' +
        '</div>' +
        '<p class="la-qris-footnote">Dana masuk langsung ke QRIS DANA Bisnis a.n. <strong>' + esc(MERCHANT.name) + '</strong>. Status belum dianggap <strong>Selesai</strong> sampai mutasi pembayaran terverifikasi (static QRIS tidak mengirim notifikasi otomatis).</p>' +
        '</div>';
    }

    dlg.innerHTML =
      '<div class="la-qris-wrap">' +
      '<button type="button" class="la-qris-close" id="laQrisClose" aria-label="Tutup jendela">×</button>' +
      '<div class="la-qris-head">' +
      '<span class="la-qris-eyebrow">Akses Premium · Pembayaran QRIS DANA Bisnis</span>' +
      '<h2 id="laQrisTitle" tabindex="-1" style="outline:none">' + esc(info.title) + '</h2>' +
      '<p>Bayar langsung ke QRIS DANA Bisnis a.n. <strong>' + esc(MERCHANT.name) + '</strong>. Akses berlaku khusus untuk program <strong>' + esc(info.short) + '</strong> tanpa debit otomatis.</p>' +
      '</div>' +
      stepperHtml +
      '<div class="la-qris-tabs" role="tablist" aria-label="Pilih Program Premium">' + tabsHtml + '</div>' +
      '<div class="la-qris-grid">' +
      '<div class="la-qris-panel">' +
      priceBoxHtml +
      '<div style="font-size:12px;font-weight:800;color:#0F2338;margin-bottom:8px;text-transform:uppercase;letter-spacing:.03em">Fasilitas Premium ' + esc(info.short) + '</div>' +
      '<ul class="la-qris-list">' + benefitsHtml + '</ul>' +
      '<div class="la-qris-free-note"><strong>Bandingkan dengan Gratis:</strong> ' + esc(info.freeNote) + '</div>' +
      '</div>' +
      rightPanelHtml +
      '</div></div>';

    dlg.querySelector('#laQrisClose').addEventListener('click', close);
    dlg.querySelectorAll('[data-la-qris-prog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopPolling();
        activeProgram = normProgram(btn.dataset.laQrisProg);
        checkoutStep = 'pay';
        proofDraft = '';
        currentOrder = null;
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
    const paidBtn = dlg.querySelector('#laQrisPaidBtn');
    if (paidBtn) {
      paidBtn.addEventListener('click', () => {
        paidBtn.disabled = true;
        paidBtn.textContent = 'Mencatat status…';
        submitCheckoutDone(p);
      });
    }
    const checkNowBtn = dlg.querySelector('#laQrisCheckNow');
    if (checkNowBtn) {
      checkNowBtn.addEventListener('click', async () => {
        checkNowBtn.disabled = true;
        checkNowBtn.textContent = 'Memeriksa…';
        await checkOrderCompletion(p);
        if (checkNowBtn.isConnected) {
          checkNowBtn.disabled = false;
          checkNowBtn.textContent = 'Cek Status Pembayaran';
        }
      });
    }
    const backQrBtn = dlg.querySelector('#laQrisBackToQr');
    if (backQrBtn) {
      backQrBtn.addEventListener('click', () => {
        stopPolling();
        checkoutStep = 'pay';
        render();
      });
    }
    const doneCloseBtn = dlg.querySelector('#laQrisDoneClose');
    if (doneCloseBtn) {
      doneCloseBtn.addEventListener('click', close);
    }
  }

  async function open(opts = {}) {
    stopPolling();
    activeProgram = normProgram(opts.program || 'cpns');
    currentOrder = null;
    checkoutStep = 'pay';
    proofDraft = '';
    const dlg = ensureDialog();
    render();
    if (!dlg.open) dlg.showModal();
    const t = dlg.querySelector('#laQrisTitle');
    if (t) t.focus({ preventScroll: true });
    await refreshLivePricing();
    if (dlg.open && checkoutStep === 'pay') render();
    if (PROGRAM_INFO[activeProgram].price > 0) {
      requestOrderIfEligible(activeProgram);
    }
  }

  function close() {
    stopPolling();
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
