'use strict';

// Phase 08 — Deterministic, Seeded Grade-Constrained Math Question Generators.
// Zero runtime AI, zero division-by-zero, reduced/valid fractions, guaranteed
// unique answer options, step-by-step Indonesian explanations, and SVG visual
// descriptor metadata for child-friendly rendering.
//
// IMPORTANT: Generated math practice variants are ALWAYS tagged
// `isGenerated: true` and reported separately from editorial authored questions.

const MATH_DOMAINS = Object.freeze([
  'addition',
  'subtraction',
  'multiplication',
  'division',
  'fractions',
  'decimals',
  'percentages',
  'ratios',
  'algebra',
  'geometry',
  'statistics',
]);

const DOMAIN_META = Object.freeze({
  addition: { label: 'Penjumlahan', minGrade: 1, maxGrade: 6, chapter: 'Bilangan & Operasi Hitung' },
  subtraction: { label: 'Pengurangan', minGrade: 1, maxGrade: 6, chapter: 'Bilangan & Operasi Hitung' },
  multiplication: { label: 'Perkalian', minGrade: 2, maxGrade: 7, chapter: 'Bilangan & Operasi Hitung' },
  division: { label: 'Pembagian', minGrade: 3, maxGrade: 7, chapter: 'Bilangan & Operasi Hitung' },
  fractions: { label: 'Pecahan', minGrade: 3, maxGrade: 8, chapter: 'Pecahan & Bilangan Rasional' },
  decimals: { label: 'Desimal', minGrade: 4, maxGrade: 8, chapter: 'Pecahan & Desimal' },
  percentages: { label: 'Persentase', minGrade: 5, maxGrade: 12, chapter: 'Persen & Aritmetika Sosial' },
  ratios: { label: 'Perbandingan & Rasio', minGrade: 5, maxGrade: 10, chapter: 'Perbandingan & Skala' },
  algebra: { label: 'Aljabar', minGrade: 7, maxGrade: 12, chapter: 'Persamaan & Fungsi' },
  geometry: { label: 'Geometri', minGrade: 3, maxGrade: 12, chapter: 'Bangun Datar & Ruang' },
  statistics: { label: 'Statistika', minGrade: 5, maxGrade: 12, chapter: 'Pengolahan Data' },
});

function mulberry32(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input) {
  const s = String(input || 'lulusaja-math');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function randInt(rng, min, max) {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function reduceFraction(num, den) {
  const safeDen = den === 0 ? 1 : den;
  const sign = safeDen < 0 ? -1 : 1;
  const n = num * sign;
  const d = Math.abs(safeDen);
  const g = gcd(n, d);
  return { num: n / g, den: d / g };
}

function formatFraction(num, den) {
  const r = reduceFraction(num, den);
  if (r.den === 1) return String(r.num);
  return `${r.num}/${r.den}`;
}

function formatDecimalId(val, digits = 1) {
  return Number(val).toFixed(digits).replace('.', ',');
}

function formatRupiah(n) {
  return 'Rp' + Math.round(n).toLocaleString('id-ID');
}

function phaseForGrade(grade) {
  const g = Math.max(1, Math.min(13, Number(grade) || 1));
  if (g <= 2) return 'A';
  if (g <= 4) return 'B';
  if (g <= 6) return 'C';
  if (g <= 9) return 'D';
  if (g === 10) return 'E';
  return 'F';
}

function levelForGrade(grade) {
  const g = Number(grade) || 1;
  if (g <= 6) return 'sd';
  if (g <= 9) return 'smp';
  return 'sma';
}

function buildUniqueOptions(rng, correctLabel, candidateLabels, fallbackGen) {
  const correctStr = String(correctLabel).trim();
  const seen = new Set([correctStr]);
  const distractors = [];

  for (const cand of candidateLabels) {
    const s = String(cand).trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    distractors.push(s);
    if (distractors.length === 3) break;
  }

  let guard = 0;
  while (distractors.length < 3 && guard < 40) {
    guard += 1;
    const s = String(fallbackGen(guard)).trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      distractors.push(s);
    }
  }

  const combined = [correctStr, ...distractors];
  // Fisher-Yates deterministic shuffle
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = combined[i];
    combined[i] = combined[j];
    combined[j] = tmp;
  }
  return {
    options: combined,
    correctIndex: combined.indexOf(correctStr),
  };
}

