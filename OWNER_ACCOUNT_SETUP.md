# Panduan Setup Akun Pemilik (Super Admin & Premium Otomatis)

**Email Pemilik Terkonfigurasi:** `safrizalalal1998@gmail.com`  
**Status `LULUSAJA_OWNER_UID` saat audit:** **Belum diatur** (`false`) — aplikasi sekarang beroperasi dalam mode **fail-closed** (tidak ada akun yang otomatis menjadi Super Admin sampai variabel ini diatur).

---

## 1. Prinsip Keamanan Akun Pemilik

Hak **Super Admin** dan **`"Premium Pemilik — Aktif"`** hanya diberikan apabila **semua syarat** terpenuhi secara bersamaan di server:
1. Token ID Firebase valid (tanda tangan RS256 Google, audiens & penerbit cocok, belum kedaluwarsa).
2. `email_verified === true`.
3. Variabel environment server `LULUSAJA_OWNER_UID` **terisi** (jika kosong, otomatis ditolak).
4. `uid` pengguna **sama persis** dengan `LULUSAJA_OWNER_UID`.
5. `email` pengguna **sama persis** dengan `LULUSAJA_OWNER_EMAIL` (default `safrizalalal1998@gmail.com`).

Tidak ada kata sandi utama (*master password*), tidak ada promosi otomatis pengguna pertama, dan tidak ada hak admin berbasis klaim klien/browser.

---

## 2. Langkah Mendapatkan UID Pemilik & Mengaktifkan Akses

1. Buka aplikasi LulusAja, klik **Masuk** → **Masuk dengan Google** menggunakan akun **`safrizalalal1998@gmail.com`**.
2. Buka [Firebase Console](https://console.firebase.google.com/) → pilih proyek **`shining-airway-2c43l`**.
3. Masuk ke **Build → Authentication → Users**.
4. Cari baris **`safrizalalal1998@gmail.com`**, lalu salin nilai pada kolom **User UID**.
5. Buka pengaturan **Secrets / Environment Variables** pada runtime server Anda (jangan commit ke Git dan jangan simpan di kode frontend).
6. Tambahkan variabel berikut:
   ```
   LULUSAJA_OWNER_UID=<PASTE_USER_UID_ANDA>
   LULUSAJA_OWNER_EMAIL=safrizalalal1998@gmail.com
   ```
7. **Mulai ulang server** (*restart*) agar variabel environment terbaca.
8. Masuk kembali ke LulusAja dengan akun Google pemilik. Anda akan otomatis mendapatkan:
   - Badge **Super Admin**
   - Status **`"Premium Pemilik — Aktif"`** (seluruh materi, bank soal, simulasi CAT, dan laporan PDF terbuka otomatis tanpa permintaan pembayaran)
   - Pintasan **Buka Panel Super Admin** (`/admin`)
   - Tombol **Mode Pratinjau Peserta** di jendela profil (hanya mengubah tampilan di sesi browser tanpa menurunkan hak server)

---

## 3. Catatan Opsional: Keamanan Lanjutan (Blaze / Admin SDK)

- **MFA (Autentikasi Dua Faktor):** Pada tingkat Starter/Spark tanpa Identity Platform, MFA dikelola oleh keamanan akun Google pemilik (**Google Account → Security → 2-Step Verification**). Penegakan MFA wajib berbasis Firebase Auth membutuhkan upgrade ke Identity Platform / Blaze.
- **Pencabutan Sesi & Custom Claims:** Membutuhkan kredensial Firebase Admin SDK (`serviceAccount` di proyek milik sendiri).
- **Catatan `firestore.rules`:** Fungsi `isBootstrapOwner()` di `firestore.rules` saat ini memeriksa email terverifikasi `safrizalalal1998@gmail.com` untuk bootstrap koleksi `admins/{uid}`. Selalu jaga keamanan 2FA akun Google pemilik dan tambahkan dokumen `admins/{uid}` dengan `{ role: "super_admin", active: true }` setelah UID Anda diketahui.
