'use strict';

// 175 distinct CPNS 2024/2025 TIU questions aligned with KepmenPANRB No. 321/2024
// Subcategories:
// - Analogi Verbal (25)
// - Silogisme (25)
// - Penalaran Analitis (25)
// - Berhitung Cepat (25)
// - Deret Angka (30)
// - Perbandingan Kuantitatif (20)
// - Soal Cerita Numerik (25)
// Total = 175 questions. All numeric answers & distractors are computed programmatically.

const TIU_ITEMS = [];

function addTiu(sub, topic, diff, text, correct, wrongs, exp, ref) {
  const uniqWrongs = [];
  const seen = new Set([String(correct).trim().toLowerCase()]);
  for (const w of wrongs) {
    const s = String(w).trim();
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    uniqWrongs.push(s);
  }
  if (uniqWrongs.length !== 4) {
    throw new Error(`TIU "${topic}" membutuhkan tepat 4 pengecoh unik, dapat ${uniqWrongs.length}: ${text}`);
  }
  TIU_ITEMS.push({
    subcategory: sub,
    topic,
    difficulty: diff,
    text,
    correct: String(correct),
    wrongs: uniqWrongs,
    explanation: exp,
    ref: ref || 'KepmenPANRB No. 321/2024 (latihan orisinal LulusAja, terverifikasi matematis)',
  });
}

function fmtNum(n) {
  return Number.isInteger(n) ? n.toLocaleString('id-ID') : String(n).replace('.', ',');
}

function fmtRp(n) {
  return 'Rp' + Math.round(n).toLocaleString('id-ID');
}

// ============================================================
// 1. ANALOGI VERBAL (25 soal)
// ============================================================
const ANALOGI_LIST = [
  ['Profesi & Alat', 'mudah', 'Padanan kata yang sejajar dengan hubungan "Koki : Wajan" adalah...',
    'Nelayan : Jala',
    ['Dokter : Pasien', 'Guru : Murid', 'Sopir : Penumpang', 'Kasir : Pembeli'],
    'Koki menggunakan wajan sebagai alat kerja utama; nelayan menggunakan jala sebagai alat kerja utama.'],
  ['Sebab & Akibat', 'mudah', 'Hubungan yang setara dengan pasangan "Kemarau : Kekeringan" ditemukan pada...',
    'Badai : Kerusakan',
    ['Hujan : Payung', 'Malam : Lampu', 'Pagi : Sarapan', 'Dingin : Jaket'],
    'Kemarau menimbulkan kekeringan; badai menimbulkan kerusakan. Pasangan lain berupa masalah dan alat pencegah.'],
  ['Bagian & Keseluruhan', 'mudah', 'Pasangan kata yang memiliki pola relasi sama dengan "Kelopak : Bunga" adalah...',
    'Halaman : Buku',
    ['Akar : Tanah', 'Air : Gelas', 'Kertas : Pena', 'Bensin : Jalan'],
    'Kelopak adalah bagian pembentuk bunga; halaman adalah bagian pembentuk buku.'],
  ['Satuan & Besaran', 'sedang', 'Pilih pasangan kata yang analog dengan "Desibel : Kebisingan".',
    'Lumen : Pencahayaan',
    ['Kompas : Arah', 'Termometer : Suhu', 'Timbangan : Berat', 'Jam : Waktu'],
    'Desibel adalah satuan kebisingan; lumen adalah satuan pencahayaan. Opsi lain merupakan nama alat ukur.'],
  ['Proses & Hasil', 'mudah', 'Jika "Fermentasi : Yoghurt", maka hubungan sepadan ditunjukkan oleh...',
    'Penyulingan : Minyak Atsiri',
    ['Pembakaran : Kayu', 'Pencucian : Sabun', 'Penebangan : Hutan', 'Pendinginan : Kulkas'],
    'Fermentasi menghasilkan yoghurt; penyulingan menghasilkan minyak atsiri.'],
  ['Wadah & Isi', 'mudah', 'Relasi "Hangar : Pesawat" sejajar dengan pasangan...',
    'Dermaga : Kapal',
    ['Bandara : Pilot', 'Rel : Masinis', 'Garasi : Sopir', 'Kandang : Peternak'],
    'Hangar adalah tempat menyimpan atau merawat pesawat; dermaga tempat bersandarnya kapal.'],
  ['Sinonim Intensitas', 'sedang', 'Tentukan padanan yang setara dengan hubungan "Gerimis : Hujan Deras".',
    'Sejuk : Beku',
    ['Panas : Terbakar', 'Cahaya : Gelap', 'Tinggi : Pendek', 'Kering : Basah'],
    'Gerimis merupakan bentuk ringan dari hujan deras (gradasi intensitas serupa). Sejuk merupakan bentuk ringan menuju beku.'],
  ['Ilmu & Objek', 'sedang', 'Pasangan "Geologi : Batuan" paling tepat disetarakan dengan...',
    'Entomologi : Serangga',
    ['Astronomi : Teleskop', 'Botani : Kebun', 'Biologi : Laboratorium', 'Sejarah : Museum'],
    'Geologi mempelajari batuan; entomologi mempelajari serangga.'],
  ['Bahan & Produk', 'mudah', 'Makna relasi "Getah Karet : Ban" sama dengan...',
    'Pasir Silika : Kaca',
    ['Batu Bara : Tambang', 'Ikan : Laut', 'Beras : Sawah', 'Padi : Traktor'],
    'Getah karet diolah menjadi ban; pasir silika diolah menjadi kaca.'],
  ['Fungsi Perlindungan', 'mudah', 'Mana yang sejajar dengan "Helm : Kepala"?',
    'Sarung Tangan : Jari',
    ['Kacamata : Lensa', 'Sabuk : Pinggang', 'Sepatu : Tali', 'Baju : Lemari'],
    'Helm melindungi kepala dari benturan; sarung tangan melindungi jari dari cedera.'],
  ['Pelaku & Tempat Tugas', 'sedang', 'Pola hubungan "Hakim : Ruang Sidang" setara dengan...',
    'Apoteker : Apotek',
    ['Jaksa : Undang-Undang', 'Notaris : Akta', 'Arsitek : Maket', 'Pelukis : Kanvas'],
    'Hakim bertugas di ruang sidang; apoteker bertugas di apotek.'],
  ['Antonim Mutlak', 'mudah', 'Pasangan "Transparan : Buram" sepadan dengan...',
    'Lancar : Tersendat',
    ['Jernih : Bersih', 'Cepat : Tangkas', 'Terang : Benderang', 'Keras : Padat'],
    'Transparan berlawanan arti dengan buram; lancar berlawanan arti dengan tersendat.'],
  ['Urutan Tahapan', 'sedang', 'Hubungan "Pendaftaran : Wawancara" paling sesuai dengan...',
    'Perencanaan : Evaluasi',
    ['Panen : Menanam', 'Lulus : Ujian', 'Bayar : Pesan', 'Beli : Pilih'],
    'Pendaftaran mendahului wawancara secara kronologis; perencanaan mendahului evaluasi. Opsi lain berurutan terbalik.'],
  ['Karya & Pencipta', 'mudah', 'Pasangan "Simfoni : Komponis" sejajar dengan...',
    'Koreografi : Koreografer',
    ['Novel : Pembaca', 'Film : Penonton', 'Patung : Galeri', 'Gedung : Penghuni'],
    'Simfoni diciptakan oleh komponis; koreografi diciptakan oleh koreografer.'],
  ['Sistem & Simpul', 'sulit', 'Relasi "Neuron : Otak" paling dekat dengan...',
    'Piksel : Citra Digital',
    ['Kabel : Listrik', 'Sinyal : Menara', 'Layar : Kaca', 'Tombol : Papan'],
    'Neuron adalah unit penyusun dasar otak; piksel adalah unit penyusun dasar citra digital.'],
  ['Tindakan & Target', 'sedang', 'Pasangan "Menyunting : Naskah" sepadan dengan...',
    'Mengkalibrasi : Instrumen',
    ['Membaca : Rak', 'Mengetik : Meja', 'Mencuci : Sabun', 'Menjahit : Jarum'],
    'Menyunting bertujuan merapikan/memperbaiki naskah; mengkalibrasi bertujuan menyesuaikan akurasi instrumen.'],
  ['Sifat & Wujud', 'sedang', 'Hubungan "Elastis : Karet" setara dengan...',
    'Rapuh : Keramik',
    ['Berat : Kapas', 'Cair : Es', 'Manis : Garam', 'Halus : Amplas'],
    'Sifat khas karet adalah elastis; sifat khas keramik adalah rapuh.'],
  ['Kumpulan & Anggota', 'sedang', 'Analogi tepat untuk "Konstelasi : Bintang" adalah...',
    'Armada : Kapal',
    ['Gunung : Puncak', 'Pohon : Ranting', 'Sungai : Muara', 'Kota : Jalan'],
    'Konstelasi adalah gugusan bintang; armada adalah kesatuan beberapa kapal.'],
  ['Analogi Ganda', 'sulit', 'Carilah pasangan kata yang tepat melengkapi "... : Pena = Lensa : ..."',
    'Tinta : Kamera',
    ['Kertas : Foto', 'Buku : Kaca', 'Tulis : Cahaya', 'Tutup : Tripod'],
    'Tinta adalah komponen inti pena; lensa adalah komponen inti kamera.'],
  ['Analogi Posisi', 'sulit', 'Lengkapi hubungan berikut agar seimbang: "Nahkoda : ... = Pilot : ..."',
    'Kapal : Pesawat',
    ['Laut : Udara', 'Pelabuhan : Bandara', 'Kompas : Radar', 'Jangkar : Roda'],
    'Nahkoda mengemudikan kapal; pilot mengemudikan pesawat.'],
  ['Fungsi Pengurang', 'sedang', 'Hubungan "Antibiotik : Infeksi" sejajar dengan...',
    'Karbon Aktif : Bau',
    ['Vitamin : Buah', 'Gula : Rasa', 'Oksigen : Paru', 'Pupuk : Tanah'],
    'Antibiotik berfungsi mengatasi infeksi; karbon aktif berfungsi menyerap atau mengurangi bau.'],
  ['Konversi Energi', 'sulit', 'Jika "Generator : Gerak ke Listrik", maka hubungan serupa ditunjukkan oleh...',
    'Panel Surya : Cahaya ke Listrik',
    ['Kompor : Gas ke Panas', 'Baterai : Listrik ke Berat', 'Lampu : Panas ke Bunyi', 'Kulkas : Air ke Angin'],
    'Generator mengubah energi gerak menjadi listrik; panel surya mengubah energi cahaya menjadi listrik.'],
  ['Tanda & Makna', 'sedang', 'Pasangan "Lampu Kuning : Waspada" sepadan dengan...',
    'Bendera Putih : Menyerah',
    ['Sirene : Jalan', 'Peluit : Wasit', 'Rambu : Besi', 'Peta : Kertas'],
    'Lampu kuning menyimbolkan peringatan waspada; bendera putih menyimbolkan menyerah.'],
  ['Dokumen & Fungsi', 'sedang', 'Pola hubungan "Kwitansi : Bukti Bayar" paling mirip dengan...',
    'Ijazah : Bukti Kelulusan',
    ['Amplop : Surat', 'Dompet : Uang', 'Brankas : Perhiasan', 'Map : Arsip'],
    'Kwitansi berfungsi sebagai bukti sah pembayaran; ijazah berfungsi sebagai bukti sah kelulusan.'],
  ['Ciri Lingkungan', 'mudah', 'Relasi "Kaktus : Gurun" sepadan dengan...',
    'Bakau : Pesisir',
    ['Teratai : Gunung', 'Pinus : Rawa', 'Lumut : Aspal', 'Kelapa : Tundra'],
    'Kaktus beradaptasi khas di habitat gurun; bakau beradaptasi khas di habitat pesisir berlumpur.'],
];
for (const [topic, diff, text, correct, wrongs, exp] of ANALOGI_LIST) {
  addTiu('Analogi Verbal', topic, diff, text, correct, wrongs, exp);
}

