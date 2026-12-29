# Blueprint Penilaian SKD CPNS 2026 (`CPNS_BLUEPRINT_2026.md`)

**Modul Implementasi:** `lib/cpns-blueprint.js`  
**Endpoint Publik (metadata saja):** `GET /api/blueprints/cpns`

## 1. Status Verifikasi Referensi Resmi

| ID Blueprint | Label | Referensi Regulasi | Status Verifikasi |
|---|---|---|---|
| `SKD-2026-V1` | Simulasi SKD CPNS 2026 | KepmenPANRB Nomor 674 Tahun 2026 (`https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf`) | `SECONDARY_CONFIRMED_PENDING_DIRECT_PDF` (ringkasan sekunder terkonfirmasi; unduhan PDF langsung masih menunggu verifikasi lanjutan) |
| `SKD-2024-V1` | Latihan Pola SKD CPNS 2024 | KepmenPANRB Nomor 321 Tahun 2024 (`https://jdih.menpan.go.id`) | `HISTORICAL_VERIFIED` |
| `CPNS-2027-PREP` | Latihan Persiapan CPNS 2027 | Menggunakan kerangka terverifikasi terbaru (`674/2026`) | `PENDING_OFFICIAL_2027_REGULATION` (tidak ada klaim aturan resmi 2027) |

## 2. Struktur & Skoring SKD 2026 (`SKD-2026-V1`)

- **Durasi:** `100` menit standar (`130` menit khusus penyandang disabilitas sensorik netra).
- **Total Soal:** `110` soal.
- **Skor Maksimum:** `550`.

| Materi | Jumlah Soal | Skor Benar / Maks | Salah | Kosong | Skor Maks Bagian | Subtopik Utama |
|---|---:|---:|---:|---:|---:|---|
| TWK | 30 | 5 | 0 | 0 | 150 | Nasionalisme, Integritas, Bela Negara, Pilar Negara, Bahasa Indonesia |
| TIU | 35 | 5 | 0 | 0 | 175 | Verbal, Numerik, Figural (penekanan penalaran induktif & matriks) |
| TKP | 45 | 1–5 | — | 0 | 225 | Pelayanan Publik, Jejaring Kerja, Sosial Budaya, TIK, Profesionalisme, Anti-radikalisme |

## 3. Nilai Ambang Batas (Passing Grade)

| Kategori Kebutuhan | TWK | TIU | TKP | Skor Total Min |
|---|---:|---:|---:|---:|
| Kebutuhan Umum (`umum`) | ≥ 65 | ≥ 80 | ≥ 166 | — |
| Cumlaude / Diaspora (`cumlaude_diaspora`) | — | ≥ 85 | — | ≥ 311 |
| Penyandang Disabilitas / Putra-Putri Papua (`disabilitas_papua`) | — | ≥ 60 | — | ≥ 286 |
| Olahragawan Berprestasi (`olahragawan`) | — | — | — | Mengikuti nilai terendah kategori olahragawan berprestasi |

*Catatan: Nilai ambang batas historis KepmenPANRB 321/2024 memiliki angka yang sama untuk Umum, Cumlaude/Diaspora, dan Disabilitas/Papua.*

## 4. Kesiapan Inventaris Saat Ini (Terverifikasi)

Dari respons langsung `GET /api/blueprints/cpns`:

- `readyForFullPublishedSimulation`: **`true`**
- **Terpublikasi & Siap Dipakai Peserta:** `TWK: 62`, `TIU: 67`, `TKP: 77` (total `206` soal)
- **Kandidat Tinjauan P09 (Ditahan):** `TWK: 30`, `TIU: 35`, `TKP: 45` (total `110` soal)
- **Kekurangan Terpublikasi:** `{}` (nol)

## 5. Penyangkalan Independen

Seluruh soal, pembahasan, dan rubrik pembobotan TKP di LulusAja adalah **materi latihan independen**, bukan naskah, kisi-kisi rahasia, atau kunci jawaban resmi pemerintah.