function genAddition(rng, grade) {
  const g = Math.max(1, Math.min(12, Number(grade) || 1));
  const maxVal = g <= 1 ? 12 : g === 2 ? 40 : g <= 4 ? 250 : 950;
  const minVal = g <= 1 ? 1 : g === 2 ? 6 : 25;
  const a = randInt(rng, minVal, maxVal);
  const b = randInt(rng, minVal, Math.max(minVal + 1, Math.min(maxVal, 1000 - a)));
  const ans = a + b;
  const itemName = pick(rng, ['apel', 'kelereng', 'buku', 'pensil', 'bintang']);
  const opts = buildUniqueOptions(
    rng,
    String(ans),
    [String(ans + 1), String(Math.max(0, ans - 1)), String(ans + 2), String(ans + 10), String(Math.max(0, ans - 2))],
    (k) => String(ans + k + 2)
  );
  const useFruits = g <= 2 && a <= 12 && b <= 12;
  return {
    prompt: g <= 2
      ? `Dina memiliki ${a} ${itemName}, lalu diberi lagi ${b} ${itemName}. Berapa jumlah ${itemName} Dina sekarang?`
      : `Hitung hasil penjumlahan berikut: ${a} + ${b} = …`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Kita jumlahkan ${a} dan ${b}: ${a} + ${b} = ${ans}.`,
    simpleExplanation: useFruits
      ? `Hitung semua benda bersama-sama: mulai dari ${a}, lalu tambah ${b} langkah hingga sampai di ${ans}.`
      : `Jumlahkan nilai satuan terlebih dahulu, lalu puluhan dan ratusan: ${a} + ${b} = ${ans}.`,
    commonMistake: `Kurang teliti saat menyimpan angka puluhan atau salah menghitung satu langkah (sering selisih 1 atau 10).`,
    visual: useFruits ? { type: 'fruits', left: a, right: b, op: '+', label: itemName } : null,
    numericAnswer: ans,
  };
}

function genSubtraction(rng, grade) {
  const g = Math.max(1, Math.min(12, Number(grade) || 1));
  const maxVal = g <= 1 ? 15 : g === 2 ? 50 : g <= 4 ? 300 : 900;
  const a = randInt(rng, g <= 1 ? 5 : 15, maxVal);
  const b = randInt(rng, g <= 1 ? 1 : 5, a - 1);
  const ans = a - b;
  const itemName = pick(rng, ['jeruk', 'balon', 'stiker', 'kue', 'krayon']);
  const opts = buildUniqueOptions(
    rng,
    String(ans),
    [String(ans + 1), String(Math.max(0, ans - 1)), String(ans + 2), String(ans + 10), String(a + b)],
    (k) => String(ans + k + 3)
  );
  return {
    prompt: g <= 2
      ? `Di meja ada ${a} ${itemName}. Sebanyak ${b} ${itemName} dibagikan kepada teman. Berapa sisa ${itemName} di meja?`
      : `Hitung hasil pengurangan berikut: ${a} − ${b} = …`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Kurangi jumlah awal (${a}) dengan yang diambil (${b}): ${a} − ${b} = ${ans}.`,
    simpleExplanation: `Mulai dari angka ${a}, lalu mundur ${b} langkah. Kamu akan berhenti di angka ${ans}.`,
    commonMistake: `Tertukar menjadi penjumlahan (${a} + ${b}) atau salah meminjam dari nilai tempat puluhan.`,
    visual: g <= 2 && a <= 15 ? { type: 'fruits', left: a, right: b, op: '-', label: itemName } : null,
    numericAnswer: ans,
  };
}

