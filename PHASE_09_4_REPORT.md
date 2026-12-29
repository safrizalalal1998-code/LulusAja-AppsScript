# Laporan Phase 09.4 — Ekspansi Bank Soal CPNS, Latihan Adaptif & Manajemen Paket SKD (`PHASE_09_4_REPORT.md`)

**Tanggal:** 2026-12-29  
**Lingkup:** Repositori & runtime lokal (`node.js 22` + `server.js` pada `localhost:3000`).  
**Penting:** Laporan ini memisahkan secara tegas **inventaris repositori lokal** dari **database Firestore produksi** (kueri langsung ke Firestore produksi tidak dijalankan dalam sesi offline ini). Tidak ada deployment produksi otomatis dan tidak ada persetujuan akademik otomatis.

## 1. Status Akhir per Komponen

| # | Komponen | Status | Ringkasan Bukti |
|---|---|---|---|
| 1 | Verifikasi rujukan SKD resmi (`KepmenPANRB 674/2026`) | **PARTIAL** | Terkonfirmasi dari sumber sekunder resmi (`SECONDARY_CONFIRMED_PENDING_DIRECT_PDF`): 110 soal (TWK 30 / TIU 35 / TKP 45), skor maks. 550, 100 mnt, **130 mnt khusus penyandang disabilitas sensorik netra pada kebutuhan khusus penyandang disabilitas**. Unduhan langsung PDF `data-jdih.menpan.go.id` masih menunggu verifikasi manual. |
| 2 | Sistem 10 paket SKD berversi (`SKD-PKG-01..10`) | **PASS** | `lib/cpns-packages.js` + `data/question-bank/cpns-packages.json`: `1` siap digunakan (`published`), `3` menunggu tinjauan akademik (`in_review`), `6` slot cetak biru (`draft_incomplete`), `0` tumpang tindih soal antar paket. |
| 3 | Ekspansi 220 soal CPNS baru (`60 TWK / 70 TIU / 90 TKP`) | **PASS** | Disimpan langsung ke `data/question-bank/batch-2026-p094-{twk,tiu,tkp}.json` (`in_review` / `NEEDS_ACADEMIC_REVIEW`), tidak dicetak ke chat. `0` error validasi, `0` duplikat persis, `0` hampir duplikat lintas 536 soal CPNS. |
| 4 | 20 diagram figural TIU SVG baru (`fig-15..34.svg`) | **PASS** | Seluruh 20 SVG unik, ringan, aman tema gelap, tanpa `<script>`, tanpa URL eksternal, `aria-label` bebas bocoran kunci, HTTP `200/200` (`20 ok, 0 bad`). |
| 5 | 25 soal TIU Numerik dengan `mathCheck` deterministik | **PASS** | `25/25` ekspresi matematika dievaluasi otomatis cocok dengan kunci jawaban (`tests/phase-09-4.test.js`). |
| 6 | 90 soal TKP dengan bobot `[1..5]` terotasi & disclaimer | **PASS** | 6 subkategori × 15 soal, seluruhnya permutasi unik `1..5` + catatan rubrik independen LulusAja. |
| 7 | Latihan adaptif deterministik nol-AI | **PASS** | 7 mode (`kelemahan`, `peningkatan_skor`, `kecepatan`, `sulit`, `belum_dikerjakan`, `ulang`, `tantangan_harian`) melalui `POST /api/cpns/adaptive-practice`; batas Free 10 soal unik tetap berlaku, kunci jawaban dihapus, shortfall jujur. |
| 8 | Indikator kesiapan ujian transparan | **PASS** | `GET /api/cpns/readiness` & kartu `#ujReadiness` di `/ujian`: butuh minimal ≥2 simulasi sebanding, bobot transparan 40/20/15/15/10, 4 label performa + disclaimer bukan probabilitas kelulusan. |
| 9 | Analitik mutu soal admin teranonimkan | **PASS** | `GET /api/admin/questions/analytics` (admin-gated `401/403` untuk non-admin): sampel min. ≥5, memisahkan metrik TKP berbobot dari TWK/TIU biner, tanpa identitas peserta, tanpa penghapusan otomatis. |
| 10 | Pembaruan UI `/ujian` & `/latihan` + perbaikan mobile 360px | **PASS** | Filter paket (`Semua`, `Belum Dikerjakan`, `Sedang Berlangsung`, `Selesai`, `Favorit`), kartu paket lengkap, mode adaptif baru; perbaikan `min-w-0` menghilangkan pemotongan tepi kanan di `360px`. |
| 11 | Suite pengujian otomatis (`npm test`) | **PASS** | **`84/84` lulus**, `0` gagal (baseline `72` tes + `12` tes baru di `tests/phase-09-4.test.js`). |
| 12 | Integritas 14 file warisan Apps Script (`SHA256SUMS`) | **PASS** | **`14/14 OK`** tanpa perubahan. |
| 13 | Verifikasi browser Playwright 6 viewport + mode gelap | **PASS** | `360×740`, `390×844`, `430×932`, `768×1024`, `1024×768`, `1440×900` (`cardClipped: false`, `scrollW === innerW`, `0` error konsol) + mode gelap `1440×900` terverifikasi visual. |
| 14 | Kueri langsung Firestore produksi & deploy otomatis | **NOT IMPLEMENTED** | Sengaja tidak dijalankan sesuai batasan sesi offline dan larangan auto-deploy. |

## 2. Perbaikan Temuan Kualitas Selama Verifikasi
1. **`P094-CPNS26-TWK-058`:** Semula opsi hanya berbeda kapitalisasi sehingga terdeteksi duplikat saat normalisasi huruf kecil; diperbarui menjadi uji EYD Edisi V menyeluruh (sapaan, jabatan + wilayah, singkatan gelar, tanda baca) dengan 5 opsi unik.
2. **`P094-CPNS26-TIU-038` & `P094-CPNS26-TIU-046`:** Audit lintas 536 soal mendeteksi kemiripan tinggi (`0.75` dan `0.875`) dengan soal lama. Keduanya ditulis ulang total menjadi soal baru (kecepatan menyusul & peluang dua dadu jumlah 9) lengkap dengan `mathCheck` → hasil akhir `0` exact & `0` near duplicate.
3. **Pemotongan kartu pada mobile `360px` di `/ujian`:** Terdeteksi melalui inspeksi visual tangkapan layar `ujian-360.png`; diperbaiki dengan menambahkan `min-w-0 max-w-full` pada kontainer flex/grid utama sehingga seluruh 6 viewport menunjukkan `maxCardRight < innerWidth` (`cardClipped: false`).

## 3. Catatan Kepatuhan
- Harga tidak berubah (`Free` maks. 10 soal unik / `Premium` Rp150.000/bln, tidak ada tier Max).
- Tidak ada runtime AI API atau layanan berbayar tambahan.
- Tidak ada soal `in_review` yang dipublikasikan otomatis.
- Phase 09.5 **belum** dimulai.
