# LulusAja — Laporan Sistem Belajar & Konten PPPK (Phase 07)

**Tanggal:** 2026-12-28  
**Disclaimer:** Seluruh soal dan simulasi PPPK di LulusAja merupakan materi latihan orisinal untuk pembelajaran mandiri, bukan soal bocoran dan bukan naskah resmi BKN/KemenPANRB.

## 1. Referensi Regulasi Terverifikasi
| Regulasi | Ruang Lingkup | Sumber Resmi | Status |
|---|---|---|---|
| **KepmenPANRB Nomor 347 Tahun 2024** | Mekanisme Seleksi PPPK Secara Umum (Tenaga Teknis) | `menpan.go.id`, `jdih.menpan.go.id`, `bkn.go.id` | Terverifikasi |
| **KepmenPANRB Nomor 348 Tahun 2024** | Mekanisme Seleksi PPPK Jabatan Fungsional Guru | `menpan.go.id`, `kemendikdasmen.go.id`, `bkn.go.id` | Terverifikasi |
| **KepmenPANRB Nomor 349 Tahun 2024** | Mekanisme Seleksi PPPK Jabatan Fungsional Kesehatan | `menpan.go.id`, `kemkes.go.id`, `bkn.go.id` | Terverifikasi |
| **KepmenPANRB Nomor 15 Tahun 2025** | Kriteria Pelamar Tambahan & Pengolahan Nilai PPPK | `menpan.go.id`, `bkn.go.id`, `sscasn.bkn.go.id` | Terverifikasi |
| **Koleksi 2026 & 2027** | Persiapan & Proyeksi Kompetensi PPPK | Materi prediktif edukasi LulusAja | Ditandai *isPredictive: true* |

### Aturan Penilaian Historis CAT PPPK 2024
- Total **145 soal**, durasi **130 menit** (**165 menit** disabilitas netra), sistem peringkat terbaik (skor maks. **670**):
  - **Teknis (Guru / Teknis / Kesehatan):** 90 soal, benar `5` / salah `0` (maks. 450)
  - **Manajerial:** 25 soal, 4 opsi bobot `1–4` (maks. 100)
  - **Sosial Kultural:** 20 soal, 4 opsi bobot `1–4` (maks. 80)
  - **Wawancara:** 10 soal, 4 opsi bobot `1–4` (maks. 40)

## 2. Progres Bank Soal PPPK (`data/pppk-bank/`)
| Kategori / Track | File Batch | Dibuat | Tayang (`published`) | Menunggu Klinis | Target Editorial | Sisa Target |
|---|---|---:|---:|---:|---:|---:|
| **Manajerial** (`all`) | `batch-manajerial-01.json` | 15 | 15 | 0 | 50 | 35 |
| **Sosial Kultural** (`all`) | `batch-sosiokultural-01.json` | 15 | 15 | 0 | 50 | 35 |
| **Wawancara** (`all`) | `batch-wawancara-01.json` | 15 | 15 | 0 | 30 | 15 |
| **PPPK Guru — Teknis** | `batch-guru-01.json` | 15 | 15 | 0 | 70 | 55 |
| **PPPK Teknis — Teknis** | `batch-teknis-01.json` | 15 | 15 | 0 | 50 | 35 |
| **PPPK Kesehatan — Teknis** | `batch-kesehatan-01.json` | 15 | 10 | **5** | 50 | 35 |
| **TOTAL PPPK** | **6 batch + `taxonomy.json`** | **90** | **85** | **5** | **300** | **210** |

### Keselamatan Konten Kesehatan (Clinical Safety Gate)
5 soal berorientasi keselamatan/prosedur klinis (`PPPK-KES-003`, `PPPK-KES-006`, `PPPK-KES-008`, `PPPK-KES-011`, `PPPK-KES-015`) sengaja diberi tanda `clinicalReviewRequired: true` dan `reviewStatus: "awaiting_clinical_review"`.
- **Tidak ditayangkan ke peserta** sebelum peninjau klinis berwenang memverifikasi secara eksplisit melalui Panel Super Admin.
- **Tidak memuat klaim diagnosis atau dosis obat fiktif.**
- 10 soal etika, privasi rekam medis, komunikasi empatik, logistik FEFO, promosi kesehatan, dan tata kelola mutu berstatus `published`.

