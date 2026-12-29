# Sistem Pelaporan & PDF A4 — LulusAja

Dokumen ini mendeskripsikan sistem pembuatan laporan PDF A4 berbasis PDFKit (`lib/pdf-generator.js`) dan pengaturan cetak (`@media print`) di LulusAja.

## Jenis Laporan PDF
| Jenis | Akses | Halaman | Isi Utama |
|---|---|---|---|
| `ringkasan` (alias `latihan`/`ujian`) | Gratis & Premium | 1 halaman A4 | Identitas peserta, skor hero, tabel kategori, kekuatan/kelemahan, rekomendasi |
| `lengkap` | Premium | 3 halaman A4 (+ lampiran opsional) | Hal 1 Ringkasan Eksekutif, Hal 2 Grafik Tren/Bar/Subtopik/Manajemen Waktu, Hal 3 Rencana Belajar & Jadwal H+1–H+30, Lampiran Ulasan Soal (jika `includeReview=1`) |
| `perbandingan` | Premium | 1–2 halaman A4 | Perbandingan dua percobaan sebanding (`ids=id1,id2`), selisih poin/persentase/durasi, tabel kategori, prioritas latihan |
| `mingguan` / `bulanan` | Premium | Multi-halaman A4 | Rekap 7/30 hari WIB, hari aktif, rata-rata skor, grafik tren, daftar percobaan |
| `sekolah` | Gratis & Premium | A4 (Non-Resmi) | Rapor Belajar LulusAja ramah anak & orang tua tanpa jargon seleksi ASN |

## Keamanan & Privasi Laporan
- Verifikasi kepemilikan server-side (`403` untuk akses lintas pengguna).
- `safeStr` dan `safeDisplayName` menyensor otomatis alamat email, nomor telepon, dan token panjang menyerupai UID dari dokumen PDF.
- Mode hemat tinta (`bw=1`) menggunakan palet abu-abu kontras tinggi.
- Seluruh dokumen memuat catatan bahwa rapor merupakan laporan belajar mandiri LulusAja (bukan dokumen kelulusan resmi).
- Format nama file: `LulusAja_Hasil_CPNS_YYYY-MM-DD_ID.pdf`, `LulusAja_Perbandingan_CPNS_YYYY-MM-DD.pdf`, `LulusAja_Rapor_Mingguan_YYYY-MM-DD.pdf`, `Rapor_Belajar_LulusAja_<periode>_<tanggal>.pdf`.
