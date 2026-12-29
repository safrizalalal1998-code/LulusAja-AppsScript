# Arsitektur Navigasi LulusAja (Phase 08.1–08.3)

Sumber kebenaran tunggal: `lib/navigation-config.js` → disajikan via `GET /api/nav-config` dan dirender oleh komponen bersama `public/assets/js/app-nav.js`.

## 1. Navigasi Publik (`/`)
- `Beranda`
- `Program Belajar` (dropdown: `CPNS`, `PPPK`, `Sekolah`)
- `Latihan Gratis`
- `Harga`
- `Bantuan`
- `Masuk` / `Daftar Gratis`

Preferensi program diteruskan melalui query `?program=cpns|pppk|school` dan `localStorage` (`la_active_program`).

## 2. Sidebar Desktop Terkelompok (Collapsible)
- **MENU UTAMA**: `Dashboard`, `Materi Belajar`, `Latihan Soal`, `Ruang Ujian`, `Hasil dan Analisis`
- **PERKEMBANGAN**: `Rencana Belajar`, `Soal Tersimpan`, `Buku Kesalahan`, `Pencapaian`
- **AKUN**: `Paket Premium`, `Profil Saya`, `Pengaturan`, `Pusat Bantuan`, `Panel Admin` (khusus peran admin/owner), `Keluar`

## 3. Navigasi Bawah Mobile (Tepat 5 Tujuan)
1. `Beranda` → `/dashboard`
2. `Belajar` → `/belajar`
3. `Latihan` → `/latihan`
4. `Ujian` → `/ujian`
5. `Hasil` → `/hasil`

Seluruh target sentuh minimal 48px, mendukung `safe-area-inset-bottom`, ikon SVG, `aria-current="page"`, dan fokus keyboard.

## 4. Header Atas
- Logo LulusAja (mobile) / Breadcrumb (desktop)
- Pengatur teks (`A+`) & tema gelap/terang
- Popover notifikasi (pengingat sesi belum selesai, soal salah, masa aktif Premium)
- Avatar inisial + dropdown akun: `Profil Saya`, `Paket dan Langganan`, `Riwayat Transaksi`, `Pengaturan`, `Keamanan Akun`, `Pusat Bantuan`, `Panel Admin` (jika berwenang), `Keluar`

## 5. Mode Fokus Ujian (`/ujian`)
Saat ujian aktif berlangsung, `LulusAjaShell.setExamFocusMode(true)` menyembunyikan sidebar, header standar, dan navigasi bawah, lalu menggantinya dengan bar timer server, status koneksi, progres terjawab, dan tombol `Selesai`.
