# Arsitektur Analitik Pembelajaran — LulusAja

Dokumen ini menjelaskan metode perhitungan analitik deterministik yang diterapkan di `lib/analytics-service.js` dan disajikan melalui `/hasil` (tanpa panggilan API AI eksternal).

## Prinsip Utama
1. **Data Nyata Saja**: Seluruh metrik dihitung langsung dari riwayat percobaan tersimpan milik pengguna yang sah.
2. **Isolasi Program & Skala**: CPNS, PPPK, dan Sekolah dipisahkan penuh. Perbandingan skor hanya diizinkan pada `scoringScaleKey` yang sama.
3. **Kejujuran Data**: Jika riwayat `< 2` sesi atau `< 5` soal, sistem menandai `insufficientData: true`. Jika durasi atau waktu per soal tidak tersedia, sistem menampilkan `Data waktu belum tersedia`.
4. **Pembobotan TKP / Manajerial / Soskul / Wawancara**: Jawaban bernilai positif namun belum maksimum (`1–4` pada TKP) dicatat sebagai `partialWeighted` dan dibedakan dari jawaban salah biasa (`0`).

## Metrik & Rumus
- **Akurasi Jawaban**: `jumlah pilihan terbaik / total soal terjawab × 100%`.
- **Sesi Latihan vs Ujian**: Dipisahkan melalui `mode === 'exam'` atau `examType` (`simulasi`, `cat`, `mini`, `diagnostik`, `tryout-mandiri`, `kategori`).
- **Streak Belajar (WIB / Asia/Jakarta)**: Hari berturut-turut dengan minimal 1 sesi selesai hingga hari ini atau kemarin.
- **Efisiensi Waktu**: `70% × rasio soal terjawab + 30% × faktor ritme terhadap target detik/soal` (CPNS 54 dtk, PPPK 60 dtk, Sekolah 90 dtk).

## Buku Kesalahan & Spaced Repetition
- Dideduplikasi berdasarkan `(ownerUid, program, questionId)`.
- Status ulasan: `Belum Dipelajari`, `Perlu Diulang`, `Sudah Dipahami`, `Dikuasai`.
- Jadwal interval (WIB): `H+1`, `H+3`, `H+7`, `H+14`, `H+30`.

## Rencana Belajar Pribadi
- Dapat dikonfigurasi `7`, `14`, atau `30` hari beserta durasi harian.
- Memprioritaskan kategori terlemah dan jadwal ulasan Buku Kesalahan.
- Mendukung tandai selesai per hari serta jeda/lanjutkan rencana.
