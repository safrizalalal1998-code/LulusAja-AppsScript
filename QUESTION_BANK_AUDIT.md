# LulusAja 2.0 — Audit Lengkap Bank Soal (`QUESTION_BANK_AUDIT.md`)

**Tanggal Audit:** 2026-12-29  
**Alat Audit:** `node scripts/validate-questions.js --json`  
**Status Struktural:** `PASS`  
**Cakupan Data:** Audit ini membaca **file repositori dan runtime lokal** (`Pratinjau.gs` melalui `gas-runtime.js`, `data/question-bank/*.json`, `data/pppk-bank/*.json`, `data/school-bank/*`). **Kueri langsung Firestore produksi tidak dijalankan** pada skrip CLI offline ini (`BLOCKED_BY_OFFLINE_ENV`).

## 1. Ringkasan Inventaris Terverifikasi

| Program / Kelompok | Jumlah Unik | Status Publikasi | Catatan |
|---|---:|---|---|
| CPNS Warisan (`cpns-2024`, `Pratinjau.gs`) | 131 | `PUBLISHED` (131) | 117 item belum memiliki `referenceMeta` terstruktur |
| CPNS Phase 06 (`cpns-2026`, `batch-2026-*.json`) | 75 | `PUBLISHED` (75) | 6 soal figural SVG (`fig-01..06.svg`) |
| CPNS Phase 09 (`cpns-2026`, `batch-2026-p09-*.json`) | 110 | `NEEDS_ACADEMIC_REVIEW` (110) | **Ditahan dari peserta** hingga persetujuan editor akademik |
| **Subtotal CPNS** | **316** | **206 `PUBLISHED` / 110 `NEEDS_ACADEMIC_REVIEW`** | `TWK: 92`, `TIU: 102`, `TKP: 122` |
| PPPK (`data/pppk-bank/*.json`) | 90 | 85 `published` / 5 `awaiting_clinical_review` | Teknis 45, Manajerial 15, Sosial Kultural 15, Wawancara 15 |
| Sekolah Editorial (`data/school-bank/*`) | 154 | 144 `published` / 10 `awaiting_review` (Madrasah) | SD 76, SMP 27, SMA 27, SMK 24 |
| **Total Soal Penulisan Asli (Authored)** | **560** | **435 terpublikasi / 125 menunggu tinjauan** | **+ 11 generator matematika** (dipisahkan, tidak dihitung sebagai soal asli) |

## 2. Hasil Pemeriksaan Kualitas Teknis & Akademik

| Pemeriksaan | CPNS (316) | PPPK (90) | Sekolah (154) | Status |
|---|---:|---:|---:|---|
| Duplikat Teks Persis (`exact`) | 0 | 0 | 0 | `PASS` |
| Kemiripan Dekat (`Jaccard >= 0.72` / `0.75`) | 0 | 0 | 0 (1 pasangan lama terdokumentasi di audit terpisah*) | `PASS` |
| Kesalahan Validasi Skema | 0 | 0 | 0 | `PASS` |
| Bobot TKP / Pilihan Ganda Tidak Valid | 0 | 0 | — | `PASS` |
| Aset SVG Rusak / Tidak Ditemukan | 0 (14/14 valid) | — | — | `PASS` |
| Peringatan Akademik Item Baru P09 | 0 | — | — | `PASS` |
| Ditandai Regulasi (`regulatoryFlag`) | 44 | — | — | `PARTIAL` (perlu tinjauan SME manusia) |
| Tanpa `referenceMeta` Terstruktur | 117 (legacy) | — | — | `PARTIAL` (diperkaya bertahap) |

\*Catatan historis: pada audit ambang lebih ketat sebelumnya pernah dicatat 1 pasangan mirip ringan (`SCH-SD4-MAT-005` vs `SCH-SD5-MAT-001`, skor `0.75`); tidak terpicu sebagai duplikat persis pada audit terbaru.

## 3. Ketimpangan Kesulitan yang Ditemukan & Perbaikan Phase 09

- **Baseline CPNS (206 item):** `mudah: 31 (15%)`, `sedang: 171 (83%)`, `sulit: 4 (2%)` — terlalu terkonsentrasi di tingkat sedang.
- **Batch Phase 09 (110 item baru `NEEDS_ACADEMIC_REVIEW`):** `mudah: 34 (31%)`, `sedang: 49 (45%)`, `sulit: 27 (25%)`.
- **Sebaran Gabungan (316 item setelah P09 disetujui):** `mudah: 65 (21%)`, `sedang: 220 (70%)`, `sulit: 31 (10%)`.

## 4. Temuan & Perbaikan Selama Audit

1. **False-positive deduplikasi opsi & operator matematika:** `lib/question-architecture.js` diperbaiki agar `findDuplicateOptions()` mempertahankan simbol `<, >, =, ≤, ≥`, tanda hubung (`di-simpan` vs `disimpan`), dan desimal; serta `tokenizeForSimilarity()` mempertahankan digit satu angka.
2. **Validasi jadwal TIU:** `P09-CPNS26-TIU-008` memiliki dua urutan jadwal valid, sehingga kunci jawaban diperbaiki menjadi `"Tidak dapat ditentukan"` (`index 4`, bobot `[0,0,0,0,5]`).
3. **Duplikat TWK:** `P09-CPNS26-TWK-027` terdeteksi menduplikasi `CPNS26-TWK-021`, lalu ditulis ulang menjadi soal orisinal imbuhan kata majemuk EYD V (`dipertanggungjawabkan`).
4. **Isolasi Review Candidates:** `loadBatchQuestions()` & `loadStructuredBank()` pada `lib/question-bank.js` kini menahan seluruh file `batch-*-p09-*.json` di balik opsi `{ includeReviewCandidates: true }`. Akibatnya, seluruh endpoint peserta, batas Free 10 soal, dan baseline `62` tes terdahulu tetap aman pada angka `206` soal terpublikasi.
5. **Verifikasi PDF Visual (Ghostscript):** Merender 4 laporan PDF (`ringkasan`, `lengkap-4p`, `perbandingan-bw`, `sekolah`) dengan `gs` + Fontmap Liberation Sans; menemukan & memperbaiki konversi simbol Unicode WinAnsi (`≤`, `≥`, `→`, `×`), penjaga `undefined` pada selisih laporan perbandingan, dan padding kanan `drawBulletBox`.

## 5. Keterbatasan Jujur

- Belum ada persetujuan peninjau akademik/SME manusia untuk 110 item `P09-CPNS26-*`, 5 item klinis PPPK, maupun 10 item Madrasah.
- Teks lengkap PDF resmi `https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf` belum diunduh langsung pada sesi ini (`SECONDARY_CONFIRMED_PENDING_DIRECT_PDF`).
- Tidak ada kueri langsung ke koleksi Firestore produksi pada skrip CLI offline.
