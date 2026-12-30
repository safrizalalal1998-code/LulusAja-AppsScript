'use strict';

// LulusAja Pricing 2.0 — Single Authoritative Pricing, Merchant & Entitlement Config.
// Two tiers only: GRATIS (Rp0, max 10 unique questions platform-wide) & PREMIUM (per program).
// Official monthly integer IDR amounts: CPNS 50000, PPPK 50000, Sekolah 100000.
// Historical payment records (e.g. legacy 150000, 100000, 200000, 15000) remain valid & untouched.

const MERCHANT = Object.freeze({
  name: 'safrizal',
  nmid: 'ID1026521503486',
  gateway: 'qris-static',
  whatsapp: '6281265028078',
});

const FREE_QUESTION_LIMIT = 10;
const ALLOWED_PROGRAMS = Object.freeze(['cpns', 'pppk', 'school']);
const MAX_CUSTOM_PRICE = 10000000;

function formatIdr(amount) {
  const n = Math.max(0, Math.trunc(Number(amount) || 0));
  return 'Rp' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function sanitizePricingOverrides(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const prog of ALLOWED_PROGRAMS) {
    if (!Object.prototype.hasOwnProperty.call(input, prog)) continue;
    const raw = input[prog];
    if (raw === null || raw === undefined || raw === '') continue;
    const num = Number(raw);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > MAX_CUSTOM_PRICE) continue;
    out[prog] = num;
  }
  return out;
}

function validatePricingOverrideInput(input) {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload harga tidak valid.' };
  }
  const overrides = {};
  for (const prog of ALLOWED_PROGRAMS) {
    if (!Object.prototype.hasOwnProperty.call(input, prog)) continue;
    const raw = input[prog];
    if (raw === null || raw === undefined || raw === '') continue;
    const num = Number(raw);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > MAX_CUSTOM_PRICE) {
      return {
        ok: false,
        error: `Harga untuk ${prog.toUpperCase()} harus berupa bilangan bulat antara Rp0 sampai ${formatIdr(MAX_CUSTOM_PRICE)}.`,
      };
    }
    overrides[prog] = num;
  }
  return { ok: true, overrides };
}

function buildProgramPricing(overrides = {}) {
  const clean = sanitizePricingOverrides(overrides);
  const result = {};
  for (const prog of ALLOWED_PROGRAMS) {
    const base = PROGRAM_PRICING[prog];
    const hasOverride = Object.prototype.hasOwnProperty.call(clean, prog);
    const effectivePrice = hasOverride ? clean[prog] : base.price;
    const isFreePromo = effectivePrice === 0;
    const dailyEquivalent = isFreePromo ? 0 : Math.ceil(effectivePrice / 30);
    const priceLabel = isFreePromo ? 'Gratis (Rp0)' : formatIdr(effectivePrice);
    const dailyText = isFreePromo
      ? 'Sedang digratiskan sementara oleh admin'
      : `Setara sekitar ${formatIdr(dailyEquivalent)} per hari (30 hari)`;
    const ctaLabel = isFreePromo ? `Akses Gratis ${base.label}` : base.ctaLabel;
    result[prog] = Object.freeze(Object.assign({}, base, {
      price: effectivePrice,
      defaultPrice: base.price,
      priceLabel,
      dailyEquivalent,
      dailyText,
      ctaLabel,
      isFreePromo,
      isOverridden: hasOverride && effectivePrice !== base.price,
    }));
  }
  return result;
}

const FREE_BENEFITS = Object.freeze([
  'Maksimal 10 soal unik',
  'Pembahasan soal',
  'Penilaian otomatis',
  'Progres belajar',
  'Riwayat latihan dasar',
  'Latihan ulang soal yang tersedia',
  'Akses HP dan laptop',
]);