function genMultiplication(rng, grade) {
  const g = Math.max(2, Math.min(12, Number(grade) || 3));
  const a = g <= 2 ? randInt(rng, 2, 5) : g <= 4 ? randInt(rng, 3, 12) : randInt(rng, 6, 24);
  const b = g <= 2 ? randInt(rng, 2, 5) : g <= 4 ? randInt(rng, 3, 9) : randInt(rng, 4, 15);
  const ans = a * b;
  const opts = buildUniqueOptions(
    rng,
    String(ans),
    [String(ans + a), String(Math.max(1, ans - b)), String(a + b), String(ans + b), String(ans + 1)],
    (k) => String(ans + k * 2 + 1)
  );
  return {
    prompt: g <= 4
      ? `Ada ${a} kotak, masing-masing berisi ${b} pensil warna. Berapa jumlah seluruh pensil warna?`
      : `Hitung hasil perkalian: ${a} × ${b} = …`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Kalikan banyak kotak (${a}) dengan isi tiap kotak (${b}): ${a} × ${b} = ${ans}.`,
    simpleExplanation: `Perkalian adalah penjumlahan berulang: menjumlahkan angka ${b} sebanyak ${a} kali menghasilkan ${ans}.`,
    commonMistake: `Menjumlahkan ${a} + ${b} alih-alih mengalikan, atau kurang satu kelompok saat menghitung.`,
    visual: null,
    numericAnswer: ans,
  };
}

function genDivision(rng, grade) {
  const g = Math.max(3, Math.min(12, Number(grade) || 4));
  const divisor = g <= 4 ? randInt(rng, 2, 9) : randInt(rng, 3, 15);
  const quotient = g <= 4 ? randInt(rng, 2, 12) : randInt(rng, 4, 25);
  const dividend = divisor * quotient; // guaranteed exact & divisor >= 2 (zero div-by-zero!)
  const opts = buildUniqueOptions(
    rng,
    String(quotient),
    [String(quotient + 1), String(Math.max(1, quotient - 1)), String(quotient + 2), String(divisor)],
    (k) => String(quotient + k + 2)
  );
  return {
    prompt: g <= 5
      ? `${dividend} buku dibagikan sama rata kepada ${divisor} siswa. Berapa buku yang diterima setiap siswa?`
      : `Hitung hasil pembagian: ${dividend} ÷ ${divisor} = …`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Karena ${divisor} × ${quotient} = ${dividend}, maka ${dividend} ÷ ${divisor} = ${quotient}.`,
    simpleExplanation: `Cari angka yang jika dikalikan ${divisor} hasilnya ${dividend}. Jawabannya adalah ${quotient}.`,
    commonMistake: `Salah membagi secara terbalik atau kurang tepat dalam mengingat tabel perkalian.`,
    visual: null,
    numericAnswer: quotient,
  };
}