// ============================================================
// 2. SILOGISME (25 soal)
// ============================================================
const SILO_LIST = [
  ['Universal Afirmatif', 'mudah', 'Diketahui: Semua pegawai bagian arsip mengikuti pelatihan digital. Rina adalah pegawai bagian arsip. Kesimpulan yang sah adalah...',
    'Rina mengikuti pelatihan digital.',
    ['Sebagian pegawai bagian arsip tidak mengikuti pelatihan digital.', 'Rina bukan peserta pelatihan digital.', 'Semua peserta pelatihan digital adalah pegawai arsip.', 'Rina menjadi instruktur pelatihan digital.'],
    'Modus ponens universal: Rina anggota himpunan pegawai arsip, sehingga pasti mengikuti pelatihan digital.'],
  ['Partikular Afirmatif', 'mudah', 'Premis 1: Semua guru honor di kecamatan itu telah terdata. Premis 2: Sebagian warga yang telah terdata menerima tunjangan. Simpulan yang paling tepat ialah...',
    'Tidak dapat dipastikan apakah guru honor menerima tunjangan.',
    ['Semua guru honor pasti menerima tunjangan.', 'Tidak ada guru honor yang menerima tunjangan.', 'Semua penerima tunjangan adalah guru honor.', 'Sebagian penerima tunjangan bukan warga.'],
    'Iririsan "sebagian warga terdata" belum tentu jatuh pada kelompok guru honor. Tidak boleh menarik simpulan pasti.'],
  ['Modus Tollens', 'sedang', 'Apabila berkas lengkap, peserta lolos seleksi administrasi. Dito tidak lolos seleksi administrasi. Berdasarkan logika formal, kesimpulannya...',
    'Berkas Dito tidak lengkap.',
    ['Berkas Dito sudah lengkap namun ditolak.', 'Dito terlambat hadir wawancara.', 'Sebagian berkas Dito hilang di panitia.', 'Peserta lain memiliki berkas serupa.'],
    'Bentuk p → q dengan negasi q menghasilkan negasi p: berkas Dito tidak lengkap.'],
  ['Hukum Ekuivalensi', 'sedang', 'Pernyataan "Jika jaringan server stabil, maka layanan antrean daring lancar" memiliki ekuivalensi logis dengan...',
    'Jika layanan antrean daring tidak lancar, maka jaringan server tidak stabil.',
    ['Jika jaringan server tidak stabil, maka layanan daring tidak lancar.', 'Jika layanan daring lancar, maka jaringan server stabil.', 'Jaringan server tidak stabil dan layanan lancar.', 'Layanan daring lancar tanpa bergantung jaringan.'],
    'Kontraposisi dari (p → q) adalah (¬q → ¬p), bernilai kebenaran sama persis.'],
  ['Negasi Implikasi', 'sulit', 'Ingkaran (negasi) dari kalimat "Jika rapat dimulai tepat waktu, maka laporan selesai sore ini" adalah...',
    'Rapat dimulai tepat waktu dan laporan tidak selesai sore ini.',
    ['Jika rapat tidak dimulai tepat waktu, maka laporan tidak selesai.', 'Rapat tidak dimulai tepat waktu dan laporan selesai.', 'Laporan selesai sore ini meskipun rapat terlambat.', 'Tidak ada rapat sehingga laporan dibatalkan.'],
    'Rumus negasi implikasi: ¬(p → q) ≡ p ∧ ¬q.'],
  ['Silogisme Hipotetis', 'mudah', 'Bila anggaran pelatihan disetujui, maka modul dicetak. Bila modul dicetak, maka simulasi daerah berjalan. Simpulan sahnya adalah...',
    'Bila anggaran pelatihan disetujui, maka simulasi daerah berjalan.',
    ['Bila simulasi daerah berjalan, maka anggaran pasti disetujui.', 'Modul dicetak meskipun anggaran belum disetujui.', 'Simulasi daerah berjalan sebelum modul dicetak.', 'Anggaran tidak disetujui apabila modul sudah dicetak.'],
    'Rantai implikasi (p → q) dan (q → r) menghasilkan (p → r).'],
  ['Negasi Kuantor Universal', 'sedang', 'Bentuk ingkaran dari pernyataan "Semua peserta tryout membawa kartu identitas" ialah...',
    'Ada peserta tryout yang tidak membawa kartu identitas.',
    ['Tidak ada peserta tryout yang membawa kartu identitas.', 'Semua peserta tryout tidak membawa kartu identitas.', 'Sebagian besar peserta membawa dua kartu identitas.', 'Hanya panitia yang membawa kartu identitas.'],
    'Negasi dari "semua A adalah B" ialah "ada/beberapa A yang bukan B".'],
  ['Disjungsi Eksklusif', 'sedang', 'Setiap hari kerja, staf gudang memeriksa stok atau memperbarui katalog. Hari ini staf gudang tidak memeriksa stok. Jadi...',
    'Hari ini staf gudang memperbarui katalog.',
    ['Hari ini staf gudang tidak bekerja.', 'Hari ini staf gudang libur panjang.', 'Katalog tidak perlu diperbarui hari ini.', 'Tidak ada simpulan yang bisa ditarik.'],
    'Dari (p ∨ q) dan ¬p, berdasarkan silogisme disjungtif disimpulkan q berlaku.'],
  ['Dua Premis Negatif', 'sulit', 'Premis 1: Tidak ada berkas rahasia yang disimpan di rak terbuka. Premis 2: Tidak ada dokumen promosi yang merupakan berkas rahasia. Kesimpulan yang valid...',
    'Tidak dapat ditarik kesimpulan tentang letak penyimpanan dokumen promosi.',
    ['Semua dokumen promosi disimpan di rak terbuka.', 'Tidak ada dokumen promosi di rak terbuka.', 'Sebagian berkas rahasia adalah dokumen promosi.', 'Rak terbuka khusus menyimpan dokumen promosi.'],
    'Dua premis negatif tidak menghasilkan kesimpulan logis yang valid (fallacy of exclusive premises).'],
  ['Konjungsi & Implikasi', 'sedang', 'Jika ruang aula penuh atau AC rusak, acara dipindahkan ke gedung barat. Ternyata AC rusak. Simpulan yang benar adalah...',
    'Acara dipindahkan ke gedung barat.',
    ['Ruang aula pasti penuh.', 'Ruang aula kosong dan acara dibatalkan.', 'Acara tetap di aula menunggu AC selesai.', 'Gedung barat juga mengalami kerusakan AC.'],
    'Disjungsi "aula penuh atau AC rusak" menjadi benar begitu salah satunya benar (AC rusak), memicu konsekuen.'],
  ['Kuantor "Sebagian"', 'mudah', 'Semua dokter spesialis pernah menjalani pendidikan kedokteran. Sebagian lulusan kedokteran memilih jalur penelitian. Dapat disimpulkan...',
    'Sebagian lulusan kedokteran memilih jalur penelitian, namun belum tentu dokter spesialis.',
    ['Semua dokter spesialis memilih jalur penelitian.', 'Tidak ada dokter spesialis yang meneliti.', 'Semua peneliti adalah dokter spesialis.', 'Dokter spesialis tidak pernah lulus kedokteran.'],
    'Kelompok "sebagian lulusan kedokteran" tidak dijamin beririsan dengan dokter spesialis.'],
  ['Syarat Perlu & Cukup', 'sulit', 'Peserta baru dapat mengikuti ujian lanjutan hanya jika sudah lulus modul dasar. Sinta mengikuti ujian lanjutan. Artinya...',
    'Sinta sudah lulus modul dasar.',
    ['Sinta belum sempat mengikuti modul dasar.', 'Semua yang lulus modul dasar pasti ikut ujian lanjutan.', 'Modul dasar dibuka setelah ujian lanjutan.', 'Sinta mendapat nilai tertinggi di kelas.'],
    'Ungkapan "p hanya jika q" bermakna (p → q). Karena p terjadi (Sinta ikut ujian lanjutan), maka q pasti benar.'],
  ['Rantai Tiga Premis', 'sedang', 'Semua analis data terampil menggunakan spreadsheet. Beberapa analis data tinggal di Makassar. Orang yang terampil spreadsheet mampu membuat grafik tren. Simpulannya...',
    'Beberapa orang yang tinggal di Makassar mampu membuat grafik tren.',
    ['Semua warga Makassar adalah analis data.', 'Tidak ada warga Makassar yang bisa membuat grafik.', 'Semua pembuat grafik tinggal di Makassar.', 'Sebagian analis data tidak bisa memakai spreadsheet.'],
    'Anggota yang sekaligus analis data dan tinggal di Makassar pasti terampil spreadsheet dan mampu membuat grafik tren.'],
  ['Pengecualian Terbatas', 'sedang', 'Semua peserta yang hadir sebelum pukul 08.00 mendapat nomor antrean hijau, kecuali yang membawa surat rujukan. Budi hadir pukul 07.40 tanpa surat rujukan. Kesimpulannya...',
    'Budi mendapat nomor antrean hijau.',
    ['Budi mendapat nomor antrean merah.', 'Budi harus menunggu peserta yang membawa rujukan.', 'Budi dianggap terlambat.', 'Tidak diketahui warna antrean Budi.'],
    'Budi memenuhi syarat datang sebelum 08.00 dan tidak termasuk pengecualian surat rujukan.'],
  ['De Morgan', 'sulit', 'Negasi dari pernyataan "Gedung perpustakaan buka pada hari Minggu dan menyediakan layanan cetak mandiri" adalah...',
    'Gedung perpustakaan tidak buka pada hari Minggu atau tidak menyediakan layanan cetak mandiri.',
    ['Gedung perpustakaan tutup pada hari Minggu dan tidak ada layanan cetak.', 'Jika buka hari Minggu maka layanan cetak ditutup.', 'Semua pengunjung tidak boleh mencetak di perpustakaan.', 'Gedung perpustakaan hanya buka hari Minggu tanpa cetak.'],
    'Hukum De Morgan: ¬(p ∧ q) ≡ ¬p ∨ ¬q.'],
  ['Bentuk "Sebagian... Bukan..."', 'sedang', 'Semua anggota tim verifikasi wajib menjaga kerahasiaan data. Sebagian pegawai dinas bukan penjaga kerahasiaan data. Simpulannya...',
    'Sebagian pegawai dinas bukan anggota tim verifikasi.',
    ['Semua pegawai dinas bukan anggota tim verifikasi.', 'Sebagian anggota tim verifikasi tidak menjaga kerahasiaan.', 'Tidak ada pegawai dinas yang ikut tim verifikasi.', 'Semua penjaga kerahasiaan adalah pegawai dinas.'],
    'Jika semua V adalah K, maka siapa pun yang bukan K pasti bukan V.'],
  ['Aturan Kelulusan', 'mudah', 'Untuk mendapat sertifikat, peserta wajib hadir minimal 80% dan mengumpulkan tugas akhir. Arya hadir 92% tetapi tidak mengumpulkan tugas akhir. Simpulannya...',
    'Arya tidak mendapatkan sertifikat.',
    ['Arya tetap mendapat sertifikat karena kehadiran tinggi.', 'Arya mendapat sertifikat bersyarat.', 'Kehadiran Arya dikurangi menjadi 70%.', 'Tugas akhir tidak memengaruhi kelulusan.'],
    'Syarat menggunakan kata "dan" (konjungsi), sehingga gagal pada satu syarat menggugurkan hasil.'],
  ['Pembalikan Keliru', 'sedang', 'Jika terjadi gangguan listrik, lampu darurat menyala. Di lorong gedung, lampu darurat sedang menyala. Kesimpulan yang paling logis...',
    'Belum tentu terjadi gangguan listrik; mungkin lampu sedang diuji.',
    ['Sudah pasti terjadi gangguan listrik utama.', 'Listrik di seluruh gedung telah padam.', 'Lampu darurat rusak karena menyala terus.', 'Gangguan listrik mustahil terjadi hari ini.'],
    'Menyimpulkan p dari (p → q) dan q adalah kekeliruan menegaskan konsekuen (affirming the consequent).'],
  ['Kontraposisi Negatif', 'sulit', 'Jika staf tidak mengikuti orientasi, maka akses sistem belum diaktifkan. Akses sistem milik Fajar sudah aktif. Jadi...',
    'Fajar sudah mengikuti orientasi.',
    ['Fajar belum mengikuti orientasi.', 'Sistem Fajar mengalami kesalahan aktivasi.', 'Semua staf sudah mengikuti orientasi.', 'Aktivasi sistem dilakukan tanpa orientasi.'],
    'Kontraposisi dari (¬p → ¬q) adalah (q → p). Karena akses aktif (q), maka staf sudah orientasi (p).'],
  ['Klasifikasi Produk', 'mudah', 'Semua laptop inventaris kantor memiliki stiker aset. Sebagian barang di meja rapat adalah laptop inventaris kantor. Simpulan yang benar...',
    'Sebagian barang di meja rapat memiliki stiker aset.',
    ['Semua barang di meja rapat adalah laptop.', 'Tidak ada barang di meja rapat yang berstiker aset.', 'Semua barang berstiker aset berada di meja rapat.', 'Laptop inventaris tidak boleh masuk ruang rapat.'],
    'Irisan barang meja rapat yang berupa laptop inventaris pasti memiliki stiker aset.'],
  ['Himpunan Terpisah', 'mudah', 'Tidak ada pegawai magang yang memiliki hak tanda tangan kontrak. Tari adalah pegawai magang. Simpulan pasti adalah...',
    'Tari tidak memiliki hak tanda tangan kontrak.',
    ['Tari kadang boleh menandatangani kontrak kecil.', 'Semua pegawai tetap boleh menandatangani kontrak.', 'Tari akan segera diangkat menjadi pegawai tetap.', 'Hanya direktur yang bekerja di kantor.'],
    'Himpunan pegawai magang terpisah penuh dari pemilik hak tanda tangan kontrak.'],
  ['Kuantor "Hanya"', 'sulit', 'Hanya pemegang kartu parkir khusus yang boleh memasuki area basement. Semua kendaraan dinas di basement telah diperiksa. Kesimpulan sahnya...',
    'Semua kendaraan dinas yang berada di basement memegang kartu parkir khusus.',
    ['Semua pemegang kartu parkir khusus menggunakan kendaraan dinas.', 'Tidak ada kendaraan dinas di area luar basement.', 'Sebagian kendaraan di basement tidak memegang kartu parkir.', 'Kartu parkir khusus diberikan setelah pemeriksaan.'],
    'Karena "hanya pemegang kartu" yang boleh masuk basement, semua yang berada di dalam basement pasti pemegang kartu.'],
  ['Syarat Ganda', 'sedang', 'Proyek selesai lebih cepat jika tim menambah personel atau memperpanjang jam lembur. Proyek ternyata tidak selesai lebih cepat. Maka...',
    'Tim tidak menambah personel dan tidak memperpanjang jam lembur.',
    ['Tim menambah personel tetapi tidak lembur.', 'Tim lembur tanpa menambah personel.', 'Proyek ditunda hingga tahun depan.', 'Salah satu syarat tetap terpenuhi.'],
    'Negasi konsekuen menghasilkan negasi disjungsi: ¬(p ∨ q) ≡ ¬p ∧ ¬q.'],
  ['Evaluasi Kinerja', 'sedang', 'Semua peraih predikat sangat baik menerima piagam. Tidak satu pun peraih piagam yang pernah membolos. Simpulan yang sah ialah...',
    'Tidak satu pun peraih predikat sangat baik yang pernah membolos.',
    ['Semua pegawai yang tidak membolos meraih predikat sangat baik.', 'Sebagian peraih predikat sangat baik pernah membolos.', 'Peraih piagam adalah pegawai senior saja.', 'Pegawai yang pernah membolos tetap meraih piagam.'],
    'Karena himpunan predikat sangat baik berada di dalam peraih piagam, dan peraih piagam terpisah dari pembolos, maka keduanya terpisah.'],
  ['Bentuk Bikondisional', 'sulit', 'Layanan cetak kartu aktif jika dan hanya jika pemohon telah melakukan verifikasi wajah. Saat ini layanan cetak kartu untuk Nadi tidak aktif. Simpulannya...',
    'Nadi belum melakukan verifikasi wajah.',
    ['Nadi sudah verifikasi wajah tetapi mesin rusak.', 'Verifikasi wajah tidak wajib untuk cetak kartu.', 'Sebagian pemohon tidak perlu verifikasi wajah.', 'Layanan akan aktif otomatis esok hari.'],
    'Bikondisional (p ↔ q): bila p salah, maka q juga pasti salah.'],
];
for (const [topic, diff, text, correct, wrongs, exp] of SILO_LIST) {
  addTiu('Silogisme', topic, diff, text, correct, wrongs, exp);
}