// Verified implemented benefits ONLY (no fabricated features, counts, or guarantees).
const PROGRAM_PRICING = Object.freeze({
  cpns: Object.freeze({
    program: 'cpns',
    label: 'CPNS',
    fullLabel: 'CPNS Premium',
    packId: 'nv01',
    price: 50000,
    priceLabel: 'Rp50.000',
    dailyEquivalent: 1667,
    dailyText: 'Setara sekitar Rp1.667 per hari (30 hari)',
    billingCycle: 'monthly',
    ctaLabel: 'Aktifkan Premium CPNS',
    topBenefits: Object.freeze([
      'Seluruh bank soal CPNS yang tersedia',
      'Latihan TWK, TIU dan TKP',
      'Simulasi CAT lengkap',
      'Rotasi soal otomatis & latihan adaptif',
      'Pembahasan langkah demi langkah',
      'Laporan PDF & buku kesalahan',
    ]),
    moreBenefits: Object.freeze([
      'Tryout yang tersedia',
      'Teknik cepat penyelesaian soal',
      'Analisis kemampuan',
      'Analisis waktu pengerjaan',
      'Grafik perkembangan nilai',
      'Rencana belajar personal',
      'Pembaruan soal selama masa aktif',
    ]),
    legacyAcceptedAmounts: Object.freeze([50000, 150000, 100000, 15000]),
  }),
  pppk: Object.freeze({
    program: 'pppk',
    label: 'PPPK',
    fullLabel: 'PPPK Premium',
    packId: 'pppk_prem',
    price: 50000,
    priceLabel: 'Rp50.000',
    dailyEquivalent: 1667,
    dailyText: 'Setara sekitar Rp1.667 per hari (30 hari)',
    billingCycle: 'monthly',
    ctaLabel: 'Aktifkan Premium PPPK',
    topBenefits: Object.freeze([
      'Bank soal PPPK yang tersedia',
      'Kompetensi teknis, manajerial & sosial kultural',
      'Latihan wawancara & formasi tersedia',
      'Simulasi ujian PPPK',
      'Rotasi soal otomatis & latihan adaptif',
      'Pembahasan lengkap & laporan PDF',
    ]),
    moreBenefits: Object.freeze([
      'Analisis kompetensi',
      'Buku kesalahan',
      'Rencana belajar personal',
      'Pembaruan soal selama masa aktif',
    ]),
    legacyAcceptedAmounts: Object.freeze([50000, 150000, 100000, 15000]),
  }),
  school: Object.freeze({
    program: 'school',
    label: 'Sekolah',
    fullLabel: 'Sekolah Premium',
    packId: 'school_prem',
    price: 100000,
    priceLabel: 'Rp100.000',
    dailyEquivalent: 3333,
    dailyText: 'Setara sekitar Rp3.333 per hari (30 hari)',
    billingCycle: 'monthly',
    ctaLabel: 'Aktifkan Premium Sekolah',
    topBenefits: Object.freeze([
      'Materi sesuai jenjang SD/MI, SMP/MTs, SMA/MA & SMK',
      'Mata pelajaran yang tersedia & latihan harian',
      'Kuis interaktif & permainan edukatif',
      'Latihan matematika otomatis & soal bergambar',
      'Persiapan ulangan & TKA sesuai jenjang',
      'Rapor perkembangan & unduh PDF',
    ]),
    moreBenefits: Object.freeze([
      'Tingkat kesulitan adaptif',
      'Pembahasan ramah anak',
      'Pengulangan materi',
      'Laporan orang tua terotorisasi',
      'Lencana pencapaian',
      'Pembaruan materi dan soal selama masa aktif',
    ]),
    legacyAcceptedAmounts: Object.freeze([100000, 150000, 50000]),
  }),
});

const CPNS_PLANS = Object.freeze({
  FREE: Object.freeze({
    id: 'free',
    label: 'Gratis',
    price: 0,
    uniqueQuestionLimit: FREE_QUESTION_LIMIT,
    previewIncludedInLimit: true,
    billingCycle: 'none',
    activeForNewOrders: true,
  }),
  PREMIUM: Object.freeze({
    id: 'nv01',
    label: 'Premium',
    price: PROGRAM_PRICING.cpns.price,
    dailyEquivalent: PROGRAM_PRICING.cpns.dailyEquivalent,
    billingCycle: 'monthly',
    activeForNewOrders: true,
    legacyAcceptedAmounts: PROGRAM_PRICING.cpns.legacyAcceptedAmounts,
  }),
  MAX_LEGACY: Object.freeze({
    id: 'max01',
    label: 'Max (Legacy)',
    price: 200000,
    billingCycle: 'monthly',
    activeForNewOrders: false,
    legacyAcceptedAmounts: Object.freeze([200000]),
  }),
});

