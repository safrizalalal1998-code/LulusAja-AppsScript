'use strict';

// Phase 08.2 & 08.3 — Unified Workspace Service
// Manages SEPARATE persistent collections for:
//   - practice & exam sessions (single-session guarantee, server-authoritative exam deadlines)
//   - learning activities (material reading progress, completed materials, flashcards)
//   - bookmarks (saved questions & materials)
//   - personal notes
//   - onboarding & program preferences (program change NEVER deletes history)
//
// ZERO runtime AI calls. Reuses existing CPNS, PPPK, School banks and resultsStore.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sanitizeText } = require('./admin-service');
const { formatWibDateKey, startOfWibDayMs } = require('./learning-engine');
const { stripKeysForLearner, gradeSubmittedAnswers } = require('./question-bank');
const { normalizeProgram, PROGRAM_META } = require('./navigation-config');

const DEFAULT_RUNTIME_DIR = path.join(__dirname, '..', 'data', 'workspace');
const DAY_MS = 24 * 3600 * 1000;

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function safeOwnerKey(raw) {
  const s = String(raw || '').trim().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 128);
  return s || '';
}

function generateId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

// Structured Indonesian learning materials catalog (zero fabricated official stats).
const CPNS_MATERIALS = [
  {
    id: 'MAT-CPNS-TWK-01',
    program: 'cpns',
    category: 'TWK',
    topic: 'Nasionalisme & Integritas',
    type: 'dasar',
    title: 'Konsep Nasionalisme, Bela Negara, dan Integritas ASN',
    summary: 'Kerangka dasar memahami hubungan cinta tanah air, kesadaran berbangsa, dan perilaku berintegritas dalam pelayanan publik.',
    body: 'Nasionalisme ASN berlandaskan Pancasila dan UUD 1945 dengan mengutamakan kepentingan bangsa di atas kepentingan pribadi atau golongan. Integritas menuntut keselarasan antara ucapan, nilai, dan tindakan sesuai aturan yang berlaku. Pada soal SKD, selalu pilih opsi yang memperkuat persatuan, menjaga keutuhan NKRI, dan tetap prosedural serta adil bagi seluruh warga.',
    formula: 'Prinsip utama: Persatuan + Prosedur Resmi + Keadilan Warga = Opsi Tepat TWK.',
    tips: 'Bedakan antara sikap emosional sesaat dengan langkah konstitusional yang berdampak jangka panjang.',
    flashcards: [
      { front: 'Apa inti nilai Bela Negara pada lingkungan kerja ASN?', back: 'Melaksanakan tugas secara profesional, menjaga persatuan, dan menolak segala bentuk pelanggaran hukum.' },
      { front: 'Apa perbedaan Integritas dan Loyalitas?', back: 'Integritas menempatkan kejujuran dan aturan sebagai prioritas utama, sedangkan loyalitas tanpa integritas dapat menjerumuskan pada pelanggaran.' },
    ],
    estimatedMin: 8,
  },
  {
    id: 'MAT-CPNS-TWK-02',
    program: 'cpns',
    category: 'TWK',
    topic: 'Pilar Negara',
    type: 'rangkuman',
    title: 'Rangkuman Empat Pilar Kebangsaan dan UUD 1945',
    summary: 'Ringkasan ringkas kedudukan Pancasila, UUD 1945, NKRI, dan Bhinneka Tunggal Ika.',
    body: 'Empat Pilar Kebangsaan terdiri atas Pancasila sebagai dasar negara dan ideologi, UUD 1945 sebagai konstitusi tertulis, NKRI sebagai bentuk negara kesatuan, serta Bhinneka Tunggal Ika sebagai semboyan persatuan dalam keberagaman. Amandemen UUD 1945 (1999–2002) menegaskan pemisahan kekuasaan, pemilihan presiden langsung, serta pembatasan masa jabatan.',
    formula: 'Hierarki norma: Pancasila (sumber segala sumber hukum) → UUD 1945 → UU/Perpu → PP → Perpres → Perda.',
    tips: 'Perhatikan kata kunci "kewenangan lembaga" (MPR, DPR, DPD, Presiden, MA, MK, KY, BPK) saat membedah soal tata negara.',
    flashcards: [
      { front: 'Lembaga mana yang berwenang menguji undang-undang terhadap UUD 1945?', back: 'Mahkamah Konstitusi (MK).' },
      { front: 'Apa makna utama Bhinneka Tunggal Ika?', back: 'Berbeda-beda tetapi tetap satu jua dalam bingkai persatuan nasional.' },
    ],
    estimatedMin: 7,
  },
  {
    id: 'MAT-CPNS-TWK-03',
    program: 'cpns',
    category: 'TWK',
    topic: 'Bahasa Indonesia',
    type: 'tips',
    title: 'Strategi Menentukan Ide Pokok & Kalimat Efektif',
    summary: 'Cara cepat menyaring inti paragraf dan mengenali kalimat baku sesuai EYD.',
    body: 'Ide pokok biasanya terletak pada kalimat utama di awal paragraf (deduktif), akhir (induktif), atau keduanya (campuran). Kalimat efektif memiliki struktur subjek-predikat jelas, hemat kata (tidak pleonasme), sejajar bentuk katanya, dan menggunakan tanda baca baku.',
    formula: 'Cek cepat kalimat efektif: S-P jelas? Tidak dobel makna? Tidak ada kata mubazir (seperti "agar supaya" atau "saling bantu-membantu")?',
    tips: 'Baca kalimat pertama dan terakhir terlebih dahulu sebelum meneliti kalimat penjelas agar hemat waktu.',
    flashcards: [
      { front: 'Apa ciri kalimat pleonasme?', back: 'Menggunakan kata berlebihan yang maknanya sudah terkandung pada kata lain, misalnya "naik ke atas".' },
    ],
    estimatedMin: 6,
  },
  {
    id: 'MAT-CPNS-TIU-01',
    program: 'cpns',
    category: 'TIU',
    topic: 'Verbal & Silogisme',
    type: 'dasar',
    title: 'Dasar Silogisme, Analogi, dan Penalaran Logis',
    summary: 'Panduan menarik kesimpulan sah tanpa menambah asumsi di luar premis.',
    body: 'Dalam penalaran logis, kesimpulan yang sah hanya boleh bersumber dari premis yang tertulis. Rumus umum: Jika A → B dan B → C, maka A → C. Jika premis menyebut "Sebagian", maka kesimpulan tidak boleh digeneralisasi menjadi "Semua".',
    formula: 'Modus Ponens: (P→Q, P) ⊢ Q · Modus Tollens: (P→Q, ¬Q) ⊢ ¬P.',
    tips: 'Gunakan diagram lingkaran (Venn) sederhana untuk soal "Semua/Sebagian/Tidak ada".',
    flashcards: [
      { front: 'Jika "Semua A adalah B" dan "Sebagian B adalah C", apakah "Semua A adalah C"?', back: 'Tidak dapat disimpulkan pasti karena irisan B dan C belum tentu memuat A.' },
    ],
    estimatedMin: 9,
  },
  {
    id: 'MAT-CPNS-TIU-02',
    program: 'cpns',
    category: 'TIU',
    topic: 'Numerik',
    type: 'rumus',
    title: 'Rumus Cepat Aritmatika, Rasio, dan Deret Bilangan',
    summary: 'Kumpulan rumus praktis untuk menghemat detik berharga di bagian TIU Numerik.',
    body: 'Pada soal perbandingan berbalik nilai (pekerja vs hari), gunakan perkalian tetap: Orang₁ × Hari₁ = Orang₂ × Hari₂. Pada kecepatan rata-rata dua jarak sama: v = 2·v₁·v₂ / (v₁+v₂). Untuk deret, uji berturut-turut: selisih tetap, selisih bertingkat, rasio kali, dan lompatan 1/2 suku.',
    formula: 'Jarak = Kecepatan × Waktu · Persentase ubah = (Akhir − Awal) / Awal × 100% · Kerja bersama: 1/T = 1/t₁ + 1/t₂.',
    tips: 'Lewati dulu soal hitung panjang lebih dari 60 detik; tandai untuk kembali di akhir.',
    flashcards: [
      { front: 'Rumus kerja bersama untuk dua orang t₁ dan t₂?', back: 'T = (t₁ × t₂) / (t₁ + t₂).' },
      { front: 'Berapa nilai 12,5% dalam bentuk pecahan?', back: '1/8.' },
    ],
    estimatedMin: 10,
  },
  {
    id: 'MAT-CPNS-TIU-03',
    program: 'cpns',
    category: 'TIU',
    topic: 'Figural',
    type: 'lanjutan',
    title: 'Analisis Pola Figural: Rotasi, Pencerminan, dan Jumlah Elemen',
    summary: 'Pendekatan sistematis memecahkan soal deret gambar dan analogi spasial.',
    body: 'Periksa perubahan gambar satu atribut setiap kali: (1) arah rotasi (45°/90°/180° searah atau berlawanan jarum jam), (2) pencerminan horizontal/vertikal, (3) penambahan atau pengurangan titik/garis, dan (4) perubahan warna hitam-putih secara bergantian.',
    formula: 'Urutan cek figural: Jumlah elemen → Posisi/Rotasi → Warna/Arsir → Eliminasi opsi salah.',
    tips: 'Fokus pada satu titik sudut atau panah penanda saja agar tidak bingung melihat seluruh bentuk.',
    flashcards: [
      { front: 'Berapa sudut rotasi jika jarum jam bergerak dari posisi 12 ke posisi 3?', back: '90° searah jarum jam.' },
    ],
    estimatedMin: 7,
  },
  {
    id: 'MAT-CPNS-TKP-01',
    program: 'cpns',
    category: 'TKP',
    topic: 'Pelayanan Publik & Jejaring Kerja',
    type: 'strategi',
    title: 'Tips Meraih Skor Maksimal pada Enam Aspek TKP',
    summary: 'Panduan memilih opsi berbobot tertinggi pada aspek pelayanan, jejaring, sosial budaya, TIK, profesionalisme, dan anti-radikalisme.',
    body: 'TKP tidak mengenal benar atau salah mutlak, melainkan skala bobot 1 sampai 5. Opsi bernilai 5 umumnya bersifat proaktif, kolaboratif, solutif, taat aturan, menghormati keberagaman, serta terbuka terhadap pemanfaatan teknologi untuk efisiensi layanan.',
    formula: 'Checklist skor 5 TKP: Proaktif + Solutif + Kolaboratif + Tidak melanggar aturan + Berorientasi warga.',
    tips: 'Hindari opsi yang melempar tanggung jawab, pasif menunggu perintah, atau mengambil keputusan sepihak tanpa koordinasi.',
    flashcards: [
      { front: 'Apa ciri opsi bernilai tinggi pada aspek Teknologi Informasi?', back: 'Aktif belajar dan mengadopsi sistem digital untuk meningkatkan transparansi dan kecepatan layanan.' },
      { front: 'Apa ciri opsi bernilai tinggi pada Anti-radikalisme?', back: 'Menjaga toleransi, menolak ujaran ekstremisme, dan melaporkan sesuai jalur resmi.' },
    ],
    estimatedMin: 8,
  },
];