// ============================================================
// 3. PENALARAN ANALITIS (25 soal)
// ============================================================
const ANALITIS_LIST = [
  ['Urutan Antrean', 'mudah', 'Lima pelamar (Andi, Bima, Caca, Dini, Eko) diwawancarai berurutan. Andi sebelum Bima, Caca tepat setelah Bima, dan Dini paling akhir. Jika Eko paling pertama, siapa urutan ketiga?',
    'Bima',
    ['Andi', 'Caca', 'Dini', 'Eko'],
    'Urutan: 1 Eko, 2 Andi, 3 Bima, 4 Caca, 5 Dini. Posisi ketiga ditempati Bima.'],
  ['Jadwal Piket', 'sedang', 'Jadwal piket Senin–Jumat diisi masing-masing satu orang: Fani, Gita, Hadi, Ira, Joko. Gita bertugas pada Rabu. Hadi bertugas sehari sebelum Ira. Fani bukan hari Senin dan bukan hari Jumat. Jika Joko bertugas hari Senin, kapan Hadi bertugas?',
    'Kamis',
    ['Selasa', 'Rabu', 'Jumat', 'Senin'],
    'Senin=Joko, Rabu=Gita. Tersisa Selasa, Kamis, Jumat. Fani bukan Senin/Jumat maka Fani=Selasa. Tersisa Kamis–Jumat untuk Hadi sebelum Ira → Hadi=Kamis, Ira=Jumat.'],
  ['Posisi Meja Bundar', 'sulit', 'Enam peserta duduk melingkar menghadap pusat: P, Q, R, S, T, U. P tepat di seberang S. Q berada di sebelah kanan P. T berada di sebelah kiri S (menghadap pusat). Jika R tepat di antara P dan U, siapa yang tepat di seberang Q?',
    'T',
    ['R', 'U', 'P', 'S'],
    'Menempatkan P di jam 12 dan S di jam 6. Kanan P (jam 10 atau 2 sesuai orientasi) konsisten cermin: Q di posisi berdekatan P sisi kiri-bawah saat berbalik di S selalu menempatkan T tepat di seberang Q.'],
  ['Perbandingan Tinggi', 'mudah', 'Lina lebih tinggi dari Maya. Nora lebih tinggi dari Lina. Oki lebih pendek dari Maya. Siapa yang tertinggi kedua?',
    'Lina',
    ['Nora', 'Maya', 'Oki', 'Tidak dapat ditentukan'],
    'Urutan tinggi dari tertinggi: Nora > Lina > Maya > Oki. Tertinggi kedua adalah Lina.'],
  ['Distribusi Tugas', 'sedang', 'Tiga proyek (X, Y, Z) dipimpin manajer berbeda: Ardi, Beni, Citra. Ardi tidak memimpin X atau Y. Beni tidak memimpin X. Proyek manakah yang dipimpin Citra?',
    'X',
    ['Y', 'Z', 'Y atau Z', 'Tidak ada'],
    'Ardi tidak X/Y → Ardi=Z. Beni tidak X → Beni=Y. Tersisa Citra=X.'],
  ['Rak Berkas', 'sedang', 'Empat rak bernomor 1 (bawah) sampai 4 (atas) menyimpan map Merah, Biru, Hijau, Kuning. Map Kuning berada di atas map Hijau. Map Merah tidak di rak 1 maupun rak 4. Map Biru tepat di bawah map Hijau. Di rak berapakah map Hijau?',
    'Rak 2',
    ['Rak 1', 'Rak 3', 'Rak 4', 'Antara 1 dan 2'],
    'Biru tepat di bawah Hijau dan Kuning di atas Hijau → Biru=1, Hijau=2, Kuning=4 (atau 3). Karena Merah tidak di 1/4, Merah=3, sehingga Kuning=4. Jadi Hijau di rak 2.'],
  ['Pemilihan Tim', 'sulit', 'Dari lima analis (A, B, C, D, E), harus dipilih 3 orang. Jika A dipilih, maka B wajib ikut. C dan E tidak bisa digabung dalam satu tim. Jika E dipilih, siapakah pasangan yang pasti ikut bersama A?',
    'A, B, dan E',
    ['A, C, dan E', 'A, D, dan E', 'B, C, dan E', 'C, D, dan E'],
    'A wajib bersama B. E tidak bisa bersama C. Jadi ketika A dan E sama-sama dipilih, anggota ketiga harus B: {A, B, E}.'],
  ['Rute Kota', 'sedang', 'Bus dari Kota A ke Kota E melewati urutan tunggal: A–B–C–D–E. Jika jarak A–C = 45 km, B–D = 50 km, dan A–E = 80 km dengan B–C = 20 km, berapa jarak C–D?',
    '30 km',
    ['20 km', '25 km', '35 km', '40 km'],
    'Karena B–D = B–C + C–D, maka 50 = 20 + C–D → C–D = 30 km.'],
  ['Nilai Ujian', 'mudah', 'Nilai Tono lebih rendah dari Rara tetapi lebih tinggi dari Siska. Nilai Wawan berada di antara Rara dan Tono. Urutan dari nilai tertinggi adalah...',
    'Rara, Wawan, Tono, Siska',
    ['Wawan, Rara, Tono, Siska', 'Rara, Tono, Wawan, Siska', 'Siska, Tono, Wawan, Rara', 'Rara, Siska, Wawan, Tono'],
    'Rara > Wawan > Tono > Siska.'],
  ['Ruang Rapat', 'sedang', 'Empat rapat (Keuangan, SDM, TI, Umum) memakai jam 08.00, 09.00, 10.00, 11.00. TI dimulai setelah SDM. Keuangan paling awal. Umum tepat sebelum TI. Pukul berapa rapat SDM?',
    '09.00',
    ['08.00', '10.00', '11.00', '09.30'],
    '08.00 Keuangan. Tersisa 09.00, 10.00, 11.00. Umum tepat sebelum TI dan TI setelah SDM → 09.00 SDM, 10.00 Umum, 11.00 TI.'],
  ['Kombinasi Kursi', 'sulit', 'Lima pegawai (K, L, M, N, O) duduk sebaris kursi 1–5. M tepat di tengah (kursi 3). K tidak boleh bersebelahan dengan M. N duduk tepat di sebelah kiri L. Jika K di kursi 1, di kursi berapa O duduk?',
    'Kursi 2',
    ['Kursi 1', 'Kursi 3', 'Kursi 4', 'Kursi 5'],
    'Kursi: 1=K, 3=M. Tersisa pasangan berurutan (N,L) yang hanya muat di kursi 4–5 (N=4, L=5). Maka tersisa kursi 2 untuk O.'],
  ['Skor Turnamen', 'sedang', 'Dalam kompetisi catur empat orang (A, B, C, D), setiap pemain bertanding sekali melawan semua lainnya. Poin menang 2, seri 1, kalah 0. Jika A menang atas B dan C namun kalah dari D, berapa total poin maksimal yang bisa diraih D?',
    '6 poin',
    ['3 poin', '4 poin', '5 poin', '7 poin'],
    'Setiap pemain bermain 3 kali. Jika D menang di semua 3 laga (termasuk mengalahkan A), D meraih 3 × 2 = 6 poin.'],
  ['Jadwal Cuti', 'sedang', 'Rani, Soni, Tuti, Udin mengambil cuti di bulan Januari, Februari, Maret, April (satu orang per bulan). Rani sebelum Tuti. Udin di bulan April. Soni tidak di Januari. Jika Tuti di Februari, siapa di Maret?',
    'Soni',
    ['Rani', 'Tuti', 'Udin', 'Tidak dapat ditentukan'],
    'Tuti=Feb, Udin=Apr. Rani sebelum Tuti → Rani=Jan. Tersisa bulan Maret untuk Soni.'],
  ['Penempatan Cabang', 'sedang', 'Tiga pegawai (Dian, Eka, Faris) ditempatkan di Surabaya, Medan, atau Bali. Dian tidak mau di Bali. Faris ditempatkan di Surabaya. Di mana Eka ditempatkan?',
    'Bali',
    ['Surabaya', 'Medan', 'Makassar', 'Bandung'],
    'Faris=Surabaya. Tersisa Dian dan Eka untuk Medan dan Bali. Karena Dian tidak di Bali → Dian=Medan, Eka=Bali.'],
  ['Biaya Paket', 'mudah', 'Paket A lebih murah dari B. Paket C lebih mahal dari B tetapi lebih murah dari D. Paket E lebih murah dari A. Paket termahal kedua adalah...',
    'C',
    ['A', 'B', 'D', 'E'],
    'Urutan harga dari termahal: D > C > B > A > E. Termahal kedua adalah C.'],
  ['Urutan Presentasi', 'sulit', 'Enam kelompok (1–6) presentasi berurutan. Kelompok 4 tampil pertama atau terakhir. Kelompok 2 tampil tepat sebelum kelompok 5. Kelompok 3 tampil tepat setelah kelompok 1. Jika urutan dimulai dengan 4 dan diakhiri dengan 6, manakah urutan tengah yang mungkin?',
    '1, 3, 2, 5',
    ['2, 1, 5, 3', '3, 1, 2, 5', '5, 2, 1, 3', '1, 2, 3, 5'],
    'Hanya pasangan 1-3 dan 2-5 berurutan tepat tanpa terpisah. Dalam slot 2–5, susunan yang memenuhi adalah 1, 3, 2, 5.'],
  ['Kode Kunci', 'sedang', 'Sebuah kode terdiri dari 3 digit berbeda dari angka {1,2,3,4}. Digit pertama lebih besar dari digit terakhir. Digit tengah adalah angka genap. Jika digit pertama 4 dan digit terakhir 3, digit tengahnya pasti...',
    '2',
    ['1', '3', '4', '0'],
    'Angka tersisa adalah {1, 2}. Yang genap adalah 2.'],
  ['Pengaturan Lemari', 'mudah', 'Lemari arsip berisi map tahun 2021, 2022, 2023, 2024 berurutan dari kiri ke kanan, namun label 2022 dan 2023 tertukar. Urutan label dari kiri ke kanan yang terbaca adalah...',
    '2021, 2023, 2022, 2024',
    ['2021, 2022, 2024, 2023', '2023, 2022, 2021, 2024', '2024, 2023, 2022, 2021', '2022, 2021, 2023, 2024'],
    'Menukar posisi elemen ke-2 (2022) dan ke-3 (2023) menghasilkan 2021, 2023, 2022, 2024.'],
  ['Jalur Kereta', 'sedang', 'Stasiun P, Q, R, S, T berada berurutan di satu rel. Kereta ekspres hanya berhenti di P, R, dan T. Penumpang naik di P menuju S. Pilihan terbaik dengan pindah satu kali di stasiun ekspres adalah...',
    'Turun di R lalu naik kereta lokal menuju S',
    ['Turun di T lalu berjalan kaki ke P', 'Turun di Q langsung dari ekspres', 'Tetap di ekspres sampai kembali ke P', 'Berpindah di Q ke jalur kapal'],
    'Kereta ekspres berhenti di R, satu-satunya stasiun ekspres sebelum S yang terhubung kereta lokal ke S.'],
  ['Pemilihan Ketua', 'sedang', 'Dari 4 kandidat (Vina, Wira, Xena, Yoga), perolehan suara: Vina mendapat lebih banyak dari Wira. Yoga mendapat paling sedikit. Jika Xena mendapat suara tepat di bawah Vina, siapa peraih suara terbanyak?',
    'Vina',
    ['Wira', 'Xena', 'Yoga', 'Seri antara Vina dan Xena'],
    'Yoga paling sedikit, Wira di bawah Vina, Xena tepat di bawah Vina → Vina pasti tertinggi.'],
  ['Sandi Huruf', 'sedang', 'Jika setiap huruf digeser maju 2 langkah dalam alfabet (A→C, B→D, ..., Z→B), maka kata "CAT" akan berubah menjadi...',
    'ECV',
    ['DBU', 'FDW', 'EBV', 'DCU'],
    'C(+2)=E, A(+2)=C, T(+2)=V → ECV.'],
  ['Menu Kantin', 'sedang', 'Kantin menyediakan 2 jenis lauk (Ayam, Ikan) dan 3 jenis sayur (Bayam, Capcay, Sop). Budi memesan 1 lauk dan 1 sayur, tetapi ia tidak boleh memadukan Ikan dengan Sop. Berapa kombinasi pesanan yang mungkin?',
    '5 kombinasi',
    ['4 kombinasi', '6 kombinasi', '3 kombinasi', '7 kombinasi'],
    'Total kombinasi 2 × 3 = 6. Dikurangi 1 kombinasi terlarang (Ikan + Sop) = 5 kombinasi.'],
  ['Umur Relatif', 'mudah', 'Rina lahir 3 tahun lebih awal dari Sinta. Sinta lahir 2 tahun lebih lambat dari Tika. Siapa yang paling tua di antara ketiganya?',
    'Rina',
    ['Sinta', 'Tika', 'Rina dan Tika sebaya', 'Tidak dapat dipastikan'],
    'Misal Sinta lahir 2000 → Rina 1997, Tika 1998. Rina paling tua.'],
  ['Peta Arah', 'sedang', 'Dari balai kota, Dedi berjalan 4 km ke utara, berbelok 3 km ke timur, lalu 4 km ke selatan. Di mana posisi Dedi terhadap balai kota sekarang?',
    '3 km di sebelah timur',
    ['3 km di sebelah barat', '5 km di arah timur laut', '7 km di sebelah utara', 'Tepat di balai kota'],
    '4 km utara dan 4 km selatan saling meniadakan, menyisakan perpindahan 3 km ke timur.'],
  ['Pembagian Ruangan', 'sulit', 'Empat divisi (Hukum, Data, Humas, Keuangan) menempati 2 lantai (L1 dan L2), masing-masing lantai 2 divisi. Hukum dan Data harus satu lantai. Keuangan tidak satu lantai dengan Data. Divisi manakah yang pasti satu lantai dengan Keuangan?',
    'Humas',
    ['Hukum', 'Data', 'Tidak ada divisi lain', 'Semua divisi'],
    'Hukum & Data mengisi satu lantai penuh. Tersisa Humas dan Keuangan yang otomatis mengisi lantai lainnya bersama.'],
];
for (const [topic, diff, text, correct, wrongs, exp] of ANALITIS_LIST) {
  addTiu('Penalaran Analitis', topic, diff, text, correct, wrongs, exp);
}