function normalizePricingProgram(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'pppk') return 'pppk';
  if (s === 'school' || s === 'sekolah') return 'school';
  if (s === 'cpns') return 'cpns';
  return '';
}

function isLegacyMaxPlanId(packId) {
  return String(packId || '').trim().toLowerCase() === CPNS_PLANS.MAX_LEGACY.id;
}

function isAcceptedOrderAmount(packId, amount, monthly) {
  const num = Number(amount);
  if (!Number.isInteger(num) || num <= 0) return false;
  const pid = String(packId || '').trim();
  if (pid === CPNS_PLANS.PREMIUM.id) {
    // Current 50000 + preserved historical amounts (150000, 100000, 15000)
    return monthly ? (num === 50000 || num === 150000 || num === 100000) : (num === 50000 || num === 15000 || num === 100000);
  }
  if (pid === PROGRAM_PRICING.pppk.packId) {
    return num === 50000 || num === 150000 || num === 100000;
  }
  if (pid === PROGRAM_PRICING.school.packId) {
    return num === 100000 || num === 150000 || num === 50000;
  }
  if (pid === CPNS_PLANS.MAX_LEGACY.id) {
    return num === 200000;
  }
  return false;
}

function computeOrderPrice(program, packId, overrides = {}) {
  const prog = normalizePricingProgram(program);
  if (!prog || !PROGRAM_PRICING[prog]) {
    return { allowed: false, reason: 'Program belajar tidak valid.' };
  }
  const pid = String(packId || '').trim().toLowerCase();
  if (isLegacyMaxPlanId(pid)) {
    return {
      allowed: false,
      reason: 'Paket Max sudah tidak dijual untuk pembelian baru. Gunakan satu paket Premium sesuai program pilihanmu.',
    };
  }
  const effectiveMap = buildProgramPricing(overrides);
  const spec = effectiveMap[prog];
  const acceptedIds = [spec.packId.toLowerCase(), 'premium'];
  if (pid && !acceptedIds.includes(pid)) {
    return { allowed: false, reason: `Paket tidak dikenali untuk program ${spec.label}.` };
  }
  return {
    allowed: true,
    program: prog,
    packId: spec.packId,
    amount: spec.price,
    currency: 'IDR',
    monthly: true,
    label: spec.fullLabel,
    priceLabel: spec.priceLabel,
    dailyEquivalent: spec.dailyEquivalent,
    isFreePromo: Boolean(spec.isFreePromo),
    isOverridden: Boolean(spec.isOverridden),
    pricingVersion: spec.isOverridden ? '2.0-custom' : '2.0',
    scheduleId: `${prog}-premium-monthly`,
    priceSnapshot: Object.freeze({
      program: prog,
      packId: spec.packId,
      amount: spec.price,
      currency: 'IDR',
      billingCycle: 'monthly',
      pricingVersion: spec.isOverridden ? '2.0-custom' : '2.0',
    }),
  };
}

function getProgramPrice(program, overrides = {}) {
  const prog = normalizePricingProgram(program) || 'cpns';
  const effectiveMap = buildProgramPricing(overrides);
  return effectiveMap[prog].price;
}

