# LulusAja CAT 3.0 — Implementation Report (Phase CAT 01–05)

**Date:** 2026-12-30  
**Scope:** CAT 01 (Autosave & Session Recovery), CAT 02 (Answer Controls & Question Navigation), CAT 03 (Premium Practice Experience), CAT 04 (Professional Exam & Tryout Experience), CAT 05 (Dashboard Visual Design System).  
**Status:** Implemented & verified within container constraints (no production deployment, no CAT 06 started).

## Strict Protection Compliance
- **Homepage (`/`):** Unchanged (`cat3-theme.css` verified **NOT** loaded on `/`).
- **14 Legacy Apps Script files (`SHA256SUMS`):** **14/14 OK** byte-for-byte untouched (including `LatihanGratis.html`).
- **Auth, Firebase project (`shining-airway-2c43l`), Owner UID, Super Admin, QRIS/pricing, question banks, scoring formulas, historical results:** Unchanged.
- **External AI APIs / new npm packages:** None added.

## Summary of Changes

### CAT 01 — Autosave & Session Recovery
- **Backend (`/lib/workspace-service.js`, `/server.js`):**
  - Added monotonic `revision`, `clearedIds`, `firstEvaluations` (immutable first-attempt practice map), `opIds` (`clientOpId` dedup, capped 200), `optionOrders`, `questionVersions`, `packageId`, `packageVersion`, `lastSyncedAt`.
  - Added optimistic concurrency check (`expectedRevision` → `409 STALE_REVISION` with sanitized latest state).
  - Added `POST /api/workspace/sessions/:id/navigate`, `/sync` (offline batch op replay with `clientOpId` dedup), and `/abandon` (practice-only; refuses active exams with `400`).
  - Preserved strict server-authoritative `deadlineAt` timer enforcement (`409 EXAM_EXPIRED` auto-finalizes once).
- **Client (`/public/assets/js/cat-storage.js`):**
  - `window.LulusAjaCatStorage`: two-layer persistence (IndexedDB `lulusaja_cat3` + `localStorage` fallback), strictly scoped by `${userScope}:${program}:${sessionId}`.
  - Offline operation queue (`enqueueOp`, `getQueuedOps`, `clearQueuedOps`) and active-exam key stripping.
  - Multi-tab lock via `BroadcastChannel('la_cat3_lock')` + `localStorage` heartbeat TTL.

### CAT 02 — Answer Controls & Question Navigation
- **Shared UI (`/public/assets/js/cat-ui.js`):**
  - Accessible radio semantics, SVG icons, `fmtTimerHMS`, honest save status pill (`Tersimpan`, `Menyimpan...`, `Offline — tersimpan di perangkat`, `Gagal menyimpan` + `Coba Lagi`), `showUndoToast` (~5.5s `Batalkan`), `openZoomDialog`, `computePaletteCounts`, `renderPaletteHtml` (live filter counts + CPNS `TWK/TIU/TKP` grouping + compact legend).
- Selecting an option never reveals keys, never locks the option, and never auto-advances.
- `Hapus Jawaban` clears the answer without affecting `Ragu-ragu`, persists cleared state, and triggers `Jawaban dihapus.` + `Batalkan`.

### CAT 03 — Premium Practice Experience
- **Guest Practice (`/public/assets/js/gratis-enhance.js`):**
  - Intercepts `[data-sample="start-*"]` in capture phase while leaving `LatihanGratis.html` untouched.
  - Compact header (`Latihan CPNS`, verified `20px` desktop / `17px` mobile), dual progress bar (position vs % answered), explicit `Periksa Jawaban`, expandable pembahasan accordions, `Coba Lagi` preserving immutable `firstChecked`, local refresh recovery with `"Lanjutkan sesi sebelumnya?"`, and 6 balanced result actions + B&W print + `/api/reports/guest-pdf`.
- **Authenticated Practice (`/public/latihan.html`, `/public/assets/js/latihan-app.js`):**
  - `practice-focus-mode` hides global sidebar/bottom nav, adds `#latResumeBanner`, `#latPaletteSheet`, `#latRestartDlg`, silent `checkNow: false` autosaves, explicit `Periksa Jawaban` with `isRetry: true` immutable first-attempt protection, offline queue flush via `/sync`, and diagram zoom modal.

### CAT 04 — Professional Exam & Tryout Experience
- **Exam Runner (`/public/ujian.html`, `/public/assets/js/ujian-app.js`):**
  - `exam-focus-mode` with desktop 72% / 28% collapsible sticky panel, mobile sticky bottom bar (`Sebelumnya | Nomor Soal | Lanjut`) + accessible bottom sheet palette (`env(safe-area-inset-bottom)`), `HH:MM:SS` tabular timer, non-intrusive 15m/5m/1m reminders.
  - `"Tinjau Jawabanmu"` review screen (`#ujReview`) with overlapping flag counts, clickable unanswered/flagged numbers, unsynced warning, and final confirm modal (`"Yakin ingin mengumpulkan ujian?"` / `"Setelah dikumpulkan, jawaban tidak dapat diubah kembali."`).
  - Zero keys, explanations, or `firstEvaluations` ever returned while exam is active.

### CAT 05 — Dashboard Visual Design System
- **Shared Theme (`/public/assets/css/cat3-theme.css`):**
  - Scoped design tokens loaded on `/dashboard`, `/latihan`, `/ujian`, `/belajar`, `/hasil`, `/akun`, `/sekolah`, and `/?preview=gratis` (NEVER on `/`).
  - Full `body.dark` dark mode equivalents and program accents (`la-prog-cpns`, `la-prog-pppk`, `la-prog-school`) applied via `app-nav.js`.
- **Dashboard Resume Priority (`/public/dashboard.html`, `/public/assets/js/dashboard-app.js`):**
  - Renders `activeExams` (`Kembali ke Ujian`) and `activePractices` (`Lanjutkan Latihan` / `Mulai Ulang` via `#dashAbandonDlg`) strictly scoped to `ownerUid`.

## Visual Fixes Made During Browser Critique
1. Overrode legacy `54px` `h1` from `LatihanGratis.html` inside active guest practice runner (`body.la-guest-cat3 #programPanel h1.cat-focus-title`) to `clamp(17px, 2vw, 20px)` — verified `20px` desktop, `17px` mobile.
2. Normalized `.la-guest-actions` / `.la-guest-btn` alignment and min-height on the 6-button guest result screen.

## Verification Summary
- **Checksums:** `sha256sum -c SHA256SUMS` — **14/14 OK**.
- **Syntax Checks:** `node --check` passed on all 10 edited/created JS files; `package.json` updated to include `cat-storage.js`, `cat-ui.js`, and `tests/cat-3.test.js`.
- **Automated Tests:** **97/97 PASS** (91 existing + 6 new CAT 3.0 suites in `tests/cat-3.test.js`).
- **Playwright (9 viewports: 320, 360, 390, 430, 768, 1024, 1366, 1440, 1920):**
  - `/?preview=gratis&program=cpns`: **0 overflow**, **0 console errors**, live TEST 01–04 recovery/change/clear/undo/flag/check/finish **PASS**.
  - `/dashboard?program=cpns` (light + real `Tema` button `body.dark`): **0 overflow**, **0 console errors**.
  - `/latihan?program=cpns`, `/ujian?program=cpns`, `/sekolah`: **0 overflow**, **0 console errors** on catalog/landing views.
- **Not Tested Live in Browser:** Authenticated active `/latihan` and `/ujian` runners (requires real Firebase user login credentials); backend/API contracts for those flows are fully verified in `tests/cat-3.test.js`.