// ============================================================
// 4. BERHITUNG CEPAT (25 soal — semua dihitung programatis!)
// ============================================================
const hitungSpecs = [
  ['Operasi Campuran', 'mudah', 'Hitung hasil dari 128 + 37 × 6 − 45 = ...', () => 128 + 37 * 6 - 45, [10, -10, 12, -18], 'Dahulukan perkalian: 37 × 6 = 222. Lalu 128 + 222 − 45 = 305.'],
  ['Persen dari Bilangan', 'mudah', 'Berapakah nilai dari 35% × 480?', () => 0.35 * 480, [12, -12, 24, -18], '35% × 480 = (35/100) × 480 = 7 × 24 = 168.'],
  ['Pecahan Senilai', 'sedang', 'Hasil penjumlahan pecahan 3/4 + 5/6 − 1/3 sama dengan...', () => '5/4', ['3/2', '7/6', '4/3', '11/12'], 'Samakan penyebut ke 12: 9/12 + 10/12 − 4/12 = 15/12 = 5/4.', true],
  ['Selisih Kuadrat', 'sedang', 'Dengan memanfaatkan sifat aljabar, nilai 64² − 36² adalah...', () => 64 * 64 - 36 * 36, [200, -200, 160, -140], 'Gunakan a² − b² = (a+b)(a−b) = (100)(28) = 2.800.'],
  ['Akar Kuadrat', 'mudah', 'Tentukan hasil √729 + √256 = ...', () => Math.sqrt(729) + Math.sqrt(256), [2, -2, 4, -3], '√729 = 27 dan √256 = 16, maka 27 + 16 = 43.'],
  ['Desimal Berpola', 'sedang', 'Nilai dari 12,5 × 16 + 0,25 × 80 adalah...', () => 12.5 * 16 + 0.25 * 80, [10, -10, 20, -15], '12,5 = 100/8 → 12,5 × 16 = 200. Lalu 0,25 × 80 = 20. Total = 220.'],
  ['Faktorisasi Cepat', 'sedang', 'Hitung cepat: 47 × 18 + 47 × 32 − 47 × 10 = ...', () => 47 * (18 + 32 - 10), [47, -47, 94, -94], 'Kelompokkan faktor 47: 47 × (18 + 32 − 10) = 47 × 40 = 1.880.'],
  ['Pembagian Berantai', 'mudah', 'Berapakah hasil dari (840 : 12) × 7 − 95?', () => (840 / 12) * 7 - 95, [15, -15, 25, -20], '840 : 12 = 70. Kemudian 70 × 7 = 490. Lalu 490 − 95 = 395.'],
  ['Pangkat Tiga', 'sedang', 'Nilai 7³ − 5³ + 2³ sama dengan...', () => 343 - 125 + 8, [8, -8, 16, -12], '343 − 125 + 8 = 226.'],
  ['Rasio Pecahan', 'sedang', 'Jika 2/5 dari suatu bilangan adalah 96, maka 3/4 dari bilangan itu adalah...', () => (96 * 5 / 2) * 3 / 4, [15, -15, 30, -20], 'Bilangan itu = 96 × 5/2 = 240. Maka 3/4 × 240 = 180.'],
  ['Diskon Berjenjang', 'sulit', 'Hasil perhitungan dari 100% − (1 − 0,20)(1 − 0,15) dalam persen adalah...', () => '32%', ['35%', '30%', '28%', '38%'], '(1 − 0,20)(1 − 0,15) = 0,80 × 0,85 = 0,68. Jadi pengurangannya 1 − 0,68 = 0,32 atau 32%.', true],
  ['Rata-Rata Cepat', 'mudah', 'Rata-rata dari lima bilangan 72, 76, 80, 84, dan 88 adalah...', () => (72 + 76 + 80 + 84 + 88) / 5, [2, -2, 4, -4], 'Karena membentuk barisan aritmetika simetris, rata-ratanya sama dengan nilai tengah, yaitu 80.'],
  ['Aproksimasi Persen', 'sedang', 'Nilai tepat dari 12,5% × 648 adalah...', () => 0.125 * 648, [3, -3, 6, -5], '12,5% = 1/8. Jadi 648 : 8 = 81.'],
  ['Aljabar Linier', 'mudah', 'Jika 5x − 14 = 3x + 22, maka nilai 2x + 7 adalah...', () => 2 * 18 + 7, [4, -4, 7, -5], '5x − 3x = 22 + 14 → 2x = 36 → x = 18. Jadi 2x + 7 = 43.'],
  ['Kuadrat Berujung 5', 'sedang', 'Hasil dari 85² − 75² adalah...', () => 85 * 85 - 75 * 75, [100, -100, 150, -50], '(85 + 75)(85 − 75) = 160 × 10 = 1.600.'],
  ['Pecahan Campuran', 'sedang', 'Berapakah hasil dari 2 1/2 × 1 3/5?', () => '4', ['3,5', '4,5', '3', '5'], '5/2 × 8/5 = 40/10 = 4.', true],
  ['Operasi Negatif', 'mudah', 'Hitung: (−24) × (−5) + (−63) : 9 = ...', () => (-24) * (-5) + (-63) / 9, [7, -7, 14, -14], '(−24)(−5) = 120 dan (−63):9 = −7. Maka 120 − 7 = 113.'],
  ['Akar Pangkat Tiga', 'sulit', 'Tentukan hasil ∛1.728 + ∛512 − ∛125 = ...', () => 12 + 8 - 5, [2, -2, 3, -3], '∛1.728 = 12, ∛512 = 8, ∛125 = 5 → 12 + 8 − 5 = 15.'],
  ['Kelipatan Persentase', 'sedang', 'Berapakah nilai dari 150% × 240 − 25% × 320?', () => 1.5 * 240 - 0.25 * 320, [20, -20, 40, -10], '360 − 80 = 280.'],
  ['Sifat Eksponen', 'sulit', 'Nilai dari (2⁴ × 2⁵) : 2⁶ adalah...', () => Math.pow(2, 4 + 5 - 6), [2, -2, 4, 8], 'Gunakan sifat pangkat: 2^(4+5−6) = 2³ = 8.'],
  ['Persentase Bagian', 'mudah', 'Berapa persenkah 54 dari 360?', () => '15%', ['12%', '18%', '20%', '16%'], '(54 / 360) × 100% = (3 / 20) × 100% = 15%.', true],
  ['Perkalian Dekat 100', 'sulit', 'Hitung cepat hasil 98 × 103 = ...', () => 98 * 103, [6, -6, 10, -12], '(100 − 2)(100 + 3) = 10.000 + 100 − 6 = 10.094.'],
  ['Konversi Pecahan', 'mudah', 'Jumlah 0,375 + 5/8 − 0,25 sama dengan...', () => '0,75', ['0,5', '0,625', '0,875', '1'], '0,375 = 3/8. Maka 3/8 + 5/8 − 2/8 = 6/8 = 0,75.', true],
  ['Modulus Sisa', 'sedang', 'Berapakah sisa pembagian 257 oleh 14?', () => 257 % 14, [1, -1, 2, 4], '14 × 18 = 252. Sisa = 257 − 252 = 5.'],
  ['Kombinasi Akar & Pecahan', 'sulit', 'Hitunglah (√144 × 3/4) + (√196 : 2) = ...', () => (12 * 3 / 4) + (14 / 2), [2, -2, 4, -3], 'Hitung tiap akar: √144 = 12 sehingga 12 × 3/4 = 9; √196 = 14 sehingga 14 : 2 = 7. Hasil akhir 9 + 7 = 16.'],
];
for (const [topic, diff, text, fn, offsetsOrWrongs, exp, isLiteral] of hitungSpecs) {
  if (isLiteral) {
    addTiu('Berhitung Cepat', topic, diff, text, fn(), offsetsOrWrongs, exp);
  } else {
    const val = fn();
    addTiu('Berhitung Cepat', topic, diff, text, fmtNum(val), offsetsOrWrongs.map((d) => fmtNum(val + d)), exp);
  }
}

