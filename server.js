'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const nodeCrypto = require('crypto');
const express = require('express');
const { createGasRuntime } = require('./gas-runtime');
const {
  getPublicConfig,
  computeOrderPrice,
  buildProgramPricing,
  validatePricingOverrideInput,
  MERCHANT,
  PROGRAM_PRICING,
  hasProgramEntitlement,
  formatIdr,
} = require('./lib/pricing');
const {
  countActiveSubscribersFromEntitlements,
  createSiteStatsStore,
  createPricingStore,
  createPresenceTracker,
} = require('./lib/site-stats');
const { applyHomeRedesign } = require('./lib/home-redesign');
const {
  createFirebaseAuthVerifier,
  extractBearerToken,
  resolveRole,
  buildOwnerSubscription,
} = require('./lib/firebase-auth');
const {
  getConfiguredOwnerEmail,
  getConfiguredOwnerUid,
  createOwnerBindingStore,
  getEffectiveOwnerEnv,
  isEligibleOwnerCandidate,
} = require('./lib/owner-binding');
const {
  FirestoreRestRepository,
  MemoryTestRepository,
  SCHEMA_VERSION,
  isValidDocId,
} = require('./lib/repository');
const {
  validateDisplayName,
  validateProgramChoice,
  isRecentAuth,
} = require('./lib/auth-policy');
const {
  CMS_DEFAULT,
  sanitizeText,
  sanitizeCmsPayload,
  aggregateDashboardMetrics,
  buildOrdersCsv,
  validateVoucherInput,
  addOneCalendarMonthWib,
} = require('./lib/admin-service');
const {
  computeNextReviewState,
  analyzeProgress,
  selectAdaptiveQuestions,
  buildLearningReport,
  getProgramWorkspaceMeta,
} = require('./lib/learning-engine');
const {
  normalizePromptText,
  loadStructuredBank,
  getCollectionSummary,
  loadLocalCustomDrafts,
  saveLocalCustomDraft,
  updateLocalCustomDraft,
  getEmbeddedBank,
  getBankStats,
  validateQuestionDraft,
  isValidStatusTransition,
  stripKeysForLearner,
  filterQuestionsForLearner,
  gradeSubmittedAnswers,
  findSimilarQuestions,
  parseAndValidateBulkImport,
  exportQuestionsCsv,
  listQuestionReports,
  saveQuestionReport,
  resolveQuestionReport,
} = require('./lib/question-bank');
const {
  resolveAcademicReviewStatus,
  canTransitionAcademicStatus,
  ACADEMIC_TO_LEGACY_STATUS,
  planIdempotentImport,
  validateStandardQuestion,
} = require('./lib/question-architecture');
const {
  CPNS_BLUEPRINTS,
  getBlueprint,
  checkBlueprintReadiness,
} = require('./lib/cpns-blueprint');
const {
  ADAPTIVE_MODES,
  loadPackagesManifest,
  buildLearnerPackageCatalog,
  computeExamReadinessIndicator,
  selectAdaptivePractice,
  computeAdminQuestionAnalytics,
} = require('./lib/cpns-packages');
const {
  defaultStore: defaultPppkStore,
  PPPK_REVIEW_STATUSES,
} = require('./lib/pppk-bank');
const {
  defaultSchoolStore,
  SCHOOL_REVIEW_STATUSES,
} = require('./lib/school-bank');
const {
  DEMO_SAMPLE_ATTEMPT,
  DEMO_COMPARABLE_HISTORY,
  buildReportFilename,
  checkReportEntitlement,
  buildDeterministic7DayPlan,
  defaultResultsStore,
} = require('./lib/results-service');
const { generateReportPdf, generateSchoolReportPdf } = require('./lib/pdf-generator');
const { buildNavigation, normalizeProgram } = require('./lib/navigation-config');
const { createWorkspaceService } = require('./lib/workspace-service');
const { createAnalyticsService } = require('./lib/analytics-service');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FIREBASE_CONFIG_PATH = path.join(__dirname, 'firebase-applet-config.json');

function loadFirebaseAppletConfig() {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
    if (!raw || !raw.projectId || !raw.apiKey) return null;
    return {
      projectId: String(raw.projectId),
      appId: String(raw.appId || ''),
      apiKey: String(raw.apiKey),
      authDomain: String(raw.authDomain || ''),
      firestoreDatabaseId: String(raw.firestoreDatabaseId || '(default)'),
      storageBucket: String(raw.storageBucket || ''),
      messagingSenderId: String(raw.messagingSenderId || ''),
      measurementId: String(raw.measurementId || ''),
      oAuthClientId: String(raw.oAuthClientId || ''),
    };
  } catch (_) {
    return null;
  }
}

// Completion patch for truncated Style.html + unified 2-card CPNS pricing styles (original files kept untouched).
const STYLE_TAIL_PATCH = `auto;max-width:440px;width:calc(100% - 32px);padding:0;border:none;border-radius:16px;background:transparent;box-shadow:0 24px 60px rgba(15,23,42,.22);}
.app-dialog::backdrop{background:rgba(15,23,42,.55);backdrop-filter:blur(4px);}
.dialog-content{position:relative;background:#fff;padding:28px 24px;border-radius:16px;border:1px solid var(--border);}
.dialog-close{position:absolute;top:12px;right:12px;width:36px;height:36px;border:none;border-radius:999px;background:#f1f5f9;color:var(--navy);font-size:20px;cursor:pointer;}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--navy);color:#fff;padding:12px 18px;border-radius:10px;font-size:14px;font-weight:600;box-shadow:0 12px 30px rgba(15,23,42,.25);z-index:1200;}
.back-to-top{position:fixed;right:20px;bottom:20px;width:44px;height:44px;border:none;border-radius:999px;background:var(--primary);color:#fff;font-size:18px;font-weight:700;cursor:pointer;box-shadow:0 8px 20px rgba(5,150,105,.3);z-index:900;}
[hidden]{display:none !important;}
.brand-svg{height:38px;width:auto;display:block;max-width:175px;}
.footer-logo{height:36px;width:auto;display:block;margin-bottom:12px;}
.la-pricing-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;max-width:980px;margin:32px auto 0;align-items:stretch;}
.la-plan-free{background:#fff;border:1px solid #d7e2e8;border-radius:24px;padding:32px;display:flex;flex-direction:column;gap:14px;box-shadow:0 12px 36px rgba(16,41,66,.06);text-align:left;}
.la-plan-prem{background:linear-gradient(150deg,#102942,#094748);color:#fff;border:1px solid #166559;border-radius:24px;padding:32px;display:flex;flex-direction:column;gap:14px;box-shadow:0 20px 54px rgba(16,41,66,.22);text-align:left;}
.la-plan-tag{display:inline-flex;align-self:flex-start;padding:5px 12px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:.08em;background:#e8f5ef;color:#087f63;}
.la-plan-prem .la-plan-tag{background:rgba(255,218,139,.18);color:#ffda8b;border:1px solid rgba(255,218,139,.45);}
.la-plan-free h3{margin:0;font-size:26px;color:#102942;}
.la-plan-prem h3{margin:0;font-size:26px;color:#fff;}
.la-plan-sub{margin:0;font-size:14px;line-height:1.55;color:#4f6477;}
.la-plan-prem .la-plan-sub{color:#d0eae2;}
.la-price-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:4px;}
.la-price-main{font-size:40px;font-weight:800;letter-spacing:-.04em;line-height:1.1;color:#102942;}
.la-plan-prem .la-price-main{color:#fff;}
.la-price-unit{font-size:15px;font-weight:600;color:#5a6e80;}
.la-plan-prem .la-price-unit{color:#b7dcd0;}
.la-strike-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.la-strike{color:#b7d1ce;text-decoration:line-through;font-size:15px;font-weight:600;}
.la-save{display:inline-flex;padding:3px 10px;border-radius:999px;background:#d4a028;color:#102942;font-size:11px;font-weight:800;letter-spacing:.04em;}
.la-daily{margin:0;font-size:13px;font-weight:600;color:#ffda8b;}
.la-check{list-style:none;margin:8px 0 12px;padding:0;display:grid;gap:9px;font-size:14px;line-height:1.45;}
.la-check li{position:relative;padding-left:24px;}
.la-check li::before{content:'✓';position:absolute;left:0;top:0;font-weight:800;color:#087f63;}
.la-plan-prem .la-check li::before{color:#ffda8b;}
.la-sample{border-top:1px solid rgba(255,255,255,.16);padding-top:12px;margin-top:4px;font-size:13px;}
.la-sample summary{cursor:pointer;font-weight:700;color:#ffda8b;padding:4px 0;}
.la-sample p{margin:8px 0 0;color:#dbeee8;line-height:1.55;}
.la-cta-wrap{margin-top:auto;padding-top:10px;display:grid;gap:8px;}
.la-cta-free{display:inline-flex;justify-content:center;align-items:center;min-height:48px;padding:12px 20px;border-radius:12px;border:1px solid #087f63;background:#fff;color:#087f63;font-weight:700;text-decoration:none;}
.la-cta-free:hover{background:#effbf6;}
.la-cta-prem{display:inline-flex;justify-content:center;align-items:center;min-height:48px;padding:12px 20px;border-radius:12px;border:0;background:linear-gradient(135deg,#087f63,#10b981);color:#fff;font-weight:800;text-decoration:none;box-shadow:0 8px 22px rgba(16,185,129,.28);}
.la-cta-prem:hover{filter:brightness(1.06);}
.la-prog-strip{display:flex;justify-content:center;gap:14px;flex-wrap:wrap;margin:26px auto 0;}
.la-prog-pill{display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid #dbe6ec;border-radius:12px;padding:8px 14px;font-size:13px;font-weight:700;color:#102942;text-decoration:none;}
.la-prog-pill img{width:24px;height:24px;object-fit:contain;display:block;}
@media(max-width:820px){.la-pricing-grid{grid-template-columns:1fr;gap:18px;}.la-plan-free,.la-plan-prem{padding:24px;}.la-price-main{font-size:34px;}.brand-svg{height:32px;}.nav-menu{display:none;position:absolute;top:100%;left:0;right:0;background:#fff;flex-direction:column;gap:0;padding:12px 20px;border-bottom:1px solid #dbe6ec;box-shadow:0 12px 28px rgba(16,41,66,.12);}.nav-menu.open,.nav-menu.active{display:flex;}.nav-menu a{padding:12px 0;border-bottom:1px solid #f1f5f9;width:100%;}.nav-actions{display:none;}.mobile-menu{display:inline-flex !important;align-items:center;justify-content:center;width:40px;height:40px;border-radius:10px;border:1px solid #dbe6ec;background:#fff;color:#102942;font-size:20px;cursor:pointer;}}
@media(max-width:480px){html,body{overflow-x:clip;}.container{padding-left:16px !important;padding-right:16px !important;}.hero-visual,.preview-card{max-width:100%;min-width:0;overflow:hidden;}.preview-header,.preview-score,.score-display{flex-wrap:wrap;justify-content:center;gap:14px;}.score-information{min-width:0;text-align:center;flex:1 1 100%;}.stats-grid,.stats-row{grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:10px !important;}.stat-item{min-width:0;padding:12px 8px !important;}.floating-badge{position:static !important;margin-top:12px;max-width:100%;}}
.la-auth-dialog{margin:auto;width:calc(100% - 24px);max-width:460px;max-height:92vh;max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;padding:0;border:1px solid #d7e2e8;border-radius:20px;background:#fff;color:#102942;box-shadow:0 24px 64px rgba(16,41,66,.26);}
.la-auth-dialog::backdrop{background:rgba(16,41,66,.58);backdrop-filter:blur(4px);}
.la-auth-shell{position:relative;padding:22px 22px 18px;}
.la-auth-close{position:absolute;top:12px;right:12px;width:36px;height:36px;border:0;border-radius:999px;background:#f1f5f9;color:#102942;font-size:22px;line-height:1;cursor:pointer;}
.la-auth-close:focus-visible,.la-auth-dialog button:focus-visible,.la-auth-dialog input:focus-visible,.la-auth-dialog select:focus-visible,.la-auth-dialog a:focus-visible{outline:2px solid #087f63;outline-offset:2px;}
.la-auth-head{text-align:center;margin-bottom:12px;}
.la-auth-logo{height:32px;width:auto;margin:0 auto 10px;display:block;}
.la-auth-head h2{margin:0;font-size:22px;font-weight:800;color:#102942;line-height:1.25;outline:none;}
.la-auth-sub{margin:5px 0 0;font-size:13.5px;color:#4f6477;line-height:1.45;}
.la-auth-alert{margin:0 0 12px;padding:10px 12px;border-radius:10px;font-size:13px;line-height:1.45;font-weight:600;}
.la-auth-alert-error{background:#fef3f2;color:#b42318;border:1px solid #fecdca;}
.la-auth-alert-success{background:#ecfdf3;color:#067647;border:1px solid #abefc6;}
.la-auth-alert-info{background:#eff8ff;color:#175cd3;border:1px solid #b2ddff;}
.la-auth-form{display:grid;gap:10px;}
.la-field{display:grid;gap:4px;text-align:left;}
.la-field label{font-size:13px;font-weight:700;color:#102942;}
.la-field input,.la-field select{width:100%;min-height:48px;padding:11px 13px;border:1.5px solid #cbd5e1;border-radius:12px;font-size:15px;color:#102942;background:#fff;box-sizing:border-box;font-family:inherit;transition:border-color .16s ease,box-shadow .16s ease;}
.la-field select{appearance:none;-webkit-appearance:none;padding-right:38px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23475569' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 13px center;background-size:16px 16px;}
.la-field input:focus,.la-field select:focus{border-color:#087f63;box-shadow:0 0 0 3px rgba(8,127,99,.14);outline:none;}
.la-field input.la-input-invalid,.la-field select.la-input-invalid{border-color:#d92d20;box-shadow:0 0 0 3px rgba(217,45,32,.1);}
.la-field-err{font-size:12px;color:#b42318;font-weight:600;line-height:1.35;}
.la-pwd-wrap{position:relative;display:flex;align-items:center;}
.la-pwd-wrap input{padding-right:98px;}
.la-pwd-toggle{position:absolute;right:5px;min-height:38px;min-width:56px;padding:4px 10px;border:0;border-radius:9px;background:#f1f5f9;color:#102942;font-size:12px;font-weight:700;cursor:pointer;transition:background .15s ease;}
.la-pwd-toggle:hover{background:#e2e8f0;}
.la-pwd-meter{display:grid;gap:4px;margin-top:2px;}
.la-pwd-bar{height:5px;border-radius:99px;background:#e2e8f0;overflow:hidden;}
.la-pwd-bar-fill{height:100%;width:0;transition:width .2s ease;}
.la-pwd-bar-fill[data-level="weak"]{background:#d92d20;}
.la-pwd-bar-fill[data-level="fair"]{background:#d4a028;}
.la-pwd-bar-fill[data-level="good"]{background:#10b981;}
.la-pwd-bar-fill[data-level="strong"]{background:#067647;}
.la-pwd-text{font-size:12px;color:#4f6477;}
.la-check-row{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.45;color:#334155;cursor:pointer;min-height:24px;}
.la-check-row input{margin-top:2px;min-width:18px;min-height:18px;accent-color:#087f63;}
.la-login-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.la-policy-box{padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:12.5px;line-height:1.5;color:#334155;}
.la-row-right{display:flex;justify-content:flex-end;margin-top:-4px;}
.la-auth-btn-primary,.la-auth-btn-outline,.la-auth-btn-google,.la-auth-btn-gold,.la-auth-btn-danger{width:100%;min-height:48px;padding:11px 16px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:9px;text-decoration:none;box-sizing:border-box;transition:transform .12s ease,filter .15s ease,border-color .15s ease;}
.la-auth-btn-primary{border:0;background:linear-gradient(135deg,#102942,#087f63);color:#fff;box-shadow:0 6px 16px rgba(8,127,99,.2);}
.la-auth-btn-primary:hover{filter:brightness(1.05);}
.la-auth-btn-primary:disabled{opacity:.65;cursor:not-allowed;}
.la-auth-btn-outline{border:1.5px solid #cbd5e1;background:#fff;color:#102942;}
.la-auth-btn-outline:hover{border-color:#087f63;background:#f8fafc;}
.la-auth-btn-google{border:1.5px solid #cbd5e1;background:#fff;color:#102942;box-shadow:0 1px 2px rgba(16,41,66,.06);}
.la-auth-btn-google:hover{border-color:#94a3b8;background:#f8fafc;}
.la-auth-btn-gold{border:1.5px solid #d4a028;background:#fff8e6;color:#7a5400;}
.la-auth-btn-danger{border:1.5px solid #fecdca;background:#fef3f2;color:#b42318;}
.la-standalone-box{margin:8px 0 0;padding:10px 12px;border-radius:12px;background:#f0fdf4;border:1px solid #bbf7d0;display:grid;gap:6px;text-align:center;font-size:12.5px;color:#14532d;}
.la-standalone-box a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border-radius:10px;background:#087f63;color:#fff;font-weight:700;text-decoration:none;}
.la-nav-user{position:relative;display:inline-flex;align-items:center;}
.la-nav-avatar-btn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:4px 12px 4px 5px;border-radius:999px;border:1.5px solid #cbd5e1;background:#fff;color:#102942;font-weight:700;font-size:13.5px;cursor:pointer;white-space:nowrap;}
.la-nav-avatar-btn:hover{border-color:#087f63;}
.la-nav-av-circle{width:34px;height:34px;border-radius:999px;object-fit:cover;background:#102942;color:#ffda8b;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;flex-shrink:0;}
.la-nav-menu{position:absolute;right:0;top:calc(100% + 8px);width:248px;background:#fff;border:1px solid #d7e2e8;border-radius:16px;padding:8px;box-shadow:0 16px 40px rgba(16,41,66,.18);z-index:999;display:grid;gap:2px;text-align:left;}
.la-nav-menu[hidden]{display:none !important;}
.la-nav-menu-head{padding:10px 12px;border-bottom:1px solid #e2e8f0;margin-bottom:4px;display:grid;gap:2px;}
.la-nav-menu-head strong{font-size:14px;color:#102942;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.la-nav-menu-head span{font-size:12px;color:#4f6477;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.la-nav-menu-item{display:flex;align-items:center;min-height:40px;padding:8px 12px;border-radius:10px;border:0;background:transparent;color:#102942;font-size:13.5px;font-weight:600;text-decoration:none;cursor:pointer;width:100%;text-align:left;font-family:inherit;}
.la-nav-menu-item:hover{background:#ecfdf5;color:#087f63;}
.la-nav-menu-item.danger{color:#b42318;}
.la-nav-menu-item.danger:hover{background:#fef3f2;}
.la-auth-divider{display:flex;align-items:center;gap:10px;margin:14px 0;color:#64748b;font-size:12.5px;}
.la-auth-divider::before,.la-auth-divider::after{content:'';flex:1;height:1px;background:#e2e8f0;}
.la-auth-foot{margin:14px 0 0;text-align:center;font-size:13px;color:#4f6477;line-height:1.5;}
.la-inline-link{background:none;border:0;padding:0;color:#087f63;font-weight:700;font-size:inherit;cursor:pointer;text-decoration:underline;}
.la-danger-link{color:#b42318;}
.la-auth-actions{display:grid;gap:9px;margin:14px 0;}
.la-verify-card{background:#f8fafc;border:1px solid #dbe6ec;border-radius:12px;padding:14px;font-size:13.5px;line-height:1.5;color:#334155;text-align:center;}
.la-verify-email{margin:0 0 6px;font-weight:800;color:#102942;word-break:break-word;}
.la-ob-grid{display:grid;gap:12px;}
.la-ob-card{display:grid;grid-template-columns:44px 1fr;gap:6px 12px;text-align:left;padding:14px;border:1.5px solid #d7e2e8;border-radius:16px;background:#fff;cursor:pointer;align-items:start;transition:border-color .15s ease,background .15s ease,box-shadow .15s ease;}
.la-ob-card:hover{border-color:#087f63;background:#f4fbf8;box-shadow:0 8px 20px -12px rgba(8,127,99,.25);}
.la-ob-card.is-preselected{border-color:#087f63;background:#effbf6;box-shadow:0 0 0 2px rgba(8,127,99,.15);}
.la-ob-card img{grid-row:1 / 5;width:42px;height:42px;object-fit:contain;margin-top:2px;}
.la-ob-title-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
.la-ob-card strong{font-size:16px;color:#102942;line-height:1.25;}
.la-ob-prem-tag{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff;font-size:10.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;}
.la-ob-card span.la-ob-desc{font-size:12.5px;color:#4f6477;line-height:1.4;}
.la-ob-tier-line{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}
.la-ob-tier-chip{display:inline-flex;align-items:center;padding:2px 8px;border-radius:8px;font-size:11px;font-weight:700;line-height:1.35;}
.la-ob-tier-free{background:#f1f5f9;color:#475569;border:1px solid #e2e8f0;}
.la-ob-tier-prem{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;}
.la-ob-foot-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;}
.la-ob-cta{font-size:12.5px !important;font-weight:800;color:#087f63 !important;}
.la-ob-qris-link{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:8px;border:1px solid #fcd34d;background:#fffbeb;color:#92400e;font-size:11px;font-weight:800;cursor:pointer;font-family:inherit;}
.la-ob-qris-link:hover{background:#fef3c7;}
.la-ob-upgrade-bar{margin-top:14px;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#0F2338,#065f46);color:#fff;display:grid;gap:8px;text-align:left;}
.la-ob-upgrade-bar strong{font-size:13.5px;line-height:1.3;color:#ffffff !important;}
.la-ob-upgrade-bar p{margin:0;font-size:12px;color:#e2f5ec !important;line-height:1.45;}
.la-ob-upgrade-btn{width:100%;min-height:42px;padding:8px 14px;border-radius:10px;border:0;background:#A3E635;color:#0F2338;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;}
.la-ob-upgrade-btn:hover{filter:brightness(1.04);}
.la-ob-detail{margin-top:14px;padding-top:14px;border-top:1px solid #e2e8f0;}
.la-ob-detail h3{margin:0 0 10px;font-size:15px;color:#102942;}
.la-grade-group{margin-bottom:10px;}
.la-grade-group strong{display:block;font-size:12.5px;color:#4f6477;margin-bottom:6px;}
.la-chip-grid{display:flex;flex-wrap:wrap;gap:8px;}
.la-chip-btn{min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#102942;font-size:13px;font-weight:700;cursor:pointer;}
.la-chip-btn:hover{border-color:#087f63;background:#effbf6;}
.la-profile-head{display:flex;align-items:center;gap:12px;margin-bottom:14px;}
.la-avatar{width:54px;height:54px;border-radius:999px;object-fit:cover;flex-shrink:0;}
.la-avatar-init{display:flex;align-items:center;justify-content:center;background:#102942;color:#ffda8b;font-weight:800;font-size:18px;}
.la-profile-meta{display:grid;gap:2px;min-width:0;}
.la-profile-meta strong{font-size:16px;color:#102942;overflow:hidden;text-overflow:ellipsis;}
.la-profile-meta span{font-size:12.5px;color:#4f6477;word-break:break-word;}
.la-badge{display:inline-flex;width:fit-content;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;margin-top:2px;}
.la-badge.ok{background:#ecfdf3;color:#067647;}
.la-badge.warn{background:#fffaeb;color:#b54708;}
.la-badge.neutral{background:#e2e8f0;color:#334155;}
.la-badge.owner{background:#fff4cc;color:#7a5400;border:1px solid #d4a028;}
.la-badge-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}
.la-owner-banner{margin:0 0 14px;padding:12px;border-radius:12px;background:#fffaf0;border:1px solid #d4a028;color:#5c3d00;font-size:13px;line-height:1.45;}
.la-owner-banner strong{display:block;font-size:13.5px;color:#3d2900;margin-bottom:2px;}
.la-auth-note{margin:8px 0 0;font-size:12px;line-height:1.45;color:#4f6477;text-align:center;}
.la-profile-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 14px;padding:12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;}
.la-profile-dl dt{font-size:11.5px;color:#64748b;font-weight:600;}
.la-profile-dl dd{margin:2px 0 0;font-size:13px;color:#102942;font-weight:700;}
.la-prof-sec{border-top:1px solid #e2e8f0;padding:10px 0;}
.la-prof-sec summary{cursor:pointer;font-size:13.5px;font-weight:700;color:#102942;padding:4px 0;}
.la-hint{margin:6px 0 10px;font-size:12.5px;line-height:1.45;color:#4f6477;}
.la-prof-foot{text-align:center;padding-top:12px;border-top:1px solid #e2e8f0;margin-top:6px;}
.la-cms-banner{background:#102942;color:#ffda8b;text-align:center;padding:8px 16px;font-size:13px;font-weight:700;line-height:1.4;}
.la-programs-sec{padding:64px 0;background:#f6f9fc;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;}
.la-programs-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-top:28px;}
.la-prog-card{background:#fff;border:1px solid #dbe6ec;border-radius:20px;padding:26px 22px;display:flex;flex-direction:column;gap:12px;box-shadow:0 8px 26px rgba(16,41,66,.05);text-align:left;}
.la-prog-card img{width:44px;height:44px;object-fit:contain;display:block;}
.la-prog-card h3{margin:0;font-size:20px;font-weight:800;color:#102942;}
.la-prog-card p{margin:0;font-size:14px;line-height:1.55;color:#4f6477;flex:1;}
.la-prog-card-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;}
.la-prog-btn-main{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 16px;border-radius:12px;background:#087f63;color:#fff;font-size:13.5px;font-weight:700;text-decoration:none;flex:1;}
.la-prog-btn-sub{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 14px;border-radius:12px;border:1px solid #cbd5e1;background:#fff;color:#102942;font-size:13px;font-weight:700;text-decoration:none;}
.la-steps-sec{padding:58px 0;background:#fff;}
.la-steps-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-top:26px;}
.la-step-card{padding:24px;border:1px solid #dbe6ec;border-radius:18px;background:#f8fafc;text-align:left;}
.la-step-num{display:inline-block;font-size:12px;font-weight:800;letter-spacing:.08em;color:#087f63;margin-bottom:8px;}
.la-step-card h3{margin:0 0 6px;font-size:18px;color:#102942;}
.la-step-card p{margin:0;font-size:14px;line-height:1.55;color:#4f6477;}
.footer-grid{grid-template-columns:1.6fr 1fr 1fr 1fr !important;gap:36px !important;}
.la-footer-btn{background:none;border:0;padding:0;color:inherit;font:inherit;text-align:left;cursor:pointer;display:block;margin-bottom:10px;opacity:.88;}
.la-footer-btn:hover{opacity:1;text-decoration:underline;}
@media(max-width:980px){.hero-grid{grid-template-columns:1fr !important;gap:36px !important;}.dashboard-preview{transform:none !important;padding:24px !important;max-width:520px;margin:0 auto;}.card-grid{grid-template-columns:1fr !important;gap:18px !important;}.footer-grid{grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:28px !important;}.la-programs-grid,.la-steps-grid{grid-template-columns:1fr;}}
@media(max-width:600px){.hero{padding:36px 0 44px !important;}.hero-content h1{font-size:clamp(28px,8vw,38px) !important;line-height:1.15 !important;}.hero-buttons{flex-direction:column !important;align-items:stretch !important;}.hero-buttons .btn{width:100% !important;justify-content:center !important;}.hero-benefits{flex-wrap:wrap !important;gap:10px !important;}.dashboard-preview{padding:18px !important;border-radius:20px !important;}.stats-grid{grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:12px !important;}.footer-grid{grid-template-columns:1fr !important;gap:24px !important;}.footer-bottom{flex-direction:column !important;gap:6px !important;text-align:center !important;}.la-prog-card-actions{flex-direction:column;}}
@media(max-width:420px){.la-auth-shell{padding:22px 16px 18px;}.la-profile-dl{grid-template-columns:1fr;}}
</style>`;