function genFractions(rng, grade) {
  const g = Math.max(3, Math.min(12, Number(grade) || 5));
  const den = g <= 4 ? pick(rng, [4, 5, 6, 8]) : pick(rng, [4, 6, 8, 10, 12]);
  const a = randInt(rng, 1, Math.max(1, Math.floor(den / 2)));
  const b = randInt(rng, 1, Math.max(1, den - a));
  const sumNum = a + b;
  const reduced = reduceFraction(sumNum, den);
  const correctStr = formatFraction(reduced.num, reduced.den);

  const candidates = [
    `${sumNum}/${den * 2}`,
    formatFraction(Math.max(1, sumNum - 1), den),
    formatFraction(sumNum + 1, den),
    formatFraction(a + b, den + 2),
    `${a * b}/${den}`,
  ];
  const opts = buildUniqueOptions(rng, correctStr, candidates, (k) => formatFraction(reduced.num + k, reduced.den + 1));

  return {
    prompt: g <= 4
      ? `Siti makan ${a}/${den} bagian kue, lalu makan lagi ${b}/${den} bagian kue. Berapa total bagian kue yang dimakan Siti?`
      : `Tentukan hasil paling sederhana dari ${a}/${den} + ${b}/${den} = …`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Karena penyebutnya sudah sama (${den}), jumlahkan pembilang: (${a} + ${b})/${den} = ${sumNum}/${den}. ` +
      (reduced.den !== den || reduced.num !== sumNum ? `Disederhanakan menjadi ${correctStr}.` : `Hasilnya sudah paling sederhana.`),
    simpleExplanation: `Potongan kue sama besar (penyebut ${den}). Gabungkan ${a} potong dan ${b} potong menjadi ${sumNum} potong dari ${den}.`,
    commonMistake: `Menjumlahkan penyebut juga (${den} + ${den}), padahal ukuran tiap potong tidak berubah.`,
    visual: den <= 10 ? { type: 'fraction', numerator: sumNum, denominator: den, partA: a, partB: b } : null,
    numericAnswer: Number((sumNum / den).toFixed(4)),
  };
}

function genDecimals(rng, grade) {
  const g = Math.max(4, Math.min(12, Number(grade) || 5));
  const aT = randInt(rng, 12, g <= 5 ? 65 : 195);
  const bT = randInt(rng, 5, g <= 5 ? 45 : 125);
  const isSub = g >= 5 && rng() > 0.5 && aT > bT;
  const resT = isSub ? aT - bT : aT + bT;
  const a = aT / 10;
  const b = bT / 10;
  const ans = resT / 10;
  const op = isSub ? '−' : '+';
  const correctStr = formatDecimalId(ans, 1);

  const opts = buildUniqueOptions(
    rng,
    correctStr,
    [
      formatDecimalId((resT + 1) / 10, 1),
      formatDecimalId(Math.max(0.1, (resT - 1) / 10), 1),
      formatDecimalId((resT + 10) / 10, 1),
      formatDecimalId(isSub ? (aT + bT) / 10 : Math.abs(aT - bT) / 10, 1),
    ],
    (k) => formatDecimalId((resT + k + 2) / 10, 1)
  );
  return {
    prompt: `Hitung hasil operasi bilangan desimal: ${formatDecimalId(a, 1)} ${op} ${formatDecimalId(b, 1)} = …`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Sejajarkan tanda koma: ${formatDecimalId(a, 1)} ${op} ${formatDecimalId(b, 1)} = ${correctStr}.`,
    simpleExplanation: `Ubah dulu ke persepuluhan: ${aT} ${op} ${bT} = ${resT}. Lalu beri satu angka di belakang koma menjadi ${correctStr}.`,
    commonMistake: `Tidak menyejajarkan tanda koma desimal atau menggeser posisi koma saat menulis hasil.`,
    visual: null,
    numericAnswer: ans,
  };
}