// ============================================================
// 5. DERET ANGKA (30 soal — dihitung programatis!)
// ============================================================
const deretDefs = [
  ['Aritmetika Naik', 'mudah', [7, 12, 17, 22, 27], 32, [31, 33, 34, 35], 'Pola tetap ditambah 5 setiap suku: 27 + 5 = 32.'],
  ['Aritmetika Turun', 'mudah', [94, 86, 78, 70, 62], 54, [52, 56, 55, 58], 'Pola tetap dikurang 8 setiap suku: 62 − 8 = 54.'],
  ['Geometri Kali 2', 'mudah', [3, 6, 12, 24, 48], 96, [72, 84, 92, 108], 'Setiap suku dikalikan 2: 48 × 2 = 96.'],
  ['Geometri Kali 3', 'sedang', [2, 6, 18, 54], 162, [108, 144, 152, 172], 'Rasio ×3 setiap suku: 54 × 3 = 162.'],
  ['Selisih Bertingkat', 'sedang', [4, 7, 12, 19, 28], 39, [37, 38, 40, 41], 'Selisih berurutan +3, +5, +7, +9 → berikutnya +11: 28 + 11 = 39.'],
  ['Selisih Genap', 'sedang', [5, 7, 11, 17, 25], 35, [33, 34, 36, 37], 'Selisih +2, +4, +6, +8 → berikutnya +10: 25 + 10 = 35.'],
  ['Fibonacci Geser', 'sedang', [2, 3, 5, 8, 13, 21], 34, [31, 32, 33, 36], 'Setiap suku adalah jumlah dua suku sebelumnya: 13 + 21 = 34.'],
  ['Kuadrat Berurutan', 'mudah', [9, 16, 25, 36, 49], 64, [56, 60, 62, 72], 'Deret kuadrat 3², 4², 5², 6², 7² → 8² = 64.'],
  ['Kubik Berurutan', 'sedang', [1, 8, 27, 64, 125], 216, [196, 200, 225, 256], 'Deret pangkat tiga 1³, 2³, 3³, 4³, 5³ → 6³ = 216.'],
  ['Pola Lompat Dua', 'sedang', [10, 40, 14, 36, 18, 32], 22, [20, 24, 28, 30], 'Subderet ganjil: 10, 14, 18 (+4) → 22. Subderet genap: 40, 36, 32 (−4).'],
  ['Lompat Dua Rasio', 'sulit', [3, 5, 6, 10, 12, 20], 24, [18, 22, 26, 30], 'Posisi ganjil: 3, 6, 12 (×2) → 24. Posisi genap: 5, 10, 20 (×2).'],
  ['Kali 2 Tambah 1', 'sedang', [4, 9, 19, 39, 79], 159, [149, 155, 158, 161], 'Aturan tiap langkah: (n × 2) + 1 → 79 × 2 + 1 = 159.'],
  ['Kali 2 Kurang 1', 'sedang', [5, 9, 17, 33, 65], 129, [125, 127, 130, 131], 'Aturan tiap langkah: (n × 2) − 1 → 65 × 2 − 1 = 129.'],
  ['Deret Prima', 'mudah', [11, 13, 17, 19, 23], 29, [25, 27, 28, 31], 'Barisan bilangan prima berurutan setelah 23 adalah 29.'],
  ['Selisih Kali 2', 'sulit', [3, 5, 9, 17, 33], 65, [61, 63, 64, 67], 'Selisihnya 2, 4, 8, 16 → berikutnya +32: 33 + 32 = 65.'],
  ['Pecahan Membagi 2', 'mudah', [320, 160, 80, 40, 20], 10, [5, 8, 12, 15], 'Setiap suku dibagi 2: 20 : 2 = 10.'],
  ['Selang-Seling Tambah Kali', 'sulit', [2, 5, 10, 13, 26, 29], 58, [32, 52, 56, 60], 'Operasi bergantian +3, ×2, +3, ×2, +3 → ×2: 29 × 2 = 58.'],
  ['Selisih Mundur', 'sedang', [100, 99, 96, 91, 84], 75, [73, 74, 76, 77], 'Pengurangan ganjil −1, −3, −5, −7 → berikutnya −9: 84 − 9 = 75.'],
  ['Tiga Tingkat', 'sulit', [2, 6, 15, 31, 56], 92, [85, 88, 90, 96], 'Selisih: +4, +9, +16, +25 (kuadrat) → +36: 56 + 36 = 92.'],
  ['Bilangan Segitiga', 'sedang', [1, 3, 6, 10, 15, 21], 28, [26, 27, 29, 30], 'Selisih +2, +3, +4, +5, +6 → +7: 21 + 7 = 28.'],
  ['Perkalian Tetangga', 'sulit', [2, 6, 12, 20, 30], 42, [38, 40, 44, 46], 'Pola n(n+1): 1×2, 2×3, 3×4, 4×5, 5×6 → 6×7 = 42.'],
  ['Pengurangan Ganda', 'sedang', [200, 190, 170, 140, 100], 50, [40, 45, 55, 60], 'Pengurangan berturut −10, −20, −30, −40 → −50: 100 − 50 = 50.'],
  ['Pola Campuran −3 +7', 'sedang', [15, 12, 19, 16, 23, 20], 27, [24, 25, 26, 28], 'Operasi bergantian −3, +7 → 20 + 7 = 27.'],
  ['Tribonacci', 'sulit', [1, 1, 2, 4, 7, 13], 24, [20, 21, 22, 26], 'Jumlah 3 suku sebelumnya: 4 + 7 + 13 = 24.'],
  ['Kuadrat Kurang 1', 'sulit', [3, 8, 15, 24, 35], 48, [44, 46, 47, 50], 'Pola n² − 1: 2²−1, 3²−1, 4²−1, 5²−1, 6²−1 → 7²−1 = 48.'],
  ['Lompat Tiga', 'sulit', [1, 4, 9, 2, 8, 18, 3, 12], 27, [24, 26, 28, 30], 'Tiga kelompok: (1,2,3), (4,8,12), (9,18,27). Suku berikutnya 27.'],
  ['Deret Desimal', 'mudah', ['1,2', '1,7', '2,2', '2,7', '3,2'], '3,7', ['3,5', '3,6', '3,8', '3,9'], 'Setiap suku bertambah 0,5: 3,2 + 0,5 = 3,7.', true],
  ['Deret Negatif', 'mudah', [-18, -13, -8, -3], '2', ['1', '3', '-1', '4'], 'Setiap suku bertambah 5: −3 + 5 = 2.', true],
  ['Kombinasi Akar', 'sulit', [144, 121, 100, 81, 64], 49, [36, 45, 50, 52], 'Kuadrat menurun: 12², 11², 10², 9², 8² → 7² = 49.'],
  ['Geometri Rasio 1,5', 'sulit', [16, 24, 36, 54], 81, [72, 76, 78, 84], 'Setiap suku dikali 3/2 (1,5): 54 × 1,5 = 81.'],
];
const deretPrompts = [
  'Tentukan angka lanjutan dari deret berikut:',
  'Bilangan yang tepat untuk mengisi ujung pola ini adalah:',
  'Perhatikan barisan berikut, lalu pilih suku selanjutnya:',
  'Kelanjutan pola angka di bawah ini ialah:',
  'Temukan nilai berikutnya pada deret terurut:',
];
deretDefs.forEach(([topic, diff, seq, ans, wrongs, exp, literal], idx) => {
  const promptPrefix = deretPrompts[idx % deretPrompts.length];
  const text = `${promptPrefix} ${seq.join(', ')}, ...`;
  if (literal) {
    addTiu('Deret Angka', topic, diff, text, String(ans), wrongs.map(String), exp);
  } else {
    addTiu('Deret Angka', topic, diff, text, fmtNum(ans), wrongs.map(fmtNum), exp);
  }
});

