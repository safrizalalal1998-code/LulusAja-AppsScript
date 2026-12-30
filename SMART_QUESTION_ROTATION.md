# Smart Question Rotation, Adaptive Difficulty & Spaced Repetition (CAT 05.1–05.7)

**Module Utama:** `lib/question-rotation.js`, `lib/workspace-service.js`  
**Status:** Terimplementasi & teruji otomatis (`tests/cat-05-8.test.js`)

## 1. Tujuan
Menghilangkan pengulangan soal yang tidak diinginkan pada sesi latihan berurutan, menjaga sesi selesai tetap *immutable*, menyediakan pemulihan sesi aktif setelah *reload*, melakukan pengacakan opsi yang aman, menyesuaikan tingkat kesulitan secara deterministik tanpa AI eksternal, serta menjadwalkan ulasan berbasis interval WIB.

## 2. Penyimpanan Riwayat Paparan (`createExposureStore`)
Disimpan pada direktori runtime server melalui dua berkas JSON:
- `question-exposure.json` — Riwayat paparan per pengguna (`userId`), program, kategori, topik, `questionId`, status `seen`/`attempted`/`mastered`, jumlah benar/salah, `reviewStep`, `intervalDays`, dan `nextReviewDate` (WIB).
- `free-allocations.json` — Alokasi kuota gratis **lintas seluruh program** (`FREE_QUESTION_LIMIT = 10` soal unik per pengguna non-Premium). Soal yang sudah dialokasikan sebelumnya tetap dapat diulang tanpa menghabiskan kuota tambahan.

## 3. Algoritma Rotasi Soal (`selectRotatedQuestions`)
Prioritas pemilihan soal pada sesi baru:
1. **Unseen (Belum Pernah Dilihat)** diprioritaskan lebih dulu.
2. **Seen / Due for Review** dipilih jika mode meminta ulasan terjadwal atau soal baru habis.
3. **Sesi Selesai Bersifat Immutable:** soal dan jawaban dari sesi yang telah diselesaikan tidak berubah saat pengguna memulai sesi baru.
4. **Pemulihan Tengah Sesi:** sesi aktif menyimpan daftar soal dan urutan opsi ter-remap sehingga *reload* di tengah sesi mengembalikan kondisi identik.
5. **Pemberitahuan Kekurangan Jujur (*Shortfall Notice*):** jika soal baru tersedia lebih sedikit dari target sesi, server mengembalikan `rotation.notice` berformat:
   `"Tersedia X soal baru untuk kategori ini."`

## 4. Pengacakan Opsi Aman (`canShuffleOptions` & `buildSafeOptionOrder`)
- Mendeteksi kalimat yang bergantung posisi (misalnya *"semua jawaban di atas"*, *"A dan B benar"*, *"tidak ada yang benar"*, dsb.) dan melewati pengacakan untuk soal tersebut.
- Mengembalikan objek `{ order, shuffled }` dan menyediakan `applyOptionOrder`, `remapDisplayedToOriginal`, serta `remapOriginalToDisplayed` untuk pemetaan dua arah saat evaluasi jawaban.
- Default perilaku di `workspace-service.js`: pengacakan aktif untuk sesi `practice` rotasi baru, dan urutan asli dipertahankan bila pemanggil mengirim `questionIds` eksplisit (kecuali `shuffleOptions: true`).

## 5. Tingkat Kesulitan Adaptif (`computeAdaptiveLevel`)
- Deterministik, tanpa API AI eksternal.
- Level adaptif: `dasar`, `mudah_sedang`, `sedang`, `sedang_sulit`, `lanjutan`.
- Syarat minimum sampel: **`minSample = 5`** (`sufficientData`).
- **Pengecualian Kategori Berbobot:** soal berbobot skala (`isWeightedQuestion`: TKP, Manajerial, Sosial Kultural, Wawancara) dikecualikan dari kalkulasi akurasi biner benar/salah.
- Mengembalikan `{ recommendedBand, recommendedDifficulties, label, sampleSize, sufficientData, ... }`.

## 6. Ulasan Berjadwal (*Spaced Repetition*)
- Interval resmi: **`REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30]`** (H+1, H+3, H+7, H+14, H+30 WIB).
- `computeNextReviewSchedule()` menghitung `{ reviewStep, intervalDays, nextReviewDate, masteryStatus }`.
- Perekaman paparan dilakukan saat `finishSession()`.

## 7. Endpoint API Terkait
- `GET /api/workspace/bank-progress` — agregasi progres bank soal dengan filter `program`, `category`, `topic`, `difficulty` (`totalAvailable`, `seenCount`, `attemptedCount`, `unseenCount`, `masteredCount`, `reviewDueCount`, `progressPct`, `categories`, `adaptive`).
- `GET /api/workspace/adaptive-profile` — profil level kesulitan adaptif dan sampel pengguna.
- `POST /api/workspace/sessions/start` — memulai sesi dengan alokasi kuota gratis lintas program (`403 FREE_LIMIT_REACHED` bila penuh), rotasi soal baru, pengacakan opsi aman, dan `rotation.notice`.

## 8. Antarmuka Pengguna
- **Dashboard (`/dashboard`):** panel lipat **`"Progres Bank Soal"`** (`#secBankProgress` / `#bpDetails`) menampilkan statistik riil, filter Program/Kategori/Topik/Kesulitan, serta tombol `"Lanjutkan dengan Soal Baru"` dan `"Ulasan Terjadwal"`.
- **Latihan (`/latihan`):** mendukung mode `soal_baru`, `adaptif`, `tantangan`, `ulasan_terjadwal`, menampilkan notice kekurangan soal jujur, serta layar selesai **`"Latihan Selesai!"`** dengan tombol utama `"Lanjutkan dengan Soal Baru"` dan aksi sekunder `"Naik Tingkat"`, `"Ulangi Soal Salah"`, `"Lihat Pembahasan"`, dan `"Unduh PDF"`.
