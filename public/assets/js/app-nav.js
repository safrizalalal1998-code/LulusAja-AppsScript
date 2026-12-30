// LulusAja 2.0 — Phase 08.1 Unified Navigation & Shell Component
// Shared across /dashboard, /belajar, /latihan, /ujian, and /akun.
// Exact 3 desktop sidebar groups, exact 5 mobile bottom nav items,
// header notification popover, avatar + account dropdown, exam focus mode.
(function () {
  'use strict';

  const ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    'check-square': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>',
    award: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M8.5 13L7 22l5-3 5 3-1.5-9"/></svg>',
    crown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 18l2-11 5 4 3-6 3 6 5-4 2 11H2z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l8 4v6c0 5-3.5 9.5-8 10-4.5-.5-8-5-8-10V6l8-4z"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
    login: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    chevronLeft: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  };

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeProgram(raw) {
    const p = String(raw || '').trim().toLowerCase();
    if (p === 'sekolah' || p === 'school') return 'school';
    if (p === 'pppk') return 'pppk';
    return 'cpns';
  }

  function getActiveProgram() {
    const sp = new URLSearchParams(window.location.search);
    const fromUrl = sp.get('program');
    if (fromUrl) {
      const norm = normalizeProgram(fromUrl);
      try { localStorage.setItem('la_active_program', norm); } catch (_) {}
      return norm;
    }
    try {
      const saved = localStorage.getItem('la_active_program');
      if (saved) return normalizeProgram(saved);
    } catch (_) {}
    return 'cpns';
  }

  function setActiveProgram(prog) {
    const norm = normalizeProgram(prog);
    try { localStorage.setItem('la_active_program', norm); } catch (_) {}
    const url = new URL(window.location.href);
    url.searchParams.set('program', norm);
    window.history.pushState({ program: norm }, '', url.toString());
    return norm;
  }

  function getClientId() {
    try {
      let id = localStorage.getItem('la_client_id');
      if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
        id = 'la_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        localStorage.setItem('la_client_id', id);
      }
      return id;
    } catch (_) {
      return 'la_guest_fallback';
    }
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json', 'X-LA-Client': getClientId() }, options.headers || {});
    try {
      const fb = window.LulusAjaFirebase;
      if (fb && typeof fb.getIdToken === 'function') {
        const tok = await fb.getIdToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
    } catch (_) {}
    const res = await fetch(url, Object.assign({}, options, { headers }));
    const data = await res.json().catch(() => ({ ok: false, error: 'Respons server tidak valid.' }));
    if (!res.ok) {
      const err = new Error(data.error || `Gagal memuat data (${res.status}).`);
      err.status = res.status;
      err.code = data.code;
      err.data = data;
      throw err;
    }
    return data;
  }

  function injectStyles() {
    if (document.getElementById('la-shell-styles')) return;
    const style = document.createElement('style');
    style.id = 'la-shell-styles';
    style.textContent = `
      :root {
        --bg: #F8FAFC;
        --card: #ffffff;
        --ink: #0F2338;
        --muted: #4f6477;
        --line: #dbe4ea;
        --em: #047857;
        --em-soft: #ecfdf5;
        --navy: #0F2338;
        --lime: #A3E635;
        --gold: #D4A843;
        --fs: 16px;
        --radius: 18px;
        --shadow: 0 1px 3px rgba(15,35,56,.05), 0 8px 24px -16px rgba(15,35,56,.12);
      }
      body.dark {
        --bg: #0b1622;
        --card: #112233;
        --ink: #f1f5f9;
        --muted: #9eb5c9;
        --line: #213950;
        --em-soft: #0c352a;
        --shadow: 0 1px 3px rgba(0,0,0,.3);
      }
      body.text-lg-mode { --fs: 18px; }
      body.reduce-motion *, body.reduce-motion *::before, body.reduce-motion *::after { animation: none !important; transition: none !important; }
      html, body { font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; font-size: var(--fs); background: var(--bg); color: var(--ink); overflow-x: clip; margin: 0; }
      [hidden] { display: none !important; }
      .la-card { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); min-width: 0; }
      .la-btn { min-height: 42px; padding: 8px 15px; border-radius: 12px; font-size: 13.5px; font-weight: 700; cursor: pointer; border: 1px solid var(--line); background: var(--card); color: var(--ink); text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; transition: background .15s, border-color .15s, transform .12s; }
      .la-btn:hover { border-color: var(--em); }
      .la-btn:active { transform: scale(.98); }
      .la-btn:disabled { opacity: .55; cursor: not-allowed; }
      .la-btn-primary { background: var(--em); color: #fff; border-color: var(--em); }
      .la-btn-primary:hover { background: #065f46; border-color: #065f46; }
      .la-btn-lime { background: var(--lime); color: #0F2338; border-color: #84cc16; }
      .la-btn-navy { background: var(--navy); color: #fff; border-color: var(--navy); }
      .la-btn-gold { background: linear-gradient(135deg,#f5c84c 0%,#d4a028 100%); color: #3d2400; border-color: #b88414; font-weight: 800; }
      .la-btn-gold:hover { background: linear-gradient(135deg,#fbda6a 0%,#c4901d 100%); border-color: #9a6c0b; color: #2b1900; }
      .la-btn-sm { min-height: 36px; padding: 6px 12px; font-size: 12.5px; border-radius: 10px; }
      .la-btn:focus-visible, .la-sb-link:focus-visible, .la-bn-item:focus-visible, button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--em); outline-offset: 2px; }
      .la-input { width: 100%; min-height: 42px; padding: 8px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
      .la-tag { display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 8px; font-size: 11px; font-weight: 700; letter-spacing: .01em; }
      .la-tag-gold { background: linear-gradient(135deg,#fef3c7,#fde68a); color: #78350f; border: 1px solid #d4a028; font-weight: 800; }
      body.dark .la-tag-gold { background: rgba(212,160,40,.22); color: #fde68a; border-color: #d4a028; }
      .la-prem-exam-card { border-color: rgba(212,160,40,.55); background: var(--card); }
      .la-prem-exam-card.is-locked { border-color: #d4a028; background: linear-gradient(160deg,#fffbeb 0%,#ffffff 68%); }
      .la-prem-exam-kicker { color: #92400e; }
      body.dark .la-prem-exam-card.is-locked { border-color: #d4a028; background: linear-gradient(160deg,rgba(212,160,40,.14) 0%,var(--card) 70%); }
      body.dark .la-prem-exam-kicker { color: #fcd34d; }
      .la-shell { display: grid; grid-template-columns: 1fr; min-height: 100vh; }
      .la-sidebar { display: none; }
      @media (min-width: 1024px) {
        .la-shell { grid-template-columns: 260px minmax(0, 1fr); }
        .la-shell.sb-collapsed { grid-template-columns: 76px minmax(0, 1fr); }
        .la-sidebar { display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; background: var(--card); border-right: 1px solid var(--line); padding: 16px 12px; overflow-y: auto; z-index: 30; }
        .la-shell.sb-collapsed .la-sb-text, .la-shell.sb-collapsed .la-sb-group, .la-shell.sb-collapsed .la-sb-logo-full { display: none; }
        .la-shell.sb-collapsed .la-sb-logo-icon { display: block !important; }
        .la-shell.sb-collapsed .la-sb-link { justify-content: center; padding: 10px; }
      }
      .la-sb-logo-icon { display: none; }
      .la-sb-group { font-size: 10.5px; font-weight: 800; letter-spacing: .09em; color: var(--muted); padding: 14px 10px 6px; text-transform: uppercase; }
      .la-sb-link { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: 12px; font-size: 13.5px; font-weight: 600; color: var(--muted); text-decoration: none; min-height: 42px; border: 0; background: transparent; cursor: pointer; width: 100%; text-align: left; }
      .la-sb-link:hover { background: rgba(4,120,87,.07); color: var(--ink); }
      .la-sb-link.active { background: var(--em-soft); color: var(--em); font-weight: 700; }
      body.dark .la-sb-link.active { color: #6ee7b7; }
      .la-sb-link.is-premium-gold { background: linear-gradient(135deg,#fffbeb,#fef3c7); color: #78350f; border: 1px solid #d4a028; font-weight: 800; margin-bottom: 4px; }
      .la-sb-link.is-premium-gold:hover { background: linear-gradient(135deg,#fef3c7,#fde68a); color: #5c3d00; }
      .la-sb-link.is-premium-gold svg { color: #b45309; }
      body.dark .la-sb-link.is-premium-gold { background: rgba(212,160,40,.18); color: #fde68a; border-color: #d4a028; }
      body.dark .la-sb-link.is-premium-gold svg { color: #fcd34d; }
      .la-sb-link.danger { color: #b42318; }
      .la-sb-link svg { width: 18px; height: 18px; flex-shrink: 0; }
      .la-topbar { position: sticky; top: 0; z-index: 25; background: var(--card); border-bottom: 1px solid var(--line); padding: 10px 16px; }
      .la-icon-btn { position: relative; width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
      .la-icon-btn svg { width: 18px; height: 18px; }
      .la-notif-dot { position: absolute; top: 7px; right: 7px; width: 8px; height: 8px; border-radius: 999px; background: #dc2626; }
      .la-avatar-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 4px 10px 4px 4px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; font-weight: 700; font-size: 13px; }
      .la-avatar-btn.is-premium-gold { border-color: #d4a028; background: linear-gradient(135deg,#fffbeb,#fef3c7); color: #5c3d00; }
      body.dark .la-avatar-btn.is-premium-gold { border-color: #d4a028; background: rgba(212,160,40,.18); color: #fde68a; }
      .la-avatar-circle { width: 30px; height: 30px; border-radius: 10px; background: var(--navy); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 12.5px; }
      .la-avatar-btn.is-premium-gold .la-avatar-circle { background: linear-gradient(135deg,#f5c84c,#d4a028); color: #3d2400; }
      .la-mode-switch { display: inline-flex; align-items: center; padding: 3px; border-radius: 11px; border: 1px solid var(--line); background: var(--bg); gap: 2px; }
      .la-mode-pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 8px; font-size: 12px; font-weight: 800; text-decoration: none; color: var(--muted); white-space: nowrap; border: 0; background: transparent; cursor: pointer; transition: background .15s, color .15s; }
      .la-mode-pill.active { background: var(--em); color: #fff; }
      .la-mode-pill.admin-pill:hover { background: var(--navy); color: #fff; }
      .la-claim-btn { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; padding: 6px 11px; border-radius: 10px; font-size: 12px; font-weight: 800; background: #fef3c7; color: #78350f; border: 1px solid #f59e0b; cursor: pointer; white-space: nowrap; text-decoration: none; }
      .la-claim-btn:hover { background: #fde68a; }
      .la-top-prem-badge { display: inline-flex; align-items: center; gap: 4px; min-height: 30px; padding: 4px 11px; border-radius: 999px; font-size: 11px; font-weight: 800; letter-spacing: .04em; background: linear-gradient(135deg,#fef3c7 0%,#f5c84c 100%); color: #5c3d00; border: 1px solid #b88414; white-space: nowrap; }
      body.dark .la-top-prem-badge { background: rgba(212,160,40,.25); color: #fde68a; border-color: #d4a028; }
      .la-mobile-mode-strip { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
      @media (min-width: 640px) { .la-mobile-mode-strip { display: none; } }
      .la-popover { position: absolute; right: 0; top: calc(100% + 8px); width: 260px; max-width: calc(100vw - 24px); background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 8px; box-shadow: 0 14px 36px rgba(15,35,56,.16); z-index: 50; display: grid; gap: 2px; }
      .la-pop-item { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 9px 12px; border-radius: 10px; text-decoration: none; font-size: 13px; font-weight: 600; color: var(--ink); background: transparent; border: 0; cursor: pointer; text-align: left; }
      .la-pop-item:hover { background: var(--em-soft); color: var(--em); }
      .la-pop-item.danger { color: #b42318; }
      .la-bottom-nav { position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; background: var(--card); border-top: 1px solid var(--line); display: grid; grid-template-columns: repeat(5, 1fr); padding: 4px 4px calc(6px + env(safe-area-inset-bottom)); }
      .la-bn-item { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px; font-size: 11px; font-weight: 700; color: var(--muted); text-decoration: none; gap: 2px; border-radius: 10px; }
      .la-bn-item svg { width: 20px; height: 20px; }
      .la-bn-item.active { color: var(--em); }
      @media (min-width: 1024px) { .la-bottom-nav { display: none; } }
      body.exam-focus-mode .la-sidebar,
      body.exam-focus-mode .la-bottom-nav,
      body.exam-focus-mode .la-topbar-normal { display: none !important; }
      body.exam-focus-mode .la-shell { grid-template-columns: 1fr !important; }
      body.exam-focus-mode { padding-bottom: 24px !important; }
      .la-skeleton { background: linear-gradient(90deg, var(--line) 25%, rgba(255,255,255,.35) 50%, var(--line) 75%); background-size: 200% 100%; animation: laSk 1.2s infinite; border-radius: 10px; }
      @keyframes laSk { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
      dialog { border: 1px solid var(--line); border-radius: 20px; background: var(--card); color: var(--ink); max-width: 560px; width: calc(100% - 24px); padding: 22px; box-shadow: 0 24px 60px rgba(15,35,56,.25); }
      dialog::backdrop { background: rgba(15,35,56,.55); }
    `;
    document.head.appendChild(style);
  }

  function applyStoredPrefs() {
    try {
      const dark = localStorage.getItem('la_dark') === '1';
      document.body.classList.toggle('dark', dark);
      document.body.classList.toggle('text-lg-mode', localStorage.getItem('la_text_lg') === '1');
      document.body.classList.toggle('reduce-motion', localStorage.getItem('la_reduce_motion') === '1');
    } catch (_) {}
  }

  function fallbackNav(program, activeRoute) {
    const q = `?program=${program}`;
    return {
      program,
      programMeta: {
        cpns: { label: 'CPNS', fullLabel: 'Persiapan CPNS' },
        pppk: { label: 'PPPK', fullLabel: 'Persiapan PPPK' },
        school: { label: 'Sekolah', fullLabel: 'Belajar untuk Sekolah' },
      }[program],
      authenticated: false,
      isPremium: false,
      desktopGroups: [
        {
          label: 'MENU UTAMA',
          items: [
            { id: 'dashboard', label: 'Dashboard', href: `/dashboard${q}`, icon: 'home', active: activeRoute === 'dashboard' },
            { id: 'belajar', label: 'Materi Belajar', href: `/belajar${q}`, icon: 'book', active: activeRoute === 'belajar' },
            { id: 'latihan', label: 'Latihan Soal', href: `/latihan${q}`, icon: 'check-square', active: activeRoute === 'latihan' },
            { id: 'ujian', label: 'Try Out & Ujian', href: `/ujian${q}`, icon: 'clock', active: activeRoute === 'ujian' },
            { id: 'hasil', label: 'Hasil dan Analisis', href: `/hasil${q}`, icon: 'chart', active: activeRoute === 'hasil' },
          ],
        },
        {
          label: 'PERKEMBANGAN',
          items: [
            { id: 'rencana', label: 'Rencana Belajar', href: `/dashboard${q}#dashPlanSection`, icon: 'calendar' },
            { id: 'tersimpan', label: 'Soal Tersimpan', href: `/latihan${q}&mode=favorit`, icon: 'bookmark' },
            { id: 'kesalahan', label: 'Buku Kesalahan', href: `/latihan${q}&mode=ulang`, icon: 'alert' },
            { id: 'pencapaian', label: 'Pencapaian', href: `/dashboard${q}#dashBadgesSection`, icon: 'award' },
          ],
        },
        {
          label: 'AKUN',
          items: [
            { id: 'premium', label: 'Paket Premium', href: `/akun?tab=langganan&program=${program}`, icon: 'crown', isPremiumGold: true },
            { id: 'profil', label: 'Profil Saya', href: `/akun?tab=profil&program=${program}`, icon: 'user' },
            { id: 'pengaturan', label: 'Pengaturan', href: `/akun?tab=pengaturan&program=${program}`, icon: 'settings' },
            { id: 'bantuan', label: 'Pusat Bantuan', href: `/akun?tab=bantuan&program=${program}`, icon: 'help' },
          ],
        },
      ],
      mobileBottom: [
        { id: 'dashboard', label: 'Beranda', href: `/dashboard${q}`, icon: 'home', active: activeRoute === 'dashboard' },
        { id: 'belajar', label: 'Materi', href: `/belajar${q}`, icon: 'book', active: activeRoute === 'belajar' },
        { id: 'latihan', label: 'Latihan', href: `/latihan${q}`, icon: 'check-square', active: activeRoute === 'latihan' },
        { id: 'ujian', label: 'Try Out', href: `/ujian${q}`, icon: 'clock', active: activeRoute === 'ujian' },
        { id: 'hasil', label: 'Hasil', href: `/hasil${q}`, icon: 'chart', active: activeRoute === 'hasil' },
      ],
      accountDropdown: [
        { id: 'profil', label: 'Profil Saya', href: `/akun?tab=profil&program=${program}` },
        { id: 'langganan', label: 'Paket dan Langganan', href: `/akun?tab=langganan&program=${program}` },
        { id: 'transaksi', label: 'Riwayat Transaksi', href: `/akun?tab=transaksi&program=${program}` },
        { id: 'pengaturan', label: 'Pengaturan', href: `/akun?tab=pengaturan&program=${program}` },
        { id: 'keamanan', label: 'Keamanan Akun', href: `/akun?tab=keamanan&program=${program}` },
        { id: 'bantuan', label: 'Pusat Bantuan', href: `/akun?tab=bantuan&program=${program}` },
      ],
    };
  }

  let currentNotifs = [];
  let mountedOpts = { activeRoute: 'dashboard', title: 'Dashboard', notifications: [] };

  function syncLogos() {
    const isDark = document.body.classList.contains('dark');
    document.querySelectorAll('[data-la-logo]').forEach((img) => {
      img.src = isDark ? '/assets/logos/lulusaja-logo-dark.svg' : '/assets/logos/lulusaja-logo.svg';
    });
  }

  function renderNavMarkup(navData) {
    const sidebar = document.getElementById('laSidebar');
    const topbar = document.getElementById('laTopbar');
    const bottomNav = document.getElementById('laBottomNav');
    const fbUser = window.LulusAjaFirebase && window.LulusAjaFirebase.getCurrentUser ? window.LulusAjaFirebase.getCurrentUser() : null;
    const displayName = (fbUser && (fbUser.displayName || fbUser.email)) || 'Peserta';
    const initial = String(displayName).trim().charAt(0).toUpperCase() || 'P';

    if (sidebar) {
      sidebar.innerHTML =
        `<div class="flex items-center justify-between gap-2 px-1 pb-3 border-b" style="border-color:var(--line)">` +
        `<a href="/" class="flex items-center min-w-0">` +
        `<img data-la-logo src="/assets/logos/lulusaja-logo.svg" alt="LulusAja" class="h-8 la-sb-logo-full">` +
        `<img src="/assets/logos/favicon.svg" alt="LulusAja" class="w-8 h-8 la-sb-logo-icon">` +
        `</a>` +
        `<button id="laSbToggle" type="button" class="la-btn la-btn-sm" style="width:34px;min-height:34px;height:34px;padding:0;flex-shrink:0" aria-label="Ciutkan atau lebarkan menu samping">${ICONS.chevronLeft}</button>` +
        `</div>` +
        (navData.desktopGroups || [])
          .map(
            (g) =>
              `<div class="la-sb-group">${esc(g.label)}</div>` +
              (g.items || [])
                .map((it) => {
                  const cls = `la-sb-link${it.active ? ' active' : ''}${it.danger ? ' danger' : ''}${it.isPremiumGold || it.id === 'premium' ? ' is-premium-gold' : ''}`;
                  const ic = ICONS[it.icon] || ICONS.home;
                  if (it.action === 'logout') {
                    return `<button type="button" class="${cls}" data-la-logout>${ic}<span class="la-sb-text">${esc(it.label)}</span></button>`;
                  }
                  return `<a href="${esc(it.href)}" class="${cls}"${it.active ? ' aria-current="page"' : ''}>${ic}<span class="la-sb-text">${esc(it.label)}</span></a>`;
                })
                .join('')
          )
          .join('');
      const shell = document.getElementById('laAppShell');
      try {
        if (localStorage.getItem('la_sb_collapsed') === '1' && shell) shell.classList.add('sb-collapsed');
      } catch (_) {}
      const tog = document.getElementById('laSbToggle');
      if (tog && shell) {
        tog.addEventListener('click', () => {
          shell.classList.toggle('sb-collapsed');
          try { localStorage.setItem('la_sb_collapsed', shell.classList.contains('sb-collapsed') ? '1' : '0'); } catch (_) {}
        });
      }
    }

    if (topbar) {
      const notifCount = currentNotifs.length;
      const progName = (navData.programMeta && navData.programMeta.label) || 'CPNS';
      topbar.innerHTML =
        `<div class="la-topbar-normal max-w-6xl mx-auto">` +
        `<div class="flex items-center justify-between gap-2">` +
        `<div class="flex items-center gap-3 min-w-0">` +
        `<a href="/" class="shrink-0 lg:hidden"><img data-la-logo src="/assets/logos/lulusaja-logo.svg" alt="LulusAja" class="h-7"></a>` +
        `<nav aria-label="Breadcrumb" class="hidden sm:flex items-center gap-1.5 text-xs font-semibold" style="color:var(--muted)">` +
        `<a href="/dashboard?program=${esc(navData.program)}" class="no-underline" style="color:var(--muted)">LulusAja</a>` +
        `<span>/</span><span>${esc(progName)}</span><span>/</span>` +
        `<span style="color:var(--ink)">${esc(mountedOpts.title || 'Dashboard')}</span>` +
        `</nav>` +
        `</div>` +
        `<div class="flex items-center gap-2 relative shrink-0">` +
        `<div class="hidden sm:flex items-center gap-2">` +
        (navData.isOwnerPremium || navData.isPremium
          ? `<span class="la-top-prem-badge" id="laTopPremBadge" title="${esc(navData.subscriptionLabel || 'Premium Aktif')}">★ PREMIUM</span>`
          : '') +
        (navData.isAdmin || navData.isOwner
          ? `<nav class="la-mode-switch" aria-label="Pilih mode tampilan">` +
            `<span class="la-mode-pill active" aria-current="true">Peserta</span>` +
            `<a href="/admin" class="la-mode-pill admin-pill" data-la-mode="admin">Admin</a>` +
            `</nav>`
          : (navData.ownerClaimEligible
            ? `<button id="laTopClaimOwnerBtn" type="button" class="la-claim-btn">Aktifkan Admin</button>`
            : (navData.ownerVerificationNeeded
              ? `<a href="/admin" class="la-claim-btn">Aktifkan Pemilik</a>`
              : ''))) +
        `</div>` +
        `<button id="laTextSizeBtn" type="button" class="la-btn la-btn-sm px-2.5 hidden sm:inline-flex" aria-label="Ubah ukuran teks">A+</button>` +
        `<button id="laThemeBtn" type="button" class="la-btn la-btn-sm px-2.5" aria-label="Ganti tema terang atau gelap">Tema</button>` +
        `<div class="relative">` +
        `<button id="laNotifBtn" type="button" class="la-icon-btn" aria-label="Notifikasi" aria-expanded="false">` +
        `${ICONS.bell}${notifCount > 0 ? '<span class="la-notif-dot" aria-hidden="true"></span>' : ''}` +
        `</button>` +
        `<div id="laNotifMenu" class="la-popover" hidden role="region" aria-label="Notifikasi">` +
        `<div class="px-3 py-1.5 text-xs font-extrabold" style="color:var(--muted)">Notifikasi (${notifCount})</div>` +
        (notifCount
          ? currentNotifs
              .map((n) => `<a class="la-pop-item flex-col items-start gap-0.5" href="${esc(n.href || '#')}"><span class="font-bold text-xs">${esc(n.title)}</span><span class="text-[11px]" style="color:var(--muted)">${esc(n.desc || '')}</span></a>`)
              .join('')
          : `<div class="px-3 py-3 text-xs" style="color:var(--muted)">Tidak ada notifikasi baru.</div>`) +
        `</div></div>` +
        `<div class="relative">` +
        `<button id="laAvatarBtn" type="button" class="la-avatar-btn${navData.isOwnerPremium || navData.isPremium ? ' is-premium-gold' : ''}" aria-label="Menu akun" aria-expanded="false">` +
        `<span class="la-avatar-circle">${esc(initial)}</span>` +
        `<span class="hidden md:inline max-w-[110px] truncate">${esc(displayName)}</span>` +
        `</button>` +
        `<div id="laAccountMenu" class="la-popover" hidden role="menu" aria-label="Menu Akun">` +
        (navData.isOwner || navData.isOwnerPremium
          ? `<div class="px-3 py-2 mb-1 rounded-xl border" style="background:#fffaf0;border-color:#d4a028;color:#5c3d00">` +
            `<div class="text-[11px] font-extrabold uppercase tracking-wide">Super Admin · Dual Mode</div>` +
            `<div class="text-xs font-bold">${esc(navData.subscriptionLabel || 'Premium Pemilik — Aktif')}</div>` +
            `</div>`
          : (navData.ownerClaimEligible
            ? `<div class="px-3 py-2 mb-1 rounded-xl border grid gap-1.5" style="background:#fffbeb;border-color:#f59e0b;color:#78350f">` +
              `<div class="text-[11px] font-extrabold uppercase tracking-wide">Akun Pemilik Terverifikasi</div>` +
              `<button type="button" class="la-claim-btn w-full justify-center" data-la-claim-owner>Aktifkan Mode Admin &amp; Premium</button>` +
              `</div>`
            : (navData.ownerVerificationNeeded
              ? `<div class="px-3 py-2 mb-1 rounded-xl border" style="background:#fef3c7;border-color:#fcd34d;color:#78350f">` +
                `<div class="text-[11px] font-extrabold">Verifikasi Email Pemilik</div>` +
                `<div class="text-[11px]">Masuk dengan Google atau verifikasi email agar Mode Admin &amp; Premium aktif otomatis.</div>` +
                `</div>`
              : ''))) +
        (navData.accountDropdown || [])
          .map((it) =>
            it.action === 'logout'
              ? `<button type="button" class="la-pop-item danger" role="menuitem" data-la-logout>${esc(it.label)}</button>`
              : `<a href="${esc(it.href)}" class="la-pop-item" role="menuitem">${esc(it.label)}</a>`
          )
          .join('') +
        `</div></div></div></div>` +
        ((navData.isOwnerPremium || navData.isPremium || navData.isAdmin || navData.isOwner || navData.ownerClaimEligible || navData.ownerVerificationNeeded)
          ? `<div class="la-mobile-mode-strip">` +
            (navData.isOwnerPremium || navData.isPremium
              ? `<span class="la-top-prem-badge" id="laMobPremBadge" title="${esc(navData.subscriptionLabel || 'Premium Aktif')}">★ PREMIUM</span>`
              : `<span></span>`) +
            (navData.isAdmin || navData.isOwner
              ? `<nav class="la-mode-switch" aria-label="Pilih mode tampilan">` +
                `<span class="la-mode-pill active" aria-current="true">Peserta</span>` +
                `<a href="/admin" class="la-mode-pill admin-pill" data-la-mode="admin">Admin</a>` +
                `</nav>`
              : (navData.ownerClaimEligible
                ? `<button type="button" class="la-claim-btn" data-la-claim-owner>Aktifkan Admin</button>`
                : (navData.ownerVerificationNeeded
                  ? `<a href="/admin" class="la-claim-btn">Aktifkan Pemilik</a>`
                  : ''))) +
            `</div>`
          : '') +
        `</div>` +
        `<div id="laExamFocusBar" hidden class="max-w-6xl mx-auto"></div>`;

      const notifBtn = document.getElementById('laNotifBtn');
      const notifMenu = document.getElementById('laNotifMenu');
      const avBtn = document.getElementById('laAvatarBtn');
      const accMenu = document.getElementById('laAccountMenu');

      const closeAll = () => {
        if (notifMenu) { notifMenu.hidden = true; notifBtn && notifBtn.setAttribute('aria-expanded', 'false'); }
        if (accMenu) { accMenu.hidden = true; avBtn && avBtn.setAttribute('aria-expanded', 'false'); }
      };

      notifBtn && notifBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = notifMenu.hidden;
        closeAll();
        notifMenu.hidden = !open;
        notifBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      avBtn && avBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = accMenu.hidden;
        closeAll();
        accMenu.hidden = !open;
        avBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#laNotifBtn,#laNotifMenu,#laAvatarBtn,#laAccountMenu')) closeAll();
      });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

      document.getElementById('laThemeBtn')?.addEventListener('click', () => {
        const next = !document.body.classList.contains('dark');
        document.body.classList.toggle('dark', next);
        try { localStorage.setItem('la_dark', next ? '1' : '0'); } catch (_) {}
        syncLogos();
      });
      document.getElementById('laTextSizeBtn')?.addEventListener('click', () => {
        const next = !document.body.classList.contains('text-lg-mode');
        document.body.classList.toggle('text-lg-mode', next);
        try { localStorage.setItem('la_text_lg', next ? '1' : '0'); } catch (_) {}
      });
      document.querySelectorAll('[data-la-mode="admin"]').forEach((el) => {
        el.addEventListener('click', () => {
          try { localStorage.setItem('la_view_mode', 'admin'); } catch (_) {}
        });
      });
      document.querySelectorAll('#laTopClaimOwnerBtn, [data-la-claim-owner]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          btn.textContent = 'Mengaktifkan…';
          try {
            await apiFetch('/api/admin/claim-owner', { method: 'POST', body: '{}' });
            try { localStorage.setItem('la_view_mode', 'participant'); } catch (_) {}
            window.location.reload();
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Aktifkan Admin';
            if (err && err.message) console.warn('[LulusAja Owner Claim]', err.message);
          }
        });
      });
    }

    if (bottomNav) {
      bottomNav.setAttribute('aria-label', 'Navigasi Bawah');
      bottomNav.innerHTML = (navData.mobileBottom || [])
        .slice(0, 5)
        .map(
          (it) =>
            `<a href="${esc(it.href)}" class="la-bn-item${it.active ? ' active' : ''}"${it.active ? ' aria-current="page"' : ''}>` +
            `${ICONS[it.icon] || ICONS.home}<span>${esc(it.label)}</span></a>`
        )
        .join('');
    }

    document.querySelectorAll('[data-la-logout]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          if (window.LulusAjaFirebase && window.LulusAjaFirebase.signOut) {
            await window.LulusAjaFirebase.signOut();
          }
        } catch (_) {}
        window.location.href = '/';
      });
    });

    syncLogos();
  }

  async function mount(opts = {}) {
    mountedOpts = Object.assign({ activeRoute: 'dashboard', title: 'Dashboard', notifications: [] }, opts);
    currentNotifs = Array.isArray(mountedOpts.notifications) ? mountedOpts.notifications : [];
    injectStyles();
    applyStoredPrefs();
    const prog = normalizeProgram(opts.program || getActiveProgram());
    document.body.classList.remove('la-prog-cpns', 'la-prog-pppk', 'la-prog-school');
    document.body.classList.add(`la-prog-${prog}`);
    // Paint immediately with deterministic fallback so there's zero layout shift
    renderNavMarkup(fallbackNav(prog, mountedOpts.activeRoute));

    // Hydrate with server role/auth/entitlement-aware nav
    const hydrateNav = async () => {
      try {
        let data = await apiFetch(`/api/nav-config?program=${encodeURIComponent(prog)}&active=${encodeURIComponent(mountedOpts.activeRoute)}`);
        if (data && data.ownerClaimEligible) {
          try {
            await apiFetch('/api/admin/claim-owner', { method: 'POST', body: '{}' });
            data = await apiFetch(`/api/nav-config?program=${encodeURIComponent(prog)}&active=${encodeURIComponent(mountedOpts.activeRoute)}`);
          } catch (_) {}
        }
        renderNavMarkup(data);
      } catch (_) {}
    };
    await hydrateNav();
    if (window.LulusAjaFirebase && typeof window.LulusAjaFirebase.onAuthChange === 'function' && !window.__laNavAuthSubscribed) {
      window.__laNavAuthSubscribed = true;
      const keyOf = (state) => {
        const u = state && state.user;
        const s = state && state.session;
        return [
          (u && u.uid) || '',
          (u && u.emailVerified) ? '1' : '0',
          (s && (s.isAdmin || s.isOwner)) ? '1' : '0',
          (s && (s.isOwnerPremium || s.isPremium)) ? '1' : '0',
          (s && s.ownerVerificationNeeded) ? '1' : '0',
        ].join(':');
      };
      let lastKey = '';
      window.LulusAjaFirebase.onAuthChange((state) => {
        const nextKey = keyOf(state);
        if (nextKey !== lastKey) {
          lastKey = nextKey;
          hydrateNav();
        }
      });
    }
  }

  function setNotifications(list) {
    currentNotifs = Array.isArray(list) ? list : [];
    const btn = document.getElementById('laNotifBtn');
    const menu = document.getElementById('laNotifMenu');
    if (btn) {
      const dot = btn.querySelector('.la-notif-dot');
      if (currentNotifs.length > 0 && !dot) btn.insertAdjacentHTML('beforeend', '<span class="la-notif-dot" aria-hidden="true"></span>');
      else if (currentNotifs.length === 0 && dot) dot.remove();
    }
    if (menu) {
      menu.innerHTML =
        `<div class="px-3 py-1.5 text-xs font-extrabold" style="color:var(--muted)">Notifikasi (${currentNotifs.length})</div>` +
        (currentNotifs.length
          ? currentNotifs
              .map((n) => `<a class="la-pop-item flex-col items-start gap-0.5" href="${esc(n.href || '#')}"><span class="font-bold text-xs">${esc(n.title)}</span><span class="text-[11px]" style="color:var(--muted)">${esc(n.desc || '')}</span></a>`)
              .join('')
          : `<div class="px-3 py-3 text-xs" style="color:var(--muted)">Tidak ada notifikasi baru.</div>`);
    }
  }

  function setExamFocusMode(active, barHtml = '') {
    document.body.classList.toggle('exam-focus-mode', Boolean(active));
    const bar = document.getElementById('laExamFocusBar');
    if (bar) {
      bar.hidden = !active;
      if (active) bar.innerHTML = barHtml;
      else bar.innerHTML = '';
    }
  }

  window.LulusAjaShell = {
    mount,
    setNotifications,
    setExamFocusMode,
    getActiveProgram,
    setActiveProgram,
    normalizeProgram,
    getClientId,
    apiFetch,
    esc,
    ICONS,
  };
})();
