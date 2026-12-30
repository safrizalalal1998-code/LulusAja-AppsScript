'use strict';

// Phase 08.1 — Centralized Navigation Configuration for LulusAja.
// Single source of truth for desktop sidebar, mobile bottom nav (exact 5 items),
// top account dropdown, and public website header navigation.

const PROGRAMS = Object.freeze(['cpns', 'pppk', 'school']);

const PROGRAM_META = Object.freeze({
  cpns: {
    id: 'cpns',
    label: 'CPNS',
    fullLabel: 'Persiapan CPNS',
    icon: '/assets/logos/icon-cpns.svg',
    practiceUrl: '/latihan?program=cpns',
    workspaceUrl: '/dashboard?program=cpns',
  },
  pppk: {
    id: 'pppk',
    label: 'PPPK',
    fullLabel: 'Persiapan PPPK',
    icon: '/assets/logos/icon-pppk.svg',
    practiceUrl: '/latihan?program=pppk',
    workspaceUrl: '/dashboard?program=pppk',
  },
  school: {
    id: 'school',
    label: 'Sekolah',
    fullLabel: 'Belajar untuk Sekolah',
    icon: '/assets/logos/icon-sekolah.svg',
    practiceUrl: '/latihan?program=school',
    workspaceUrl: '/sekolah',
  },
});

function normalizeProgram(raw) {
  const p = String(raw || '').trim().toLowerCase();
  if (p === 'sekolah' || p === 'school') return 'school';
  if (p === 'pppk') return 'pppk';
  return 'cpns';
}

function isAdminRole(role) {
  return ['owner', 'super_admin', 'admin', 'editor', 'reviewer', 'finance', 'support'].includes(String(role || '').toLowerCase());
}

/**
 * Builds role-, program-, auth-, and subscription-aware navigation structure.
 */
