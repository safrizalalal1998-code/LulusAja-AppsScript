# Inventaris Bank Soal LulusAja (`QUESTION_BANK_INVENTORY.md`)

**Diperbarui:** 2026-12-29 (Phase 09.4)  
**Sumber:** `node scripts/validate-questions.js --json` (`status: PASS`)

> **Catatan Cakupan Data:** Angka di bawah mencerminkan **inventaris repositori lokal**. Kueri langsung ke koleksi Firestore produksi tidak dijalankan oleh audit offline ini.

## 1. Rekapitulasi Total

| Kategori | Jumlah Unik | Terpublikasi | Menunggu Tinjauan |
|---|---:|---:|---:|
| CPNS (`Pratinjau.gs` + Phase 06 + Phase 09.3 + Phase 09.4) | **536** | **206** | **330** (`NEEDS_ACADEMIC_REVIEW`) |
| PPPK (`data/pppk-bank/*.json`) | 90 | 85 | 5 (`awaiting_clinical_review`) |
| Sekolah Editorial (`data/school-bank/*`) | 154 | 144 | 10 (`awaiting_review` Madrasah) |
| **Total Soal Penulisan Asli** | **780** | **435** | **345** |

*Terpisah dari angka di atas:* **11 domain generator matematika** (`lib/school-math-gen.js`) bersifat prosedural dan **tidak** dihitung sebagai soal penulisan asli.

## 2. Rincian CPNS (536 Soal)

- **Berdasarkan Sumber:**
  - Warisan `cpns-2024` (`Pratinjau.gs`): `131` (terpublikasi)
  - Phase 06 `cpns-2026`: `75` (terpublikasi)
  - Phase 09.3 `cpns-2026` (`P09-CPNS26-*`, kandidat tinjauan): `110`
  - Phase 09.4 `cpns-2026` (`P094-CPNS26-*`, kandidat tinjauan): `220`
- **Berdasarkan Kategori:**
  - `TWK`: `152` (`62` terpublikasi + `30` P09.3 + `60` P09.4)
  - `TIU`: `172` (`67` terpublikasi + `35` P09.3 + `70` P09.4)
  - `TKP`: `212` (`77` terpublikasi + `45` P09.3 + `90` P09.4)
- **Aset Figural SVG:** `34` soal (`fig-01.svg`–`fig-06.svg` terpublikasi; `fig-07.svg`–`fig-14.svg` P09.3; `fig-15.svg`–`fig-34.svg` P09.4). Seluruh SVG mengembalikan HTTP `200`, memakai `role="img"` dan `aria-label` bebas bocoran kunci.
- **Paket SKD Berversi (`data/question-bank/cpns-packages.json`):** `1` paket `published` (`SKD-PKG-01`), `3` paket `in_review` (`SKD-PKG-02`–`04`), `6` slot `draft_incomplete` (`SKD-PKG-05`–`10`), **`0` tumpang tindih soal antar paket**. Lihat `CPNS_PACKAGE_INVENTORY.md`.
- **Pemeriksaan Duplikat:** `0` duplikat persis, `0` hampir duplikat (ambang `0.72`). `0` error validasi.

### Rincian Batch Phase 09.3 (`110` Soal, Status `in_review` / `NEEDS_ACADEMIC_REVIEW`)

| File | Kategori | Jumlah | Rincian Topik |
|---|---|---:|---|
| `data/question-bank/batch-2026-p09-twk.json` | TWK | 30 | 6 Nasionalisme, 6 Integritas, 6 Bela Negara, 6 Pilar Negara, 6 Bahasa Indonesia |
| `data/question-bank/batch-2026-p09-tiu.json` | TIU | 35 | 12 Verbal, 15 Numerik (`14` `mathCheck` terverifikasi), 8 Figural (`fig-07..14.svg`) |
| `data/question-bank/batch-2026-p09-tkp.json` | TKP | 45 | 8 Pelayanan Publik, 7 Jejaring Kerja, 7 Sosial Budaya, 8 TIK, 8 Profesionalisme, 7 Anti-radikalisme |

### Rincian Batch Baru Phase 09.4 (`220` Soal, Status `in_review` / `NEEDS_ACADEMIC_REVIEW`)

| File | Kategori | Jumlah | Rincian Topik |
|---|---|---:|---|
| `data/question-bank/batch-2026-p094-twk.json` | TWK | 60 | 12 Nasionalisme, 12 Integritas, 12 Bela Negara, 12 Pilar Negara, 12 Bahasa Indonesia |
| `data/question-bank/batch-2026-p094-tiu.json` | TIU | 70 | 25 Verbal, 25 Numerik (`25/25` `mathCheck` terverifikasi), 20 Figural (`fig-15..34.svg`) |
| `data/question-bank/batch-2026-p094-tkp.json` | TKP | 90 | 15 Pelayanan Publik, 15 Jejaring Kerja, 15 Sosial Kultural, 15 TIK, 15 Profesionalisme, 15 Anti-radikalisme |

## 3. Rincian PPPK (90 Soal)

- **Jalur:** `all: 45`, `guru: 15`, `teknis: 15`, `kesehatan: 15`
- **Kategori:** `Teknis: 45`, `Manajerial: 15`, `Sosial Kultural: 15`, `Wawancara: 15`
- **Kesulitan:** `mudah: 38`, `sedang: 49`, `sulit: 3`
- **Status:** `published: 85`, `awaiting_clinical_review: 5`

## 4. Rincian Sekolah Editorial (154 Soal)

- **Jenjang:** `sd: 76`, `smp: 27`, `sma: 27`, `smk: 24`
- **Format:** `single: 112`, `numeric: 13`, `true_false: 8`, `multi: 6`, `matching: 6`, `ordering: 5`, `subjective: 4`
- **Kesulitan:** `mudah: 88`, `sedang: 61`, `menantang: 5`
- **Status:** `published: 144`, `awaiting_review: 10` (Madrasah)