function genPercentages(rng, grade) {
  const g = Math.max(5, Math.min(12, Number(grade) || 6));
  const pct = pick(rng, g <= 6 ? [10, 20, 25, 50] : [10, 15, 20, 25, 30, 40]);
  const baseUnit = randInt(rng, g <= 6 ? 2 : 4, g <= 6 ? 12 : 40);
  const basePrice = baseUnit * 20000; // clean multiple of 100
  const discount = (basePrice * pct) / 100;
  const askFinal = g >= 6 && rng() > 0.45;
  const ans = askFinal ? basePrice - discount : discount;
  const correctStr = formatRupiah(ans);

  const opts = buildUniqueOptions(
    rng,
    correctStr,
    [
      formatRupiah(askFinal ? discount : basePrice - discount),
      formatRupiah(Math.max(1000, ans - 10000)),
      formatRupiah(ans + 10000),
      formatRupiah(ans + 20000),
    ],
    (k) => formatRupiah(ans + (k + 2) * 5000)
  );
  return {
    prompt: askFinal
      ? `Harga sebuah buku/tas adalah ${formatRupiah(basePrice)} dan mendapat diskon ${pct}%. Berapa harga yang harus dibayar setelah diskon?`
      : `Sebuah barang seharga ${formatRupiah(basePrice)} mendapat potongan sebesar ${pct}%. Berapa rupiah besar potongannya?`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Besar diskon = ${pct}% × ${formatRupiah(basePrice)} = ${formatRupiah(discount)}.` +
      (askFinal ? ` Harga setelah diskon = ${formatRupiah(basePrice)} − ${formatRupiah(discount)} = ${formatRupiah(ans)}.` : ''),
    simpleExplanation: `Hitung ${pct}/100 × ${formatRupiah(basePrice)} = ${formatRupiah(discount)}.` +
      (askFinal ? ` Lalu kurangi harga awal dengan diskonnya.` : ''),
    commonMistake: askFinal
      ? `Berhenti pada nilai diskon saja tanpa mengurangkannya dari harga awal.`
      : `Salah menempatkan nol saat membagi dengan 100.`,
    visual: null,
    numericAnswer: ans,
  };
}

function genRatios(rng, grade) {
  const g = Math.max(5, Math.min(12, Number(grade) || 7));
  const rA = randInt(rng, 2, 5);
  let rB = randInt(rng, 2, 6);
  if (rB === rA) rB += 1;
  const div = gcd(rA, rB);
  const sA = rA / div;
  const sB = rB / div;
  const mult = randInt(rng, g <= 6 ? 3 : 4, g <= 6 ? 8 : 14);
  const total = (sA + sB) * mult;
  const ansA = sA * mult;
  const ansB = sB * mult;
  const askFirst = rng() > 0.5;
  const ans = askFirst ? ansA : ansB;
  const opts = buildUniqueOptions(
    rng,
    String(ans),
    [String(askFirst ? ansB : ansA), String(ans + mult), String(Math.max(1, ans - mult)), String(total)],
    (k) => String(ans + k + 2)
  );
  return {
    prompt: `Perbandingan kelereng Andi dan Budi adalah ${sA} : ${sB}. Jika jumlah seluruh kelereng mereka ${total} butir, berapa banyak kelereng ${askFirst ? 'Andi' : 'Budi'}?`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Jumlah bagian rasio = ${sA} + ${sB} = ${sA + sB}. Nilai 1 bagian = ${total} ÷ ${sA + sB} = ${mult}. ` +
      `Jadi kelereng ${askFirst ? 'Andi' : 'Budi'} = ${askFirst ? sA : sB} × ${mult} = ${ans} butir.`,
    simpleExplanation: `Bagi total ${total} dengan jumlah rasio (${sA + sB}) untuk dapat nilai satu bagian (${mult}), lalu kalikan dengan angka rasio ${askFirst ? 'Andi' : 'Budi'} (${askFirst ? sA : sB}).`,
    commonMistake: `Langsung membagi ${total} dengan salah satu angka rasio, bukan jumlah kedua rasio.`,
    visual: null,
    numericAnswer: ans,
  };
}

function genAlgebra(rng, grade) {
  const g = Math.max(7, Math.min(12, Number(grade) || 7));
  const a = randInt(rng, 2, g <= 8 ? 5 : 8);
  const x = randInt(rng, 2, g <= 8 ? 10 : 15);
  const b = randInt(rng, 1, 15);
  const isSub = rng() > 0.45;
  const c = isSub ? a * x - b : a * x + b;
  const eqText = isSub ? `${a}x − ${b} = ${c}` : `${a}x + ${b} = ${c}`;
  const opts = buildUniqueOptions(
    rng,
    `x = ${x}`,
    [`x = ${x + 1}`, `x = ${Math.max(0, x - 1)}`, `x = ${x + 2}`, `x = ${Math.max(0, c - b)}`],
    (k) => `x = ${x + k + 2}`
  );
  return {
    prompt: `Tentukan nilai x yang memenuhi persamaan linear berikut: ${eqText}`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: isSub
      ? `Tambahkan ${b} pada kedua ruas: ${a}x = ${c} + ${b} = ${a * x}. Lalu bagi kedua ruas dengan ${a}: x = ${a * x} ÷ ${a} = ${x}.`
      : `Kurangi kedua ruas dengan ${b}: ${a}x = ${c} − ${b} = ${a * x}. Lalu bagi kedua ruas dengan ${a}: x = ${a * x} ÷ ${a} = ${x}.`,
    simpleExplanation: `Pindahkan angka ${b} ke sisi kanan dengan tanda berlawanan agar ${a}x berdiri sendiri, lalu bagi dengan ${a}.`,
    commonMistake: `Lupa mengubah tanda positif/negatif saat memindahkan suku ke ruas seberang.`,
    visual: null,
    numericAnswer: x,
  };
}

