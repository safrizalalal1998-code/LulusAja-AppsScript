# ARCHITECTURE.md — LulusAja 2.0

## 1. Arsitektur Saat Ini (Terverifikasi)
Dua lapisan hidup berdampingan dalam repositori:

1. **Asli (Google Apps Script — V8, `Asia/Jakarta`)**:
   - Manifes `appsscript.json`: `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`.
   - Entrypoint `Kode.gs` (`doGet`):
     - Default `/` → `Index.html` + `include_('Style')` + `include_('Javascript')` (beranda lama).
     - `?preview=peserta` (atau callback OAuth) → `LulusAjaV2.html` (portal belajar CPNS/PPPK/Sekolah + admin).
     - `?preview=gratis` → `LatihanGratis.html` (latihan tamu publik statis).
   - Backend monolitik `Pratinjau.gs` (1.215 baris): memuat seluruh bank soal (213 KB), RPC `laPortal(action, input, session)`, autentikasi OAuth `laLogin`/`laExchange`/`laLogout`, logika kelas sekolah `laSchoolDesk_`, overview pemilik `laOwnerOverview_`, dan verifikasi manual QRIS statis.
   - **Skema database terpecah**:
     - `Database.gs`: 14 tab ternormalisasi di bawah `DATABASE_ID` (`Users`, `Admins`, `Questions`, `Packages`, `PackageQuestions`, `Exams`, `Answers`, `Results`, `Rankings`, `Payments`, `Subscriptions`, `Vouchers`, `Settings`, `ActivityLogs`) — **tidak dipakai oleh `Pratinjau.gs`**.
     - `Pratinjau.gs`: 1 tab datar `Portal` (`Jenis | ID | Data JSON | Diperbarui`) di bawah `LA2_PROD_DB` / `LA2_PILOT_DB`. Seluruh baris dibaca penuh (`getDataRange().getValues()`) hampir pada setiap request dan dikunci oleh `LockService.getScriptLock()`.

2. **Wrapper AI Studio (Node.js 22 + Express)**:
   - `server.js` melayani `/`, `/?preview=peserta` (`/peserta`), `/?preview=gratis` (`/gratis`), `/health`, dan `POST /api/rpc/:name`.
   - `gas-runtime.js` menjalankan file `.gs` asli di `vm.Context` dengan shim in-memory (`SpreadsheetApp`, `PropertiesService`, `CacheService`, `LockService`, `Utilities`, `Session`, `HtmlService`).
   - Shim browser `google.script.run`, `google.script.url`, `google.script.history` disuntikkan ke `LulusAjaV2.html`.
   - **Limitasi**: Data hilang saat restart container; `gas.setActiveEmail('')` membuat `laIsOwner_` selalu `false`; belum ada rate limiting atau security header.

## 2. Alur Isolasi & Keamanan Saat Ini
- **Isolasi program**: `laPortal` baris 142 mengembalikan `{ programChanged: true }` jika profil aktif bukan `cpns`; `laSchoolDesk_` baris 961 memvalidasi `d.grade === profile.code`.
- **Kunci jawaban**: Pada ujian aktif (`laPortal` baris 231), server hanya mengirim `{ q, t, a, fig }` tanpa `w`, `why`, atau `feedback` sampai `closed` (`done` atau waktu habis).
- **Pembayaran**: QRIS MPM statis merchant `ID1026521503486` (`safrizal`), WA `6281265028078`, verifikasi manual oleh `laOwner_` dengan pencegahan referensi duplikat & pesanan aktif ganda (`laManualApprove_`, `laPlanOrder_`).

## 3. Target Arsitektur Modern (Rekomendasi Migrasi)
Stack pragmatis untuk AI Studio / Cloud Run tanpa microservice berlebih:

- **Frontend**: React + TypeScript + Tailwind CSS (Plus Jakarta Sans, palet emerald `#064E3B`/`#067256`, deep navy, neutral, gold accent untuk Max) + ikon ringan + SVG + KaTeX untuk rumus matematika (Sekolah & TIU).
- **Backend**: Node.js + Express + TypeScript (REST API tervalidasi Zod, rate limiting, security headers, audit log terstruktur).
- **Autentikasi**: Firebase Authentication (Google Sign-In untuk peserta & admin/guru) + verifikasi ID token di server (`firebase-admin`) dengan custom claims / koleksi role di Firestore.
- **Database**: Cloud Firestore (dokumen & subkoleksi terindeks untuk `users`, `programs`, `questions`, `questionKeys` privat, `packages`, `attempts`, `orders`, `subscriptions`, `classrooms`, `memberships`, `assignments`, `submissions`, `auditLogs`, `qualityNotes`, `config`).
- **AI (khusus Max dengan kontrol biaya)**: Gemini API di sisi server saja (`/api/tutor/*`) dengan kuota harian per user, cache respons, dan logging biaya token.
- **Deployment**: Cloud Run (satu layanan full-stack, env/secrets di Secret Manager) + backup terjadwal ekspor Firestore.

## 4. Perencanaan Kapasitas (Estimasi Arsitektural)
| Skala | Bottleneck Apps Script/Sheets | Kesiapan Target (Firestore + Cloud Run) |
|---|---|---|
| **100 user** | `LockService` 12 dtk mulai memicu antrean saat submit bersamaan; baca penuh `Portal` masih cukup kecil. | 1 instance Cloud Run minimal, baca/tulis Firestore rendah (aman dalam tier dasar/rendah). |
| **1.000 user** | **Gagal/degradasi berat**: baca penuh `Portal` (`getDataRange`) + lock global membuat autosave CAT timeout & melewati kuota Sheets. | Autoscaling Cloud Run + query Firestore terindeks per `userId`/`examId`; wajib rate limit & pemisahan koleksi `questionKeys`. |
| **10.000 user** | **Tidak mungkin** pada Google Sheets (batas sel, kuota API, lock tunggal). | Wajib caching soal statis (CDN/in-memory), shard agregasi statistik/ranking, kuota Gemini API ketat, serta indeks komposit Firestore. |
