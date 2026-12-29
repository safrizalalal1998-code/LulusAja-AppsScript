# LulusAja 2.0 — Phase 01 Report

**Tanggal:** 2026-12-28  
**Proyek Firebase:** `shining-airway-2c43l`  
**Status Phase 01:** **PARTIAL** (Seluruh kode autentikasi, registrasi, verifikasi email, lupa sandi, onboarding, profil saya, aturan Firestore, pengujian otomatis, dan uji responsif selesai; aktivasi produksi menunggu konfigurasi eksternal di Firebase Console & upgrade/MFA untuk fitur Admin SDK penuh).

## Hasil Utama
1. **Placeholder "Daftar Gratis" & "Masuk" Diganti Penuh**
   - `public/assets/js/auth-ui.js` mencegat tombol `[data-action="register"]`, `[data-action="login"]`, dan tombol mobile `Masuk Akun` di halaman utama `/`.
   - Tidak ada lagi pesan "pendaftaran segera tersedia" atau "fitur masuk sedang dikembangkan".
2. **Registrasi Email & Google (`Buat Akun LulusAja`)**
   - Kebijakan frasa sandi minimal **15 karakter** (mendukung Unicode & password manager), indikator kekuatan real-time, toggle lihat/sembunyikan, validasi konfirmasi sandi, ringkasan Syarat & Privasi inline, anti-double-submit, dan sanitasi nama.
   - Profil `users/{uid}` dibuat idempoten via Firebase UID dengan peran terkunci `participant`.
3. **Verifikasi Email & Pemulihan Akun**
   - Mengirim tautan verifikasi Firebase nyata dengan cooldown 60 detik, status refresh via `reload(user)`, tips folder Spam, dan akses latihan sampel gratis saat tertunda.
   - Alur `Lupa Kata Sandi?` memakai pesan konfirmasi generik (anti-enumerasi email), cooldown 60 detik, dan handler tautan `?mode=resetPassword&oobCode=...`.
4. **Onboarding & Profil Saya**
   - Pengguna baru diarahkan ke `"Apa tujuan belajarmu?"` (CPNS, PPPK Guru/Teknis/Kesehatan, Sekolah SD/MI, SMP/MTs, SMA/MA, SMK kelas 1–12).
   - Pengguna lama langsung masuk ke dashboard (`/?preview=peserta`) tanpa ditanya ulang.
   - Halaman `"Profil Saya"` memuat avatar/inisial, nama (dapat diedit), email + badge verifikasi, program belajar, status/masa aktif langganan, tanggal daftar, ganti kata sandi (reautentikasi), penautan Google berbasis bukti kepemilikan, permintaan penghapusan akun (wajib *recent auth*), logout, dan pintu masuk Super Admin khusus `isOwner`.
5. **Firebase Security Rules & Otorisasi Pemilik**
   - `firestore.rules` diperbarui (menambahkan `accountDeletionRequests` & mengizinkan pembuatan profil awal sebelum verifikasi dengan `role` terkunci `participant`/`student`, sementara seluruh data terproteksi tetap mewajibkan `isVerified()`).
   - Lolos ESLint (0 error) dan sudah dideploy melalui `fax.DeployRules`.
   - Server mendukung `LULUSAJA_OWNER_UID` (alias kompatibel `LA_OWNER_UID`), menolak spoofing email belum terverifikasi, menolak non-admin dengan HTTP `403`, dan menegakkan *recent auth* (`auth_time`).

## Hasil Pengujian Terverifikasi
- `npm test`: **15/15 PASS** (`tests/lulusaja.test.js` + `tests/production.test.js`).
- `compile_applet`: **Build succeeded**.
- `lint_applet`: **PASS** (termasuk ESLint `firestore.rules` dan syntax check `lib/auth-policy.js` & `public/assets/js/auth-ui.js`).
- Playwright Browser (headless Chromium): **PASS** (`fbLoaded: true`, `fbEnabled: true`, `uiLoaded: true`, modal Registrasi/Masuk/Lupa Sandi/Onboarding aktif, **0 console errors/warnings**, **0 horizontal overflow** pada `320×568`, `390×844`, `768×1024`, `1024×768`, `1440×900`).
- `sha256sum -c SHA256SUMS`: akan diverifikasi pada akhir giliran ini.

## Bloker Konfigurasi Eksternal (Jujur)
1. **Email/Password & Google Sign-In Provider + Authorized Domains**: Pastikan provider *Email/Password* dan *Google* aktif serta domain dev/preview/produksi terdaftar di Firebase Console.
2. **`LULUSAJA_OWNER_UID`**: Atur UID Firebase pemilik setelah login Google pertama akun `safrizalalal1998@gmail.com`.
3. **Firebase Admin SDK Custom Claims, Revocation Check (`checkRevoked`), & MFA**: Proyek Starter Tier (`shining-airway-2c43l`) tidak membuka izin IAM `firebase-admin` untuk custom claims/revokasi/MFA. Aplikasi saat ini menggunakan verifikasi tanda tangan RS256 Google public certs + pemeriksaan UID server-side + Firestore Rules. Untuk MFA dan revokasi token Admin SDK penuh, diperlukan migrasi/upgrade proyek Cloud Run/Blaze yang disetujui pemilik.
4. **Uji Interaktif Akun Nyata**: Belum dilakukan pengiriman email verifikasi/reset nyata atau login Google interaktif dengan akun asli guna menghindari spam/transaksi nyata.

## Tugas Berikutnya (Phase 02)
- Perluasan Dashboard **Super Admin** (manajemen pengguna, bank soal, jadwal, verifikasi pembayaran QRIS, penanganan `accountDeletionRequests`, dan log audit).
