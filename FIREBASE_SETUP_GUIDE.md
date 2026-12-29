# Panduan Pengaturan Firebase Authentication — LulusAja

**Proyek Firebase:** `shining-airway-2c43l` (`234337675308`)  
**Auth Domain:** `shining-airway-2c43l.firebaseapp.com`

Panduan ini berisi langkah manual di **Firebase Console** untuk mengatasi error `Firebase: Error (auth/operation-not-allowed)`.

---

## 1. Mengaktifkan Login & Pendaftaran Email/Password

1. Buka [https://console.firebase.google.com/](https://console.firebase.google.com/) dan masuk dengan akun Google pemilik proyek.
2. Pilih proyek **`shining-airway-2c43l`**.
3. Pada menu sebelah kiri, klik **Build → Authentication**.
4. Pilih tab **Sign-in method**.
5. Klik baris **Email/Password**.
6. Aktifkan sakelar **Enable** pada bagian **Email/Password** (biarkan *Email link (passwordless sign-in)* **nonaktif** kecuali Anda membutuhkannya nanti).
7. Klik **Save**.

> **Penting:** Sebelum langkah ini selesai disimpan di Firebase Console, pendaftaran dengan email & kata sandi akan tetap menampilkan pesan ramah *"Pendaftaran melalui email sedang belum tersedia. Silakan coba lagi nanti atau gunakan metode masuk lain yang tersedia."*

---

## 2. Memastikan Google Sign-In Aktif

1. Masih di **Build → Authentication → Sign-in method**.
2. Klik baris **Google**.
3. Pastikan sakelar **Enable** dalam posisi aktif.
4. Pastikan **Project support email** sudah dipilih (mis. email pemilik).
5. Klik **Save** jika ada perubahan.

---

## 3. Memeriksa Authorized Domains

Buka **Build → Authentication → Settings → Authorized domains**.  
Saat audit, ke-7 domain berikut **sudah terdaftar**:
- `shining-airway-2c43l.firebaseapp.com`
- `shining-airway-2c43l.web.app`
- `ais-dev-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
- `ais-pre-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
- `ais-mob-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
- `lulusaja-appsscript-234337675308.asia-southeast1.run.app`
- `lulusaja-appsscript.ai.studio`

Jika Anda menambahkan domain kustom di masa depan, klik **Add domain** lalu masukkan hostname tanpa `https://`.

---

## 4. Memeriksa Pengaturan Email Verifikasi & Reset Kata Sandi

1. Buka **Build → Authentication → Templates**.
2. Periksa template **Email address verification** dan **Password reset**.
3. Pastikan **Action URL** mengarah ke domain produksi LulusAja (`https://lulusaja-appsscript.ai.studio` atau domain aplikasi aktif) jika Anda memakai halaman reset LulusAja (`/?mode=resetPassword`).

---

## 5. Pengujian Setelah Mengaktifkan Email/Password

1. Buka halaman utama LulusAja → klik **Daftar Gratis**.
2. Isi Nama Lengkap, Alamat Email uji milik Anda, Pilihan Program Belajar, Kata Sandi (minimal 8 karakter), Konfirmasi Kata Sandi, centang syarat penggunaan, lalu klik **Daftar Gratis**.
3. Pastikan layar **Periksa Email Anda** muncul dan email verifikasi masuk ke kotak masuk / Spam.
4. Klik tautan verifikasi di email, lalu kembali ke aplikasi dan klik **Saya Sudah Verifikasi**.
5. Pastikan profil tersimpan di Firestore (`users/{uid}`) dan diarahkan ke `/dashboard`.
6. Uji **Keluar dari Akun**, lalu **Masuk** kembali menggunakan email & kata sandi yang sama dan pastikan langsung menuju dashboard tanpa diminta memilih program ulang.