## 3. Bidang / Jabatan Siap Digunakan
- **PPPK GURU** (6 siap / 3 *Segera Hadir*): Guru Kelas SD (3), Guru Bahasa Indonesia (3), Guru Matematika (3), Guru IPA (2), Guru Pendidikan Pancasila (2), Guru BK (2). *Segera Hadir:* Bahasa Inggris, IPS, PAI.
- **PPPK TEKNIS** (6 siap): Administrasi Perkantoran (3), Pengelolaan Arsip (2), Pelayanan Publik (3), Pengelolaan Data & Dokumen (2), TI & Komunikasi Publik (3), Administrasi Pemerintahan (2).
- **PPPK KESEHATAN** (5 siap): Perawat (2 tayang + 1 tinjauan klinis), Bidan (2 tayang + 1 tinjauan klinis), Apoteker (2 tayang + 1 tinjauan klinis), Kesmas (2 tayang + 1 tinjauan klinis), Admin Kesehatan (2 tayang + 1 tinjauan klinis).

## 4. Fitur yang Diimplementasikan & Diverifikasi
- **Halaman khusus `/pppk`** (`public/pppk.html`, `public/assets/js/pppk-app.js`): **tanpa navigasi CPNS atau Sekolah**, onboarding 3 kartu persis sesuai copy, pemilihan jabatan tersimpan persisten, dashboard lengkap (rekomendasi deterministik via `lib/learning-engine.js`, target harian, penguasaan kompetensi, rencana belajar, kesalahan terbaru, riwayat sesi, antrean `H+1/H+3/H+7/H+14` WIB).
- **4 Mode Belajar:** `Mode Belajar`, `Mode Latihan`, `Mode Simulasi CAT` (penghitung mundur & kirim otomatis saat `00:00`), dan `Mode Ulang Kesalahan`.
- **Filter Kustom:** kompetensi, cakupan jabatan, tingkat kesulitan, belum dikerjakan/pernah salah, serta jumlah soal yang otomatis menyesuaikan ketersediaan tervalidasi.
- **6 Bagian Pembahasan & 5 Tombol Interaktif (0 panggilan AI runtime):** `Jawaban Terbaik`, `Alasan Jawaban`, `Analisis Setiap Pilihan`, `Konsep yang Dipelajari`, `Kesalahan yang Harus Dihindari`, `Tips Menjawab`; serta tombol `Saya Sudah Paham`, `Jelaskan Lebih Sederhana`, `Latihan Soal Serupa`, `Simpan Soal`, dan `Laporkan Kesalahan` (`<dialog>` aman iframe).
- **Panel Super Admin Tab `Bank Soal PPPK`** (`public/admin.html`, `public/assets/js/admin-app.js`, `/api/admin/pppk/*`): RBAC ketat, progres target editorial, filter/paginasi, gerbang verifikasi peninjau klinis sebelum publish, arsip, pemulihan snapshot versi (`restore`), manajemen jabatan/taksonomi, impor batch JSON tervalidasi, ekspor CSV aman injeksi formula, laporan kesalahan, dan statistik performa soal.
- **Keamanan & Isolasi:** kunci jawaban & bobot dihapus di server sebelum dikirim ke browser; track `guru`/`teknis`/`kesehatan` terisolasi penuh; tidak ada seluruh bank soal yang disematkan ke HTML/JS.

## 5. Hasil Verifikasi
- `npm test`: **38/38 PASS** (termasuk 5 pengujian baru `tests/phase-07.test.js`)
- `compile_applet` & `lint_applet`: **PASS**
- `sha256sum -c SHA256SUMS`: **14/14 OK** (file Apps Script asli tidak berubah)
- Playwright CLI pada `/pppk`: **0 error konsol**, **0 horizontal overflow** di `1440×900`, `390×844`, dan `320×568` (onboarding → pilih bidang → dashboard → Mode Belajar → cek jawaban → 6 bagian pembahasan & `Jelaskan Lebih Sederhana` terverifikasi; bug CSS `[hidden]` vs Tailwind `grid` ditemukan & langsung diperbaiki).

## 6. Rencana Batch Berikutnya (Sisa 210 Soal Menuju 300)
1. `batch-guru-02.json` (+25) & `batch-guru-03.json` (+30) — termasuk membuka bidang Bahasa Inggris, IPS, dan PAI.
2. `batch-teknis-02.json` (+35) — perluasan arsip, tata naskah, keamanan siber, dan pengadaan barang/jasa dasar.
3. `batch-kesehatan-02.json` (+35) — perluasan etika, komunikasi, admin layanan, dan draf keselamatan menunggu tinjauan tenaga kesehatan.
4. `batch-manajerial-02.json` (+35), `batch-sosiokultural-02.json` (+35), `batch-wawancara-02.json` (+15).
