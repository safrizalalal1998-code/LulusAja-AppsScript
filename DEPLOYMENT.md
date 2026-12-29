# LulusAja 2.0 — Panduan Deployment & Konfigurasi

Panduan ini disusun untuk menyiapkan rilis produksi yang aman tanpa mengubah atau menimpa data pengguna yang sudah ada.

## 1. Prasyarat Eksternal (Wajib Sebelum Rilis Publik)

1. **Firebase Console → Authentication → Settings → Authorized Domains**  
   Tambahkan domain yang diizinkan untuk login Google Sign-In popup:
   - `ais-dev-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app` (dev)
   - `ais-pre-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app` (preview)
   - Domain produksi kustom Anda (mis. `lulusaja.id` dan `app.lulusaja.id`)

2. **Environment Variables Server (tanpa menyimpan rahasia di git)**  
   Salin `.env.example` ke konfigurasi secret/environment runtime:
   - `NODE_ENV=production`
   - `PORT=3000`
   - `LA_OWNER_UID=<UID Firebase akun safrizalalal1998@gmail.com setelah login pertama>`
   - `LA_OWNER_EMAIL=safrizalalal1998@gmail.com`
   - `ALLOWED_ORIGINS=https://lulusaja.id,https://app.lulusaja.id`
   - `FIREBASE_PROJECT_ID=shining-airway-2c43l`
   - `FIREBASE_DATABASE_ID=ai-studio-lulusajaappsscri-06966a4d-e932-4218-9570-983a075b5a44`

3. **Deploy Indeks Firestore**  
   Jalankan pada lingkungan rilis dengan akses Firebase CLI:
   ```bash
   firebase deploy --only firestore:indexes --project shining-airway-2c43l
   ```
   (Catatan: `firestore.rules` sudah berhasil dideploy melalui integrasi AI Studio.)

4. **Catatan Starter Tier vs Cloud Run**  
   Proyek `shining-airway-2c43l` saat ini berjalan pada konfigurasi Google-hosted Starter Tier. Arsitektur LulusAja 2.0 sengaja memverifikasi ID token via sertifikat publik RS256 Google dan memanggil Firestore v1 REST API menggunakan Bearer token pemanggil — sehingga tidak memerlukan service-account key privat atau izin IAM `firebase-admin`.

## 2. Prosedur Verifikasi Sebelum Go-Live

1. Jalankan seluruh pengujian & audit:
   ```bash
   npm test
   npm run lint
   bun audit
   node scripts/audit-questions.js
   ```
2. Verifikasi endpoint kesehatan:
   - `GET /health` harus mengembalikan `"persistenceMode": "firestore-rest"` dan `"firebaseConfigured": true`.
   - `GET /api/config/public` harus menampilkan harga CPNS Premium `150000`, `maxRetiredForNewOrders: true`, dan NMID `ID1026521503486`.
3. Lakukan uji staging dengan 2 akun Google berbeda:
   - Login Google popup berhasil pada domain terdaftar.
   - Akun non-pemilik mendapat HTTP `403` untuk `ownerOverview` dan `approveStatic`.
   - Pembuatan & penghapusan bookmark terisolasi antar pengguna.
   - Pesanan `max01` ditolak (`400`), pesanan `nv01` terverifikasi manual oleh pemilik.

## 3. Cadangan & Pemulihan (Backup / Restore)

- Aktifkan ekspor terjadwal Firestore (managed export ke bucket terpisah) saat proyek ditingkatkan ke paket Blaze/produksi.
- Uji pemulihan ke database terpisah minimal sekali sebelum rilis besar; jangan pernah menimpa database produksi langsung saat menguji restore.
- Pertahankan arsip `SHA256SUMS` untuk melacak integritas file Apps Script asli (`Backup.gs.gs`, `Pratinjau.gs`, dll.).

## 4. Estimasi Kuota Awal (Asumsi Konservatif)

Asumsi: **500 pengguna aktif harian (DAU)**, rata-rata 25 baca & 10 tulis dokumen Firestore per pengguna/hari:
- Pembacaan harian: ~12.500 reads/hari (masih dalam kuota gratis harian Firestore 50.000 reads/hari).
- Penulisan harian: ~5.000 writes/hari (masih dalam kuota gratis harian Firestore 20.000 writes/hari).
- Pembatasan ukuran `pageSize` pada query daftar (`<= 100`) dan cache respons config publik (`max-age=300`) membantu menjaga biaya tetap rendah.
- Pantau metrik penggunaan aktual di Firebase Console setelah rilis beta.
