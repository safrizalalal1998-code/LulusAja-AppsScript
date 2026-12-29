'use strict';

// Shared Phase 01 validation, sanitization, passphrase policy, and Indonesian error mapping.
// Works identically in Node.js (require) and unit tests.

const MIN_PASSPHRASE_LENGTH = 8;
const MAX_PASSPHRASE_LENGTH = 256;

const PPPK_FIELDS = Object.freeze(['guru', 'teknis', 'kesehatan']);
const SCHOOL_LEVELS = Object.freeze({
  sd: { label: 'SD/MI', grades: [1, 2, 3, 4, 5, 6] },
  smp: { label: 'SMP/MTs', grades: [7, 8, 9] },
  sma: { label: 'SMA/MA', grades: [10, 11, 12] },
  smk: { label: 'SMK', grades: [10, 11, 12] },
});

function validateEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return { valid: false, error: 'Alamat email wajib diisi.' };
  if (clean.length > 254) return { valid: false, error: 'Alamat email terlalu panjang.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
    return { valid: false, error: 'Format alamat email belum valid.' };
  }
  return { valid: true, value: clean };
}

function sanitizeDisplayName(name) {
  const cleaned = String(name || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.slice(0, 80);
}

function validateDisplayName(name) {
  const value = sanitizeDisplayName(name);
  if (value.length < 2) {
    return { valid: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  return { valid: true, value };
}

function validatePassphrase(password) {
  const pwd = String(password || '');
  const reasons = [];
  if (!pwd) {
    return { valid: false, score: 0, strength: 'lemah', reasons: ['Kata sandi wajib diisi.'] };
  }
  if (pwd.length > MAX_PASSPHRASE_LENGTH) {
    return {
      valid: false,
      score: 0,
      strength: 'lemah',
      reasons: [`Kata sandi maksimal ${MAX_PASSPHRASE_LENGTH} karakter.`],
    };
  }
  if (pwd.length < MIN_PASSPHRASE_LENGTH) {
    reasons.push('Password minimal 8 karakter.');
  }

  let score = 0;
  if (pwd.length >= MIN_PASSPHRASE_LENGTH) score++;
  if (pwd.length >= 12) score++;
  if (pwd.length >= 16) score++;
  if (/[a-zA-Z]/.test(pwd) && /[0-9\s\W_]/.test(pwd)) score++;
  if (reasons.length > 0 && score >= 2) score = 1;

  const strengthMap = ['lemah', 'lemah', 'sedang', 'kuat', 'sangat kuat'];
  return {
    valid: reasons.length === 0,
    score: Math.min(4, Math.max(0, score)),
    strength: strengthMap[Math.min(4, Math.max(0, score))],
    reasons,
  };
}

function validateProgramChoice(program, programCode) {
  const p = String(program || '').trim().toLowerCase();
  const code = String(programCode || '').trim().toLowerCase();

  if (p === 'cpns') {
    if (code !== '') return { valid: false, error: 'Pilihan sub-program CPNS tidak valid.' };
    return { valid: true, program: 'cpns', programCode: '' };
  }
  if (p === 'pppk') {
    if (!PPPK_FIELDS.includes(code)) {
      return { valid: false, error: 'Pilih bidang PPPK: Guru, Teknis, atau Kesehatan.' };
    }
    return { valid: true, program: 'pppk', programCode: code };
  }
  if (p === 'school') {
    // Accepts structured "sd-5", "smp-8", "sma-11", "smk-12" or legacy grade "1".."12"
    const m = /^(sd|smp|sma|smk)-(\d{1,2})$/.exec(code);
    if (m) {
      const level = SCHOOL_LEVELS[m[1]];
      const grade = parseInt(m[2], 10);
      if (level && level.grades.includes(grade)) {
        return { valid: true, program: 'school', programCode: `${m[1]}-${grade}` };
      }
      return { valid: false, error: 'Jenjang dan kelas sekolah tidak sesuai.' };
    }
    if (/^(?:[1-9]|1[0-2])$/.test(code)) {
      return { valid: true, program: 'school', programCode: code };
    }
    return { valid: false, error: 'Pilih jenjang dan kelas sekolah (SD/MI, SMP/MTs, SMA/MA, atau SMK).' };
  }
  return { valid: false, error: 'Program belajar tidak dikenali.' };
}

function isRecentAuth(authTimeSec, nowSec = Math.floor(Date.now() / 1000), maxAgeSec = 300) {
  if (!Number.isFinite(authTimeSec) || authTimeSec <= 0) return false;
  return nowSec - authTimeSec <= maxAgeSec && authTimeSec <= nowSec + 60;
}

function mapAuthErrorIndonesian(code, mode = 'login') {
  const c = String(code || '');
  if (c === 'auth/email-already-in-use') {
    return 'Pendaftaran belum berhasil. Silakan coba masuk atau gunakan pemulihan kata sandi.';
  }
  if (c === 'auth/invalid-email' || c === 'auth/missing-email') {
    return 'Silakan masukkan alamat email yang valid.';
  }
  if (c === 'auth/weak-password') {
    return 'Password minimal 8 karakter.';
  }
  if (
    c === 'auth/invalid-credential' ||
    c === 'auth/wrong-password' ||
    c === 'auth/user-not-found'
  ) {
    if (mode === 'reset') {
      return 'Jika email terdaftar, kami telah mengirimkan tautan pemulihan kata sandi.';
    }
    return 'Email atau kata sandi belum sesuai.';
  }
  if (c === 'auth/user-disabled') {
    return 'Akun ini sedang dinonaktifkan. Hubungi dukungan LulusAja untuk informasi lebih lanjut.';
  }
  if (c === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba kembali.';
  }
  if (c === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah. Silakan coba lagi.';
  }
  if (c === 'auth/popup-closed-by-user') {
    return 'Jendela login Google ditutup sebelum selesai.';
  }
  if (c === 'auth/popup-blocked') {
    return 'Popup login diblokir browser. Izinkan popup atau buka aplikasi di jendela baru.';
  }
  if (c === 'auth/unauthorized-domain') {
    return 'Layanan pendaftaran sedang mengalami kendala. Silakan coba kembali beberapa saat lagi.';
  }
  if (c === 'auth/expired-action-code') {
    return 'Tautan sudah kedaluwarsa. Silakan minta tautan baru.';
  }
  if (c === 'auth/invalid-action-code') {
    return 'Tautan tidak valid atau sudah pernah digunakan.';
  }
  if (c === 'auth/requires-recent-login') {
    return 'Demi keamanan, silakan masuk kembali sebelum melakukan perubahan ini.';
  }
  if (c === 'auth/operation-not-allowed') {
    return 'Layanan pendaftaran sedang mengalami kendala. Silakan coba kembali beberapa saat lagi.';
  }
  if (c === 'auth/operation-not-supported-in-this-environment') {
    return 'Metode masuk ini tidak didukung di jendela pratinjau. Buka aplikasi di jendela baru untuk melanjutkan.';
  }
  if (c === 'auth/unverified-email') {
    return 'Silakan verifikasi email untuk melanjutkan.';
  }
  if (c === 'auth/missing-password') {
    return 'Kata sandi wajib diisi.';
  }
  if (c === 'auth/internal-error') {
    return 'Terjadi kendala sementara pada layanan autentikasi. Silakan coba kembali beberapa saat lagi.';
  }
  if (c === 'auth/account-exists-with-different-credential') {
    return 'Email ini sudah terhubung dengan metode masuk lain. Masuk dengan metode awal terlebih dahulu untuk menautkan akun secara aman.';
  }
  if (c === 'auth/credential-already-in-use') {
    return 'Kredensial ini sudah terhubung dengan akun LulusAja lain.';
  }
  return 'Permintaan belum dapat diproses. Silakan coba beberapa saat lagi.';
}

module.exports = {
  MIN_PASSPHRASE_LENGTH,
  MAX_PASSPHRASE_LENGTH,
  PPPK_FIELDS,
  SCHOOL_LEVELS,
  validateEmail,
  sanitizeDisplayName,
  validateDisplayName,
  validatePassphrase,
  validateProgramChoice,
  isRecentAuth,
  mapAuthErrorIndonesian,
};