const PPPK_MATERIALS = [
  {
    id: 'MAT-PPPK-TEK-01',
    program: 'pppk',
    category: 'Kompetensi Teknis',
    topic: 'Pedagogik, Teknis & Kesehatan',
    type: 'dasar',
    title: 'Panduan Terstruktur Kompetensi Teknis sesuai Formasi PPPK',
    summary: 'Pendekatan berbasis standar jabatan untuk pelamar formasi Guru, Teknis, dan Kesehatan.',
    body: 'Kompetensi Teknis menguji penguasaan pengetahuan, keterampilan, dan sikap kerja spesifik sesuai jabatan yang dilamar. Untuk formasi Guru kuasai diferensiasi belajar dan asesmen formatif; untuk Teknis kuasai SOP layanan dan analisis masalah; untuk Kesehatan utamakan keselamatan pasien dan komunikasi terapeutik.',
    formula: 'Prinsip jawaban teknis: Sesuai SOP jabatan + Berbasis bukti + Berorientasi penerima layanan.',
    tips: 'Sesuaikan filter formasi pada halaman latihan agar seluruh soal tepat sasaran.',
    flashcards: [
      { front: 'Apa tujuan utama asesmen formatif bagi guru?', back: 'Memantau pemahaman peserta didik selama proses belajar untuk memperbaiki pengajaran secara cepat.' },
    ],
    estimatedMin: 9,
  },
  {
    id: 'MAT-PPPK-MAN-01',
    program: 'pppk',
    category: 'Manajerial',
    topic: '8 Aspek Manajerial ASN',
    type: 'rangkuman',
    title: 'Rangkuman Kompetensi Manajerial (Integritas hingga Pengambilan Keputusan)',
    summary: 'Ringkasan 8 kompetensi manajerial ASN dalam skala bobot 1–4.',
    body: 'Delapan kompetensi manajerial meliputi Integritas, Kerja Sama, Komunikasi, Orientasi pada Hasil, Pelayanan Publik, Pengembangan Diri dan Orang Lain, Mengelola Perubahan, serta Pengambilan Keputusan. Opsi skor 4 menunjukkan keteladanan, pemecahan masalah sistemik, dan keberanian mengambil keputusan terukur.',
    formula: 'Manajerial skor 4: Data & SOP jelas → Libatkan tim → Solusi terukur → Evaluasi berkala.',
    tips: 'Jangan memilih opsi yang hanya menyelesaikan masalah permukaan tanpa pencegahan ulang.',
    flashcards: [
      { front: 'Berapa skala bobot soal Manajerial PPPK (pola historis 2024)?', back: 'Skala 1 sampai 4 (tidak ada opsi bernilai 0 jika dijawab).' },
    ],
    estimatedMin: 8,
  },
  {
    id: 'MAT-PPPK-SOS-01',
    program: 'pppk',
    category: 'Sosial Kultural',
    topic: 'Perekat Bangsa',
    type: 'tips',
    title: 'Strategi Menjawab Soal Perekat Bangsa & Keberagaman',
    summary: 'Membangun sikap inklusif, empatik, dan peka budaya dalam lingkungan kerja multikultural.',
    body: 'Kompetensi Sosial Kultural menilai kemampuan ASN berinteraksi secara efektif dengan masyarakat majemuk tanpa diskriminasi. Pilih opsi yang meredam konflik dengan dialog adil, menghargai adat istiadat selama tidak melanggar hukum, dan menjaga netralitas.',
    formula: 'Kunci Perekat Bangsa: Empati + Dialog Inklusif + Netralitas + Taat Konstitusi.',
    tips: 'Hindari memihak salah satu kelompok atau menyamaratakan latar belakang warga.',
    flashcards: [
      { front: 'Langkah awal terbaik saat terjadi gesekan budaya di tim kerja?', back: 'Memfasilitasi dialog terbuka yang setara dengan fokus pada tujuan bersama dan aturan organisasi.' },
    ],
    estimatedMin: 6,
  },
  {
    id: 'MAT-PPPK-WAW-01',
    program: 'pppk',
    category: 'Wawancara',
    topic: 'Integritas & Moralitas',
    type: 'strategi',
    title: 'Tips Menghadapi Soal Wawancara Berbasis Komputer PPPK',
    summary: 'Fokus pada kejujuran, ketangguhan moral, dan konsistensi etika kerja.',
    body: 'Wawancara PPPK menilai integritas dan moralitas melalui situasi dilematis sehari-hari. Opsi bernilai maksimal menolak tegas gratifikasi, menjaga kerahasiaan data, mengakui kekeliruan secara jujur, dan memilih kebenaran meski tidak populer.',
    formula: 'Prinsip wawancara: Jujur + Tegas pada etika + Tanggung jawab pribadi + Tidak menjelekkan pihak lain.',
    tips: 'Bayangkan tindakan yang siap dipertanggungjawabkan secara terbuka di hadapan hukum dan publik.',
    flashcards: [
      { front: 'Bagaimana sikap terbaik ketika menerima tawaran hadiah dari warga atas layanan?', back: 'Menolak dengan sopan dan menjelaskan bahwa pelayanan publik diberikan tanpa imbalan.' },
    ],
    estimatedMin: 6,
  },
];