function genGeometry(rng, grade) {
  const g = Math.max(3, Math.min(12, Number(grade) || 4));
  const shape = g <= 4 ? pick(rng, ['rect_area', 'rect_perim', 'square_area']) : pick(rng, ['rect_area', 'triangle_area', 'rect_perim', 'cube_vol']);
  if (shape === 'square_area') {
    const s = randInt(rng, 3, g <= 4 ? 10 : 18);
    const ans = s * s;
    const opts = buildUniqueOptions(rng, `${ans} cm²`, [`${s * 4} cm²`, `${ans + s} cm²`, `${Math.max(1, ans - s)} cm²`], (k) => `${ans + k + 3} cm²`);
    return {
      prompt: `Sebuah persegi memiliki panjang sisi ${s} cm. Berapa luas persegi tersebut?`,
      options: opts.options,
      correctAnswer: opts.correctIndex,
      explanation: `Luas persegi = sisi × sisi = ${s} × ${s} = ${ans} cm².`,
      simpleExplanation: `Kalikan sisi dengan sisi itu sendiri: ${s} × ${s} = ${ans} cm².`,
      commonMistake: `Menghitung keliling (4 × ${s} = ${s * 4} cm) alih-alih luas.`,
      visual: { type: 'shape', shape: 'square', label: `${s} cm` },
      numericAnswer: ans,
    };
  }
  if (shape === 'triangle_area') {
    const base = randInt(rng, 4, 16) * 2; // even so area is clean integer
    const height = randInt(rng, 3, 14);
    const ans = (base * height) / 2;
    const opts = buildUniqueOptions(rng, `${ans} cm²`, [`${base * height} cm²`, `${ans + base} cm²`, `${base + height} cm²`], (k) => `${ans + k * 2 + 1} cm²`);
    return {
      prompt: `Sebuah segitiga memiliki alas ${base} cm dan tinggi ${height} cm. Berapa luas segitiga tersebut?`,
      options: opts.options,
      correctAnswer: opts.correctIndex,
      explanation: `Luas segitiga = ½ × alas × tinggi = ½ × ${base} × ${height} = ${ans} cm².`,
      simpleExplanation: `Kalikan alas (${base}) dan tinggi (${height}), lalu bagi hasilnya dengan 2.`,
      commonMistake: `Lupa membagi hasil perkalian alas × tinggi dengan 2.`,
      visual: { type: 'shape', shape: 'triangle', label: `a=${base}, t=${height}` },
      numericAnswer: ans,
    };
  }
  if (shape === 'cube_vol') {
    const s = randInt(rng, 2, 10);
    const ans = s * s * s;
    const opts = buildUniqueOptions(rng, `${ans} cm³`, [`${s * s} cm³`, `${6 * s * s} cm³`, `${ans + s * s} cm³`], (k) => `${ans + k * 4 + 2} cm³`);
    return {
      prompt: `Sebuah kubus memiliki panjang rusuk ${s} cm. Berapa volume kubus tersebut?`,
      options: opts.options,
      correctAnswer: opts.correctIndex,
      explanation: `Volume kubus = rusuk × rusuk × rusuk = ${s} × ${s} × ${s} = ${ans} cm³.`,
      simpleExplanation: `Kalikan panjang rusuk ${s} sebanyak tiga kali: ${s} × ${s} × ${s} = ${ans} cm³.`,
      commonMistake: `Tertukar dengan luas permukaan (6 × s²) atau hanya mengalikan dua kali.`,
      visual: null,
      numericAnswer: ans,
    };
  }
  const p = randInt(rng, 5, 18);
  const l = randInt(rng, 3, Math.max(4, p - 1));
  const isPerim = shape === 'rect_perim';
  const ans = isPerim ? 2 * (p + l) : p * l;
  const unit = isPerim ? 'cm' : 'cm²';
  const opts = buildUniqueOptions(
    rng,
    `${ans} ${unit}`,
    [
      `${isPerim ? p + l : 2 * (p + l)} ${unit}`,
      `${isPerim ? p * l : p + l} ${unit}`,
      `${ans + 4} ${unit}`,
    ],
    (k) => `${ans + k * 2 + 2} ${unit}`
  );
  return {
    prompt: `Sebuah persegi panjang berukuran panjang ${p} cm dan lebar ${l} cm. Berapa ${isPerim ? 'keliling' : 'luas'} persegi panjang tersebut?`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: isPerim
      ? `Keliling = 2 × (panjang + lebar) = 2 × (${p} + ${l}) = 2 × ${p + l} = ${ans} cm.`
      : `Luas = panjang × lebar = ${p} × ${l} = ${ans} cm².`,
    simpleExplanation: isPerim
      ? `Jumlahkan keempat sisi: ${p} + ${l} + ${p} + ${l} = ${ans} cm.`
      : `Kalikan panjang (${p}) dengan lebar (${l}) menjadi ${ans} cm².`,
    commonMistake: isPerim
      ? `Hanya menjumlahkan panjang + lebar tanpa dikali 2.`
      : `Tertukar rumus luas dengan keliling persegi panjang.`,
    visual: { type: 'shape', shape: 'rectangle', label: `${p}×${l} cm` },
    numericAnswer: ans,
  };
}

