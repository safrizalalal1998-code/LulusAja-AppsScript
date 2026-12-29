# LulusAja — Audit Autentikasi, Registrasi & Keamanan Akun

**Tanggal Audit:** 2026-12-29  
**Proyek Firebase:** `shining-airway-2c43l` (`projectNumber`: `234337675308`)  
**Firestore Database ID:** `ai-studio-lulusajaappsscri-06966a4d-e932-4218-9570-983a075b5a44`  
**Auth Domain:** `shining-airway-2c43l.firebaseapp.com`  
**Status Phase 09.4:** **Dijeda sementara** sesuai instruksi prioritas autentikasi.

---

## 1. Penyebab Sebenarnya Error `Firebase: Error (auth/operation-not-allowed)`

1. Pemeriksaan konfigurasi langsung (`firebase-applet-config.json` & probe read-only `GET identitytoolkit.googleapis.com/v1/projects?key=<apiKey>`) menunjukkan proyek Firebase **`shining-airway-2c43l` aktif, kunci API web valid, dan ke-7 domain authorized sudah terdaftar**:
   - `shining-airway-2c43l.firebaseapp.com`
   - `shining-airway-2c43l.web.app`
   - `ais-dev-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
   - `ais-pre-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
   - `ais-mob-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
   - `lulusaja-appsscript-234337675308.asia-southeast1.run.app`
   - `lulusaja-appsscript.ai.studio`
2. **Akar masalah:** Penyediaan otomatis Firebase melalui platform AI Studio **hanya mengaktifkan Google Sign-In**, **bukan Email/Password Authentication**. Oleh karena itu, ketika peserta menekan tombol *Daftar Gratis* dengan email dan kata sandi, Firebase menolak permintaan dengan kode `auth/operation-not-allowed`.
3. **Catatan kejujuran:** Sistem ini **tidak** membuat database kata sandi lokal, login palsu, atau melewati Firebase Auth. Pengaktifan Email/Password **wajib dilakukan secara manual** oleh pemilik proyek di Firebase Console (lihat `FIREBASE_SETUP_GUIDE.md`).

---

## 2. Temuan & Perbaikan Kode yang Telah Dilakukan

| No | Area | Temuan Awal | Perbaikan |
|---|---|---|---|
| 1 | Pemetaan error (`lib/auth-policy.js`, `firebase-client.js`) | `auth/operation-not-allowed` tidak dipetakan; `firebase-client.js` memiliki fallback `return err?.message` yang membocorkan teks teknis Firebase ke pengguna. | Menambahkan pesan Bahasa Indonesia ramah untuk `auth/operation-not-allowed`, `auth/unverified-email`, `auth/missing-email`, `auth/missing-password`, `auth/internal-error`, dan menghapus fallback raw `err?.message`. |
| 2 | Eskalasi peran pemilik (`lib/firebase-auth.js`) | Jika `LULUSAJA_OWNER_UID` kosong, kode lama fallback mencocokkan string email saja (`configuredOwnerUid ? matchesUid : matchesEmail`). | **Diubah menjadi fail-closed:** wajib `emailVerified === true` **DAN** `LULUSAJA_OWNER_UID` terisi **DAN** UID cocok persis **DAN** email cocok. Tanpa `LULUSAJA_OWNER_UID`, tidak ada akun yang diberi hak `super_admin`. |
| 3 | Hak Premium otomatis Pemilik (`server.js`, `navigation-config.js`, `auth-ui.js`, `app-nav.js`, `akun-app.js`) | `resolveLearnerEntitlement()` dan `/api/profile` belum memberikan akses Premium otomatis untuk `isOwner` / `super_admin`. | Menambahkan `buildOwnerSubscription()` yang otomatis mengembalikan **`"Premium Pemilik — Aktif"`**, `isPremium: true`, `paymentRequired: false`, badge **Super Admin**, pintasan `/admin`, tombol **Mode Pratinjau Peserta** (tampilan saja), dan menyembunyikan ajakan bayar pada profil/langganan pemilik. |
| 4 | Formulir pendaftaran (`auth-ui.js`) | Kolom **Pilihan Program Belajar** (`CPNS`/`PPPK`/`Sekolah`) belum ada di modal registrasi; jika `sendEmailVerification` gagal sementara setelah user dibuat, user tidak diarahkan ke layar verifikasi. | Menambahkan `<select id="laRegProgram">` terisi otomatis dari `?program=` / sesi sebelumnya, menyimpan pilihan sementara secara aman hingga verifikasi, serta mengarahkan ke layar verifikasi dengan tombol *Kirim Ulang* jika email verifikasi tertunda. |
| 5 | Pemulihan profil & `lastLoginAt` (`firebase-client.js`, `server.js`) | Kegagalan tulis `users/{uid}` diam-diam mengembalikan `null`; `lastLoginAt` tidak diperbarui. | Menambahkan pelacakan `profileRecoveryNeeded` dan fungsi idempoten `recoverUserProfile()` saat login/refresh/buka profil, serta pembaruan `lastLoginAt` otomatis saat login berhasil tanpa menimpa riwayat/program peserta. |
| 6 | Bug alias SDK klien (`firebase-client.js`) | `app-nav.js`, `akun-app.js`, dan `dashboard-app.js` memanggil `getCurrentUser()` dan `signOut()`, sementara `firebase-client.js` mengekspor `getUser()` dan `logOut()`. | Menambahkan alias `getCurrentUser` dan `signOut` pada `window.LulusAjaFirebase`. |
| 7 | Responsivitas modal autentikasi (`server.js`) | Modal perlu perlindungan tinggi layar dinamis mobile (`100dvh`) dan gaya `<select>` / banner pemilik. | Menambahkan `max-height: calc(100dvh - 24px)`, `overscroll-behavior: contain`, gaya `.la-field select`, `.la-badge.owner`, dan `.la-owner-banner`. |
| 8 | Proteksi manipulasi klien (`POST /api/profile`) | Field tambahan yang dikirim klien perlu dipastikan selalu diabaikan. | Secara eksplisit mengunci `uid`, `email`, dan `role` serta menghapus properti `isOwner`, `isAdmin`, `isPremium`, `isOwnerPremium`, dan `subscription` dari payload sebelum disimpan. |

---

## 3. Batasan Arsitektur Saat Ini (Starter Tier vs Blaze/Admin SDK)

- **Berjalan penuh saat ini tanpa IAM tambahan:** Verifikasi token ID RS256 kriptografis melalui sertifikat publik Google (`lib/firebase-auth.js`), pemeriksaan `emailVerified`, fail-closed `LULUSAJA_OWNER_UID`, Firestore REST repo, dan `firestore.rules` (sudah diperbarui & di-deploy dengan izin `lastLoginAt`).
- **Memerlukan peningkatan ke Blaze / proyek milik sendiri (Admin SDK):** Custom Claims Firebase Auth, pemeriksaan pencabutan token langsung (`verifyIdToken(token, true)` / `checkRevoked`), dan penegakan MFA sisi server via Admin SDK.

---

## 4. Pembaruan Implementasi Registrasi & Login Nyata (2026-12-29)

1. **Konfirmasi Firebase Console (oleh pemilik):** Provider **Email/Password** dan **Google** sudah **ENABLED** di proyek `shining-airway-2c43l` dengan authorized domain `lulusaja-appsscript.ai.studio`.
2. **Perbaikan Kritis `firestore.rules` (Sudah Di-deploy):** Sebelumnya field `lastLoginAt` belum tercantum di `isValidUserProfile` `hasOnly(...)` dan `allow update` `affectedKeys().hasOnly(...)` pada `users/{userId}`, yang berisiko memicu `PERMISSION_DENIED` saat registrasi/login menulis `lastLoginAt`. Kini `firebase-blueprint.json` & `firestore.rules` telah diperbarui, lolos ESLint (0 error), dan berhasil di-deploy via `fax.DeployRules`.
3. **Peningkatan Alur Klien & UI:**
   - Validasi real-time inline (`Nama Lengkap`, `Alamat Email`, `Pilihan Program Belajar`, `Kata Sandi` ≥8 karakter, `Konfirmasi Kata Sandi`), subtitle presisi, fokus awal aksesibel pada judul modal, dan target sentuh minimum **48px**.
   - Checkbox **`Ingat Saya`** pada form Masuk yang mengontrol persistensi Firebase (`browserLocalPersistence` vs `browserSessionPersistence`).
   - Penanganan Google Sign-In di iframe/popup terblokir dengan opsi **`Buka di Jendela Baru`**, serta pemulihan `getRedirectResult()` untuk browser mobile mandiri.
   - Penautan **`Tautkan Email & Kata Sandi`** pada *Profil Saya → Keamanan Akun* (`reauthenticateWithPopup` + `linkWithCredential`) agar akun Google pemilik (`safrizalalal1998@gmail.com`) dapat menambahkan kata sandi tanpa membuat akun duplikat.
   - Navbar publik kini otomatis mengganti tombol `Masuk` / `Daftar Gratis` menjadi avatar + dropdown profil (`Dashboard`, `Profil Saya`, `Pengaturan`, `Panel Super Admin` khusus owner/admin, `Keluar`) saat pengguna sudah login (tanpa mengubah file legacy `Index.html`).

---

## 5. Revisi Prioritas — Registrasi & Login Instan Tanpa Verifikasi Email Wajib (2026-12-29)

1. **Formulir Daftar Disederhanakan:** Hanya memuat **`Nama Lengkap`**, **`Alamat Email`**, **`Kata Sandi`** (minimal 8 karakter, toggle `Lihat`, indikator kekuatan, validasi real-time), persetujuan Syarat & Ketentuan + Kebijakan Privasi, tombol utama **`"Buat Akun Gratis"`**, tombol Google, perlindungan klik ganda/loading. Kolom **konfirmasi kata sandi** (`#laRegPwd2`) dan **dropdown program** (`#laRegProgram`) telah dihapus.
2. **Akses Instan Peserta Biasa:** Setelah `createUserWithEmailAndPassword()`, pengguna langsung tetap login, `displayName` diperbarui, ID token segar diambil, profil `users/{uid}` dibuat/dipulihkan, paket Gratis diterapkan, dan sesi aplikasi aktif. **Tidak ada** pengiriman email verifikasi otomatis, **tidak ada** layar blokir verifikasi wajib, dan **tidak ada** OTP.
3. **Onboarding Sambutan:** Pendaftaran baru langsung membuka onboarding **`"Selamat datang di LulusAja! Akun kamu berhasil dibuat."`** → **`"Apa tujuan belajarmu?"`** dengan 3 kartu (`CPNS`, `PPPK`, `Sekolah`), menghormati prapilihan `?program=`, dan melewati onboarding untuk pengguna lama yang sudah memiliki program.
4. **Pemisahan Gerbang Verifikasi (Backend & `firestore.rules` Live-Deployed):**
   - **Dibuka untuk peserta biasa (tetap wajib ID token Firebase asli & UID cocok):** `POST /api/auth/session`, `POST /api/profile/program`, `POST /api/learning/review`, `POST /api/sync/bookmarks`, `POST /api/sync/mistakes`, serta mutasi profil & belajar milik sendiri di `firestore.rules` (`users/{userId}` `allow update`, `portalRecords`, `bookmarks`, `mistakeNotes`, `dailyProgress`, `studyPlans`, `reviewQueue`). Nilai `emailVerified` **tidak pernah** dipalsukan (`Boolean(authCtx.user.emailVerified)` dikirim apa adanya).
   - **Tetap wajib `emailVerified === true`:** `resolveRole()` (status `super_admin` / `admin` / `"Premium Pemilik — Aktif"` untuk `safrizalalal1998@gmail.com` + `LULUSAJA_OWNER_UID`), lookup `admins/{uid}`, `POST /api/profile/delete-request` (+ `isRecentAuth`), `linkEmailPasswordAccount` / `linkGoogleAccount`, `gas.setVerifiedIdentity()`, `handleOAuthExchange()`, serta `isBootstrapOwner()`, `isAdmin()`, `paymentOrders` create, dan `accountDeletionRequests` create di `firestore.rules`.
5. **Verifikasi Email Opsional:** Kartu non-blokir **`Verifikasi Email (Opsional)`** tersedia di **`Akun Saya > Keamanan Akun`** (`akun-app.js`) dan modal **Profil Saya > Keamanan Akun** (`auth-ui.js`) beserta cooldown 60 detik dan penjelasan manfaat keamanan/pemulihan akun.
6. **Status Deploy Rules:** `firestore.rules` lolos ESLint (0 error, 0 warning) dan sudah di-deploy live melalui `fax.DeployRules`.
