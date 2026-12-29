# LulusAja — Progres Bank Soal CPNS Profesional (Phase 06)

**Tanggal Pembaruan:** 2026-12-28  
**Disclaimer:** Seluruh soal pada repositori ini merupakan materi latihan orisinal buatan LulusAja, bukan soal bocoran dan bukan naskah resmi pemerintah.

## 1. Ringkasan Jumlah Saat Ini
| Metrik | Jumlah |
|---|---|
| Soal CPNS bawaan (`Pratinjau.gs` — tidak diubah, SHA256SUMS 14/14 OK) | **131** |
| — Rincian bawaan: `seed` (6), `diag` (15), `skd` (110) | TWK **37** · TIU **42** · TKP **52** |
| Soal bawaan diberi overlay audit/pengayaan (`data/question-bank/existing-audit.json`) | **25** (14 regulasi terverifikasi, 4 catatan analogi TIU 2024, 7 pembahasan TKP diperkaya) |
| Soal baru batch Phase 06 (`cpns-2026`) | **75** (25 TIU + 25 TWK + 25 TKP) |
| — Aset visual figural SVG orisinal (`public/assets/figural/fig-01.svg` s.d. `fig-06.svg`) | **6** |
| **Total Soal CPNS Unik Saat Ini** | **206** (TWK **62** · TIU **67** · TKP **77**) |
| Target Total CPNS | **440** |
| **Sisa Menuju Target 440** | **234** |

## 2. Distribusi Koleksi
| ID Koleksi | Judul | Regulasi / Rujukan Terverifikasi | Saat Ini | Target Editorial |
|---|---|---|---:|---:|
| `cpns-2024` | Latihan Pola CPNS 2024 | KepmenPANRB Nomor 321 Tahun 2024 (bkn.go.id, menpan.go.id, jdih.menpan.go.id) | **131** (TWK 37 · TIU 42 · TKP 52) | 110 |
| `cpns-2025` | Pengayaan Kompetensi 2025 | Pengayaan lintas kisi-kisi SKD (tanpa seleksi baru) | **0** | 110 |
| `cpns-2026` | Persiapan CPNS 2026 | KepmenPANRB Nomor 674 Tahun 2026 (20 Nov 2026: 110 soal, 100 menit, penekanan penalaran induktif & matriks) | **75** (TWK 25 · TIU 25 · TKP 25) | 110 |
| `cpns-2027` | Persiapan dan Prediksi CPNS 2027 | Proyeksi edukasi (regulasi resmi 2027 belum terbit) | **0** | 110 |

## 3. Hasil Audit 131 Soal Bawaan
- Duplikat ID: **0** · Duplikat teks ternormalisasi: **0** · Opsi tidak valid: **0**
- Bobot TKP `[1,2,3,4,5]`: **52/52 valid** (0 salah)
- Kunci TWK/TIU tepat satu nilai `5`: **79/79 valid** (0 salah)
- Verifikasi 42 soal TIU matematika/logika: **seluruhnya akurat**
- Verifikasi 14 soal TWK bertanda regulasi (`DIAG01_3`, `SKD26v1TWK5`–`12`, `14`–`16`, `19`–`20`): **selaras naskah UUD NRI Tahun 1945 & kronologi sejarah**
- 4 soal analogi TIU (`SKD26v1TIU0`–`SKD26v1TIU3`): diberi catatan kisi-kisi (`cpns-2024` valid; pada `674/2026` penekanan verbal bergeser ke silogisme & analitis)
- 7 pembahasan TKP singkat (`SKD26v1TKP4`, `6`, `7`, `16`, `21`, `22`, `28`): diperkaya melalui overlay berversi `v2` tanpa mengubah `Pratinjau.gs`

## 4. Fitur Phase 06 yang Telah Selesai
- Penyimpanan terstruktur JSON di `data/question-bank/` (`collections.json`, `existing-audit.json`, `batch-2026-tiu-01.json`, `batch-2026-twk-01.json`, `batch-2026-tkp-01.json`).
- Halaman latihan interaktif `/latihan` (`public/latihan.html`, `public/assets/js/latihan-app.js`): tanpa AI saat runtime, tanpa menyematkan seluruh bank soal di HTML/JS, batas 10 soal unik Gratis dipertahankan, figural SVG tajam, penilaian server-side (`POST /api/questions/grade`), serta 7 kontrol interaktif:
  1. `Penjelasan Singkat`
  2. `Penjelasan Lengkap` (termasuk analisis tiap opsi, kesalahan umum, trik cepat, dan rujukan)
  3. `Penjelasan untuk Pemula`
  4. `Coba Soal Serupa`
  5. `Simpan ke Buku Kesalahan`
  6. `Tandai Soal`
  7. `Laporkan Kesalahan`
- Mesin belajar deterministik (`lib/learning-engine.js`): jadwal ulasan **`H+1`, `H+3`, `H+7`, `H+14` (WIB)**, `computeTopicMastery`, `detectRepeatedMistakes`, `selectAdaptiveQuestions`.
- Super Admin Bank Soal (`public/assets/js/admin-app.js` + `/api/admin/questions/*`): filter/cari/halaman, ringkasan koleksi, pratinjau `<dialog>` dengan SVG & riwayat versi, impor massal JSON/CSV (anti-duplikat), ekspor CSV aman injeksi formula & JSON, persetujuan status, serta tabel laporan kesalahan peserta.
- Pengujian otomatis (`tests/phase-06.test.js`): **33/33 lulus** (seluruh suite `npm test`), `compile_applet` lulus, `lint_applet` lulus, `SHA256SUMS` 14/14 OK, serta verifikasi Playwright `/latihan` (`1440×900`, `390×844`, `320×568`: **0 error konsol, 0 horizontal overflow**).

## 5. Batch Berikutnya yang Belum Dikerjakan
1. `batch-2026-cpns-02` (**35 soal**: 5 TWK + 10 TIU + 20 TKP) untuk melengkapi koleksi `cpns-2026` menjadi **110 soal** penuh.
2. `batch-2025-twk-01` (**30 soal**), `batch-2025-tiu-01` (**35 soal**), `batch-2025-tkp-01` (**45 soal**) → `cpns-2025` (**110 soal**).
3. `batch-2027-hots-01` s.d. akhir (**89 soal** tersisa setelah 2026 & 2025 untuk mencapai **440 total**; atau **110 soal** penuh bila masing-masing koleksi 2025/2026/2027 tepat 110 + 131 bawaan).

---

## 6. Progres Bank Soal PPPK (Phase 07)
Lihat laporan lengkap di **`PPPK_CONTENT_REPORT.md`**.
- **Total soal PPPK orisinal dibuat:** **90 / 300** (sisa **210** soal).
- **Status publikasi:** **85 `published`** · **5 `awaiting_clinical_review`** (disimpan di `data/pppk-bank/batch-kesehatan-01.json` dan diblokir dari peserta sampai tinjauan klinis berwenang).
- **Rincian:** Manajerial **15/50**, Sosial Kultural **15/50**, Wawancara **15/30**, Guru **15/70**, Teknis **15/50**, Kesehatan **15/50** (10 tayang + 5 tinjauan klinis).

