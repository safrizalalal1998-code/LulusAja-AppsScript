// LulusAja 2.0 — Phase 08.1 Account & Settings Hub (/akun)
(function () {
  'use strict';
  const sh = () => window.LulusAjaShell;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => sh().esc(v);

  const TABS = [
    { id: 'profil', label: 'Profil Saya' },
    { id: 'langganan', label: 'Paket dan Langganan' },
    { id: 'transaksi', label: 'Riwayat Transaksi' },
    { id: 'pengaturan', label: 'Pengaturan' },
    { id: 'keamanan', label: 'Keamanan Akun' },
    { id: 'bantuan', label: 'Pusat Bantuan' },
  ];

  const state = { program: 'cpns', tab: 'profil', prefs: null, profileData: null };

  function showAlert(msg, isErr) {
    const el = $('akAlert');
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isErr ? '#dc2626' : '#047857';
    el.style.color = isErr ? '#991b1b' : '#065f46';
    setTimeout(() => { el.hidden = true; }, 4000);
  }

  function renderTabs() {
    $('akTabs').innerHTML = TABS.map(
      (t) => `<button type="button" data-aktab="${t.id}" class="la-btn la-btn-sm shrink-0 ${state.tab === t.id ? 'la-btn-navy' : ''}">${esc(t.label)}</button>`
    ).join('');
    $('akTabs').querySelectorAll('[data-aktab]').forEach((b) =>
      b.addEventListener('click', () => {
        state.tab = b.dataset.aktab;
        const url = new URL(window.location.href);
        url.searchParams.set('tab', state.tab);
        window.history.replaceState({}, '', url.toString());
        renderTabs();
        renderContent();
      })
    );
  }

  async function renderContent() {
    const box = $('akBody');
    const fbUser = window.LulusAjaFirebase && window.LulusAjaFirebase.getCurrentUser ? window.LulusAjaFirebase.getCurrentUser() : null;

    const pd = state.profileData || {};
    const isOwner = Boolean(pd.user && (pd.user.isOwner || pd.user.role === 'super_admin'));
    const isOwnerPrem = Boolean(pd.isOwnerPremium || isOwner);

    if (state.tab === 'profil') {
      box.innerHTML = fbUser
        ? `<div class="grid gap-3"><div class="flex flex-wrap items-center gap-2"><h2 class="text-lg font-extrabold m-0">Profil Saya</h2>` +
          (isOwner ? `<span class="la-tag" style="background:#fff4cc;color:#7a5400;border:1px solid #d4a028">Super Admin</span>` : '') +
          `</div>` +
          (isOwnerPrem
            ? `<div class="p-3.5 rounded-xl border text-sm" style="background:#fffaf0;border-color:#d4a028;color:#5c3d00"><strong>Premium Pemilik — Aktif</strong><div class="text-xs mt-0.5">Seluruh akses fitur dan simulasi terbuka otomatis tanpa permintaan pembayaran.</div></div>`
            : '') +
          `<div class="grid sm:grid-cols-2 gap-3 text-sm">` +
          `<div class="p-3.5 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Nama</div><div class="font-bold mt-0.5">${esc(fbUser.displayName || 'Peserta LulusAja')}</div></div>` +
          `<div class="p-3.5 rounded-xl border" style="border-color:var(--line)"><div class="text-xs" style="color:var(--muted)">Email</div><div class="font-bold mt-0.5">${esc(fbUser.email || '—')}</div></div></div>` +
          `<div class="flex flex-wrap gap-2"><a href="/?auth=profile" class="la-btn la-btn-sm w-fit">Edit Profil</a>` +
          (isOwner ? `<a href="/admin" class="la-btn la-btn-sm la-btn-navy w-fit">Buka Panel Super Admin</a>` : '') +
          `</div></div>`
        : `<div class="grid gap-3"><h2 class="text-lg font-extrabold m-0">Belum Masuk</h2><p class="text-sm m-0" style="color:var(--muted)">Masuk atau daftar akun gratis untuk menyimpan profil dan seluruh riwayat belajar lintas perangkat.</p><div class="flex gap-2"><a href="/?auth=login&program=${state.program}" class="la-btn la-btn-sm">Masuk</a><a href="/?auth=register&program=${state.program}" class="la-btn la-btn-sm la-btn-primary">Daftar Gratis</a></div></div>`;
      return;
    }

    if (state.tab === 'langganan') {
      if (isOwnerPrem) {
        box.innerHTML =
          `<div class="grid gap-4"><h2 class="text-lg font-extrabold m-0">Paket dan Langganan</h2>` +
          `<article class="p-5 rounded-2xl border-2 grid gap-2" style="border-color:#d4a028;background:#fffaf0;color:#5c3d00">` +
          `<span class="la-tag w-fit" style="background:#d4a028;color:#fff">SUPER ADMIN</span>` +
          `<div class="text-2xl font-extrabold" style="color:#3d2900">Premium Pemilik — Aktif</div>` +
          `<p class="text-sm m-0">Hak akses Premium penuh untuk CPNS, PPPK, Sekolah, simulasi CAT, dan seluruh laporan PDF diberikan secara otomatis untuk pemilik terverifikasi tanpa biaya atau permintaan pembayaran.</p>` +
          `<div class="flex flex-wrap gap-2 mt-2"><a href="/admin" class="la-btn la-btn-sm la-btn-navy w-fit">Buka Panel Super Admin</a><a href="/dashboard?program=${state.program}" class="la-btn la-btn-sm w-fit">Kembali ke Dashboard</a></div>` +
          `</article></div>`;
        return;
      }
      let livePp = null;
      try {
        const cfgRes = await fetch('/api/config/public', { cache: 'no-store' }).then((r) => r.json());
        if (cfgRes && cfgRes.ok && cfgRes.config && cfgRes.config.programPricing) livePp = cfgRes.config.programPricing;
      } catch (_) {}
      const PRICING_MAP = {
        cpns: { label: 'CPNS', priceNum: 50000, price: 'Rp50.000', daily: 'Setara sekitar Rp1.667 per hari (30 hari)', cta: 'Aktifkan Premium CPNS', items: ['Seluruh bank soal CPNS yang tersedia', 'Latihan TWK, TIU dan TKP', 'Simulasi CAT lengkap & pembahasan langkah demi langkah', 'Rotasi soal otomatis, latihan adaptif & buku kesalahan', 'Grafik nilai, rencana belajar & laporan PDF'] },
        pppk: { label: 'PPPK', priceNum: 50000, price: 'Rp50.000', daily: 'Setara sekitar Rp1.667 per hari (30 hari)', cta: 'Aktifkan Premium PPPK', items: ['Bank soal PPPK yang tersedia', 'Kompetensi teknis, manajerial, sosial kultural & wawancara', 'Simulasi ujian PPPK & pembahasan lengkap', 'Rotasi soal otomatis, latihan adaptif & buku kesalahan', 'Rencana belajar personal & laporan PDF'] },
        school: { label: 'Sekolah', priceNum: 100000, price: 'Rp100.000', daily: 'Setara sekitar Rp3.333 per hari (30 hari)', cta: 'Aktifkan Premium Sekolah', items: ['Materi sesuai jenjang SD/MI, SMP/MTs, SMA/MA & SMK', 'Mata pelajaran tersedia, latihan harian & kuis interaktif', 'Latihan matematika otomatis, soal bergambar & permainan edukatif', 'Persiapan ulangan & TKA sesuai jenjang', 'Rapor perkembangan orang tua & unduh PDF'] },
      };
      if (livePp) {
        ['cpns', 'pppk', 'school'].forEach((k) => {
          if (!livePp[k]) return;
          PRICING_MAP[k].priceNum = Number(livePp[k].price || 0);
          PRICING_MAP[k].price = livePp[k].priceLabel || PRICING_MAP[k].price;
          PRICING_MAP[k].daily = livePp[k].dailyText || PRICING_MAP[k].daily;
          PRICING_MAP[k].cta = livePp[k].ctaLabel || PRICING_MAP[k].cta;
        });
      }
      const pr = PRICING_MAP[state.program] || PRICING_MAP.cpns;
      const isFreeNow = pr.priceNum === 0;
      const fmtLine = (k) => PRICING_MAP[k].priceNum === 0 ? 'Gratis' : `${PRICING_MAP[k].price}/bulan`;
      const waConfirm = encodeURIComponent(
        `Halo Admin LulusAja, saya ingin konfirmasi pembayaran Premium ${pr.label} (${pr.price}/bulan).\n` +
        `Nama: ${(fbUser && fbUser.displayName) || '(isi nama)'}\n` +
        `Email: ${(fbUser && fbUser.email) || '(isi email)'}\n` +
        `QRIS: DANA Bisnis a.n. safrizal (NMID ID1026521503486)`
      );
      const qrisSection = isFreeNow
        ? `<section class="p-5 rounded-2xl border grid gap-2 text-sm" style="border-color:var(--em);background:#ecfdf5;color:#065f46">` +
          `<h3 class="text-base font-extrabold m-0">Program ${esc(pr.label)} Sedang Digratiskan Sementara (Rp0)</h3>` +
          `<p class="text-xs m-0 leading-relaxed">Kamu tidak perlu melakukan pembayaran QRIS saat ini. Langsung buka ruang belajar untuk mulai berlatih.</p>` +
          `<a href="/dashboard?program=${esc(state.program)}" class="la-btn la-btn-sm la-btn-primary w-fit mt-1">Mulai Belajar Sekarang</a></section>`
        : `<section class="p-5 rounded-2xl border grid md:grid-cols-[240px_1fr] gap-5 items-center" style="border-color:var(--em);background:var(--card)">` +
          `<div class="mx-auto w-full max-w-[240px] p-2 rounded-xl border bg-white" style="border-color:#cbd5e1"><img src="/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg" alt="QRIS DANA Bisnis a.n. safrizal NMID ID1026521503486" class="w-full h-auto block rounded-lg"></div>` +
          `<div class="grid gap-2.5 text-sm">` +
          `<span class="la-tag w-fit" style="background:#fef3c7;color:#92400e">QRIS DANA BISNIS RESMI</span>` +
          `<h3 class="text-base md:text-lg font-extrabold m-0">Scan &amp; Bayar Langsung ke DANA a.n. safrizal</h3>` +
          `<div class="text-xs grid gap-1" style="color:var(--muted)"><div>Merchant: <strong style="color:var(--ink)">safrizal (DANA Bisnis)</strong></div><div>NMID: <strong style="color:var(--ink)">ID1026521503486</strong></div><div>Nominal ${esc(pr.label)} Premium: <strong style="color:#047857">${esc(pr.price)} / bulan</strong></div></div>` +
          `<p class="text-xs m-0 leading-relaxed" style="color:var(--muted)">Dana masuk langsung ke QRIS DANA Bisnis pemilik. Setelah transfer, kirim bukti pembayaran melalui WhatsApp agar status pesanan diverifikasi dari <strong>Menunggu</strong> menjadi <strong>Lunas</strong>.</p>` +
          `<div class="flex flex-wrap gap-2 pt-1"><a href="https://wa.me/6281265028078?text=${waConfirm}" target="_blank" rel="noopener noreferrer" class="la-btn la-btn-sm la-btn-primary">Konfirmasi via WhatsApp</a><a href="/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg" download="QRIS-DANA-LulusAja-safrizal.jpg" target="_blank" rel="noopener noreferrer" class="la-btn la-btn-sm">Unduh Gambar QRIS</a></div>` +
          `</div></section>`;
      box.innerHTML =
        `<div class="grid gap-4"><h2 class="text-lg font-extrabold m-0">Paket dan Langganan</h2>` +
        `<div class="grid md:grid-cols-2 gap-3 items-stretch">` +
        `<article class="p-5 rounded-2xl border flex flex-col gap-2.5" style="border-color:var(--line)"><span class="la-tag w-fit h-fit" style="background:var(--bg);color:var(--muted)">GRATIS</span><div class="text-2xl font-extrabold">Rp0 <span class="text-xs font-medium">/ tanpa batas</span></div><ul class="text-xs leading-relaxed pl-4 m-0 list-disc space-y-1" style="color:var(--muted)"><li>Maksimal 10 soal unik lintas seluruh program</li><li>Pembahasan soal &amp; penilaian otomatis</li><li>Progres belajar &amp; riwayat latihan dasar</li><li>Akses HP dan laptop</li></ul></article>` +
        `<article class="p-5 rounded-2xl border-2 flex flex-col gap-2.5" style="border-color:#d4a028;background:linear-gradient(145deg,#fffbeb 0%,#fef3c7 55%,#fde68a 100%);color:#451a03"><span class="la-tag w-fit h-fit" style="background:linear-gradient(135deg,#d4a028,#b45309);color:#fff">★ PREMIUM · ${esc(pr.label.toUpperCase())}</span><div class="text-2xl font-extrabold" style="color:#451a03">${esc(pr.price)} <span class="text-xs font-medium" style="color:#78350f">${isFreeNow ? '/ promo sementara' : '/ bulan'}</span></div><div class="text-xs font-bold" style="color:#92400e">${esc(pr.daily)}</div><ul class="text-xs leading-relaxed pl-4 m-0 list-disc space-y-1" style="color:#5c3d00">${pr.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><button type="button" data-la-open-qris="${esc(state.program)}" class="la-btn la-btn-sm la-btn-gold w-full mt-auto">${esc(pr.cta)}</button></article>` +
        `</div>` +
        `<p class="text-xs m-0" style="color:var(--muted)">Langganan berlaku terpisah per program: <strong>CPNS ${esc(fmtLine('cpns'))}</strong> · <strong>PPPK ${esc(fmtLine('pppk'))}</strong> · <strong>Sekolah ${esc(fmtLine('school'))}</strong>. Mengganti program tidak memindahkan akses Premium.</p>` +
        qrisSection +
        `</div>`;
      return;
    }

    if (state.tab === 'transaksi') {
      box.innerHTML =
        `<div class="grid gap-3"><h2 class="text-lg font-extrabold m-0">Riwayat Transaksi</h2>` +
        `<p class="text-sm m-0" style="color:var(--muted)">Seluruh konfirmasi pembayaran QRIS dicatat pada portal peserta.</p>` +
        `<a href="/?preview=peserta" class="la-btn la-btn-sm w-fit">Buka Portal Pembayaran &amp; Status</a></div>`;
      return;
    }

    if (state.tab === 'pengaturan') {
      const dark = document.body.classList.contains('dark');
      const lg = document.body.classList.contains('text-lg-mode');
      const rm = document.body.classList.contains('reduce-motion');
      const daily = (state.prefs && state.prefs[state.program] && state.prefs[state.program].dailyGoal) || 10;
      box.innerHTML =
        `<form id="akSetForm" class="grid gap-4 max-w-lg">` +
        `<h2 class="text-lg font-extrabold m-0">Pengaturan Belajar &amp; Tampilan</h2>` +
        `<label class="grid gap-1 text-xs font-bold">Program Belajar Aktif (tidak menghapus riwayat)<select id="setProgram" class="la-input"><option value="cpns"${state.program === 'cpns' ? ' selected' : ''}>CPNS</option><option value="pppk"${state.program === 'pppk' ? ' selected' : ''}>PPPK</option><option value="school"${state.program === 'school' ? ' selected' : ''}>Sekolah (SD/SMP/SMA/SMK)</option></select></label>` +
        `<label class="grid gap-1 text-xs font-bold">Target Soal Harian<input id="setDaily" type="number" min="1" max="100" value="${daily}" class="la-input"></label>` +
        `<div class="grid gap-2 pt-2 border-t text-sm" style="border-color:var(--line)">` +
        `<label class="flex items-center gap-2 cursor-pointer"><input id="setDark" type="checkbox"${dark ? ' checked' : ''}> Mode gelap</label>` +
        `<label class="flex items-center gap-2 cursor-pointer"><input id="setLg" type="checkbox"${lg ? ' checked' : ''}> Ukuran teks lebih besar (A+)</label>` +
        `<label class="flex items-center gap-2 cursor-pointer"><input id="setRm" type="checkbox"${rm ? ' checked' : ''}> Kurangi animasi (aksesibilitas)</label>` +
        `</div>` +
        `<button type="submit" class="la-btn la-btn-primary w-fit">Simpan Pengaturan</button></form>`;

      $('akSetForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const nextProg = $('setProgram').value;
        const d = $('setDark').checked;
        const l = $('setLg').checked;
        const r = $('setRm').checked;
        document.body.classList.toggle('dark', d);
        document.body.classList.toggle('text-lg-mode', l);
        document.body.classList.toggle('reduce-motion', r);
        try {
          localStorage.setItem('la_dark', d ? '1' : '0');
          localStorage.setItem('la_text_lg', l ? '1' : '0');
          localStorage.setItem('la_reduce_motion', r ? '1' : '0');
        } catch (_) {}
        state.program = sh().setActiveProgram(nextProg);
        const body = { activeProgram: nextProg, onboardingCompleted: true };
        body[nextProg] = { dailyGoal: Math.max(1, Number($('setDaily').value) || 10) };
        try {
          await sh().apiFetch('/api/workspace/onboarding', { method: 'POST', body: JSON.stringify(body) });
          await sh().mount({ activeRoute: 'pengaturan', program: nextProg, title: 'Akun & Pengaturan' });
          showAlert('Pengaturan berhasil disimpan. Riwayat belajarmu tetap utuh.');
        } catch (e) {
          showAlert('Tampilan disimpan di perangkat ini. Masuk untuk menyinkronkan target ke akun.', false);
        }
      });
      return;
    }

    if (state.tab === 'keamanan') {
      const verified = Boolean(fbUser && fbUser.emailVerified);
      const verifyBlock = fbUser
        ? (verified
            ? `<div class="p-3.5 rounded-xl border text-sm" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46"><strong>Email Terverifikasi</strong><div class="text-xs mt-0.5">Email akun Anda sudah terverifikasi untuk pemulihan dan keamanan tambahan.</div></div>`
            : `<div class="p-3.5 rounded-xl border grid gap-2 text-sm" style="border-color:var(--line);background:var(--bg)">` +
              `<div class="flex flex-wrap items-center gap-2"><strong>Verifikasi Email (Opsional)</strong><span class="la-tag" style="background:#e2e8f0;color:#334155">Belum diverifikasi</span></div>` +
              `<p class="text-xs m-0" style="color:var(--muted)">Anda tetap dapat belajar dan mengakses seluruh fitur akun biasa tanpa verifikasi. Memverifikasi email sangat disarankan untuk memudahkan pemulihan kata sandi, menjaga keamanan akun, dan mengaktifkan tindakan akun sensitif.</p>` +
              `<div class="flex flex-wrap gap-2"><button type="button" id="akVerifyEmailBtn" class="la-btn la-btn-sm la-btn-primary w-fit">Verifikasi Email</button><button type="button" id="akVerifyCheckBtn" class="la-btn la-btn-sm w-fit">Periksa Status</button></div>` +
              `</div>`)
        : '';
      box.innerHTML =
        `<div class="grid gap-3"><h2 class="text-lg font-extrabold m-0">Keamanan Akun</h2>` +
        `<p class="text-sm m-0" style="color:var(--muted)">Autentikasi dikelola oleh Firebase Authentication. Kata sandi minimal 8 karakter dan tidak pernah disimpan sebagai teks biasa.</p>` +
        verifyBlock +
        `<div class="flex flex-wrap gap-2"><a href="/?auth=forgot" class="la-btn la-btn-sm">Reset Kata Sandi</a><a href="/?auth=profile" class="la-btn la-btn-sm">Kelola Akun</a></div></div>`;
      const vBtn = $('akVerifyEmailBtn');
      const fb = window.LulusAjaFirebase;
      if (vBtn && fb && fb.resendVerificationEmail) {
        vBtn.addEventListener('click', async () => {
          vBtn.disabled = true;
          try {
            await fb.resendVerificationEmail();
            showAlert('Tautan verifikasi opsional telah dikirim ke email Anda.', false);
          } catch (e) {
            showAlert(e.message || 'Gagal mengirim email verifikasi.', true);
            vBtn.disabled = false;
          }
        });
      }
      const cBtn = $('akVerifyCheckBtn');
      if (cBtn && fb && fb.refreshVerificationStatus) {
        cBtn.addEventListener('click', async () => {
          try {
            const res = await fb.refreshVerificationStatus();
            if (res && res.verified) {
              showAlert('Email Anda berhasil terverifikasi.', false);
              renderContent();
            } else {
              showAlert('Email belum terverifikasi. Aktivitas belajar tetap berjalan normal.', false);
            }
          } catch (e) {
            showAlert(e.message || 'Gagal memeriksa status verifikasi.', true);
          }
        });
      }
      return;
    }

    // bantuan
    box.innerHTML =
      `<div class="grid gap-4"><h2 class="text-lg font-extrabold m-0">Pusat Bantuan</h2>` +
      `<div class="grid gap-2.5 text-sm">` +
      `<details class="p-3.5 rounded-xl border" style="border-color:var(--line)"><summary class="font-bold cursor-pointer">Apakah LulusAja merupakan situs resmi pemerintah?</summary><p class="text-xs m-0 mt-2" style="color:var(--muted)">Bukan. LulusAja adalah platform belajar independen Indonesia untuk persiapan CPNS, PPPK, dan Sekolah.</p></details>` +
      `<details class="p-3.5 rounded-xl border" style="border-color:var(--line)"><summary class="font-bold cursor-pointer">Apakah mengganti program akan menghapus riwayat nilai?</summary><p class="text-xs m-0 mt-2" style="color:var(--muted)">Tidak. Seluruh riwayat ujian CPNS, PPPK, dan Sekolah tetap tersimpan terpisah dan aman.</p></details>` +
      `<details class="p-3.5 rounded-xl border" style="border-color:var(--line)"><summary class="font-bold cursor-pointer">Bagaimana cara mengunduh laporan PDF?</summary><p class="text-xs m-0 mt-2" style="color:var(--muted)">Buka halaman Hasil dan Analisis, pilih percobaan yang ingin diunduh, lalu klik tombol Unduh PDF A4.</p></details>` +
      `</div>` +
      `<a href="https://wa.me/6285161803799" target="_blank" rel="noopener noreferrer" class="la-btn la-btn-sm la-btn-primary w-fit">Hubungi Dukungan WhatsApp</a></div>`;
  }

  async function init() {
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) { try { await fb.ready; } catch (_) {} }
    state.program = sh().getActiveProgram();
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('tab') && TABS.some((t) => t.id === sp.get('tab'))) state.tab = sp.get('tab');
    await sh().mount({ activeRoute: state.tab, program: state.program, title: 'Akun & Pengaturan' });
    try {
      const ob = await sh().apiFetch('/api/workspace/onboarding');
      state.prefs = ob.preferences || null;
    } catch (_) {}
    if (fb && fb.getUser && fb.getUser()) {
      try {
        state.profileData = await sh().apiFetch('/api/profile');
      } catch (_) {}
    }
    renderTabs();
    renderContent();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