// Independent per-program entitlement evaluator.
// Changing active program NEVER transfers Premium to an unpaid program.
function hasProgramEntitlement(entitlements, program, opts = {}) {
  if (opts.isOwner === true || opts.role === 'super_admin') {
    return { active: true, source: 'owner', program: normalizePricingProgram(program) || 'cpns', expiresAt: null };
  }
  const prog = normalizePricingProgram(program);
  if (!prog) return { active: false, source: 'none', program: '', expiresAt: null };
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const map = entitlements && typeof entitlements === 'object' ? entitlements : {};
  const entry = map[prog];
  if (entry && typeof entry === 'object') {
    const status = String(entry.status || '').toLowerCase();
    const expMs = typeof entry.expiresAt === 'number'
      ? entry.expiresAt
      : entry.expiresAt
        ? Date.parse(entry.expiresAt)
        : 0;
    const isActiveStatus = status === 'active' || status === 'aktif' || status === 'lunas' || status === 'paid';
    if (isActiveStatus && (!expMs || expMs > nowMs)) {
      return {
        active: true,
        source: 'subscription',
        program: prog,
        status: 'active',
        activatedAt: entry.activatedAt || null,
        expiresAt: expMs || null,
        paymentRef: entry.paymentRef || '',
        priceSnapshot: Number.isInteger(Number(entry.priceSnapshot)) ? Number(entry.priceSnapshot) : null,
      };
    }
    if (isActiveStatus && expMs && expMs <= nowMs) {
      return { active: false, source: 'expired', program: prog, status: 'expired', expiresAt: expMs };
    }
  }
  // Legacy single-flag fallback ONLY for CPNS when legacy entitlements object wasn't migrated yet
  if (prog === 'cpns' && opts.legacyCpnsActive === true) {
    const expMs = opts.legacyExpiresAt ? (Number(opts.legacyExpiresAt) || Date.parse(opts.legacyExpiresAt) || 0) : 0;
    if (!expMs || expMs > nowMs) {
      return { active: true, source: 'legacy_cpns', program: 'cpns', status: 'active', expiresAt: expMs || null };
    }
  }
  return { active: false, source: 'free', program: prog, status: 'free', expiresAt: null };
}

function getPublicConfig(overrides = {}, meta = {}) {
  const effectiveMap = buildProgramPricing(overrides);
  const cpnsSpec = effectiveMap.cpns;
  const isCustomized = ALLOWED_PROGRAMS.some((p) => effectiveMap[p].isOverridden);
  return {
    brand: 'LulusAja',
    version: '2.0.0',
    pricingVersion: isCustomized ? '2.0-custom' : '2.0',
    currency: 'IDR',
    programs: ALLOWED_PROGRAMS,
    freeLimit: FREE_QUESTION_LIMIT,
    pricingMeta: {
      isCustomized,
      updatedAt: meta.updatedAt || null,
    },
    merchant: {
      name: MERCHANT.name,
      nmid: MERCHANT.nmid,
      gateway: MERCHANT.gateway,
      whatsapp: MERCHANT.whatsapp,
    },
    freePlan: {
      id: 'free',
      label: 'Gratis',
      price: 0,
      priceLabel: 'Rp0',
      uniqueQuestionLimit: FREE_QUESTION_LIMIT,
      previewIncludedInLimit: true,
      benefits: FREE_BENEFITS,
    },
    programPricing: {
      cpns: effectiveMap.cpns,
      pppk: effectiveMap.pppk,
      school: effectiveMap.school,
    },
    cpnsPricing: {
      free: {
        id: CPNS_PLANS.FREE.id,
        label: CPNS_PLANS.FREE.label,
        price: CPNS_PLANS.FREE.price,
        uniqueQuestionLimit: CPNS_PLANS.FREE.uniqueQuestionLimit,
        previewIncludedInLimit: CPNS_PLANS.FREE.previewIncludedInLimit,
      },
      premium: {
        id: CPNS_PLANS.PREMIUM.id,
        label: CPNS_PLANS.PREMIUM.label,
        price: cpnsSpec.price,
        defaultPrice: cpnsSpec.defaultPrice,
        priceLabel: cpnsSpec.priceLabel,
        dailyEquivalent: cpnsSpec.dailyEquivalent,
        isFreePromo: cpnsSpec.isFreePromo,
        billingCycle: CPNS_PLANS.PREMIUM.billingCycle,
      },
      maxRetiredForNewOrders: true,
    },
  };
}

module.exports = {
  MERCHANT,
  FREE_QUESTION_LIMIT,
  FREE_BENEFITS,
  MAX_CUSTOM_PRICE,
  PROGRAM_PRICING,
  CPNS_PLANS,
  ALLOWED_PROGRAMS,
  formatIdr,
  sanitizePricingOverrides,
  validatePricingOverrideInput,
  buildProgramPricing,
  normalizePricingProgram,
  isLegacyMaxPlanId,
  isAcceptedOrderAmount,
  computeOrderPrice,
  getProgramPrice,
  hasProgramEntitlement,
  getPublicConfig,
};
