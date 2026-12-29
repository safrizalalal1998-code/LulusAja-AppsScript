# ROADMAP.md — LulusAja 2.0

## Fase 1 — Audit Komprehensif (Selesai)
- Inventaris kode, verifikasi `SHA256SUMS` (14/14), eksekusi 5 self-test bawaan (69/69 PASS), audit 20 area & dokumentasi.

## Fase 2 — Fondasi Keamanan, Auth & Database (P0)
- Siapkan **Firebase Authentication** (Google Sign-In) & **Cloud Firestore** dengan skema terindeks terpisah (`questionKeys` privat, `auditLogs`, `orders`, `subscriptions`, `attempts`, `classrooms`, `submissions`).
- Migrasikan otorisasi RBAC ke verifikasi ID token server-side (`owner`, `admin`, `teacher`, `student`, `participant`) — hilangkan ketergantungan `Session.getActiveUser()`.
- Buat skrip migrasi aman (tanpa menyentuh data produksi lama) untuk memindahkan 333 soal + QC flags ke Firestore.
- Tambahkan rate limiting, security headers, validasi input ketat, dan kepatuhan privasi dasar (persetujuan, retensi, penghapusan akun).
- Pertahankan alur QRIS statis DANA Bisnis (`safrizal`, `ID1026521503486`, WA `6281265028078`) dengan invoice unik, verifikasi manual pemilik, dan log audit permanen.

## Fase 3 — Modernisasi UI/UX & Isolasi 3 Lingkungan (P1)
- Bangun frontend React + TypeScript + Tailwind CSS (Plus Jakarta Sans, Emerald + Deep Navy + Gold untuk Max, KaTeX, SVG ringan).
- Satukan navigasi publik (`/`, latihan gratis 10 soal, halaman harga transparan) ke tiga ruang terisolasi: **CPNS**, **PPPK**, **Sekolah**.
- Porting mesin CAT (timer server-side, autosave konflik-aman, kunci jawaban terkunci di server sampai submit, skoring server-side).
- Ganti semua `confirm()` native dengan modal UI aksesibel.
- Rapikan 4 pembahasan singkat pada `FREE10` dan hapus bloat whitespace 3 MB dari beranda lama.

## Fase 4 — Fitur Komersial Premium & Max (P2)
- **Premium (Rp100.000/bln)**: Kuis harian tersimpan, catatan kesalahan (mistake notebook), bookmark soal lintas sesi, riwayat & grafik progres.
- **Max (Rp200.000/bln)**: Roadmap belajar terpersonalisasi, analisis kelemahan per topik, latihan adaptif, tantangan berwaktu, laporan performa lanjutan, jadwal tryout mingguan eksklusif.
- Perluas bank soal PPPK (terutama studi kasus bidang Guru/Teknis/Kesehatan) dan Sekolah (SD/SMP/SMA per kelas & mapel).
- Konfigurasi harga PPPK & Sekolah di koleksi `config` (tetap non-aktif/belum berubah sampai disetujui pemilik).
- Optimasi SEO (OpenGraph, JSON-LD, sitemap).

## Fase 5 — AI Tutor, Institusi & Skala 10k User (P3)
- AI Tutor berbasis **Gemini API** (khusus Max) di server dengan kuota harian, cache, pembatasan token, dan log biaya.
- Dashboard **Institusi/Sekolah** multi-guru dan manajemen lisensi rombongan.
- Uji beban (100/1.000/10.000 user), backup otomatis Firestore terjadwal, monitoring, dan CI test suite (unit + E2E Playwright).
