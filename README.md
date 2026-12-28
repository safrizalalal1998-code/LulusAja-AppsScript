# LulusAja 2.0

Cadangan privat kode Google Apps Script per 28 Desember 2026. Repositori ini berisi 13 berkas sumber beserta appsscript.json dengan nama asli di editor. Empat berkas fungsi contoh tetap dipertahankan. Index.html adalah beranda lama. LulusAjaV2.html dan Pratinjau.gs memuat portal belajar. LatihanGratis.html memuat latihan tamu.

## Isi dan privasi

Simpan di repositori privat. Kode memuat bank soal beserta kunci, alamat admin, kontak WhatsApp dan gambar QRIS merchant. Salinan ini tidak menyertakan isi Google Sheets, data akun atau transaksi, nilai Script Properties, kredensial Google, pemicu terpasang, riwayat deployment atau izin Drive.

## Pemulihan aman

1. Verifikasi berkas dari akar repositori dengan `sha256sum -c SHA256SUMS`.
2. Buat proyek Apps Script untuk uji terpisah. Pulihkan setiap berkas dari direktori utama dengan jenis dan nama yang sama di editor Google. Editor menambah ekstensi sendiri.
3. Periksa pemilik, identitas merchant, akses aplikasi dan izin sebelum menjalankan. Manifes asli menyebut ANYONE_ANONYMOUS dan USER_DEPLOYING. Gunakan akses privat untuk pengujian. Manifes saja tidak menunjukkan pengaturan deployment yang sedang berjalan.
4. Pulihkan data dan Script Properties melalui saluran privat. Jangan gunakan database produksi untuk uji. Periksa LA2_STAGE_ di Pratinjau.gs dan pengaturan OAuth. Jangan memasukkan kunci ke Git.
5. Uji pratinjau peserta, gratis, dan admin di lingkungan uji. Cadangan ini tidak melakukan deployment atau sinkronisasi otomatis.