function genStatistics(rng, grade) {
  const g = Math.max(5, Math.min(12, Number(grade) || 6));
  const count = g <= 6 ? 4 : 5;
  // Guarantee an exact integer mean!
  const targetMean = randInt(rng, g <= 6 ? 6 : 70, g <= 6 ? 9 : 88);
  const spread = g <= 6 ? 2 : 6;
  const vals = [];
  for (let i = 0; i < count - 1; i++) {
    vals.push(targetMean + randInt(rng, -spread, spread));
  }
  const sumSoFar = vals.reduce((s, v) => s + v, 0);
  const lastVal = targetMean * count - sumSoFar;
  vals.push(lastVal);

  const askMedian = g >= 7 && rng() > 0.55;
  if (askMedian) {
    const sorted = vals.slice().sort((a, b) => a - b);
    const mid = sorted[Math.floor(sorted.length / 2)];
    const opts = buildUniqueOptions(
      rng,
      String(mid),
      [String(targetMean), String(mid + 1), String(Math.max(0, mid - 1)), String(sorted[0])],
      (k) => String(mid + k + 2)
    );
    return {
      prompt: `Tentukan nilai tengah (median) dari data berikut: ${vals.join(', ')}.`,
      options: opts.options,
      correctAnswer: opts.correctIndex,
      explanation: `Urutkan data dari terkecil ke terbesar: ${sorted.join(', ')}. Nilai yang berada tepat di tengah adalah ${mid}.`,
      simpleExplanation: `Selalu urutkan angka terlebih dahulu! Dari ${sorted.join(', ')}, angka ke-3 adalah ${mid}.`,
      commonMistake: `Langsung mengambil angka tengah tanpa mengurutkan data terlebih dahulu.`,
      visual: { type: 'bar', values: sorted },
      numericAnswer: mid,
    };
  }

  const totalSum = targetMean * count;
  const opts = buildUniqueOptions(
    rng,
    String(targetMean),
    [String(targetMean + 1), String(Math.max(0, targetMean - 1)), String(targetMean + 2), String(vals[0])],
    (k) => String(targetMean + k + 2)
  );
  return {
    prompt: `Diketahui data nilai sebagai berikut: ${vals.join(', ')}. Berapa rata-rata (mean) data tersebut?`,
    options: opts.options,
    correctAnswer: opts.correctIndex,
    explanation: `Jumlah seluruh data = ${vals.join(' + ')} = ${totalSum}. Rata-rata = ${totalSum} ÷ ${count} = ${targetMean}.`,
    simpleExplanation: `Tambahkan semua angka (${totalSum}), lalu bagi dengan banyaknya data (${count}). Hasilnya ${targetMean}.`,
    commonMistake: `Salah membagi dengan angka selain banyaknya data (${count}), atau kurang teliti saat menjumlahkan.`,
    visual: { type: 'bar', values: vals.slice() },
    numericAnswer: targetMean,
  };
}