// Client-side shim mapping google.script.run, url, and history to Express RPC endpoints.
const GAS_CLIENT_SHIM = `<script type="module" src="/assets/js/firebase-client.js?v=20261230c"></script>
<script>
(function () {
  if (typeof window.google === 'undefined') window.google = {};
  if (!window.google.script) window.google.script = {};

  function getAuthToken() {
    if (window.LulusAjaFirebase && typeof window.LulusAjaFirebase.getIdToken === 'function') {
      return window.LulusAjaFirebase.getIdToken();
    }
    return Promise.resolve('');
  }

  function createRunner(successFn, failureFn, userObject) {
    return new Proxy({}, {
      get: function (_, prop) {
        if (prop === 'withSuccessHandler') {
          return function (fn) { return createRunner(fn, failureFn, userObject); };
        }
        if (prop === 'withFailureHandler') {
          return function (fn) { return createRunner(successFn, fn, userObject); };
        }
        if (prop === 'withUserObject') {
          return function (obj) { return createRunner(successFn, failureFn, obj); };
        }
        return function () {
          var args = Array.prototype.slice.call(arguments);
          getAuthToken().then(function (token) {
            var headers = {
              'Content-Type': 'application/json',
              'X-Requested-With': 'LulusAja-RPC'
            };
            if (token) headers['Authorization'] = 'Bearer ' + token;
            return fetch('/api/rpc/' + encodeURIComponent(String(prop)), {
              method: 'POST',
              headers: headers,
              body: JSON.stringify({ args: args })
            });
          })
          .then(function (res) {
            return res.json().catch(function () {
              return { ok: false, error: 'Respons server tidak valid (HTTP ' + res.status + ').' };
            }).then(function (payload) {
              if (res.ok && payload && payload.ok) {
                if (typeof successFn === 'function') successFn(payload.result, userObject);
              } else {
                var err = new Error((payload && payload.error) || 'Permintaan gagal.');
                err.status = res.status;
                if (typeof failureFn === 'function') failureFn(err, userObject);
              }
            });
          })
          .catch(function (err) {
            if (typeof failureFn === 'function') failureFn(err, userObject);
          });
        };
      }
    });
  }

  window.google.script.run = createRunner(null, null, undefined);

  window.google.script.url = {
    getLocation: function (cb) {
      var sp = new URLSearchParams(window.location.search);
      var parameter = {};
      var parameters = {};
      sp.forEach(function (v, k) {
        if (!(k in parameter)) parameter[k] = v;
        if (!parameters[k]) parameters[k] = [];
        parameters[k].push(v);
      });
      cb({
        parameter: parameter,
        parameters: parameters,
        hash: window.location.hash ? window.location.hash.slice(1) : ''
      });
    }
  };

  window.google.script.history = {
    replace: function (stateObject, params, hash) {
      var url = new URL(window.location.href);
      if (params && typeof params === 'object') {
        url.search = '';
        Object.keys(params).forEach(function (k) {
          var val = params[k];
          if (Array.isArray(val)) {
            val.forEach(function (item) { url.searchParams.append(k, item); });
          } else if (val !== undefined && val !== null) {
            url.searchParams.set(k, String(val));
          }
        });
      }
      if (typeof hash === 'string') {
        url.hash = hash ? (hash.startsWith('#') ? hash : '#' + hash) : '';
      }
      window.history.replaceState(stateObject || null, '', url.toString());
    }
  };
})();
</script>`;

const ALLOWED_RPC = new Set([
  'laPortal',
  'laLogin',
  'laExchange',
  'laLogout',
  'laWriteProbe',
  'getPublicConfig',
]);

const AUDITED_PORTAL_ACTIONS = new Set([
  'approveStatic',
  'ownerNote',
  'ownerOverview',
  'backupStore',
  'prepareStore',
  'group',
  'question',
  'pack',
]);

const OWNER_ONLY_PORTAL_ACTIONS = new Set([
  'approveStatic',
  'ownerNote',
  'ownerOverview',
  'backupStore',
  'prepareStore',
]);

const SENSITIVE_RPC = new Set(['laLogin', 'laExchange', 'laWriteProbe']);

function injectBeforeScripts(html, snippet) {
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => m + '\n' + snippet);
  }
  return snippet + '\n' + html;
}

