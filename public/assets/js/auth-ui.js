// LulusAja 2.0 — Accessible Indonesian Auth, Verification, Onboarding & Profile UI
// Replaces legacy placeholder dialogs on "/" without modifying original HTML/JS files.
(function () {
  'use strict';

  const MIN_PASS = 8;
  let dialogEl = null;
  let contentEl = null;
  let cooldownTimer = null;
  let activeView = '';
  let resetOobCode = '';
  let busy = false;
  let cachedGuestNavHtml = '';

  const PROGRAM_META = {
    cpns: { label: 'CPNS', icon: '/assets/logos/icon-cpns.svg' },
    pppk: { label: 'PPPK', icon: '/assets/logos/icon-pppk.svg' },
    school: { label: 'Sekolah', icon: '/assets/logos/icon-sekolah.svg' },
  };

  const PPPK_LABELS = {
    guru: 'Guru',
    teknis: 'Teknis',
    kesehatan: 'Kesehatan',
  };

  const SCHOOL_GRADES = [
    { group: 'SD/MI', key: 'sd', grades: [1, 2, 3, 4, 5, 6] },
    { group: 'SMP/MTs', key: 'smp', grades: [7, 8, 9] },
    { group: 'SMA/MA', key: 'sma', grades: [10, 11, 12] },
    { group: 'SMK', key: 'smk', grades: [10, 11, 12] },
  ];

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateId(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(d);
    } catch (_) {
      return d.toLocaleDateString('id-ID');
    }
  }

  function strengthOf(pwd) {
    const p = String(pwd || '');
    if (!p) return { score: 0, label: 'Belum diisi', pct: 0, cls: 'weak' };
    let score = 0;
    if (p.length >= MIN_PASS) score++;
    if (p.length >= 12) score++;
    if (p.length >= 16) score++;
    if (/[a-zA-Z]/.test(p) && /[0-9\s\W_]/.test(p)) score++;
    const labels = ['Lemah', 'Lemah', 'Sedang', 'Kuat', 'Sangat kuat'];
    const cls = ['weak', 'weak', 'fair', 'good', 'strong'][score];
    return { score, label: labels[score], pct: Math.min(100, score * 25), cls };
  }

  function programLabel(program, code) {
    if (!program) return 'Belum dipilih';
    if (program === 'cpns') return 'CPNS';
    if (program === 'pppk') {
      return 'PPPK' + (PPPK_LABELS[code] ? ' · ' + PPPK_LABELS[code] : '');
    }
    if (program === 'school') {
      const m = /^(sd|smp|sma|smk)-(\d{1,2})$/.exec(String(code || ''));
      if (m) {
        const names = { sd: 'SD/MI', smp: 'SMP/MTs', sma: 'SMA/MA', smk: 'SMK' };
        return `Sekolah · ${names[m[1]]} Kelas ${m[2]}`;
      }
      if (/^\d+$/.test(String(code || ''))) return `Sekolah · Kelas ${code}`;
      return 'Sekolah';
    }
    return String(program);
  }

  function clearCooldown() {
    if (cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }

  function ensureDialog() {
    if (dialogEl) return dialogEl;
    dialogEl = document.createElement('dialog');
    dialogEl.id = 'laAuthDialog';
    dialogEl.className = 'la-auth-dialog';
    dialogEl.setAttribute('aria-modal', 'true');
    dialogEl.innerHTML =
      '<div class="la-auth-shell">' +
      '<button type="button" class="la-auth-close" id="laAuthClose" aria-label="Tutup jendela">×</button>' +
      '<div id="laAuthContent"></div>' +
      '</div>';
    document.body.appendChild(dialogEl);
    contentEl = dialogEl.querySelector('#laAuthContent');
    dialogEl.querySelector('#laAuthClose').addEventListener('click', closeDialog);
    dialogEl.addEventListener('click', (ev) => {
      if (ev.target === dialogEl) closeDialog();
    });
    dialogEl.addEventListener('close', () => {
      clearCooldown();
      activeView = '';
    });
    return dialogEl;
  }

  function openDialog() {
    ensureDialog();
    if (!dialogEl.open) dialogEl.showModal();
  }

  function focusDialogHeading() {
    const h = contentEl && contentEl.querySelector('#laAuthTitle');
    if (h) {
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    }
  }

  function closeDialog() {
    clearCooldown();
    if (dialogEl && dialogEl.open) dialogEl.close();
  }

  function setAlert(msg, type = 'error') {
    const el = contentEl && contentEl.querySelector('#laAuthAlert');
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.className = 'la-auth-alert la-auth-alert-' + type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = msg;
  }

  function setFieldError(inputId, errId, msg) {
    const inp = contentEl && contentEl.querySelector('#' + inputId);
    const err = contentEl && contentEl.querySelector('#' + errId);
    if (inp) {
      inp.classList.toggle('la-input-invalid', Boolean(msg));
      inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
    }
    if (err) {
      err.hidden = !msg;
      err.textContent = msg || '';
    }
  }

  function standaloneBoxHtml(text) {
    return (
      '<div class="la-standalone-box">' +
      '<span>' + esc(text || 'Buka aplikasi di jendela baru browser agar login Google berjalan lancar.') + '</span>' +
      '<a href="' + esc(window.location.href) + '" target="_blank" rel="noopener noreferrer">Buka di Jendela Baru</a>' +
      '</div>'
    );
  }

  function isPreviewIframe() {
    if (window.LulusAjaFirebase && typeof window.LulusAjaFirebase.isInIframe === 'function') {
      return window.LulusAjaFirebase.isInIframe();
    }
    try { return window.self !== window.top; } catch (_) { return true; }
  }

  function bindPasswordToggles() {
    if (!contentEl) return;
    contentEl.querySelectorAll('[data-la-toggle-pwd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = contentEl.querySelector('#' + btn.dataset.laTogglePwd);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Sembunyikan' : 'Lihat';
        btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      });
    });
  }

  function bindStrengthMeter(inputId, meterId) {
    const inp = contentEl && contentEl.querySelector('#' + inputId);
    const meter = contentEl && contentEl.querySelector('#' + meterId);
    if (!inp || !meter) return;
    const bar = meter.querySelector('.la-pwd-bar-fill');
    const txt = meter.querySelector('.la-pwd-text');
    const update = () => {
      const s = strengthOf(inp.value);
      bar.style.width = s.pct + '%';
      bar.dataset.level = s.cls;
      const len = inp.value.length;
      if (len === 0) {
        txt.textContent = 'Minimal 8 karakter';
      } else if (len < MIN_PASS) {
        txt.textContent = 'Password minimal 8 karakter.';
      } else {
        txt.textContent = `Kekuatan: ${s.label} · ${len} karakter`;
      }
    };
    inp.addEventListener('input', update);
    update();
  }

  function headerHtml(title, subtitle) {
    return (
      '<div class="la-auth-head">' +
      '<img class="la-auth-logo" src="/assets/logos/lulusaja-logo.svg" alt="LulusAja">' +
      '<h2 id="laAuthTitle" tabindex="-1">' + esc(title) + '</h2>' +
      (subtitle ? '<p class="la-auth-sub">' + esc(subtitle) + '</p>' : '') +
      '</div>' +
      '<div id="laAuthAlert" class="la-auth-alert" hidden></div>'
    );
  }

  function startCooldownBtn(btnId, kind, baseLabel) {
    clearCooldown();
    const tick = () => {
      const btn = contentEl && contentEl.querySelector('#' + btnId);
      if (!btn || !window.LulusAjaFirebase) return;
      const rem = window.LulusAjaFirebase.getCooldownRemaining(kind);
      if (rem > 0) {
        btn.disabled = true;
        btn.textContent = `${baseLabel} (${rem} dtk)`;
      } else {
        btn.disabled = false;
        btn.textContent = baseLabel;
        clearCooldown();
      }
    };
    tick();
    cooldownTimer = setInterval(tick, 1000);
  }

  function googleSvg() {
    return (
      '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z"/>' +
      '<path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"/>' +
      '<path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1z"/>' +
      '<path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1C6.22 6.87 8.87 4.76 12 4.76z"/>' +
      '</svg>'
    );
  }

  function getPreselectedProgram() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const q = String(sp.get('program') || '').trim().toLowerCase();
      if (q === 'cpns' || q === 'pppk' || q === 'school') return q;
      const ss = String(sessionStorage.getItem('la_reg_program') || sessionStorage.getItem('la_preselect_program') || '').trim().toLowerCase();
      if (ss === 'cpns' || ss === 'pppk' || ss === 'school') return ss;
      const ls = String(localStorage.getItem('la_prog') || '').trim().toLowerCase();
      if (ls === 'cpns' || ls === 'pppk' || ls === 'school') return ls;
    } catch (_) {}
    return '';
  }

  async function postAuthRoute() {
    const fb = window.LulusAjaFirebase;
    let profRes = await fb.getUserProfile();
    if (profRes && profRes.profileRecoveryNeeded && fb.recoverUserProfile) {
      await fb.recoverUserProfile();
      profRes = await fb.getUserProfile();
    }
    const prof = (profRes && profRes.profile) || fb.getProfile() || {};
    let explicitProg = '';
    try {
      const sp = new URLSearchParams(window.location.search);
      const q = sp.get('program');
      if (q === 'cpns' || q === 'pppk' || q === 'school') explicitProg = q;
    } catch (_) {}
    if (prof && prof.program) {
      const targetProg = explicitProg || prof.program;
      try {
        localStorage.setItem('la_prog', targetProg);
        sessionStorage.setItem('la_preselect_program', targetProg);
        sessionStorage.removeItem('la_reg_program');
      } catch (_) {}
      closeDialog();
      window.location.href = '/dashboard?program=' + encodeURIComponent(targetProg);
      return;
    }
    const pre = explicitProg || getPreselectedProgram();
    if (pre === 'cpns') {
      try {
        await fb.saveProgramPreference({ program: 'cpns', programCode: '' });
        localStorage.setItem('la_prog', 'cpns');
        sessionStorage.removeItem('la_reg_program');
        closeDialog();
        window.location.href = '/dashboard?program=cpns';
        return;
      } catch (_) {
        renderOnboarding('cpns');
        return;
      }
    }
    if (pre === 'pppk' || pre === 'school') {
      renderOnboarding(pre);
      return;
    }
    renderOnboarding();
  }

  function renderRegister() {
    activeView = 'register';
    clearCooldown();
    openDialog();
    dialogEl.setAttribute('aria-labelledby', 'laAuthTitle');
    const preProg = getPreselectedProgram();
    contentEl.innerHTML =
      headerHtml('Buat Akun Gratis', 'Cukup nama, email, dan kata sandi — langsung masuk belajar.') +
      '<form id="laRegForm" class="la-auth-form" novalidate>' +
      '<div class="la-field"><label for="laRegName">Nama Lengkap</label>' +
      '<input id="laRegName" name="fullName" type="text" autocomplete="name" maxlength="80" required placeholder="Contoh: Budi Santoso">' +
      '<span id="laRegNameErr" class="la-field-err" hidden></span></div>' +
      '<div class="la-field"><label for="laRegEmail">Alamat Email</label>' +
      '<input id="laRegEmail" name="email" type="email" autocomplete="email" maxlength="254" required placeholder="nama@email.com">' +
      '<span id="laRegEmailErr" class="la-field-err" hidden></span></div>' +
      '<div class="la-field"><label for="laRegPwd">Kata Sandi</label>' +
      '<div class="la-pwd-wrap"><input id="laRegPwd" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Minimal 8 karakter">' +
      '<button type="button" class="la-pwd-toggle" data-la-toggle-pwd="laRegPwd" aria-pressed="false">Lihat</button></div>' +
      '<div class="la-pwd-meter" id="laRegMeter"><div class="la-pwd-bar"><div class="la-pwd-bar-fill"></div></div><span class="la-pwd-text"></span></div>' +
      '<span id="laRegPwdErr" class="la-field-err" hidden></span></div>' +
      '<label class="la-check-row"><input id="laRegTerms" type="checkbox" required>' +
      '<span>Saya menyetujui <button type="button" class="la-inline-link" id="laTermsBtn">Syarat &amp; Ketentuan</button> serta <button type="button" class="la-inline-link" id="laPrivacyBtn">Kebijakan Privasi</button> LulusAja.</span></label>' +
      '<div id="laPolicyBox" class="la-policy-box" hidden></div>' +
      '<div id="laRegHelpBox" class="la-policy-box" hidden style="margin-bottom:10px;"></div>' +
      '<button type="submit" class="la-auth-btn-primary" id="laRegSubmit">Buat Akun Gratis</button>' +
      '</form>' +
      '<div class="la-auth-divider"><span>atau</span></div>' +
      '<button type="button" class="la-auth-btn-google" id="laRegGoogle">' + googleSvg() + '<span>Lanjutkan dengan Google</span></button>' +
      '<div id="laStandaloneSlot">' + (isPreviewIframe() ? standaloneBoxHtml('Jika popup login Google tidak terbuka di jendela pratinjau, buka aplikasi di jendela baru.') : '') + '</div>' +
      '<p class="la-auth-foot">Sudah punya akun? <button type="button" class="la-inline-link" data-la-nav="login">Masuk</button></p>';

    bindPasswordToggles();
    bindStrengthMeter('laRegPwd', 'laRegMeter');

    const nameEl = contentEl.querySelector('#laRegName');
    const emailEl = contentEl.querySelector('#laRegEmail');
    const pwdEl = contentEl.querySelector('#laRegPwd');
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const checkName = () => {
      const ok = nameEl.value.trim().length >= 2;
      setFieldError('laRegName', 'laRegNameErr', ok ? '' : 'Nama lengkap minimal 2 karakter.');
      return ok;
    };
    const checkEmail = () => {
      const v = emailEl.value.trim().toLowerCase();
      const ok = emailRe.test(v);
      setFieldError('laRegEmail', 'laRegEmailErr', ok ? '' : 'Silakan masukkan alamat email yang valid.');
      return ok;
    };
    const checkPwd = () => {
      const ok = pwdEl.value.length >= MIN_PASS;
      setFieldError('laRegPwd', 'laRegPwdErr', ok ? '' : 'Password minimal 8 karakter.');
      return ok;
    };

    nameEl.addEventListener('blur', checkName);
    emailEl.addEventListener('blur', checkEmail);
    pwdEl.addEventListener('input', () => {
      if (pwdEl.value.length > 0) checkPwd();
    });

    const policyBox = contentEl.querySelector('#laPolicyBox');
    contentEl.querySelector('#laTermsBtn').addEventListener('click', () => {
      policyBox.hidden = false;
      policyBox.innerHTML = '<strong>Syarat Penggunaan:</strong> Akun digunakan secara pribadi untuk latihan soal CPNS, PPPK, atau Sekolah. Layanan ini adalah platform belajar independen dan bukan website resmi pemerintah/BKN.';
    });
    contentEl.querySelector('#laPrivacyBtn').addEventListener('click', () => {
      policyBox.hidden = false;
      policyBox.innerHTML = '<strong>Kebijakan Privasi:</strong> Email dan nama hanya digunakan untuk autentikasi, penyimpanan progres, serta verifikasi langganan. Kata sandi dikelola oleh Firebase Authentication dan tidak pernah disimpan dalam teks biasa.';
    });

    contentEl.querySelector('#laRegForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (busy) return;
      const fullName = nameEl.value;
      const email = emailEl.value;
      const password = pwdEl.value;
      const acceptedTerms = contentEl.querySelector('#laRegTerms').checked;

      const vName = checkName();
      const vEmail = checkEmail();
      const vPwd = checkPwd();
      if (!vName || !vEmail || !vPwd) {
        setAlert('Mohon periksa kembali data pendaftaran yang ditandai.');
        const firstInvalid = contentEl.querySelector('.la-input-invalid');
        if (firstInvalid) firstInvalid.focus();
        return;
      }
      if (!acceptedTerms) {
        setAlert('Setujui Syarat & Ketentuan serta Kebijakan Privasi terlebih dahulu.');
        contentEl.querySelector('#laRegTerms').focus();
        return;
      }

      const btn = contentEl.querySelector('#laRegSubmit');
      const regHelpBox = contentEl.querySelector('#laRegHelpBox');
      busy = true;
      btn.disabled = true;
      btn.textContent = 'Membuat akun…';
      setAlert('');
      if (regHelpBox) regHelpBox.hidden = true;
      try {
        await window.LulusAjaFirebase.registerWithEmail({
          fullName,
          email,
          program: preProg || '',
          password,
          acceptedTerms,
        });
        updateNavbar();
        renderOnboarding(preProg || '', { welcome: true });
      } catch (err) {
        const code = (err && err.code) || '';
        setAlert(
          code === 'auth/email-already-in-use'
            ? 'Email ini sudah terdaftar di LulusAja. Anda tidak perlu mendaftar ulang.'
            : (err.message || 'Pendaftaran belum berhasil.')
        );
        if (regHelpBox && code === 'auth/email-already-in-use') {
          const typedEmail = emailEl.value.trim();
          regHelpBox.hidden = false;
          regHelpBox.innerHTML =
            '<strong>Pilih cara masuk tercepat:</strong><br>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
            '<button type="button" class="la-inline-link" id="laRegToLoginBtn">Masuk dengan Email Ini</button>' +
            '<span>·</span>' +
            '<button type="button" class="la-inline-link" id="laRegToGoogleBtn">Masuk dengan Google</button>' +
            '<span>·</span>' +
            '<button type="button" class="la-inline-link" id="laRegToResetBtn">Atur Ulang Kata Sandi</button>' +
            '</div>';
          const toLogin = regHelpBox.querySelector('#laRegToLoginBtn');
          if (toLogin) toLogin.addEventListener('click', () => renderLogin(typedEmail));
          const toGoogle = regHelpBox.querySelector('#laRegToGoogleBtn');
          if (toGoogle) toGoogle.addEventListener('click', handleGoogleSignIn);
          const toReset = regHelpBox.querySelector('#laRegToResetBtn');
          if (toReset) toReset.addEventListener('click', () => renderForgot(typedEmail));
        }
        btn.disabled = false;
        btn.textContent = 'Buat Akun Gratis';
      } finally {
        busy = false;
      }
    });

    contentEl.querySelector('#laRegGoogle').addEventListener('click', handleGoogleSignIn);
    bindNavLinks();
    focusDialogHeading();
  }

  function renderVerifyEmail(email = '', emailSendFailed = false) {
    activeView = 'verify';
    openDialog();
    const user = window.LulusAjaFirebase && window.LulusAjaFirebase.getUser();
    const addr = email || (user && user.email) || '';
    contentEl.innerHTML =
      headerHtml(
        'Periksa Email Anda',
        emailSendFailed
          ? 'Akun Anda sudah dibuat. Klik Kirim Ulang Email Verifikasi untuk menerima tautan aktivasi.'
          : 'Kami telah mengirimkan tautan verifikasi. Silakan buka email Anda untuk mengaktifkan akun.'
      ) +
      '<div class="la-verify-card">' +
      (addr ? '<p class="la-verify-email">' + esc(addr) + '</p>' : '') +
      '<p>Belum melihat email? Periksa folder <strong>Spam</strong> atau <strong>Promosi</strong>. Selama verifikasi tertunda, Anda tetap dapat mencoba soal sampel gratis.</p>' +
      '</div>' +
      '<div class="la-auth-actions">' +
      '<button type="button" class="la-auth-btn-primary" id="laVerifyRefresh">Saya Sudah Verifikasi</button>' +
      '<button type="button" class="la-auth-btn-outline" id="laVerifyResend">Kirim Ulang Email Verifikasi</button>' +
      '<a class="la-auth-btn-outline la-link-btn" href="/?preview=gratis">Coba Soal Sampel Gratis</a>' +
      '</div>' +
      '<p class="la-auth-foot">Salah menulis email? Keluar lalu daftar ulang dengan alamat yang benar.<br>' +
      '<button type="button" class="la-inline-link" id="laVerifyBack">Kembali ke Masuk</button></p>';

    startCooldownBtn('laVerifyResend', 'verify', 'Kirim Ulang Email Verifikasi');

    contentEl.querySelector('#laVerifyResend').addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      setAlert('');
      try {
        await window.LulusAjaFirebase.resendVerificationEmail();
        setAlert('Tautan verifikasi baru telah dikirim ke email Anda.', 'success');
        startCooldownBtn('laVerifyResend', 'verify', 'Kirim Ulang Email Verifikasi');
      } catch (err) {
        setAlert(err.message);
      } finally {
        busy = false;
      }
    });

    contentEl.querySelector('#laVerifyRefresh').addEventListener('click', async () => {
      if (busy) return;
      const btn = contentEl.querySelector('#laVerifyRefresh');
      busy = true;
      btn.disabled = true;
      btn.textContent = 'Memeriksa status…';
      setAlert('');
      try {
        const res = await window.LulusAjaFirebase.refreshVerificationStatus();
        if (res.verified) {
          await postAuthRoute();
        } else {
          setAlert('Email belum terverifikasi. Klik tautan di inbox Anda terlebih dahulu.', 'info');
          btn.disabled = false;
          btn.textContent = 'Saya Sudah Verifikasi';
        }
      } catch (err) {
        setAlert(err.message);
        btn.disabled = false;
        btn.textContent = 'Saya Sudah Verifikasi';
      } finally {
        busy = false;
      }
    });

    contentEl.querySelector('#laVerifyBack').addEventListener('click', async () => {
      try {
        await window.LulusAjaFirebase.logOut();
      } catch (_) {}
      renderLogin();
    });
  }

  function renderLogin(prefillEmail = '') {
    activeView = 'login';
    clearCooldown();
    openDialog();
    dialogEl.setAttribute('aria-labelledby', 'laAuthTitle');
    const safeEmail = typeof prefillEmail === 'string' ? prefillEmail.trim() : '';
    contentEl.innerHTML =
      headerHtml('Selamat Datang Kembali!', 'Lanjutkan perjalanan belajarmu bersama LulusAja.') +
      '<form id="laLoginForm" class="la-auth-form" novalidate>' +
      '<div class="la-field"><label for="laLoginEmail">Alamat Email</label>' +
      '<input id="laLoginEmail" name="email" type="email" autocomplete="email" maxlength="254" required placeholder="nama@email.com" value="' + esc(safeEmail) + '">' +
      '<span id="laLoginEmailErr" class="la-field-err" hidden></span></div>' +
      '<div class="la-field"><label for="laLoginPwd">Kata Sandi</label>' +
      '<div class="la-pwd-wrap"><input id="laLoginPwd" name="password" type="password" autocomplete="current-password" required placeholder="Masukkan kata sandi">' +
      '<button type="button" class="la-pwd-toggle" data-la-toggle-pwd="laLoginPwd" aria-pressed="false">Lihat</button></div>' +
      '<span id="laLoginPwdErr" class="la-field-err" hidden></span></div>' +
      '<div class="la-login-meta">' +
      '<label class="la-check-row"><input id="laLoginRemember" type="checkbox" checked><span>Ingat Saya</span></label>' +
      '<button type="button" class="la-inline-link" data-la-nav="forgot">Lupa Kata Sandi?</button>' +
      '</div>' +
      '<div id="laLoginHelpBox" class="la-policy-box" hidden style="margin-bottom:10px;"></div>' +
      '<button type="submit" class="la-auth-btn-primary" id="laLoginSubmit">Masuk</button>' +
      '</form>' +
      '<div class="la-auth-divider"><span>atau</span></div>' +
      '<button type="button" class="la-auth-btn-google" id="laLoginGoogle">' + googleSvg() + '<span>Masuk dengan Google</span></button>' +
      '<div id="laStandaloneSlot">' + (isPreviewIframe() ? standaloneBoxHtml('Jika popup login Google tidak terbuka di jendela pratinjau, buka aplikasi di jendela baru.') : '') + '</div>' +
      '<p class="la-auth-foot">Belum punya akun? <button type="button" class="la-inline-link" data-la-nav="register">Daftar Gratis</button></p>';

    bindPasswordToggles();

    const emailEl = contentEl.querySelector('#laLoginEmail');
    const pwdEl = contentEl.querySelector('#laLoginPwd');
    const rememberEl = contentEl.querySelector('#laLoginRemember');
    const helpBox = contentEl.querySelector('#laLoginHelpBox');
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    emailEl.addEventListener('blur', () => {
      const ok = emailRe.test(emailEl.value.trim().toLowerCase());
      setFieldError('laLoginEmail', 'laLoginEmailErr', ok ? '' : 'Silakan masukkan alamat email yang valid.');
    });

    contentEl.querySelector('#laLoginForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (busy) return;
      const email = emailEl.value;
      const password = pwdEl.value;
      const rememberMe = Boolean(rememberEl && rememberEl.checked);
      const vEmail = emailRe.test(email.trim().toLowerCase());
      const vPwd = Boolean(password);
      setFieldError('laLoginEmail', 'laLoginEmailErr', vEmail ? '' : 'Silakan masukkan alamat email yang valid.');
      setFieldError('laLoginPwd', 'laLoginPwdErr', vPwd ? '' : 'Kata sandi wajib diisi.');
      if (!vEmail || !vPwd) {
        const firstInvalid = contentEl.querySelector('.la-input-invalid');
        if (firstInvalid) firstInvalid.focus();
        return;
      }
      const btn = contentEl.querySelector('#laLoginSubmit');
      busy = true;
      btn.disabled = true;
      btn.textContent = 'Memeriksa akun…';
      setAlert('');
      if (helpBox) helpBox.hidden = true;
      try {
        await window.LulusAjaFirebase.signInWithEmail({ email, password, rememberMe });
        await postAuthRoute();
      } catch (err) {
        setAlert(err.message || 'Email atau kata sandi belum sesuai.');
        const code = (err && err.code) || '';
        if (helpBox && (!code || code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found')) {
          helpBox.hidden = false;
          helpBox.innerHTML =
            '<strong>Butuh bantuan masuk?</strong><br>' +
            'Jika akun ini sebelumnya dibuat lewat <strong>Google</strong>, klik <em>Masuk dengan Google</em> di bawah (lalu Anda dapat menautkan kata sandi di <em>Profil Saya → Keamanan Akun</em>), atau ' +
            '<button type="button" class="la-inline-link" id="laHelpResetBtn">kirim tautan atur ulang kata sandi</button>.';
          const helpResetBtn = helpBox.querySelector('#laHelpResetBtn');
          if (helpResetBtn) {
            helpResetBtn.addEventListener('click', () => renderForgot(emailEl.value.trim()));
          }
        }
        btn.disabled = false;
        btn.textContent = 'Masuk';
      } finally {
        busy = false;
      }
    });

    contentEl.querySelector('#laLoginGoogle').addEventListener('click', handleGoogleSignIn);
    bindNavLinks();
    focusDialogHeading();
  }

  function renderForgot(prefillEmail = '') {
    activeView = 'forgot';
    openDialog();
    const safeEmail = typeof prefillEmail === 'string' ? prefillEmail.trim() : '';
    contentEl.innerHTML =
      headerHtml(
        'Lupa Kata Sandi?',
        'Masukkan email yang digunakan saat mendaftar. Kami akan mengirimkan petunjuk pengaturan ulang kata sandi.'
      ) +
      '<form id="laForgotForm" class="la-auth-form" novalidate>' +
      '<div class="la-field"><label for="laForgotEmail">Alamat Email</label>' +
      '<input id="laForgotEmail" type="email" autocomplete="email" maxlength="254" required placeholder="nama@email.com" value="' + esc(safeEmail) + '"></div>' +
      '<button type="submit" class="la-auth-btn-primary" id="laForgotSubmit">Kirim Tautan Pemulihan</button>' +
      '</form>' +
      '<p class="la-auth-foot"><button type="button" class="la-inline-link" data-la-nav="login">Kembali ke Masuk</button></p>';

    if (window.LulusAjaFirebase && window.LulusAjaFirebase.getCooldownRemaining('reset') > 0) {
      startCooldownBtn('laForgotSubmit', 'reset', 'Kirim Tautan Pemulihan');
    }

    contentEl.querySelector('#laForgotForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (busy) return;
      const email = contentEl.querySelector('#laForgotEmail').value;
      const btn = contentEl.querySelector('#laForgotSubmit');
      busy = true;
      btn.disabled = true;
      setAlert('');
      try {
        const res = await window.LulusAjaFirebase.requestPasswordReset(email);
        setAlert(res.message, 'success');
        startCooldownBtn('laForgotSubmit', 'reset', 'Kirim Tautan Pemulihan');
      } catch (err) {
        setAlert(err.message);
        btn.disabled = false;
      } finally {
        busy = false;
      }
    });

    bindNavLinks();
  }

  async function renderResetPassword(oobCode) {
    activeView = 'reset';
    resetOobCode = oobCode;
    openDialog();
    contentEl.innerHTML = headerHtml('Atur Ulang Kata Sandi', 'Memeriksa tautan pemulihan…');
    try {
      await window.LulusAjaFirebase.verifyResetCode(oobCode);
    } catch (err) {
      contentEl.innerHTML =
        headerHtml('Tautan Tidak Berlaku', err.message || 'Tautan pemulihan tidak valid atau kedaluwarsa.') +
        '<div class="la-auth-actions">' +
        '<button type="button" class="la-auth-btn-primary" data-la-nav="forgot">Minta Tautan Baru</button>' +
        '<button type="button" class="la-auth-btn-outline" data-la-nav="login">Kembali ke Masuk</button>' +
        '</div>';
      bindNavLinks();
      return;
    }

    contentEl.innerHTML =
      headerHtml('Buat Kata Sandi Baru', 'Minimal 8 karakter') +
      '<form id="laResetForm" class="la-auth-form" novalidate>' +
      '<div class="la-field"><label for="laNewPwd">Kata Sandi Baru</label>' +
      '<div class="la-pwd-wrap"><input id="laNewPwd" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Minimal 8 karakter">' +
      '<button type="button" class="la-pwd-toggle" data-la-toggle-pwd="laNewPwd" aria-pressed="false">Lihat</button></div>' +
      '<div class="la-pwd-meter" id="laResetMeter"><div class="la-pwd-bar"><div class="la-pwd-bar-fill"></div></div><span class="la-pwd-text"></span></div></div>' +
      '<div class="la-field"><label for="laNewPwd2">Konfirmasi Kata Sandi Baru</label>' +
      '<input id="laNewPwd2" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Ulangi kata sandi baru"></div>' +
      '<button type="submit" class="la-auth-btn-primary" id="laResetSubmit">Simpan Kata Sandi Baru</button>' +
      '</form>';

    bindPasswordToggles();
    bindStrengthMeter('laNewPwd', 'laResetMeter');

    contentEl.querySelector('#laResetForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (busy) return;
      const p1 = contentEl.querySelector('#laNewPwd').value;
      const p2 = contentEl.querySelector('#laNewPwd2').value;
      busy = true;
      setAlert('');
      try {
        await window.LulusAjaFirebase.confirmPasswordResetWithCode(resetOobCode, p1, p2);
        window.history.replaceState(null, '', window.location.pathname);
        renderLogin();
        setAlert('Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.', 'success');
      } catch (err) {
        setAlert(err.message);
      } finally {
        busy = false;
      }
    });
  }

  function renderOnboarding(preselectProg = '', opts = {}) {
    activeView = 'onboarding';
    clearCooldown();
    openDialog();
    const isWelcome = Boolean(opts && opts.welcome);
    const fb = window.LulusAjaFirebase;
    const sess = (fb && fb.getSession && fb.getSession()) || {};
    const isOwnerPrem = Boolean(sess.isOwnerPremium || sess.isOwner || sess.role === 'super_admin');
    const progBadge = isOwnerPrem ? 'PREMIUM PEMILIK' : 'PREMIUM';

    contentEl.innerHTML =
      headerHtml(
        isWelcome ? 'Selamat datang di LulusAja! Akun kamu berhasil dibuat.' : 'Apa tujuan belajarmu?',
        isWelcome
          ? 'Apa tujuan belajarmu? Pilih program untuk mulai belajar gratis atau langsung buka akses Premium.'
          : 'Pilih program sesuai kebutuhanmu. Semua program tersedia jalur Gratis & Premium.'
      ) +
      '<div class="la-ob-grid">' +
      '<div class="la-ob-card' + (preselectProg === 'cpns' ? ' is-preselected' : '') + '" role="button" tabindex="0" data-la-prog="cpns">' +
      '<img src="/assets/logos/icon-cpns.svg" alt="CPNS">' +
      '<div class="la-ob-title-row"><strong>CPNS</strong><span class="la-ob-prem-tag">★ ' + esc(progBadge) + '</span></div>' +
      '<span class="la-ob-desc">Persiapkan seleksi CPNS melalui latihan TWK, TIU, TKP dan simulasi CAT.</span>' +
      '<div class="la-ob-tier-line">' +
      '<span class="la-ob-tier-chip la-ob-tier-free">Gratis: 10 soal unik</span>' +
      '<span class="la-ob-tier-chip la-ob-tier-prem">Premium Rp150rb/bln · 110 soal</span>' +
      '</div>' +
      '<div class="la-ob-foot-row">' +
      '<span class="la-ob-cta">' + (preselectProg === 'cpns' ? 'Lanjutkan CPNS →' : 'Pilih CPNS →') + '</span>' +
      (!isOwnerPrem ? '<button type="button" class="la-ob-qris-link" data-la-ob-qris="cpns">Langganan QRIS</button>' : '') +
      '</div></div>' +
      '<div class="la-ob-card' + (preselectProg === 'pppk' ? ' is-preselected' : '') + '" role="button" tabindex="0" data-la-prog="pppk">' +
      '<img src="/assets/logos/icon-pppk.svg" alt="PPPK">' +
      '<div class="la-ob-title-row"><strong>PPPK</strong><span class="la-ob-prem-tag">★ ' + esc(progBadge) + '</span></div>' +
      '<span class="la-ob-desc">Persiapkan seleksi PPPK sesuai bidang dan kompetensi jabatanmu.</span>' +
      '<div class="la-ob-tier-line">' +
      '<span class="la-ob-tier-chip la-ob-tier-free">Gratis: materi &amp; sampel</span>' +
      '<span class="la-ob-tier-chip la-ob-tier-prem">Premium: Teknis · Manajerial · Wawancara</span>' +
      '</div>' +
      '<div class="la-ob-foot-row">' +
      '<span class="la-ob-cta">' + (preselectProg === 'pppk' ? 'Lanjutkan PPPK →' : 'Pilih PPPK →') + '</span>' +
      (!isOwnerPrem ? '<button type="button" class="la-ob-qris-link" data-la-ob-qris="pppk">Langganan QRIS</button>' : '') +
      '</div></div>' +
      '<div class="la-ob-card' + (preselectProg === 'school' ? ' is-preselected' : '') + '" role="button" tabindex="0" data-la-prog="school">' +
      '<img src="/assets/logos/icon-sekolah.svg" alt="Sekolah">' +
      '<div class="la-ob-title-row"><strong>Sekolah</strong><span class="la-ob-prem-tag">★ ' + esc(progBadge) + '</span></div>' +
      '<span class="la-ob-desc">Belajar sesuai jenjang SD/MI, SMP/MTs, SMA/MA, SMK dan mata pelajaran.</span>' +
      '<div class="la-ob-tier-line">' +
      '<span class="la-ob-tier-chip la-ob-tier-free">Gratis: latihan dasar</span>' +
      '<span class="la-ob-tier-chip la-ob-tier-prem">Premium: evaluasi lengkap &amp; PDF A4</span>' +
      '</div>' +
      '<div class="la-ob-foot-row">' +
      '<span class="la-ob-cta">' + (preselectProg === 'school' ? 'Lanjutkan Sekolah →' : 'Pilih Sekolah →') + '</span>' +
      (!isOwnerPrem ? '<button type="button" class="la-ob-qris-link" data-la-ob-qris="school">Langganan QRIS</button>' : '') +
      '</div></div>' +
      '</div>' +
      (isOwnerPrem
        ? '<div class="la-owner-banner" style="margin-top:14px"><strong>Premium Pemilik — Aktif</strong>Seluruh fitur CPNS, PPPK, dan Sekolah terbuka otomatis tanpa pembayaran.</div>'
        : '<div class="la-ob-upgrade-bar">' +
          '<strong>Mau langsung buka akses penuh semua fitur?</strong>' +
          '<p>CPNS Rp50.000/bulan · PPPK Rp50.000/bulan · Sekolah Rp100.000/bulan. Bayar langsung lewat QRIS DANA Bisnis a.n. safrizal.</p>' +
          '<button type="button" class="la-ob-upgrade-btn" id="laObOpenQrisBtn">Lihat Fasilitas Premium &amp; Bayar QRIS DANA</button>' +
          '</div>') +
      '<div id="laObDetail" class="la-ob-detail" hidden></div>';
    focusDialogHeading();

    const openQrisFor = (prog) => {
      closeDialog();
      if (window.LulusAjaQRIS && typeof window.LulusAjaQRIS.open === 'function') {
        window.LulusAjaQRIS.open({ program: prog || preselectProg || 'cpns' });
      }
    };

    const obUpgradeBtn = contentEl.querySelector('#laObOpenQrisBtn');
    if (obUpgradeBtn) {
      obUpgradeBtn.addEventListener('click', () => openQrisFor(preselectProg || 'cpns'));
    }

    contentEl.querySelectorAll('[data-la-ob-qris]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openQrisFor(btn.dataset.laObQris || 'cpns');
      });
    });

    const detail = contentEl.querySelector('#laObDetail');

    const save = async (program, programCode) => {
      if (busy) return;
      busy = true;
      setAlert('');
      try {
        await window.LulusAjaFirebase.saveProgramPreference({ program, programCode });
        try { sessionStorage.removeItem('la_preselect_program'); } catch (_) {}
        closeDialog();
        window.location.href = '/dashboard?program=' + encodeURIComponent(program);
      } catch (err) {
        setAlert(err.message || 'Gagal menyimpan pilihan program.');
      } finally {
        busy = false;
      }
    };

    const activateCard = (card) => {
      const prog = card.dataset.laProg;
      if (prog === 'cpns') {
        save('cpns', '');
        return;
      }
      if (prog === 'pppk') {
        detail.hidden = false;
        detail.innerHTML =
          '<h3>Pilih Bidang PPPK</h3>' +
          '<div class="la-chip-grid">' +
          ['guru', 'teknis', 'kesehatan']
            .map(
              (f) =>
                '<button type="button" class="la-chip-btn" data-la-save-pppk="' +
                f +
                '">' +
                PPPK_LABELS[f] +
                '</button>'
            )
            .join('') +
          '</div>';
        detail.querySelectorAll('[data-la-save-pppk]').forEach((b) =>
          b.addEventListener('click', () => save('pppk', b.dataset.laSavePppk))
        );
        return;
      }
      if (prog === 'school') {
        detail.hidden = false;
        detail.innerHTML =
          '<h3>Pilih Jenjang &amp; Kelas</h3>' +
          SCHOOL_GRADES.map(
            (g) =>
              '<div class="la-grade-group"><strong>' +
              g.group +
              '</strong><div class="la-chip-grid">' +
              g.grades
                .map(
                  (num) =>
                    '<button type="button" class="la-chip-btn" data-la-save-school="' +
                    g.key +
                    '-' +
                    num +
                    '">Kelas ' +
                    num +
                    '</button>'
                )
                .join('') +
              '</div></div>'
          ).join('');
        detail.querySelectorAll('[data-la-save-school]').forEach((b) =>
          b.addEventListener('click', () => save('school', b.dataset.laSaveSchool))
        );
      }
    };

    contentEl.querySelectorAll('[data-la-prog]').forEach((card) => {
      card.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-la-ob-qris]')) return;
        activateCard(card);
      });
      card.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          activateCard(card);
        }
      });
    });

    if (preselectProg === 'pppk' || preselectProg === 'school') {
      const target = contentEl.querySelector(`[data-la-prog="${preselectProg}"]`);
      if (target) activateCard(target);
    }
  }

  async function renderProfile() {
    activeView = 'profile';
    clearCooldown();
    openDialog();
    contentEl.innerHTML = headerHtml('Profil Saya', 'Memuat informasi akun Anda…');
    const fb = window.LulusAjaFirebase;
    let data = await fb.getUserProfile();
    if (data && data.profileRecoveryNeeded && fb.recoverUserProfile) {
      await fb.recoverUserProfile();
      data = await fb.getUserProfile();
    }
    const user = fb.getUser();
    const sess = (data && data.user) || fb.getSession() || {};
    const prof = (data && data.profile) || fb.getProfile() || {};
    const isOwner = Boolean(sess.isOwner || sess.role === 'super_admin');
    const isOwnerPrem = Boolean((data && data.isOwnerPremium) || sess.isOwnerPremium || isOwner);
    const sub = (data && data.subscription) || { plan: 'Gratis', status: 'Aktif', expiresAt: null };
    const subDisplay = isOwnerPrem
      ? 'Premium Pemilik — Aktif'
      : `${sub.plan || 'Gratis'} · ${sub.status || 'Aktif'}`;
    const expiryDisplay = isOwnerPrem
      ? 'Aktif otomatis (tanpa pembayaran)'
      : (sub.expiresAt ? formatDateId(sub.expiresAt) : 'Tanpa batas waktu (Gratis)');
    let previewParticipant = false;
    try { previewParticipant = sessionStorage.getItem('la_preview_participant') === '1'; } catch (_) {}
    const name = prof.displayName || (user && user.displayName) || sess.name || 'Peserta LulusAja';
    const email = (user && user.email) || sess.email || '';
    const initials = name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('');
    const verified = Boolean(user && user.emailVerified);
    const providers = (user && user.providerData) ? user.providerData.map((p) => p.providerId) : [];
    const hasPassword = providers.includes('password');
    const hasGoogle = providers.includes('google.com');
    const avatarHtml =
      user && user.photoURL
        ? '<img class="la-avatar" src="' + esc(user.photoURL) + '" alt="Foto profil" referrerpolicy="no-referrer">'
        : '<div class="la-avatar la-avatar-init" aria-hidden="true">' + esc(initials || 'LA') + '</div>';

    contentEl.innerHTML =
      headerHtml('Profil Saya', '') +
      '<div class="la-profile-head">' +
      avatarHtml +
      '<div class="la-profile-meta">' +
      '<strong>' + esc(name) + '</strong>' +
      '<span>' + esc(email) + '</span>' +
      '<div class="la-badge-row">' +
      '<span class="la-badge ' + (verified ? 'ok' : 'neutral') + '">' + (verified ? 'Email Terverifikasi' : 'Belum diverifikasi (opsional)') + '</span>' +
      (isOwner ? '<span class="la-badge owner">Super Admin</span>' : '') +
      '</div>' +
      '</div></div>' +
      (isOwnerPrem
        ? '<div class="la-owner-banner"><strong>Premium Pemilik — Aktif</strong>Seluruh fitur CPNS, PPPK, Sekolah, simulasi CAT, dan laporan PDF terbuka otomatis tanpa permintaan pembayaran.</div>'
        : '') +
      '<dl class="la-profile-dl">' +
      '<div><dt>Program Belajar</dt><dd>' + esc(programLabel(prof.program, prof.programCode)) + '</dd></div>' +
      '<div><dt>Status Langganan</dt><dd>' + esc(subDisplay) + '</dd></div>' +
      '<div><dt>Masa Aktif</dt><dd>' + esc(expiryDisplay) + '</dd></div>' +
      '<div><dt>Tanggal Daftar</dt><dd>' + esc(formatDateId(prof.createdAt || (user && user.metadata && user.metadata.creationTime))) + '</dd></div>' +
      (user && user.uid
        ? '<div><dt>UID Akun</dt><dd style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><code style="font-size:11.5px;word-break:break-all;">' + esc(user.uid) + '</code><button type="button" class="la-inline-link" id="laCopyUidBtn">Salin UID</button></dd></div>'
        : '') +
      '</dl>' +
      '<div class="la-auth-actions">' +
      '<a class="la-auth-btn-primary la-link-btn" href="/dashboard?mode=peserta">' + (isOwnerPrem ? 'Mode Peserta (Premium Aktif)' : 'Masuk ke Dashboard Belajar') + '</a>' +
      (isOwner || sess.isAdmin ? '<button type="button" class="la-auth-btn-gold" id="laAdminEntry">Buka Mode Admin (Semua Pengaturan)</button>' : '') +
      (!isOwner && sess.ownerClaimEligible ? '<button type="button" class="la-auth-btn-gold" id="laClaimOwnerProfBtn">Aktifkan Mode Admin &amp; Premium Pemilik</button>' : '') +
      (!isOwner && (sess.ownerVerificationNeeded || (data && data.ownerVerificationNeeded))
        ? '<div class="la-policy-box" style="margin-bottom:8px;border-color:#d4a028;background:#fffbeb;color:#78350f;">' +
          '<strong>Aktifkan Mode Admin &amp; Premium Pemilik</strong><br>' +
          'Email pemilik terdeteksi namun belum terverifikasi. Masuk sekali dengan <strong>Google</strong> (otomatis terverifikasi) atau verifikasi email agar Mode Admin &amp; Premium Pemilik langsung aktif.' +
          '<div class="la-auth-actions" style="margin:10px 0 0;">' +
          '<button type="button" class="la-auth-btn-gold" id="laGoogleVerifyOwnerProfBtn">Masuk dengan Google (Aktifkan Otomatis)</button>' +
          '</div></div>'
        : '') +
      (isOwner ? '<button type="button" class="la-auth-btn-outline" id="laPreviewToggle">' + (previewParticipant ? 'Keluar Mode Pratinjau Peserta' : 'Mode Pratinjau Peserta') + '</button>' : '') +
      '<button type="button" class="la-auth-btn-outline" id="laChangeProgBtn">Ubah Program Belajar</button>' +
      '</div>' +
      '<details class="la-prof-sec"><summary>Ubah Nama Lengkap</summary>' +
      '<form id="laNameForm" class="la-auth-form">' +
      '<div class="la-field"><label for="laEditName">Nama Lengkap</label>' +
      '<input id="laEditName" type="text" maxlength="80" required value="' + esc(name) + '"></div>' +
      '<button type="submit" class="la-auth-btn-outline">Simpan Nama</button></form></details>' +
      '<details class="la-prof-sec"><summary>Keamanan Akun</summary>' +
      (!verified
        ? '<div class="la-policy-box" style="margin-bottom:10px;">' +
          '<strong>Verifikasi Email (Opsional)</strong><br>' +
          'Memverifikasi email membantu keamanan akun, memudahkan pemulihan kata sandi, dan diperlukan untuk tindakan sensitif seperti penghapusan akun atau penautan metode masuk.' +
          '<div class="la-auth-actions" style="margin:8px 0 0;">' +
          '<button type="button" class="la-auth-btn-outline" id="laOptVerifySend">Verifikasi Email</button>' +
          '<button type="button" class="la-auth-btn-outline" id="laOptVerifyCheck">Periksa Status Verifikasi</button>' +
          '</div></div>'
        : '') +
      (!hasGoogle && verified ? '<button type="button" class="la-auth-btn-outline" id="laLinkGoogle">Tautkan Akun Google</button>' : '') +
      (hasPassword
        ? '<form id="laPwdChangeForm" class="la-auth-form" novalidate>' +
          '<div class="la-field"><label for="laCurPwd">Kata Sandi Saat Ini</label><input id="laCurPwd" type="password" autocomplete="current-password" required></div>' +
          '<div class="la-field"><label for="laChgPwd">Kata Sandi Baru (Minimal 8 karakter)</label><input id="laChgPwd" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Minimal 8 karakter"></div>' +
          '<div class="la-field"><label for="laChgPwd2">Konfirmasi Kata Sandi Baru</label><input id="laChgPwd2" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Ulangi kata sandi baru"></div>' +
          '<button type="submit" class="la-auth-btn-outline">Perbarui Kata Sandi</button></form>'
        : (hasGoogle && verified
            ? '<form id="laLinkPwdForm" class="la-auth-form" novalidate>' +
              '<p class="la-hint">Tautkan kata sandi ke akun Google ini agar Anda dapat masuk memakai email tanpa membuat akun duplikat. Sistem akan meminta verifikasi ulang Google terlebih dahulu.</p>' +
              '<div class="la-field"><label for="laLinkPwd">Kata Sandi Baru</label>' +
              '<div class="la-pwd-wrap"><input id="laLinkPwd" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Minimal 8 karakter">' +
              '<button type="button" class="la-pwd-toggle" data-la-toggle-pwd="laLinkPwd" aria-pressed="false">Lihat</button></div>' +
              '<div class="la-pwd-meter" id="laLinkPwdMeter"><div class="la-pwd-bar"><div class="la-pwd-bar-fill"></div></div><span class="la-pwd-text"></span></div></div>' +
              '<div class="la-field"><label for="laLinkPwd2">Konfirmasi Kata Sandi</label>' +
              '<div class="la-pwd-wrap"><input id="laLinkPwd2" type="password" autocomplete="new-password" minlength="8" maxlength="256" required placeholder="Ulangi kata sandi">' +
              '<button type="button" class="la-pwd-toggle" data-la-toggle-pwd="laLinkPwd2" aria-pressed="false">Lihat</button></div></div>' +
              '<button type="submit" class="la-auth-btn-outline" id="laLinkPwdSubmit">Tautkan Email &amp; Kata Sandi</button>' +
              '<div id="laProfileStandaloneSlot"></div>' +
              '</form>'
            : '<p class="la-hint">Akun ini menggunakan login Google. Pengelolaan kata sandi dilakukan melalui pengaturan keamanan akun Google Anda.</p>')) +
      '<button type="button" class="la-inline-link" id="laProfReset">Kirim tautan pemulihan kata sandi</button></details>' +
      '<details class="la-prof-sec"><summary>Permintaan Penghapusan Akun</summary>' +
      '<form id="laDelForm" class="la-auth-form">' +
      '<p class="la-hint">Permintaan akan ditinjau secara aman oleh pemilik platform. Riwayat transaksi &amp; log audit yang diwajibkan tetap tersimpan terenkripsi.</p>' +
      '<div class="la-field"><label for="laDelReason">Alasan (opsional)</label><input id="laDelReason" type="text" maxlength="300" placeholder="Contoh: Sudah selesai mengikuti seleksi"></div>' +
      (hasPassword ? '<div class="la-field"><label for="laDelPwd">Konfirmasi Kata Sandi</label><input id="laDelPwd" type="password" autocomplete="current-password" required></div>' : '') +
      '<button type="submit" class="la-auth-btn-danger">Ajukan Penghapusan Akun</button></form></details>' +
      '<div class="la-prof-foot"><button type="button" class="la-inline-link la-danger-link" id="laLogoutBtn">Keluar dari Akun</button></div>';

    contentEl.querySelector('#laChangeProgBtn').addEventListener('click', renderOnboarding);
    const copyUidBtn = contentEl.querySelector('#laCopyUidBtn');
    if (copyUidBtn && user && user.uid) {
      copyUidBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(user.uid);
          copyUidBtn.textContent = 'Tersalin!';
          setTimeout(() => { copyUidBtn.textContent = 'Salin UID'; }, 1800);
        } catch (_) {
          copyUidBtn.textContent = user.uid;
        }
      });
    }
    const adminBtn = contentEl.querySelector('#laAdminEntry');
    if (adminBtn) {
      adminBtn.addEventListener('click', () => {
        try { localStorage.setItem('la_view_mode', 'admin'); } catch (_) {}
        window.location.href = '/admin';
      });
    }
    const claimProfBtn = contentEl.querySelector('#laClaimOwnerProfBtn');
    if (claimProfBtn) {
      claimProfBtn.addEventListener('click', async () => {
        claimProfBtn.disabled = true;
        claimProfBtn.textContent = 'Mengaktifkan…';
        try {
          await fb.apiCall('/api/admin/claim-owner', 'POST', {});
          await fb.getUserProfile();
          updateNavbar();
          renderProfile();
        } catch (err) {
          setAlert(err.message || 'Gagal mengaktifkan akses pemilik.');
          claimProfBtn.disabled = false;
          claimProfBtn.textContent = 'Aktifkan Mode Admin & Premium Pemilik';
        }
      });
    }
    const gVerProfBtn = contentEl.querySelector('#laGoogleVerifyOwnerProfBtn');
    if (gVerProfBtn) {
      gVerProfBtn.addEventListener('click', async () => {
        gVerProfBtn.disabled = true;
        gVerProfBtn.textContent = 'Menghubungkan Google…';
        try {
          await fb.signInWithGoogle({ rememberMe: true });
          await fb.getUserProfile();
          updateNavbar();
          renderProfile();
        } catch (err) {
          setAlert(err.message || 'Login Google belum berhasil.');
          gVerProfBtn.disabled = false;
          gVerProfBtn.textContent = 'Masuk dengan Google (Aktifkan Otomatis)';
        }
      });
    }
    const prevBtn = contentEl.querySelector('#laPreviewToggle');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        try {
          const next = sessionStorage.getItem('la_preview_participant') !== '1';
          sessionStorage.setItem('la_preview_participant', next ? '1' : '0');
          setAlert(
            next
              ? 'Mode Pratinjau Peserta aktif (tampilan saja, hak Super Admin di server tetap utuh).'
              : 'Kembali ke tampilan Super Admin.',
            'info'
          );
          prevBtn.textContent = next ? 'Keluar Mode Pratinjau Peserta' : 'Mode Pratinjau Peserta';
        } catch (_) {}
      });
    }
    const optSendBtn = contentEl.querySelector('#laOptVerifySend');
    if (optSendBtn) {
      startCooldownBtn('laOptVerifySend', 'verify', 'Verifikasi Email');
      optSendBtn.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        setAlert('');
        try {
          await fb.resendVerificationEmail();
          setAlert('Tautan verifikasi telah dikirim ke email Anda (opsional). Anda tetap dapat belajar seperti biasa.', 'success');
          startCooldownBtn('laOptVerifySend', 'verify', 'Verifikasi Email');
        } catch (err) {
          setAlert(err.message);
        } finally {
          busy = false;
        }
      });
    }
    const optCheckBtn = contentEl.querySelector('#laOptVerifyCheck');
    if (optCheckBtn) {
      optCheckBtn.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        setAlert('');
        try {
          const res = await fb.refreshVerificationStatus();
          if (res.verified) {
            setAlert('Email Anda berhasil terverifikasi.', 'success');
            renderProfile();
          } else {
            setAlert('Email belum terverifikasi. Anda tetap dapat menggunakan seluruh fitur belajar biasa.', 'info');
          }
        } catch (err) {
          setAlert(err.message);
        } finally {
          busy = false;
        }
      });
    }
    const linkBtn = contentEl.querySelector('#laLinkGoogle');
    if (linkBtn) {
      linkBtn.addEventListener('click', async () => {
        setAlert('');
        try {
          await fb.linkGoogleAccount();
          setAlert('Akun Google berhasil ditautkan.', 'success');
          renderProfile();
        } catch (err) {
          setAlert(err.message);
        }
      });
    }
    contentEl.querySelector('#laNameForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      setAlert('');
      try {
        await fb.updateDisplayName(contentEl.querySelector('#laEditName').value);
        setAlert('Nama lengkap berhasil diperbarui.', 'success');
        updateNavbar();
      } catch (err) {
        setAlert(err.message);
      }
    });
    bindPasswordToggles();
    const linkPwdForm = contentEl.querySelector('#laLinkPwdForm');
    if (linkPwdForm) {
      bindStrengthMeter('laLinkPwd', 'laLinkPwdMeter');
      linkPwdForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (busy) return;
        const password = contentEl.querySelector('#laLinkPwd').value;
        const confirmPassword = contentEl.querySelector('#laLinkPwd2').value;
        const submitBtn = contentEl.querySelector('#laLinkPwdSubmit');
        const slot = contentEl.querySelector('#laProfileStandaloneSlot');
        busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Memverifikasi akun Google…';
        setAlert('');
        if (slot) slot.innerHTML = '';
        try {
          await fb.linkEmailPasswordAccount({ password, confirmPassword });
          setAlert('Email dan kata sandi berhasil ditautkan ke akun Google ini.', 'success');
          renderProfile();
        } catch (err) {
          setAlert(err.message || 'Gagal menautkan kata sandi.');
          if (err && err.openStandalone && slot) {
            slot.innerHTML = standaloneBoxHtml('Buka aplikasi di jendela baru browser agar verifikasi ulang Google berjalan lancar.');
          }
          submitBtn.disabled = false;
          submitBtn.textContent = 'Tautkan Email & Kata Sandi';
        } finally {
          busy = false;
        }
      });
    }
    const pwdForm = contentEl.querySelector('#laPwdChangeForm');
    if (pwdForm) {
      pwdForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        setAlert('');
        try {
          await fb.changePassword({
            currentPassword: contentEl.querySelector('#laCurPwd').value,
            newPassword: contentEl.querySelector('#laChgPwd').value,
            confirmPassword: contentEl.querySelector('#laChgPwd2').value,
          });
          pwdForm.reset();
          setAlert('Kata sandi berhasil diperbarui.', 'success');
        } catch (err) {
          setAlert(err.message);
        }
      });
    }
    contentEl.querySelector('#laProfReset').addEventListener('click', async () => {
      if (!email) return;
      try {
        const res = await fb.requestPasswordReset(email);
        setAlert(res.message, 'success');
      } catch (err) {
        setAlert(err.message);
      }
    });
    contentEl.querySelector('#laDelForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      setAlert('');
      try {
        await fb.requestAccountDeletion({
          reason: contentEl.querySelector('#laDelReason').value,
          currentPassword: hasPassword ? contentEl.querySelector('#laDelPwd').value : '',
        });
        setAlert('Permintaan penghapusan akun telah dicatat dan menunggu verifikasi.', 'success');
      } catch (err) {
        setAlert(err.message);
      }
    });
    contentEl.querySelector('#laLogoutBtn').addEventListener('click', async () => {
      await fb.logOut();
      closeDialog();
      updateNavbar();
    });
  }

  async function handleGoogleSignIn(ev) {
    if (busy) return;
    const btn = ev.currentTarget;
    const rememberEl = contentEl && contentEl.querySelector('#laLoginRemember');
    const rememberMe = rememberEl ? Boolean(rememberEl.checked) : true;
    busy = true;
    btn.disabled = true;
    setAlert('');
    try {
      await window.LulusAjaFirebase.signInWithGoogle({ rememberMe });
      await postAuthRoute();
    } catch (err) {
      setAlert(err.message || 'Login Google belum berhasil.');
      const slot = contentEl && contentEl.querySelector('#laStandaloneSlot');
      if (err && err.openStandalone && slot) {
        slot.innerHTML = standaloneBoxHtml('Buka aplikasi di jendela baru browser agar login Google berjalan lancar.');
      }
      btn.disabled = false;
    } finally {
      busy = false;
    }
  }

  function bindNavLinks() {
    if (!contentEl) return;
    contentEl.querySelectorAll('[data-la-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        const target = el.dataset.laNav;
        if (target === 'login') renderLogin();
        else if (target === 'register') renderRegister();
        else if (target === 'forgot') renderForgot();
        else if (target === 'profile') renderProfile();
      });
    });
  }

  function updateNavbar() {
    const fb = window.LulusAjaFirebase;
    if (!fb) return;
    const user = fb.getUser();
    const navActions = document.querySelector('.nav-actions');
    if (navActions) {
      if (!cachedGuestNavHtml) {
        cachedGuestNavHtml = navActions.innerHTML;
      }
      if (user) {
        const sess = (fb.getSession && fb.getSession()) || {};
        const prof = (fb.getProfile && fb.getProfile()) || {};
        const isOwner = Boolean(sess.isOwner || sess.role === 'super_admin');
        const isAdmin = Boolean(isOwner || sess.isAdmin);
        const isOwnerPrem = Boolean(sess.isOwnerPremium || isOwner);
        const fullName = prof.displayName || user.displayName || sess.name || 'Peserta LulusAja';
        const firstName = String(fullName || user.email || 'Akun')
          .split(/[\s@]/)[0]
          .slice(0, 14);
        const initials = String(fullName)
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((s) => s[0].toUpperCase())
          .join('') || 'LA';
        const badgeClass = isOwnerPrem ? 'owner' : 'ok';
        const badgeText = isOwnerPrem
          ? 'Premium Pemilik — Aktif'
          : (sess.isPremium ? 'Premium Aktif' : 'Akun Gratis');
        const avHtml = user.photoURL
          ? '<img class="la-nav-av-circle" src="' + esc(user.photoURL) + '" alt="" referrerpolicy="no-referrer">'
          : '<span class="la-nav-av-circle" aria-hidden="true">' + esc(initials) + '</span>';

        navActions.innerHTML =
          '<div class="la-nav-user">' +
          '<button type="button" class="la-nav-avatar-btn" id="laNavAvatarBtn" aria-expanded="false" aria-controls="laNavMenu" aria-haspopup="menu">' +
          avHtml +
          '<span>' + esc(firstName) + '</span>' +
          '</button>' +
          '<div class="la-nav-menu" id="laNavMenu" role="menu" hidden>' +
          '<div class="la-nav-menu-head">' +
          '<strong>' + esc(fullName) + '</strong>' +
          '<span>' + esc(user.email || sess.email || '') + '</span>' +
          '<span class="la-badge ' + badgeClass + '">' + esc(badgeText) + '</span>' +
          '</div>' +
          '<a class="la-nav-menu-item" role="menuitem" href="/dashboard?mode=peserta">' + (isOwnerPrem ? 'Mode Peserta (Premium)' : 'Dashboard') + '</a>' +
          '<button type="button" class="la-nav-menu-item" role="menuitem" id="laNavProfileBtn">Profil Saya</button>' +
          '<a class="la-nav-menu-item" role="menuitem" href="/akun?tab=pengaturan">Pengaturan</a>' +
          (isAdmin ? '<a class="la-nav-menu-item" role="menuitem" href="/admin">Mode Admin (Super Admin)</a>' : '') +
          (!isAdmin && sess.ownerClaimEligible ? '<button type="button" class="la-nav-menu-item" role="menuitem" id="laNavClaimOwnerBtn" style="color:#92400e;font-weight:800;">Aktifkan Mode Admin</button>' : '') +
          (!isAdmin && !sess.ownerClaimEligible && sess.ownerVerificationNeeded
            ? '<div style="margin:4px 8px;padding:8px 10px;border-radius:10px;background:#fffbeb;border:1px solid #f59e0b;color:#78350f;font-size:11.5px;line-height:1.4;">' +
              '<strong>Pemilik terdeteksi!</strong><br>Masuk dengan Google agar Mode Admin &amp; Premium Pemilik langsung aktif.' +
              '<button type="button" id="laNavGoogleOwnerBtn" style="margin-top:6px;width:100%;padding:6px 8px;border-radius:8px;border:0;background:#d97706;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;">Masuk Google (Aktifkan Otomatis)</button>' +
              '</div>'
            : '') +
          '<button type="button" class="la-nav-menu-item danger" role="menuitem" id="laNavLogoutBtn">Keluar</button>' +
          '</div>' +
          '</div>';

        const avatarBtn = navActions.querySelector('#laNavAvatarBtn');
        const menuEl = navActions.querySelector('#laNavMenu');
        const closeMenu = () => {
          if (!menuEl || !avatarBtn) return;
          menuEl.hidden = true;
          avatarBtn.setAttribute('aria-expanded', 'false');
        };
        avatarBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const willOpen = menuEl.hidden;
          menuEl.hidden = !willOpen;
          avatarBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
        navActions.querySelector('#laNavProfileBtn').addEventListener('click', () => {
          closeMenu();
          renderProfile();
        });
        const navClaimBtn = navActions.querySelector('#laNavClaimOwnerBtn');
        if (navClaimBtn) {
          navClaimBtn.addEventListener('click', async () => {
            navClaimBtn.disabled = true;
            navClaimBtn.textContent = 'Mengaktifkan…';
            try {
              await fb.apiCall('/api/admin/claim-owner', 'POST', {});
              await fb.getUserProfile();
              closeMenu();
              updateNavbar();
            } catch (_) {
              closeMenu();
              window.location.href = '/admin';
            }
          });
        }
        const navGoogleOwnerBtn = navActions.querySelector('#laNavGoogleOwnerBtn');
        if (navGoogleOwnerBtn) {
          navGoogleOwnerBtn.addEventListener('click', async () => {
            navGoogleOwnerBtn.disabled = true;
            navGoogleOwnerBtn.textContent = 'Menghubungkan…';
            try {
              await fb.signInWithGoogle({ rememberMe: true });
              await fb.getUserProfile();
              closeMenu();
              updateNavbar();
            } catch (_) {
              closeMenu();
              window.location.href = '/admin';
            }
          });
        }
        navActions.querySelector('#laNavLogoutBtn').addEventListener('click', async () => {
          closeMenu();
          await fb.logOut();
          updateNavbar();
        });
        menuEl.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') {
            closeMenu();
            avatarBtn.focus();
          }
        });
        return;
      }
      if (navActions.querySelector('.la-nav-user')) {
        navActions.innerHTML = cachedGuestNavHtml;
      }
      return;
    }

    const loginBtn = document.querySelector('[data-action="login"]');
    const regBtn = document.querySelector('[data-action="register"]');
    if (!loginBtn || !regBtn) return;
    if (user) {
      const firstName = String(user.displayName || user.email || 'Akun')
        .split(/[\s@]/)[0]
        .slice(0, 14);
      loginBtn.textContent = firstName;
      regBtn.textContent = 'Ruang Belajar';
    } else {
      loginBtn.textContent = 'Masuk';
      regBtn.textContent = 'Daftar Gratis';
    }
  }

  document.addEventListener('click', (ev) => {
    const menuEl = document.getElementById('laNavMenu');
    const avatarBtn = document.getElementById('laNavAvatarBtn');
    if (menuEl && !menuEl.hidden && !ev.target.closest('.la-nav-user')) {
      menuEl.hidden = true;
      if (avatarBtn) avatarBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Intercept legacy placeholder buttons in capture phase before Javascript.html runs.
  document.addEventListener(
    'click',
    (ev) => {
      const btn = ev.target.closest('[data-action="login"], [data-action="register"]');
      const mobileLogin =
        !btn &&
        ev.target.closest('button') &&
        ev.target.closest('#navMenu') &&
        /Masuk Akun/i.test(ev.target.closest('button').textContent || '');
      if (!btn && !mobileLogin) return;

      ev.preventDefault();
      ev.stopImmediatePropagation();

      const navMenu = document.getElementById('navMenu');
      if (navMenu) navMenu.classList.remove('open', 'active');

      const fb = window.LulusAjaFirebase;
      const user = fb && fb.getUser();
      const action = btn ? btn.dataset.action : 'login';

      if (user) {
        if (action === 'register') {
          window.location.href = '/dashboard';
          return;
        }
        renderProfile();
        return;
      }

      if (action === 'register') renderRegister();
      else renderLogin();
    },
    true
  );

  function initQueryAndState() {
    const sp = new URLSearchParams(window.location.search);
    const mode = sp.get('mode');
    const oobCode = sp.get('oobCode');
    const authParam = sp.get('auth');
    const progParam = sp.get('program');
    if (progParam === 'cpns' || progParam === 'pppk' || progParam === 'school') {
      try {
        sessionStorage.setItem('la_preselect_program', progParam);
        localStorage.setItem('la_prog', progParam);
      } catch (_) {}
    }

    const run = () => {
      updateNavbar();
      if (window.LulusAjaFirebase && window.LulusAjaFirebase.onAuthChange) {
        window.LulusAjaFirebase.onAuthChange(updateNavbar);
      }
      if (mode === 'resetPassword' && oobCode) {
        renderResetPassword(oobCode);
        return;
      }
      if (authParam === 'register') renderRegister();
      else if (authParam === 'login') renderLogin();
      else if (authParam === 'forgot') renderForgot();
      else if (authParam === 'profile') renderProfile();
      else if (authParam === 'onboarding') renderOnboarding(progParam || '');
    };

    if (window.LulusAjaFirebase && window.LulusAjaFirebase.ready) {
      window.LulusAjaFirebase.ready.then(run, run);
    } else {
      run();
    }
  }

  window.LulusAjaAuthUI = {
    openLogin: renderLogin,
    openRegister: renderRegister,
    openForgot: renderForgot,
    openVerify: renderVerifyEmail,
    openOnboarding: renderOnboarding,
    openProfile: renderProfile,
    close: closeDialog,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initQueryAndState);
  } else {
    initQueryAndState();
  }
})();
