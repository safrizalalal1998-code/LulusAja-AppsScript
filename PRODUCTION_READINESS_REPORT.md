# LulusAja 2.0 — Production Readiness Report

**Tanggal:** 2026-12-28  
**Proyek Firebase:** `shining-airway-2c43l`  
**Database Firestore:** `ai-studio-lulusajaappsscri-06966a4d-e932-4218-9570-983a075b5a44`  
**Status Keseluruhan:** **PARTIAL** (Seluruh pekerjaan kode, keamanan, aturan Firestore, pengujian otomatis, dan uji responsif selesai; rilis publik masih menunggu konfigurasi eksternal dan uji staging langsung).

## Ringkasan Evaluasi

| Domain | Klasifikasi | Bukti Verifikasi |
|---|---|---|
| A. Database & Persistensi (Cloud Firestore) | **PASS** | Database terprovision, `firestore.rules` lolos ESLint (0 error) dan terdeploy via `fax.DeployRules`, `FirestoreRestRepository` lolos uji tulis/baca lintas restart & transaksi atomik via mock REST HTTP server. |
| B. Autentikasi & RBAC | **PARTIAL** | Verifikasi RS256 ID token + anti-spoofing email + blokir `403` non-pemilik lulus uji otomatis; `window.LulusAjaFirebase.isEnabled() === true` di browser. Uji popup Google Sign-In interaktif dengan akun nyata masih `BLOCKED BY CONFIGURATION` (Authorized Domains). |
| C. Paket CPNS & Pembayaran QRIS | **PASS** | Harga terpusat di `lib/pricing.js` (Gratis Rp0 / 10 soal unik; Premium Rp150.000/bln; reguler Rp180.000; hemat Rp30.000). Pembelian baru `max01` ditolak di backend (`400`) & frontend; transaksi lama (`Rp100.000`, `Rp15.000`, `Rp200.000`) tetap valid; QRIS DANA Bisnis a.n. `safrizal` (`ID1026521503486`) dan WhatsApp `6281265028078` dipertahankan. |
| D. Isolasi Program & Keamanan Kunci Jawaban | **PASS** | `laPortal` memvalidasi program (`cpns`, `pppk`, `school`) & jenjang kelas di server; `questionKeys` di `firestore.rules` admin-only; kunci jawaban tersembunyi sebelum submit ujian. |
| E. Reliabilitas Mesin Ujian & Modal | **PASS** | Autosave, pemeriksaan versi/deadline, pencegahan submit ganda, penskoran server-side lolos uji; 4 dialog `confirm()` bawaan diganti modal `<dialog>` in-page yang aksesibel. |
| F. Audit Bank Soal | **PASS** (dengan tinjauan manusia) | 131 soal CPNS unik (`seed`: 6, `diag`: 15, `skd`: 110; TIU: 42, TWK: 37, TKP: 52). 0 ID duplikat, 0 teks duplikat, 0 opsi/bobot invalid, 0 pembahasan kosong. **14 soal regulasi** (`DIAG01_3`, `SKD26v1TWK5–16`, dll.) perlu tinjauan manusia atas kesesuaian aturan terbaru. |
| G. Keamanan Aplikasi & Dependensi | **PASS** | Restricted CORS (tanpa wildcard `*`), pengecekan `Origin` untuk mutasi, header keamanan HTTP, rate limiting, audit log JSON & Firestore best-effort, `bun audit`: **0 kerentanan** dari 157 paket. |
| H. Responsivitas 5 Viewport | **PASS** | `/` lolos `320×568`, `390×844`, `768×1024`, `1024×768`, `1440×900` tanpa overflow (overflow 54px pada 320px sudah diperbaiki); `/?preview=peserta` & `/?preview=gratis` lolos `320×568`, `768×1024`, `1440×900` dengan 0 error & 0 warning konsol. |
| I. Migrasi Data Portal Legacy | **PARTIAL** | Data `bookmarks`/`mistakeNotes`/`dailyProgress` terhubung ke endpoint Firestore REST. Catatan portal `laPortal` masih berjalan melalui `gas-runtime.js` in-memory agar seluruh 5 suite Apps Script tetap kompatibel; sinkronisasi penuh catatan portal ke `portalRecords` Firestore direkomendasikan saat rilis Cloud Run/production. |
| J. Kesiapan Rilis Publik | **BLOCKED BY CONFIGURATION** | Menunggu penambahan Authorized Domains di Firebase Console, penetapan `LA_OWNER_UID`, deploy indeks Firestore, uji staging akun nyata, dan tinjauan konten 14 soal regulasi. |

## Catatan Audit Soal Regulasi (Tinjauan Manusia)
Daftar awal ID soal yang menyebut rujukan hukum/ketentuan seleksi:
`DIAG01_3`, `SKD26v1TWK5`, `SKD26v1TWK6`, `SKD26v1TWK7`, `SKD26v1TWK8`, `SKD26v1TWK9`, `SKD26v1TWK10`, `SKD26v1TWK11`, `SKD26v1TWK12`, `SKD26v1TWK14`, `SKD26v1TWK15`, `SKD26v1TWK16`.

## Batasan Uji yang Dinyatakan Jujur
- Uji tulis/baca/transaksi `FirestoreRestRepository` dijalankan terhadap server HTTP mock Firestore v1 REST lokal (bukan penulisan data uji ke database produksi langsung).
- Uji token RS256 dijalankan dengan pasangan kunci RSA sementara yang autentik untuk memverifikasi tanda tangan, masa berlaku, `aud`, `iss`, dan klaim email.
- Tidak ada rahasia/API key privat yang disimpan di repositori atau dokumentasi.
