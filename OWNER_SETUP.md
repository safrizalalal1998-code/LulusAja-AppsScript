# LulusAja 2.0 — Prosedur Otorisasi Pemilik (Super Admin)

**Email Pemilik yang Ditentukan:** `safrizalalal1998@gmail.com`  
*(Email saja BUKAN bukti permanen hak administrator di produksi; selalu kunci ke UID Firebase terverifikasi.)*

## Langkah Provisioning Aman
1. Pemilik membuka website dan login menggunakan **Google Sign-In** dengan akun `safrizalalal1998@gmail.com` (wajib `email_verified: true`).
2. Salin **User UID** dari Firebase Console → **Authentication → Users** (jangan pernah menyimpan atau menulis password pemilik di mana pun).
3. Set environment variable server produksi (bukan di git):
   ```
   LULUSAJA_OWNER_UID=<UID_TERVERIFIKASI_PEMILIK>
   LULUSAJA_OWNER_EMAIL=safrizalalal1998@gmail.com
   NODE_ENV=production
   ```
4. Restart server produksi dan uji:
   - Akun biasa harus menerima HTTP `403` pada `/api/admin/status`, `ownerOverview`, dan `approveStatic`.
   - Akun pemilik (UID cocok + email terverifikasi) harus menerima HTTP `200` pada `/api/admin/status` dengan `"role": "super_admin"` dan `"ownerUidConfigured": true`.

## MFA & Revokasi Token (Catatan Starter Tier)
- Verifikasi server saat ini memakai tanda tangan RS256 Google public certs + pencocokan `LULUSAJA_OWNER_UID` + *recent auth* (`auth_time`).
- Untuk mengaktifkan **Firebase Admin SDK** (`setCustomUserClaims`, `verifyIdToken(token, true)` revokasi token) serta **Multi-Factor Authentication (MFA)** wajib bagi Super Admin, tingkatkan proyek ke Cloud Run/Blaze (Identity Platform) dengan persetujuan eksplisit pemilik, lalu aktifkan TOTP/SMS MFA di Firebase Console sebelum membuka akses admin penuh ke publik.

## Pemulihan Akun Pemilik
- Jangan pernah menanam password di kode atau log. Gunakan alur pemulihan resmi akun Google/Firebase serta rotasi `LULUSAJA_OWNER_UID` jika akun darurat baru diperlukan.
