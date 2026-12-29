'use strict';

// Single authoritative pricing, merchant, and program catalog for LulusAja 2.0.
// Do NOT alter PPPK or Sekolah pricing here without explicit product approval.

const MERCHANT = Object.freeze({
  name: 'safrizal',
  nmid: 'ID1026521503486',
  gateway: 'qris-static',
  whatsapp: '6281265028078',
});

const CPNS_PLANS = Object.freeze({
  FREE: Object.freeze({
    id: 'free',
    label: 'Gratis',
    price: 0,
    uniqueQuestionLimit: 10,
    previewIncludedInLimit: true,
    billingCycle: 'none',
    activeForNewOrders: true,
  }),
  PREMIUM: Object.freeze({
    id: 'nv01',
    label: 'Premium',
    price: 150000,
    regularPlanPrice: 180000,
    savingsAmount: 30000,
    dailyEquivalent: 5000,
    billingCycle: 'monthly',
    activeForNewOrders: true,
    legacyAcceptedAmounts: Object.freeze([150000, 100000, 15000]),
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

const ALLOWED_PROGRAMS = Object.freeze(['cpns', 'pppk', 'school']);

function isLegacyMaxPlanId(packId) {
  return String(packId || '') === CPNS_PLANS.MAX_LEGACY.id;
}

function isAcceptedOrderAmount(packId, amount, monthly) {
  const num = Number(amount);
  if (!Number.isInteger(num) || num <= 0) return false;
  if (packId === CPNS_PLANS.PREMIUM.id) {
    return monthly ? (num === 150000 || num === 100000) : (num === 15000 || num === 100000);
  }
  if (packId === CPNS_PLANS.MAX_LEGACY.id) {
    return num === 200000;
  }
  return false;
}

function computeOrderPrice(program, packId) {
  if (program !== 'cpns') {
    return { allowed: false, reason: 'Harga program ini dikelola di katalog jadwal program dan tidak diubah otomatis.' };
  }
  if (packId === CPNS_PLANS.MAX_LEGACY.id) {
    return {
      allowed: false,
      reason: 'Paket Max sudah digabung ke paket Premium Rp150.000/bulan. Pembelian Max baru tidak tersedia.',
    };
  }
  if (packId === CPNS_PLANS.PREMIUM.id) {
    return {
      allowed: true,
      packId: CPNS_PLANS.PREMIUM.id,
      amount: CPNS_PLANS.PREMIUM.price,
      monthly: true,
      label: CPNS_PLANS.PREMIUM.label,
    };
  }
  return { allowed: false, reason: 'Paket tidak dikenali.' };
}

function getPublicConfig() {
  return {
    brand: 'LulusAja',
    version: '2.0.0',
    programs: ALLOWED_PROGRAMS,
    merchant: {
      name: MERCHANT.name,
      nmid: MERCHANT.nmid,
      gateway: MERCHANT.gateway,
      whatsapp: MERCHANT.whatsapp,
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
        price: CPNS_PLANS.PREMIUM.price,
        regularPlanPrice: CPNS_PLANS.PREMIUM.regularPlanPrice,
        savingsAmount: CPNS_PLANS.PREMIUM.savingsAmount,
        dailyEquivalent: CPNS_PLANS.PREMIUM.dailyEquivalent,
        billingCycle: CPNS_PLANS.PREMIUM.billingCycle,
      },
      maxRetiredForNewOrders: true,
    },
  };
}

module.exports = {
  MERCHANT,
  CPNS_PLANS,
  ALLOWED_PROGRAMS,
  isLegacyMaxPlanId,
  isAcceptedOrderAmount,
  computeOrderPrice,
  getPublicConfig,
};
