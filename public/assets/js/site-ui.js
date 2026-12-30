// LulusAja 2.0 — Phase 03 Accessible Footer Policy Dialog & Public CMS Announcement
(function () {
  'use strict';

  const DEFAULT_POLICIES = {
    about: {
      title: 'Tentang LulusAja',
      body: 'LulusAja adalah platform belajar independen Indonesia untuk persiapan CPNS, PPPK, dan penguatan materi sekolah SD hingga SMA/SMK. Platform ini bukan situs resmi pemerintah.',
    },
    privacy: {
      title: 'Kebijakan Privasi',
      body: 'Data email dan nama hanya digunakan untuk autentikasi, penyimpanan progres belajar, dan verifikasi langganan. Kata sandi dikelola oleh Firebase Authentication dan tidak pernah disimpan dalam teks biasa.',
    },
    terms: {
      title: 'Syarat & Ketentuan',
      body: 'Akun LulusAja bersifat pribadi. Paket Gratis (Rp0, maksimal 10 soal unik lintas seluruh program) dan Premium per program (CPNS Rp50.000/bulan, PPPK Rp50.000/bulan, Sekolah Rp100.000/bulan, perpanjangan manual tanpa debit otomatis).',
    },
    refund: {
      title: 'Kebijakan Pengembalian Dana',
      body: 'Pembayaran dilakukan manual melalui QRIS DANA Bisnis (a.n. safrizal). Permintaan peninjauan atau pengembalian dana dapat diajukan melalui dukungan resmi WhatsApp disertai bukti referensi transaksi.',
    },
  };

  let cmsCache = null;

  function openPolicyModal(key) {
    const def = DEFAULT_POLICIES[key];
    if (!def) return;
    let dlg = document.getElementById('laPolicyDialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'laPolicyDialog';
      dlg.className = 'la-auth-dialog';
      dlg.setAttribute('aria-modal', 'true');
      dlg.innerHTML =
        '<div class="la-auth-shell">' +
        '<button type="button" class="la-auth-close" id="laPolicyClose" aria-label="Tutup jendela">×</button>' +
        '<div class="la-auth-head"><h2 id="laPolicyTitle"></h2></div>' +
        '<p id="laPolicyBody" class="la-auth-sub" style="text-align:left;color:#334155"></p>' +
        '<div class="la-auth-actions" style="margin-top:18px"><button type="button" class="la-auth-btn-primary" id="laPolicyOk">Mengerti</button></div>' +
        '</div>';
      document.body.appendChild(dlg);
      dlg.querySelector('#laPolicyClose').addEventListener('click', () => dlg.close());
      dlg.querySelector('#laPolicyOk').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (ev) => {
        if (ev.target === dlg) dlg.close();
      });
    }
    const textMap = {
      about: cmsCache && cmsCache.aboutText,
      privacy: cmsCache && cmsCache.privacyText,
      terms: cmsCache && cmsCache.termsText,
      refund: cmsCache && cmsCache.refundText,
    };
    dlg.querySelector('#laPolicyTitle').textContent = def.title;
    dlg.querySelector('#laPolicyBody').textContent = textMap[key] || def.body;
    if (!dlg.open) dlg.showModal();
  }

  function bindPolicyLinks() {
    document.addEventListener('click', (ev) => {
      const trigger = ev.target.closest('[data-la-policy]');
      if (!trigger) return;
      ev.preventDefault();
      openPolicyModal(trigger.dataset.laPolicy);
    });
  }

  function loadPublicCms() {
    fetch('/api/cms/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.content) return;
        cmsCache = data.content;
        if (cmsCache.announcement) {
          const existing = document.getElementById('laCmsBanner');
          if (!existing) {
            const bar = document.createElement('div');
            bar.id = 'laCmsBanner';
            bar.className = 'la-cms-banner';
            bar.setAttribute('role', 'status');
            bar.textContent = cmsCache.announcement;
            document.body.insertBefore(bar, document.body.firstChild);
          }
        }
        if (cmsCache.supportWhatsapp && /^\d{8,15}$/.test(cmsCache.supportWhatsapp)) {
          document.querySelectorAll('[data-la-wa-link]').forEach((a) => {
            a.href = 'https://wa.me/' + cmsCache.supportWhatsapp;
          });
        }
      })
      .catch(() => {});
  }

  function bindPublicDropdown() {
    const btn = document.getElementById('laPubProgBtn');
    const menu = document.getElementById('laPubProgMenu');
    if (!btn || !menu) return;
    const setOpen = (open) => {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setOpen(menu.hidden);
    });
    document.addEventListener('click', (ev) => {
      if (!menu.hidden && !ev.target.closest('#laPubProgDd')) setOpen(false);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !menu.hidden) {
        setOpen(false);
        btn.focus();
      }
    });
  }

  function init() {
    bindPolicyLinks();
    bindPublicDropdown();
    loadPublicCms();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