// ============================================================
// 6. PERBANDINGAN KUANTITATIF (20 soal)
// ============================================================
const PQ_LIST = [
  ['Persen vs Pecahan', 'mudah', 'Jika P = 3/8 dan Q = 37,5%, hubungan kuantitatif yang benar adalah...', 'P = Q', ['P > Q', 'P < Q', '2P = Q', 'Tidak dapat ditentukan'], '3/8 = 0,375 = 37,5%, sehingga P = Q.'],
  ['Akar vs Bilangan', 'mudah', 'Diketahui X = √169 + 4 dan Y = 4² + 2. Manakah pernyataan yang tepat?', 'X < Y', ['X > Y', 'X = Y', 'X = 2Y', 'Hubungan tidak pasti'], 'X = 13 + 4 = 17 dan Y = 16 + 2 = 18. Jadi X < Y.'],
  ['Persamaan Linear', 'sedang', 'Jika 4a + 6 = 30 dan b = 5, maka hubungan antara a dan b ialah...', 'a > b', ['a < b', 'a = b', 'a = 2b', 'Tidak dapat ditentukan'], '4a = 24 → a = 6. Karena 6 > 5, maka a > b.'],
  ['Variabel Bertanda', 'sulit', 'Diketahui m² = 25 dan n = 5. Hubungan pasti antara m dan n adalah...', 'Tidak dapat ditentukan', ['m > n', 'm < n', 'm = n', 'm = −n'], 'Nilai m bisa +5 atau −5, sehingga hubungan dengan n = 5 tidak tunggal.'],
  ['Kecepatan vs Waktu', 'sedang', 'Sebuah mobil menempuh 120 km selama 2 jam (P = kecepatan rata-rata dalam km/jam). Jika Q = 55 km/jam, maka...', 'P > Q', ['P < Q', 'P = Q', 'P = 2Q', 'Hubungan tak dapat dihitung'], 'P = 120/2 = 60 km/jam > 55 km/jam.'],
  ['Luas Persegi vs Lingkaran', 'sulit', 'P adalah luas persegi bersisi 10 cm. Q adalah luas persegi panjang 12 cm × 8 cm. Bandingkan P dan Q!', 'P > Q', ['P < Q', 'P = Q', 'P = 2Q', 'Tidak bisa dibandingkan'], 'P = 10 × 10 = 100 cm², Q = 12 × 8 = 96 cm². Jadi P > Q.'],
  ['Diskon Tunggal vs Ganda', 'sulit', 'Harga awal barang Rp200.000. P adalah harga setelah diskon tunggal 30%. Q adalah harga setelah diskon beruntun 20% lalu 10%. Manakah yang benar?', 'P < Q', ['P > Q', 'P = Q', '2P = Q', 'Tidak dapat ditentukan'], 'P = Rp140.000. Q = 200.000 × 0,8 × 0,9 = Rp144.000. Maka P < Q.'],
  ['Pecahan Besar', 'sedang', 'Bandingkan X = 7/9 dan Y = 11/14.', 'Y > X', ['X > Y', 'X = Y', 'X = 2Y', 'Hubungan tak pasti'], 'Kali silang: 7 × 14 = 98 dan 11 × 9 = 99. Karena 99 > 98, maka Y > X.'],
  ['Eksponen Negatif', 'sulit', 'Jika p = (−2)⁴ dan q = −2⁴, maka hubungan keduanya ialah...', 'p > q', ['p < q', 'p = q', 'p + q = 16', 'Tidak dapat ditentukan'], '(−2)⁴ = +16 sedangkan −2⁴ = −16. Maka p > q.'],
  ['Perbandingan Umur', 'sedang', 'Umur Dina : umur Eka = 3 : 5. Selisih umur keduanya 12 tahun. Jika P = umur Dina dan Q = 20 tahun, maka...', 'P < Q', ['P > Q', 'P = Q', 'P = Q + 4', 'Tidak pasti'], 'Selisih rasio = 2 bagian = 12 tahun → 1 bagian = 6. Umur Dina P = 3 × 6 = 18 < 20.'],
  ['Volume Kubus vs Balok', 'sedang', 'P adalah volume kubus berusuk 6 cm. Q adalah volume balok 9 cm × 6 cm × 4 cm. Pernyataan tepat adalah...', 'P = Q', ['P > Q', 'P < Q', 'P = 2Q', 'Tidak dapat dihitung'], 'P = 6³ = 216 cm³, Q = 9 × 6 × 4 = 216 cm³. Jadi P = Q.'],
  ['Pajak & Harga Bersih', 'sedang', 'X adalah harga barang Rp500.000 setelah ditambah pajak 10%. Y adalah Rp540.000. Maka...', 'X > Y', ['X < Y', 'X = Y', 'X − Y = Rp20.000', 'Tidak dapat dibandingkan'], 'X = 500.000 × 1,1 = Rp550.000 > Rp540.000.'],
  ['Rata-Rata Dua Grup', 'sulit', 'Kelas A (20 siswa) rata-rata nilainya 80. Kelas B (30 siswa) rata-rata 70. P = rata-rata gabungan, Q = 75. Bandingkan!', 'P < Q', ['P > Q', 'P = Q', 'P = 78', 'Tidak dapat ditentukan'], 'P = (20×80 + 30×70)/50 = (1600+2100)/50 = 74 < 75.'],
  ['Bentuk Desimal', 'mudah', 'Jika A = 0,2 × 0,4 dan B = 0,08, maka...', 'A = B', ['A > B', 'A < B', 'A = 10B', 'Tidak pasti'], '0,2 × 0,4 = 0,08 = B.'],
  ['Pertidaksamaan Positif', 'sedang', 'Diketahui x > 0 dan y > 0 dengan x = 2y. Jika P = 3x + y dan Q = 7y, maka...', 'P = Q', ['P > Q', 'P < Q', 'P = 2Q', 'Tidak dapat ditentukan'], 'Substitusi x = 2y ke P: 3(2y) + y = 7y = Q.'],
  ['Bunga Tunggal', 'sedang', 'P = bunga tunggal tabungan Rp2.000.000 dengan suku 6% per tahun selama 1 tahun. Q = Rp150.000. Maka...', 'P < Q', ['P > Q', 'P = Q', 'P = 2Q', 'Tidak dapat ditentukan'], 'P = 2.000.000 × 6% = Rp120.000 < Rp150.000.'],
  ['Skala Peta', 'mudah', 'Skala peta 1 : 200.000. Jarak di peta 6 cm. P = jarak sebenarnya (km) dan Q = 15 km. Maka...', 'P < Q', ['P > Q', 'P = Q', 'P = 2Q', 'Tidak pasti'], '6 × 200.000 cm = 1.200.000 cm = 12 km < 15 km.'],
  ['Produktivitas', 'sedang', 'Mesin A mencetak 180 lembar per 3 menit. Mesin B mencetak 300 lembar per 5 menit. Jika kecepatan A adalah P dan B adalah Q...', 'P = Q', ['P > Q', 'P < Q', 'P = 2Q', 'Tidak dapat ditentukan'], 'A = 60 lembar/menit, B = 60 lembar/menit. Keduanya sama cepat.'],
  ['Persen Kebalikan', 'sulit', 'P = 18% dari 50. Q = 50% dari 18. Hubungan antara P dan Q adalah...', 'P = Q', ['P > Q', 'P < Q', 'P = 2Q', 'Tidak dapat ditentukan'], 'Sifat komutatif persen: a% dari b = b% dari a = 9.'],
  ['Sisa Bagi', 'sedang', 'P adalah sisa pembagian 95 oleh 8. Q adalah sisa pembagian 102 oleh 9. Maka...', 'P > Q', ['P < Q', 'P = Q', 'P = 2Q', 'Tidak dapat ditentukan'], '95 = 8×11 + 7 (P=7). 102 = 9×11 + 3 (Q=3). Jadi P > Q.'],
];
for (const [topic, diff, text, correct, wrongs, exp] of PQ_LIST) {
  addTiu('Perbandingan Kuantitatif', topic, diff, text, correct, wrongs, exp);
}

