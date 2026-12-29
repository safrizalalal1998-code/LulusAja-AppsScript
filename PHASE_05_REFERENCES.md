# Referensi Resmi & Audit Regulasi Bank Soal — LulusAja (Fase 05)

Dokumen ini mencatat acuan regulasi resmi yang digunakan untuk meninjau materi dan bank soal LulusAja. LulusAja adalah platform belajar independen dan bukan situs resmi pemerintah.

## 1. Sumber Resmi Pemerintah
- **Badan Kepegawaian Negara (BKN):** https://www.bkn.go.id
- **Portal Seleksi SSCASN:** https://sscasn.bkn.go.id
- **Kementerian PANRB:** https://www.menpan.go.id
- **Kemendikdasmen:** https://www.kemendikdasmen.go.id

## 2. Regulasi SKD CPNS Terverifikasi

### A. KepmenPANRB Nomor 321 Tahun 2024 (Nilai Ambang Batas SKD CPNS 2024)
- **Formasi Umum & Putra/Putri Kalimantan:**
  - TWK: **65**
  - TIU: **80**
  - TKP: **166**
- **Formasi Cumlaude & Diaspora:** kumulatif ≥ **311**, TIU ≥ **85**.
- **Formasi Disabilitas, Papua, & Daerah Tertinggal:** kumulatif ≥ **286**, TIU ≥ **60**.

### B. KepmenPANRB Nomor 674 Tahun 2026 (Ditetapkan 20 November 2026 — SKD CPNS 2026)
- **Jumlah Soal & Durasi:** 110 soal dalam 100 menit (130 menit untuk penyandang disabilitas netra).
  - TWK: 30 soal (ambang batas Umum **65**)
  - TIU: 35 soal (ambang batas Umum **80**)
  - TKP: 45 soal (ambang batas Umum **166**)
- **Perubahan Kisi-Kisi TIU (Penting untuk Peninjauan Soal):**
  - Subtopik yang **dihapus**: *analogi kata* dan *ketidaksamaan gambar*.
  - Subtopik yang **ditambahkan / diperkuat**: *penalaran induktif*, *penalaran matriks*, dan *perbandingan kuantitatif 2–3 data*.
- **TWK:** nasionalisme, integritas, bela negara, pilar negara (4 konsensus kebangsaan), dan Bahasa Indonesia.
- **TKP:** pelayanan publik, jejaring kerja, sosial budaya, teknologi informasi dan komunikasi (adaptasi perkembangan TIK), profesionalisme, dan antiradikalisme.

## 3. Catatan Audit Bank Soal Bawaan
- Jumlah item bank soal CPNS bawaan (`Pratinjau.gs`): **131 soal** (0 ID duplikat, 0 opsi/bobot tidak valid, 0 pembahasan kosong).
- Sebanyak **14 soal** ditandai otomatis (`regulatoryFlag: true`) karena memuat kata kunci regulasi/pasal/tahun/ambang batas.
- Soal bawaan **tidak diubah secara otomatis** demi menjaga keutuhan kunci dan integritas `SHA256SUMS`. Peninjau materi manusia (SME) direkomendasikan meninjau:
  1. Soal yang memuat istilah *analogi kata* atau *ketidaksamaan gambar* untuk ditandai ulang/diarsipkan apabila mengacu pada kisi-kisi SKD CPNS 2026.
  2. Penambahan draft soal baru bertopik *penalaran induktif*, *penalaran matriks*, dan *perbandingan kuantitatif 2–3 data* melalui alur editorial `draft → in_review → published` di Panel Super Admin.

## 4. Alur Editorial Bank Soal
Setiap soal kustom baru di Firestore (`questionItems`) mengikuti siklus:
`draft` → `in_review` → `published` → `archived` (atau kembali ke `draft` untuk revisi).
- Deteksi duplikasi teks otomatis sebelum draft disimpan.
- Kunci jawaban dan bobot nilai (`weights`) selalu dihapus di sisi server sebelum dikirim ke peserta non-admin melalui `/api/questions/public`.
