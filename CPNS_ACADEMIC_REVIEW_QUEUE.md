# Antrean Tinjauan Akademik CPNS (`CPNS_ACADEMIC_REVIEW_QUEUE.md`)

**Diperbarui:** 2026-12-29 (Phase 09.4)  
**Kebijakan Wajib:** Tidak ada soal berstatus `in_review` / `NEEDS_ACADEMIC_REVIEW` yang boleh dipublikasikan otomatis. Setiap butir wajib ditinjau dan disetujui oleh peninjau akademik manusia melalui alur Super Admin (`POST /api/admin/questions/:id/review`).

## 1. Ringkasan Antrean Lokal Repositori

| Gelombang Batch | File Sumber | Kategori | Jumlah Soal | Status Akademik | Status Publikasi |
|---|---|---|---:|---|---|
| Phase 09.3 (`P09-CPNS26-*`) | `batch-2026-p09-twk.json` | TWK | 30 | `NEEDS_ACADEMIC_REVIEW` | `in_review` |
| Phase 09.3 (`P09-CPNS26-*`) | `batch-2026-p09-tiu.json` | TIU | 35 | `NEEDS_ACADEMIC_REVIEW` | `in_review` |
| Phase 09.3 (`P09-CPNS26-*`) | `batch-2026-p09-tkp.json` | TKP | 45 | `NEEDS_ACADEMIC_REVIEW` | `in_review` |
| Phase 09.4 (`P094-CPNS26-*`) | `batch-2026-p094-twk.json` | TWK | 60 | `NEEDS_ACADEMIC_REVIEW` | `in_review` |
| Phase 09.4 (`P094-CPNS26-*`) | `batch-2026-p094-tiu.json` | TIU | 70 | `NEEDS_ACADEMIC_REVIEW` | `in_review` |
| Phase 09.4 (`P094-CPNS26-*`) | `batch-2026-p094-tkp.json` | TKP | 90 | `NEEDS_ACADEMIC_REVIEW` | `in_review` |
| **Total Antrean CPNS** | | | **330** | **`NEEDS_ACADEMIC_REVIEW`** | **`in_review`** |

*Antrean di luar CPNS (dipertahankan utuh):* `5` soal PPPK Kesehatan (`awaiting_clinical_review`) dan `10` soal Sekolah Madrasah (`awaiting_review`). Total seluruh antrean tinjauan lintas program = **`345`** soal.

## 2. Rincian Validasi Teknis Batch Baru Phase 09.4 (220 Soal)

- **TWK (`60` soal):** 12 Nasionalisme, 12 Integritas, 12 Bela Negara, 12 Pilar Negara, 12 Bahasa Indonesia. Validasi ketat: `0` galat, `0` peringatan.
- **TIU (`70` soal):** 25 Verbal, 25 Numerik (`25/25` `mathCheck` deterministik terverifikasi), 20 Figural (`fig-15.svg`–`fig-34.svg`, seluruhnya HTTP `200`, tanpa `<script>`, tanpa URL eksternal, `aria-label` bebas bocoran kunci).
- **TKP (`90` soal):** 15 Pelayanan Publik, 15 Jejaring Kerja, 15 Sosial Kultural, 15 Teknologi Informasi dan Komunikasi, 15 Profesionalisme, 15 Anti-radikalisme. Seluruhnya memiliki permutasi unik `[1,2,3,4,5]` yang dirotasi dan dilengkapi pernyataan bahwa rubrik bobot bersifat **independen LulusAja**, bukan kunci resmi pemerintah.
- **Pengecekan Duplikat Lintas 536 Soal CPNS:** `0` duplikat persis, `0` hampir duplikat (ambang `0.72`).

## 3. Daftar Periksa Peninjau Akademik Manusia
1. **TWK:** Verifikasi kesesuaian pernyataan pasal/sejarah dengan UUD 1945, Pancasila, Bhinneka Tunggal Ika, NKRI, dan EYD Edisi V.
2. **TIU:** Uji keterbacaan visual `fig-15.svg`–`fig-34.svg` dan konfirmasi tidak ada ambiguitas pada distraktor Verbal/Numerik.
3. **TKP:** Tinjau kewajaran urutan bobot `1–5` dalam konteks etika pelayanan ASN tanpa bias kelompok tertentu.
4. **Keterkaitan Paket:** Setelah seluruh 110 soal pada `SKD-PKG-02`, `SKD-PKG-03`, atau `SKD-PKG-04` berstatus `APPROVED` + `PUBLISHED`, barulah paket terkait boleh diaktifkan untuk peserta.
5. **Verifikasi Dokumen Resmi:** Unduh dan cocokkan langsung teks `https://data-jdih.menpan.go.id/dokumen/2026kepmenpanrb674.pdf` hlm. 18–19 untuk meningkatkan status rujukan dari `SECONDARY_CONFIRMED_PENDING_DIRECT_PDF`.