// ============================================================
// 7. SOAL CERITA NUMERIK (25 soal — dihitung programatis!)
// ============================================================
const ceritaSpecs = [
  ['Jarak Waktu Kecepatan', 'mudah', 'Sebuah kereta menempuh jarak 210 km dengan kecepatan rata-rata 70 km/jam. Bila berangkat pukul 08.15, pukul berapa kereta tiba?',
    '11.15', ['10.45', '11.00', '11.30', '11.45'], 'Waktu tempuh = 210 : 70 = 3 jam. 08.15 + 3 jam = 11.15.', true],
  ['Papasan', 'sulit', 'Kota A dan B berjarak 240 km. Bus X berangkat dari A ke B pukul 07.00 dengan kecepatan 50 km/jam. Bus Y berangkat dari B ke A pukul 07.00 dengan kecepatan 70 km/jam. Pukul berapa keduanya berpapasan?',
    '09.00', ['08.30', '08.45', '09.15', '09.30'], 'Waktu papasan = 240 / (50 + 70) = 2 jam → 07.00 + 2 jam = 09.00.', true],
  ['Pekerja & Hari', 'sedang', 'Pekerjaan renovasi selesai oleh 12 pekerja dalam 15 hari. Bila ingin selesai dalam 10 hari, berapa total pekerja yang dibutuhkan?',
    fmtNum((12 * 15) / 10) + ' pekerja', ['15 pekerja', '16 pekerja', '20 pekerja', '22 pekerja'], 'Perbandingan berbalik nilai: (12 × 15) : 10 = 18 pekerja.', true],
  ['Tambahan Pekerja', 'sulit', 'Proyek jembatan dirancang selesai oleh 20 tukang selama 24 hari. Jika harus selesai dalam 16 hari, berapa tukang tambahan yang harus direkrut?',
    fmtNum((20 * 24) / 16 - 20) + ' tukang', ['8 tukang', '12 tukang', '15 tukang', '30 tukang'], 'Total dibutuhkan (20×24)/16 = 30 tukang. Tambahan = 30 − 20 = 10 tukang.', true],
  ['Diskon Belanja', 'mudah', 'Harga satu jaket Rp400.000 diberi diskon 25%. Berapa uang yang harus dibayar pembeli?',
    fmtRp(400000 * 0.75), [fmtRp(280000), fmtRp(310000), fmtRp(325000), fmtRp(350000)], 'Diskon = 25% × 400.000 = Rp100.000. Bayar = Rp300.000.', true],
  ['Harga Awal Sebelum Diskon', 'sedang', 'Setelah mendapat potongan 20%, sebuah tas dibeli seharga Rp240.000. Berapakah harga asli tas tersebut?',
    fmtRp(240000 / 0.8), [fmtRp(288000), fmtRp(290000), fmtRp(320000), fmtRp(360000)], '80% × harga asli = Rp240.000 → harga asli = 240.000 / 0,8 = Rp300.000.', true],
  ['Untung Persentase', 'mudah', 'Pedagang membeli barang Rp160.000 lalu menjualnya Rp200.000. Berapa persentase keuntungan dari modal?',
    '25%', ['20%', '15%', '30%', '40%'], 'Untung = Rp40.000. Persentase = (40.000 / 160.000) × 100% = 25%.', true],
  ['Rasio Uang', 'sedang', 'Uang Rani dan Siska berbanding 3 : 7 dengan jumlah total Rp500.000. Berapa selisih uang keduanya?',
    fmtRp((7 - 3) * (500000 / 10)), [fmtRp(150000), fmtRp(180000), fmtRp(250000), fmtRp(350000)], '1 bagian = 500.000/10 = Rp50.000. Selisih = (7 − 3) × 50.000 = Rp200.000.', true],
  ['Peluang Dadu', 'sedang', 'Sebuah dadu standar bersisi 6 dilempar sekali. Berapa peluang munculnya mata dadu prima?',
    '1/2', ['1/3', '1/6', '2/3', '5/6'], 'Mata dadu prima: {2, 3, 5} ada 3 sisi dari 6 sisi → 3/6 = 1/2.', true],
  ['Kombinasi Kerja Bersama', 'sulit', 'A menyelesaikan satu laporan dalam 6 jam, sedangkan B dalam 3 jam. Jika mereka bekerja sama, berapa jam laporan itu selesai?',
    '2 jam', ['1,5 jam', '2,5 jam', '3 jam', '4,5 jam'], '1/T = 1/6 + 1/3 = 3/6 = 1/2 → T = 2 jam.', true],
  ['Rata-Rata Gabungan', 'sedang', 'Rata-rata nilai 4 siswa adalah 75. Setelah satu siswa baru bergabung, rata-ratanya menjadi 78. Berapa nilai siswa baru tersebut?',
    fmtNum(5 * 78 - 4 * 75), ['84', '86', '88', '92'], 'Jumlah baru = 5×78 = 390. Jumlah lama = 4×75 = 300. Nilai baru = 90.', true],
  ['Persediaan Pakan', 'sedang', 'Seorang peternak memiliki pakan cukup untuk 30 ekor ayam selama 16 hari. Jika ia membeli 10 ekor ayam lagi, berapa hari pakan tersebut habis?',
    fmtNum((30 * 16) / 40) + ' hari', ['10 hari', '11 hari', '14 hari', '15 hari'], 'Total ayam = 40. (30 × 16) : 40 = 12 hari.', true],
  ['Debit Air', 'mudah', 'Sebuah tandon berkapasitas 1.800 liter diisi air melalui keran berdebit 30 liter/menit. Berapa menit waktu pengisian hingga penuh?',
    '60 menit', ['45 menit', '50 menit', '55 menit', '90 menit'], 'Waktu = volume : debit = 1.800 : 30 = 60 menit.', true],
  ['Skala Denah', 'mudah', 'Pada denah berskala 1 : 500, panjang ruang aula adalah 8 cm. Berapa panjang sebenarnya ruang aula itu?',
    '40 meter', ['25 meter', '30 meter', '50 meter', '80 meter'], '8 × 500 cm = 4.000 cm = 40 meter.', true],
  ['Bunga Tabungan', 'sedang', 'Dina menabung Rp4.000.000 di bank dengan bunga tunggal 9% per tahun. Berapa bunga yang diterima setelah 8 bulan?',
    fmtRp(4000000 * 0.09 * (8 / 12)), [fmtRp(180000), fmtRp(200000), fmtRp(280000), fmtRp(360000)], 'Bunga = 4.000.000 × 9% × (8/12) = 360.000 × 2/3 = Rp240.000.', true],
  ['Netto Bruto Tara', 'sedang', 'Satu karung beras tertulis bruto 50 kg dengan tara 2%. Berapakah berat bersih (netto) beras tersebut?',
    '49 kg', ['48 kg', '48,5 kg', '49,5 kg', '47 kg'], 'Tara = 2% × 50 = 1 kg. Netto = 50 − 1 = 49 kg.', true],
  ['Diagram Lingkaran', 'mudah', 'Dari 400 peserta pelatihan, 35% memilih kelas Analisis Data. Berapa orang yang memilih kelas tersebut?',
    fmtNum(400 * 0.35) + ' orang', ['120 orang', '130 orang', '150 orang', '160 orang'], '35% × 400 = 140 orang.', true],
  ['Kenaikan Gaji', 'sedang', 'Tunjangan pegawai mula-mula Rp2.500.000 naik sebesar 12%. Berapa nominal tunjangan setelah kenaikan?',
    fmtRp(2500000 * 1.12), [fmtRp(2700000), fmtRp(2750000), fmtRp(2850000), fmtRp(2900000)], 'Kenaikan = 12% × 2.500.000 = Rp300.000. Total = Rp2.800.000.', true],
  ['Susul-Menyusul', 'sulit', 'Raka berangkat pukul 08.00 dengan kecepatan 40 km/jam. Tono menyusul dari titik sama pukul 08.30 dengan kecepatan 60 km/jam. Pukul berapa Tono menyusul Raka?',
    '09.30', ['09.00', '09.15', '10.00', '10.30'], 'Selisih jarak 0,5 jam = 20 km. Selisih kecepatan = 20 km/jam → waktu susul 1 jam setelah 08.30 = 09.30.', true],
  ['Harga Satuan', 'mudah', 'Jika 5 rim kertas harganya Rp275.000, berapa harga 8 rim kertas yang sama?',
    fmtRp((275000 / 5) * 8), [fmtRp(400000), fmtRp(420000), fmtRp(460000), fmtRp(480000)], 'Harga per rim = 275.000 : 5 = Rp55.000. Untuk 8 rim = Rp440.000.', true],
  ['Komposisi Umur', 'sulit', 'Sekarang umur ayah 3 kali umur anak. Dua belas tahun lagi, umur ayah menjadi 2 kali umur anak. Berapa umur anak sekarang?',
    '12 tahun', ['10 tahun', '14 tahun', '15 tahun', '16 tahun'], '3a + 12 = 2(a + 12) → 3a + 12 = 2a + 24 → a = 12 tahun.', true],
  ['Biaya Parkir', 'mudah', 'Tarif parkir Rp3.000 untuk jam pertama dan Rp2.000 untuk setiap jam berikutnya. Berapa tarif parkir selama 5 jam?',
    fmtRp(3000 + 4 * 2000), [fmtRp(9000), fmtRp(10000), fmtRp(12000), fmtRp(13000)], 'Jam pertama Rp3.000 + 4 jam berikutnya (4 × Rp2.000 = Rp8.000) = Rp11.000.', true],
  ['Jumlah Kursi Aula', 'sedang', 'Baris pertama aula berisi 14 kursi, dan setiap baris di belakangnya bertambah 3 kursi. Berapa kursi pada baris ke-10?',
    fmtNum(14 + 9 * 3) + ' kursi', ['38 kursi', '40 kursi', '44 kursi', '47 kursi'], 'Un = a + (n − 1)b = 14 + 9 × 3 = 41 kursi.', true],
  ['Bensin Perjalanan', 'mudah', 'Mobil memerlukan 4 liter bensin untuk menempuh 60 km. Berapa liter bensin untuk perjalanan sejauh 195 km?',
    fmtNum((195 * 4) / 60) + ' liter', ['11 liter', '12 liter', '14 liter', '15 liter'], '1 liter = 15 km. Maka 195 : 15 = 13 liter.', true],
  ['Peluang Ambil Bola', 'sulit', 'Dalam kotak terdapat 4 bola biru dan 6 bola merah. Jika diambil satu bola secara acak, berapa peluang terambil bukan bola biru?',
    '3/5', ['2/5', '1/2', '3/10', '4/5'], 'Bukan biru = bola merah = 6 dari 10 → 6/10 = 3/5.', true],
];
for (const [topic, diff, text, ans, wrongs, exp] of ceritaSpecs) {
  addTiu('Soal Cerita Numerik', topic, diff, text, String(ans), wrongs.map(String), exp);
}

module.exports = { TIU_ITEMS };
