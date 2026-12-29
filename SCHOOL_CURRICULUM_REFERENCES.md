# Referensi Kurikulum Sekolah — LulusAja Sekolah (Phase 08)

Dokumen ini mencatat acuan regulasi pendidikan Indonesia yang diverifikasi untuk perancangan struktur jenjang, fase belajar, mata pelajaran, dan materi latihan mandiri pada modul **LulusAja Sekolah**.

> **Penafian Resmi:** LulusAja adalah platform belajar independen — **bukan** aplikasi resmi Kemendikdasmen, Kementerian Agama, maupun pemerintah. Seluruh soal dan modul latihan ditulis secara orisinal untuk tujuan pembelajaran mandiri, dan **Rapor Belajar LulusAja** bukan transkrip nilai resmi sekolah.

## 1. Kurikulum Nasional (Kurikulum Merdeka) — Kemendikdasmen

| Aspek | Regulasi / Rujukan Terverifikasi | Ringkasan Penerapan di LulusAja |
|---|---|---|
| Struktur Kurikulum PAUD–Dasmen | **Permendikbudristek No. 12 Tahun 2024** (diperbarui melalui **Permendikdasmen No. 13 Tahun 2025** untuk tahun ajaran 2025/2026) | Pengelompokan jenjang SD/MI (Kelas 1–6), SMP/MTs (Kelas 7–9), SMA/MA (Kelas 10–12), dan SMK (Kelas 10–12 / opsi 4 tahun). |
| Capaian Pembelajaran (CP) | **Kepka BSKAP No. 032/H/KR/2024** (diperbarui melalui **Kepka BSKAP No. 046/H/KR/2025**) | Pemetaan kompetensi ke **Fase A–F** per mata pelajaran dan tujuan pembelajaran. |
| Pembagian Fase | Standar Kurikulum Merdeka | **Fase A:** Kelas 1–2 SD/MI · **Fase B:** Kelas 3–4 SD/MI · **Fase C:** Kelas 5–6 SD/MI · **Fase D:** Kelas 7–9 SMP/MTs · **Fase E:** Kelas 10 SMA/MA/SMK · **Fase F:** Kelas 11–12 SMA/MA/SMK (dan program 4 tahun SMK). |
| Sumber Resmi | `kemendikdasmen.go.id`, `kurikulum.kemdikbud.go.id`, `pusmendik.kemendikdasmen.go.id` | Digunakan untuk verifikasi nama mata pelajaran, struktur fase, dan batasan kompetensi. |

## 2. Tes Kemampuan Akademik (TKA) — Pusmendik Kemendikdasmen

| Aspek | Rujukan | Penerapan di LulusAja |
|---|---|---|
| Tujuan | **TKA** (Pusmendik Kemendikdasmen — `pusmendik.kemendikdasmen.go.id/tka/` / `tka.kemendikdasmen.go.id`) | Asesmen akademik terstandar bersifat sukarela pada akhir jenjang SD/MI, SMP/MTs, SMA/MA, dan SMK/MAK untuk mengukur capaian akademik terstandar (SHTKA). |
| Mata Pelajaran Inti | Matematika & Bahasa Indonesia (wajib lintas jenjang), ditambah mata pelajaran pilihan/vokasional pada jenjang menengah atas | Soal dengan tag `TKA` pada Kelas 6, 9, dan 12 diberi penanda khusus `tkaPrep: true` tanpa mengklaim sebagai naskah soal resmi pemerintah. |

## 3. Madrasah (MI, MTs, MA) — Kementerian Agama RI

| Aspek | Regulasi Terverifikasi | Penerapan di LulusAja |
|---|---|---|
| Kurikulum Madrasah | **KMA No. 450 Tahun 2024** (diperbarui melalui **KMA No. 1503 Tahun 2025**, menekankan *Deep Learning* dan *Kurikulum Berbasis Cinta* / P5PPRA) | Dukungan mata pelajaran pilihan Madrasah yang dapat diaktifkan/dinonaktifkan siswa secara opsional tanpa mengganggu jalur umum. |
| Mata Pelajaran Khas | Al-Qur'an Hadis, Akidah Akhlak, Fikih, Sejarah Kebudayaan Islam (SKI), dan Bahasa Arab | Teks Arab menggunakan dukungan `dir="rtl"` (`lang="ar"`). |
| Status Tinjauan Akademik | Kebijakan Mutu LulusAja | Seluruh butir soal keagamaan Islam & Bahasa Arab **ditandai `reviewStatus: "awaiting_review"`** (`REQUIRES ACADEMIC REVIEW`) dan **tidak ditampilkan** kepada siswa sebelum diverifikasi oleh peninjau ahli agama/bahasa Arab. |

## 4. Sekolah Menengah Kejuruan (SMK)

- Mendukung kelas **10, 11, 12**, serta **opsi jalur 4 tahun (Kelas 13 / program keahlian tertentu)**.
- Konsentrasi keahlian awal yang dipetakan:
  1. **Akuntansi dan Keuangan Lembaga (AKL)**
  2. **Manajemen Perkantoran dan Layanan Bisnis (MPLB)**
  3. **Teknik Jaringan Komputer dan Telekomunikasi (TJKT / TKJ)**
  4. **Pengembangan Perangkat Lunak dan Gim (PPLG)**
  5. **Desain Komunikasi Visual (DKV)**
  6. **Pemasaran & Bisnis Digital**
- Konten SMK berfokus pada **kasus praktik kerja nyata**, literasi numerasi industri, logika teknis, serta kesiapan kerja (PKL/UKK).

## 5. Daftar Jenjang & Mata Pelajaran yang Didukung

- **SD/MI (Kelas 1–6, Fase A–C):** Matematika, Bahasa Indonesia, IPAS (Kelas 3–6), Pendidikan Pancasila, Bahasa Inggris, PJOK/Seni (opsional).
- **SMP/MTs (Kelas 7–9, Fase D):** Matematika, Bahasa Indonesia, Bahasa Inggris, IPA, IPS, Informatika, Pendidikan Pancasila.
- **SMA/MA (Kelas 10–12, Fase E–F):** Matematika, Bahasa Indonesia, Bahasa Inggris, Fisika, Kimia, Biologi, Ekonomi, Sosiologi, Geografi, Sejarah, Informatika, Pendidikan Pancasila.
- **SMK (Kelas 10–12 + opsional 4 tahun, Fase E–F):** Matematika Terapan, Bahasa Indonesia, Bahasa Inggris, plus modul kejuruan per jurusan (AKL, MPLB, TKJ, PPLG, DKV, Pemasaran & Bisnis Digital).
- **Opsi Madrasah (MI/MTs/MA):** Al-Qur'an Hadis, Akidah Akhlak, Fikih, SKI, Bahasa Arab (*semua butir awal berstatus `awaiting_review`*).

*Terakhir diverifikasi: 28 Desember 2026.*