function stripBaseTop(html) {
  return html.replace(/<base\s+target=["']?_top["']?\s*\/?>/gi, '');
}

function compactWhitespaceLines(html) {
  return html
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

const SITE_META_TITLE = 'LulusAja – Platform Belajar CPNS, PPPK, SD, SMP dan SMA';
const SITE_META_DESC =
  'LulusAja adalah platform belajar online Indonesia untuk persiapan CPNS, PPPK, serta latihan materi sekolah SD/MI, SMP/MTs, dan SMA/MA/SMK lengkap dengan pembahasan dan laporan PDF A4.';

function applyMetaTags(html, title, desc) {
  let out = html;
  const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const t = escAttr(title);
  const d = escAttr(desc);

  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`);
  } else if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `<title>${t}</title>\n</head>`);
  }

  const upsertMeta = (attr, key, val) => {
    const re = new RegExp(`<meta\\s+[^>]*${attr}=["']${key}["'][^>]*>`, 'i');
    const tag = `<meta ${attr}="${key}" content="${val}">`;
    if (re.test(out)) out = out.replace(re, tag);
    else if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, `${tag}\n</head>`);
  };

  upsertMeta('name', 'description', d);
  upsertMeta('property', 'og:title', t);
  upsertMeta('property', 'og:description', d);
  upsertMeta('name', 'twitter:title', t);
  upsertMeta('name', 'twitter:description', d);
  return out;
}

function enhanceGratisHtml(html) {
  let out = stripBaseTop(html);
  out = applyMetaTags(
    out,
    'Latihan Gratis – LulusAja (CPNS, PPPK, SD, SMP dan SMA)',
    'Coba latihan gratis tanpa akun untuk CPNS, PPPK, dan Sekolah di LulusAja lengkap dengan pembahasan, cetak hasil, dan unduh PDF A4.'
  );
  if (!out.includes('/assets/css/cat3-theme.css') && /<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, '<link rel="stylesheet" href="/assets/css/cat3-theme.css">\n</head>');
  }
  if (!out.includes('/assets/js/gratis-enhance.js') && /<\/body>/i.test(out)) {
    out = out.replace(
      /<\/body>/i,
      '<script defer src="/assets/js/cat-storage.js"></script>\n' +
        '<script defer src="/assets/js/cat-ui.js"></script>\n' +
        '<script defer src="/assets/js/gratis-enhance.js"></script>\n</body>'
    );
  }
  return out;
}

function enhanceIndexHtml(html) {
  let out = html;
  if (!/rel=["']icon["']/i.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, '<link rel="icon" type="image/svg+xml" href="/assets/logos/favicon.svg">\n</head>');
  }
  out = applyMetaTags(out, SITE_META_TITLE, SITE_META_DESC);
  out = out.replace(
    /<div class="brand-icon">[\s\S]*?<\/div>\s*<span>Lulus<span class="accent">Aja<\/span><\/span>/i,
    '<img class="brand-svg" src="/assets/logos/lulusaja-logo.svg" alt="LulusAja">'
  );
  // Phase 08.1: Structured Public Website Navbar with Program Belajar dropdown
  const publicNavMarkup =
    '<nav class="nav-menu" id="navMenu" aria-label="Navigasi Utama">' +
    '<a href="#beranda" target="_self">Beranda</a>' +
    '<div class="la-pub-dd" id="laPubProgDd">' +
    '<button type="button" class="la-pub-dd-btn" id="laPubProgBtn" aria-expanded="false" aria-haspopup="true">Program Belajar <span aria-hidden="true">▾</span></button>' +
    '<div class="la-pub-dd-menu" id="laPubProgMenu" role="menu" hidden>' +
    '<a href="/dashboard?program=cpns" role="menuitem"><strong>CPNS</strong><span>TWK, TIU, TKP &amp; Simulasi CAT</span></a>' +
    '<a href="/dashboard?program=pppk" role="menuitem"><strong>PPPK</strong><span>Teknis, Manajerial, Soskul &amp; Wawancara</span></a>' +
    '<a href="/sekolah" role="menuitem"><strong>Sekolah</strong><span>SD/MI, SMP/MTs, SMA/MA &amp; SMK</span></a>' +
    '</div></div>' +
    '<a href="/?preview=gratis&amp;program=cpns" target="_self">Latihan Gratis</a>' +
    '<a href="#paket" target="_self">Harga</a>' +
    '<a href="/akun?tab=bantuan" target="_self">Bantuan</a>' +
    '</nav>';
  out = out.replace(/<nav class="nav-menu" id="navMenu">[\s\S]*?<\/nav>/i, publicNavMarkup);
  const publicNavCss =
    '<style id="la-pub-nav-css">' +
    '.la-pub-dd{position:relative;display:inline-flex;align-items:center}' +
    '.la-pub-dd-btn{background:transparent;border:0;font:inherit;font-weight:600;color:inherit;cursor:pointer;padding:6px 4px;display:inline-flex;align-items:center;gap:4px;min-height:40px}' +
    '.la-pub-dd-btn:hover{color:#047857}' +
    '.la-pub-dd-menu{position:absolute;top:calc(100% + 8px);left:0;min-width:250px;background:#fff;border:1px solid #d7e2e8;border-radius:16px;padding:8px;box-shadow:0 12px 32px rgba(15,35,56,.12);z-index:60;display:grid;gap:4px}' +
    '.la-pub-dd-menu[hidden]{display:none!important}' +
    '.la-pub-dd-menu a{display:grid;gap:2px;padding:10px 12px;border-radius:12px;text-decoration:none;color:#0F2338}' +
    '.la-pub-dd-menu a:hover{background:#ecfdf5;color:#047857}' +
    '.la-pub-dd-menu a strong{font-size:14px;font-weight:800}' +
    '.la-pub-dd-menu a span{font-size:12px;color:#4f6477;font-weight:500}' +
    '@media (max-width:900px){.la-pub-dd{width:100%;flex-direction:column;align-items:flex-start}.la-pub-dd-menu{position:static;box-shadow:none;width:100%;margin-top:4px}}' +
    '</style>';
  if (!out.includes('id="la-pub-nav-css"') && /<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, publicNavCss + '\n</head>');
  }
  // Phase 03: Unified Multi-Program Hero
  out = out.replace(
    /<span class="status-dot"><\/span>\s*Platform Persiapan CPNS Indonesia/i,
    '<span class="status-dot"></span> Platform Belajar CPNS, PPPK &amp; Sekolah'
  );
  out = out.replace(
    /<h1>\s*Satu Langkah[\s\S]*?<\/h1>/i,
    '<h1>Satu Platform Belajar, <span class="gradient-text">Beragam Jalan Menuju Masa Depan.</span></h1>'
  );
  out = out.replace(
    /<p class="hero-description">[\s\S]*?<\/p>/i,
    '<p class="hero-description">Persiapkan seleksi CPNS, PPPK, dan tingkatkan prestasi sekolah SD, SMP, hingga SMA/SMK dengan latihan interaktif, pembahasan mudah dipahami, serta laporan evaluasi PDF.</p>'
  );
  out = out.replace(
    /<div class="hero-buttons">[\s\S]*?<\/div>/i,
    '<div class="hero-buttons"><a href="/?auth=register" target="_self" class="btn btn-primary btn-large">Mulai Belajar Gratis →</a><a href="#program" target="_self" class="btn btn-outline btn-large">Pilih Program Belajar</a></div>'
  );
  // Phase 03 + Phase 07.5.1: 3-Program Selector Cards where Coba Gratis opens each program directly
  const programAndStepsSection =
    `<section class="la-programs-sec" id="program"><div class="container"><div class="section-heading"><span class="eyebrow">TIGA JALUR BELAJAR</span><h2>Pilih Program yang <span class="accent">Sesuai Tujuanmu</span></h2><p>Setiap program memiliki ruang belajar, latihan, dan evaluasi yang terpisah agar kamu tetap fokus.</p></div><div class="la-programs-grid">` +
    `<article class="la-prog-card"><img src="/assets/logos/icon-cpns.svg" alt="Ikon CPNS"><h3>Persiapan CPNS</h3><p>Latihan TWK, TIU, TKP, simulasi CAT, dan pembahasan jelas sesuai acuan SKD resmi.</p><div class="la-prog-card-actions"><a class="la-prog-btn-main" href="/?preview=gratis&amp;program=cpns">Coba Gratis</a><a class="la-prog-btn-sub" href="/?auth=register&amp;program=cpns">Daftar CPNS</a></div></article>` +
    `<article class="la-prog-card"><img src="/assets/logos/icon-pppk.svg" alt="Ikon PPPK"><h3>Persiapan PPPK</h3><p>Pilih bidang Guru, Teknis, atau Kesehatan untuk melatih kompetensi teknis, manajerial, sosial kultural, dan wawancara.</p><div class="la-prog-card-actions"><a class="la-prog-btn-main" href="/?preview=gratis&amp;program=pppk">Coba Gratis</a><a class="la-prog-btn-sub" href="/pppk">Ruang PPPK</a></div></article>` +
    `<article class="la-prog-card"><img src="/assets/logos/icon-sekolah.svg" alt="Ikon Sekolah"><h3>Belajar untuk Sekolah</h3><p>Penguatan materi bertahap untuk jenjang SD/MI, SMP/MTs, SMA/MA, dan SMK sesuai kelasmu.</p><div class="la-prog-card-actions"><a class="la-prog-btn-main" href="/?preview=gratis&amp;program=school">Coba Gratis</a><a class="la-prog-btn-sub" href="/sekolah">Lihat Program</a></div></article>` +
    `</div></div></section>` +
    `<section class="la-steps-sec" id="cara-kerja"><div class="container"><div class="section-heading"><span class="eyebrow">CARA KERJA</span><h2>Tiga Langkah <span class="accent">Mulai Belajar</span></h2></div><div class="la-steps-grid">` +
    `<div class="la-step-card"><span class="la-step-num">01 — DAFTAR GRATIS</span><h3>Buat Akun Aman</h3><p>Daftar dengan email atau akun Google dan simpan seluruh progres belajarmu secara rapi.</p></div>` +
    `<div class="la-step-card"><span class="la-step-num">02 — PILIH PROGRAM</span><h3>Tentukan Tujuanmu</h3><p>Pilih jalur CPNS, PPPK, atau Sekolah agar dashboard dan latihan langsung sesuai kebutuhanmu.</p></div>` +
    `<div class="la-step-card"><span class="la-step-num">03 — MULAI BELAJAR</span><h3>Latihan &amp; Evaluasi</h3><p>Gunakan mode belajar, latihan, dan ujian beserta pembahasan serta antrean ulasan terjadwal.</p></div>` +
    `</div></div></section>`;
  out = out.replace(/<section class="exam-info">/i, programAndStepsSection + '\n<section class="exam-info">');

  const pricingReplacement = `<section class="section pricing-section" id="paket"><div class="container"><div class="section-heading"><span class="eyebrow">PRICING 2.0</span><h2>Pilih Paket <span class="accent">Belajarmu</span></h2><p>Mulai gratis dengan 10 soal unik lintas program atau aktifkan Premium sesuai program pilihanmu. Perpanjangan manual tanpa tagihan otomatis.</p></div><div class="la-pricing-grid"><article class="la-plan-free"><span class="la-plan-tag">GRATIS</span><h3>Gratis</h3><p class="la-plan-sub">Kenali alur belajar, skor, dan pembahasan sebelum meningkatkan akses.</p><div class="la-price-row"><span class="la-price-main">Rp0</span><span class="la-price-unit">/ tanpa batas waktu</span></div><ul class="la-check"><li>Maksimal 10 soal unik</li><li>Pembahasan soal &amp; penilaian otomatis</li><li>Progres belajar &amp; riwayat latihan dasar</li><li>Akses HP dan laptop</li></ul><div class="la-cta-wrap"><a href="/?preview=gratis&amp;program=cpns" class="la-cta-free">Coba Gratis Sekarang</a></div></article><article class="la-plan-prem"><span class="la-plan-tag">AKSES LENGKAP</span><h3>Premium</h3><p class="la-plan-sub">CPNS Rp50.000/bulan · PPPK Rp50.000/bulan · Sekolah Rp100.000/bulan. Tanpa debit otomatis.</p><div class="la-price-row"><span class="la-price-main">Rp50.000</span><span class="la-price-unit">/ bulan (CPNS &amp; PPPK)</span></div><p class="la-daily">Setara sekitar Rp1.667 per hari (30 hari) · Sekolah Rp100.000 / bulan (Rp3.333/hari)</p><ul class="la-check"><li>Seluruh bank soal sesuai program</li><li>Simulasi CAT lengkap &amp; pembahasan</li><li>Rotasi soal otomatis &amp; latihan adaptif</li><li>Buku kesalahan &amp; laporan PDF</li></ul><div class="la-cta-wrap"><button type="button" class="la-cta-prem" data-la-open-qris="cpns" style="width:100%;cursor:pointer">Aktifkan Premium CPNS</button></div></article></div><div class="la-prog-strip"><a class="la-prog-pill" href="/dashboard?program=cpns"><img src="/assets/logos/icon-cpns.svg" alt="CPNS">Program CPNS</a><a class="la-prog-pill" href="/dashboard?program=pppk"><img src="/assets/logos/icon-pppk.svg" alt="PPPK">Program PPPK</a><a class="la-prog-pill" href="/dashboard?program=school"><img src="/assets/logos/icon-sekolah.svg" alt="Sekolah">Program Sekolah</a></div><p class="pricing-note">Pembayaran langsung via QRIS DANA Bisnis (a.n. safrizal · NMID ID1026521503486) · Aktivasi 1 bulan kalender setelah konfirmasi manual pemilik · Tanpa debit otomatis.</p></div></section>`;
  out = out.replace(/<section[^>]*id=["']paket["'][\s\S]*?<\/section>/i, pricingReplacement);

  // Phase 03: Unified Footer with working policy modals and official government references
  const footerReplacement =
    `<footer class="footer"><div class="container"><div class="footer-grid">` +
    `<div class="footer-brand"><img class="footer-logo" src="/assets/logos/lulusaja-logo-dark.svg" alt="LulusAja"><p>Satu platform belajar independen Indonesia untuk persiapan CPNS, PPPK, dan penguatan materi sekolah SD, SMP, SMA/SMK.</p></div>` +
    `<div class="footer-links"><h4>Program Belajar</h4><a href="/dashboard?program=cpns">Program CPNS</a><a href="/dashboard?program=pppk">Program PPPK</a><a href="/dashboard?program=school">Program Sekolah</a><a href="/?preview=gratis">Latihan Gratis</a></div>` +
    `<div class="footer-links"><h4>Kebijakan &amp; Bantuan</h4><button type="button" class="la-footer-btn" data-la-policy="about">Tentang LulusAja</button><button type="button" class="la-footer-btn" data-la-policy="privacy">Kebijakan Privasi</button><button type="button" class="la-footer-btn" data-la-policy="terms">Syarat &amp; Ketentuan</button><button type="button" class="la-footer-btn" data-la-policy="refund">Pengembalian Dana</button><a data-la-wa-link href="https://wa.me/${MERCHANT.whatsapp}" target="_blank" rel="noopener noreferrer">Kontak WhatsApp</a></div>` +
    `<div class="footer-links"><h4>Referensi Resmi</h4><a href="https://www.bkn.go.id/" target="_blank" rel="noopener noreferrer">BKN</a><a href="https://sscasn.bkn.go.id/" target="_blank" rel="noopener noreferrer">SSCASN</a><a href="https://www.menpan.go.id/" target="_blank" rel="noopener noreferrer">Kementerian PANRB</a><a href="https://www.kemendikdasmen.go.id/" target="_blank" rel="noopener noreferrer">Kemendikdasmen</a></div>` +
    `</div><div class="footer-bottom"><p>© <span id="currentYear">2026</span> LulusAja. Hak cipta dilindungi.</p><p>Platform belajar independen — bukan situs resmi pemerintah.</p></div></div></footer>`;
  out = out.replace(/<footer class="footer">[\s\S]*?<\/footer>/i, footerReplacement);

  if (!out.includes('/assets/js/auth-ui.js') && /<\/head>/i.test(out)) {
    out = out.replace(
      /<\/head>/i,
      '<script type="module" src="/assets/js/firebase-client.js?v=20261230c"></script>\n<script defer src="/assets/js/qris-modal.js?v=20261230c"></script>\n<script defer src="/assets/js/auth-ui.js?v=20261230c"></script>\n<script defer src="/assets/js/site-ui.js?v=20261230c"></script>\n</head>'
    );
  }
  out = applyHomeRedesign(out, { merchantWhatsapp: MERCHANT.whatsapp });
  return out;
}

function repairAndCompactIndexHtml(rawHtml) {
  let html = compactWhitespaceLines(stripBaseTop(rawHtml));
  // Repair truncated Style.html (missing closing declaration and </style>) without modifying disk file.
  const openStyle = (html.match(/<style\b/gi) || []).length;
  const closeStyle = (html.match(/<\/style>/gi) || []).length;
  if (openStyle > closeStyle) {
    const marker = /(\.app-dialog\s*\{\s*position:\s*fixed;\s*inset:\s*0;\s*margin:\s*)/i;
    if (marker.test(html)) {
      html = html.replace(marker, '$1' + STYLE_TAIL_PATCH + '\n');
    } else {
      html = html.replace(/<\/head>/i, '}\n</style>\n</head>');
    }
  }
  return enhanceIndexHtml(html);
}

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return function check(key) {
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count++;
    if (hits.size > 5000) {
      for (const [k, v] of hits) {
        if (now >= v.resetAt) hits.delete(k);
      }
    }
    return entry.count <= max;
  };
}

function logAudit(event) {
  const entry = Object.assign({ ts: new Date().toISOString(), type: 'audit' }, event);
  console.log(JSON.stringify(entry));
}

function createApp(options = {}) {
  const env = options.env || process.env;
  const isProd = env.NODE_ENV === 'production';
  const gas = options.gas || createGasRuntime();
  const firebaseCfg =
    options.firebaseConfig !== undefined ? options.firebaseConfig : loadFirebaseAppletConfig();
  const cfgProjectId = firebaseCfg && firebaseCfg.projectId ? String(firebaseCfg.projectId).trim() : '';
  const cfgDatabaseId = firebaseCfg && firebaseCfg.firestoreDatabaseId ? String(firebaseCfg.firestoreDatabaseId).trim() : '(default)';
  const rawEnvProjectId = String(env.FIREBASE_PROJECT_ID || '').trim();
  const isValidProjectId = (v) => /^[a-z][a-z0-9-]{4,29}$/.test(v);
  const envProjectOk = rawEnvProjectId && isValidProjectId(rawEnvProjectId);
  const projectId = (options.projectId || (envProjectOk ? rawEnvProjectId : cfgProjectId) || rawEnvProjectId || '').trim();
  const rawEnvDbId = String(env.FIREBASE_DATABASE_ID || '').trim();
  const isValidDbId = (v) => v === '(default)' || /^[a-z][a-z0-9-]{3,62}$/.test(v);
  const envDbOk = rawEnvDbId && isValidDbId(rawEnvDbId);
  const databaseId = (options.databaseId || (envDbOk ? rawEnvDbId : cfgDatabaseId) || '(default)').trim();
  const rawEmulatorHost = String(env.FIRESTORE_EMULATOR_HOST || '').trim();
  const isValidEmulatorHost = (v) => /^(?:https?:\/\/)?[a-zA-Z0-9._-]+:\d{1,5}\/?$/.test(v);
  const emulatorHost = (options.emulatorHost || (isValidEmulatorHost(rawEmulatorHost) ? rawEmulatorHost : '') || '').trim();

  if (rawEnvProjectId && !envProjectOk && cfgProjectId) {
    console.warn('[config] Ignoring invalid FIREBASE_PROJECT_ID override; using firebase-applet-config.json.');
  }
  if (rawEnvDbId && !envDbOk && cfgDatabaseId) {
    console.warn('[config] Ignoring invalid FIREBASE_DATABASE_ID override; using firebase-applet-config.json.');
  }
  if (rawEmulatorHost && !isValidEmulatorHost(rawEmulatorHost)) {
    console.warn('[config] Ignoring invalid FIRESTORE_EMULATOR_HOST override; using Cloud Firestore REST.');
  }

  const authVerifier =
    options.authVerifier || (projectId ? createFirebaseAuthVerifier({ projectId }) : null);

  let repository = options.repository || null;
  if (!repository) {
    if (projectId) {
      repository = new FirestoreRestRepository({ projectId, databaseId, emulatorHost });
    } else if (isProd) {
      throw new Error(
        'Konfigurasi Firebase Firestore wajib tersedia pada mode produksi (FIREBASE_PROJECT_ID atau firebase-applet-config.json).'
      );
    } else if (env.NODE_ENV === 'test') {
      repository = new MemoryTestRepository();
    }
  }

  const defaultAppOrigins = [
    'https://lulusaja-appsscript.ai.studio',
    'https://lulusaja-appsscript-234337675308.asia-southeast1.run.app',
    'https://ais-dev-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app',
    'https://ais-pre-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app',
    'https://ais-mob-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app',
  ];
  const allowedOrigins = new Set([
    ...defaultAppOrigins,
    ...String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  ]);

  function isAllowedOrigin(req, origin) {
    if (!origin) return true;
    const cleanOrigin = String(origin).trim().replace(/\/+$/, '');
    if (allowedOrigins.has(cleanOrigin)) return true;
    const hostOrigin = `${req.protocol}://${req.get('host')}`.replace(/\/+$/, '');
    if (cleanOrigin === hostOrigin) return true;
    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    if (fwdProto && fwdHost && cleanOrigin === `${fwdProto}://${fwdHost}`.replace(/\/+$/, '')) {
      return true;
    }
    if (fwdHost && cleanOrigin === `https://${fwdHost}`.replace(/\/+$/, '')) {
      return true;
    }
    return false;
  }

  function toDateOrFallback(value, fallback = null) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value === 'string' || typeof value === 'number') {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return fallback;
  }

  const app = express();
  const runtimeDir = options.runtimeDir
    || (env.NODE_ENV === 'test'
      ? path.join(os.tmpdir(), `lulusaja-test-runtime-${process.pid}`)
      : path.join(__dirname, 'data', 'runtime'));
  const siteStatsStore = options.siteStatsStore || createSiteStatsStore({ runtimeDir });
  const pricingStore = options.pricingStore || createPricingStore({ runtimeDir });
  const ownerBindingStore = options.ownerBindingStore || createOwnerBindingStore({ runtimeDir });
  const presenceTracker = options.presenceTracker || createPresenceTracker({ ttlMs: 90000 });
  const visitLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: Number(options.visitRateLimitMax) || 30,
  });
  const heartbeatLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: Number(options.heartbeatRateLimitMax) || 60,
  });
  let lastPublicStatsSyncMs = 0;
  let lastPricingSyncMs = 0;

  async function syncPricingFromFirestore(force = false) {
    if (!repository || options.pricingStore) return;
    const now = Date.now();
    if (!force && now - lastPricingSyncMs < 60 * 1000) return;
    lastPricingSyncMs = now;
    try {
      const doc = await repository.get('appSettings', 'pricing_override');
      if (doc && doc.data && doc.data.value && typeof doc.data.value === 'object') {
        const remoteTs = Date.parse(doc.data.updatedAt || doc.updateTime || '') || 0;
        const localState = pricingStore.getState();
        const localTs = Date.parse(localState.updatedAt || '') || 0;
        if (remoteTs > localTs && doc.data.value.overrides) {
          pricingStore.saveOverrides(doc.data.value.overrides, {
            updatedBy: doc.data.value.updatedBy || 'firestore-sync',
          });
        }
      }
    } catch (_) {
      // Non-blocking fallback to local runtime pricing store.
    }
  }

  async function syncPublicSubscriberCountFromFirestore(force = false) {
    if (!repository || options.siteStatsStore) return;
    const now = Date.now();
    if (!force && now - lastPublicStatsSyncMs < 60 * 1000) return;
    lastPublicStatsSyncMs = now;
    try {
      const doc = await repository.get('appSettings', 'public_stats');
      if (doc && doc.data && doc.data.value && Number.isFinite(Number(doc.data.value.activeSubscribers))) {
        siteStatsStore.setActiveSubscribers(Number(doc.data.value.activeSubscribers));
      }
    } catch (_) {
      // Non-blocking fallback to local runtime site stats.
    }
  }

  const pppkStore = options.pppkStore || defaultPppkStore;
  const schoolStore = options.schoolStore || defaultSchoolStore;
  const resultsStore = options.resultsStore || defaultResultsStore;
  const workspaceService = options.workspaceService || createWorkspaceService({
    resultsStore,
    getCpnsBank: () => loadStructuredBank(gas, { includeExpansion: true }),
    pppkStore,
    schoolStore,
  });
  const analyticsService = options.analyticsService || createAnalyticsService({
    resultsStore,
    workspaceService,
    getCpnsBank: () => loadStructuredBank(gas, { includeExpansion: true }),
    pppkStore,
    schoolStore,
  });
  const indexCache = { html: null };

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers & restricted CORS (never wildcard '*' on authenticated endpoints)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const origin = req.headers.origin;
    if (origin) {
      if (isAllowedOrigin(req, origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    }
    next();
  });

  app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '1h' }));
  app.use(express.json({ limit: '512kb' }));

  const generalLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: Number(options.rpcRateLimitMax) || 120,
  });
  const authLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: Number(options.authRateLimitMax) || 20,
  });

  async function resolveRequestAuth(req, { required = false } = {}) {
    const token = extractBearerToken(req);
    if (!token) {
      if (required) {
        const err = new Error('Silakan masuk terlebih dahulu.');
        err.status = 401;
        err.code = 'MISSING_TOKEN';
        throw err;
      }
      return null;
    }
    if (!authVerifier) {
      const err = new Error('Layanan autentikasi belum dikonfigurasi.');
      err.status = 503;
      err.code = 'AUTH_NOT_CONFIGURED';
      throw err;
    }
    const verified = await authVerifier.verifyIdToken(token);
    const configuredOwnerEmail = getConfiguredOwnerEmail(env);
    const envOwnerUid = getConfiguredOwnerUid(env);

    // Sync immutable Firestore ownerBinding/primary only for verified owner email when env UID is unset.
    if (
      !envOwnerUid
      && !ownerBindingStore.getBinding()
      && repository
      && verified.emailVerified
      && verified.email === configuredOwnerEmail
    ) {
      try {
        const bDoc = await repository.get('ownerBinding', 'primary', { idToken: token });
        if (bDoc && bDoc.data && bDoc.data.uid && bDoc.data.email) {
          ownerBindingStore.bindOwner({
            uid: bDoc.data.uid,
            email: bDoc.data.email,
            source: 'firestore',
            boundAt: typeof bDoc.data.boundAt === 'string' ? bDoc.data.boundAt : null,
          });
        }
      } catch (_) {
        // Non-fatal: binding simply does not exist yet or cannot be read.
      }
    }

    let adminRecords = {};
    if (repository && verified.uid && verified.emailVerified) {
      try {
        const adminDoc = await repository.get('admins', verified.uid, { idToken: token });
        if (adminDoc && adminDoc.data) {
          adminRecords[verified.uid] = adminDoc.data;
        }
      } catch (_) {
        // Non-admins receive 403/404 when reading admins/{uid}; treat safely as non-admin.
      }
    }
    const activeBinding = ownerBindingStore.getBinding();
    const effectiveEnv = getEffectiveOwnerEnv(env, activeBinding);
    const roleInfo = resolveRole(verified, effectiveEnv, adminRecords);
    const ownerEligibility = isEligibleOwnerCandidate(verified, env, activeBinding);
    return {
      token,
      user: Object.assign({}, verified, roleInfo, {
        ownerClaimEligible: ownerEligibility.ownerClaimEligible,
        ownerVerificationNeeded: ownerEligibility.ownerVerificationNeeded,
        ownerBindingSource: ownerEligibility.bindingSource,
      }),
    };
  }

  async function recordFirestoreAudit(authCtx, action, targetId, outcome, meta = '') {
    if (!repository || !authCtx || !authCtx.user || !authCtx.user.isAdmin) return;
    try {
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      await repository.put(
        'auditLogs',
        logId,
        {
          actorUid: authCtx.user.uid,
          action: String(action || '').slice(0, 80),
          targetId: String(targetId || '').slice(0, 128),
          outcome: ['ok', 'denied', 'error'].includes(outcome) ? outcome : 'ok',
          meta: String(meta || '').slice(0, 500),
          createdAt: new Date(),
        },
        { idToken: authCtx.token, serverTimestampFields: ['createdAt'], exists: false }
      );
    } catch (_) {
      // Never block primary response if audit log write fails; JSON audit stdout always fires.
    }
  }

  function rejectCrossSiteMutation(req, res, next) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(req, origin)) {
      return res.status(403).json({ ok: false, error: 'Asal permintaan tidak diizinkan.' });
    }
    next();
  }

  app.get('/firebase-applet-config.json', (_req, res) => {
    if (!firebaseCfg) {
      return res.status(404).json({ ok: false, error: 'Konfigurasi Firebase belum tersedia.' });
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(firebaseCfg);
  });

  app.get('/api/config/public', async (_req, res) => {
    await syncPricingFromFirestore();
    const pState = pricingStore.getState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      config: getPublicConfig(pState.overrides, { updatedAt: pState.updatedAt }),
      auth: {
        firebaseEnabled: Boolean(firebaseCfg && projectId),
        legacyOauthEnabled: Boolean(gas.context.laOauth_()),
      },
    });
  });

  // Public real aggregate website visitor, online presence & active subscriber statistics (zero PII, zero fabricated numbers)
  app.get('/api/public/stats', async (_req, res) => {
    await syncPublicSubscriberCountFromFirestore();
    const stats = Object.assign({}, siteStatsStore.getStats(), {
      onlineCount: presenceTracker.getOnlineCount(),
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, stats });
  });

  app.post('/api/public/visit', rejectCrossSiteMutation, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!visitLimiter(clientIp + ':public-visit')) {
      const stats = Object.assign({}, siteStatsStore.getStats(), {
        onlineCount: presenceTracker.getOnlineCount(),
      });
      return res.json({ ok: true, counted: false, reason: 'rate_limited', stats });
    }
    const visitorId = String((req.body && req.body.visitorId) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const userAgent = req.headers['user-agent'] || '';
    const result = siteStatsStore.recordVisit({ ip: clientIp, userAgent, visitorId });
    const presence = presenceTracker.touch(visitorId, { userAgent });
    const stats = Object.assign({}, result.stats, { onlineCount: presence.onlineCount });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, counted: result.counted, reason: result.reason || null, stats });
  });

  app.post('/api/public/heartbeat', rejectCrossSiteMutation, (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!heartbeatLimiter(clientIp + ':public-heartbeat')) {
      const onlineCount = presenceTracker.getOnlineCount();
      return res.json({ ok: true, onlineCount, stats: Object.assign({}, siteStatsStore.getStats(), { onlineCount }) });
    }
    const visitorId = String((req.body && req.body.visitorId) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const userAgent = req.headers['user-agent'] || '';
    const presence = presenceTracker.touch(visitorId, { userAgent });
    const stats = Object.assign({}, siteStatsStore.getStats(), { onlineCount: presence.onlineCount });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, active: presence.active, onlineCount: presence.onlineCount, stats });
  });

  app.post('/api/public/leave', rejectCrossSiteMutation, (req, res) => {
    let rawId = '';
    if (req.body && typeof req.body === 'object' && req.body.visitorId) {
      rawId = req.body.visitorId;
    } else if (typeof req.body === 'string') {
      try { rawId = (JSON.parse(req.body) || {}).visitorId || ''; } catch (_) {}
    }
    const visitorId = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const onlineCount = presenceTracker.leave(visitorId);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, onlineCount });
  });

  app.post('/api/auth/session', rejectCrossSiteMutation, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!authLimiter(clientIp + ':auth-session')) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan login. Coba lagi nanti.' });
    }
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const ownerSub = buildOwnerSubscription(authCtx.user);
      let isPremium = Boolean(ownerSub);
      let subscription = ownerSub || { plan: 'Gratis', status: 'Aktif', label: 'Gratis — Aktif', isOwnerPremium: false, paymentRequired: false, expiresAt: null };
      let profileRecoveryNeeded = false;
      if (repository) {
        try {
          const existing = await repository.get('users', authCtx.user.uid, { idToken: authCtx.token });
          if (existing && existing.data) {
            // Update lastLoginAt safely as real Firestore timestamp without altering role, program, or createdAt type.
            const createdAtDate = toDateOrFallback(existing.data.createdAt, null);
            const sessionUserDoc = {
              ...existing.data,
              ...(createdAtDate ? { createdAt: createdAtDate } : {}),
              lastLoginAt: new Date(),
              updatedAt: new Date(),
            };
            if (!createdAtDate) delete sessionUserDoc.createdAt;
            await repository.put(
              'users',
              authCtx.user.uid,
              sessionUserDoc,
              {
                idToken: authCtx.token,
                serverTimestampFields: createdAtDate
                  ? ['lastLoginAt', 'updatedAt']
                  : ['createdAt', 'lastLoginAt', 'updatedAt'],
              }
            ).catch(() => {});
          } else {
            profileRecoveryNeeded = true;
          }
        } catch (_) {
          profileRecoveryNeeded = true;
        }
        if (!ownerSub) {
          try {
            const ent = await repository.get('entitlements', authCtx.user.uid, { idToken: authCtx.token });
            if (ent && ent.data) {
              const active = !ent.data.expiresAt || Number(ent.data.expiresAt) > Date.now();
              isPremium = active && (ent.data.plan === 'Premium' || ent.data.plan === 'Max');
              subscription = {
                plan: ent.data.plan || 'Gratis',
                status: active ? 'Aktif' : 'Kedaluwarsa',
                label: `${ent.data.plan || 'Gratis'} — ${active ? 'Aktif' : 'Kedaluwarsa'}`,
                isOwnerPremium: false,
                paymentRequired: !isPremium,
                expiresAt: ent.data.expiresAt ? new Date(ent.data.expiresAt).toISOString() : null,
              };
            }
          } catch (_) {
            // Default to Gratis when no entitlement document exists.
          }
        }
      }
      logAudit({
        event: 'auth_session',
        uid: authCtx.user.uid,
        role: authCtx.user.role,
        isOwnerPremium: Boolean(ownerSub),
        ok: true,
      });
      res.json({
        ok: true,
        authenticated: true,
        isPremium,
        isOwnerPremium: Boolean(ownerSub),
        ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
        ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
        subscription,
        profileRecoveryNeeded,
        user: {
          uid: authCtx.user.uid,
          email: authCtx.user.email,
          emailVerified: Boolean(authCtx.user.emailVerified),
          name: authCtx.user.name,
          picture: authCtx.user.picture,
          role: authCtx.user.role,
          isOwner: authCtx.user.isOwner,
          isAdmin: authCtx.user.isAdmin,
          isPremium,
          isOwnerPremium: Boolean(ownerSub),
          ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
          ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
          subscriptionLabel: subscription.label,
        },
      });
    } catch (err) {
      const status = err && err.status ? err.status : 401;
      res.status(status).json({
        ok: false,
        code: (err && err.code) || 'INVALID_SESSION',
        error: (err && err.message) || 'Sesi tidak valid.',
      });
    }
  });

  app.get('/api/auth/session', async (req, res) => {
    try {
      const authCtx = await resolveRequestAuth(req, { required: false });
      if (!authCtx) return res.json({ ok: true, authenticated: false, user: null });
      const ownerSub = buildOwnerSubscription(authCtx.user);
      res.json({
        ok: true,
        authenticated: true,
        isOwnerPremium: Boolean(ownerSub),
        ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
        ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
        user: {
          uid: authCtx.user.uid,
          email: authCtx.user.email,
          emailVerified: Boolean(authCtx.user.emailVerified),
          role: authCtx.user.role,
          isOwner: authCtx.user.isOwner,
          isAdmin: authCtx.user.isAdmin,
          isOwnerPremium: Boolean(ownerSub),
          ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
          ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
          subscriptionLabel: ownerSub ? ownerSub.label : '',
        },
      });
    } catch (err) {
      res.status(err.status || 401).json({
        ok: false,
        authenticated: false,
        code: (err && err.code) || 'INVALID_SESSION',
        error: err.message,
      });
    }
  });

  app.post('/api/auth/logout', rejectCrossSiteMutation, (_req, res) => {
    logAudit({ event: 'auth_logout', ok: true });
    res.json({ ok: true });
  });

  // Phase 01: Profile, Onboarding Program Preferences, Deletion Request & Super Admin Status
  app.get('/api/profile', async (req, res) => {
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const ownerSub = buildOwnerSubscription(authCtx.user);
      let profile = null;
      let hadStoredProfile = false;
      let isPremium = Boolean(ownerSub);
      let subscription = ownerSub || {
        plan: 'Gratis',
        status: 'Aktif',
        label: 'Gratis — Aktif',
        isOwnerPremium: false,
        paymentRequired: false,
        expiresAt: null,
      };
      if (repository) {
        try {
          const doc = await repository.get('users', authCtx.user.uid, { idToken: authCtx.token });
          if (doc && doc.data) {
            profile = doc.data;
            hadStoredProfile = true;
          }
        } catch (_) {
          profile = null;
        }
        if (!ownerSub) {
          try {
            const ent = await repository.get('entitlements', authCtx.user.uid, { idToken: authCtx.token });
            if (ent && ent.data) {
              const active = !ent.data.expiresAt || Number(ent.data.expiresAt) > Date.now();
              isPremium = active && (ent.data.plan === 'Premium' || ent.data.plan === 'Max');
              subscription = {
                plan: ent.data.plan || 'Gratis',
                status: active ? 'Aktif' : 'Kedaluwarsa',
                label: `${ent.data.plan || 'Gratis'} — ${active ? 'Aktif' : 'Kedaluwarsa'}`,
                isOwnerPremium: false,
                paymentRequired: !isPremium,
                expiresAt: ent.data.expiresAt ? new Date(ent.data.expiresAt).toISOString() : null,
              };
            }
          } catch (_) {
            // Default to Gratis when no entitlement document exists.
          }
        }
      }
      if (!profile) {
        profile = {
          uid: authCtx.user.uid,
          email: authCtx.user.email,
          displayName: authCtx.user.name || 'Peserta LulusAja',
          photoURL: authCtx.user.picture || '',
          program: '',
          programCode: '',
          role: authCtx.user.role,
        };
      }
      res.json({
        ok: true,
        profile,
        subscription,
        isPremium,
        isOwnerPremium: Boolean(ownerSub),
        ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
        ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
        profileRecoveryNeeded: Boolean(repository && !hadStoredProfile),
        user: {
          uid: authCtx.user.uid,
          email: authCtx.user.email,
          emailVerified: Boolean(authCtx.user.emailVerified),
          name: profile.displayName || authCtx.user.name,
          role: authCtx.user.role,
          isOwner: authCtx.user.isOwner,
          isAdmin: authCtx.user.isAdmin,
          isPremium,
          isOwnerPremium: Boolean(ownerSub),
          ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
          ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
          subscriptionLabel: subscription.label,
        },
      });
    } catch (err) {
      res.status(err.status || 401).json({ ok: false, error: err.message || 'Sesi tidak valid.' });
    }
  });

  app.post('/api/profile', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const check = validateDisplayName(req.body && req.body.displayName);
      if (!check.valid) return res.status(400).json({ ok: false, error: check.error });

      const existing = await repository.get('users', authCtx.user.uid, { idToken: authCtx.token });
      const base = (existing && existing.data) || {
        uid: authCtx.user.uid,
        email: authCtx.user.email,
        photoURL: authCtx.user.picture || '',
        program: '',
        programCode: '',
        role: 'participant',
        schemaVersion: SCHEMA_VERSION,
        createdAt: new Date(),
      };
      // Preserve real Firestore timestamp types on createdAt and lastLoginAt.
      const createdAtDate = existing ? toDateOrFallback(base.createdAt, null) : new Date();
      const lastLoginDate = existing ? toDateOrFallback(base.lastLoginAt, null) : null;
      const safeDoc = {
        ...base,
        uid: authCtx.user.uid,
        email: authCtx.user.email,
        role: base.role === 'super_admin' || base.role === 'admin' ? base.role : 'participant',
        displayName: check.value,
        updatedAt: new Date(),
      };
      if (createdAtDate) safeDoc.createdAt = createdAtDate;
      else delete safeDoc.createdAt;
      if (lastLoginDate) safeDoc.lastLoginAt = lastLoginDate;
      else delete safeDoc.lastLoginAt;
      delete safeDoc.isOwner;
      delete safeDoc.isAdmin;
      delete safeDoc.isPremium;
      delete safeDoc.isOwnerPremium;
      delete safeDoc.subscription;
      await repository.put('users', authCtx.user.uid, safeDoc, {
        idToken: authCtx.token,
        serverTimestampFields: existing && createdAtDate ? ['updatedAt'] : ['createdAt', 'updatedAt'],
      });
      res.json({ ok: true, displayName: check.value });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memperbarui profil.' });
    }
  });

  app.post('/api/profile/program', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const check = validateProgramChoice(req.body && req.body.program, req.body && req.body.programCode);
      if (!check.valid) return res.status(400).json({ ok: false, error: check.error });

      const existing = await repository.get('users', authCtx.user.uid, { idToken: authCtx.token });
      const base = (existing && existing.data) || {
        uid: authCtx.user.uid,
        email: authCtx.user.email,
        displayName: authCtx.user.name || 'Peserta LulusAja',
        photoURL: authCtx.user.picture || '',
        role: 'participant',
        schemaVersion: SCHEMA_VERSION,
        createdAt: new Date(),
      };
      const createdAtDate = existing ? toDateOrFallback(base.createdAt, null) : new Date();
      const lastLoginDate = existing ? toDateOrFallback(base.lastLoginAt, null) : null;
      const progDoc = {
        ...base,
        uid: authCtx.user.uid,
        email: authCtx.user.email,
        program: check.program,
        programCode: check.programCode,
        updatedAt: new Date(),
      };
      if (createdAtDate) progDoc.createdAt = createdAtDate;
      else delete progDoc.createdAt;
      if (lastLoginDate) progDoc.lastLoginAt = lastLoginDate;
      else delete progDoc.lastLoginAt;
      await repository.put(
        'users',
        authCtx.user.uid,
        progDoc,
        {
          idToken: authCtx.token,
          serverTimestampFields: existing && createdAtDate ? ['updatedAt'] : ['createdAt', 'updatedAt'],
        }
      );
      logAudit({ event: 'program_selected', uid: authCtx.user.uid, program: check.program, ok: true });
      res.json({ ok: true, program: check.program, programCode: check.programCode });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menyimpan pilihan program.' });
    }
  });

  app.post('/api/profile/delete-request', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      if (!authCtx.user.emailVerified) {
        return res.status(403).json({ ok: false, error: 'Verifikasi email Anda terlebih dahulu.' });
      }
      if (!isRecentAuth(authCtx.user.authTime, undefined, 900)) {
        return res.status(401).json({
          ok: false,
          code: 'RECENT_AUTH_REQUIRED',
          error: 'Demi keamanan, silakan masuk ulang sebelum mengajukan penghapusan akun.',
        });
      }
      const reason = String((req.body && req.body.reason) || '').replace(/[<>]/g, '').slice(0, 500);
      await repository.put(
        'accountDeletionRequests',
        authCtx.user.uid,
        {
          ownerId: authCtx.user.uid,
          email: authCtx.user.email,
          status: 'pending',
          reason,
          requestedAt: new Date(),
        },
        { idToken: authCtx.token, serverTimestampFields: ['requestedAt'] }
      );
      logAudit({ event: 'account_deletion_requested', uid: authCtx.user.uid, ok: true });
      res.json({ ok: true, status: 'pending' });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal mengajukan penghapusan akun.' });
    }
  });

  // One-time verified owner binding: enables Super Admin & Premium Pemilik without manual env editing
  // while keeping resolveRole() strictly fail-closed until claimed (or overridden by LULUSAJA_OWNER_UID).
  app.post('/api/admin/claim-owner', rejectCrossSiteMutation, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!authLimiter(clientIp + ':claim-owner')) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan. Coba lagi sebentar.' });
    }
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const user = authCtx.user;
      const configuredOwnerEmail = getConfiguredOwnerEmail(env);
      const envOwnerUid = getConfiguredOwnerUid(env);

      if (envOwnerUid) {
        if (user.isOwner) {
          const ownerSub = buildOwnerSubscription(user);
          return res.json({
            ok: true,
            alreadyBound: true,
            source: 'env',
            role: 'super_admin',
            isOwner: true,
            isAdmin: true,
            isOwnerPremium: true,
            subscriptionLabel: ownerSub.label,
          });
        }
        return res.status(403).json({
          ok: false,
          code: 'OWNER_ENV_LOCKED',
          error: 'Otorisasi pemilik dikunci oleh konfigurasi server.',
        });
      }

      if (!user.email || user.email.toLowerCase() !== configuredOwnerEmail) {
        logAudit({ event: 'owner_claim_denied_email', ok: false });
        return res.status(403).json({
          ok: false,
          code: 'OWNER_EMAIL_MISMATCH',
          error: 'Aktivasi pemilik hanya tersedia untuk email pemilik LulusAja.',
        });
      }

      if (!user.emailVerified) {
        logAudit({ event: 'owner_claim_denied_unverified', ok: false });
        return res.status(403).json({
          ok: false,
          code: 'OWNER_EMAIL_UNVERIFIED',
          ownerVerificationNeeded: true,
          error: 'Verifikasi email terlebih dahulu atau masuk menggunakan Google agar email terverifikasi otomatis.',
        });
      }

      // Check Firestore binding first if local store is empty (multi-instance consistency).
      if (repository && !ownerBindingStore.getBinding()) {
        try {
          const bDoc = await repository.get('ownerBinding', 'primary', { idToken: authCtx.token });
          if (bDoc && bDoc.data && bDoc.data.uid && bDoc.data.email) {
            ownerBindingStore.bindOwner({
              uid: bDoc.data.uid,
              email: bDoc.data.email,
              source: 'firestore',
              boundAt: typeof bDoc.data.boundAt === 'string' ? bDoc.data.boundAt : null,
            });
          }
        } catch (_) {}
      }

      const bound = ownerBindingStore.bindOwner({
        uid: user.uid,
        email: user.email,
        source: 'claim',
      });
      if (!bound.ok) {
        return res.status(bound.status || 409).json({
          ok: false,
          code: bound.code || 'OWNER_BIND_FAILED',
          error: bound.error,
        });
      }

      if (repository && !bound.alreadyBound) {
        try {
          await repository.put(
            'ownerBinding',
            'primary',
            {
              uid: user.uid,
              email: configuredOwnerEmail,
              role: 'super_admin',
              active: true,
              boundAt: new Date(),
            },
            { idToken: authCtx.token, serverTimestampFields: ['boundAt'], exists: false }
          );
        } catch (_) {
          // Local atomic binding already succeeded; Firestore sync is best-effort for persistence.
        }
      }

      const promotedUser = Object.assign({}, user, { role: 'super_admin', isOwner: true, isAdmin: true });
      const ownerSub = buildOwnerSubscription(promotedUser);
      logAudit({ event: 'owner_claim_success', alreadyBound: bound.alreadyBound, ok: true });
      res.json({
        ok: true,
        alreadyBound: bound.alreadyBound,
        source: 'claim',
        role: 'super_admin',
        isOwner: true,
        isAdmin: true,
        isOwnerPremium: true,
        subscriptionLabel: ownerSub.label,
      });
    } catch (err) {
      res.status(err.status || 401).json({ ok: false, error: err.message || 'Sesi tidak valid.' });
    }
  });

  app.get('/api/admin/status', async (req, res) => {
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      if (!authCtx.user.isAdmin && !authCtx.user.isOwner) {
        logAudit({ event: 'admin_status_denied', uid: authCtx.user.uid, ok: false });
        return res.status(403).json({
          ok: false,
          code: authCtx.user.ownerClaimEligible
            ? 'OWNER_CLAIM_REQUIRED'
            : (authCtx.user.ownerVerificationNeeded ? 'OWNER_EMAIL_UNVERIFIED' : 'ADMIN_FORBIDDEN'),
          ownerClaimEligible: Boolean(authCtx.user.ownerClaimEligible),
          ownerVerificationNeeded: Boolean(authCtx.user.ownerVerificationNeeded),
          error: authCtx.user.ownerClaimEligible
            ? 'Email pemilik terverifikasi. Klik Aktifkan Mode Admin & Pemilik untuk membuka semua pengaturan.'
            : (authCtx.user.ownerVerificationNeeded
              ? 'Verifikasi email pemilik atau masuk dengan Google untuk mengaktifkan Mode Admin & Premium Pemilik.'
              : 'Akses khusus administrator.'),
        });
      }
      const envConfigured = Boolean(getConfiguredOwnerUid(env));
      const binding = ownerBindingStore.getBinding();
      res.json({
        ok: true,
        role: authCtx.user.role,
        isOwner: authCtx.user.isOwner,
        isAdmin: authCtx.user.isAdmin,
        isOwnerPremium: Boolean(buildOwnerSubscription(authCtx.user)),
        ownerUidConfigured: envConfigured,
        ownerBindingSource: envConfigured ? 'env' : (binding ? 'claim' : 'none'),
        ownerEmailConfigured: getConfiguredOwnerEmail(env),
        modes: ['admin', 'participant'],
        mfaStatus: 'requires-upgrade-for-admin-sdk-enforcement',
        stage: gas.getStage(),
      });
    } catch (err) {
      res.status(err.status || 401).json({ ok: false, error: err.message || 'Sesi tidak valid.' });
    }
  });

  // Helper: Require verified Admin/Owner for Phase 02 & 05 management APIs
  async function requireAdmin(req, res) {
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      if (!authCtx.user.isAdmin && !authCtx.user.isOwner) {
        logAudit({ event: 'admin_api_denied', path: req.path, uid: authCtx.user.uid, ok: false });
        res.status(403).json({ ok: false, error: 'Akses khusus administrator.' });
        return null;
      }
      return authCtx;
    } catch (err) {
      res.status(err.status || 401).json({ ok: false, error: err.message || 'Sesi tidak valid.' });
      return null;
    }
  }

  // Phase 03: Public sanitized CMS content (with safe defaults)
  app.get('/api/cms/public', async (_req, res) => {
    let content = Object.assign({}, CMS_DEFAULT);
    if (repository) {
      try {
        const doc = await repository.get('cmsContent', 'site');
        if (doc && doc.data) content = sanitizeCmsPayload(doc.data);
      } catch (_) {}
    }
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json({ ok: true, content });
  });

  // Phase 02: Super Admin Metrics (real aggregations, zero fabricated data)
  app.get('/api/admin/metrics', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const embedded = getEmbeddedBank(gas);
    let users = [];
    let orders = [];
    let entitlements = [];
    let attempts = [];
    let customPublished = 0;

    if (repository) {
      const [uRes, oRes, eRes, qRes] = await Promise.all([
        repository.list('users', { idToken: authCtx.token, pageSize: 200 }).catch(() => ({ docs: [] })),
        repository.list('paymentOrders', { idToken: authCtx.token, pageSize: 200 }).catch(() => ({ docs: [] })),
        repository.list('entitlements', { idToken: authCtx.token, pageSize: 200 }).catch(() => ({ docs: [] })),
        repository.list('questionItems', { idToken: authCtx.token, pageSize: 200 }).catch(() => ({ docs: [] })),
      ]);
      users = uRes.docs.map((d) => d.data);
      orders = oRes.docs.map((d) => d.data);
      entitlements = eRes.docs.map((d) => d.data);
      customPublished = qRes.docs.filter((d) => d.data && d.data.status === 'published').length;
    }

    const activeSubscribers = countActiveSubscribersFromEntitlements(entitlements);
    const siteStats = siteStatsStore.setActiveSubscribers(activeSubscribers);
    if (repository && authCtx.token) {
      repository.put(
        'appSettings',
        'public_stats',
        { key: 'public_stats', value: { activeSubscribers }, updatedAt: new Date() },
        { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
      ).catch(() => {});
    }

    const metrics = aggregateDashboardMetrics({
      users,
      orders,
      entitlements,
      questionsCount: embedded.length + customPublished,
      attempts,
      range: String(req.query.range || '30d'),
      from: String(req.query.from || ''),
      to: String(req.query.to || ''),
    });
    res.json({ ok: true, metrics, siteStats });
  });

  // Super Admin Dynamic Pricing Control (integer IDR 0..10000000; 0 = Gratis sementara)
  app.get('/api/admin/pricing', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    await syncPricingFromFirestore(true);
    const state = pricingStore.getState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      overrides: state.overrides,
      isCustomized: state.isCustomized,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
      defaults: {
        cpns: PROGRAM_PRICING.cpns.price,
        pppk: PROGRAM_PRICING.pppk.price,
        school: PROGRAM_PRICING.school.price,
      },
      programPricing: buildProgramPricing(state.overrides),
    });
  });

  app.post('/api/admin/pricing', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    let nextState;
    if (body.reset === true) {
      nextState = pricingStore.reset({ updatedBy: authCtx.user.uid });
      logAudit({ event: 'admin_pricing_reset', uid: authCtx.user.uid, ok: true });
      await recordFirestoreAudit(authCtx, 'pricing_reset', 'pricing_override', 'ok', 'reset_to_defaults');
    } else {
      const check = validatePricingOverrideInput(body.prices || body.overrides || body);
      if (!check.ok) {
        return res.status(400).json({ ok: false, error: check.error });
      }
      const merged = Object.assign({}, pricingStore.getOverrides(), check.overrides);
      nextState = pricingStore.saveOverrides(merged, { updatedBy: authCtx.user.uid });
      logAudit({ event: 'admin_pricing_update', uid: authCtx.user.uid, ok: true, overrides: nextState.overrides });
      await recordFirestoreAudit(authCtx, 'pricing_update', 'pricing_override', 'ok', JSON.stringify(nextState.overrides).slice(0, 400));
    }

    if (repository && authCtx.token) {
      repository.put(
        'appSettings',
        'pricing_override',
        {
          key: 'pricing_override',
          value: {
            overrides: nextState.overrides,
            updatedBy: nextState.updatedBy || authCtx.user.uid,
          },
          updatedAt: new Date(),
        },
        { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
      ).catch(() => {});
    }

    res.json({
      ok: true,
      overrides: nextState.overrides,
      isCustomized: nextState.isCustomized,
      updatedAt: nextState.updatedAt,
      updatedBy: nextState.updatedBy,
      defaults: {
        cpns: PROGRAM_PRICING.cpns.price,
        pppk: PROGRAM_PRICING.pppk.price,
        school: PROGRAM_PRICING.school.price,
      },
      programPricing: buildProgramPricing(nextState.overrides),
    });
  });

  // Phase 02: User Management
  app.get('/api/admin/users', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.json({ ok: true, users: [] });
    try {
      const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 50, 1), 100);
      const list = await repository.list('users', { idToken: authCtx.token, pageSize });
      res.json({ ok: true, users: list.docs.map((d) => Object.assign({ uid: d.id }, d.data)) });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memuat pengguna.' });
    }
  });

  app.post('/api/admin/users/:uid/status', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    const targetUid = String(req.params.uid || '');
    if (!isValidDocId(targetUid)) return res.status(400).json({ ok: false, error: 'UID tidak valid.' });
    const suspended = Boolean(req.body && req.body.suspended);
    try {
      await repository.put(
        'appSettings',
        `user_status_${targetUid}`.slice(0, 128),
        {
          key: `user_status_${targetUid}`.slice(0, 128),
          value: { uid: targetUid, suspended, updatedBy: authCtx.user.uid },
          updatedAt: new Date(),
        },
        { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
      );
      await recordFirestoreAudit(authCtx, 'user_status_update', targetUid, 'ok', `suspended:${suspended}`);
      res.json({ ok: true, uid: targetUid, suspended });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memperbarui status.' });
    }
  });

  // Phase 02: QRIS Payment Orders, Atomic Approval & Formula-Safe CSV Export
  app.get('/api/admin/orders', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.json({ ok: true, orders: [] });
    try {
      const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 100, 1), 200);
      const list = await repository.list('paymentOrders', { idToken: authCtx.token, pageSize });
      res.json({ ok: true, orders: list.docs.map((d) => Object.assign({ id: d.id }, d.data)) });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memuat pesanan.' });
    }
  });

  app.get('/api/admin/orders/export', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    let orders = [];
    if (repository) {
      const list = await repository.list('paymentOrders', { idToken: authCtx.token, pageSize: 200 }).catch(() => ({ docs: [] }));
      orders = list.docs.map((d) => Object.assign({ id: d.id }, d.data));
    }
    const csv = buildOrdersCsv(orders);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lulusaja-orders.csv"');
    res.send(csv);
  });

  app.post('/api/admin/orders/:orderId/approve', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    const orderId = String(req.params.orderId || '');
    const reference = sanitizeText(req.body && req.body.reference, 64);
    if (!isValidDocId(orderId) || reference.length < 3) {
      return res.status(400).json({ ok: false, error: 'Order ID dan nomor referensi mutasi wajib valid.' });
    }
    const refKey = `ref_${reference.toUpperCase().replace(/[^A-Z0-9_-]/g, '_')}`.slice(0, 128);
    try {
      const outcome = await repository.runTransaction(
        async (tx) => {
          const orderDoc = await tx.get('paymentOrders', orderId);
          if (!orderDoc || !orderDoc.data) {
            const err = new Error('Pesanan tidak ditemukan.');
            err.status = 404;
            throw err;
          }
          if (orderDoc.data.status !== 'Menunggu') {
            const err = new Error('Pesanan ini sudah diproses sebelumnya.');
            err.status = 409;
            throw err;
          }
          const refLock = await tx.get('paymentRefs', refKey);
          if (refLock) {
            const err = new Error('Nomor referensi mutasi ini sudah digunakan pada pesanan lain.');
            err.status = 409;
            throw err;
          }
          const existingEnt = await tx.get('entitlements', orderDoc.data.ownerId);
          const existingData = (existingEnt && existingEnt.data) || {};
          const orderProg = normalizeProgram(orderDoc.data.program || 'cpns');
          const prevPrograms = existingData.programs && typeof existingData.programs === 'object' ? Object.assign({}, existingData.programs) : {};
          const prevProgEntry = prevPrograms[orderProg] || null;
          const nowMs = Date.now();
          const prevExpMs = prevProgEntry && Number(prevProgEntry.expiresAt) > nowMs
            ? Number(prevProgEntry.expiresAt)
            : (orderProg === 'cpns' && Number(existingData.expiresAt) > nowMs ? Number(existingData.expiresAt) : nowMs);
          const expiresAt = addOneCalendarMonthWib(prevExpMs);
          const orderAmountSnapshot = Number.isInteger(Number(orderDoc.data.priceSnapshot && orderDoc.data.priceSnapshot.amount))
            ? Number(orderDoc.data.priceSnapshot.amount)
            : Number(orderDoc.data.amount || PROGRAM_PRICING[orderProg].price);

          prevPrograms[orderProg] = {
            status: 'active',
            plan: 'Premium',
            activatedAt: nowMs,
            expiresAt,
            paymentRef: reference,
            sourceOrderId: orderId,
            priceSnapshot: orderAmountSnapshot,
          };

          tx.put(
            'paymentRefs',
            refKey,
            { orderId, createdAt: new Date() },
            { serverTimestampFields: ['createdAt'], currentDocument: { exists: false } }
          );
          tx.put(
            'paymentOrders',
            orderId,
            Object.assign({}, orderDoc.data, {
              status: 'Lunas',
              reference,
              verifiedBy: authCtx.user.uid,
              expiresAt,
              updatedAt: new Date(),
            }),
            { serverTimestampFields: ['updatedAt'] }
          );
          tx.put(
            'entitlements',
            orderDoc.data.ownerId,
            Object.assign({}, existingData, {
              ownerId: orderDoc.data.ownerId,
              program: orderProg === 'cpns' ? 'cpns' : (existingData.program || orderProg),
              plan: orderProg === 'cpns' ? 'Premium' : (existingData.plan || 'Free'),
              legacyMax: false,
              sourceOrderId: orderId,
              expiresAt: orderProg === 'cpns' ? expiresAt : (existingData.expiresAt || null),
              programs: prevPrograms,
              updatedAt: new Date(),
            }),
            { serverTimestampFields: ['updatedAt'] }
          );
          return { orderId, ownerId: orderDoc.data.ownerId, program: orderProg, expiresAt };
        },
        { idToken: authCtx.token }
      );
      await recordFirestoreAudit(authCtx, 'order_approve', orderId, 'ok', `ref:${reference}`);
      if (repository && authCtx.token) {
        try {
          const eRes = await repository.list('entitlements', { idToken: authCtx.token, pageSize: 200 });
          const count = countActiveSubscribersFromEntitlements((eRes.docs || []).map((d) => d.data));
          siteStatsStore.setActiveSubscribers(count);
          repository.put(
            'appSettings',
            'public_stats',
            { key: 'public_stats', value: { activeSubscribers: count }, updatedAt: new Date() },
            { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
          ).catch(() => {});
        } catch (_) {}
      }
      res.json({ ok: true, approved: outcome });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memverifikasi pembayaran.' });
    }
  });

  // Static QRIS DANA Bisnis order intent (Pricing 2.0: server-priced per program, never trusts client amount, status Menunggu).
  app.post('/api/payments/orders', rejectCrossSiteMutation, async (req, res) => {
    const rawProg = String((req.body && req.body.program) || 'cpns').trim().toLowerCase();
    const program = rawProg === 'pppk' ? 'pppk' : (rawProg === 'school' || rawProg === 'sekolah' ? 'school' : 'cpns');
    const defaultPackId = (PROGRAM_PRICING[program] && PROGRAM_PRICING[program].packId) || 'nv01';
    const packId = String((req.body && req.body.packId) || defaultPackId).trim();
    const qrisUrl = '/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg';
    const merchantInfo = {
      name: MERCHANT.name,
      nmid: MERCHANT.nmid,
      gateway: MERCHANT.gateway,
      whatsapp: MERCHANT.whatsapp,
      qrisUrl,
    };

    if (packId === 'max01') {
      const check = computeOrderPrice('cpns', 'max01');
      return res.status(400).json({ ok: false, error: check.reason });
    }

    // Server-authoritative price lookup — client amount/price/discount fields are strictly ignored.
    const liveOverrides = pricingStore.getOverrides();
    const price = computeOrderPrice(program, packId, liveOverrides);
    if (!price.allowed) {
      return res.status(400).json({
        ok: false,
        pendingOrderCreated: false,
        merchant: merchantInfo,
        error: price.reason || 'Paket program tidak valid.',
      });
    }
    const priceText = price.priceLabel || formatIdr(price.amount);

    // If admin temporarily set this program's price to Rp0 (Gratis Promo), do not create a paid QRIS bill.
    if (price.amount === 0) {
      return res.json({
        ok: true,
        freePromo: true,
        pendingOrderCreated: false,
        merchant: merchantInfo,
        program: price.program,
        packId: price.packId,
        amount: 0,
        priceLabel: 'Gratis (Rp0)',
        pricingVersion: price.pricingVersion,
        reason: 'Program ini sedang digratiskan sementara oleh admin. Kamu tidak perlu melakukan pembayaran QRIS.',
      });
    }

    let authCtx = null;
    try {
      authCtx = await resolveRequestAuth(req, { required: false });
    } catch (_) {
      authCtx = null;
    }

    if (!authCtx || !authCtx.user) {
      return res.json({
        ok: true,
        pendingOrderCreated: false,
        merchant: merchantInfo,
        program: price.program,
        packId: price.packId,
        amount: price.amount,
        priceLabel: priceText,
        pricingVersion: '2.0',
        reason: `Silakan scan QRIS DANA Bisnis ${priceText} lalu kirim bukti transfer ke WhatsApp bersama email akun Anda.`,
      });
    }

    if (!authCtx.user.emailVerified) {
      return res.json({
        ok: true,
        pendingOrderCreated: false,
        merchant: merchantInfo,
        program: price.program,
        packId: price.packId,
        amount: price.amount,
        priceLabel: priceText,
        pricingVersion: '2.0',
        reason: `Anda tetap bisa langsung scan QRIS ${priceText} & konfirmasi lewat WhatsApp. Untuk mencatat ID Pesanan otomatis di akun, verifikasi email terlebih dahulu di menu Keamanan Akun.`,
      });
    }

    if (!repository) {
      return res.json({
        ok: true,
        pendingOrderCreated: false,
        merchant: merchantInfo,
        program: price.program,
        packId: price.packId,
        amount: price.amount,
        priceLabel: priceText,
        pricingVersion: '2.0',
        reason: `Scan QRIS DANA Bisnis ${priceText} di atas lalu kirim bukti transfer ke WhatsApp admin untuk aktivasi manual.`,
      });
    }

    const prefix = price.program === 'pppk' ? 'PPPK' : (price.program === 'school' ? 'SCH' : 'CPNS');
    const orderId = `ORD-${prefix}-` + nodeCrypto.randomBytes(4).toString('hex').toUpperCase();
    const now = new Date();
    const orderDoc = {
      orderId,
      ownerId: authCtx.user.uid,
      email: String(authCtx.user.email || '').toLowerCase(),
      program: price.program,
      packId: price.packId,
      scheduleId: price.scheduleId,
      gateway: MERCHANT.gateway,
      merchantId: MERCHANT.nmid,
      amount: price.amount,
      currency: 'IDR',
      pricingVersion: '2.0',
      priceSnapshot: price.priceSnapshot,
      monthly: true,
      status: 'Menunggu',
      createdAt: now,
      updatedAt: now,
    };

    try {
      await repository.put('paymentOrders', orderId, orderDoc, {
        idToken: authCtx.token,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
      await recordFirestoreAudit(authCtx, 'order_create', orderId, 'ok', `prog:${price.program}:amount:${price.amount}`);
      return res.status(201).json({
        ok: true,
        pendingOrderCreated: true,
        merchant: merchantInfo,
        order: {
          orderId,
          program: orderDoc.program,
          packId: orderDoc.packId,
          amount: orderDoc.amount,
          priceLabel: priceText,
          currency: orderDoc.currency,
          pricingVersion: orderDoc.pricingVersion,
          priceSnapshot: orderDoc.priceSnapshot,
          monthly: orderDoc.monthly,
          status: orderDoc.status,
          merchantId: orderDoc.merchantId,
        },
      });
    } catch (err) {
      return res.json({
        ok: true,
        pendingOrderCreated: false,
        merchant: merchantInfo,
        program: price.program,
        packId: price.packId,
        amount: price.amount,
        priceLabel: priceText,
        pricingVersion: '2.0',
        reason: `Scan QRIS DANA Bisnis ${priceText} di atas lalu kirim bukti transfer ke WhatsApp admin untuk aktivasi manual.`,
      });
    }
  });

  // Owner-scoped order status check (never grants Premium client-side; reflects authoritative server/Firestore status).
  app.get('/api/payments/orders/:orderId', async (req, res) => {
    let authCtx = null;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk untuk memeriksa status pesanan.' });
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!isValidDocId(orderId)) {
      return res.status(400).json({ ok: false, error: 'ID Pesanan tidak valid.' });
    }
    if (!repository) {
      return res.status(503).json({ ok: false, error: 'Status pesanan belum dapat diperiksa.' });
    }
    try {
      const docSnap = await repository.get('paymentOrders', orderId, { idToken: authCtx.token });
      if (!docSnap || !docSnap.data) {
        return res.status(404).json({ ok: false, error: 'Pesanan tidak ditemukan.' });
      }
      const order = docSnap.data;
      if (order.ownerId !== authCtx.user.uid && !authCtx.user.isAdmin && !authCtx.user.isOwner) {
        return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
      }
      const isCompleted = order.status === 'Lunas';
      return res.json({
        ok: true,
        completed: isCompleted,
        order: {
          orderId: order.orderId,
          program: order.program,
          packId: order.packId,
          amount: order.amount,
          priceLabel: formatIdr(Number(order.amount || 0)),
          status: order.status,
          proofNote: order.proofNote || '',
          expiresAt: order.expiresAt || null,
          merchantId: order.merchantId,
        },
      });
    } catch (err) {
      return res.status(err.status || 500).json({ ok: false, error: 'Gagal memeriksa status pesanan.' });
    }
  });

  // Owner submits optional transfer note/reference snippet after scanning QRIS (keeps status Menunggu — never auto-approves).
  app.post('/api/payments/orders/:orderId/submit-proof', rejectCrossSiteMutation, async (req, res) => {
    let authCtx = null;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    }
    if (!authCtx.user.emailVerified) {
      return res.status(403).json({ ok: false, code: 'EMAIL_NOT_VERIFIED', error: 'Verifikasi email terlebih dahulu untuk mencatat konfirmasi pesanan.' });
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!isValidDocId(orderId)) {
      return res.status(400).json({ ok: false, error: 'ID Pesanan tidak valid.' });
    }
    if (!repository) {
      return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    }
    const proofNote = sanitizeText(req.body && req.body.proofNote, 160);
    try {
      const docSnap = await repository.get('paymentOrders', orderId, { idToken: authCtx.token });
      if (!docSnap || !docSnap.data) {
        return res.status(404).json({ ok: false, error: 'Pesanan tidak ditemukan.' });
      }
      const order = docSnap.data;
      if (order.ownerId !== authCtx.user.uid) {
        return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
      }
      if (order.status !== 'Menunggu') {
        return res.json({
          ok: true,
          completed: order.status === 'Lunas',
          order: {
            orderId: order.orderId,
            program: order.program,
            status: order.status,
            amount: order.amount,
            priceLabel: formatIdr(Number(order.amount || 0)),
            proofNote: order.proofNote || '',
            expiresAt: order.expiresAt || null,
          },
        });
      }
      const updated = Object.assign({}, order, {
        proofNote: proofNote || order.proofNote || 'Menunggu pengecekan transfer',
        updatedAt: new Date(),
      });
      await repository.put('paymentOrders', orderId, updated, {
        idToken: authCtx.token,
        serverTimestampFields: ['updatedAt'],
      });
      await recordFirestoreAudit(authCtx, 'order_proof_submit', orderId, 'ok', `prog:${order.program}`);
      return res.json({
        ok: true,
        completed: false,
        order: {
          orderId: updated.orderId,
          program: updated.program,
          status: 'Menunggu',
          amount: updated.amount,
          priceLabel: formatIdr(Number(updated.amount || 0)),
          proofNote: updated.proofNote,
        },
      });
    } catch (err) {
      return res.status(err.status || 500).json({ ok: false, error: 'Gagal menyimpan catatan konfirmasi.' });
    }
  });

  // Phase 02: Vouchers
  app.get('/api/admin/vouchers', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.json({ ok: true, vouchers: [] });
    try {
      const list = await repository.list('vouchers', { idToken: authCtx.token, pageSize: 100 });
      res.json({ ok: true, vouchers: list.docs.map((d) => d.data) });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memuat voucher.' });
    }
  });

  app.post('/api/admin/vouchers', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    const check = validateVoucherInput(req.body);
    if (!check.valid) return res.status(400).json({ ok: false, error: check.error });
    try {
      await repository.put(
        'vouchers',
        check.voucher.code,
        Object.assign({}, check.voucher, { updatedAt: new Date() }),
        { idToken: authCtx.token, serverTimestampFields: ['updatedAt'], exists: false }
      );
      await recordFirestoreAudit(authCtx, 'voucher_create', check.voucher.code, 'ok', `disc:${check.voucher.discountAmount}`);
      res.json({ ok: true, voucher: check.voucher });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal membuat voucher.' });
    }
  });

  // Phase 02, 05 & 06: Question Bank Management, Audit, Bulk Import/Export, Reports & Editorial Workflow
  app.get('/api/admin/questions', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    let firestoreCustom = [];
    if (repository) {
      try {
        const list = await repository.list('questionItems', { idToken: authCtx.token, pageSize: 200 });
        firestoreCustom = list.docs.map((d) => Object.assign({ id: d.id }, d.data));
      } catch (_) {}
    }
    const localCustom = loadLocalCustomDrafts();
    const allQuestions = loadStructuredBank(gas, { extraCustom: firestoreCustom, includeExpansion: true });
    const collections = getCollectionSummary(allQuestions);
    const stats = getBankStats(allQuestions, []);

    const qSearch = String(req.query.q || '').trim().toLowerCase();
    const qCat = String(req.query.category || '').trim();
    const qCol = String(req.query.collection || '').trim();
    const qStatus = String(req.query.status || '').trim();
    const qFlag = String(req.query.flagged || '').trim();

    let filtered = allQuestions.filter((item) => {
      if (qCat && item.category !== qCat) return false;
      if (qCol && (item.collection || 'cpns-2024') !== qCol) return false;
      if (qStatus && item.status !== qStatus) return false;
      if (qFlag === 'regulatory' && !item.regulatoryFlag) return false;
      if (qFlag === 'figural' && !item.svgAsset) return false;
      if (qSearch) {
        const hay = `${item.id} ${item.text} ${item.subcategory || ''} ${item.category}`.toLowerCase();
        if (!hay.includes(qSearch)) return false;
      }
      return true;
    });

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
    const totalFiltered = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);

    res.json({
      ok: true,
      stats,
      collections,
      customQuestions: [...localCustom.filter((c) => !c.isOverride), ...firestoreCustom],
      items: paged,
      pagination: { page, limit, total: totalFiltered, pages: Math.max(1, Math.ceil(totalFiltered / limit)) },
      openReportsCount: listQuestionReports().filter((r) => r.status === 'open').length,
    });
  });

  // Phase 09.1–09.2: Admin Academic Audit, Dry-Run Import Validation & Academic Review Gate
  app.get('/api/admin/questions/audit', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const { buildAuditReport } = require('./scripts/validate-questions');
      res.json({ ok: true, audit: buildAuditReport() });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Gagal menjalankan audit bank soal.' });
    }
  });

  // Phase 09.4: Aggregated Anonymized Admin Question Quality Analytics (min sample >= 5)
  app.get('/api/admin/questions/analytics', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const minSample = Math.max(1, Math.min(parseInt(req.query.minSample, 10) || 5, 50));
      const all = loadStructuredBank(gas, { includeReviewCandidates: true });
      const attempts = defaultResultsStore.loadAttempts();
      const answerEvents = [];
      for (const a of attempts) {
        if (!a || !Array.isArray(a.answers)) continue;
        for (const ans of a.answers) {
          if (!ans || !ans.questionId) continue;
          answerEvents.push({
            questionId: ans.questionId,
            selectedIndex: ans.selectedIndex,
            score: ans.score,
            isCorrect: ans.isCorrect,
            timeSec: ans.timeSec || ans.durationSec || null,
          });
        }
      }
      const analytics = computeAdminQuestionAnalytics(all, {
        answerEvents,
        reports: listQuestionReports(),
        minSample,
      });
      res.json({ ok: true, analytics });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Gagal memuat analitik mutu soal.' });
    }
  });

  // Phase 09.4: Admin CPNS SKD Package Manifest & Overlap Report
  app.get('/api/admin/cpns/packages', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const all = loadStructuredBank(gas, { includeReviewCandidates: true });
    const manifest = loadPackagesManifest(all);
    res.json({ ok: true, manifest });
  });

  app.post('/api/admin/questions/validate', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const candidates = Array.isArray(req.body && req.body.questions)
      ? req.body.questions
      : (req.body && req.body.question ? [req.body.question] : []);
    if (!candidates.length) {
      return res.status(400).json({ ok: false, error: 'Sertakan minimal satu soal untuk validasi.' });
    }
    const existing = loadStructuredBank(gas, { includeReviewCandidates: true });
    const plan = planIdempotentImport(candidates, existing, { dryRun: true });
    res.json({ ok: true, ...plan });
  });

  app.post('/api/admin/questions/:id/review', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const qId = String(req.params.id || '');
    const toStatus = String((req.body && req.body.reviewStatus) || '').toUpperCase();
    const note = String((req.body && req.body.note) || '').slice(0, 300);
    if (!/^[A-Za-z0-9_-]{2,64}$/.test(qId)) return res.status(400).json({ ok: false, error: 'ID soal tidak valid.' });
    const all = loadStructuredBank(gas, { includeReviewCandidates: true });
    const current = all.find((q) => q.id === qId);
    if (!current) return res.status(404).json({ ok: false, error: 'Soal tidak ditemukan.' });
    const tech = validateStandardQuestion(current, { strictAcademic: false });
    const fromStatus = resolveAcademicReviewStatus(current);
    const gate = canTransitionAcademicStatus(fromStatus, toStatus, {
      hasAuthorizedReviewer: Boolean(authCtx.user.isOwner || authCtx.user.email),
      technicalValid: tech.valid,
    });
    if (!gate.allowed) return res.status(400).json({ ok: false, error: gate.reason, validationErrors: tech.errors });
    const reviewer = authCtx.user.email || authCtx.user.uid;
    const updated = updateLocalCustomDraft(
      qId,
      {
        baseVersion: current.version || 1,
        status: ACADEMIC_TO_LEGACY_STATUS[toStatus] || current.status,
        changeNote: `Tinjauan akademik ${fromStatus} → ${toStatus}${note ? `: ${note}` : ''}`,
      },
      reviewer
    );
    res.json({ ok: true, id: qId, fromStatus, reviewStatus: toStatus, reviewer, question: updated });
  });

  app.post('/api/admin/questions', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const allExisting = loadStructuredBank(gas);
    const existingTexts = new Set(allExisting.map((q) => normalizePromptText(q.text)));
    const existingIds = new Set(allExisting.map((q) => q.id));
    try {
      let firestoreList = [];
      if (repository) {
        try {
          const list = await repository.list('questionItems', { idToken: authCtx.token, pageSize: 200 });
          firestoreList = list.docs || [];
          for (const d of firestoreList) {
            if (d.data && d.data.text) existingTexts.add(normalizePromptText(d.data.text));
            if (d.id) existingIds.add(d.id);
          }
        } catch (_) {}
      }
      const check = validateQuestionDraft(req.body, existingTexts, existingIds);
      if (!check.valid) return res.status(400).json({ ok: false, error: check.error });
      if (repository) {
        try {
          const qId = check.question.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          await repository.put(
            'questionItems',
            qId,
            Object.assign({}, check.question, { id: qId, createdBy: authCtx.user.uid, updatedAt: new Date() }),
            { idToken: authCtx.token, serverTimestampFields: ['updatedAt'], exists: false }
          );
          await recordFirestoreAudit(authCtx, 'question_create', qId, 'ok', `${check.question.program}:${check.question.status}`);
          return res.json({ ok: true, id: qId, storage: 'firestore', question: check.question });
        } catch (_) {}
      }
      const saved = saveLocalCustomDraft(check.question, authCtx.user.email || authCtx.user.uid);
      res.json({ ok: true, id: saved.id, storage: 'local', question: saved });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menyimpan soal.' });
    }
  });

  app.post('/api/admin/questions/bulk-import', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const format = String((req.body && req.body.format) || 'json').toLowerCase();
    const content = req.body && req.body.content;
    const existing = loadStructuredBank(gas);
    const result = parseAndValidateBulkImport(format, content, existing);
    if (!result.ok) return res.status(400).json(result);
    const saved = [];
    for (const q of result.accepted) {
      saved.push(saveLocalCustomDraft(q, authCtx.user.email || authCtx.user.uid));
    }
    res.json({ ok: true, importedCount: saved.length, rejectedCount: result.rejected.length, rejected: result.rejected });
  });

  app.get('/api/admin/questions/export', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const format = String(req.query.format || 'csv').toLowerCase();
    const collectionFilter = String(req.query.collection || '').trim();
    const categoryFilter = String(req.query.category || '').trim();
    let list = loadStructuredBank(gas);
    if (collectionFilter) list = list.filter((q) => (q.collection || 'cpns-2024') === collectionFilter);
    if (categoryFilter) list = list.filter((q) => q.category === categoryFilter);
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="lulusaja-question-bank.json"');
      return res.send(JSON.stringify(list, null, 2));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lulusaja-question-bank.csv"');
    res.send(exportQuestionsCsv(list));
  });

  app.post('/api/admin/questions/:id/update', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const qId = String(req.params.id || '');
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(qId)) return res.status(400).json({ ok: false, error: 'ID soal tidak valid.' });
    const all = loadStructuredBank(gas);
    const current = all.find((q) => q.id === qId);
    if (!current) return res.status(404).json({ ok: false, error: 'Soal tidak ditemukan.' });
    const patch = Object.assign({}, req.body || {}, { baseVersion: current.version || 1 });
    if (patch.status && !isValidStatusTransition(current.status, patch.status)) {
      return res.status(400).json({ ok: false, error: `Perubahan status ${current.status} → ${patch.status} tidak diizinkan.` });
    }
    const updated = updateLocalCustomDraft(qId, patch, authCtx.user.email || authCtx.user.uid);
    res.json({ ok: true, question: updated });
  });

  app.post('/api/admin/questions/:id/status', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const qId = String(req.params.id || '');
    const toStatus = String((req.body && req.body.status) || '');
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(qId)) return res.status(400).json({ ok: false, error: 'ID soal tidak valid.' });
    if (repository) {
      try {
        const doc = await repository.get('questionItems', qId, { idToken: authCtx.token });
        if (doc && doc.data) {
          if (!isValidStatusTransition(doc.data.status, toStatus)) {
            return res.status(400).json({ ok: false, error: `Perubahan status ${doc.data.status} → ${toStatus} tidak diizinkan.` });
          }
          await repository.put(
            'questionItems',
            qId,
            Object.assign({}, doc.data, { status: toStatus, updatedAt: new Date() }),
            { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
          );
          await recordFirestoreAudit(authCtx, 'question_status', qId, 'ok', `${doc.data.status}->${toStatus}`);
          return res.json({ ok: true, id: qId, status: toStatus });
        }
      } catch (_) {}
    }
    const all = loadStructuredBank(gas);
    const current = all.find((q) => q.id === qId);
    if (!current) return res.status(404).json({ ok: false, error: 'Soal tidak ditemukan.' });
    if (!isValidStatusTransition(current.status, toStatus)) {
      return res.status(400).json({ ok: false, error: `Perubahan status ${current.status} → ${toStatus} tidak diizinkan.` });
    }
    updateLocalCustomDraft(qId, { status: toStatus, baseVersion: current.version || 1, changeNote: `Status: ${current.status} -> ${toStatus}` }, authCtx.user.email || authCtx.user.uid);
    res.json({ ok: true, id: qId, status: toStatus });
  });

  app.get('/api/admin/question-reports', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    res.json({ ok: true, reports: listQuestionReports() });
  });

  app.post('/api/admin/question-reports/:reportId/resolve', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const status = String((req.body && req.body.status) || 'resolved');
    const note = String((req.body && req.body.note) || '');
    const updated = resolveQuestionReport(req.params.reportId, status, note, authCtx.user.email || authCtx.user.uid);
    if (!updated) return res.status(404).json({ ok: false, error: 'Laporan tidak ditemukan.' });
    res.json({ ok: true, report: updated });
  });

  // Phase 02: CMS Management
  app.get('/api/admin/cms', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    let content = Object.assign({}, CMS_DEFAULT);
    if (repository) {
      try {
        const doc = await repository.get('cmsContent', 'site', { idToken: authCtx.token });
        if (doc && doc.data) content = sanitizeCmsPayload(doc.data);
      } catch (_) {}
    }
    res.json({ ok: true, content });
  });

  app.post('/api/admin/cms', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    const sanitized = sanitizeCmsPayload(req.body);
    try {
      await repository.put(
        'cmsContent',
        'site',
        Object.assign({}, sanitized, { updatedAt: new Date() }),
        { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
      );
      await recordFirestoreAudit(authCtx, 'cms_update', 'site', 'ok', `maint:${sanitized.maintenanceMode}`);
      res.json({ ok: true, content: sanitized });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menyimpan konten website.' });
    }
  });

  // Phase 02: Audit Logs
  app.get('/api/admin/audit', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (!repository) return res.json({ ok: true, logs: [] });
    try {
      const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 30, 1), 100);
      const list = await repository.list('auditLogs', { idToken: authCtx.token, pageSize });
      const logs = list.docs
        .map((d) => d.data)
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      res.json({ ok: true, logs });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memuat log audit.' });
    }
  });

  // Phase 04: Personalized Student Dashboard & Spaced-Review Queue (UID-scoped)
  app.get('/api/learning/dashboard', async (req, res) => {
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      let profile = {};
      let subscription = { plan: 'Gratis', status: 'Aktif', expiresAt: null };
      let reviewItems = [];
      let dailyLogs = [];

      if (repository) {
        const [pDoc, eDoc, rList, dList] = await Promise.all([
          repository.get('users', authCtx.user.uid, { idToken: authCtx.token }).catch(() => null),
          repository.get('entitlements', authCtx.user.uid, { idToken: authCtx.token }).catch(() => null),
          repository.list('reviewQueue', { idToken: authCtx.token, ownerId: authCtx.user.uid, pageSize: 100 }).catch(() => ({ docs: [] })),
          repository.list('dailyProgress', { idToken: authCtx.token, ownerId: authCtx.user.uid, pageSize: 60 }).catch(() => ({ docs: [] })),
        ]);
        if (pDoc && pDoc.data) profile = pDoc.data;
        if (eDoc && eDoc.data) {
          const active = !eDoc.data.expiresAt || Number(eDoc.data.expiresAt) > Date.now();
          subscription = {
            plan: active ? eDoc.data.plan || 'Gratis' : 'Gratis',
            status: active ? 'Aktif' : 'Kedaluwarsa',
            expiresAt: eDoc.data.expiresAt ? new Date(Number(eDoc.data.expiresAt)).toISOString() : null,
          };
        }
        reviewItems = rList.docs.map((d) => d.data);
        dailyLogs = dList.docs.map((d) => d.data);
      }

      const qProg = String(req.query.program || '');
      const program = ['cpns', 'pppk', 'school'].includes(qProg)
        ? qProg
        : ['cpns', 'pppk', 'school'].includes(profile.program)
        ? profile.program
        : 'cpns';

      const workspace = getProgramWorkspaceMeta(program, profile.programCode || '');
      const summary = resultsStore.getDashboardSummary(authCtx.user.uid, program, { reviewItems, dailyLogs });
      const analysis = summary.analysis;
      const report = summary.report;

      res.json({
        ok: true,
        user: {
          uid: authCtx.user.uid,
          name: profile.displayName || authCtx.user.name || '',
          isOwner: authCtx.user.isOwner,
          isAdmin: authCtx.user.isAdmin,
        },
        subscription,
        workspace,
        summary,
        analysis,
        report,
      });
    } catch (err) {
      res.status(err.status || 401).json({ ok: false, error: err.message || 'Sesi tidak valid.' });
    }
  });

  app.post('/api/learning/review', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const { program, questionId, category, isCorrect } = req.body || {};
      if (!['cpns', 'pppk', 'school'].includes(program) || !isValidDocId(questionId)) {
        return res.status(400).json({ ok: false, error: 'Data ulasan tidak valid.' });
      }
      const docId = `${authCtx.user.uid}_${program}_${questionId}`.slice(0, 128);
      const existing = await repository.get('reviewQueue', docId, { idToken: authCtx.token });
      const nextState = computeNextReviewState(existing && existing.data, {
        program,
        questionId,
        category,
        isCorrect: Boolean(isCorrect),
      });
      await repository.put(
        'reviewQueue',
        docId,
        Object.assign({ ownerId: authCtx.user.uid }, nextState, { updatedAt: new Date() }),
        { idToken: authCtx.token, serverTimestampFields: ['updatedAt'] }
      );
      res.json({ ok: true, id: docId, review: nextState });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menyimpan jadwal ulasan.' });
    }
  });

  // Helper to resolve independent per-program entitlements (changing active program NEVER transfers Premium).
  async function resolveLearnerEntitlement(req, requestedProgram) {
    const targetProg = normalizeProgram(
      requestedProgram || (req && req.query && req.query.program) || (req && req.body && req.body.program) || 'cpns'
    );
    let isPremium = false;
    let isOwnerPremium = false;
    let subscriptionLabel = '';
    let user = null;
    const programs = {
      cpns: { active: false, source: 'free', program: 'cpns', status: 'free', expiresAt: null },
      pppk: { active: false, source: 'free', program: 'pppk', status: 'free', expiresAt: null },
      school: { active: false, source: 'free', program: 'school', status: 'free', expiresAt: null },
    };
    try {
      const authCtx = await resolveRequestAuth(req, { required: false });
      if (authCtx && authCtx.user) {
        user = authCtx.user;
        const ownerSub = buildOwnerSubscription(authCtx.user);
        if (ownerSub) {
          isPremium = true;
          isOwnerPremium = true;
          subscriptionLabel = ownerSub.label;
          programs.cpns = { active: true, source: 'owner', program: 'cpns', status: 'active', expiresAt: null };
          programs.pppk = { active: true, source: 'owner', program: 'pppk', status: 'active', expiresAt: null };
          programs.school = { active: true, source: 'owner', program: 'school', status: 'active', expiresAt: null };
        } else if (repository) {
          const ent = await repository.get('entitlements', authCtx.user.uid, { idToken: authCtx.token }).catch(() => null);
          const data = (ent && ent.data) || {};
          const rawMap = data.programs && typeof data.programs === 'object' ? data.programs : {};
          const legacyCpnsActive =
            (data.plan === 'Premium' || data.plan === 'Max') &&
            (!data.program || data.program === 'cpns');
          for (const p of ['cpns', 'pppk', 'school']) {
            programs[p] = hasProgramEntitlement(rawMap, p, {
              legacyCpnsActive: p === 'cpns' ? legacyCpnsActive : false,
              legacyExpiresAt: p === 'cpns' ? data.expiresAt : null,
            });
          }
          const activeEntry = programs[targetProg];
          if (activeEntry && activeEntry.active) {
            isPremium = true;
            subscriptionLabel = `${PROGRAM_PRICING[targetProg].fullLabel} — Aktif`;
          }
        }
      }
    } catch (_) {
      isPremium = false;
      isOwnerPremium = false;
      subscriptionLabel = '';
    }
    return { isPremium, isOwnerPremium, subscriptionLabel, user, program: targetProg, programs };
  }

  // Phase 05: Public Learner Question Endpoint (strips answer keys & weights server-side)
  app.get('/api/questions/public', async (req, res) => {
    const program = ['cpns', 'pppk', 'school'].includes(req.query.program) ? req.query.program : 'cpns';
    const { isPremium } = await resolveLearnerEntitlement(req);
    const all = loadStructuredBank(gas, { includeExpansion: true });
    const items = filterQuestionsForLearner(all, { program, isPremium });
    res.json({ ok: true, program, isPremium, count: items.length, questions: items });
  });

  // Phase 06: CPNS Collections Summary (metadata only, zero questions/keys leaked)
  app.get('/api/questions/collections', (_req, res) => {
    const all = loadStructuredBank(gas, { includeExpansion: true });
    const summary = getCollectionSummary(all);
    res.json({ ok: true, ...summary });
  });

  // Phase 09.3: Versioned CPNS SKD Blueprints & Published Readiness (metadata only)
  app.get('/api/blueprints/cpns', (req, res) => {
    const all = loadStructuredBank(gas, { includeReviewCandidates: true, includeExpansion: true });
    const id = String(req.query.id || '').trim();
    if (id) {
      const bp = getBlueprint(id);
      return res.json({ ok: true, blueprint: bp, readiness: checkBlueprintReadiness(all, bp.id) });
    }
    res.json({
      ok: true,
      blueprints: Object.values(CPNS_BLUEPRINTS),
      readiness: {
        'SKD-2026-V1': checkBlueprintReadiness(all, 'SKD-2026-V1'),
        'SKD-2024-V1': checkBlueprintReadiness(all, 'SKD-2024-V1'),
      },
    });
  });

  // Phase 09.4: Learner-safe CPNS SKD Package Catalog (zero draft question/key leaks)
  app.get('/api/cpns/packages', async (req, res) => {
    try {
      const id = await resolveWorkspaceIdentity(req);
      const all = loadStructuredBank(gas, { includeReviewCandidates: true });
      const manifest = loadPackagesManifest(all);
      let attempts = [];
      let activeSessions = [];
      let favorites = [];
      if (id.ownerUid) {
        attempts = defaultResultsStore.listUserAttempts(id.ownerUid, { program: 'cpns', pageSize: 50 }).items || [];
        const wsExams = workspaceService.getExamsCatalog(id.ownerUid, { program: 'cpns', isPremium: id.isPremium });
        activeSessions = wsExams.activeSessions || [];
        favorites = workspaceService.listBookmarks(id.ownerUid, { program: 'cpns', kind: 'package' }).map((b) => b.itemId);
      }
      const catalog = buildLearnerPackageCatalog(manifest, {
        attempts,
        activeSessions,
        favorites,
        isPremium: id.isPremium,
      });
      const readiness = computeExamReadinessIndicator(attempts, { program: 'cpns' });
      res.json({ ok: true, ...catalog, readiness });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Gagal memuat katalog paket SKD.' });
    }
  });

  // Phase 09.4: Transparent Exam Readiness Indicator (independent estimate)
  app.get('/api/cpns/readiness', async (req, res) => {
    try {
      const id = await resolveWorkspaceIdentity(req);
      const target = Math.max(40, Math.min(95, Number(req.query.targetPct) || 70));
      const attempts = id.ownerUid
        ? defaultResultsStore.listUserAttempts(id.ownerUid, { program: 'cpns', pageSize: 50 }).items || []
        : [];
      const readiness = computeExamReadinessIndicator(attempts, { program: 'cpns', personalTargetPct: target });
      res.json({ ok: true, readiness });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Gagal menghitung indikator kesiapan.' });
    }
  });

  // Phase 09.4: Deterministic Zero-AI Adaptive Practice Selection (key-stripped, Free 10 cap)
  app.post('/api/cpns/adaptive-practice', rejectCrossSiteMutation, async (req, res) => {
    try {
      const id = await resolveWorkspaceIdentity(req);
      const body = req.body || {};
      const mode = String(body.mode || 'tantangan_harian');
      const requestedCount = Math.max(1, Math.min(parseInt(body.count, 10) || 10, 50));
      const allPublished = loadStructuredBank(gas, { includeExpansion: true }).filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');

      const seenIds = [];
      const wrongIds = [];
      const catStats = {};
      if (id.ownerUid) {
        const recentAttempts = defaultResultsStore.loadAttempts().filter((a) => a.ownerUid === id.ownerUid && a.program === 'cpns');
        for (const a of recentAttempts) {
          for (const ans of a.answers || []) {
            if (!ans || !ans.questionId) continue;
            seenIds.push(ans.questionId);
            if (!ans.isCorrect && !ans.unanswered) wrongIds.push(ans.questionId);
            const cat = ans.category || '';
            if (cat) {
              if (!catStats[cat]) catStats[cat] = { sum: 0, max: 0 };
              catStats[cat].sum += Number(ans.score) || 0;
              catStats[cat].max += Number(ans.maxScore) || 5;
            }
          }
        }
      }
      const topicAccuracy = {};
      for (const [k, v] of Object.entries(catStats)) {
        if (v.max > 0) topicAccuracy[k] = Math.round((v.sum / v.max) * 100);
      }
      const dayKey = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
      const result = selectAdaptivePractice(allPublished, {
        mode: ADAPTIVE_MODES[mode] ? mode : 'tantangan_harian',
        program: 'cpns',
        count: requestedCount,
        isPremium: id.isPremium,
        seed: body.seed ? String(body.seed).slice(0, 80) : null,
        topicAccuracy,
        seenIds: [...new Set(seenIds)],
        wrongIds: [...new Set(wrongIds)],
        dayKey,
      });
      res.json({ ok: true, isPremium: id.isPremium, ...result });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'Gagal menyiapkan latihan adaptif.' });
    }
  });

  // Phase 06: Load ONLY requested session questions (answer keys & explanations strictly stripped)
  app.get('/api/questions/session', async (req, res) => {
    const collection = String(req.query.collection || '').trim();
    const category = ['TWK', 'TIU', 'TKP'].includes(req.query.category) ? req.query.category : '';
    const mode = ['belajar', 'latihan', 'adaptif', 'figural'].includes(req.query.mode) ? req.query.mode : 'latihan';
    const requestedCount = Math.max(1, Math.min(parseInt(req.query.count, 10) || 10, 50));
    const { isPremium } = await resolveLearnerEntitlement(req);

    const allPublished = loadStructuredBank(gas, { includeExpansion: true }).filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');
    let pool = allPublished;
    if (collection) pool = pool.filter((q) => (q.collection || 'cpns-2024') === collection);
    if (category) pool = pool.filter((q) => q.category === category);
    if (mode === 'figural') pool = pool.filter((q) => Boolean(q.svgAsset));

    // Free users stay capped at 10 unique CPNS questions; Premium unlocks full filtered pool
    const freeCap = 10;
    const totalMatching = pool.length;
    let selected;
    if (mode === 'adaptif') {
      selected = selectAdaptiveQuestions(pool, {}, { count: requestedCount, maxFree: freeCap, isPremium, category });
    } else {
      const capped = isPremium ? pool : pool.slice(0, freeCap);
      selected = capped.slice(0, Math.min(requestedCount, capped.length));
    }

    res.json({
      ok: true,
      mode,
      collection: collection || 'semua',
      category: category || 'semua',
      isPremium,
      freeLimit: freeCap,
      totalMatching,
      lockedCount: isPremium ? 0 : Math.max(0, totalMatching - freeCap),
      count: selected.length,
      questions: stripKeysForLearner(selected),
    });
  });

  // Phase 06 & 07.5: Server-side grading & immutable idempotent history recording
  app.post('/api/questions/grade', rejectCrossSiteMutation, async (req, res) => {
    const body = req.body || {};
    const submissions = Array.isArray(body.answers) ? body.answers.slice(0, 60) : [];
    if (!submissions.length) {
      return res.status(400).json({ ok: false, error: 'Tidak ada jawaban yang dikirim.' });
    }
    const all = loadStructuredBank(gas, { includeExpansion: true });
    const graded = gradeSubmittedAnswers(all, submissions);
    const timeById = new Map();
    for (const s of submissions) {
      if (s && s.questionId && Number.isFinite(Number(s.timeSpentSec))) {
        timeById.set(String(s.questionId), Math.max(0, Math.round(Number(s.timeSpentSec))));
      }
    }

    let attemptId = '';
    const { user } = await resolveLearnerEntitlement(req);
    const ownerUid = (user && user.uid) || (body.clientId && /^[a-zA-Z0-9_-]{8,64}$/.test(String(body.clientId)) ? `anon_${body.clientId}` : '');
    if (ownerUid && graded.results.length > 0 && body.recordAttempt !== false) {
      const saved = resultsStore.recordAttempt({
        ownerUid,
        displayName: (user && user.name) || 'Peserta LulusAja',
        program: 'cpns',
        mode: String(body.mode || 'latihan'),
        examType: String(body.examType || body.mode || 'latihan'),
        collection: String(body.collection || ''),
        title: String(body.title || `Latihan CPNS ${body.collection ? `· ${body.collection}` : '(SKD)'}`),
        idempotencyKey: String(body.idempotencyKey || ''),
        durationSec: body.durationSec !== undefined ? body.durationSec : null,
        answers: graded.results.map((r) => ({
          questionId: r.questionId,
          category: r.category,
          subcategory: r.subcategory,
          selectedIndex: r.selectedIndex,
          score: r.score,
          maxScore: r.maxScore,
          isCorrect: r.isCorrect,
          timeSpentSec: timeById.has(r.questionId) ? timeById.get(r.questionId) : null,
        })),
      });
      if (saved.ok && saved.attempt) attemptId = saved.attempt.id;
    }

    res.json({ ok: true, attemptId, ...graded });
  });

  // Phase 06: Similar question suggestions without leaking keys
  app.get('/api/questions/similar/:id', async (req, res) => {
    const { isPremium } = await resolveLearnerEntitlement(req);
    const all = loadStructuredBank(gas, { includeExpansion: true });
    const similar = findSimilarQuestions(all, String(req.params.id || ''), { limit: 3, isPremium });
    res.json({ ok: true, count: similar.length, questions: similar });
  });

  // Phase 06: Learner error report submission
  app.post('/api/questions/report', rejectCrossSiteMutation, async (req, res) => {
    const { user } = await resolveLearnerEntitlement(req);
    const saved = saveQuestionReport({
      questionId: req.body && req.body.questionId,
      reason: req.body && req.body.reason,
      details: req.body && req.body.details,
      reporterEmail: (user && user.email) || (req.body && req.body.email) || '',
    });
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  // =========================================================================
  // Phase 07 — Professional PPPK Learning System APIs (isolated from CPNS)
  // =========================================================================
  async function resolvePppkUserKey(req) {
    try {
      const authCtx = await resolveRequestAuth(req, { required: false });
      if (authCtx && authCtx.user && authCtx.user.uid) {
        return { key: `uid_${authCtx.user.uid}`, user: authCtx.user };
      }
    } catch (_) {}
    const cid = String(req.headers['x-pppk-client'] || req.query.clientId || '').trim();
    const safeCid = /^[a-zA-Z0-9_-]{8,64}$/.test(cid) ? `anon_${cid}` : 'guest';
    return { key: safeCid, user: null };
  }

  app.get('/api/pppk/taxonomy', (_req, res) => {
    const tax = pppkStore.loadTaxonomy();
    const stats = pppkStore.getStats();
    res.json({ ok: true, taxonomy: tax, stats });
  });

  app.get('/api/pppk/preferences', async (req, res) => {
    const { key } = await resolvePppkUserKey(req);
    res.json({ ok: true, preferences: pppkStore.getPreferences(key) });
  });

  app.post('/api/pppk/preferences', rejectCrossSiteMutation, async (req, res) => {
    const { key } = await resolvePppkUserKey(req);
    const saved = pppkStore.savePreferences(key, req.body || {});
    res.json({ ok: true, preferences: saved });
  });

  app.get('/api/pppk/dashboard', async (req, res) => {
    const { key, user } = await resolvePppkUserKey(req);
    const data = pppkStore.getDashboardData(key);
    res.json({
      ok: true,
      authenticated: Boolean(user),
      user: user ? { name: user.name || 'Peserta PPPK', email: user.email } : null,
      ...data,
    });
  });

  app.get('/api/pppk/session', async (req, res) => {
    const { key } = await resolvePppkUserKey(req);
    const mode = ['belajar', 'latihan', 'cat', 'ulang'].includes(req.query.mode) ? req.query.mode : 'latihan';
    const session = pppkStore.buildSession(key, {
      mode,
      track: String(req.query.track || ''),
      occupation: String(req.query.occupation || ''),
      category: String(req.query.category || ''),
      competency: String(req.query.competency || ''),
      difficulty: String(req.query.difficulty || ''),
      collection: String(req.query.collection || ''),
      count: Number(req.query.count) || 10,
      filterType: String(req.query.filterType || 'all'),
    });
    if (!session.ok) return res.status(400).json(session);
    res.json(session);
  });

  app.post('/api/pppk/grade', rejectCrossSiteMutation, async (req, res) => {
    const { key, user } = await resolvePppkUserKey(req);
    const body = req.body || {};
    const subs = Array.isArray(body.submissions) ? body.submissions : [];
    if (!subs.length) return res.status(400).json({ ok: false, error: 'Tidak ada jawaban untuk diperiksa.' });
    const graded = pppkStore.gradePppkAnswers({
      userKey: key,
      mode: String(body.mode || 'latihan'),
      track: String(body.track || ''),
      occupation: String(body.occupation || ''),
      submissions: subs,
      durationSec: Number(body.durationSec) || 0,
    });

    let attemptId = '';
    if (graded.results && graded.results.length > 0 && body.mode !== 'check_only') {
      const timeById = new Map();
      for (const s of subs) {
        if (s && s.questionId && Number.isFinite(Number(s.timeSpentSec))) {
          timeById.set(String(s.questionId), Math.max(0, Math.round(Number(s.timeSpentSec))));
        }
      }
      const saved = resultsStore.recordAttempt({
        ownerUid: user && user.uid ? user.uid : key,
        displayName: (user && user.name) || 'Peserta PPPK',
        program: 'pppk',
        track: String(body.track || ''),
        occupation: String(body.occupation || ''),
        mode: String(body.mode || 'latihan'),
        examType: String(body.mode || 'latihan'),
        title: `Latihan PPPK${body.track ? ` · ${body.track.toUpperCase()}` : ''}`,
        idempotencyKey: String(body.idempotencyKey || ''),
        durationSec: body.durationSec > 0 ? Number(body.durationSec) : null,
        answers: graded.results.map((r) => ({
          questionId: r.questionId,
          category: r.category,
          subcategory: r.competency || r.category,
          selectedIndex: r.selectedIndex,
          score: r.score,
          maxScore: r.maxScore,
          isCorrect: r.isBest,
          timeSpentSec: timeById.has(r.questionId) ? timeById.get(r.questionId) : null,
        })),
      });
      if (saved.ok && saved.attempt) attemptId = saved.attempt.id;
    }

    res.json({ ok: true, attemptId, ...graded });
  });

  app.get('/api/pppk/similar/:id', async (req, res) => {
    const items = pppkStore.findSimilar(String(req.params.id || ''), {
      track: String(req.query.track || ''),
      limit: Math.min(Number(req.query.limit) || 3, 5),
    });
    res.json({ ok: true, items });
  });

  app.post('/api/pppk/report', rejectCrossSiteMutation, async (req, res) => {
    const { user } = await resolvePppkUserKey(req);
    const saved = pppkStore.saveReport({
      questionId: req.body && req.body.questionId,
      reason: req.body && req.body.reason,
      details: req.body && req.body.details,
      reporterEmail: (user && user.email) || '',
    });
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  // Super Admin PPPK Management APIs (RBAC enforced)
  app.get('/api/admin/pppk/overview', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const tax = pppkStore.loadTaxonomy();
    const stats = pppkStore.getStats();
    const perf = pppkStore.computeQuestionPerformance();
    const reports = pppkStore.listReports();

    const filterTrack = String(req.query.track || '').trim();
    const filterCat = String(req.query.category || '').trim();
    const filterStatus = String(req.query.status || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(10, Number(req.query.pageSize) || 25));

    let list = pppkStore.loadBank();
    if (filterTrack) list = list.filter((q) => q.track === filterTrack);
    if (filterCat) list = list.filter((q) => q.category === filterCat);
    if (filterStatus) list = list.filter((q) => q.reviewStatus === filterStatus);

    const totalFiltered = list.length;
    const items = list.slice((page - 1) * pageSize, page * pageSize).map((q) => ({
      ...q,
      performance: perf[q.id] || { attempts: 0, bestRate: 0, avgScore: 0 },
    }));

    res.json({
      ok: true,
      taxonomy: tax,
      stats,
      reports,
      pagination: { page, pageSize, total: totalFiltered, totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize)) },
      questions: items,
    });
  });

  app.post('/api/admin/pppk/questions', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const result = pppkStore.createQuestion(req.body || {}, authCtx.user.email || authCtx.user.uid);
    if (!result.ok) return res.status(400).json(result);
    logAudit({ event: 'pppk_question_create', actor: authCtx.user.uid, id: result.question.id, ok: true });
    res.json(result);
  });

  app.post('/api/admin/pppk/questions/:id/update', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const result = pppkStore.updateQuestion(String(req.params.id || ''), req.body || {}, authCtx.user.email || authCtx.user.uid);
    if (!result.ok) return res.status(result.code === 'CLINICAL_REVIEW_REQUIRED' ? 403 : 400).json(result);
    logAudit({ event: 'pppk_question_update', actor: authCtx.user.uid, id: req.params.id, ok: true });
    res.json(result);
  });

  app.post('/api/admin/pppk/questions/:id/status', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const nextStatus = String(req.body?.reviewStatus || '');
    if (!PPPK_REVIEW_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ ok: false, error: 'Status tinjauan PPPK tidak valid.' });
    }
    const result = pppkStore.updateQuestion(
      String(req.params.id || ''),
      {
        reviewStatus: nextStatus,
        clinicalReviewerVerified: Boolean(req.body?.clinicalReviewerVerified),
        clinicalReviewerName: String(req.body?.clinicalReviewerName || ''),
        actionLabel: 'status_change',
        changeNote: `Status diubah ke ${nextStatus}`,
      },
      authCtx.user.email || authCtx.user.uid
    );
    if (!result.ok) return res.status(result.code === 'CLINICAL_REVIEW_REQUIRED' ? 403 : 400).json(result);
    logAudit({ event: 'pppk_question_status', actor: authCtx.user.uid, id: req.params.id, status: nextStatus, ok: true });
    res.json(result);
  });

  app.post('/api/admin/pppk/questions/:id/restore', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const version = Number(req.body?.version);
    const result = pppkStore.restoreVersion(String(req.params.id || ''), version, authCtx.user.email || authCtx.user.uid);
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  app.post('/api/admin/pppk/questions/bulk-import', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const check = pppkStore.parseAndValidateBulkImport(req.body?.content || '');
    if (!check.ok) return res.status(400).json(check);
    const created = [];
    for (const item of check.accepted) {
      const saved = pppkStore.createQuestion(item, authCtx.user.email || authCtx.user.uid);
      if (saved.ok) created.push(saved.question.id);
    }
    res.json({ ok: true, importedCount: created.length, rejectedCount: check.rejected.length, created, rejected: check.rejected });
  });

  app.get('/api/admin/pppk/questions/export', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const csv = pppkStore.exportCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lulusaja-pppk-bank.csv"');
    res.send(csv);
  });

  app.post('/api/admin/pppk/taxonomy', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const saved = pppkStore.saveTaxonomyUpdate(req.body || {}, authCtx.user.email || authCtx.user.uid);
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.get('/api/admin/pppk/reports', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    res.json({ ok: true, reports: pppkStore.listReports() });
  });

  app.post('/api/admin/pppk/reports/:reportId/resolve', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const updated = pppkStore.resolveReport(
      String(req.params.reportId || ''),
      String(req.body?.status || 'resolved'),
      String(req.body?.note || ''),
      authCtx.user.email || authCtx.user.uid
    );
    if (!updated) return res.status(404).json({ ok: false, error: 'Laporan tidak ditemukan.' });
    res.json({ ok: true, report: updated });
  });

  // =========================================================================
  // Phase 08 — School Education & Interactive Learning APIs (isolated!)
  // =========================================================================
  async function resolveSchoolUserKey(req) {
    try {
      const authCtx = await resolveRequestAuth(req, { required: false });
      if (authCtx && authCtx.user && authCtx.user.uid) {
        return { key: `uid_${authCtx.user.uid}`, user: authCtx.user };
      }
    } catch (_) {}
    const cid = String(req.headers['x-school-client'] || req.query.clientId || '').trim();
    const safeCid = /^[a-zA-Z0-9_-]{8,64}$/.test(cid) ? `anon_${cid}` : 'guest';
    return { key: safeCid, user: null };
  }

  async function requireAuthorizedTeacher(req, res) {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      res.status(err.status || 401).json({ ok: false, error: err.message || 'Silakan masuk terlebih dahulu.' });
      return null;
    }
    const allowed = authCtx.user.isAdmin || authCtx.user.isOwner || schoolStore.isAuthorizedTeacher(authCtx.user.uid);
    if (!allowed) {
      res.status(403).json({ ok: false, error: 'Akses ruang guru hanya untuk guru terverifikasi oleh Super Admin.' });
      return null;
    }
    return authCtx;
  }

  app.get('/api/school/taxonomy', (_req, res) => {
    res.json({ ok: true, taxonomy: schoolStore.loadTaxonomy(), stats: schoolStore.getStats() });
  });

  app.get('/api/school/modules', (req, res) => {
    const level = String(req.query.level || '').trim().toLowerCase();
    const grade = Number(req.query.grade) || 0;
    const subject = String(req.query.subject || '').trim().toLowerCase();
    const major = String(req.query.major || '').trim().toLowerCase();
    let list = schoolStore.loadModules();
    if (level) list = list.filter((m) => m.level === level);
    if (grade) {
      const sameGrade = list.filter((m) => Number(m.grade) === grade);
      if (sameGrade.length) list = sameGrade;
    }
    if (subject) list = list.filter((m) => String(m.subject || '').toLowerCase().includes(subject));
    if (major) list = list.filter((m) => !m.major || m.major === major);
    res.json({ ok: true, modules: list });
  });

  app.get('/api/school/preferences', async (req, res) => {
    const { key } = await resolveSchoolUserKey(req);
    res.json({ ok: true, preferences: schoolStore.getPreferences(key) });
  });

  app.post('/api/school/preferences', rejectCrossSiteMutation, async (req, res) => {
    const { key } = await resolveSchoolUserKey(req);
    const saved = schoolStore.savePreferences(key, req.body || {});
    res.json({ ok: true, preferences: saved });
  });

  app.get('/api/school/dashboard', async (req, res) => {
    const { key, user } = await resolveSchoolUserKey(req);
    const data = schoolStore.buildStudentDashboard(key, { studentUid: user && user.uid ? user.uid : '' });
    res.json({
      ok: true,
      authenticated: Boolean(user),
      user: user ? { uid: user.uid, name: user.name || 'Siswa', email: user.email } : null,
      ...data,
    });
  });

  app.get('/api/school/session', async (req, res) => {
    const { key } = await resolveSchoolUserKey(req);
    const mode = ['latihan', 'generator', 'mistake', 'tka'].includes(String(req.query.mode || ''))
      ? String(req.query.mode)
      : 'latihan';
    const session = schoolStore.buildSession(key, {
      level: String(req.query.level || '').trim().toLowerCase(),
      grade: req.query.grade ? Number(req.query.grade) : null,
      subject: String(req.query.subject || '').trim(),
      major: String(req.query.major || '').trim().toLowerCase(),
      difficulty: String(req.query.difficulty || '').trim().toLowerCase(),
      mode,
      count: Math.min(20, Math.max(1, Number(req.query.count) || 6)),
      onlyTka: req.query.onlyTka === '1' || req.query.onlyTka === 'true',
    });
    res.json(session);
  });

  app.post('/api/school/grade', rejectCrossSiteMutation, async (req, res) => {
    const { key } = await resolveSchoolUserKey(req);
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const subs = Array.isArray(body.submissions) ? body.submissions : [];
    if (!subs.length) return res.status(400).json({ ok: false, error: 'Tidak ada jawaban untuk diperiksa.' });
    const graded = schoolStore.gradeSubmissions({
      userKey: key,
      mode: String(body.mode || 'latihan'),
      submissions: subs,
      durationSec: Number(body.durationSec) || 0,
      subject: String(body.subject || ''),
      record: body.record !== false,
    });
    res.json({ ok: true, ...graded });
  });

  app.get('/api/school/similar/:id', (req, res) => {
    const items = schoolStore.findSimilar(String(req.params.id || ''), Math.min(5, Math.max(1, Number(req.query.limit) || 3)));
    res.json({ ok: true, items });
  });

  app.post('/api/school/game-result', rejectCrossSiteMutation, async (req, res) => {
    const { key } = await resolveSchoolUserKey(req);
    const saved = schoolStore.recordGameResult(key, req.body || {});
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.post('/api/school/report', rejectCrossSiteMutation, async (req, res) => {
    const { user } = await resolveSchoolUserKey(req);
    const saved = schoolStore.saveReport({
      questionId: req.body && req.body.questionId,
      reason: req.body && req.body.reason,
      details: req.body && req.body.details,
      reporter: (user && user.email) || '',
    });
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.post('/api/school/classroom/join', rejectCrossSiteMutation, async (req, res) => {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu untuk bergabung ke kelas.' });
    }
    const result = schoolStore.requestJoinClassroom({
      studentUid: authCtx.user.uid,
      studentName: authCtx.user.name || authCtx.user.email || 'Siswa',
      inviteCode: req.body && req.body.inviteCode,
    });
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  app.post('/api/school/assignment/submit', rejectCrossSiteMutation, async (req, res) => {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu untuk mengumpulkan tugas.' });
    }
    const result = schoolStore.submitAssignmentAnswer({
      studentUid: authCtx.user.uid,
      studentName: authCtx.user.name || authCtx.user.email || 'Siswa',
      assignmentId: String((req.body && req.body.assignmentId) || ''),
      submissions: (req.body && req.body.submissions) || [],
    });
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.json(result);
  });

  app.post('/api/school/guardian-code', rejectCrossSiteMutation, async (req, res) => {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu untuk membuat kode tautan wali.' });
    }
    const result = schoolStore.createGuardianLinkCode(
      authCtx.user.uid,
      authCtx.user.name || authCtx.user.email || 'Siswa'
    );
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  // Teacher Classroom RBAC endpoints
  app.get('/api/teacher/classrooms', async (req, res) => {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    }
    const authorized = authCtx.user.isAdmin || authCtx.user.isOwner || schoolStore.isAuthorizedTeacher(authCtx.user.uid);
    if (!authorized) return res.json({ ok: true, authorized: false, classrooms: [] });
    const classrooms = (authCtx.user.isAdmin || authCtx.user.isOwner)
      ? schoolStore.listAllClassrooms()
      : schoolStore.getTeacherClassrooms(authCtx.user.uid);
    res.json({ ok: true, authorized: true, classrooms });
  });

  app.post('/api/teacher/classrooms', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.createClassroom({
      teacherUid: authCtx.user.uid,
      teacherName: authCtx.user.name || authCtx.user.email || 'Guru',
      name: req.body && req.body.name,
      level: String((req.body && req.body.level) || '').toLowerCase(),
      grade: Number(req.body && req.body.grade) || 1,
      subject: req.body && req.body.subject,
    });
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  app.post('/api/teacher/classrooms/:id/rotate-code', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.rotateInviteCode(authCtx.user.uid, String(req.params.id || ''), {
      isAdmin: Boolean(authCtx.user.isAdmin || authCtx.user.isOwner),
    });
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.json(result);
  });

  app.post('/api/teacher/classrooms/:id/members', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.updateMemberStatus(
      authCtx.user.uid,
      String(req.params.id || ''),
      String((req.body && req.body.studentUid) || ''),
      String((req.body && req.body.status) || ''),
      { isAdmin: Boolean(authCtx.user.isAdmin || authCtx.user.isOwner) }
    );
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.json(result);
  });

  app.get('/api/teacher/classrooms/:id/report', async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.getClassroomReport(authCtx.user.uid, String(req.params.id || ''), {
      isAdmin: Boolean(authCtx.user.isAdmin || authCtx.user.isOwner),
    });
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.json(result);
  });

  app.get('/api/teacher/classrooms/:id/export', async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.exportClassroomCsv(authCtx.user.uid, String(req.params.id || ''), {
      isAdmin: Boolean(authCtx.user.isAdmin || authCtx.user.isOwner),
    });
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(result.csv);
  });

  app.post('/api/teacher/assignments', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.createAssignment(authCtx.user.uid, req.body || {}, {
      isAdmin: Boolean(authCtx.user.isAdmin || authCtx.user.isOwner),
    });
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.json(result);
  });

  app.post('/api/teacher/questions', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const payload = Object.assign({}, req.body || {}, { reviewStatus: 'in_review' });
    const result = schoolStore.createQuestion(payload, authCtx.user.email || authCtx.user.uid, {
      ownerTeacherUid: authCtx.user.uid,
    });
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  app.post('/api/teacher/submissions/:id/review', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAuthorizedTeacher(req, res);
    if (!authCtx) return;
    const result = schoolStore.reviewSubmission(
      authCtx.user.uid,
      String(req.params.id || ''),
      {
        teacherFeedback: req.body && req.body.teacherFeedback,
        teacherScore: req.body && req.body.teacherScore,
      },
      { isAdmin: Boolean(authCtx.user.isAdmin || authCtx.user.isOwner) }
    );
    if (!result.ok) return res.status(result.status || 400).json(result);
    res.json(result);
  });

  // Guardian / Parent verified one-time code linking endpoints
  app.post('/api/guardian/link', rejectCrossSiteMutation, async (req, res) => {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    }
    const result = schoolStore.redeemGuardianLinkCode(
      authCtx.user.uid,
      authCtx.user.name || authCtx.user.email || 'Orang Tua/Wali',
      req.body && req.body.code
    );
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  app.get('/api/guardian/students', async (req, res) => {
    let authCtx;
    try {
      authCtx = await resolveRequestAuth(req, { required: true });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    }
    res.json({ ok: true, students: schoolStore.getGuardianLinkedStudents(authCtx.user.uid) });
  });

  // Super Admin School Management APIs (strict RBAC)
  app.get('/api/admin/school/overview', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const filterLevel = String(req.query.level || '').trim().toLowerCase();
    const filterStatus = String(req.query.status || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(10, Number(req.query.pageSize) || 25));

    let list = schoolStore.loadBank();
    if (filterLevel) list = list.filter((q) => q.level === filterLevel);
    if (filterStatus) list = list.filter((q) => q.reviewStatus === filterStatus);

    const total = list.length;
    res.json({
      ok: true,
      stats: schoolStore.getStats(),
      taxonomy: schoolStore.loadTaxonomy(),
      teachers: schoolStore.listTeachers(),
      classrooms: schoolStore.listAllClassrooms(),
      reports: schoolStore.listReports(),
      audit: schoolStore.listAudit(),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      questions: list.slice((page - 1) * pageSize, page * pageSize),
    });
  });

  app.post('/api/admin/school/questions', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const result = schoolStore.createQuestion(req.body || {}, authCtx.user.email || authCtx.user.uid);
    if (!result.ok) return res.status(400).json(result);
    logAudit({ event: 'school_question_create', actor: authCtx.user.uid, id: result.question.id, ok: true });
    res.json(result);
  });

  app.post('/api/admin/school/questions/:id/status', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const nextStatus = String((req.body && req.body.reviewStatus) || '');
    if (!SCHOOL_REVIEW_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ ok: false, error: 'Status tinjauan sekolah tidak valid.' });
    }
    const result = schoolStore.updateQuestionStatus(String(req.params.id || ''), nextStatus, {
      actor: authCtx.user.email || authCtx.user.uid,
      academicReviewerVerified: Boolean(req.body && req.body.academicReviewerVerified),
      reviewerName: String((req.body && req.body.reviewerName) || ''),
    });
    if (!result.ok) return res.status(result.code === 'ACADEMIC_REVIEW_REQUIRED' ? 403 : 400).json(result);
    logAudit({ event: 'school_question_status', actor: authCtx.user.uid, id: req.params.id, status: nextStatus, ok: true });
    res.json(result);
  });

  app.post('/api/admin/school/questions/bulk-import', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const check = schoolStore.parseBulkImport((req.body && req.body.content) || '');
    if (!check.ok) return res.status(400).json(check);
    const created = [];
    for (const item of check.accepted) {
      const saved = schoolStore.createQuestion(item, authCtx.user.email || authCtx.user.uid);
      if (saved.ok) created.push(saved.question.id);
    }
    res.json({ ok: true, importedCount: created.length, rejectedCount: check.rejected.length, created, rejected: check.rejected });
  });

  app.get('/api/admin/school/questions/export', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const csv = schoolStore.exportCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lulusaja-sekolah-bank.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  });

  app.post('/api/admin/school/taxonomy', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const saved = schoolStore.updateTaxonomyOverride(req.body || {}, authCtx.user.email || authCtx.user.uid);
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.post('/api/admin/school/teachers', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const saved = schoolStore.authorizeTeacher(req.body || {}, authCtx.user.email || authCtx.user.uid);
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.post('/api/admin/school/reports/:id/resolve', rejectCrossSiteMutation, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const updated = schoolStore.resolveReport(
      String(req.params.id || ''),
      String((req.body && req.body.status) || 'resolved'),
      String((req.body && req.body.note) || ''),
      authCtx.user.email || authCtx.user.uid
    );
    if (!updated) return res.status(404).json({ ok: false, error: 'Laporan tidak ditemukan.' });
    res.json({ ok: true, report: updated });
  });

  // =========================================================================
  // Phase 07.5 — Results Center, Exam History, Real A4 PDF & Admin Reports
  // =========================================================================
  const pdfLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: Number(options.pdfRateLimitMax) || 20,
  });

  async function resolveResultsOwner(req) {
    const { isPremium, user } = await resolveLearnerEntitlement(req);
    if (user && user.uid) {
      return { ownerUid: user.uid, displayName: user.name || 'Peserta LulusAja', isPremium, isAdmin: Boolean(user.isAdmin), user };
    }
    const cid = String(req.headers['x-la-client'] || req.query.clientId || '').trim();
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(cid)) {
      return { ownerUid: `anon_${cid}`, displayName: 'Peserta Tamu', isPremium: false, isAdmin: false, user: null };
    }
    return { ownerUid: '', displayName: '', isPremium: false, isAdmin: false, user: null };
  }

  app.get('/api/results/summary', async (req, res) => {
    const { ownerUid } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const prog = ['cpns', 'pppk', 'school'].includes(req.query.program) ? req.query.program : 'cpns';
    const summary = resultsStore.getDashboardSummary(ownerUid, prog);
    res.json({ ok: true, summary });
  });

  app.get('/api/results/attempts', async (req, res) => {
    const { ownerUid } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const data = resultsStore.listUserAttempts(ownerUid, {
      program: req.query.program,
      category: req.query.category,
      mode: req.query.mode,
      range: req.query.range,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search,
      sort: req.query.sort,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    res.json({ ok: true, ...data });
  });

  app.get('/api/results/attempts/:id', async (req, res) => {
    const { ownerUid, isAdmin, isPremium } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const detail = resultsStore.getAttemptDetail(ownerUid, String(req.params.id || ''), { isAdmin });
    if (!detail.ok) return res.status(detail.status || 404).json(detail);
    res.json({ ...detail, isPremium });
  });

  app.post('/api/results/compare', rejectCrossSiteMutation, async (req, res) => {
    const { ownerUid, isAdmin } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const attemptIds = Array.isArray(req.body && req.body.attemptIds) ? req.body.attemptIds : [];
    const comparison = resultsStore.compareAttempts(ownerUid, attemptIds, { isAdmin });
    if (!comparison.ok) return res.status(comparison.status || 400).json(comparison);
    res.json(comparison);
  });

  // Phase 08.4 — Advanced Deterministic Analytics, Mistake Notebook & Study Plans
  app.get('/api/results/analytics', async (req, res) => {
    const { ownerUid, isPremium } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const prog = normalizeProgram(req.query.program || 'cpns');
    const range = String(req.query.range || 'all').trim();
    const data = analyticsService.buildAdvancedAnalytics({ ownerUid, program: prog, range, isPremium });
    res.json(data);
  });

  app.get('/api/results/mistakes', async (req, res) => {
    const { ownerUid } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const data = analyticsService.listMistakes(ownerUid, {
      program: req.query.program ? normalizeProgram(req.query.program) : '',
      category: req.query.category || 'all',
      topic: req.query.topic || 'all',
      difficulty: req.query.difficulty || 'all',
      status: req.query.status || 'all',
      date: req.query.date || '',
      search: req.query.search || '',
      includePartial: req.query.includePartial !== '0',
    });
    res.json({ ok: true, ...data });
  });

  app.post('/api/results/mistakes/:questionId/status', rejectCrossSiteMutation, async (req, res) => {
    const { ownerUid } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const out = analyticsService.updateMistakeStatus(ownerUid, {
      program: normalizeProgram((req.body && req.body.program) || req.query.program || 'cpns'),
      questionId: String(req.params.questionId || ''),
      status: String((req.body && req.body.status) || 'perlu_diulang'),
    });
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.get('/api/results/plan', async (req, res) => {
    const { ownerUid, isPremium } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const prog = normalizeProgram(req.query.program || 'cpns');
    const plan = analyticsService.getPlan(ownerUid, prog, { isPremium });
    res.json({ ok: true, plan });
  });

  app.post('/api/results/plan', rejectCrossSiteMutation, async (req, res) => {
    const { ownerUid, isPremium } = await resolveResultsOwner(req);
    if (!ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
    const body = req.body || {};
    const out = analyticsService.savePlan(
      ownerUid,
      {
        program: normalizeProgram(body.program || 'cpns'),
        action: String(body.action || 'generate'),
        durationDays: body.durationDays,
        dailyMinutes: body.dailyMinutes,
        dayNumber: body.dayNumber,
        completed: body.completed,
        status: body.status,
      },
      { isPremium }
    );
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  // Canonical metadata for public 3-question sample exercises (scores computed strictly server-side)
  const GUEST_SAMPLE_DEFS = {
    cpns: {
      title: 'Latihan Gratis CPNS (3 Soal Contoh)',
      questions: [
        { category: 'TWK · Kesetaraan', optCount: 5, best: 1, tip: 'Cari hambatan yang belum diatasi.' },
        { category: 'TIU · Membaca angka', optCount: 5, best: 3, tip: 'Periksa penyebut sebelum membandingkan angka.' },
        { category: 'TKP · Prioritas kerja', optCount: 5, best: 2, weights: [3, 2, 5, 1, 4], tip: 'Periksa siapa yang terkena dampak keputusan.' },
      ],
    },
    pppk: {
      title: 'Latihan Gratis PPPK (3 Soal Contoh)',
      questions: [
        { category: 'Manajerial · Pembagian tugas', optCount: 3, best: 0, tip: 'Bedakan penyebab masalah dari gejalanya.' },
        { category: 'Sosial kultural · Akses informasi', optCount: 3, best: 2, tip: 'Cocokkan indikator dengan hasil yang ingin dicapai.' },
        { category: 'Wawancara · Tanggung jawab', optCount: 3, best: 1, tip: 'Gunakan contoh nyata dan jelaskan peranmu.' },
      ],
    },
    school: {
      title: 'Latihan Gratis Sekolah Kelas 5 SD/MI (3 Soal Contoh)',
      questions: [
        { category: 'Bahasa Indonesia · Tujuan', optCount: 3, best: 2, tip: 'Tandai kata yang menunjukkan tujuan.' },
        { category: 'Matematika · Pecahan', optCount: 3, best: 0, tip: 'Periksa apakah yang ditanyakan bagian atau sisanya.' },
        { category: 'Membaca data · Perubahan', optCount: 3, best: 1, tip: 'Pilih dua angka yang sesuai dengan pertanyaan.' },
      ],
    },
  };

  function buildGuestPracticeAttempt({ program, answers, retry = false, originalScore = null, durationSec = 0 }) {
    const def = GUEST_SAMPLE_DEFS[program];
    const safeAnswers = Array.isArray(answers) ? answers : [];
    const safeDur = Number.isFinite(Number(durationSec)) ? Math.max(0, Math.min(7200, Math.round(Number(durationSec)))) : 0;

    let correctCount = 0;
    let answeredCount = 0;
    let totalScore = 0;
    let maxPossible = 0;
    const categories = [];
    const questionSummary = [];
    const strengths = [];
    const weaknesses = [];

    for (let i = 0; i < def.questions.length; i++) {
      const q = def.questions[i];
      const rawAns = safeAnswers[i];
      const picked = Number.isInteger(rawAns) && rawAns >= 0 && rawAns < q.optCount ? rawAns : null;
      const isWeighted = Array.isArray(q.weights);
      const qMax = isWeighted ? Math.max(...q.weights) : 1;
      let qScore = 0;
      const isBest = picked === q.best;

      if (picked !== null) {
        answeredCount += 1;
        qScore = isWeighted ? Number(q.weights[picked]) || 0 : isBest ? 1 : 0;
      }
      if (isBest) {
        correctCount += 1;
        strengths.push(`${q.category} (Pilihan terbaik)`);
      } else {
        weaknesses.push(`${q.category}: ${q.tip}`);
      }

      totalScore += qScore;
      maxPossible += qMax;
      const pct = qMax > 0 ? Math.round((qScore / qMax) * 100) : 0;

      categories.push({
        category: q.category,
        score: qScore,
        maxScore: qMax,
        pct,
        answered: picked === null ? 0 : 1,
        highestChoiceCount: isBest ? 1 : 0,
        isWeighted,
      });

      questionSummary.push({
        no: i + 1,
        category: q.category,
        pickedLabel: picked === null ? 'Kosong' : `Opsi ${String.fromCharCode(65 + picked)}`,
        bestLabel: `Opsi ${String.fromCharCode(65 + q.best)}`,
        statusLabel: isBest ? 'Tepat' : picked === null ? 'Kosong' : isWeighted ? 'Skor Parsial' : 'Perlu Diulang',
        scoreLabel: isWeighted ? `${qScore}/${qMax}` : isBest ? '1/1' : '0/1',
        isBest,
      });
    }

    const percentage = maxPossible > 0 ? Math.round((totalScore / maxPossible) * 100) : 0;
    const nowIso = new Date().toISOString();
    const wibDay = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const retryNote =
      retry && Number.isInteger(originalScore) && originalScore >= 0 && originalScore <= 3
        ? ` (Setelah latihan ulang; hasil awal ${originalScore}/3 tepat.)`
        : '';

    return {
      id: `TAMU-${program.toUpperCase()}-${wibDay.replace(/-/g, '')}`,
      attemptNumber: retry ? 2 : 1,
      program,
      title: `${def.title}${retry ? ' — Latihan Ulang' : ''}`,
      displayName: 'Peserta Tamu (Latihan Publik)',
      dayKey: wibDay,
      createdAt: nowIso,
      totalScore,
      maxPossible,
      percentage,
      answeredCount,
      correctCount,
      unansweredCount: Math.max(0, def.questions.length - answeredCount),
      durationSec: safeDur,
      isGuestPractice: true,
      isPublicSample: true,
      categories,
      questionSummary,
      strengths: strengths.length ? strengths : ['Kamu sudah berani mencoba soal latihan gratis — langkah awal yang baik!'],
      weaknesses: weaknesses.length ? weaknesses : ['Semua pilihan pada sesi contoh ini sudah tepat.'],
      recommendation:
        (weaknesses.length
          ? 'Pelajari kembali alasan setiap opsi pada halaman pembahasan, lalu ulangi soal yang belum tepat.'
          : 'Mantap! Lanjutkan dengan soal yang lebih beragam dan simpan progresmu secara permanen.') +
        retryNote +
        ' Daftar akun gratis di LulusAja untuk menyimpan riwayat ujian, memantau grafik perkembangan, dan mengunduh rapor lengkap.',
    };
  }

  // Real downloadable A4 PDF report for public guest sample practice (no registration required)
  app.post('/api/reports/guest-pdf', async (req, res) => {
    if (!pdfLimiter((req.ip || 'unknown') + ':guest-pdf')) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan PDF. Coba lagi sebentar.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const program = String(body.program || '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(GUEST_SAMPLE_DEFS, program)) {
      return res.status(400).json({ ok: false, error: 'Program latihan tamu tidak valid.' });
    }
    if (!Array.isArray(body.answers) || body.answers.length > 10) {
      return res.status(400).json({ ok: false, error: 'Format jawaban latihan tidak valid.' });
    }

    const bw = body.bw === true || body.bw === '1' || body.bw === 'true';
    const guestAttempt = buildGuestPracticeAttempt({
      program,
      answers: body.answers,
      retry: Boolean(body.retry),
      originalScore: Number.isInteger(body.originalScore) ? body.originalScore : null,
      durationSec: body.durationSec,
    });

    try {
      const pdfBuf = await generateReportPdf({
        reportType: 'ringkasan',
        attempt: guestAttempt,
        displayName: 'Peserta Tamu (Latihan Publik)',
        program,
        bw,
      });
      const filename = `LulusAja_Latihan_Tamu_${program.toUpperCase()}_${guestAttempt.dayKey}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(pdfBuf);
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Gagal membuat PDF latihan tamu.' });
    }
  });

  // Public clearly-watermarked demonstration sample PDF (never real user data)
  app.get('/api/reports/sample-pdf', async (req, res) => {
    if (!pdfLimiter((req.ip || 'unknown') + ':sample-pdf')) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan PDF. Coba lagi sebentar.' });
    }
    try {
      const bw = req.query.bw === '1' || req.query.bw === 'true';
      const pdfBuf = await generateReportPdf({
        reportType: req.query.type === 'ringkasan' ? 'ringkasan' : 'lengkap',
        attempt: DEMO_SAMPLE_ATTEMPT,
        comparableHistory: DEMO_COMPARABLE_HISTORY,
        studyPlan7Days: buildDeterministic7DayPlan('cpns', ['TWK · Pilar Negara', 'TIU · Numerik']),
        displayName: DEMO_SAMPLE_ATTEMPT.displayName,
        program: 'cpns',
        bw,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="LulusAja_Contoh_Rapor_CPNS_Demo.pdf"');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(pdfBuf);
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Gagal membuat contoh PDF.' });
    }
  });

  // Dedicated Phase 08 "Rapor Belajar LulusAja" A4 School PDF (zero CPNS/PPPK formulas)
  app.get('/api/reports/school-pdf', async (req, res) => {
    if (!pdfLimiter((req.ip || 'unknown') + ':school-pdf')) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan PDF. Coba lagi sebentar.' });
    }
    const { key, user } = await resolveSchoolUserKey(req);
    const requestedStudentUid = String(req.query.studentUid || '').trim();
    let targetKey = key;
    let studentName = (user && user.name) || '';

    if (requestedStudentUid) {
      if (!user || !user.uid) {
        return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
      }
      const isSelf = requestedStudentUid === user.uid;
      const isAdmin = Boolean(user.isAdmin || user.isOwner);
      const isGuardian = schoolStore.isGuardianOfStudent(user.uid, requestedStudentUid);
      if (!isSelf && !isAdmin && !isGuardian) {
        return res.status(403).json({ ok: false, error: 'Akses rapor siswa ini ditolak.' });
      }
      targetKey = `uid_${requestedStudentUid}`;
      studentName = isSelf ? studentName : '';
    }

    const period = ['semua', 'mingguan', 'bulanan'].includes(String(req.query.period || ''))
      ? String(req.query.period)
      : 'semua';
    const bw = req.query.bw === '1' || req.query.bw === 'true';

    try {
      const report = schoolStore.buildSchoolReportPayload(targetKey, { studentName, period });
      const pdfBuf = await generateSchoolReportPdf({ report, bw });
      const filename = `Rapor_Belajar_LulusAja_${period}_${report.generatedDayKey}${bw ? '_BW' : ''}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(pdfBuf);
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Gagal membuat PDF Rapor Belajar LulusAja.' });
    }
  });

  // Authenticated & entitlement-gated downloadable A4 PDF report endpoint
  app.get('/api/reports/pdf', async (req, res) => {
    if (!pdfLimiter((req.ip || 'unknown') + ':pdf')) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan PDF. Coba lagi beberapa saat lagi.' });
    }
    const { ownerUid, displayName, isPremium, isAdmin } = await resolveResultsOwner(req);
    if (!ownerUid) {
      return res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu untuk mengunduh rapor PDF.' });
    }

    const reportType = String(req.query.type || 'ringkasan').trim();
    const attemptId = String(req.query.attemptId || '').trim();
    const bw = req.query.bw === '1' || req.query.bw === 'true';
    const program = ['cpns', 'pppk', 'school'].includes(req.query.program) ? req.query.program : 'cpns';

    const entitlement = checkReportEntitlement(reportType, isPremium || isAdmin);
    if (!entitlement.allowed) {
      resultsStore.logReportEvent({ uid: ownerUid, reportType, attemptId, program, ok: false, status: 403, reason: 'PREMIUM_REQUIRED' });
      return res.status(403).json(entitlement);
    }

    try {
      let attempt = null;
      let comparableHistory = [];
      let periodSummary = null;
      let comparisonData = null;
      let targetProgram = program;
      let dateKey = '';

      if (reportType === 'perbandingan') {
        const ids = String(req.query.ids || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const comp = resultsStore.compareAttempts(ownerUid, ids, { isAdmin });
        if (!comp.ok) {
          resultsStore.logReportEvent({ uid: ownerUid, reportType, attemptId: ids.join(','), program, ok: false, status: comp.status || 400, reason: comp.error });
          return res.status(comp.status || 400).json(comp);
        }
        comparisonData = comp;
        targetProgram = comp.program;
        dateKey = (comp.latest && comp.latest.dayKey) || '';
      } else if (reportType === 'mingguan' || reportType === 'bulanan') {
        periodSummary = resultsStore.buildPeriodSummary(ownerUid, {
          program: req.query.program || '',
          periodDays: reportType === 'mingguan' ? 7 : 30,
        });
        dateKey = periodSummary.periodEndKey;
      } else {
        if (!attemptId) {
          resultsStore.logReportEvent({ uid: ownerUid, reportType, attemptId: '', program, ok: false, status: 400, reason: 'MISSING_ATTEMPT_ID' });
          return res.status(400).json({ ok: false, error: 'Pilih percobaan ujian terlebih dahulu.' });
        }
        const detail = resultsStore.getAttemptDetail(ownerUid, attemptId, { isAdmin });
        if (!detail.ok) {
          resultsStore.logReportEvent({ uid: ownerUid, reportType, attemptId, program, ok: false, status: detail.status || 404, reason: detail.error });
          return res.status(detail.status || 404).json(detail);
        }
        attempt = detail.attempt;
        comparableHistory = detail.comparableHistory;
        targetProgram = attempt.program;
        dateKey = attempt.dayKey;
      }

      const studyPlan =
        reportType === 'lengkap' && attempt
          ? analyticsService.getPlan(ownerUid, attempt.program, { isPremium: isPremium || isAdmin })
          : null;
      const studyPlan7Days =
        reportType === 'lengkap' && attempt
          ? buildDeterministic7DayPlan(
              attempt.program,
              (attempt.weaknesses || []).map((w) => String(w).split(' (')[0])
            )
          : [];
      const includeReview = req.query.includeReview === '1' || req.query.includeReview === 'true';
      const reviewItems =
        reportType === 'lengkap' && includeReview && attempt && Array.isArray(attempt.answers)
          ? attempt.answers.slice(0, 20).map((a) => ({
              questionId: a.questionId,
              category: a.category,
              score: a.score,
              maxScore: a.maxScore,
              isCorrect: a.isCorrect,
              unanswered: a.unanswered,
              prompt: `Soal ${a.questionId} (${a.subcategory || a.category})`,
              explanation: a.isCorrect ? 'Jawaban tepat / skor maksimal.' : 'Tinjau ulang pembahasan lengkap pada Buku Kesalahan.',
            }))
          : [];

      const pdfBuf = await generateReportPdf({
        reportType,
        attempt,
        comparableHistory,
        periodSummary,
        comparisonData,
        studyPlan,
        studyPlan7Days,
        reviewItems,
        displayName: displayName || (attempt && attempt.displayName) || 'Peserta LulusAja',
        program: targetProgram,
        bw,
      });

      const filename = buildReportFilename({ reportType, program: targetProgram, dateKey, attemptId });
      resultsStore.logReportEvent({ uid: ownerUid, reportType, attemptId, program: targetProgram, ok: true, status: 200 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(pdfBuf);
    } catch (err) {
      resultsStore.logReportEvent({ uid: ownerUid, reportType, attemptId, program, ok: false, status: 500, reason: (err && err.message) || 'PDF_ERROR' });
      res.status(500).json({ ok: false, error: 'Gagal membuat file PDF. Silakan coba lagi.' });
    }
  });

  // Super Admin Reporting & Analytics APIs (strict RBAC + formula-safe CSV + audit)
  app.get('/api/admin/reports/overview', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const overview = resultsStore.buildAdminReportsOverview({
      program: req.query.program,
      range: req.query.range || 'all',
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search,
      mode: req.query.mode,
    });
    res.json({ ok: true, ...overview });
  });

  app.get('/api/admin/reports/export', async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    const csv = resultsStore.buildAdminReportsCsv({
      program: req.query.program,
      range: req.query.range || 'all',
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search,
      mode: req.query.mode,
    });
    logAudit({ event: 'admin_reports_export', actor: authCtx.user.uid, ok: true });
    await recordFirestoreAudit(authCtx, 'reports_csv_export', 'results', 'ok', `prog:${req.query.program || 'all'}`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lulusaja-laporan-hasil.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  });

  // Persistent Firestore-backed learning sync endpoints (strictly owner-scoped)
  app.get('/api/sync/:collection', async (req, res) => {
    const col = req.params.collection === 'mistakes' ? 'mistakeNotes' : req.params.collection === 'daily' ? 'dailyProgress' : req.params.collection;
    if (!['bookmarks', 'mistakeNotes', 'dailyProgress'].includes(col)) {
      return res.status(404).json({ ok: false, error: 'Koleksi tidak tersedia.' });
    }
    if (!repository) {
      return res.status(503).json({ ok: false, error: 'Penyimpanan persisten belum dikonfigurasi.' });
    }
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const result = await repository.list(col, {
        idToken: authCtx.token,
        ownerId: authCtx.user.uid,
        pageSize: Math.min(Number(req.query.pageSize) || 50, 100),
      });
      res.json({ ok: true, items: result.docs, nextPageToken: result.nextPageToken });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal memuat data.' });
    }
  });

  app.post('/api/sync/bookmarks', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const { program, questionId, note } = req.body || {};
      if (!['cpns', 'pppk', 'school'].includes(program) || !isValidDocId(questionId)) {
        return res.status(400).json({ ok: false, error: 'Data bookmark tidak valid.' });
      }
      const docId = `${authCtx.user.uid}_${program}_${questionId}`.slice(0, 128);
      await repository.put(
        'bookmarks',
        docId,
        {
          ownerId: authCtx.user.uid,
          program,
          questionId,
          note: String(note || '').slice(0, 500),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        { idToken: authCtx.token, serverTimestampFields: ['createdAt', 'updatedAt'] }
      );
      res.json({ ok: true, id: docId });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menyimpan bookmark.' });
    }
  });

  app.delete('/api/sync/bookmarks/:id', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    const docId = String(req.params.id || '');
    if (!isValidDocId(docId)) return res.status(400).json({ ok: false, error: 'ID tidak valid.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const existing = await repository.get('bookmarks', docId, { idToken: authCtx.token });
      if (!existing) return res.status(404).json({ ok: false, error: 'Bookmark tidak ditemukan.' });
      if (existing.data.ownerId !== authCtx.user.uid && !authCtx.user.isAdmin) {
        return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
      }
      await repository.delete('bookmarks', docId, { idToken: authCtx.token });
      res.json({ ok: true, deleted: true });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menghapus bookmark.' });
    }
  });

  app.post('/api/sync/mistakes', rejectCrossSiteMutation, async (req, res) => {
    if (!repository) return res.status(503).json({ ok: false, error: 'Penyimpanan belum dikonfigurasi.' });
    try {
      const authCtx = await resolveRequestAuth(req, { required: true });
      const { program, questionId, category, note, resolved } = req.body || {};
      if (!['cpns', 'pppk', 'school'].includes(program) || !isValidDocId(questionId)) {
        return res.status(400).json({ ok: false, error: 'Data catatan kesalahan tidak valid.' });
      }
      const docId = `${authCtx.user.uid}_${program}_${questionId}`.slice(0, 128);
      await repository.put(
        'mistakeNotes',
        docId,
        {
          ownerId: authCtx.user.uid,
          program,
          questionId,
          category: String(category || 'Umum').slice(0, 32),
          note: String(note || '').slice(0, 1000),
          resolved: Boolean(resolved),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        { idToken: authCtx.token, serverTimestampFields: ['createdAt', 'updatedAt'] }
      );
      res.json({ ok: true, id: docId });
    } catch (err) {
      res.status(err.status || 500).json({ ok: false, error: err.message || 'Gagal menyimpan catatan.' });
    }
  });

  async function handleOAuthExchange(code, state) {
    const cfg = gas.context.laOauth_();
    const stage = gas.getStage();
    if (!cfg || typeof code !== 'string' || !code || code.length > 4096 || !/^[-a-f0-9]{72}$/.test(state)) {
      throw new Error('Sesi login tidak valid.');
    }
    const stateKey = 'la-state-' + stage + ':' + state;
    if (!gas.cache.get(stateKey)) {
      throw new Error('Silakan masuk kembali.');
    }
    gas.cache.remove(stateKey);

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.client,
        client_secret: cfg.secret,
        redirect_uri: cfg.uri,
        grant_type: 'authorization_code',
        code,
      }),
    });
    if (!tokenRes.ok) throw new Error('Google belum menyetujui login.');
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) throw new Error('Login belum selesai.');

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: 'Bearer ' + tokenData.access_token },
    });
    if (!infoRes.ok) throw new Error('Identitas tidak dapat diverifikasi.');
    const profile = await infoRes.json();
    if (!profile.sub || !profile.email || profile.email_verified !== true || (!profile.email.endsWith('@gmail.com') && !profile.hd)) {
      throw new Error('Gunakan Gmail atau akun Google Workspace terverifikasi.');
    }
    const sid = gas.context.Utilities.getUuid() + gas.context.Utilities.getUuid();
    gas.cache.put('la-session-' + stage + ':' + sid, profile.email.toLowerCase(), 10800);
    return sid;
  }

  app.post('/api/rpc/:name', rejectCrossSiteMutation, async (req, res) => {
    const fnName = req.params.name;
    if (!ALLOWED_RPC.has(fnName)) {
      return res.status(404).json({ ok: false, error: 'Fungsi tidak tersedia.' });
    }

    const clientIp = req.ip || 'unknown';
    const limiter = SENSITIVE_RPC.has(fnName) ? authLimiter : generalLimiter;
    if (!limiter(clientIp + ':' + (SENSITIVE_RPC.has(fnName) ? fnName : 'rpc'))) {
      return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan. Coba beberapa saat lagi.' });
    }

    if (!req.body || typeof req.body !== 'object' || !Array.isArray(req.body.args) || req.body.args.length > 6) {
      return res.status(400).json({ ok: false, error: 'Format permintaan tidak valid.' });
    }

    const args = req.body.args;
    const portalAction = fnName === 'laPortal' && typeof args[0] === 'string' ? args[0] : '';
    const shouldAudit =
      SENSITIVE_RPC.has(fnName) ||
      fnName === 'laLogout' ||
      AUDITED_PORTAL_ACTIONS.has(portalAction);

    // If a Bearer token is supplied, it MUST verify cryptographically.
    let authCtx = null;
    try {
      authCtx = await resolveRequestAuth(req, { required: false });
    } catch (authErr) {
      if (shouldAudit) {
        logAudit({ rpc: fnName, action: portalAction || undefined, ok: false, reason: 'invalid_token' });
      }
      return res.status(authErr.status || 401).json({
        ok: false,
        error: authErr.message || 'Sesi autentikasi tidak valid.',
      });
    }

    // Explicit server-side owner check before touching privileged runtime actions.
    if (
      (OWNER_ONLY_PORTAL_ACTIONS.has(portalAction) || fnName === 'laWriteProbe') &&
      (!authCtx || !authCtx.user.isOwner)
    ) {
      logAudit({
        rpc: fnName,
        action: portalAction || undefined,
        actor: authCtx ? authCtx.user.uid : 'anon',
        ok: false,
        reason: 'owner_required',
      });
      return res.status(403).json({ ok: false, error: 'Akses khusus pemilik.' });
    }

    // Explicit server-side price guard: block retired Max orders cleanly.
    if (fnName === 'laPortal' && portalAction === 'order' && args[1] && typeof args[1] === 'object') {
      const check = computeOrderPrice('cpns', args[1].pack);
      if (args[1].pack === 'max01' && !check.allowed) {
        return res.status(400).json({ ok: false, error: check.reason });
      }
    }

    try {
      let result;
      if (fnName === 'getPublicConfig') {
        result = getPublicConfig();
      } else if (fnName === 'laExchange') {
        result = await handleOAuthExchange(args[0], args[1]);
      } else {
        const fn = gas.context[fnName];
        if (typeof fn !== 'function') {
          return res.status(404).json({ ok: false, error: 'Fungsi tidak ditemukan.' });
        }
        try {
          if (authCtx && authCtx.user && authCtx.user.emailVerified) {
            gas.setVerifiedIdentity(authCtx.user);
          } else {
            gas.clearIdentity();
          }
          result = fn.apply(gas.context, args);
        } finally {
          gas.clearIdentity();
        }
      }
      if (shouldAudit) {
        logAudit({
          rpc: fnName,
          action: portalAction || undefined,
          actor: authCtx ? authCtx.user.uid : 'anon',
          ok: true,
        });
        recordFirestoreAudit(authCtx, portalAction || fnName, '', 'ok', `schema:${SCHEMA_VERSION}`);
      }
      res.json({ ok: true, result });
    } catch (err) {
      const message = err && err.message ? err.message : 'Terjadi kesalahan.';
      if (shouldAudit) {
        logAudit({
          rpc: fnName,
          action: portalAction || undefined,
          actor: authCtx ? authCtx.user.uid : 'anon',
          ok: false,
          reason: message.slice(0, 120),
        });
        recordFirestoreAudit(authCtx, portalAction || fnName, '', 'error', message.slice(0, 120));
      }
      res.status(400).json({ ok: false, error: message });
    }
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'LulusAja 2.0',
      stage: gas.getStage(),
      persistenceMode: repository ? repository.mode : 'in-memory-preview',
      firebaseConfigured: Boolean(firebaseCfg && projectId),
      projectId: projectId || null,
      databaseId: projectId ? databaseId : null,
      merchantNmid: MERCHANT.nmid,
      oauthConfigured: Boolean(gas.context.laOauth_()),
    });
  });

  function renderPage(req, res) {
    try {
      const query = Object.assign({}, req.query);
      if (req.path === '/peserta' && !query.preview) query.preview = 'peserta';
      if (req.path === '/gratis' && !query.preview) query.preview = 'gratis';

      const isPeserta =
        query.preview === 'peserta' ||
        (query.state && (query.code || query.error) && gas.context.laOauth_());
      const isGratis = query.preview === 'gratis';

      let html;
      if (isPeserta) {
        html = injectBeforeScripts(gas.context.doGet({ parameter: query }).getContent(), GAS_CLIENT_SHIM);
      } else if (isGratis) {
        html = enhanceGratisHtml(gas.context.doGet({ parameter: query }).getContent());
      } else {
        if (!indexCache.html) {
          indexCache.html = repairAndCompactIndexHtml(gas.context.doGet({ parameter: query }).getContent());
        }
        html = indexCache.html;
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(html);
    } catch (err) {
      console.error('Render error:', err);
      res.status(500).send('Terjadi kesalahan memuat halaman.');
    }
  }

  // =========================================================================
  // Phase 08.1–08.3 — Unified Navigation, Dashboard, Learning, Practice & Exam APIs
  // =========================================================================
  async function resolveWorkspaceIdentity(req) {
    const ctx = await resolveLearnerEntitlement(req);
    if (ctx.user && ctx.user.uid) {
      return {
        ...ctx,
        ownerUid: ctx.user.uid,
        authenticated: true,
        role: ctx.user.role || 'participant',
        displayName: ctx.user.name || 'Peserta LulusAja',
      };
    }
    const bodyCid = req.body && req.body.clientId ? String(req.body.clientId) : '';
    const hdrCid = String(req.headers['x-la-client'] || req.query.clientId || bodyCid || '').trim();
    const ownerUid = /^[a-zA-Z0-9_-]{8,64}$/.test(hdrCid) ? `anon_${hdrCid}` : '';
    return {
      ...ctx,
      ownerUid,
      authenticated: false,
      role: 'guest',
      displayName: 'Peserta Latihan',
    };
  }

  app.get('/api/nav-config', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const program = normalizeProgram(req.query.program || 'cpns');
    const activeRoute = String(req.query.active || 'dashboard').trim();
    res.json({
      ok: true,
      ...buildNavigation({
        authenticated: id.authenticated,
        role: id.role,
        program,
        isPremium: id.isPremium,
        isOwner: Boolean(id.user && id.user.isOwner),
        isOwnerPremium: Boolean(id.isOwnerPremium),
        ownerClaimEligible: Boolean(id.user && id.user.ownerClaimEligible),
        ownerVerificationNeeded: Boolean(id.user && id.user.ownerVerificationNeeded),
        subscriptionLabel: id.subscriptionLabel || '',
        activeRoute,
      }),
    });
  });

  app.get('/api/workspace/onboarding', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.json({ ok: true, preferences: null, onboardingNeeded: false });
    const prefs = workspaceService.getPreferences(id.ownerUid);
    res.json({ ok: true, preferences: prefs, onboardingNeeded: !prefs.onboardingCompleted });
  });

  app.post('/api/workspace/onboarding', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk untuk menyimpan preferensi.' });
    const saved = workspaceService.savePreferences(id.ownerUid, req.body || {});
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.get('/api/entitlements', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const isOwnerPrem = Boolean(id.isOwnerPremium);
    const freeAllowance = isOwnerPrem
      ? { used: 0, limit: 10, remaining: 10, isExempt: true }
      : (id.ownerUid
          ? workspaceService.getFreeAllowance(id.ownerUid)
          : { used: 0, limit: 10, remaining: 10, isExempt: false });
    res.json({
      ok: true,
      authenticated: id.authenticated,
      isOwner: Boolean(id.user && id.user.isOwner),
      isAdmin: Boolean(id.user && (id.user.isAdmin || id.user.isOwner)),
      isOwnerPremium: isOwnerPrem,
      isPremium: Boolean(id.isPremium),
      subscriptionLabel: id.subscriptionLabel || '',
      ownerClaimEligible: Boolean(id.user && id.user.ownerClaimEligible),
      ownerVerificationNeeded: Boolean(id.user && id.user.ownerVerificationNeeded),
      pricingVersion: '2.0',
      freeAllowance,
      programs: id.programs,
      pricing: buildProgramPricing(pricingStore.getOverrides()),
    });
  });

  app.get('/api/workspace/bank-progress', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const program = normalizeProgram(req.query.program || 'cpns');
    const progEnt = id.programs && id.programs[program] ? id.programs[program].active : id.isPremium;
    const data = workspaceService.getBankProgress(id.ownerUid, {
      program,
      category: String(req.query.category || ''),
      topic: String(req.query.topic || ''),
      difficulty: String(req.query.difficulty || ''),
    });
    res.json({ ok: true, program, isPremium: Boolean(progEnt), ...data });
  });

  app.get('/api/workspace/adaptive-profile', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const program = normalizeProgram(req.query.program || 'cpns');
    const profile = workspaceService.getAdaptiveProfile(id.ownerUid, program);
    res.json({ ok: true, program, profile, freeAllowance: id.ownerUid ? workspaceService.getFreeAllowance(id.ownerUid) : { used: 0, limit: 10, remaining: 10 } });
  });

  app.get('/api/workspace/dashboard', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const program = normalizeProgram(req.query.program || 'cpns');
    const progEnt = id.programs && id.programs[program] ? id.programs[program] : { active: id.isPremium, expiresAt: null };
    const payload = workspaceService.buildDashboardPayload({
      ownerUid: id.ownerUid,
      displayName: id.displayName,
      program,
      isPremium: Boolean(progEnt.active),
      premiumUntil: progEnt.expiresAt || (id.user && id.user.premiumUntil ? id.user.premiumUntil : null),
    });
    const isOwnerPrem = Boolean(id.isOwnerPremium);
    if (isOwnerPrem && payload && payload.greeting) {
      payload.greeting.planLabel = id.subscriptionLabel || 'Premium Pemilik — Aktif';
    }
    res.json({
      ...payload,
      isOwner: Boolean(id.user && id.user.isOwner),
      isAdmin: Boolean(id.user && (id.user.isAdmin || id.user.isOwner)),
      isOwnerPremium: isOwnerPrem,
      isPremium: Boolean(progEnt.active),
      subscriptionLabel: id.subscriptionLabel || '',
      ownerClaimEligible: Boolean(id.user && id.user.ownerClaimEligible),
      ownerVerificationNeeded: Boolean(id.user && id.user.ownerVerificationNeeded),
      entitlements: id.programs,
      freeAllowance: isOwnerPrem
        ? { used: 0, limit: 10, remaining: 10, isExempt: true }
        : (id.ownerUid ? workspaceService.getFreeAllowance(id.ownerUid) : { used: 0, limit: 10, remaining: 10, isExempt: false }),
      programPricing: buildProgramPricing(pricingStore.getOverrides())[program],
    });
  });

  app.get('/api/workspace/materials', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const catalog = workspaceService.getMaterialsCatalog(id.ownerUid, {
      program: req.query.program || 'cpns',
      type: String(req.query.type || 'all'),
      category: String(req.query.category || ''),
      search: String(req.query.search || ''),
    });
    res.json(catalog);
  });

  app.post('/api/workspace/materials/progress', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi tidak tersedia.' });
    const saved = workspaceService.recordMaterialProgress(id.ownerUid, req.body || {});
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.get('/api/workspace/bookmarks', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.json({ ok: true, items: [] });
    const items = workspaceService.listBookmarks(id.ownerUid, {
      program: req.query.program ? normalizeProgram(req.query.program) : '',
      kind: String(req.query.kind || ''),
    });
    res.json({ ok: true, items });
  });

  app.post('/api/workspace/bookmarks', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi tidak tersedia.' });
    const saved = workspaceService.toggleBookmark(id.ownerUid, req.body || {});
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.get('/api/workspace/notes', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.json({ ok: true, items: [] });
    const items = workspaceService.listNotes(id.ownerUid, {
      program: req.query.program ? normalizeProgram(req.query.program) : '',
      kind: String(req.query.kind || ''),
    });
    res.json({ ok: true, items });
  });

  app.post('/api/workspace/notes', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi tidak tersedia.' });
    const saved = workspaceService.saveNote(id.ownerUid, req.body || {});
    if (!saved.ok) return res.status(400).json(saved);
    res.json(saved);
  });

  app.get('/api/workspace/exams', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    const program = normalizeProgram(req.query.program || 'cpns');
    const isProgPremium = Boolean(id.programs && id.programs[program] ? id.programs[program].active : id.isPremium);
    const catalog = workspaceService.getExamsCatalog(id.ownerUid, {
      program,
      isPremium: isProgPremium,
    });
    res.json(catalog);
  });

  app.post('/api/workspace/sessions/start', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Silakan masuk atau kirim clientId untuk memulai sesi.' });
    const program = normalizeProgram((req.body && req.body.program) || 'cpns');
    const isProgPremium = Boolean(id.programs && id.programs[program] ? id.programs[program].active : id.isPremium);
    const started = workspaceService.startSession(id.ownerUid, {
      ...(req.body || {}),
      program,
      isPremium: isProgPremium,
    });
    if (!started.ok) return res.status(started.status || 400).json(started);
    res.json(started);
  });

  app.get('/api/workspace/sessions/:id', async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const isAdmin = id.authenticated && ['owner', 'super_admin', 'admin'].includes(id.role);
    const out = workspaceService.getSession(id.ownerUid, String(req.params.id || ''), { isAdmin });
    if (!out.ok) return res.status(out.status || 404).json(out);
    res.json(out);
  });

  app.post('/api/workspace/sessions/:id/answer', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const out = workspaceService.submitAnswerInSession(id.ownerUid, String(req.params.id || ''), req.body || {});
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.post('/api/workspace/sessions/:id/flag', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const body = req.body || {};
    const out = workspaceService.toggleFlagInSession(id.ownerUid, String(req.params.id || ''), body.questionId, {
      flag: typeof body.flag === 'boolean' ? body.flag : undefined,
      clientOpId: body.clientOpId,
    });
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.post('/api/workspace/sessions/:id/navigate', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const out = workspaceService.navigateSession(id.ownerUid, String(req.params.id || ''), req.body || {});
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.post('/api/workspace/sessions/:id/sync', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const out = workspaceService.syncSessionBatch(id.ownerUid, String(req.params.id || ''), req.body || {});
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.post('/api/workspace/sessions/:id/abandon', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const out = workspaceService.abandonSession(id.ownerUid, String(req.params.id || ''));
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.post('/api/workspace/sessions/:id/finish', rejectCrossSiteMutation, async (req, res) => {
    const id = await resolveWorkspaceIdentity(req);
    if (!id.ownerUid) return res.status(401).json({ ok: false, error: 'Identitas sesi diperlukan.' });
    const out = workspaceService.finishSession(id.ownerUid, String(req.params.id || ''), { displayName: id.displayName });
    if (!out.ok) return res.status(out.status || 400).json(out);
    res.json(out);
  });

  app.get('/', renderPage);
  app.get('/peserta', renderPage);
  app.get('/gratis', renderPage);
  app.get('/dashboard', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
  });
  app.get('/belajar', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'belajar.html'));
  });
  app.get('/ujian', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'ujian.html'));
  });
  app.get('/akun', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'akun.html'));
  });
  app.get('/hasil', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'hasil.html'));
  });
  app.get('/latihan', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'latihan.html'));
  });
  app.get('/pppk', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'pppk.html'));
  });
  app.get('/sekolah', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'sekolah.html'));
  });
  app.get('/admin', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
  });
  app.get('/favicon.ico', (_req, res) => {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.sendFile(path.join(__dirname, 'public', 'assets', 'logos', 'favicon.svg'));
  });

  return { app, gas };
}

if (require.main === module) {
  const { app } = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`LulusAja 2.0 running on http://${HOST}:${PORT}`);
    console.log('Routes: / (Index.html), /?preview=peserta (LulusAjaV2.html), /?preview=gratis (LatihanGratis.html)');
  });
}

module.exports = { createApp, repairAndCompactIndexHtml, compactWhitespaceLines };