function createWorkspaceService({
  runtimeDir = DEFAULT_RUNTIME_DIR,
  resultsStore,
  getCpnsBank,
  pppkStore,
  schoolStore,
} = {}) {
  const files = {
    sessions: path.join(runtimeDir, 'sessions.json'),
    activities: path.join(runtimeDir, 'learning-activities.json'),
    bookmarks: path.join(runtimeDir, 'bookmarks.json'),
    notes: path.join(runtimeDir, 'notes.json'),
    preferences: path.join(runtimeDir, 'preferences.json'),
  };

  function loadList(filePath) {
    const d = readJsonSafe(filePath, []);
    return Array.isArray(d) ? d : [];
  }

  function loadMap(filePath) {
    const d = readJsonSafe(filePath, {});
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  }

  // ---------- Onboarding & Program Preferences ----------
  function getPreferences(ownerUid) {
    const key = safeOwnerKey(ownerUid);
    if (!key) return null;
    const all = loadMap(files.preferences);
    return (
      all[key] || {
        ownerUid: key,
        onboardingCompleted: false,
        activeProgram: 'cpns',
        updatedAt: null,
        cpns: { targetExam: 'SKD CPNS', dailyGoal: 10, targetScore: 400 },
        pppk: { track: 'teknis', occupation: '', competencyFocus: 'Kompetensi Teknis', dailyGoal: 10 },
        school: { level: 'sd', grade: 5, subjects: ['Matematika', 'Bahasa Indonesia'], dailyGoal: 5 },
      }
    );
  }

  function savePreferences(ownerUid, patch = {}) {
    const key = safeOwnerKey(ownerUid);
    if (!key) return { ok: false, error: 'Identitas pengguna diperlukan.' };
    const all = loadMap(files.preferences);
    const cur = getPreferences(key);
    const nextProgram = patch.activeProgram ? normalizeProgram(patch.activeProgram) : cur.activeProgram;
    const updated = {
      ...cur,
      ownerUid: key,
      activeProgram: nextProgram,
      onboardingCompleted: patch.onboardingCompleted !== undefined ? Boolean(patch.onboardingCompleted) : cur.onboardingCompleted,
      updatedAt: new Date().toISOString(),
      cpns: {
        ...cur.cpns,
        ...(patch.cpns && typeof patch.cpns === 'object'
          ? {
              targetExam: sanitizeText(patch.cpns.targetExam || cur.cpns.targetExam, 64),
              dailyGoal: Math.max(1, Math.min(100, Number(patch.cpns.dailyGoal) || cur.cpns.dailyGoal)),
              targetScore: patch.cpns.targetScore ? Math.max(100, Math.min(550, Number(patch.cpns.targetScore))) : cur.cpns.targetScore,
            }
          : {}),
      },
      pppk: {
        ...cur.pppk,
        ...(patch.pppk && typeof patch.pppk === 'object'
          ? {
              track: ['guru', 'teknis', 'kesehatan'].includes(patch.pppk.track) ? patch.pppk.track : cur.pppk.track,
              occupation: sanitizeText(patch.pppk.occupation !== undefined ? patch.pppk.occupation : cur.pppk.occupation, 64),
              competencyFocus: sanitizeText(patch.pppk.competencyFocus || cur.pppk.competencyFocus, 48),
              dailyGoal: Math.max(1, Math.min(100, Number(patch.pppk.dailyGoal) || cur.pppk.dailyGoal)),
            }
          : {}),
      },
      school: {
        ...cur.school,
        ...(patch.school && typeof patch.school === 'object'
          ? {
              level: ['sd', 'smp', 'sma', 'smk'].includes(patch.school.level) ? patch.school.level : cur.school.level,
              grade: Math.max(1, Math.min(13, Number(patch.school.grade) || cur.school.grade)),
              subjects: Array.isArray(patch.school.subjects)
                ? patch.school.subjects.map((s) => sanitizeText(s, 40)).filter(Boolean).slice(0, 12)
                : cur.school.subjects,
              dailyGoal: Math.max(1, Math.min(50, Number(patch.school.dailyGoal) || cur.school.dailyGoal)),
            }
          : {}),
      },
    };
    // NOTE: Changing activeProgram NEVER deletes attempts, bookmarks, notes, or activities.
    all[key] = updated;
    writeJsonAtomic(files.preferences, all);
    return { ok: true, preferences: updated };
  }

  // ---------- Bookmarks & Notes (separate collections) ----------
  function listBookmarks(ownerUid, { program = '', kind = '' } = {}) {
    const key = safeOwnerKey(ownerUid);
    if (!key) return [];
    let list = loadList(files.bookmarks).filter((b) => b.ownerUid === key);
    if (program) list = list.filter((b) => b.program === normalizeProgram(program));
    if (kind) list = list.filter((b) => b.kind === kind);
    return list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function toggleBookmark(ownerUid, { program = 'cpns', kind = 'question', itemId = '', title = '', category = '', remove = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    const cleanId = sanitizeText(itemId, 96);
    if (!key || !cleanId) return { ok: false, error: 'Item tidak valid.' };
    const prog = normalizeProgram(program);
    const itemKind = kind === 'material' ? 'material' : 'question';
    const list = loadList(files.bookmarks);
    const idx = list.findIndex((b) => b.ownerUid === key && b.program === prog && b.kind === itemKind && b.itemId === cleanId);
    if (idx >= 0 || remove) {
      if (idx >= 0) list.splice(idx, 1);
      writeJsonAtomic(files.bookmarks, list);
      return { ok: true, bookmarked: false, itemId: cleanId };
    }
    list.unshift({
      id: generateId('BMK'),
      ownerUid: key,
      program: prog,
      kind: itemKind,
      itemId: cleanId,
      title: sanitizeText(title || cleanId, 140),
      category: sanitizeText(category || '', 48),
      createdAt: new Date().toISOString(),
    });
    writeJsonAtomic(files.bookmarks, list.slice(0, 2000));
    return { ok: true, bookmarked: true, itemId: cleanId };
  }

  function listNotes(ownerUid, { program = '', kind = '' } = {}) {
    const key = safeOwnerKey(ownerUid);
    if (!key) return [];
    let list = loadList(files.notes).filter((n) => n.ownerUid === key);
    if (program) list = list.filter((n) => n.program === normalizeProgram(program));
    if (kind) list = list.filter((n) => n.kind === kind);
    return list.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  function saveNote(ownerUid, { program = 'cpns', kind = 'question', itemId = '', title = '', text = '' } = {}) {
    const key = safeOwnerKey(ownerUid);
    const cleanId = sanitizeText(itemId, 96);
    if (!key || !cleanId) return { ok: false, error: 'Item catatan tidak valid.' };
    const prog = normalizeProgram(program);
    const itemKind = kind === 'material' ? 'material' : 'question';
    const body = sanitizeText(text, 1500);
    const list = loadList(files.notes);
    const idx = list.findIndex((n) => n.ownerUid === key && n.program === prog && n.kind === itemKind && n.itemId === cleanId);
    if (!body) {
      if (idx >= 0) {
        list.splice(idx, 1);
        writeJsonAtomic(files.notes, list);
      }
      return { ok: true, deleted: true, itemId: cleanId };
    }
    const nowIso = new Date().toISOString();
    if (idx >= 0) {
      list[idx] = { ...list[idx], title: sanitizeText(title || list[idx].title, 140), text: body, updatedAt: nowIso };
    } else {
      list.unshift({
        id: generateId('NOTE'),
        ownerUid: key,
        program: prog,
        kind: itemKind,
        itemId: cleanId,
        title: sanitizeText(title || cleanId, 140),
        text: body,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    writeJsonAtomic(files.notes, list.slice(0, 2000));
    return { ok: true, deleted: false, itemId: cleanId, text: body, updatedAt: nowIso };
  }

  // ---------- Learning Center (Materials & Progress) ----------
  function getRawMaterialsForProgram(program) {
    const prog = normalizeProgram(program);
    if (prog === 'pppk') return PPPK_MATERIALS;
    if (prog === 'school') {
      const mods = schoolStore && typeof schoolStore.loadModules === 'function' ? schoolStore.loadModules({}) : [];
      return mods.map((m, i) => ({
        id: m.id || `MAT-SCH-${i + 1}`,
        program: 'school',
        category: m.subject || 'Umum',
        topic: m.chapter || m.title || 'Materi Sekolah',
        type: i % 3 === 0 ? 'dasar' : i % 3 === 1 ? 'rangkuman' : 'tips',
        title: m.title || `${m.subject || 'Materi'} Kelas ${m.grade || ''}`,
        summary: m.summary || m.objective || 'Ringkasan konsep inti sesuai tingkat kelasmu.',
        body: m.body || m.content || m.summary || 'Pelajari konsep langkah demi langkah sebelum memulai latihan soal.',
        formula: m.keyFormula || m.formula || '',
        tips: m.tip || 'Kerjakan latihan ringan setelah membaca agar konsep makin melekat.',
        level: m.level || 'sd',
        grade: m.grade || 5,
        flashcards: Array.isArray(m.flashcards)
          ? m.flashcards
          : [{ front: `Inti materi ${m.title || m.subject}?`, back: m.summary || 'Pahami konsep utama dan contoh soalnya.' }],
        estimatedMin: Number(m.estimatedMin) || 6,
      }));
    }
    return CPNS_MATERIALS;
  }

  function getMaterialsCatalog(ownerUid, { program = 'cpns', type = 'all', category = '', search = '' } = {}) {
    const prog = normalizeProgram(program);
    const raw = getRawMaterialsForProgram(prog);
    const key = safeOwnerKey(ownerUid);
    const acts = key ? loadList(files.activities).filter((a) => a.ownerUid === key && a.program === prog) : [];
    const actById = new Map(acts.map((a) => [a.materialId, a]));
    const bms = key ? new Set(listBookmarks(key, { program: prog, kind: 'material' }).map((b) => b.itemId)) : new Set();
    const noteMap = key ? new Map(listNotes(key, { program: prog, kind: 'material' }).map((n) => [n.itemId, n.text])) : new Map();

    let enriched = raw.map((m) => {
      const act = actById.get(m.id);
      return {
        ...m,
        progressPct: act ? act.progressPct : 0,
        completed: Boolean(act && act.completed),
        lastReadAt: act ? act.updatedAt : null,
        flashcardsReviewed: Boolean(act && act.flashcardsReviewed),
        bookmarked: bms.has(m.id),
        note: noteMap.get(m.id) || '',
      };
    });

    const categories = Array.from(new Set(enriched.map((m) => m.category))).sort();
    const q = String(search || '').trim().toLowerCase();
    if (q) {
      enriched = enriched.filter((m) =>
        `${m.title} ${m.summary} ${m.category} ${m.topic}`.toLowerCase().includes(q)
      );
    }
    if (category && category !== 'all' && category !== 'semua') {
      enriched = enriched.filter((m) => m.category.toLowerCase() === category.toLowerCase());
    }
    if (type === 'saved') enriched = enriched.filter((m) => m.bookmarked);
    else if (type === 'history') enriched = enriched.filter((m) => m.lastReadAt).sort((a, b) => String(b.lastReadAt).localeCompare(String(a.lastReadAt)));
    else if (type === 'notes') enriched = enriched.filter((m) => Boolean(m.note));
    else if (type === 'flashcards') enriched = enriched.filter((m) => Array.isArray(m.flashcards) && m.flashcards.length > 0);
    else if (type && type !== 'all' && type !== 'semua') {
      enriched = enriched.filter((m) => m.type === type);
    }

    const totalCompleted = raw.filter((m) => Boolean(actById.get(m.id) && actById.get(m.id).completed)).length;
    return {
      ok: true,
      program: prog,
      categories,
      summary: {
        totalMaterials: raw.length,
        completedCount: totalCompleted,
        savedCount: bms.size,
        notesCount: noteMap.size,
        readCount: acts.length,
      },
      items: enriched,
    };
  }

  function recordMaterialProgress(ownerUid, { program = 'cpns', materialId = '', progressPct = 0, completed = false, flashcardsReviewed = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    const mid = sanitizeText(materialId, 96);
    if (!key || !mid) return { ok: false, error: 'Materi tidak valid.' };
    const prog = normalizeProgram(program);
    const raw = getRawMaterialsForProgram(prog);
    const meta = raw.find((m) => m.id === mid);
    if (!meta) return { ok: false, error: 'Materi tidak ditemukan.' };
    const list = loadList(files.activities);
    const idx = list.findIndex((a) => a.ownerUid === key && a.program === prog && a.materialId === mid);
    const pct = completed ? 100 : Math.max(0, Math.min(100, Number(progressPct) || 0));
    const nowIso = new Date().toISOString();
    const record = {
      id: idx >= 0 ? list[idx].id : generateId('ACT'),
      ownerUid: key,
      program: prog,
      materialId: mid,
      title: meta.title,
      category: meta.category,
      progressPct: idx >= 0 ? Math.max(list[idx].progressPct || 0, pct) : pct,
      completed: Boolean(completed || (idx >= 0 && list[idx].completed) || pct >= 100),
      flashcardsReviewed: Boolean(flashcardsReviewed || (idx >= 0 && list[idx].flashcardsReviewed)),
      updatedAt: nowIso,
    };
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    writeJsonAtomic(files.activities, list.slice(0, 3000));
    return { ok: true, activity: record };
  }

  // ---------- Exams Catalog (Backed by Real Banks) ----------
  function getExamsCatalog(ownerUid, { program = 'cpns', isPremium = false } = {}) {
    const prog = normalizeProgram(program);
    const key = safeOwnerKey(ownerUid);
    const sessions = key
      ? loadList(files.sessions).filter((s) => s.ownerUid === key && s.program === prog && s.type === 'exam')
      : [];
    const activeSessions = sessions.filter((s) => s.status === 'in_progress');
    const historyAttempts = key && resultsStore
      ? resultsStore.listUserAttempts(key, { program: prog, pageSize: 20 }).items.filter((a) => a.mode === 'exam' || a.examType === 'simulasi' || a.examType === 'cat' || String(a.examType).startsWith('tryout'))
      : [];

    let exams = [];
    if (prog === 'cpns') {
      const bank = (getCpnsBank ? getCpnsBank() : []).filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');
      const countCat = (c) => bank.filter((q) => q.category === c).length;
      exams = [
        { id: 'cpns-mini', examType: 'mini', title: 'Mini Tryout SKD', category: '', questionCount: Math.min(10, bank.length), durationMin: 10, premiumOnly: false, desc: 'Latihan berdurasi 10 menit dengan komposisi TWK, TIU, dan TKP. Tersedia untuk semua paket.' },
        { id: 'cpns-diagnostik', examType: 'diagnostik', title: 'Tes Diagnostik Awal', category: '', questionCount: Math.min(15, bank.length), durationMin: 15, premiumOnly: true, desc: 'Ukur peta kekuatan awal pada seluruh subtopik SKD sebelum menyusun jadwal belajar.' },
        { id: 'cpns-cat-skd', examType: 'simulasi', title: 'Simulasi CAT SKD Penuh', category: '', questionCount: Math.min(110, bank.length), durationMin: 100, premiumOnly: true, desc: 'Simulasi sistem waktu berjalan dengan navigasi nomor soal, penanda ragu, dan penyimpanan otomatis.' },
        { id: 'cpns-mandiri', examType: 'tryout-mandiri', title: 'Tryout Mandiri Campuran', category: '', questionCount: Math.min(30, bank.length), durationMin: 27, premiumOnly: true, desc: 'Paket evaluasi menengah kapan saja untuk menguji kestabilan waktu dan ketepatan.' },
        { id: 'cpns-twk', examType: 'kategori', title: 'Ujian Khusus TWK', category: 'TWK', questionCount: Math.min(30, countCat('TWK')), durationMin: 25, premiumOnly: true, desc: 'Evaluasi fokus Tes Wawasan Kebangsaan dengan batas waktu terukur.' },
        { id: 'cpns-tiu', examType: 'kategori', title: 'Ujian Khusus TIU', category: 'TIU', questionCount: Math.min(35, countCat('TIU')), durationMin: 35, premiumOnly: true, desc: 'Latih ketepatan verbal, numerik, dan figural di bawah tekanan waktu.' },
        { id: 'cpns-tkp', examType: 'kategori', title: 'Ujian Khusus TKP', category: 'TKP', questionCount: Math.min(45, countCat('TKP')), durationMin: 35, premiumOnly: true, desc: 'Asah kepekaan pelayanan, jejaring kerja, dan anti-radikalisme.' },
      ];
    } else if (prog === 'pppk') {
      const bank = pppkStore ? pppkStore.loadBank().filter((q) => q.reviewStatus === 'published') : [];
      const countCat = (c) => bank.filter((q) => q.category === c).length;
      exams = [
        { id: 'pppk-mini', examType: 'mini', title: 'Mini Tryout PPPK', category: '', questionCount: Math.min(10, bank.length), durationMin: 10, premiumOnly: false, desc: 'Simulasi ringkas lintas kompetensi sesuai bidang pilihanmu.' },
        { id: 'pppk-cat', examType: 'cat', title: 'Simulasi CAT PPPK', category: '', questionCount: Math.min(30, bank.length), durationMin: 30, premiumOnly: false, desc: 'Format ujian berwaktu mencakup Teknis, Manajerial, Sosial Kultural, dan Wawancara.' },
        { id: 'pppk-teknis', examType: 'kategori', title: 'Ujian Kompetensi Teknis', category: 'Kompetensi Teknis', questionCount: Math.min(20, countCat('Kompetensi Teknis')), durationMin: 20, premiumOnly: false, desc: 'Evaluasi khusus kompetensi jabatan teknis pilihan.' },
        { id: 'pppk-manajerial', examType: 'kategori', title: 'Ujian Manajerial & Soskul', category: 'Manajerial', questionCount: Math.min(15, countCat('Manajerial')), durationMin: 15, premiumOnly: false, desc: 'Uji ketajaman pengambilan keputusan dan kepekaan sosial kultural.' },
      ];
    } else {
      const stats = schoolStore ? schoolStore.getStats() : { publishedQuestions: 0 };
      const avail = Math.max(5, Math.min(20, Number(stats.publishedQuestions) || 10));
      exams = [
        { id: 'sch-ulangan-mini', examType: 'mini', title: 'Ulangan Harian Singkat', category: '', questionCount: Math.min(5, avail), durationMin: 10, premiumOnly: false, desc: 'Cek pemahaman bab dengan tenang dan ramah anak.' },
        { id: 'sch-ulangan-bab', examType: 'tryout-mandiri', title: 'Ulangan Tengah / Akhir Bab', category: '', questionCount: Math.min(10, avail), durationMin: 20, premiumOnly: false, desc: 'Latihan berwaktu untuk membiasakan diri menghadapi ulangan sekolah.' },
        { id: 'sch-tka', examType: 'diagnostik', title: 'Latihan Persiapan TKA', category: '', questionCount: Math.min(10, avail), durationMin: 20, premiumOnly: false, desc: 'Latihan pemetaan kemampuan sesuai jenjang tanpa peringkat publik.' },
      ];
    }

    const scheduled = [
      {
        id: `SCHED-${prog}-WEEKEND`,
        title: prog === 'pppk' ? 'Tryout Terjadwal Akhir Pekan PPPK' : prog === 'school' ? 'Jadwal Ulangan Mandiri Mingguan' : 'Tryout Terjadwal SKD Akhir Pekan',
        scheduleLabel: 'Setiap Sabtu & Minggu · 08.00–21.00 WIB',
        examId: prog === 'pppk' ? 'pppk-cat' : prog === 'school' ? 'sch-ulangan-bab' : 'cpns-mini',
        note: 'Jadwal mandiri internal LulusAja untuk menjaga konsistensi belajar.',
      },
    ];

    return {
      ok: true,
      program: prog,
      isPremium: Boolean(isPremium),
      catalog: exams.map((e) => ({ ...e, locked: Boolean(e.premiumOnly && !isPremium) })),
      scheduled,
      activeSessions: activeSessions.map((s) => ({
        id: s.id,
        title: s.title,
        examType: s.examType,
        answeredCount: Object.keys(s.answers || {}).length,
        totalQuestions: (s.questionIds || []).length,
        deadlineAt: s.deadlineAt,
        remainingSec: s.deadlineAt ? Math.max(0, Math.round((s.deadlineAt - Date.now()) / 1000)) : null,
        startedAt: s.startedAt,
      })),
      history: historyAttempts,
    };
  }

  // ---------- Unified Question Loading & Grading Helpers ----------
  function getQuestionPool(ownerUid, { program, category = '', topic = '', difficulty = '', mode = 'latihan', isPremium = false, track = '' }) {
    const prog = normalizeProgram(program);
    if (prog === 'pppk') {
      const prefs = getPreferences(ownerUid);
      const useTrack = ['guru', 'teknis', 'kesehatan'].includes(track) ? track : (prefs && prefs.pppk && prefs.pppk.track) || 'teknis';
      let pool = pppkStore ? pppkStore.loadBank().filter((q) => q.reviewStatus === 'published') : [];
      if (useTrack) {
        const matchTrack = pool.filter((q) => q.track === useTrack || q.track === 'all');
        if (matchTrack.length > 0) pool = matchTrack;
      }
      if (category) pool = pool.filter((q) => String(q.category || '').toLowerCase() === category.toLowerCase());
      if (topic) pool = pool.filter((q) => String(q.competency || '').toLowerCase().includes(topic.toLowerCase()));
      if (difficulty) pool = pool.filter((q) => String(q.difficulty || '').toLowerCase() === difficulty.toLowerCase());
      return pool;
    }
    if (prog === 'school') {
      let pool = schoolStore ? schoolStore.loadBank().filter((q) => q.reviewStatus === 'published') : [];
      if (category) pool = pool.filter((q) => String(q.subject || '').toLowerCase() === category.toLowerCase());
      if (topic) pool = pool.filter((q) => String(q.chapter || '').toLowerCase().includes(topic.toLowerCase()));
      if (difficulty) pool = pool.filter((q) => String(q.difficulty || '').toLowerCase() === difficulty.toLowerCase());
      return pool;
    }
    let pool = (getCpnsBank ? getCpnsBank() : []).filter((q) => (q.program || 'cpns') === 'cpns' && q.status === 'published');
    if (category) pool = pool.filter((q) => q.category === category);
    if (topic) pool = pool.filter((q) => String(q.subcategory || '').toLowerCase().includes(topic.toLowerCase()));
    if (difficulty) pool = pool.filter((q) => String(q.difficulty || '').toLowerCase() === difficulty.toLowerCase());
    if (mode === 'figural') pool = pool.filter((q) => Boolean(q.svgAsset));
    if (!isPremium) pool = pool.slice(0, 10);
    return pool;
  }

  function findRawQuestion(program, questionId) {
    const prog = normalizeProgram(program);
    if (prog === 'pppk') {
      return (pppkStore ? pppkStore.loadBank() : []).find((q) => q.id === questionId) || null;
    }
    if (prog === 'school') {
      return (schoolStore ? schoolStore.loadBank() : []).find((q) => q.id === questionId) || null;
    }
    return (getCpnsBank ? getCpnsBank() : []).find((q) => q.id === questionId) || null;
  }

  function sanitizeQuestionForSession(program, q) {
    const prog = normalizeProgram(program);
    if (prog === 'cpns') {
      return stripKeysForLearner([q])[0];
    }
    // Strip answer keys, weights, and explanations for PPPK & School strictly
    return {
      id: q.id,
      program: prog,
      category: prog === 'pppk' ? q.category : q.subject,
      subcategory: prog === 'pppk' ? (q.competency || q.category) : (q.chapter || q.subject),
      difficulty: q.difficulty || 'sedang',
      format: q.format || 'single',
      text: q.text || q.prompt || '',
      options: Array.isArray(q.options) ? q.options : [],
      svgAsset: q.svgAsset || '',
      estimatedSeconds: Number(q.estimatedSeconds) || 45,
      matchPairs: q.matchPairs || undefined,
    };
  }

  function evaluateSingle(program, rawQ, selectedIndex, extra = {}) {
    const prog = normalizeProgram(program);
    if (!rawQ) return null;
    if (prog === 'cpns') {
      const res = gradeSubmittedAnswers([rawQ], [{ questionId: rawQ.id, selectedIndex }]);
      const r = res.results && res.results[0];
      if (!r) return null;
      return {
        questionId: rawQ.id,
        category: r.category,
        subcategory: r.subcategory,
        selectedIndex: r.selectedIndex,
        bestOptionIndex: r.bestOptionIndex,
        isCorrect: Boolean(r.isCorrect),
        score: Number(r.score) || 0,
        maxScore: Number(r.maxScore) || 5,
        weights: r.weights || null,
        shortExplanation: r.explanationShort || r.explanation || '',
        explanation: r.explanationFull || r.explanation || r.explanationShort || '',
        simpleExplanation: r.explanationBeginner || r.explanationShort || r.explanation || '',
        solutionSteps: r.shortcutMethod || '',
        commonMistake: r.commonMistakes || '',
      };
    }
    if (prog === 'pppk') {
      const graded = pppkStore.gradePppkAnswers({
        userKey: 'session_eval',
        mode: 'check_only',
        submissions: [{ questionId: rawQ.id, selectedIndex }],
      });
      const r = graded.results && graded.results[0];
      if (!r) return null;
      return {
        questionId: rawQ.id,
        category: r.category,
        subcategory: r.competency || r.category,
        selectedIndex: r.selectedIndex,
        bestOptionIndex: r.bestIndex !== undefined ? r.bestIndex : (rawQ.bestOptionIndex ?? 0),
        isCorrect: Boolean(r.isBest),
        score: Number(r.score) || 0,
        maxScore: Number(r.maxScore) || 4,
        weights: r.weights || null,
        shortExplanation: r.explanation || '',
        explanation: r.explanation || '',
        simpleExplanation: r.explanation || '',
        solutionSteps: Array.isArray(r.optionExplanations) ? r.optionExplanations.filter(Boolean).join(' ') : '',
        commonMistake: r.commonMistake || '',
      };
    }
    // School
    const graded = schoolStore.gradeSubmissions({
      userKey: 'session_eval',
      mode: 'latihan',
      record: false,
      submissions: [{ questionId: rawQ.id, selectedIndex, ...extra }],
    });
    const r = graded.results && graded.results[0];
    if (!r) return null;
    return {
      questionId: rawQ.id,
      category: r.subject,
      subcategory: r.chapter || r.subject,
      selectedIndex: selectedIndex === null || selectedIndex === undefined ? -1 : Number(selectedIndex),
      bestOptionIndex: typeof rawQ.correctAnswer === 'number' ? rawQ.correctAnswer : 0,
      isCorrect: Boolean(r.isCorrect),
      score: Number(r.score) || 0,
      maxScore: Number(r.maxScore) || 1,
      weights: null,
      shortExplanation: r.simpleExplanation || r.explanation || '',
      explanation: r.explanation || '',
      simpleExplanation: r.simpleExplanation || r.explanation || '',
      solutionSteps: r.explanation || '',
      commonMistake: r.commonMistake || '',
    };
  }

  // ---------- Sessions (Practice & Exam) — SINGLE-SESSION GUARANTEE ----------
  function startSession(ownerUid, opts = {}) {
    const key = safeOwnerKey(ownerUid);
    if (!key) return { ok: false, status: 401, error: 'Silakan masuk untuk memulai sesi.' };
    const prog = normalizeProgram(opts.program);
    const type = opts.type === 'exam' ? 'exam' : 'practice';
    const mode = sanitizeText(opts.mode || (type === 'exam' ? 'simulasi' : 'latihan'), 32);
    const isPremium = Boolean(opts.isPremium);
    const category = sanitizeText(opts.category || '', 48);
    const topic = sanitizeText(opts.topic || '', 64);
    const difficulty = sanitizeText(opts.difficulty || '', 24);
    const track = sanitizeText(opts.track || '', 24);

    // Server-side entitlement check for exams
    if (type === 'exam' && opts.examId) {
      const cat = getExamsCatalog(key, { program: prog, isPremium });
      const found = cat.catalog.find((e) => e.id === opts.examId);
      if (found && found.locked) {
        return {
          ok: false,
          status: 403,
          code: 'PREMIUM_REQUIRED',
          error: `${found.title} tersedia khusus untuk paket Premium. Paket Gratis tetap dapat mencoba Mini Tryout.`,
        };
      }
    }

    let pool = getQuestionPool(key, { program: prog, category, topic, difficulty, mode, isPremium, track });

    // Special modes backed by real user state
    if (mode === 'favorit') {
      const favIds = new Set(listBookmarks(key, { program: prog, kind: 'question' }).map((b) => b.itemId));
      pool = pool.filter((q) => favIds.has(q.id));
    } else if (mode === 'ulang' || mode === 'kelemahan') {
      const wrongIds = getIncorrectQuestionIds(key, prog);
      const filteredWrong = pool.filter((q) => wrongIds.has(q.id));
      if (filteredWrong.length > 0) pool = filteredWrong;
      else if (mode === 'ulang') {
        return { ok: false, status: 400, error: 'Belum ada soal salah untuk diulangi pada program ini.' };
      }
    }

    if (mode === 'acak' || mode === 'cepat' || mode === 'kecepatan') {
      pool = pool.slice().sort(() => 0.5 - Math.random());
    } else if (mode === 'bertingkat') {
      const order = { mudah: 0, sedang: 1, sulit: 2, menantang: 3 };
      pool = pool.slice().sort((a, b) => (order[a.difficulty] ?? 1) - (order[b.difficulty] ?? 1));
    }

    const reqCount = Math.max(1, Math.min(prog === 'cpns' && !isPremium ? 10 : 110, Number(opts.count) || 10));
    const selected = Array.isArray(opts.questionIds) && opts.questionIds.length
      ? opts.questionIds.map((id) => findRawQuestion(prog, id)).filter(Boolean).slice(0, reqCount)
      : pool.slice(0, reqCount);

    if (!selected.length) {
      return { ok: false, status: 404, error: 'Tidak ada soal yang sesuai dengan filter pilihanmu.' };
    }

    const nowMs = Date.now();
    const durationMin = opts.durationMin ? Math.max(1, Math.min(180, Number(opts.durationMin))) : null;
    const durationLimitSec = durationMin ? Math.round(durationMin * 60) : null;
    const deadlineAt = type === 'exam' && durationLimitSec ? nowMs + durationLimitSec * 1000 : null;

    const title = sanitizeText(
      opts.title ||
        (type === 'exam'
          ? `Ujian ${PROGRAM_META[prog].label}${category ? ` · ${category}` : ''}`
          : `Latihan ${PROGRAM_META[prog].label} (${mode})${category ? ` · ${category}` : ''}`),
      120
    );

    const session = {
      id: generateId(type === 'exam' ? 'EXM' : 'PRC'),
      ownerUid: key,
      program: prog,
      type,
      mode,
      examType: type === 'exam' ? sanitizeText(opts.examType || 'simulasi', 32) : mode,
      title,
      category,
      difficulty,
      questionIds: selected.map((q) => q.id),
      answers: {}, // { [questionId]: { selectedIndex, timeSpentSec, updatedAt } }
      flaggedIds: [],
      currentIndex: 0,
      startedAt: new Date(nowMs).toISOString(),
      startedAtMs: nowMs,
      durationLimitSec,
      deadlineAt,
      status: 'in_progress',
      attemptId: '',
      updatedAt: new Date(nowMs).toISOString(),
    };

    const sessions = loadList(files.sessions);
    sessions.unshift(session);
    writeJsonAtomic(files.sessions, sessions.slice(0, 1000));

    return {
      ok: true,
      session: buildSessionResponse(session, { includeReview: false }),
    };
  }

  function buildSessionResponse(session, { includeReview = false } = {}) {
    const questions = (session.questionIds || [])
      .map((id) => findRawQuestion(session.program, id))
      .filter(Boolean)
      .map((q) => sanitizeQuestionForSession(session.program, q));
    const remainingSec =
      session.status === 'in_progress' && session.deadlineAt
        ? Math.max(0, Math.round((session.deadlineAt - Date.now()) / 1000))
        : null;
    const base = {
      id: session.id,
      program: session.program,
      type: session.type,
      mode: session.mode,
      examType: session.examType,
      title: session.title,
      status: session.status,
      startedAt: session.startedAt,
      durationLimitSec: session.durationLimitSec,
      deadlineAt: session.deadlineAt,
      remainingSec,
      currentIndex: session.currentIndex || 0,
      answers: session.answers || {},
      flaggedIds: session.flaggedIds || [],
      attemptId: session.attemptId || '',
      totalQuestions: questions.length,
      answeredCount: Object.keys(session.answers || {}).length,
      questions,
    };
    if (includeReview && session.status === 'completed') {
      base.summary = session.finalSummary || null;
    }
    return base;
  }

  function getSession(ownerUid, sessionId, { isAdmin = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    const sid = sanitizeText(sessionId, 96);
    const sessions = loadList(files.sessions);
    const found = sessions.find((s) => s.id === sid);
    if (!found) return { ok: false, status: 404, error: 'Sesi tidak ditemukan.' };
    if (found.ownerUid !== key && !isAdmin) {
      return { ok: false, status: 403, error: 'Kamu tidak memiliki akses ke sesi milik pengguna lain.' };
    }
    // Auto-finalize expired exam on read (server-authoritative deadline)
    if (found.type === 'exam' && found.status === 'in_progress' && found.deadlineAt && Date.now() > found.deadlineAt) {
      return finishSession(found.ownerUid, found.id, { displayName: found.displayName || 'Peserta LulusAja', expired: true });
    }
    return { ok: true, session: buildSessionResponse(found, { includeReview: found.status === 'completed' }) };
  }

  function submitAnswerInSession(ownerUid, sessionId, { questionId = '', selectedIndex = -1, timeSpentSec = null, currentIndex = null } = {}) {
    const key = safeOwnerKey(ownerUid);
    const sid = sanitizeText(sessionId, 96);
    const qid = sanitizeText(questionId, 96);
    const sessions = loadList(files.sessions);
    const idx = sessions.findIndex((s) => s.id === sid);
    if (idx < 0) return { ok: false, status: 404, error: 'Sesi tidak ditemukan.' };
    const session = sessions[idx];
    if (session.ownerUid !== key) return { ok: false, status: 403, error: 'Akses sesi ditolak.' };
    if (session.status !== 'in_progress') {
      return { ok: false, status: 409, error: 'Sesi sudah selesai dan tidak dapat diubah.' };
    }
    // Server-authoritative exam deadline enforcement
    if (session.type === 'exam' && session.deadlineAt && Date.now() > session.deadlineAt) {
      const done = finishSession(key, sid, { expired: true });
      return { ok: false, status: 409, code: 'EXAM_EXPIRED', error: 'Waktu ujian telah habis. Jawaban otomatis dikumpulkan.', session: done.session };
    }
    if (!session.questionIds.includes(qid)) {
      return { ok: false, status: 400, error: 'Soal bukan bagian dari sesi ini.' };
    }

    const ansIdx = Number.isInteger(Number(selectedIndex)) ? Number(selectedIndex) : -1;
    session.answers[qid] = {
      selectedIndex: ansIdx,
      timeSpentSec: timeSpentSec !== null && Number.isFinite(Number(timeSpentSec)) ? Math.max(0, Math.round(Number(timeSpentSec))) : null,
      updatedAt: new Date().toISOString(),
    };
    if (currentIndex !== null && Number.isInteger(Number(currentIndex))) {
      session.currentIndex = Math.max(0, Math.min(session.questionIds.length - 1, Number(currentIndex)));
    }
    session.updatedAt = new Date().toISOString();
    sessions[idx] = session;
    writeJsonAtomic(files.sessions, sessions);

    // Practice mode: immediate feedback WITHOUT creating a completed history entry!
    if (session.type === 'practice') {
      const rawQ = findRawQuestion(session.program, qid);
      const feedback = evaluateSingle(session.program, rawQ, ansIdx);
      return {
        ok: true,
        saved: true,
        sessionId: session.id,
        answeredCount: Object.keys(session.answers).length,
        totalQuestions: session.questionIds.length,
        feedback,
      };
    }

    // Exam mode: strictly NO answer keys, NO correctness, NO explanations while active!
    return {
      ok: true,
      saved: true,
      sessionId: session.id,
      answeredCount: Object.keys(session.answers).length,
      totalQuestions: session.questionIds.length,
      remainingSec: session.deadlineAt ? Math.max(0, Math.round((session.deadlineAt - Date.now()) / 1000)) : null,
    };
  }

  function toggleFlagInSession(ownerUid, sessionId, questionId) {
    const key = safeOwnerKey(ownerUid);
    const sessions = loadList(files.sessions);
    const idx = sessions.findIndex((s) => s.id === sanitizeText(sessionId, 96));
    if (idx < 0) return { ok: false, status: 404, error: 'Sesi tidak ditemukan.' };
    const session = sessions[idx];
    if (session.ownerUid !== key) return { ok: false, status: 403, error: 'Akses sesi ditolak.' };
    if (session.status !== 'in_progress') return { ok: false, status: 409, error: 'Sesi sudah selesai.' };
    const qid = sanitizeText(questionId, 96);
    const flags = new Set(session.flaggedIds || []);
    if (flags.has(qid)) flags.delete(qid);
    else flags.add(qid);
    session.flaggedIds = Array.from(flags);
    session.updatedAt = new Date().toISOString();
    sessions[idx] = session;
    writeJsonAtomic(files.sessions, sessions);
    return { ok: true, flaggedIds: session.flaggedIds };
  }

  /**
   * Idempotently finalizes a practice or exam session.
   * GUARANTEES: 1 completed session = EXACTLY 1 history entry in resultsStore.
   */
  function finishSession(ownerUid, sessionId, { displayName = 'Peserta LulusAja', expired = false } = {}) {
    const key = safeOwnerKey(ownerUid);
    const sid = sanitizeText(sessionId, 96);
    const sessions = loadList(files.sessions);
    const idx = sessions.findIndex((s) => s.id === sid);
    if (idx < 0) return { ok: false, status: 404, error: 'Sesi tidak ditemukan.' };
    const session = sessions[idx];
    if (session.ownerUid !== key) return { ok: false, status: 403, error: 'Akses sesi ditolak.' };

    // Duplicate submission protection
    if (session.status === 'completed') {
      return {
        ok: true,
        alreadyCompleted: true,
        attemptId: session.attemptId,
        session: buildSessionResponse(session, { includeReview: true }),
        summary: session.finalSummary || null,
      };
    }

    const nowMs = Date.now();
    const durationSec = Math.max(
      1,
      Math.round((nowMs - (Number(session.startedAtMs) || nowMs)) / 1000)
    );
    const cappedDuration = session.durationLimitSec ? Math.min(durationSec, session.durationLimitSec) : durationSec;

    const evaluated = [];
    for (const qid of session.questionIds || []) {
      const rawQ = findRawQuestion(session.program, qid);
      if (!rawQ) continue;
      const savedAns = session.answers && session.answers[qid];
      const selIdx = savedAns ? savedAns.selectedIndex : -1;
      const ev = evaluateSingle(session.program, rawQ, selIdx);
      if (!ev) continue;
      evaluated.push({
        ...ev,
        prompt: rawQ.text || rawQ.prompt || '',
        options: Array.isArray(rawQ.options) ? rawQ.options : [],
        unanswered: selIdx === -1 || selIdx === null || selIdx === undefined,
        timeSpentSec: savedAns && savedAns.timeSpentSec !== undefined ? savedAns.timeSpentSec : null,
      });
    }

    const correctCount = evaluated.filter((e) => e.isCorrect).length;
    const unansweredCount = evaluated.filter((e) => e.unanswered).length;
    const incorrectCount = evaluated.filter((e) => !e.isCorrect && !e.unanswered).length;
    const totalScore = evaluated.reduce((s, e) => s + e.score, 0);
    const maxPossible = evaluated.reduce((s, e) => s + e.maxScore, 0);
    const accuracyPct = evaluated.length > 0 ? Math.round((correctCount / evaluated.length) * 100) : 0;
    const scorePct = maxPossible > 0 ? Math.round((totalScore / maxPossible) * 100) : 0;

    // Commit EXACTLY 1 immutable history entry using session.id as idempotencyKey
    let attemptId = '';
    if (resultsStore && evaluated.length > 0) {
      const savedAttempt = resultsStore.recordAttempt({
        ownerUid: key,
        displayName,
        program: session.program,
        mode: session.type === 'exam' ? 'exam' : 'latihan',
        examType: session.examType || session.mode,
        title: session.title,
        idempotencyKey: `session_${session.id}`,
        durationSec: cappedDuration,
        answers: evaluated.map((e) => ({
          questionId: e.questionId,
          category: e.category,
          subcategory: e.subcategory,
          selectedIndex: e.unanswered ? -1 : e.selectedIndex,
          score: e.score,
          maxScore: e.maxScore,
          isCorrect: e.isCorrect,
          timeSpentSec: e.timeSpentSec,
        })),
      });
      if (savedAttempt.ok && savedAttempt.attempt) attemptId = savedAttempt.attempt.id;
    }

    const catMap = {};
    for (const e of evaluated) {
      if (!catMap[e.category]) catMap[e.category] = { category: e.category, total: 0, correct: 0, score: 0, maxScore: 0 };
      catMap[e.category].total += 1;
      catMap[e.category].score += e.score;
      catMap[e.category].maxScore += e.maxScore;
      if (e.isCorrect) catMap[e.category].correct += 1;
    }

    const finalSummary = {
      sessionId: session.id,
      attemptId,
      program: session.program,
      type: session.type,
      title: session.title,
      expired: Boolean(expired),
      totalQuestions: evaluated.length,
      answeredCount: evaluated.length - unansweredCount,
      correctCount,
      incorrectCount,
      unansweredCount,
      totalScore,
      maxPossible,
      accuracyPct,
      percentage: scorePct,
      durationSec: cappedDuration,
      categories: Object.values(catMap).map((c) => ({
        ...c,
        pct: c.maxScore > 0 ? Math.round((c.score / c.maxScore) * 100) : 0,
      })),
      reviewItems: evaluated,
      pdfUrl: attemptId ? `/api/reports/pdf?attemptId=${encodeURIComponent(attemptId)}&type=ringkasan` : '',
      nextRecommendation:
        incorrectCount > 0
          ? `Ulangi ${incorrectCount} soal yang belum tepat melalui Buku Kesalahan agar penguasaanmu naik.`
          : 'Hasil sangat baik! Lanjutkan ke materi berikutnya atau simulasi berdurasi lebih panjang.',
    };

    session.status = 'completed';
    session.expired = Boolean(expired);
    session.attemptId = attemptId;
    session.completedAt = new Date(nowMs).toISOString();
    session.finalSummary = finalSummary;
    session.updatedAt = new Date(nowMs).toISOString();
    sessions[idx] = session;
    writeJsonAtomic(files.sessions, sessions);

    return {
      ok: true,
      alreadyCompleted: false,
      attemptId,
      summary: finalSummary,
      session: buildSessionResponse(session, { includeReview: true }),
    };
  }

  function getIncorrectQuestionIds(ownerUid, program) {
    const key = safeOwnerKey(ownerUid);
    const prog = normalizeProgram(program);
    const wrong = new Set();
    if (!key || !resultsStore) return wrong;
    const attempts = resultsStore.loadAttempts().filter((a) => a.ownerUid === key && a.program === prog);
    for (const a of attempts) {
      for (const ans of a.answers || []) {
        if (ans.questionId && !ans.isCorrect) wrong.add(ans.questionId);
      }
    }
    return wrong;
  }

  // ---------- Unified Personalized Dashboard (Sections A–H) ----------
  function buildDashboardPayload({ ownerUid = '', displayName = 'Peserta', program = 'cpns', isPremium = false, premiumUntil = null }) {
    const prog = normalizeProgram(program);
    const key = safeOwnerKey(ownerUid);
    const prefs = key ? getPreferences(key) : null;
    const summary = key && resultsStore
      ? resultsStore.getDashboardSummary(key, prog, { weeklyTarget: 3 })
      : {
          hasAttempts: false,
          program: prog,
          kpis: { lastScore: null, bestScore: null, avgScore: null, completedExams: 0, totalQuestions: 0, totalStudyLabel: 'Data waktu belum tersedia', streakDays: 0, weeklyGoal: { completed: 0, target: 3 } },
          latestAttempt: null,
          trend: [],
          analysis: { categoryBreakdown: [], dueReviews: [], streakDays: 0 },
          studyPlan7Days: [],
          recentAttempts: [],
        };

    const userSessions = key ? loadList(files.sessions).filter((s) => s.ownerUid === key && s.program === prog) : [];
    const unfinished = userSessions.find((s) => s.status === 'in_progress') || null;
    const acts = key ? loadList(files.activities).filter((a) => a.ownerUid === key && a.program === prog) : [];
    const latestIncompleteMat = acts.find((a) => !a.completed && a.progressPct > 0) || null;
    const wrongIds = key ? getIncorrectQuestionIds(key, prog) : new Set();
    const bookmarks = key ? listBookmarks(key, { program: prog, kind: 'question' }) : [];
    const allAttempts = key && resultsStore ? resultsStore.loadAttempts().filter((a) => a.ownerUid === key && a.program === prog) : [];

    // Real accuracy calculation across all recorded answers
    let totalAns = 0;
    let totalCorrect = 0;
    for (const a of allAttempts) {
      totalAns += Number(a.answeredCount) || 0;
      totalCorrect += Number(a.correctCount) || 0;
    }
    const avgAccuracy = totalAns > 0 ? Math.round((totalCorrect / totalAns) * 100) : null;

    // 7-day weekly activity series (real data from attempts)
    const nowMs = Date.now();
    const dayLabels = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const weeklySeries = [];
    for (let i = 6; i >= 0; i--) {
      const dMs = startOfWibDayMs(nowMs) - i * DAY_MS;
      const dKey = formatWibDateKey(dMs);
      const dayAttempts = allAttempts.filter((a) => a.dayKey === dKey);
      const dObj = new Date(dMs + 7 * 3600 * 1000);
      weeklySeries.push({
        dayKey: dKey,
        label: dayLabels[dObj.getUTCDay()],
        sessions: dayAttempts.length,
        questions: dayAttempts.reduce((s, a) => s + (Number(a.answeredCount) || 0), 0),
      });
    }

    // Section B: Continue Learning
    let continueLearning = null;
    if (unfinished) {
      const answered = Object.keys(unfinished.answers || {}).length;
      const total = (unfinished.questionIds || []).length;
      continueLearning = {
        kind: unfinished.type,
        title: unfinished.title,
        category: unfinished.category || PROGRAM_META[prog].label,
        progressPct: total > 0 ? Math.round((answered / total) * 100) : 0,
        progressLabel: `${answered} / ${total} soal`,
        lastActivityAt: unfinished.updatedAt,
        href: unfinished.type === 'exam' ? `/ujian?program=${prog}&session=${encodeURIComponent(unfinished.id)}` : `/latihan?program=${prog}&session=${encodeURIComponent(unfinished.id)}`,
        ctaLabel: 'Lanjutkan',
      };
    } else if (latestIncompleteMat) {
      continueLearning = {
        kind: 'material',
        title: latestIncompleteMat.title,
        category: latestIncompleteMat.category,
        progressPct: latestIncompleteMat.progressPct,
        progressLabel: `${latestIncompleteMat.progressPct}% dibaca`,
        lastActivityAt: latestIncompleteMat.updatedAt,
        href: `/belajar?program=${prog}&material=${encodeURIComponent(latestIncompleteMat.materialId)}`,
        ctaLabel: 'Lanjutkan Baca',
      };
    }

    // Section F: Deterministic Recommendations (NO AI calls)
    const recommendations = [];
    if (wrongIds.size > 0) {
      recommendations.push({
        id: 'rec-wrong',
        title: `Ulangi ${wrongIds.size} soal yang belum tepat`,
        reason: 'Berdasarkan jawaban keliru yang tersimpan di riwayat belajarmu.',
        ctaLabel: 'Buka Buku Kesalahan',
        href: `/latihan?program=${prog}&mode=ulang`,
      });
    }
    const weakestCat = (summary.analysis.categoryBreakdown || []).slice().sort((a, b) => a.accuracy - b.accuracy)[0];
    if (weakestCat && weakestCat.accuracy < 75) {
      recommendations.push({
        id: 'rec-weak',
        title: `Perkuat kategori ${weakestCat.category} (${weakestCat.accuracy}%)`,
        reason: 'Tingkat ketepatan masih di bawah 75% sehingga layak diprioritaskan.',
        ctaLabel: `Latih ${weakestCat.category}`,
        href: `/latihan?program=${prog}&category=${encodeURIComponent(weakestCat.category)}`,
      });
    }
    if (!recommendations.length) {
      recommendations.push({
        id: 'rec-start',
        title: `Mulai sesi latihan ${PROGRAM_META[prog].label}`,
        reason: 'Kerjakan minimal 1 sesi agar sistem dapat memetakan kekuatan dan kelemahanmu.',
        ctaLabel: 'Mulai Latihan',
        href: `/latihan?program=${prog}&mode=latihan`,
      });
    }

    // Deterministic notifications
    const notifications = [];
    if (unfinished) {
      notifications.push({ id: 'n-unfinished', title: 'Sesi belum selesai', desc: unfinished.title, href: continueLearning.href });
    }
    if (wrongIds.size > 0) {
      notifications.push({ id: 'n-wrong', title: `${wrongIds.size} soal menunggu ulasan`, desc: 'Coba ulangi di Buku Kesalahan.', href: `/latihan?program=${prog}&mode=ulang` });
    }
    if (isPremium && premiumUntil) {
      const daysLeft = Math.ceil((Date.parse(premiumUntil) - nowMs) / DAY_MS);
      if (daysLeft >= 0 && daysLeft <= 7) {
        notifications.push({ id: 'n-exp', title: `Premium berakhir dalam ${daysLeft} hari`, desc: 'Perpanjang manual bila ingin tetap mengakses seluruh fitur.', href: `/akun?tab=langganan&program=${prog}` });
      }
    }

    return {
      ok: true,
      program: prog,
      programMeta: PROGRAM_META[prog],
      onboardingNeeded: Boolean(key && prefs && !prefs.onboardingCompleted),
      preferences: prefs,
      greeting: {
        displayName: sanitizeText(displayName || 'Peserta', 64),
        programLabel: PROGRAM_META[prog].fullLabel,
        isPremium: Boolean(isPremium),
        planLabel: isPremium ? 'Premium' : 'Gratis',
        premiumUntil,
        motivation:
          prog === 'school'
            ? 'Belajar sedikit demi sedikit setiap hari membuat konsep semakin mudah diingat.'
            : 'Konsistensi satu sesi terarah setiap hari jauh lebih efektif daripada menunda.',
      },
      continueLearning,
      summary: {
        totalQuestionsAnswered: summary.kpis.totalQuestions,
        completedSessions: summary.kpis.completedExams,
        latestScore: summary.kpis.lastScore,
        bestScore: summary.kpis.bestScore,
        avgAccuracy,
        streakDays: summary.kpis.streakDays,
        weeklyGoal: summary.kpis.weeklyGoal,
        totalStudyLabel: summary.kpis.totalStudyLabel,
        wrongCount: wrongIds.size,
        savedCount: bookmarks.length,
      },
      quickAccess: [
        { label: 'Mulai Latihan', href: `/latihan?program=${prog}`, icon: 'check-square' },
        { label: 'Simulasi Ujian', href: `/ujian?program=${prog}`, icon: 'clock' },
        { label: 'Bank Soal', href: `/latihan?program=${prog}&mode=bank`, icon: 'layers' },
        { label: 'Buku Kesalahan', href: `/latihan?program=${prog}&mode=ulang`, icon: 'alert' },
        { label: 'Soal Tersimpan', href: `/latihan?program=${prog}&mode=favorit`, icon: 'bookmark' },
        { label: 'Lihat Hasil', href: `/hasil?program=${prog}`, icon: 'chart' },
      ],
      progress: {
        weeklySeries,
        categoryBreakdown: summary.analysis.categoryBreakdown || [],
        strengths: (summary.analysis.categoryBreakdown || []).filter((c) => c.accuracy >= 75).map((c) => `${c.category} (${c.accuracy}%)`),
        weaknesses: (summary.analysis.categoryBreakdown || []).filter((c) => c.accuracy < 60).map((c) => `${c.category} (${c.accuracy}%)`),
        trend: summary.trend || [],
        studyPlan7Days: summary.studyPlan7Days || [],
        completedMaterials: acts.filter((a) => a.completed).length,
        totalMaterials: getRawMaterialsForProgram(prog).length,
      },
      recommendations,
      upcoming: [
        {
          id: 'up-exam',
          type: 'jadwal',
          title: prog === 'pppk' ? 'Tryout Terjadwal Akhir Pekan PPPK' : prog === 'school' ? 'Ulangan Mandiri Mingguan' : 'Tryout Terjadwal SKD Akhir Pekan',
          when: 'Sabtu & Minggu · 08.00–21.00 WIB',
          href: `/ujian?program=${prog}`,
        },
        ...(wrongIds.size > 0
          ? [{ id: 'up-review', type: 'ulasan', title: `Jadwal Ulasan (${wrongIds.size} soal)`, when: 'Siap dikerjakan hari ini', href: `/latihan?program=${prog}&mode=ulang` }]
          : []),
      ],
      recentResults: (summary.recentAttempts || []).map((r) => ({
        ...r,
        detailHref: `/hasil?attemptId=${encodeURIComponent(r.id)}&program=${prog}`,
        pdfHref: `/api/reports/pdf?attemptId=${encodeURIComponent(r.id)}&type=ringkasan`,
      })),
      notifications,
    };
  }

  return {
    getPreferences,
    savePreferences,
    listBookmarks,
    toggleBookmark,
    listNotes,
    saveNote,
    getMaterialsCatalog,
    recordMaterialProgress,
    getExamsCatalog,
    startSession,
    getSession,
    submitAnswerInSession,
    toggleFlagInSession,
    finishSession,
    buildDashboardPayload,
    getIncorrectQuestionIds,
  };
}

module.exports = {
  createWorkspaceService,
  CPNS_MATERIALS,
  PPPK_MATERIALS,
};
