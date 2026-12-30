// LulusAja 2.0 — Phase 02 Super Admin Management Center Client
(function () {
  'use strict';

  const TAB_TITLES = {
    overview: 'Ringkasan',
    users: 'Manajemen Pengguna',
    finance: 'Keuangan & Verifikasi QRIS',
    subscriptions: 'Paket & Voucher CPNS',
    questions: 'Bank Soal & Konten',
    pppk: 'Bank Soal & Kurikulum PPPK',
    school: 'Sekolah & Kelas',
    reports: 'Laporan & Analisis Hasil Ujian',
    cms: 'Manajemen Konten Website',
    system: 'Status Sistem & Audit',
  };

  let currentTab = 'overview';
  let currentRange = '30d';
  const $ = (id) => document.getElementById(id);

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rupiah(n) {
    return 'Rp' + (Number(n) || 0).toLocaleString('id-ID');
  }

  function fmtDate(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
  }

  function showAlert(msg, kind = 'ok') {
    const el = $('admAlert');
    if (!msg) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = msg;
    el.style.background = kind === 'error' ? '#fef3f2' : '#ecfdf3';
    el.style.color = kind === 'error' ? '#b42318' : '#067647';
    el.style.borderColor = kind === 'error' ? '#fecdca' : '#abefc6';
  }

  function confirmModal(msg, onOk) {
    const dlg = $('admConfirm');
    $('admConfirmText').textContent = msg;
    $('admConfirmOk').onclick = () => { dlg.close(); onOk(); };
    $('admConfirmCancel').onclick = () => dlg.close();
    dlg.showModal();
  }

  async function api(path, method = 'GET', body = null) {
    return window.LulusAjaFirebase.apiCall(path, method, body);
  }

  async function renderOverview() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat data agregat dari database…</div>';
    try {
      const res = await api('/api/admin/metrics?range=' + encodeURIComponent(currentRange));
      const m = res.metrics;
      const t = m.totals;
      const ss = res.siteStats || { totalVisits: 0, todayVisits: 0, activeSubscribers: t.premiumUsers || 0 };
      const cards = [
        ['Total Kunjungan Website', Number(ss.totalVisits || 0).toLocaleString('id-ID')],
        ['Kunjungan Hari Ini', Number(ss.todayVisits || 0).toLocaleString('id-ID')],
        ['Pelanggan Berlangganan', Number(ss.activeSubscribers || 0).toLocaleString('id-ID')],
        ['Total Pengguna', t.registeredUsers],
        ['Aktif Hari Ini', t.activeToday],
        ['Aktif 7 Hari', t.activeWeek],
        ['Aktif 30 Hari', t.activeMonth],
        ['Registrasi Baru', t.newRegistrations],
        ['Pengguna Gratis', t.freeUsers],
        ['Pengguna Premium', t.premiumUsers],
        ['Segera Berakhir (7 hari)', t.expiringSoon],
        ['Pembayaran Menunggu', t.pendingPayments],
        ['Pendapatan Hari Ini', rupiah(t.revenueToday)],
        ['Pendapatan Bulan Ini', rupiah(t.revenueMonth)],
        ['Total Soal Terbit', t.publishedQuestions],
        ['Ujian Selesai', t.completedExams],
        ['Rata-rata Skor', t.averageScore === null ? 'Belum ada data' : t.averageScore],
      ];
      body.innerHTML =
        '<div class="flex flex-wrap items-center justify-between gap-3 mb-4">' +
        '<p class="text-sm m-0" style="color:var(--muted)">Data nyata dari Firestore & bank soal terbit. Tidak ada angka simulasi.</p>' +
        '<select id="admRangeSel" class="adm-input w-auto" aria-label="Filter rentang waktu">' +
        [['today', 'Hari ini'], ['yesterday', 'Kemarin'], ['7d', '7 hari terakhir'], ['30d', '30 hari terakhir'], ['year', 'Tahun ini']]
          .map(([v, l]) => `<option value="${v}" ${v === currentRange ? 'selected' : ''}>${l}</option>`).join('') +
        '</select></div>' +
        '<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-5">' +
        cards.map(([k, v]) => `<div class="adm-card p-4"><div class="text-xs font-semibold mb-1" style="color:var(--muted)">${esc(k)}</div><div class="text-xl font-extrabold">${esc(v)}</div></div>`).join('') +
        '</div>' +
        '<div class="grid md:grid-cols-2 gap-4">' +
        '<div class="adm-card p-5"><h2 class="text-sm font-extrabold mb-3">Program Terpopuler</h2>' +
        (m.popularPrograms.some((p) => p.count > 0)
          ? '<ul class="grid gap-2 text-sm m-0 p-0 list-none">' + m.popularPrograms.map((p) => `<li class="flex justify-between"><span>${esc(p.program.toUpperCase())}</span><strong>${p.count}</strong></li>`).join('') + '</ul>'
          : '<p class="text-sm m-0" style="color:var(--muted)">Belum ada pengguna yang memilih program.</p>') +
        '</div>' +
        '<div class="adm-card p-5"><h2 class="text-sm font-extrabold mb-3">Topik Paling Menantang</h2>' +
        (m.challengingTopics.length
          ? '<ul class="grid gap-2 text-sm m-0 p-0 list-none">' + m.challengingTopics.map((x) => `<li class="flex justify-between"><span>${esc(x.topic)}</span><strong>${x.misses}</strong></li>`).join('') + '</ul>'
          : '<p class="text-sm m-0" style="color:var(--muted)">Belum ada riwayat ujian selesai yang cukup untuk analisis.</p>') +
        '</div></div>';
      $('admRangeSel').addEventListener('change', (ev) => {
        currentRange = ev.target.value;
        renderOverview();
      });
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm text-red-700">${esc(err.message)}</div>`;
    }
  }

  async function renderUsers() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat daftar pengguna…</div>';
    try {
      const res = await api('/api/admin/users?pageSize=50');
      const rows = res.users || [];
      body.innerHTML =
        '<div class="adm-card p-4 mb-4 flex flex-wrap gap-2 items-center">' +
        '<input id="admUserSearch" class="adm-input max-w-xs" placeholder="Cari nama atau email…">' +
        '<span class="text-xs font-semibold" style="color:var(--muted)">Total tampil: ' + rows.length + '</span></div>' +
        '<div class="adm-card overflow-x-auto"><table><thead><tr><th>Nama</th><th>Email</th><th>Program</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="admUserRows">' +
        (rows.length
          ? rows.map((u) => `<tr><td>${esc(u.displayName || '—')}</td><td>${esc(u.email)}</td><td>${esc((u.program || '—').toUpperCase())}</td><td>${esc(u.role)}</td><td>${u.suspended ? 'Ditangguhkan' : 'Aktif'}</td><td><button class="adm-btn py-1 px-2 min-h-[32px] text-xs" data-adm-toggle-suspend="${esc(u.uid)}" data-suspended="${u.suspended ? '1' : '0'}">${u.suspended ? 'Aktifkan' : 'Tangguhkan'}</button></td></tr>`).join('')
          : '<tr><td colspan="6" style="color:var(--muted)">Belum ada pengguna terdaftar pada database ini.</td></tr>') +
        '</tbody></table></div>';
      const search = $('admUserSearch');
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        body.querySelectorAll('#admUserRows tr').forEach((tr) => {
          tr.hidden = q ? !tr.textContent.toLowerCase().includes(q) : false;
        });
      });
      body.querySelectorAll('[data-adm-toggle-suspend]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const uid = btn.dataset.admToggleSuspend;
          const next = btn.dataset.suspended !== '1';
          confirmModal(
            next ? 'Tangguhkan akses akun ini?' : 'Aktifkan kembali akun ini?',
            async () => {
              try {
                await api('/api/admin/users/' + encodeURIComponent(uid) + '/status', 'POST', { suspended: next });
                showAlert('Status akun diperbarui.');
                renderUsers();
              } catch (e) { showAlert(e.message, 'error'); }
            }
          );
        });
      });
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm text-red-700">${esc(err.message)}</div>`;
    }
  }

  async function renderFinance() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat pesanan QRIS…</div>';
    try {
      const res = await api('/api/admin/orders?pageSize=100');
      const orders = res.orders || [];
      body.innerHTML =
        '<div class="adm-card p-4 mb-4 flex flex-wrap justify-between items-center gap-3">' +
        '<div class="text-sm"><strong>QRIS DANA Bisnis:</strong> safrizal · NMID <code>ID1026521503486</code> · WA <code>6281265028078</code></div>' +
        '<button id="admExportCsv" class="adm-btn adm-btn-navy">Ekspor CSV</button></div>' +
        '<div class="adm-card overflow-x-auto"><table><thead><tr><th>Order ID</th><th>Email</th><th>Paket</th><th>Nominal</th><th>Status</th><th>Referensi</th><th>Aksi</th></tr></thead><tbody>' +
        (orders.length
          ? orders.map((o) => `<tr><td>${esc(o.orderId || o.id)}</td><td>${esc(o.email)}</td><td>${esc(o.packId)}</td><td>${rupiah(o.amount)}</td><td>${esc(o.status)}</td><td>${esc(o.reference || '—')}</td><td>${o.status === 'Menunggu' ? `<button class="adm-btn adm-btn-primary py-1 px-2 min-h-[32px] text-xs" data-adm-approve="${esc(o.orderId || o.id)}">Verifikasi Lunas</button>` : 'Selesai'}</td></tr>`).join('')
          : '<tr><td colspan="7" style="color:var(--muted)">Belum ada pesanan QRIS tercatat.</td></tr>') +
        '</tbody></table></div>';
      $('admExportCsv').addEventListener('click', async () => {
        try {
          const token = await window.LulusAjaFirebase.getIdToken();
          const r = await fetch('/api/admin/orders/export', { headers: { Authorization: 'Bearer ' + token } });
          if (!r.ok) throw new Error('Gagal mengekspor CSV.');
          const blob = await r.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = 'lulusaja-orders.csv'; a.click();
          URL.revokeObjectURL(url);
        } catch (e) { showAlert(e.message, 'error'); }
      });
      body.querySelectorAll('[data-adm-approve]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const orderId = btn.dataset.admApprove;
          const dlg = $('admRefDialog');
          const inp = $('admRefInput');
          $('admRefOrderLabel').textContent = `Order ID: ${orderId}. Pastikan dana sudah masuk ke DANA Bisnis a.n. safrizal sebelum mengaktifkan Premium.`;
          inp.value = '';
          $('admRefCancel').onclick = () => dlg.close();
          $('admRefForm').onsubmit = async (ev) => {
            ev.preventDefault();
            const ref = inp.value.trim();
            if (!ref) return;
            dlg.close();
            try {
              await api('/api/admin/orders/' + encodeURIComponent(orderId) + '/approve', 'POST', { reference: ref });
              showAlert('Pembayaran diverifikasi & Premium diaktifkan 1 bulan kalender.');
              renderFinance();
            } catch (e) { showAlert(e.message, 'error'); }
          };
          dlg.showModal();
          inp.focus();
        });
      });
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm text-red-700">${esc(err.message)}</div>`;
    }
  }

  async function renderSubscriptions() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat pengaturan harga &amp; voucher…</div>';
    try {
      const [priceRes, vRes] = await Promise.all([
        api('/api/admin/pricing').catch(async () => {
          const pub = await fetch('/api/config/public', { cache: 'no-store' }).then((r) => r.json());
          return {
            ok: true,
            isCustomized: Boolean(pub && pub.config && pub.config.pricingMeta && pub.config.pricingMeta.isCustomized),
            updatedAt: pub && pub.config && pub.config.pricingMeta ? pub.config.pricingMeta.updatedAt : null,
            defaults: { cpns: 50000, pppk: 50000, school: 100000 },
            programPricing: (pub && pub.config && pub.config.programPricing) || {},
          };
        }),
        api('/api/admin/vouchers').catch(() => ({ vouchers: [] })),
      ]);
      const pp = priceRes.programPricing || {};
      const defaults = priceRes.defaults || { cpns: 50000, pppk: 50000, school: 100000 };
      const vouchers = vRes.vouchers || [];
      const progMeta = [
        { key: 'cpns', name: 'CPNS Premium', accent: '#047857' },
        { key: 'pppk', name: 'PPPK Premium', accent: '#2563EB' },
        { key: 'school', name: 'Sekolah Premium', accent: '#7C3AED' },
      ];
      const fmtPreview = (val) => {
        const n = Math.max(0, Math.trunc(Number(val) || 0));
        return n === 0 ? 'Gratis (Rp0)' : rupiah(n) + ' / bulan';
      };

      const cardsHtml = progMeta.map(({ key, name, accent }) => {
        const item = pp[key] || { price: defaults[key], defaultPrice: defaults[key], isOverridden: false, isFreePromo: false };
        const priceVal = Number.isInteger(Number(item.price)) ? Number(item.price) : defaults[key];
        const statusText = priceVal === 0 ? 'Gratis Promo' : (item.isOverridden ? 'Kustom Admin' : 'Harga Default');
        const statusColor = priceVal === 0 ? '#047857' : (item.isOverridden ? '#b45309' : 'var(--muted)');
        return (
          `<div class="adm-card p-4 grid gap-3" style="border-top:3px solid ${accent}">` +
          `<div class="flex items-start justify-between gap-2">` +
          `<div><div class="text-sm font-extrabold">${esc(name)}</div><div class="text-xs" style="color:var(--muted)">Default: ${rupiah(defaults[key])}</div></div>` +
          `<span id="admPriceTag_${key}" class="text-[11px] font-extrabold uppercase tracking-wide" style="color:${statusColor}">${esc(statusText)}</span>` +
          `</div>` +
          `<div id="admPricePreview_${key}" class="text-xl font-extrabold" style="font-variant-numeric:tabular-nums">${esc(fmtPreview(priceVal))}</div>` +
          `<label class="grid gap-1 text-xs font-bold" style="color:var(--muted)">Harga Bulanan (Rupiah, 0 = Gratis)` +
          `<input id="admPriceInput_${key}" type="number" min="0" max="10000000" step="1000" value="${priceVal}" class="adm-input" style="font-variant-numeric:tabular-nums">` +
          `</label>` +
          `<div class="flex flex-wrap gap-2">` +
          `<button type="button" class="adm-btn py-1 px-2.5 min-h-[34px] text-xs" data-adm-set-free="${key}">Set Gratis (Rp0)</button>` +
          `<button type="button" class="adm-btn py-1 px-2.5 min-h-[34px] text-xs" data-adm-set-default="${key}" data-default-val="${defaults[key]}">Default (${rupiah(defaults[key])})</button>` +
          `</div></div>`
        );
      }).join('');

      body.innerHTML =
        '<div class="adm-card p-5 mb-5">' +
        '<div class="flex flex-wrap items-start justify-between gap-3 mb-4">' +
        '<div><h2 class="text-base font-extrabold m-0">Kontrol Harga Program (Live)</h2>' +
        '<p class="text-xs m-0 mt-1" style="color:var(--muted)">Ubah harga CPNS, PPPK, atau Sekolah kapan saja — naik, turun, atau set ke <strong>Rp0 (Gratis)</strong>. Perubahan langsung berlaku di halaman utama, modal checkout, dan validasi server.</p></div>' +
        `<div class="text-xs font-semibold" style="color:var(--muted)">${priceRes.updatedAt ? 'Diperbarui: ' + esc(fmtDate(priceRes.updatedAt)) : 'Menggunakan harga default'}</div>` +
        '</div>' +
        '<form id="admPricingForm" class="grid gap-4">' +
        `<div class="grid md:grid-cols-3 gap-4">${cardsHtml}</div>` +
        '<div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style="border-color:var(--line)">' +
        '<button type="button" id="admPriceResetBtn" class="adm-btn adm-btn-danger">Reset ke Harga Default</button>' +
        '<button type="submit" id="admPriceSaveBtn" class="adm-btn adm-btn-primary">Simpan Perubahan Harga</button>' +
        '</div></form></div>' +
        '<div class="adm-card p-5 mb-4"><h2 class="text-base font-extrabold mb-3">Buat Voucher Diskon CPNS Premium</h2>' +
        '<form id="admVoucherForm" class="grid sm:grid-cols-4 gap-3">' +
        '<input id="vCode" class="adm-input" placeholder="Kode (mis. BELAJAR20)" required>' +
        '<input id="vAmt" type="number" class="adm-input" placeholder="Diskon Rp" min="1000" max="149000" required>' +
        '<input id="vMax" type="number" class="adm-input" placeholder="Batas pakai" min="1" value="50" required>' +
        '<input id="vExp" type="date" class="adm-input" required>' +
        '<button type="submit" class="adm-btn adm-btn-primary sm:col-span-4">Simpan Voucher</button></form></div>' +
        '<div class="adm-card overflow-x-auto"><table><thead><tr><th>Kode</th><th>Diskon</th><th>Terpakai</th><th>Kedaluwarsa</th><th>Status</th></tr></thead><tbody>' +
        (vouchers.length
          ? vouchers.map((v) => `<tr><td><strong>${esc(v.code)}</strong></td><td>${rupiah(v.discountAmount)}</td><td>${v.usedCount || 0}/${v.maxUses}</td><td>${esc(fmtDate(v.expiresAt))}</td><td>${v.active ? 'Aktif' : 'Nonaktif'}</td></tr>`).join('')
          : '<tr><td colspan="5" style="color:var(--muted)">Belum ada voucher aktif.</td></tr>') +
        '</tbody></table></div>';

      function syncCardPreview(key) {
        const inp = $('admPriceInput_' + key);
        const prev = $('admPricePreview_' + key);
        const tag = $('admPriceTag_' + key);
        if (!inp || !prev || !tag) return;
        const val = Math.max(0, Math.trunc(Number(inp.value) || 0));
        prev.textContent = fmtPreview(val);
        if (val === 0) {
          tag.textContent = 'Gratis Promo';
          tag.style.color = '#047857';
        } else if (val !== defaults[key]) {
          tag.textContent = 'Kustom Admin';
          tag.style.color = '#b45309';
        } else {
          tag.textContent = 'Harga Default';
          tag.style.color = 'var(--muted)';
        }
      }

      ['cpns', 'pppk', 'school'].forEach((k) => {
        const inp = $('admPriceInput_' + k);
        if (inp) inp.addEventListener('input', () => syncCardPreview(k));
      });

      body.querySelectorAll('[data-adm-set-free]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.admSetFree;
          const inp = $('admPriceInput_' + k);
          if (inp) { inp.value = '0'; syncCardPreview(k); }
        });
      });

      body.querySelectorAll('[data-adm-set-default]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.admSetDefault;
          const inp = $('admPriceInput_' + k);
          if (inp) { inp.value = String(btn.dataset.defaultVal || defaults[k]); syncCardPreview(k); }
        });
      });

      $('admPricingForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const payload = {
          cpns: Number($('admPriceInput_cpns').value),
          pppk: Number($('admPriceInput_pppk').value),
          school: Number($('admPriceInput_school').value),
        };
        const btn = $('admPriceSaveBtn');
        btn.disabled = true;
        btn.textContent = 'Menyimpan…';
        try {
          await api('/api/admin/pricing', 'POST', { prices: payload });
          showAlert('Harga program berhasil diperbarui dan langsung aktif di seluruh website.');
          renderSubscriptions();
        } catch (e) {
          showAlert(e.message || 'Gagal menyimpan harga.', 'error');
          if (btn.isConnected) {
            btn.disabled = false;
            btn.textContent = 'Simpan Perubahan Harga';
          }
        }
      });

      $('admPriceResetBtn').addEventListener('click', () => {
        confirmModal(
          'Kembalikan semua harga program ke default (CPNS Rp50.000, PPPK Rp50.000, Sekolah Rp100.000)?',
          async () => {
            try {
              await api('/api/admin/pricing', 'POST', { reset: true });
              showAlert('Semua harga program dikembalikan ke default.');
              renderSubscriptions();
            } catch (e) {
              showAlert(e.message || 'Gagal mereset harga.', 'error');
            }
          }
        );
      });

      $('admVoucherForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          await api('/api/admin/vouchers', 'POST', {
            code: $('vCode').value,
            discountAmount: Number($('vAmt').value),
            maxUses: Number($('vMax').value),
            expiresAt: $('vExp').value,
          });
          showAlert('Voucher berhasil dibuat.');
          renderSubscriptions();
        } catch (e) { showAlert(e.message, 'error'); }
      });
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm text-red-700">${esc(err.message)}</div>`;
    }
  }

  let qFilters = { q: '', collection: '', category: '', status: '', flagged: '', page: 1 };

  async function renderQuestions() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat bank soal…</div>';
    try {
      const qs = new URLSearchParams();
      if (qFilters.q) qs.set('q', qFilters.q);
      if (qFilters.collection) qs.set('collection', qFilters.collection);
      if (qFilters.category) qs.set('category', qFilters.category);
      if (qFilters.status) qs.set('status', qFilters.status);
      if (qFilters.flagged) qs.set('flagged', qFilters.flagged);
      qs.set('page', String(qFilters.page));
      qs.set('limit', '20');

      const [res, repRes] = await Promise.all([
        api('/api/admin/questions?' + qs.toString()),
        api('/api/admin/question-reports').catch(() => ({ reports: [] })),
      ]);
      const stats = res.stats || {};
      const colSummary = res.collections || {};
      const items = res.items || [];
      const pag = res.pagination || { page: 1, pages: 1, total: 0 };
      const reports = repRes.reports || [];

      const colBadges = (colSummary.collections || [])
        .map((c) => `<div class="p-3 rounded-xl border text-xs" style="border-color:var(--line)"><strong>${esc(c.title)}</strong><div class="mt-1" style="color:var(--muted)">${c.counts.total} / ${c.editorialTarget.total} (TWK ${c.counts.TWK} · TIU ${c.counts.TIU} · TKP ${c.counts.TKP})</div></div>`)
        .join('');

      body.innerHTML =
        '<div class="grid sm:grid-cols-4 gap-3 mb-4">' +
        `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Total Soal Unik</div><div class="text-xl font-extrabold">${stats.totalUnique || 0} / ${colSummary.targetTotalCpns || 440}</div></div>` +
        `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Rincian Kategori</div><div class="text-sm font-extrabold mt-1">TWK ${stats.byCategory?.TWK || 0} · TIU ${stats.byCategory?.TIU || 0} · TKP ${stats.byCategory?.TKP || 0}</div></div>` +
        `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Tinjauan Regulasi</div><div class="text-xl font-extrabold">${stats.regulatoryFlagged || 0}</div></div>` +
        `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Laporan Soal Terbuka</div><div class="text-xl font-extrabold">${res.openReportsCount || 0}</div></div></div>` +
        (colBadges ? `<div class="adm-card p-4 mb-4"><div class="text-xs font-extrabold mb-2">Progres Koleksi CPNS</div><div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">${colBadges}</div></div>` : '') +
        '<div class="adm-card p-4 mb-4 grid gap-3">' +
        '<div class="flex flex-wrap items-center justify-between gap-2"><h2 class="text-sm font-extrabold m-0">Filter, Impor &amp; Ekspor</h2>' +
        '<div class="flex flex-wrap gap-2">' +
        '<a href="/api/admin/questions/export?format=csv" class="adm-btn text-xs">Ekspor CSV</a>' +
        '<a href="/api/admin/questions/export?format=json" class="adm-btn text-xs">Ekspor JSON</a>' +
        '<button type="button" id="admOpenBulk" class="adm-btn text-xs">Impor Massal</button>' +
        '<button type="button" id="admOpenNewQ" class="adm-btn adm-btn-primary text-xs">Tambah Soal</button></div></div>' +
        '<form id="admQFilter" class="grid sm:grid-cols-5 gap-2">' +
        `<input id="qfSearch" class="adm-input text-xs" placeholder="Cari ID / teks soal…" value="${esc(qFilters.q)}">` +
        `<select id="qfCol" class="adm-input text-xs"><option value="">Semua Koleksi</option><option value="cpns-2024" ${qFilters.collection === 'cpns-2024' ? 'selected' : ''}>CPNS 2024</option><option value="cpns-2025" ${qFilters.collection === 'cpns-2025' ? 'selected' : ''}>CPNS 2025</option><option value="cpns-2026" ${qFilters.collection === 'cpns-2026' ? 'selected' : ''}>CPNS 2026</option><option value="cpns-2027" ${qFilters.collection === 'cpns-2027' ? 'selected' : ''}>CPNS 2027</option></select>` +
        `<select id="qfCat" class="adm-input text-xs"><option value="">Semua Kategori</option><option value="TWK" ${qFilters.category === 'TWK' ? 'selected' : ''}>TWK</option><option value="TIU" ${qFilters.category === 'TIU' ? 'selected' : ''}>TIU</option><option value="TKP" ${qFilters.category === 'TKP' ? 'selected' : ''}>TKP</option></select>` +
        `<select id="qfFlag" class="adm-input text-xs"><option value="">Semua Penanda</option><option value="regulatory" ${qFilters.flagged === 'regulatory' ? 'selected' : ''}>Tinjauan Regulasi</option><option value="figural" ${qFilters.flagged === 'figural' ? 'selected' : ''}>Figural SVG</option></select>` +
        '<button type="submit" class="adm-btn adm-btn-primary text-xs">Terapkan Filter</button></form></div>' +
        '<div class="adm-card overflow-x-auto mb-4"><table><thead><tr><th>ID</th><th>Koleksi</th><th>Kategori</th><th>Status</th><th>Versi</th><th>Ringkasan Soal</th><th>Aksi</th></tr></thead><tbody>' +
        (items.length
          ? items
              .map(
                (q) =>
                  `<tr><td><strong>${esc(q.id)}</strong></td><td>${esc(q.collection || 'cpns-2024')}</td>` +
                  `<td>${esc(q.category)} ${q.svgAsset ? '· SVG' : ''}</td>` +
                  `<td>${esc(q.status)}</td><td>v${Number(q.version) || 1}</td>` +
                  `<td style="max-width:260px">${esc(String(q.text || '').slice(0, 90))}</td>` +
                  `<td class="whitespace-nowrap"><button type="button" class="adm-btn min-h-[32px] px-2 text-xs" data-q-prev="${esc(q.id)}">Pratinjau</button> ` +
                  `<button type="button" class="adm-btn min-h-[32px] px-2 text-xs" data-q-status="${esc(q.id)}" data-q-next="${q.status === 'published' ? 'in_review' : 'published'}">${q.status === 'published' ? 'Tinjau' : 'Terbitkan'}</button></td></tr>`
              )
              .join('')
          : '<tr><td colspan="7" style="color:var(--muted)">Tidak ada soal cocok dengan filter ini.</td></tr>') +
        '</tbody></table></div>' +
        `<div class="flex items-center justify-between text-xs mb-4"><span>Menampilkan halaman ${pag.page} dari ${pag.pages} (${pag.total} soal)</span>` +
        '<div class="flex gap-2">' +
        `<button type="button" id="qPrevPage" class="adm-btn min-h-[34px] text-xs" ${pag.page <= 1 ? 'disabled' : ''}>Sebelumnya</button>` +
        `<button type="button" id="qNextPage" class="adm-btn min-h-[34px] text-xs" ${pag.page >= pag.pages ? 'disabled' : ''}>Berikutnya</button></div></div>` +
        '<div class="adm-card overflow-x-auto"><div class="p-4 border-b font-extrabold text-sm" style="border-color:var(--line)">Laporan Kesalahan dari Peserta</div><table><thead><tr><th>Waktu</th><th>Soal</th><th>Alasan</th><th>Detail</th><th>Status</th></tr></thead><tbody>' +
        (reports.length
          ? reports.slice(0, 15).map((r) => `<tr><td>${esc(fmtDate(r.createdAt))}</td><td>${esc(r.questionId)}</td><td>${esc(r.reason)}</td><td>${esc(r.details || '—')}</td><td>${esc(r.status)}</td></tr>`).join('')
          : '<tr><td colspan="5" style="color:var(--muted)">Belum ada laporan kesalahan soal.</td></tr>') +
        '</tbody></table></div>' +
        '<dialog id="admQDialog" style="border:1px solid var(--line);border-radius:16px;padding:20px;max-width:580px;width:calc(100% - 24px);background:var(--card);color:var(--ink)"></dialog>';

      $('admQFilter').addEventListener('submit', (ev) => {
        ev.preventDefault();
        qFilters.q = $('qfSearch').value.trim();
        qFilters.collection = $('qfCol').value;
        qFilters.category = $('qfCat').value;
        qFilters.flagged = $('qfFlag').value;
        qFilters.page = 1;
        renderQuestions();
      });
      $('qPrevPage')?.addEventListener('click', () => { if (qFilters.page > 1) { qFilters.page--; renderQuestions(); } });
      $('qNextPage')?.addEventListener('click', () => { if (qFilters.page < pag.pages) { qFilters.page++; renderQuestions(); } });

      document.querySelectorAll('[data-q-prev]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const item = items.find((x) => x.id === btn.dataset.qPrev);
          if (!item) return;
          const dlg = $('admQDialog');
          const hist = (item.history || []).map((h) => `<li>v${h.version} (${esc(h.date || '')}): ${esc(h.note || h.action || '')}</li>`).join('');
          dlg.innerHTML =
            `<div class="grid gap-2 text-sm"><div class="flex justify-between items-center"><h3 class="m-0 font-extrabold">${esc(item.id)} · ${esc(item.category)}</h3><button type="button" id="admDlgClose" class="adm-btn min-h-[32px] text-xs">Tutup</button></div>` +
            `<p class="m-0 font-semibold">${esc(item.text)}</p>` +
            (item.svgAsset ? `<div class="p-2 border rounded-xl bg-white flex justify-center"><img src="${esc(item.svgAsset)}" alt="Figural" style="max-height:180px"></div>` : '') +
            '<ol class="m-0 pl-5 text-xs grid gap-1">' +
            (item.options || []).map((o, i) => `<li>${esc(o)} <strong>(${item.weights ? item.weights[i] : 0})</strong></li>`).join('') +
            '</ol>' +
            `<p class="m-0 text-xs p-2 rounded-lg" style="background:var(--bg)"><strong>Pembahasan:</strong> ${esc(item.explanationFull || item.explanation || '')}</p>` +
            `<div class="text-xs"><strong>Rujukan:</strong> ${esc(item.referenceMeta?.source || item.reference || '—')}</div>` +
            `<div class="text-xs"><strong>Riwayat Versi:</strong><ul class="m-0 pl-4">${hist || '<li>v1</li>'}</ul></div></div>`;
          $('admDlgClose').addEventListener('click', () => dlg.close());
          dlg.showModal();
        })
      );

      document.querySelectorAll('[data-q-status]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            await api('/api/admin/questions/' + encodeURIComponent(btn.dataset.qStatus) + '/status', 'POST', {
              status: btn.dataset.qNext,
            });
            showAlert(`Status ${btn.dataset.qStatus} diperbarui ke ${btn.dataset.qNext}.`);
            renderQuestions();
          } catch (e) { showAlert(e.message, 'error'); }
        })
      );

      $('admOpenBulk').addEventListener('click', () => {
        const dlg = $('admQDialog');
        dlg.innerHTML =
          '<form id="admBulkForm" class="grid gap-3">' +
          '<div class="flex justify-between items-center"><h3 class="m-0 text-base font-extrabold">Impor Massal (JSON / CSV)</h3><button type="button" id="admDlgClose" class="adm-btn min-h-[32px] text-xs">Tutup</button></div>' +
          '<select id="bulkFmt" class="adm-input text-xs"><option value="json">JSON Array</option><option value="csv">CSV</option></select>' +
          '<textarea id="bulkTxt" class="adm-input min-h-[160px] text-xs font-mono" placeholder="Tempel JSON array atau baris CSV…" required></textarea>' +
          '<button type="submit" class="adm-btn adm-btn-primary text-sm">Validasi &amp; Impor sebagai Draft</button></form>';
        $('admDlgClose').addEventListener('click', () => dlg.close());
        $('admBulkForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try {
            const out = await api('/api/admin/questions/bulk-import', 'POST', {
              format: $('bulkFmt').value,
              content: $('bulkTxt').value,
            });
            dlg.close();
            showAlert(`Impor selesai: ${out.importedCount} diterima, ${out.rejectedCount} ditolak.`);
            renderQuestions();
          } catch (e) { showAlert(e.message, 'error'); }
        });
        dlg.showModal();
      });

      $('admOpenNewQ').addEventListener('click', () => {
        const dlg = $('admQDialog');
        dlg.innerHTML =
          '<form id="admQForm" class="grid gap-2.5">' +
          '<div class="flex justify-between items-center"><h3 class="m-0 text-base font-extrabold">Tambah Draft Soal Baru</h3><button type="button" id="admDlgClose" class="adm-btn min-h-[32px] text-xs">Tutup</button></div>' +
          '<div class="grid sm:grid-cols-3 gap-2">' +
          '<select id="qProg" class="adm-input text-xs"><option value="cpns">CPNS</option><option value="pppk">PPPK</option><option value="school">Sekolah</option></select>' +
          '<input id="qCat" class="adm-input text-xs" placeholder="Kategori (TWK/TIU/TKP)" required>' +
          '<select id="qCol" class="adm-input text-xs"><option value="cpns-2026">CPNS 2026</option><option value="cpns-2024">CPNS 2024</option><option value="cpns-2025">CPNS 2025</option><option value="cpns-2027">CPNS 2027</option></select></div>' +
          '<textarea id="qText" class="adm-input min-h-[70px] text-xs" placeholder="Pertanyaan soal…" required></textarea>' +
          '<textarea id="qWhy" class="adm-input min-h-[60px] text-xs" placeholder="Pembahasan lengkap…" required></textarea>' +
          '<input id="qRef" class="adm-input text-xs" placeholder="Referensi regulasi / sumber (opsional)">' +
          '<button type="submit" class="adm-btn adm-btn-primary text-sm">Simpan sebagai Draft</button></form>';
        $('admDlgClose').addEventListener('click', () => dlg.close());
        $('admQForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try {
            const cat = $('qCat').value.trim().toUpperCase();
            await api('/api/admin/questions', 'POST', {
              program: $('qProg').value,
              collection: $('qCol').value,
              category: cat,
              difficulty: 'sedang',
              text: $('qText').value,
              explanation: $('qWhy').value,
              reference: $('qRef').value,
              options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D', 'Pilihan E'],
              weights: cat === 'TKP' ? [5, 4, 3, 2, 1] : [0, 0, 5, 0, 0],
              status: 'draft',
            });
            dlg.close();
            showAlert('Draft soal berhasil disimpan.');
            renderQuestions();
          } catch (e) { showAlert(e.message, 'error'); }
        });
        dlg.showModal();
      });
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm text-red-700">${esc(err.message)}</div>`;
    }
  }

  async function renderCms() {
    const body = $('admBody');
    const res = await api('/api/admin/cms').catch(() => ({ content: {} }));
    const c = res.content || {};
    body.innerHTML =
      '<div class="adm-card p-5"><h2 class="text-base font-extrabold mb-3">Konten Beranda &amp; Kebijakan</h2>' +
      '<form id="admCmsForm" class="grid gap-3">' +
      '<label class="text-xs font-bold">Judul Utama Beranda<input id="cHead" class="adm-input mt-1" value="' + esc(c.headline || '') + '"></label>' +
      '<label class="text-xs font-bold">Deskripsi Beranda<textarea id="cDesc" class="adm-input mt-1 min-h-[70px]">' + esc(c.description || '') + '</textarea></label>' +
      '<label class="text-xs font-bold">Banner Pengumuman (kosongkan untuk menyembunyikan)<input id="cAnn" class="adm-input mt-1" value="' + esc(c.announcement || '') + '"></label>' +
      '<label class="text-xs font-bold">Nomor WhatsApp Dukungan<input id="cWa" class="adm-input mt-1" value="' + esc(c.supportWhatsapp || '6281265028078') + '"></label>' +
      '<label class="flex items-center gap-2 text-sm font-semibold"><input id="cMaint" type="checkbox" ' + (c.maintenanceMode ? 'checked' : '') + '> Aktifkan Mode Pemeliharaan</label>' +
      '<button type="submit" class="adm-btn adm-btn-primary">Simpan &amp; Terbitkan</button></form></div>';
    $('admCmsForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        await api('/api/admin/cms', 'POST', {
          headline: $('cHead').value,
          description: $('cDesc').value,
          announcement: $('cAnn').value,
          supportWhatsapp: $('cWa').value,
          maintenanceMode: $('cMaint').checked,
        });
        showAlert('Konten website tersimpan dan disanitasi.');
      } catch (e) { showAlert(e.message, 'error'); }
    });
  }

  async function renderSystem() {
    const body = $('admBody');
    const [health, audit, status] = await Promise.all([
      fetch('/health').then((r) => r.json()),
      api('/api/admin/audit?pageSize=30').catch(() => ({ logs: [] })),
      api('/api/admin/status').catch(() => ({ ownerBindingSource: 'env', ownerEmailConfigured: 'safrizalalal1998@gmail.com' })),
    ]);
    const logs = audit.logs || [];
    const bindLabel = status.ownerBindingSource === 'env'
      ? 'Terkunci via environment secret (LULUSAJA_OWNER_UID)'
      : (status.ownerBindingSource === 'claim'
        ? 'Terkunci via Aktivasi Pemilik Terverifikasi (sekali klik)'
        : 'Belum terkunci');
    body.innerHTML =
      '<div class="grid sm:grid-cols-3 gap-3 mb-4">' +
      `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Mode Persistensi</div><div class="text-base font-extrabold">${esc(health.persistenceMode)}</div></div>` +
      `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Proyek Firebase</div><div class="text-base font-extrabold">${esc(health.projectId || '—')}</div></div>` +
      `<div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Stage</div><div class="text-base font-extrabold">${esc(health.stage)}</div></div></div>` +
      `<div class="adm-card p-4 mb-4 text-sm grid gap-1.5"><div><strong>Status Pengikatan Pemilik:</strong> ${esc(bindLabel)} (${esc(status.ownerEmailConfigured || 'safrizalalal1998@gmail.com')})</div>` +
      '<div style="color:var(--muted)"><strong>Mode Ganda Aktif:</strong> Kamu dapat berpindah bebas antara <strong>Mode Admin</strong> (semua pengaturan aplikasi) dan <strong>Mode Peserta</strong> (otomatis terverifikasi <strong>Premium Pemilik — Aktif</strong>) kapan saja melalui tombol di pojok kanan atas.</div>' +
      '<div style="color:var(--muted)">Autentikasi menggunakan verifikasi RS256 Google public certs. MFA &amp; revokasi Admin SDK penuh memerlukan peningkatan proyek ke Identity Platform/Blaze.</div></div>' +
      '<div class="adm-card overflow-x-auto"><table><thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Hasil</th><th>Catatan</th></tr></thead><tbody>' +
      (logs.length
        ? logs.map((l) => `<tr><td>${esc(fmtDate(l.createdAt))}</td><td>${esc(l.actorUid)}</td><td>${esc(l.action)}</td><td>${esc(l.outcome)}</td><td>${esc(l.meta)}</td></tr>`).join('')
        : '<tr><td colspan="5" style="color:var(--muted)">Belum ada log audit tersimpan di Firestore.</td></tr>') +
      '</tbody></table></div>';
  }

  function switchTab(tab) {
    currentTab = tab;
    $('admPageTitle').textContent = TAB_TITLES[tab] || 'Ringkasan';
    document.querySelectorAll('[data-adm-tab]').forEach((b) => b.classList.toggle('active', b.dataset.admTab === tab));
    $('admSidebar').classList.add('-translate-x-full');
    showAlert('');
    if (tab === 'overview') renderOverview();
    else if (tab === 'users') renderUsers();
    else if (tab === 'finance') renderFinance();
    else if (tab === 'subscriptions') renderSubscriptions();
    else if (tab === 'questions') renderQuestions();
    else if (tab === 'pppk') renderPppkAdmin();
    else if (tab === 'school') renderSchoolAdmin();
    else if (tab === 'reports') renderReportsAdmin();
    else if (tab === 'cms') renderCms();
    else if (tab === 'system') renderSystem();
  }

  let pppkFilters = { track: '', category: '', status: '', page: 1 };

  async function renderPppkAdmin() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat data bank soal PPPK…</div>';
    try {
      const qs = new URLSearchParams({
        track: pppkFilters.track,
        category: pppkFilters.category,
        status: pppkFilters.status,
        page: String(pppkFilters.page),
        pageSize: '20',
      });
      const data = await api('/api/admin/pppk/overview?' + qs.toString());
      const st = data.stats || {};
      const tax = data.taxonomy || {};
      const reports = data.reports || [];
      const items = data.questions || [];
      const pag = data.pagination || { page: 1, totalPages: 1, total: 0 };

      const progressCards = (st.editorialProgress || []).map((p) => {
        const pct = p.target > 0 ? Math.min(100, Math.round((p.current / p.target) * 100)) : 0;
        return `<div class="p-3 rounded-xl border" style="border-color:var(--line)">
          <div class="flex justify-between text-xs font-bold mb-1"><span>${esc(p.label)}</span><span>${p.current} / ${p.target}</span></div>
          <div class="h-2 rounded-full overflow-hidden" style="background:var(--line)"><div class="h-full" style="width:${pct}%;background:#087f63"></div></div>
          <div class="text-[11px] mt-1" style="color:var(--muted)">Tayang: ${p.published} · Sisa target: ${p.remaining}</div>
        </div>`;
      }).join('');

      const rows = items.map((q) => {
        const perf = q.performance || { attempts: 0, bestRate: 0, avgScore: 0 };
        const stColor = q.reviewStatus === 'published' ? '#065f46' : q.reviewStatus === 'awaiting_clinical_review' ? '#b45309' : '#475569';
        const stBg = q.reviewStatus === 'published' ? '#e8f5ef' : q.reviewStatus === 'awaiting_clinical_review' ? '#fef3c7' : '#f1f5f9';
        const snaps = Array.isArray(q.versionSnapshots) ? q.versionSnapshots : [];
        return `<tr>
          <td><strong class="block">${esc(q.id)}</strong><span class="text-[11px]" style="color:var(--muted)">v${q.version || 1} · ${esc(q.collection || '')}</span></td>
          <td><strong>${esc(q.category)}</strong><span class="block text-[11px]" style="color:var(--muted)">${esc(q.track)} / ${esc(q.occupation)}</span></td>
          <td class="max-w-xs"><span class="line-clamp-2">${esc(q.text)}</span><span class="block text-[11px] mt-0.5" style="color:var(--muted)">Bobot: [${esc((q.weights || []).join(','))}]</span></td>
          <td><span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold" style="background:${stBg};color:${stColor}">${esc(q.reviewStatus)}</span>${q.clinicalReviewRequired ? '<span class="block text-[10px] font-bold mt-1" style="color:#b45309">Wajib Tinjauan Klinis</span>' : ''}</td>
          <td class="text-xs">${perf.attempts > 0 ? `${perf.attempts}x · ${perf.bestRate}% · avg ${perf.avgScore}` : 'Belum ada data'}</td>
          <td class="whitespace-nowrap">
            <div class="flex flex-wrap gap-1">
              <button type="button" class="adm-btn min-h-[32px] px-2 py-1 text-[11px]" data-pppk-pub="${esc(q.id)}" data-pppk-clin="${q.clinicalReviewRequired ? '1' : '0'}">Tayangkan</button>
              <button type="button" class="adm-btn min-h-[32px] px-2 py-1 text-[11px]" data-pppk-arch="${esc(q.id)}">Arsip</button>
              ${snaps.length ? `<button type="button" class="adm-btn min-h-[32px] px-2 py-1 text-[11px]" data-pppk-restore="${esc(q.id)}" data-pppk-ver="${snaps[snaps.length - 1].version}">Pulihkan v${snaps[snaps.length - 1].version}</button>` : ''}
            </div>
          </td>
        </tr>`;
      }).join('');

      const repRows = reports.map((r) => `<tr>
        <td><strong>${esc(r.questionId)}</strong></td>
        <td>${esc(r.reason)}<span class="block text-[11px]" style="color:var(--muted)">${esc(r.details || '')}</span></td>
        <td>${esc(r.status)}</td>
        <td>${r.status === 'open' ? `<button type="button" class="adm-btn min-h-[32px] px-2 py-1 text-[11px]" data-pppk-rep="${esc(r.id)}">Tandai Selesai</button>` : '—'}</td>
      </tr>`).join('');

      body.innerHTML =
        `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Total Soal PPPK</div><div class="text-2xl font-extrabold">${st.total || 0} / ${st.targetTotal || 300}</div></div>
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Terpublikasi</div><div class="text-2xl font-extrabold" style="color:#087f63">${st.publishedTotal || 0}</div></div>
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Menunggu Tinjauan Klinis</div><div class="text-2xl font-extrabold" style="color:#b45309">${st.awaitingClinicalReview || 0}</div></div>
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Laporan Masuk</div><div class="text-2xl font-extrabold">${reports.filter((r) => r.status === 'open').length}</div></div>
        </div>
        <div class="adm-card p-4 mb-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="text-sm font-extrabold m-0">Progres Target Editorial PPPK</h2>
            <a href="/api/admin/pppk/questions/export" class="adm-btn min-h-[34px] text-xs no-underline inline-flex items-center">Ekspor CSV Aman</a>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">${progressCards}</div>
        </div>
        <div class="adm-card p-4 mb-4">
          <div class="flex flex-wrap items-center gap-2 mb-3">
            <select id="pppkFltTrack" class="adm-input w-auto text-xs"><option value="">Semua Track</option><option value="guru">Guru</option><option value="teknis">Teknis</option><option value="kesehatan">Kesehatan</option><option value="all">Umum (all)</option></select>
            <select id="pppkFltCat" class="adm-input w-auto text-xs"><option value="">Semua Kategori</option><option value="Teknis">Teknis</option><option value="Manajerial">Manajerial</option><option value="Sosial Kultural">Sosial Kultural</option><option value="Wawancara">Wawancara</option></select>
            <select id="pppkFltStatus" class="adm-input w-auto text-xs"><option value="">Semua Status</option><option value="published">Published</option><option value="awaiting_clinical_review">Menunggu Klinis</option><option value="draft">Draft</option><option value="in_review">In Review</option><option value="archived">Archived</option></select>
            <button id="pppkFltApply" type="button" class="adm-btn adm-btn-navy text-xs">Terapkan</button>
            <span class="text-xs ml-auto" style="color:var(--muted)">${pag.total} soal cocok · Hal ${pag.page}/${pag.totalPages}</span>
          </div>
          <div class="overflow-x-auto">
            <table><thead><tr><th>ID / Versi</th><th>Kategori / Bidang</th><th>Ringkasan &amp; Bobot</th><th>Status</th><th>Performa</th><th>Aksi</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="6" style="color:var(--muted)">Tidak ada soal cocok dengan filter.</td></tr>'}</tbody></table>
          </div>
          <div class="flex justify-end gap-2 mt-3">
            <button id="pppkPrev" type="button" class="adm-btn min-h-[34px] text-xs" ${pag.page <= 1 ? 'disabled' : ''}>← Sebelumnya</button>
            <button id="pppkNext" type="button" class="adm-btn min-h-[34px] text-xs" ${pag.page >= pag.totalPages ? 'disabled' : ''}>Berikutnya →</button>
          </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <form id="pppkTaxForm" class="adm-card p-4 grid gap-2.5">
            <h2 class="text-sm font-extrabold m-0">Kelola Jabatan &amp; Kompetensi PPPK</h2>
            <div class="grid grid-cols-2 gap-2">
              <select id="pppkTaxTrack" class="adm-input text-xs"><option value="guru">Guru</option><option value="teknis">Teknis</option><option value="kesehatan">Kesehatan</option></select>
              <input id="pppkTaxOccId" class="adm-input text-xs" placeholder="ID jabatan (mis. guru-ips)">
            </div>
            <div class="grid grid-cols-2 gap-2">
              <input id="pppkTaxOccLabel" class="adm-input text-xs" placeholder="Nama jabatan">
              <select id="pppkTaxReady" class="adm-input text-xs"><option value="true">Siap Digunakan</option><option value="false">Segera Hadir</option></select>
            </div>
            <button type="submit" class="adm-btn adm-btn-primary text-xs">Simpan Jabatan</button>
          </form>
          <form id="pppkImportForm" class="adm-card p-4 grid gap-2.5">
            <h2 class="text-sm font-extrabold m-0">Impor Batch JSON PPPK</h2>
            <textarea id="pppkImportJson" class="adm-input text-xs min-h-[96px]" placeholder='[{"category":"Manajerial","text":"...","options":["A","B","C","D"],"weights":[4,3,2,1],"explanation":"..."}]'></textarea>
            <button type="submit" class="adm-btn adm-btn-navy text-xs">Validasi &amp; Impor Batch</button>
          </form>
        </div>
        <div class="adm-card p-4">
          <h2 class="text-sm font-extrabold m-0 mb-2">Laporan Kesalahan Soal PPPK</h2>
          <div class="overflow-x-auto"><table><thead><tr><th>ID Soal</th><th>Alasan &amp; Detail</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${repRows || '<tr><td colspan="4" style="color:var(--muted)">Belum ada laporan masuk.</td></tr>'}</tbody></table></div>
        </div>`;

      $('pppkFltTrack').value = pppkFilters.track;
      $('pppkFltCat').value = pppkFilters.category;
      $('pppkFltStatus').value = pppkFilters.status;
      $('pppkFltApply').onclick = () => {
        pppkFilters = { track: $('pppkFltTrack').value, category: $('pppkFltCat').value, status: $('pppkFltStatus').value, page: 1 };
        renderPppkAdmin();
      };
      $('pppkPrev').onclick = () => { if (pppkFilters.page > 1) { pppkFilters.page--; renderPppkAdmin(); } };
      $('pppkNext').onclick = () => { if (pppkFilters.page < pag.totalPages) { pppkFilters.page++; renderPppkAdmin(); } };

      body.querySelectorAll('[data-pppk-pub]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.pppkPub;
          const isClin = btn.dataset.pppkClin === '1';
          if (isClin) {
            const dlg = $('admRefDialog');
            $('admRefOrderLabel').textContent = `Verifikasi klinis wajib sebelum menayangkan soal ${id}. Masukkan nama peninjau klinis berwenang.`;
            $('admRefInput').placeholder = 'Nama peninjau klinis berwenang';
            $('admRefInput').value = '';
            $('admRefForm').onsubmit = async (e) => {
              e.preventDefault();
              try {
                await api(`/api/admin/pppk/questions/${encodeURIComponent(id)}/status`, 'POST', {
                  reviewStatus: 'published',
                  clinicalReviewerVerified: true,
                  clinicalReviewerName: $('admRefInput').value.trim(),
                });
                dlg.close();
                showAlert(`Soal klinis ${id} terverifikasi dan dipublikasikan.`);
                renderPppkAdmin();
              } catch (err) { showAlert(err.message, 'error'); }
            };
            dlg.showModal();
          } else {
            confirmModal(`Tayangkan soal ${id} ke peserta PPPK?`, async () => {
              try {
                await api(`/api/admin/pppk/questions/${encodeURIComponent(id)}/status`, 'POST', { reviewStatus: 'published' });
                showAlert(`Soal ${id} berhasil ditayangkan.`);
                renderPppkAdmin();
              } catch (err) { showAlert(err.message, 'error'); }
            });
          }
        };
      });

      body.querySelectorAll('[data-pppk-arch]').forEach((btn) => {
        btn.onclick = () => confirmModal(`Arsipkan soal ${btn.dataset.pppkArch}?`, async () => {
          try {
            await api(`/api/admin/pppk/questions/${encodeURIComponent(btn.dataset.pppkArch)}/status`, 'POST', { reviewStatus: 'archived' });
            showAlert(`Soal ${btn.dataset.pppkArch} diarsipkan.`);
            renderPppkAdmin();
          } catch (err) { showAlert(err.message, 'error'); }
        });
      });

      body.querySelectorAll('[data-pppk-restore]').forEach((btn) => {
        btn.onclick = () => confirmModal(`Pulihkan ${btn.dataset.pppkRestore} ke versi v${btn.dataset.pppkVer}?`, async () => {
          try {
            await api(`/api/admin/pppk/questions/${encodeURIComponent(btn.dataset.pppkRestore)}/restore`, 'POST', { version: Number(btn.dataset.pppkVer) });
            showAlert(`Soal dipulihkan dari snapshot v${btn.dataset.pppkVer}.`);
            renderPppkAdmin();
          } catch (err) { showAlert(err.message, 'error'); }
        });
      });

      body.querySelectorAll('[data-pppk-rep]').forEach((btn) => {
        btn.onclick = async () => {
          try {
            await api(`/api/admin/pppk/reports/${encodeURIComponent(btn.dataset.pppkRep)}/resolve`, 'POST', { status: 'resolved', note: 'Ditinjau admin PPPK' });
            showAlert('Laporan ditandai selesai.');
            renderPppkAdmin();
          } catch (err) { showAlert(err.message, 'error'); }
        };
      });

      $('pppkTaxForm').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('/api/admin/pppk/taxonomy', 'POST', {
            trackId: $('pppkTaxTrack').value,
            occupationId: $('pppkTaxOccId').value.trim(),
            occupationLabel: $('pppkTaxOccLabel').value.trim(),
            ready: $('pppkTaxReady').value === 'true',
          });
          showAlert('Taksonomi jabatan PPPK diperbarui.');
          renderPppkAdmin();
        } catch (err) { showAlert(err.message, 'error'); }
      };

      $('pppkImportForm').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const out = await api('/api/admin/pppk/questions/bulk-import', 'POST', { content: $('pppkImportJson').value });
          showAlert(`Impor selesai: ${out.importedCount} masuk, ${out.rejectedCount} ditolak.`);
          renderPppkAdmin();
        } catch (err) { showAlert(err.message, 'error'); }
      };
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm" style="color:#b42318">Gagal memuat PPPK: ${esc(err.message)}</div>`;
    }
  }

  let reportFilters = { program: '', range: 'all', search: '' };

  async function renderReportsAdmin() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat laporan &amp; analisis…</div>';
    try {
      const qs = new URLSearchParams({
        program: reportFilters.program,
        range: reportFilters.range,
        search: reportFilters.search,
      });
      const data = await api('/api/admin/reports/overview?' + qs.toString());
      const s = data.summary || {};
      const dist = data.distribution || [];
      const attempts = data.attempts || [];
      const failedLogs = data.failedReportLogs || [];

      body.innerHTML = `
        <div class="adm-card p-4 flex flex-wrap gap-2 items-center justify-between mb-4">
          <div class="flex flex-wrap gap-2 items-center">
            <select id="repProg" class="adm-input">
              <option value="">Semua Program</option>
              <option value="cpns" ${reportFilters.program === 'cpns' ? 'selected' : ''}>CPNS</option>
              <option value="pppk" ${reportFilters.program === 'pppk' ? 'selected' : ''}>PPPK</option>
              <option value="school" ${reportFilters.program === 'school' ? 'selected' : ''}>Sekolah</option>
            </select>
            <select id="repRange" class="adm-input">
              <option value="all" ${reportFilters.range === 'all' ? 'selected' : ''}>Semua Waktu</option>
              <option value="today" ${reportFilters.range === 'today' ? 'selected' : ''}>Hari ini</option>
              <option value="7d" ${reportFilters.range === '7d' ? 'selected' : ''}>7 Hari</option>
              <option value="30d" ${reportFilters.range === '30d' ? 'selected' : ''}>30 Hari</option>
            </select>
            <input id="repSearch" type="search" class="adm-input" placeholder="Cari peserta / judul…" value="${esc(reportFilters.search)}">
            <button id="repApply" type="button" class="adm-btn adm-btn-primary">Filter</button>
          </div>
          <button id="repExportCsv" type="button" class="adm-btn">Ekspor CSV Aman</button>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div class="adm-card p-4"><div class="text-xs font-semibold" style="color:var(--muted)">Total Percobaan</div><div class="text-2xl font-extrabold mt-1">${s.totalAttempts || 0}</div></div>
          <div class="adm-card p-4"><div class="text-xs font-semibold" style="color:var(--muted)">Peserta Unik</div><div class="text-2xl font-extrabold mt-1">${s.uniqueParticipants || 0}</div></div>
          <div class="adm-card p-4"><div class="text-xs font-semibold" style="color:var(--muted)">Rata-rata Nilai</div><div class="text-2xl font-extrabold mt-1" style="color:var(--em)">${s.averagePct || 0}%</div></div>
          <div class="adm-card p-4"><div class="text-xs font-semibold" style="color:var(--muted)">Gagal Buat PDF</div><div class="text-2xl font-extrabold mt-1" style="color:${s.failedReportCount ? '#b42318' : 'var(--ink)'}">${s.failedReportCount || 0}</div></div>
        </div>

        <div class="adm-card p-4 mb-4">
          <h3 class="text-sm font-extrabold m-0 mb-3">Distribusi Capaian Nilai</h3>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            ${dist.map((d) => `<div class="p-3 rounded-xl border text-center" style="border-color:var(--line)"><div class="text-xs font-semibold" style="color:var(--muted)">${esc(d.label)}</div><div class="text-xl font-extrabold mt-1">${d.count}</div></div>`).join('')}
          </div>
        </div>

        <div class="adm-card p-4 overflow-x-auto mb-4">
          <h3 class="text-sm font-extrabold m-0 mb-2">Riwayat Hasil Ujian Peserta (${attempts.length})</h3>
          <table class="adm-table w-full">
            <thead><tr><th>Tanggal</th><th>Peserta</th><th>Program</th><th>Judul</th><th>Skor</th></tr></thead>
            <tbody>
              ${attempts.length
                ? attempts.map((a) => `<tr><td>${esc(a.dayKey)}</td><td>${esc(a.displayName)}</td><td>${esc(String(a.program).toUpperCase())}</td><td>${esc(a.title)}</td><td><strong>${a.totalScore}/${a.maxPossible} (${a.percentage}%)</strong></td></tr>`).join('')
                : '<tr><td colspan="5" style="color:var(--muted)">Belum ada data hasil ujian yang tercatat.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="adm-card p-4 overflow-x-auto">
          <h3 class="text-sm font-extrabold m-0 mb-2">Log Kegagalan Pembuatan Laporan (${failedLogs.length})</h3>
          <table class="adm-table w-full">
            <thead><tr><th>Waktu</th><th>Jenis</th><th>Status</th><th>Alasan</th></tr></thead>
            <tbody>
              ${failedLogs.length
                ? failedLogs.map((l) => `<tr><td>${esc(fmtDate(l.createdAt))}</td><td>${esc(l.reportType)}</td><td>${l.status}</td><td>${esc(l.reason)}</td></tr>`).join('')
                : '<tr><td colspan="4" style="color:var(--muted)">Tidak ada kegagalan pembuatan PDF.</td></tr>'}
            </tbody>
          </table>
        </div>`;

      $('repApply').onclick = () => {
        reportFilters.program = $('repProg').value;
        reportFilters.range = $('repRange').value;
        reportFilters.search = $('repSearch').value.trim();
        renderReportsAdmin();
      };
      $('repExportCsv').onclick = async () => {
        try {
          const fb = window.LulusAjaFirebase;
          const tok = fb && fb.getIdToken ? await fb.getIdToken() : '';
          const expQs = new URLSearchParams({
            program: reportFilters.program,
            range: reportFilters.range,
            search: reportFilters.search,
          });
          const res = await fetch('/api/admin/reports/export?' + expQs.toString(), {
            headers: tok ? { Authorization: 'Bearer ' + tok } : {},
          });
          if (!res.ok) throw new Error('Ekspor CSV gagal.');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'lulusaja-laporan-hasil.csv';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1200);
          showAlert('CSV laporan berhasil diunduh.');
        } catch (err) {
          showAlert(err.message, 'error');
        }
      };
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm" style="color:#b42318">Gagal memuat laporan: ${esc(err.message)}</div>`;
    }
  }

  function bindChrome() {
    document.querySelectorAll('[data-adm-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.admTab)));
    $('admOpenMenu').addEventListener('click', () => $('admSidebar').classList.remove('-translate-x-full'));
    $('admCloseMenu').addEventListener('click', () => $('admSidebar').classList.add('-translate-x-full'));
    $('admThemeBtn').addEventListener('click', () => {
      const isDark = document.body.classList.toggle('dark');
      $('admLogo').src = isDark ? '/assets/logos/lulusaja-logo-dark.svg' : '/assets/logos/lulusaja-logo.svg';
    });
    $('admLogout').addEventListener('click', async () => {
      await window.LulusAjaFirebase.logOut();
      window.location.href = '/';
    });
    document.querySelectorAll('[data-adm-mode="participant"]').forEach((el) => {
      el.addEventListener('click', () => {
        try { localStorage.setItem('la_view_mode', 'participant'); } catch (_) {}
      });
    });
  }

  function enterAdminShell(st) {
    try { localStorage.setItem('la_view_mode', 'admin'); } catch (_) {}
    $('admGate').hidden = true;
    $('admShell').hidden = false;
    $('admOwnerBadge').textContent = st.isOwner ? 'Super Admin' : 'Admin';
    switchTab('overview');
  }

  async function init() {
    bindChrome();
    const fb = window.LulusAjaFirebase;
    if (!fb || !fb.ready) {
      $('admGateMsg').textContent = 'Layanan autentikasi tidak tersedia.';
      return;
    }
    await fb.ready;
    const user = fb.getUser();
    if (!user) {
      $('admGateMsg').textContent = 'Masuk dengan akun pemilik terverifikasi untuk menggunakan Mode Admin serta Mode Peserta (Premium Pemilik otomatis).';
      $('admGateActions').innerHTML =
        '<button type="button" id="admGateGoogleBtn" class="adm-btn adm-btn-primary">Masuk dengan Google</button>' +
        '<a href="/?auth=login" class="adm-btn text-center no-underline">Masuk dengan Email &amp; Kata Sandi</a>' +
        '<a href="/" class="adm-btn text-center no-underline">Kembali ke Beranda</a>';
      const gBtn = $('admGateGoogleBtn');
      if (gBtn) {
        gBtn.addEventListener('click', async () => {
          gBtn.disabled = true;
          gBtn.textContent = 'Menghubungkan Google…';
          try {
            await fb.signInWithGoogle({ rememberMe: true });
            window.location.reload();
          } catch (err) {
            $('admGateMsg').textContent = err.message || 'Login Google belum berhasil.';
            gBtn.disabled = false;
            gBtn.textContent = 'Masuk dengan Google';
          }
        });
      }
      return;
    }
    try {
      const st = await api('/api/admin/status');
      if (!st.isOwner && st.role !== 'admin' && st.role !== 'super_admin') throw new Error('Akses khusus pemilik.');
      enterAdminShell(st);
    } catch (err) {
      const code = (err && err.code) || '';
      if (code === 'OWNER_CLAIM_REQUIRED') {
        $('admGateMsg').textContent = 'Email pemilik terverifikasi! Klik tombol di bawah satu kali untuk mengaktifkan Mode Admin (semua pengaturan) sekaligus Premium Pemilik otomatis saat belajar.';
        $('admGateActions').innerHTML =
          '<button type="button" id="admClaimOwnerBtn" class="adm-btn adm-btn-primary">Aktifkan Mode Admin &amp; Premium Pemilik</button>' +
          '<a href="/dashboard?mode=peserta" class="adm-btn text-center no-underline">Kembali ke Dashboard Belajar</a>';
        const claimBtn = $('admClaimOwnerBtn');
        if (claimBtn) {
          claimBtn.addEventListener('click', async () => {
            claimBtn.disabled = true;
            claimBtn.textContent = 'Mengaktifkan akses pemilik…';
            try {
              const claimed = await api('/api/admin/claim-owner', 'POST', {});
              if (claimed && claimed.ok) {
                enterAdminShell(claimed);
                showAlert('Mode Admin dan Premium Pemilik berhasil diaktifkan untuk akun kamu.');
              }
            } catch (claimErr) {
              $('admGateMsg').textContent = claimErr.message || 'Gagal mengaktifkan akses pemilik.';
              claimBtn.disabled = false;
              claimBtn.textContent = 'Aktifkan Mode Admin & Premium Pemilik';
            }
          });
        }
        return;
      }
      if (code === 'OWNER_EMAIL_UNVERIFIED') {
        $('admGateMsg').textContent = 'Demi keamanan, verifikasi email pemilik terlebih dahulu atau masuk menggunakan Google (langsung terverifikasi otomatis) untuk mengaktifkan Mode Admin & Premium Pemilik.';
        $('admGateActions').innerHTML =
          '<button type="button" id="admGateVerifyGoogle" class="adm-btn adm-btn-primary">Masuk dengan Google (Otomatis)</button>' +
          '<button type="button" id="admGateSendVerify" class="adm-btn">Kirim Tautan Verifikasi Email</button>' +
          '<button type="button" id="admGateCheckVerify" class="adm-btn">Saya Sudah Verifikasi</button>' +
          '<a href="/dashboard" class="adm-btn text-center no-underline">Ke Dashboard Belajar</a>';
        $('admGateVerifyGoogle')?.addEventListener('click', async () => {
          try { await fb.signInWithGoogle({ rememberMe: true }); window.location.reload(); } catch (e) { $('admGateMsg').textContent = e.message; }
        });
        $('admGateSendVerify')?.addEventListener('click', async () => {
          try { await fb.resendVerificationEmail(); $('admGateMsg').textContent = 'Email verifikasi telah dikirim. Cek inbox/spam lalu klik Saya Sudah Verifikasi.'; } catch (e) { $('admGateMsg').textContent = e.message; }
        });
        $('admGateCheckVerify')?.addEventListener('click', async () => {
          try {
            const r = await fb.refreshVerificationStatus();
            if (r.verified) window.location.reload();
            else $('admGateMsg').textContent = 'Email belum terverifikasi. Klik tautan di inbox kamu atau masuk dengan Google.';
          } catch (e) { $('admGateMsg').textContent = e.message; }
        });
        return;
      }
      $('admGateMsg').textContent = err.message || 'Akses ditolak. Halaman ini khusus pemilik LulusAja.';
      $('admGateActions').innerHTML = '<a href="/dashboard" class="adm-btn adm-btn-primary text-center no-underline">Ke Dashboard Belajar</a><a href="/" class="adm-btn text-center no-underline">Beranda</a>';
    }
  }

  let schoolFilters = { level: '', status: '', page: 1 };

  async function renderSchoolAdmin() {
    const body = $('admBody');
    body.innerHTML = '<div class="adm-card p-6 text-sm" style="color:var(--muted)">Memuat data LulusAja Sekolah…</div>';
    try {
      const qs = new URLSearchParams({
        level: schoolFilters.level,
        status: schoolFilters.status,
        page: String(schoolFilters.page),
        pageSize: '20',
      });
      const data = await api('/api/admin/school/overview?' + qs.toString());
      const st = data.stats || {};
      const byStatus = st.byStatus || {};
      const tax = data.taxonomy || {};
      const games = tax.miniGames || [];
      const teachers = data.teachers || [];
      const classrooms = data.classrooms || [];
      const reports = data.reports || [];
      const qsList = data.questions || [];
      const pg = data.pagination || { page: 1, totalPages: 1, total: 0 };

      body.innerHTML =
        `<div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Soal Editorial Unik</div><div class="text-2xl font-extrabold">${esc(st.totalEditorial || 0)} <span class="text-xs font-semibold" style="color:var(--muted)">/ ${esc(st.targetTotal || 600)}</span></div><div class="text-[11px] mt-1" style="color:var(--muted)">Sisa ke target: ${esc(st.remainingToTarget ?? 0)}</div></div>
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Terbit / Menunggu Review</div><div class="text-2xl font-extrabold" style="color:var(--em)">${esc(byStatus.published || 0)} <span class="text-base" style="color:#9a3412">/ ${esc(byStatus.awaiting_review || 0)}</span></div><div class="text-[11px] mt-1" style="color:var(--muted)">Madrasah ditahan hingga tinjauan akademik</div></div>
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Domain Generator Matematika</div><div class="text-2xl font-extrabold">${esc(st.generatedMathDomainsCount || 0)}</div><div class="text-[11px] mt-1" style="color:var(--muted)">Dilaporkan terpisah dari soal editorial</div></div>
          <div class="adm-card p-4"><div class="text-xs" style="color:var(--muted)">Guru Terverifikasi / Kelas</div><div class="text-2xl font-extrabold">${esc(teachers.filter((t) => t.authorized).length)} / ${esc(classrooms.length)}</div><div class="text-[11px] mt-1" style="color:var(--muted)">Laporan soal terbuka: ${esc(reports.filter((r) => r.status === 'open').length)}</div></div>
        </div>` +
        `<div class="adm-card p-4 mb-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="text-sm font-extrabold m-0">Otorisasi Guru (RBAC)</h2>
            <a id="schExportCsvBtn" href="/api/admin/school/questions/export" class="adm-btn text-xs no-underline">Ekspor Bank CSV</a>
          </div>
          <form id="schTeacherForm" class="grid sm:grid-cols-4 gap-2 mb-3">
            <input id="schTchUid" class="adm-input" placeholder="UID Firebase Guru" required>
            <input id="schTchName" class="adm-input" placeholder="Nama Guru">
            <input id="schTchSchool" class="adm-input" placeholder="Nama Sekolah">
            <button type="submit" class="adm-btn adm-btn-primary text-xs">Izinkan Guru</button>
          </form>
          <div class="grid gap-1 text-xs">
            ${teachers.length ? teachers.map((t) => `<div class="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg" style="background:var(--surface)"><span><strong>${esc(t.name)}</strong> (${esc(t.uid)}) · ${esc(t.schoolName || '—')}</span><button type="button" class="adm-btn text-[11px] py-1 min-h-0" data-tch-toggle="${esc(t.uid)}" data-tch-next="${t.authorized ? '0' : '1'}">${t.authorized ? 'Cabut Izin' : 'Aktifkan'}</button></div>`).join('') : '<p class="m-0" style="color:var(--muted)">Belum ada guru yang diotorisasi.</p>'}
          </div>
        </div>` +
        `<div class="adm-card p-4 mb-4">
          <h2 class="text-sm font-extrabold m-0 mb-2">Kontrol Mini-Game Edukatif (${games.length})</h2>
          <div class="flex flex-wrap gap-2">
            ${games.map((g) => `<button type="button" class="adm-btn text-xs ${g.enabled !== false ? 'adm-btn-primary' : ''}" data-gm-toggle="${esc(g.id)}" data-gm-next="${g.enabled !== false ? '0' : '1'}">${esc(g.title)} · ${g.enabled !== false ? 'Aktif' : 'Nonaktif'}</button>`).join('')}
          </div>
        </div>` +
        `<div class="adm-card p-4 mb-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="text-sm font-extrabold m-0">Bank Soal Sekolah (${pg.total})</h2>
            <div class="flex flex-wrap gap-2">
              <select id="schFilterLevel" class="adm-input text-xs"><option value="">Semua Jenjang</option><option value="sd" ${schoolFilters.level === 'sd' ? 'selected' : ''}>SD/MI</option><option value="smp" ${schoolFilters.level === 'smp' ? 'selected' : ''}>SMP/MTs</option><option value="sma" ${schoolFilters.level === 'sma' ? 'selected' : ''}>SMA/MA</option><option value="smk" ${schoolFilters.level === 'smk' ? 'selected' : ''}>SMK</option></select>
              <select id="schFilterStatus" class="adm-input text-xs"><option value="">Semua Status</option><option value="published" ${schoolFilters.status === 'published' ? 'selected' : ''}>Published</option><option value="awaiting_review" ${schoolFilters.status === 'awaiting_review' ? 'selected' : ''}>Menunggu Review</option><option value="in_review" ${schoolFilters.status === 'in_review' ? 'selected' : ''}>In Review</option><option value="draft" ${schoolFilters.status === 'draft' ? 'selected' : ''}>Draft</option></select>
            </div>
          </div>
          <div class="overflow-x-auto"><table><thead><tr><th>ID</th><th>Jenjang / Kls</th><th>Mapel</th><th>Format</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
            ${qsList.map((q) => `<tr><td class="text-xs font-mono">${esc(q.id)}</td><td class="text-xs">${esc((q.level || '').toUpperCase())} ${esc(q.grade)}${q.madrasahOnly ? ' · Madrasah' : ''}</td><td class="text-xs">${esc(q.subject)}</td><td class="text-xs">${esc(q.format)}</td><td class="text-xs font-bold">${esc(q.reviewStatus)}</td><td class="text-xs">${q.madrasahOnly && q.reviewStatus !== 'published' ? '<span style="color:#9a3412">Perlu Peninjau Akademik</span>' : `<button type="button" class="adm-btn text-[11px] py-1 min-h-0" data-sch-st="${esc(q.id)}" data-sch-next="${q.reviewStatus === 'published' ? 'draft' : 'published'}">${q.reviewStatus === 'published' ? 'Jadikan Draft' : 'Terbitkan'}</button>`}</td></tr>`).join('')}
          </tbody></table></div>
          <div class="flex items-center justify-between mt-3 text-xs">
            <button type="button" id="schPrevPage" class="adm-btn py-1 min-h-0" ${pg.page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
            <span>Halaman ${pg.page} / ${pg.totalPages}</span>
            <button type="button" id="schNextPage" class="adm-btn py-1 min-h-0" ${pg.page >= pg.totalPages ? 'disabled' : ''}>Berikutnya</button>
          </div>
        </div>` +
        `<div class="adm-card p-4 text-xs"><strong>Catatan Akademik:</strong> Total soal editorial diverifikasi jujur tanpa menggandakan soal generator. Soal Madrasah/keagamaan berstatus <code>awaiting_review</code> otomatis ditahan dari siswa sampai diverifikasi peninjau akademik.</div>`;

      $('schExportCsvBtn').onclick = async (e) => {
        e.preventDefault();
        try {
          const headers = {};
          const tok = await window.LulusAjaFirebase.getIdToken();
          if (tok) headers.Authorization = 'Bearer ' + tok;
          const res = await fetch('/api/admin/school/questions/export', { headers });
          if (!res.ok) throw new Error('Gagal mengekspor CSV.');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'lulusaja-sekolah-bank.csv';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (err) { showAlert(err.message, 'error'); }
      };
      $('schTeacherForm').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('/api/admin/school/teachers', 'POST', {
            uid: $('schTchUid').value,
            name: $('schTchName').value,
            schoolName: $('schTchSchool').value,
            authorized: true,
          });
          showAlert('Otorisasi guru berhasil diperbarui.');
          renderSchoolAdmin();
        } catch (err) { showAlert(err.message, 'error'); }
      };
      body.querySelectorAll('[data-tch-toggle]').forEach((b) => {
        b.onclick = async () => {
          await api('/api/admin/school/teachers', 'POST', { uid: b.dataset.tchToggle, authorized: b.dataset.tchNext === '1' });
          renderSchoolAdmin();
        };
      });
      body.querySelectorAll('[data-gm-toggle]').forEach((b) => {
        b.onclick = async () => {
          await api('/api/admin/school/taxonomy', 'POST', { gameId: b.dataset.gmToggle, enabled: b.dataset.gmNext === '1' });
          renderSchoolAdmin();
        };
      });
      body.querySelectorAll('[data-sch-st]').forEach((b) => {
        b.onclick = async () => {
          try {
            await api(`/api/admin/school/questions/${encodeURIComponent(b.dataset.schSt)}/status`, 'POST', { reviewStatus: b.dataset.schNext });
            renderSchoolAdmin();
          } catch (err) { showAlert(err.message, 'error'); }
        };
      });
      $('schFilterLevel').onchange = (e) => { schoolFilters.level = e.target.value; schoolFilters.page = 1; renderSchoolAdmin(); };
      $('schFilterStatus').onchange = (e) => { schoolFilters.status = e.target.value; schoolFilters.page = 1; renderSchoolAdmin(); };
      $('schPrevPage').onclick = () => { if (schoolFilters.page > 1) { schoolFilters.page -= 1; renderSchoolAdmin(); } };
      $('schNextPage').onclick = () => { if (schoolFilters.page < pg.totalPages) { schoolFilters.page += 1; renderSchoolAdmin(); } };
    } catch (err) {
      body.innerHTML = `<div class="adm-card p-6 text-sm" style="color:#9a3412">Gagal memuat modul Sekolah: ${esc(err.message)}</div>`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
