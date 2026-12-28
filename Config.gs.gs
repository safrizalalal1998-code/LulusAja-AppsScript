// LulusAja 2.0 — konfigurasi dasar untuk migrasi.
function getLulusAjaConfig_() {
  return {
    databaseKey: 'DATABASE_ID',
    lockTimeoutMs: 30000,
    targetVersion: '2.0.0',
    settingsSheet: 'Settings',
    defaults: {
      APP_NAME: 'LulusAja',
      MAINTENANCE: 'OFF',
      REGISTRATION: 'ON',
      PREMIUM: 'OFF',
      TIMEZONE: 'Asia/Jakarta',
      CURRENCY: 'IDR'
    }
  };
}

// Hanya memeriksa properti proyek tanpa membuka spreadsheet.
function cekKonfigurasiLulusAja() {
  const cfg = getLulusAjaConfig_();
  const id = PropertiesService.getScriptProperties()
    .getProperty(cfg.databaseKey);

  console.log('Target versi ' + cfg.targetVersion);
  console.log(id && id.trim()
    ? 'DATABASE_ID tersedia.'
    : 'DATABASE_ID belum diatur.');
}