# Laporan Verifikasi CAT 05.8 & Pricing 2.0 (`CAT_05_8_REPORT.md`)

**Tanggal:** 2026-12-30  
**Cakupan:** CAT 05.1–05.8 (Smart Question Rotation, Adaptive Difficulty, Spaced Repetition, Bank Progress) + Pricing 2.0 (`Rp50.000` CPNS/PPPK, `Rp100.000` Sekolah, kuota gratis lintas program 10 soal)

## 1. Ringkasan Eksekusi Otomatis
- **Unit & Integration Test (`npm test`):** **`106/106 PASS`, `0 fail`** (~4.3s), mencakup suite baru `tests/cat-05-8.test.js`:
  - Pricing 2.0 integer IDR (`cpns: 50000`, `pppk: 50000`, `school: 100000`), penghapusan paket `max01`, penerimaan nominal historis (`150000`, `100000`, `200000`, `15000`).
  - Integritas HTTP `POST /api/payments/orders`: anti-tamper nominal klien, penyimpanan `priceSnapshot` + `pricingVersion: '2.0'`, status awal `Menunggu`.
  - Entitlement independen per program (`cpns` / `pppk` / `school`) dan bypass pemilik terverifikasi.
  - Kuota gratis lintas program maksimal 10 soal unik (`403 FREE_LIMIT_REACHED`).
  - Uji wajib rotasi **100 soal, 3×10 sesi:** 30 ID soal unik tanpa tumpang tindih, pemulihan tengah Sesi 2, serta immutability Sesi 3 yang sudah selesai.
  - Pemberitahuan kekurangan soal baru jujur (`rotation.notice`: `"Tersedia X soal baru untuk kategori ini."`).
  - Pengacakan opsi aman (melewati phrasing bergantung posisi) dan pemetaan dua arah index ditampilkan ↔ asli.
  - Kesulitan adaptif (`minSample = 5`) dengan pengecualian kategori berbobot skala (TKP/Manajerial/Soskul/Wawancara).
  - Spaced repetition `[1, 3, 7, 14, 30]` hari WIB dan agregasi `Progres Bank Soal`.
- **Integritas File Warisan (`sha256sum -c SHA256SUMS`):** **`14/14 OK`** (seluruh berkas `.gs` & HTML legacy termasuk `LatihanGratis.html` utuh byte-for-byte).
- **Kompilasi Build (`compile_applet`):** **PASS** (diverifikasi ulang bersama `lint_applet`).

## 2. Verifikasi Browser Nyata (`playwright-cli`, Chromium Headless)
Dijalankan pada server lokal `http://localhost:3000`:
- **8 Viewport Responsif (`320, 360, 390, 430, 768, 1024, 1366, 1440px`):**
  - `/` — **ALL_OK** (0 overflow, 0 console/page error)
  - `/dashboard` (terang + `body.dark` pada 390px) — **ALL_OK** (0 overflow, panel lipat `"Progres Bank Soal"` menampilkan `206 Total Tersedia`, `206 Belum Dikerjakan`, `0 Sudah Pernah`, `0 Dikuasai`, `0 Perlu Ulasan`, filter & tombol aksi tampil rapi)
  - `/latihan` — **ALL_OK** (0 overflow)
  - `/ujian` — **ALL_OK** (0 overflow)
  - `/akun?tab=langganan` — **ALL_OK** (0 overflow, `Rp50.000` & `Rp100.000` tampil, tanpa `Rp150.000`)
- **Interaksi Tab Harga (`#paket` di `/`):**
  - Tab **CPNS:** `CPNS Premium`, `Rp50.000`, `Setara sekitar Rp1.667 per hari (30 hari)`, CTA `Aktifkan Premium CPNS` (`data-la-open-qris="cpns"`).
  - Tab **PPPK:** `PPPK Premium`, `Rp50.000`, `Setara sekitar Rp1.667 per hari (30 hari)`, CTA `Aktifkan Premium PPPK` (`data-la-open-qris="pppk"`).
  - Tab **Sekolah:** `Sekolah Premium`, `Rp100.000`, `Setara sekitar Rp3.333 per hari (30 hari)`, CTA `Aktifkan Premium Sekolah` (`data-la-open-qris="school"`).
  - `<details id="lhPriceMoreDetails">` (`"Lihat Semua Keuntungan"`) terbuka dan merender daftar lanjutan secara rapi.
  - Pemeriksaan kebocoran copy lama di DOM publik (`Rp150.000`, `Rp180.000`, `HEMAT Rp30.000`, `Hemat Rp30.000`, `Rp5.000/hari`, `Pro Max`): **0 temuan**.
- **Modal QRIS DANA Bisnis (dibuka dari CTA `Aktifkan Premium Sekolah`):**
  - Menampilkan `safrizal`, `NMID : ID1026521503486`, gambar QRIS aktif, nominal `Rp100.000`, `Setara sekitar Rp3.333 per hari (30 hari)`, tanpa nominal lama `Rp150.000`/`Rp180.000`.
- **Console / Page Errors:** **0 error** (hanya peringatan dev bawaan CDN Tailwind pada subhalaman).

## 3. Batasan Pengujian Jujur (*Live vs Mocked / NOT TESTED*)
- **Teruji Otomatis + Server Lokal Nyata:** rotasi soal, kuota 10 soal gratis lintas program, kalkulasi harga & anti-tamper, UI 8 viewport, modal QRIS, panel Progres Bank Soal.
- **Belum Diuji Langsung di Sesi Akun Nyata (NOT TESTED):** transaksi QRIS uang nyata & approval manual oleh pemilik di Firestore produksi, login akun pemilik nyata dengan `LULUSAJA_OWNER_UID` pada lingkungan produksi.
- **Catatan Keamanan Akun Pemilik:** Tidak ada kata sandi plaintext yang disimpan di kode, tes, maupun dokumentasi. Akses pemilik untuk `safrizalalal1998@gmail.com` tetap **fail-closed** melalui autentikasi Firebase nyata + `emailVerified === true` + env var `LULUSAJA_OWNER_UID`.
