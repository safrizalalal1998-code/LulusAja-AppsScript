# LulusAja 2.0 — Panduan Konfigurasi Firebase

- **Project ID:** `shining-airway-2c43l`
- **Firestore Database ID:** `ai-studio-lulusajaappsscri-06966a4d-e932-4218-9570-983a075b5a44`
- **Auth Domain:** `shining-airway-2c43l.firebaseapp.com`

## 1. Aktifkan Sign-In Providers
Di Firebase Console → **Authentication → Sign-in method**:
1. Aktifkan **Email/Password** (tanpa email link passwordless).
2. Aktifkan **Google** (gunakan email dukungan pemilik).

## 2. Tambahkan Authorized Domains
Di Firebase Console → **Authentication → Settings → Authorized domains**, pastikan tercantum:
- `ais-dev-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
- `ais-pre-yq2plwnbm25cwais3zfnjz-910124996339.asia-southeast1.run.app`
- Domain produksi kustom Anda (mis. `lulusaja.id`).

## 3. Password Policy (Rekomendasi Console)
Di Firebase Console → **Authentication → Settings → Password policy**:
- Minimum length: **15** karakter (selaras dengan `lib/auth-policy.js`).

## 4. Deploy Rules & Indexes
- `firestore.rules` sudah dideploy melalui integrasi AI Studio.
- Untuk indeks gabungan saat rilis CLI:
  ```bash
  firebase deploy --only firestore:indexes --project shining-airway-2c43l
  ```

## 5. Catatan Biaya & Starter Tier
- Tidak ada listener realtime permanen pada autentikasi/profil untuk menjaga pembacaan Firestore tetap rendah.
- Tidak ada panggilan Gemini API pada alur registrasi, login, maupun operasi profil.
- Jangan menyalakan billing upgrade atau layanan berbayar tanpa persetujuan eksplisit pemilik.