function buildNavigation({
  authenticated = false,
  role = 'participant',
  program = 'cpns',
  isPremium = false,
  isOwner = false,
  isOwnerPremium = false,
  ownerClaimEligible = false,
  ownerVerificationNeeded = false,
  subscriptionLabel = '',
  activeRoute = 'dashboard',
} = {}) {
  const prog = normalizeProgram(program);
  const q = `?program=${prog}`;
  const admin = authenticated && isAdminRole(role);
  const ownerPrem = Boolean(authenticated && (isOwnerPremium || (isOwner && isPremium)));

  // Exact 3 Desktop Sidebar Groups requested in Phase 08.1
  const desktopGroups = [
    {
      id: 'menu-utama',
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
      id: 'perkembangan',
      label: 'PERKEMBANGAN',
      items: [
        { id: 'rencana', label: 'Rencana Belajar', href: `/dashboard${q}#dashPlanSection`, icon: 'calendar', active: activeRoute === 'rencana' },
        { id: 'tersimpan', label: 'Soal Tersimpan', href: `/latihan${q}&mode=favorit`, icon: 'bookmark', active: activeRoute === 'tersimpan' },
        { id: 'kesalahan', label: 'Buku Kesalahan', href: `/latihan${q}&mode=ulang`, icon: 'alert', active: activeRoute === 'kesalahan' },
        { id: 'pencapaian', label: 'Pencapaian', href: `/dashboard${q}#dashBadgesSection`, icon: 'award', active: activeRoute === 'pencapaian' },
      ],
    },
    {
      id: 'akun',
      label: 'AKUN',
      items: [
        {
          id: 'premium',
          label: ownerPrem ? (subscriptionLabel || 'Premium Pemilik — Aktif') : (isPremium ? 'Status Premium' : 'Paket Premium'),
          href: `/akun?tab=langganan&program=${prog}`,
          icon: 'crown',
          isPremiumGold: true,
          active: activeRoute === 'langganan',
        },
        { id: 'profil', label: 'Profil Saya', href: `/akun?tab=profil&program=${prog}`, icon: 'user', active: activeRoute === 'profil' },
        { id: 'pengaturan', label: 'Pengaturan', href: `/akun?tab=pengaturan&program=${prog}`, icon: 'settings', active: activeRoute === 'pengaturan' },
        { id: 'bantuan', label: 'Pusat Bantuan', href: `/akun?tab=bantuan&program=${prog}`, icon: 'help', active: activeRoute === 'bantuan' },
        ...(admin
          ? [{ id: 'admin', label: 'Panel Admin', href: '/admin', icon: 'shield', active: activeRoute === 'admin' }]
          : []),
        ...(authenticated
          ? [{ id: 'keluar', label: 'Keluar', action: 'logout', icon: 'logout', danger: true, active: false }]
          : [{ id: 'masuk', label: 'Masuk / Daftar', href: `/?auth=login&program=${prog}`, icon: 'login', active: false }]),
      ],
    },
  ];

  // EXACTLY 5 mobile fixed bottom destinations requested in Phase 08.1
  const mobileBottom = [
    { id: 'dashboard', label: 'Beranda', href: `/dashboard${q}`, icon: 'home', active: activeRoute === 'dashboard' },
    { id: 'belajar', label: 'Materi', href: `/belajar${q}`, icon: 'book', active: activeRoute === 'belajar' },
    { id: 'latihan', label: 'Latihan', href: `/latihan${q}`, icon: 'check-square', active: activeRoute === 'latihan' },
    { id: 'ujian', label: 'Try Out', href: `/ujian${q}`, icon: 'clock', active: activeRoute === 'ujian' },
    { id: 'hasil', label: 'Hasil', href: `/hasil${q}`, icon: 'chart', active: activeRoute === 'hasil' },
  ];

  // Header account dropdown items requested in Phase 08.1
  const accountDropdown = authenticated
    ? [
        { id: 'profil', label: 'Profil Saya', href: `/akun?tab=profil&program=${prog}` },
        { id: 'langganan', label: 'Paket dan Langganan', href: `/akun?tab=langganan&program=${prog}` },
        { id: 'transaksi', label: 'Riwayat Transaksi', href: `/akun?tab=transaksi&program=${prog}` },
        { id: 'pengaturan', label: 'Pengaturan', href: `/akun?tab=pengaturan&program=${prog}` },
        { id: 'keamanan', label: 'Keamanan Akun', href: `/akun?tab=keamanan&program=${prog}` },
        { id: 'bantuan', label: 'Pusat Bantuan', href: `/akun?tab=bantuan&program=${prog}` },
        ...(admin ? [{ id: 'admin', label: 'Panel Admin', href: '/admin' }] : []),
        { id: 'keluar', label: 'Keluar', action: 'logout', danger: true },
      ]
    : [
        { id: 'masuk', label: 'Masuk', href: `/?auth=login&program=${prog}` },
        { id: 'daftar', label: 'Daftar Gratis', href: `/?auth=register&program=${prog}` },
        { id: 'langganan', label: 'Paket dan Langganan', href: `/akun?tab=langganan&program=${prog}` },
        { id: 'bantuan', label: 'Pusat Bantuan', href: `/akun?tab=bantuan&program=${prog}` },
      ];

  // Public website navigation requested in Phase 08.1
  const publicNav = [
    { id: 'beranda', label: 'Beranda', href: '/#beranda' },
    {
      id: 'program',
      label: 'Program Belajar',
      children: [
        { id: 'cpns', label: 'CPNS', href: '/dashboard?program=cpns', desc: 'TWK, TIU, TKP & Simulasi CAT' },
        { id: 'pppk', label: 'PPPK', href: '/dashboard?program=pppk', desc: 'Teknis, Manajerial, Soskul & Wawancara' },
        { id: 'school', label: 'Sekolah', href: '/sekolah', desc: 'SD/MI, SMP/MTs, SMA/MA & SMK' },
      ],
    },
    { id: 'gratis', label: 'Latihan Gratis', href: `/?preview=gratis&program=${prog}` },
    { id: 'harga', label: 'Harga', href: '/#paket' },
    { id: 'bantuan', label: 'Bantuan', href: '/akun?tab=bantuan' },
  ];

  return {
    program: prog,
    programMeta: PROGRAM_META[prog],
    authenticated: Boolean(authenticated),
    role: String(role || 'participant'),
    isAdmin: admin,
    isOwner: Boolean(authenticated && isOwner),
    isPremium: Boolean(isPremium),
    isOwnerPremium: ownerPrem,
    ownerClaimEligible: Boolean(authenticated && ownerClaimEligible),
    ownerVerificationNeeded: Boolean(authenticated && ownerVerificationNeeded),
    subscriptionLabel: ownerPrem ? (subscriptionLabel || 'Premium Pemilik — Aktif') : '',
    activeRoute: String(activeRoute || 'dashboard'),
    desktopGroups,
    mobileBottom,
    accountDropdown,
    publicNav,
    programShortcuts:
      prog === 'pppk'
        ? { label: 'Ruang Khusus PPPK', href: '/pppk' }
        : prog === 'school'
        ? { label: 'Ruang Khusus Sekolah', href: '/sekolah' }
        : null,
  };
}

module.exports = {
  PROGRAMS,
  PROGRAM_META,
  normalizeProgram,
  isAdminRole,
  buildNavigation,
};
