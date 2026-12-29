# LulusAja Sekolah — Progress Konten Editorial & Generator

**Terakhir diperbarui:** 2026-12-28  
**Referensi Kurikulum:** Lihat `SCHOOL_CURRICULUM_REFERENCES.md` (Permendikbudristek 12/2024, Permendikdasmen 13/2025, Kepka BSKAP 032/H/KR/2024 & 046/H/KR/2025, Pusmendik TKA, KMA 450/2024 & 1503/2025).

## Ringkasan Jujur Bank Soal Editorial

- **Total Soal Editorial Unik:** **154 soal** (**0 duplikat ID / 0 duplikat teks**)
- **Status `published` (tersedia untuk siswa):** **144 soal**
- **Status `awaiting_review` (ditahan menunggu tinjauan akademik):** **10 soal** (seluruh item Madrasah/keagamaan)
- **Target Editorial Jangka Panjang:** **600 soal**
- **Kekurangan ke Target 600:** **446 soal**

| Berkas Batch | Jenjang / Cakupan | Jumlah Soal | Status |
| --- | --- | ---: | --- |
| `data/school-bank/batch-sd-1-2.json` | SD Kelas 1–2 (Fase A) | 24 | `published` |
| `data/school-bank/batch-sd-3-4.json` | SD Kelas 3–4 (Fase B) | 24 | `published` |
| `data/school-bank/batch-sd-5-6.json` | SD Kelas 5–6 (Fase C + tag TKA) | 24 | `published` |
| `data/school-bank/batch-smp.json` | SMP Kelas 7–9 (Fase D + tag TKA) | 24 | `published` |
| `data/school-bank/batch-sma.json` | SMA Kelas 10–12 (Fase E–F + tag TKA) | 24 | `published` |
| `data/school-bank/batch-smk.json` | SMK 6 jurusan (AKL, MPLB, TKJ, PPLG, DKV, BDP × 4) | 24 | `published` |
| `data/school-bank/batch-madrasah.json` | Madrasah Opsional (MI/MTs/MA, dukungan RTL Arab) | 10 | `awaiting_review` |
| **Total** | | **154** | **144 terbit / 10 menunggu review** |

## Modul Belajar Ringkas
- `data/school-bank/modules.json`: **8 modul terstruktur** (SD 1/4/5, SMP 7/8, SMA 10, SMK AKL & TKJ) lengkap dengan tujuan belajar, ringkasan, contoh soal, langkah penyelesaian, tips sederhana, evaluasi, kegiatan remedial, dan spesifikasi visual SVG.

## Generator Matematika Deterministik (Dihitung Terpisah!)
Generator di `lib/school-math-gen.js` **selalu** diberi label `isGenerated: true` dan **TIDAK dihitung** sebagai bagian dari target 600 soal editorial.

- **11 domain aktif:** `addition`, `subtraction`, `multiplication`, `division`, `fractions`, `decimals`, `percentages`, `ratios`, `algebra`, `geometry`, `statistics`.
- Deterministik (`mulberry32` seeded), bebas pembagian nol, pecahan disederhanakan, 4 opsi unik, pembahasan langkah demi langkah berbahasa Indonesia, serta deskriptor visual SVG.

## Rencana Penambahan Batch Berikutnya
1. Perluasan soal editorial SD/MI (Fase A–C) dan SMP/MTs (Fase D) untuk menutup sisa **446 soal** menuju target 600.
2. Perluasan soal SMA/MA dan 6 jurusan SMK + persiapan TKA.
3. Tinjauan akademik manusia untuk **10 soal Madrasah** (`awaiting_review`) sebelum diizinkan terbit.
