# Laporan Pengujian Autentikasi — LulusAja

**Tanggal:** 2026-12-29  
**Lingkungan Uji:** Unit/Integrasi lokal (Node.js `node:test`, token RS256 uji lokal, `MemoryTestRepository`) + Browser Playwright (`http://localhost:3000`).  
**Catatan Penting:** Pengujian otomatis **tidak** membuat akun di Firebase produksi dan **tidak** mengirim email sungguhan ke pengguna nyata.

---

## 1. Ringkasan Hasil Otomatis

- **Total Tes (`npm test`):** **89 / 89 PASS** (`0` gagal, `0` dilewati) — termasuk 5 suite tes baru di `tests/auth-urgent.test.js` dan seluruh 84 tes baseline sebelumnya.
- **Integritas File Legacy Apps Script (`sha256sum -c SHA256SUMS`):** **14 / 14 OK** (tidak ada file legacy yang diubah).
- **Build & Lint (`compile_applet`, `lint_applet`, ESLint `firestore.rules`):** **PASS**.
- **Syntax ESM `public/assets/js/firebase-client.js`:** **PASS**.

---

## 2. Rincian Status Per Skenario

| # | Skenario | Status | Catatan |
|---|---|---|---|
| 1 | Pemetaan error `auth/operation-not-allowed`, `auth/email-already-in-use`, `auth/invalid-credential`, dll. ke pesan Indonesia ramah | **PASS** | Teruji di `lib/auth-policy.js` & `firebase-client.js`; zero raw Firebase error leaked. |
| 2 | Validasi registrasi sederhana real-time (nama, email, sandi ≥8 + toggle + indikator, syarat; tanpa konfirmasi sandi & tanpa dropdown program) | **PASS** | Teruji di unit test & browser Playwright (`360×740`, `1440×900`): `#laRegPwd2: false`, `#laRegProgram: false`, tombol `"Buat Akun Gratis"` (`48px`), `overflowX: 0`. |
| 3 | Pendaftaran Email/Password instan nyata dengan akun produksi | **NOT TESTED** | Provider Email/Password **sudah aktif** di Firebase Console, kode & `firestore.rules` sudah di-deploy; uji interaktif pendaftaran akun nyata menunggu pengguna. |
| 4 | Login Email/Password nyata & checkbox **`Ingat Saya`** (`browserLocalPersistence` / `browserSessionPersistence`) | **PARTIAL** | Logika persistensi & UI teruji lokal (`1024×768`, `overflowX: 0`); uji akun nyata menunggu pengguna. |
| 5 | Kredensial salah / weak password / network error / too-many-requests | **PASS** | Teruji melalui pemetaan error lokal (`lib/auth-policy.js`). |
| 6 | Reset kata sandi anti-enumerasi | **PASS** | Pesan seragam *"Jika email terdaftar, kami telah mengirimkan tautan pemulihan kata sandi."* |
| 7 | Akses instan peserta biasa belum terverifikasi (`email_verified: false`) tanpa blokir HTTP 403 | **PASS** | `POST /api/auth/session`, `POST /api/profile/program`, `POST /api/learning/review`, `POST /api/sync/bookmarks`, `POST /api/sync/mistakes` mengembalikan HTTP `200` (`emailVerified: false`, `isOwner: false`, `isAdmin: false`, `isPremium: false`, kuota ≤10 soal CPNS). |
| 8 | Token kedaluwarsa ditolak dengan `TOKEN_EXPIRED` | **PASS** | HTTP `401` teruji di `tests/auth-urgent.test.js`. |
| 9 | Pemulihan profil `users/{uid}`, izin `lastLoginAt` & split `isVerified()` di `firestore.rules` + deploy live | **PASS** | ESLint `firestore.rules` 0 error; `fax.DeployRules` berhasil; tes integrasi `lastLoginAt` & pembatasan `isBootstrapOwner`/`isAdmin`/`paymentOrders`/`accountDeletionRequests` lulus. |
| 10 | Tolak manipulasi hak akses/langganan dari klien (`POST /api/profile`) | **PASS** | `role`, `isOwner`, `isAdmin`, `isPremium`, `subscription` dari body klien diabaikan/dihapus. |
| 11 | Tolak akses admin & hapus akun untuk peserta belum terverifikasi (`403`) | **PASS** | Teruji pada `GET /api/admin/status` dan `POST /api/profile/delete-request` (`403`) di `tests/auth-urgent.test.js` dan `tests/production.test.js`. |
| 12 | **Fail-closed** bila `LULUSAJA_OWNER_UID` kosong/belum diatur | **PASS** | Email pemilik terverifikasi tanpa UID terkonfigurasi tetap berstatus `participant`, non-owner, `403` di `/api/admin/status`. |
| 13 | Tolak pemilik dengan email belum terverifikasi atau UID tidak cocok | **PASS** | Teruji di unit test `resolveRole()` dan integrasi API (`unvOwnerTok` → `participant`, `isOwner: false`, `isPremium: false`, `403` di `/api/admin/status`). |
| 14 | Pemilik terverifikasi otomatis mendapat `super_admin` + **`"Premium Pemilik — Aktif"`** | **PASS** | Teruji di `/api/auth/session`, `/api/profile`, `/api/questions/public`, `/api/nav-config`, `/api/admin/status` tanpa dokumen `entitlements` manual. |
| 15 | Batas Free (≤10 soal unik CPNS) vs Premium aktif (>10 soal) | **PASS** | Teruji di `tests/auth-urgent.test.js`. |
| 16 | Tidak membocorkan `LULUSAJA_OWNER_UID` pada respons API | **PASS** | Hanya mengembalikan boolean `ownerUidConfigured`. |
| 17 | Login Google interaktif nyata & penautan Email/Password ke akun Google | **NOT TESTED** | Provider Google aktif & `linkEmailPasswordAccount` + fallback **`Buka di Jendela Baru`** siap; memerlukan interaksi popup akun Google pengguna nyata. |
| 18 | Responsivitas modal Register, Login, dan `/akun?tab=keamanan` (`360×740`, `390×844`, `1024×768`, `1440×900`) | **PASS** | Playwright: `overflowX: 0` di seluruh viewport, `hasRegPwd2: false`, `hasRegProgram: false`, `submitText: "Buat Akun Gratis"`, `submitHeight: 48`, **0 console error** (1 warning CDN Tailwind lama pada `/akun`). |
| 19 | Verifikasi Email Opsional di `Keamanan Akun` (`auth-ui.js` & `akun-app.js`) & navbar avatar dropdown | **PARTIAL** | Terimplementasi & lolos pemeriksaan statis/unit (`14/14 SHA256SUMS OK`); uji interaktif klik kirim verifikasi email menunggu login akun Firebase nyata. |
| 20 | Onboarding sambutan (`"Selamat datang di LulusAja! Akun kamu berhasil dibuat."` → `"Apa tujuan belajarmu?"`) | **PASS** | Terverifikasi di unit test statis (`auth-ui.js`) & logika prapilihan `?program=`; uji alur pasca-daftar nyata menunggu akun Firebase produksi. |