const GENERATORS = Object.freeze({
  addition: genAddition,
  subtraction: genSubtraction,
  multiplication: genMultiplication,
  division: genDivision,
  fractions: genFractions,
  decimals: genDecimals,
  percentages: genPercentages,
  ratios: genRatios,
  algebra: genAlgebra,
  geometry: genGeometry,
  statistics: genStatistics,
});

function generateMathQuestion({ domain = 'addition', grade = 5, seed = 1 } = {}) {
  const safeDomain = MATH_DOMAINS.includes(domain) ? domain : 'addition';
  const meta = DOMAIN_META[safeDomain];
  const safeGrade = Math.max(meta.minGrade, Math.min(12, Number(grade) || meta.minGrade));
  const numericSeed = typeof seed === 'number' && Number.isFinite(seed) ? Math.abs(Math.floor(seed)) || 1 : hashSeed(seed);
  const rng = mulberry32(numericSeed ^ hashSeed(`${safeDomain}:${safeGrade}`));

  const generated = GENERATORS[safeDomain](rng, safeGrade);
  return {
    id: `MGEN-${safeDomain.slice(0, 3).toUpperCase()}-G${safeGrade}-${numericSeed}`,
    isGenerated: true,
    generatorDomain: safeDomain,
    generatorSeed: numericSeed,
    level: levelForGrade(safeGrade),
    grade: safeGrade,
    phase: phaseForGrade(safeGrade),
    subject: 'Matematika',
    chapter: meta.chapter,
    learningOutcome: `Melatih kemampuan ${meta.label.toLowerCase()} sesuai tingkat Kelas ${safeGrade}.`,
    competency: meta.label,
    cognitiveLevel: safeGrade <= 3 ? 'Mengingat & Memahami' : 'Menerapkan',
    difficulty: safeGrade <= 3 ? 'mudah' : safeGrade <= 8 ? 'sedang' : 'menantang',
    format: 'single',
    prompt: generated.prompt,
    options: generated.options,
    correctAnswer: generated.correctAnswer,
    numericAnswer: generated.numericAnswer,
    explanation: generated.explanation,
    simpleExplanation: generated.simpleExplanation,
    commonMistake: generated.commonMistake,
    recommendation: `Coba 3–5 variasi soal ${meta.label.toLowerCase()} lagi agar makin lancar.`,
    reference: `Generator Deterministik LulusAja (Kurikulum Merdeka Fase ${phaseForGrade(safeGrade)})`,
    curriculumVersion: 'CP-BSKAP-046-2025',
    contentVersion: 1,
    reviewStatus: 'published',
    visual: generated.visual || null,
  };
}

function generateMathSet({ domain = '', grade = 5, count = 5, seedBase = 100 } = {}) {
  const safeGrade = Math.max(1, Math.min(12, Number(grade) || 5));
  const eligibleDomains = MATH_DOMAINS.filter((d) => safeGrade >= DOMAIN_META[d].minGrade);
  const poolDomains = domain && MATH_DOMAINS.includes(domain) ? [domain] : eligibleDomains;
  const n = Math.max(1, Math.min(20, Number(count) || 5));
  const base = Number(seedBase) || 100;
  const list = [];
  for (let i = 0; i < n; i++) {
    const dom = poolDomains[i % poolDomains.length];
    list.push(generateMathQuestion({ domain: dom, grade: safeGrade, seed: base + i * 37 }));
  }
  return list;
}

module.exports = {
  MATH_DOMAINS,
  DOMAIN_META,
  gcd,
  reduceFraction,
  formatFraction,
  generateMathQuestion,
  generateMathSet,
};
