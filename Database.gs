function setupDatabase_() {

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {

    const props = PropertiesService
      .getScriptProperties();

    let id = props.getProperty('DATABASE_ID');
    let db;

    if (id) {
      db = SpreadsheetApp.openById(id);
    } else {
      db = SpreadsheetApp.create(
        'LulusAja - Database Utama'
      );

      props.setProperty(
        'DATABASE_ID',
        db.getId()
      );

      db.getSheets()[0].setName('Users');
    }

    db.setSpreadsheetTimeZone('Asia/Jakarta');

    const tables = {

      Users: [
        'ID', 'Nama', 'Email', 'AuthID',
        'NoHP', 'Provinsi', 'Status',
        'TanggalDaftar'
      ],

      Admins: [
        'ID', 'Nama', 'Email',
        'Role', 'Status'
      ],

      Questions: [
        'ID', 'Kategori', 'Subkategori',
        'Pertanyaan', 'GambarURL',
        'A', 'B', 'C', 'D', 'E',
        'PoinA', 'PoinB', 'PoinC',
        'PoinD', 'PoinE',
        'Pembahasan', 'Kesulitan',
        'Status', 'TanggalDibuat'
      ],

      Packages: [
        'ID', 'NamaPaket', 'Deskripsi',
        'DurasiMenit', 'JumlahSoal',
        'JenisAkses', 'Harga', 'Status'
      ],

      PackageQuestions: [
        'PackageID', 'QuestionID', 'Urutan'
      ],

      Exams: [
        'ID', 'UserID', 'PackageID',
        'WaktuMulai', 'BatasWaktu',
        'WaktuSelesai', 'Status'
      ],

      Answers: [
        'ID', 'ExamID', 'QuestionID',
        'Jawaban', 'Poin', 'RaguRagu',
        'WaktuJawab'
      ],

      Results: [
        'ID', 'ExamID', 'UserID',
        'TWK', 'TIU', 'TKP',
        'TotalSkor', 'StatusKelulusan',
        'Tanggal'
      ],

      Rankings: [
        'ID', 'UserID', 'PackageID',
        'Skor', 'Peringkat', 'Tanggal'
      ],

      Payments: [
        'ID', 'UserID', 'Invoice',
        'Nominal', 'Metode',
        'ReferensiTransaksi',
        'Status', 'Tanggal'
      ],

      Subscriptions: [
        'ID', 'UserID', 'PaymentID',
        'Paket', 'TanggalMulai',
        'TanggalBerakhir', 'Status'
      ],

      Vouchers: [
        'ID', 'KodeVoucher', 'Diskon',
        'Kuota', 'Terpakai',
        'Kedaluwarsa', 'Status'
      ],

      Settings: [
        'Key', 'Value', 'Keterangan'
      ],

      ActivityLogs: [
        'ID', 'UserID', 'Aktivitas',
        'Keterangan', 'Waktu'
      ]

    };

    Object.entries(tables).forEach(
      ([name, headers]) => {

        let sheet = db.getSheetByName(name);

        if (!sheet) {
          sheet = db.insertSheet(name);
        }

        if (sheet.getLastRow() === 0) {

          const header = sheet.getRange(
            1, 1, 1, headers.length
          );

          header.setValues([headers]);

          header
            .setBackground('#064E3B')
            .setFontColor('#FFFFFF')
            .setFontWeight('bold')
            .setHorizontalAlignment('center');

          sheet.setFrozenRows(1);
          sheet.setRowHeight(1, 40);

          sheet.setColumnWidths(
            1, headers.length, 160
          );

          sheet.setTabColor('#10B981');

        }

      }
    );

    const settings = db.getSheetByName(
      'Settings'
    );

    if (settings.getLastRow() === 1) {

      const defaults = [
        ['APP_NAME', 'LulusAja', 'Nama website'],
        ['VERSION', '1.0.0', 'Versi aplikasi'],
        ['MAINTENANCE', 'OFF', 'Pemeliharaan'],
        ['REGISTRATION', 'ON', 'Pendaftaran'],
        ['PREMIUM', 'OFF', 'Fitur premium'],
        ['TIMEZONE', 'Asia/Jakarta', 'Zona waktu'],
        ['CURRENCY', 'IDR', 'Mata uang']
      ];

      settings.getRange(
        2, 1, defaults.length, 3
      ).setValues(defaults);

    }

    SpreadsheetApp.flush();

    console.log('DATABASE BERHASIL DISIAPKAN');
    console.log('Nama: ' + db.getName());
    console.log('Link: ' + db.getUrl());
    console.log('Jumlah tab: ' + db.getSheets().length);

  } finally {
    lock.releaseLock();
  }
}

function getDatabase_() {

  const id = PropertiesService
    .getScriptProperties()
    .getProperty('DATABASE_ID');

  if (!id) {
    throw new Error(
      'Database belum dibuat.'
    );
  }

  return SpreadsheetApp.openById(id);

}

