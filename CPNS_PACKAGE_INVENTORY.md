# Inventaris Paket Simulasi SKD CPNS (`CPNS_PACKAGE_INVENTORY.md`)

**Diperbarui:** 2026-12-29 (Phase 09.4)  
**Manifest Kanonis:** `data/question-bank/cpns-packages.json`  
**Modul Pengelola:** `lib/cpns-packages.js`  
**Acuan Cetak Biru:** `SKD-2026-V1` (Label antarmuka: *Persiapan CPNS 2027*)  
**Rujukan Resmi:** `KepmenPANRB Nomor 674 Tahun 2026` (`SECONDARY_CONFIRMED_PENDING_DIRECT_PDF` — 110 soal: TWK 30 / TIU 35 / TKP 45, skor maks. 550, durasi standar 100 menit; **130 menit khusus bagi pelamar penyandang disabilitas sensorik netra pada kebutuhan khusus penyandang disabilitas**).

> **Catatan Cakupan Data:** Inventaris ini dibangun dari file repositori dan runtime lokal. Kueri langsung ke koleksi Firestore produksi tidak dijalankan pada audit offline ini.

## 1. Ringkasan Seri `SKD-2026-SERIES`

| Metrik | Nilai |
|---|---:|
| Total Slot Cetak Biru | 10 (`SKD-PKG-01`–`SKD-PKG-10`) |
| Paket Lengkap & Siap Peserta (`published`) | **1** (`SKD-PKG-01`) |
| Paket Lengkap Menunggu Tinjauan Akademik (`in_review`) | **3** (`SKD-PKG-02`–`SKD-PKG-04`) |
| Slot Cetak Biru Belum Lengkap (`draft_incomplete`) | **6** (`SKD-PKG-05`–`SKD-PKG-10`) |
| Tumpang Tindih Soal Antar Paket | **0** |
| Cadangan Soal Terpublikasi Belum Ditugaskan ke Paket | **96** (`TWK 32, TIU 32, TKP 32`) |

## 2. Daftar Lengkap 10 Paket

| ID Paket | Judul | Profil Kesulitan | Soal (TWK/TIU/TKP) | Durasi | Akses | Status Publikasi | Dapat Dimainkan Peserta |
|---|---|---|---:|---:|---|---|---|
| `SKD-PKG-01` | SKD Dasar | `dasar` | 110 (30/35/45) | 100 mnt | Gratis 10 / Premium 110 | `published` | **Ya** |
| `SKD-PKG-02` | SKD Pemantapan | `seimbang` | 110 (30/35/45) | 100 mnt | Premium | `in_review` (P09.3) | Tidak (menunggu persetujuan akademik) |
| `SKD-PKG-03` | SKD Menengah | `menengah` | 110 (30/35/45) | 100 mnt | Premium | `in_review` (P09.4A) | Tidak (menunggu persetujuan akademik) |
| `SKD-PKG-04` | SKD Penalaran | `menengah-sulit` | 110 (30/35/45) | 100 mnt | Premium | `in_review` (P09.4B) | Tidak (menunggu persetujuan akademik) |
| `SKD-PKG-05` | SKD Lanjutan | `menengah-sulit` | 0 (0/0/0) | 100 mnt | Premium | `draft_incomplete` | Tidak |
| `SKD-PKG-06` | SKD Numerik Intensif | `sulit` | 0 (0/0/0) | 100 mnt | Premium | `draft_incomplete` | Tidak |
| `SKD-PKG-07` | SKD Analitis | `sulit` | 0 (0/0/0) | 100 mnt | Premium | `draft_incomplete` | Tidak |
| `SKD-PKG-08` | SKD Tantangan | `sulit` | 0 (0/0/0) | 100 mnt | Premium | `draft_incomplete` | Tidak |
| `SKD-PKG-09` | SKD Evaluasi | `evaluasi` | 0 (0/0/0) | 100 mnt | Premium | `draft_incomplete` | Tidak |
| `SKD-PKG-10` | SKD Akhir | `simulasi-akhir` | 0 (0/0/0) | 100 mnt | Premium | `draft_incomplete` | Tidak |

## 3. Jaminan Integritas
- Tidak ada soal duplikat atau soal yang dipakai ulang lintas paket independen (`findCrossPackageOverlap` = `0`).
- Slot draf tidak pernah diiklankan sebagai ujian siap dimulai di `/ujian` dan tidak pernah membocorkan `questionRefs` melalui `GET /api/cpns/packages`.
- Percobaan ujian historis tetap tidak berubah (immutable) ketika versi paket baru dirilis di masa mendatang.
