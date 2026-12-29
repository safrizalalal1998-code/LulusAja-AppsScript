// LulusAja Sekolah — 10 Lightweight Accessible Interactive Mini-Games (Phase 08).
// Pure inline SVG + CSS + keyboard/mouse/touch controls. Zero external engines,
// zero drag-and-drop-only interactions, zero generative AI.
(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function finishBanner(container, gameId, title, score, maxScore, onComplete, onClose) {
    const box = document.createElement('div');
    box.className = 'sch-card p-5 text-center mt-4';
    box.style.borderColor = 'var(--em)';
    box.style.background = 'var(--em-soft)';
    box.innerHTML = `
      <p class="text-lg font-extrabold m-0">Hebat! Permainan Selesai!</p>
      <p class="text-sm m-0 mt-1" style="color:var(--muted)">Skor kamu pada <strong>${esc(title)}</strong>: <strong>${score} / ${maxScore}</strong></p>
      <div class="flex flex-wrap justify-center gap-2 mt-4">
        <button type="button" class="sch-btn sch-btn-primary" data-gm-again>Main Lagi</button>
        <button type="button" class="sch-btn" data-gm-back>Kembali ke Daftar Gim</button>
      </div>`;
    container.appendChild(box);
    if (typeof onComplete === 'function') onComplete({ gameId, score, maxScore });
    box.querySelector('[data-gm-back]').onclick = () => onClose && onClose();
    return box;
  }

  function clockSvg(hour, minute) {
    const hAngle = ((hour % 12) + minute / 60) * 30 - 90;
    const mAngle = minute * 6 - 90;
    const hx = 60 + 24 * Math.cos((hAngle * Math.PI) / 180);
    const hy = 60 + 24 * Math.sin((hAngle * Math.PI) / 180);
    const mx = 60 + 36 * Math.cos((mAngle * Math.PI) / 180);
    const my = 60 + 36 * Math.sin((mAngle * Math.PI) / 180);
    let ticks = '';
    for (let i = 1; i <= 12; i++) {
      const a = (i * 30 - 90) * (Math.PI / 180);
      ticks += `<text x="${(60 + 44 * Math.cos(a)).toFixed(1)}" y="${(64 + 44 * Math.sin(a)).toFixed(1)}" font-size="9" font-weight="700" text-anchor="middle" fill="#102942">${i}</text>`;
    }
    return `<svg viewBox="0 0 120 120" width="150" height="150" role="img" aria-label="Jam analog">
      <circle cx="60" cy="60" r="54" fill="#fff" stroke="#087f63" stroke-width="4"/>
      ${ticks}
      <line x1="60" y1="60" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#102942" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="60" y1="60" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="#087f63" stroke-width="3" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="4" fill="#d4a843"/>
    </svg>`;
  }

  function shapeSvg(kind) {
    if (kind === 'Segitiga') return '<svg viewBox="0 0 120 100" width="130" height="110" aria-label="Segitiga"><polygon points="60,12 108,88 12,88" fill="#e8f5ef" stroke="#087f63" stroke-width="4"/></svg>';
    if (kind === 'Persegi') return '<svg viewBox="0 0 120 100" width="130" height="110" aria-label="Persegi"><rect x="25" y="15" width="70" height="70" rx="4" fill="#fff8e6" stroke="#d4a843" stroke-width="4"/></svg>';
    if (kind === 'Lingkaran') return '<svg viewBox="0 0 120 100" width="130" height="110" aria-label="Lingkaran"><circle cx="60" cy="50" r="38" fill="#eff6ff" stroke="#1d4ed8" stroke-width="4"/></svg>';
    if (kind === 'Persegi Panjang') return '<svg viewBox="0 0 140 100" width="150" height="110" aria-label="Persegi Panjang"><rect x="14" y="24" width="112" height="52" rx="4" fill="#f0fdf4" stroke="#15803d" stroke-width="4"/></svg>';
    return '<svg viewBox="0 0 120 100" width="130" height="110" aria-label="Belah Ketupat"><polygon points="60,10 104,50 60,90 16,50" fill="#fef3c7" stroke="#b45309" stroke-width="4"/></svg>';
  }

  // 1. Tebak Angka
  function playTebakAngka(root, ctx) {
    const target = 5 + Math.floor(Math.random() * 26); // 5..30
    let tries = 0;
    const maxTries = 6;
    root.innerHTML = `
      <p class="text-sm font-semibold m-0 mb-3">Tebak angka rahasia antara <strong>5 sampai 30</strong> dalam ${maxTries} percobaan!</p>
      <div class="flex flex-wrap gap-2 items-center">
        <input id="gmNumInput" type="number" min="1" max="50" class="sch-input max-w-[140px]" placeholder="Angka…">
        <button id="gmNumBtn" type="button" class="sch-btn sch-btn-primary">Tebak</button>
      </div>
      <p id="gmNumMsg" class="text-sm font-bold mt-3 min-h-[24px]"></p>`;
    const input = root.querySelector('#gmNumInput');
    const msg = root.querySelector('#gmNumMsg');
    const btn = root.querySelector('#gmNumBtn');
    const submit = () => {
      const val = Number(input.value);
      if (!Number.isFinite(val) || val < 1) { msg.textContent = 'Masukkan angka yang valid dulu ya!'; return; }
      tries += 1;
      if (val === target) {
        btn.disabled = true;
        msg.style.color = '#067647';
        msg.textContent = `Hebat! Angka rahasianya memang ${target}! (${tries} tebakan)`;
        const score = Math.max(1, maxTries - tries + 1);
        const f = finishBanner(root, 'tebak-angka', 'Tebak Angka', score, maxTries, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playTebakAngka(root, ctx);
      } else if (tries >= maxTries) {
        btn.disabled = true;
        msg.style.color = '#b45309';
        msg.textContent = `Yuk coba lagi! Angka rahasianya adalah ${target}.`;
        const f = finishBanner(root, 'tebak-angka', 'Tebak Angka', 1, maxTries, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playTebakAngka(root, ctx);
      } else {
        msg.style.color = '#102942';
        msg.textContent = val < target
          ? `Terlalu kecil! Coba angka lebih besar dari ${val}. (Sisa ${maxTries - tries} kali)`
          : `Terlalu besar! Coba angka lebih kecil dari ${val}. (Sisa ${maxTries - tries} kali)`;
        input.value = '';
        input.focus();
      }
    };
    btn.onclick = submit;
    input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  }

  // 2. Pasangkan Jawaban (click-to-pair — fully keyboard & touch accessible!)
  function playPasangkan(root, ctx) {
    const pairs = [
      { l: '3 × 4', r: '12' },
      { l: 'Ibu kota Indonesia', r: 'Jakarta' },
      { l: '½ + ½', r: '1' },
      { l: 'Lawannya besar', r: 'Kecil' },
    ];
    let selectedLeft = null;
    const matched = new Set();
    let mistakes = 0;
    const rightItems = shuffle(pairs.map((p) => p.r));

    function render() {
      root.innerHTML = `
        <p class="text-sm m-0 mb-3">Pilih satu kartu kiri, lalu pilih pasangannya di sebelah kanan.</p>
        <div class="grid sm:grid-cols-2 gap-3">
          <div class="grid gap-2">${pairs.map((p) => `<button type="button" class="sch-opt ${selectedLeft === p.l ? 'selected' : ''} ${matched.has(p.l) ? 'correct' : ''}" data-l="${esc(p.l)}" ${matched.has(p.l) ? 'disabled' : ''}>${esc(p.l)}</button>`).join('')}</div>
          <div class="grid gap-2">${rightItems.map((r) => {
            const done = pairs.some((p) => p.r === r && matched.has(p.l));
            return `<button type="button" class="sch-opt ${done ? 'correct' : ''}" data-r="${esc(r)}" ${done ? 'disabled' : ''}>${esc(r)}</button>`;
          }).join('')}</div>
        </div>
        <p id="gmPairMsg" class="text-sm font-bold mt-3"></p>`;
      root.querySelectorAll('[data-l]').forEach((b) => {
        b.onclick = () => { selectedLeft = b.dataset.l; render(); };
      });
      root.querySelectorAll('[data-r]').forEach((b) => {
        b.onclick = () => {
          if (!selectedLeft) { root.querySelector('#gmPairMsg').textContent = 'Pilih kartu sebelah kiri terlebih dahulu ya!'; return; }
          const expected = pairs.find((p) => p.l === selectedLeft);
          if (expected && expected.r === b.dataset.r) {
            matched.add(selectedLeft);
            selectedLeft = null;
            render();
            if (matched.size === pairs.length) {
              const score = Math.max(1, pairs.length - Math.min(mistakes, pairs.length - 1));
              const f = finishBanner(root, 'pasangkan-jawaban', 'Pasangkan Jawaban', score, pairs.length, ctx.onComplete, ctx.onClose);
              f.querySelector('[data-gm-again]').onclick = () => playPasangkan(root, ctx);
            }
          } else {
            mistakes += 1;
            const msg = root.querySelector('#gmPairMsg');
            msg.style.color = '#b45309';
            msg.textContent = 'Belum pas, coba pasangkan lagi pelan-pelan!';
          }
        };
      });
    }
    render();
  }

  // 3. Susun Kata
  function playSusunKata(root, ctx) {
    const words = shuffle([
      { word: 'BUKU', hint: 'Benda berisi halaman yang kita baca' },
      { word: 'SEKOLAH', hint: 'Tempat kita belajar bersama guru' },
      { word: 'PELANGI', hint: 'Cahaya warna-warni setelah hujan' },
      { word: 'BINTANG', hint: 'Benda langit berkelip di malam hari' },
    ]).slice(0, 3);
    let idx = 0;
    let score = 0;

    function renderWord() {
      if (idx >= words.length) {
        const f = finishBanner(root, 'susun-kata', 'Susun Kata', score, words.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playSusunKata(root, ctx);
        return;
      }
      const cur = words[idx];
      let picked = [];
      const letters = shuffle(cur.word.split('')).map((ch, i) => ({ id: i, ch }));
      function draw() {
        root.innerHTML = `
          <p class="text-xs font-bold uppercase m-0" style="color:var(--em)">Kata ${idx + 1} dari ${words.length}</p>
          <p class="text-sm font-semibold m-0 mt-1 mb-3">Petunjuk: ${esc(cur.hint)}</p>
          <div class="p-3 rounded-xl border text-center text-xl font-extrabold tracking-widest min-h-[52px] mb-3" style="border-color:var(--line);background:var(--surface)">${esc(picked.map((x) => x.ch).join(' ')) || '—'}</div>
          <div class="flex flex-wrap gap-2 mb-3">
            ${letters.map((l) => `<button type="button" class="sch-btn min-w-[46px]" data-ch="${l.id}" ${picked.some((p) => p.id === l.id) ? 'disabled' : ''}>${esc(l.ch)}</button>`).join('')}
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="sch-btn" id="gmWordReset">Ulangi Huruf</button>
            <button type="button" class="sch-btn sch-btn-primary" id="gmWordCheck">Periksa Kata</button>
          </div>
          <p id="gmWordMsg" class="text-sm font-bold mt-2"></p>`;
        root.querySelectorAll('[data-ch]').forEach((b) => {
          b.onclick = () => {
            const found = letters.find((x) => x.id === Number(b.dataset.ch));
            if (found) picked.push(found);
            draw();
          };
        });
        root.querySelector('#gmWordReset').onclick = () => { picked = []; draw(); };
        root.querySelector('#gmWordCheck').onclick = () => {
          const guess = picked.map((p) => p.ch).join('');
          const msg = root.querySelector('#gmWordMsg');
          if (guess === cur.word) {
            score += 1;
            idx += 1;
            renderWord();
          } else {
            msg.style.color = '#b45309';
            msg.textContent = 'Susunannya belum tepat. Yuk coba ulangi hurufnya!';
            picked = [];
          }
        };
      }
      draw();
    }
    renderWord();
  }

  // 4. Pecahan Interaktif
  function playPecahan(root, ctx) {
    const rounds = [
      { num: 2, den: 4 },
      { num: 3, den: 6 },
      { num: 5, den: 8 },
    ];
    let idx = 0;
    let score = 0;
    function renderRound() {
      if (idx >= rounds.length) {
        const f = finishBanner(root, 'pecahan-interaktif', 'Pecahan Interaktif', score, rounds.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playPecahan(root, ctx);
        return;
      }
      const r = rounds[idx];
      const active = new Set();
      function draw() {
        root.innerHTML = `
          <p class="text-sm font-semibold m-0 mb-2">Ronde ${idx + 1}/${rounds.length}: Warnai tepat <strong>${r.num}/${r.den}</strong> bagian kue!</p>
          <div class="grid gap-1.5 my-3" style="grid-template-columns:repeat(${Math.min(r.den, 8)},minmax(0,1fr))">
            ${Array.from({ length: r.den }, (_, i) => `<button type="button" class="min-h-[60px] rounded-xl border-2 font-bold cursor-pointer" data-slice="${i}" aria-pressed="${active.has(i)}" style="border-color:var(--em);background:${active.has(i) ? 'var(--em)' : 'var(--card)'};color:${active.has(i) ? '#fff' : 'var(--ink)'}">${i + 1}</button>`).join('')}
          </div>
          <p class="text-xs m-0 mb-3" style="color:var(--muted)">Bagian terpilih: <strong>${active.size}/${r.den}</strong></p>
          <button type="button" class="sch-btn sch-btn-primary" id="gmFracCheck">Periksa Pecahan</button>
          <p id="gmFracMsg" class="text-sm font-bold mt-2"></p>`;
        root.querySelectorAll('[data-slice]').forEach((b) => {
          b.onclick = () => {
            const k = Number(b.dataset.slice);
            if (active.has(k)) active.delete(k); else active.add(k);
            draw();
          };
        });
        root.querySelector('#gmFracCheck').onclick = () => {
          if (active.size === r.num) {
            score += 1;
            idx += 1;
            renderRound();
          } else {
            const m = root.querySelector('#gmFracMsg');
            m.style.color = '#b45309';
            m.textContent = `Sekarang baru ${active.size}/${r.den}. Coba jadikan tepat ${r.num}/${r.den} ya!`;
          }
        };
      }
      draw();
    }
    renderRound();
  }

  // 5. Tebak Bangun Datar
  function playBangun(root, ctx) {
    const items = shuffle([
      { name: 'Segitiga', clue: 'Memiliki 3 sisi dan 3 sudut' },
      { name: 'Persegi', clue: 'Memiliki 4 sisi sama panjang' },
      { name: 'Lingkaran', clue: 'Tidak memiliki sudut' },
      { name: 'Persegi Panjang', clue: 'Dua pasang sisi berhadapan sama panjang' },
    ]);
    let idx = 0;
    let score = 0;
    function render() {
      if (idx >= items.length) {
        const f = finishBanner(root, 'tebak-bangun', 'Tebak Bangun Datar', score, items.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playBangun(root, ctx);
        return;
      }
      const cur = items[idx];
      const opts = shuffle(['Segitiga', 'Persegi', 'Lingkaran', 'Persegi Panjang']);
      root.innerHTML = `
        <p class="text-xs font-bold uppercase m-0" style="color:var(--em)">Gambar ${idx + 1} dari ${items.length}</p>
        <div class="flex justify-center my-3">${shapeSvg(cur.name)}</div>
        <p class="text-sm text-center m-0 mb-3" style="color:var(--muted)">Ciri: ${esc(cur.clue)}</p>
        <div class="grid sm:grid-cols-2 gap-2">${opts.map((o) => `<button type="button" class="sch-opt justify-center font-bold" data-opt="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <p id="gmShMsg" class="text-sm font-bold mt-2 text-center"></p>`;
      root.querySelectorAll('[data-opt]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.opt === cur.name) { score += 1; idx += 1; render(); }
          else {
            const m = root.querySelector('#gmShMsg');
            m.style.color = '#b45309';
            m.textContent = 'Belum tepat, lihat jumlah sisinya dan coba lagi!';
          }
        };
      });
    }
    render();
  }

  // 6. Kuis Cepat (45 detik)
  function playKuisCepat(root, ctx) {
    const qs = [
      { q: '7 + 8 = …', opts: ['14', '15', '16'], ans: '15' },
      { q: 'Ibu kota Jawa Barat adalah …', opts: ['Bandung', 'Surabaya', 'Medan'], ans: 'Bandung' },
      { q: '9 × 3 = …', opts: ['24', '27', '30'], ans: '27' },
      { q: '1 jam sama dengan … menit.', opts: ['30', '60', '100'], ans: '60' },
      { q: 'Lawan kata "panas" adalah …', opts: ['Hangat', 'Dingin', 'Cepat'], ans: 'Dingin' },
    ];
    let idx = 0;
    let score = 0;
    let secs = 45;
    let done = false;
    const timer = setInterval(() => {
      if (done) { clearInterval(timer); return; }
      secs -= 1;
      const el = root.querySelector('#gmFastTimer');
      if (el) el.textContent = `${secs} dtk`;
      if (secs <= 0) {
        done = true;
        clearInterval(timer);
        const f = finishBanner(root, 'kuis-cepat', 'Kuis Cepat', score, qs.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playKuisCepat(root, ctx);
      }
    }, 1000);

    function render() {
      if (idx >= qs.length) {
        done = true;
        clearInterval(timer);
        const f = finishBanner(root, 'kuis-cepat', 'Kuis Cepat', score, qs.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playKuisCepat(root, ctx);
        return;
      }
      const cur = qs[idx];
      root.innerHTML = `
        <div class="flex items-center justify-between mb-3">
          <span class="text-xs font-bold" style="color:var(--em)">Soal ${idx + 1}/${qs.length}</span>
          <span class="sch-badge" style="background:var(--gold-soft);color:#7a5400" id="gmFastTimer">${secs} dtk</span>
        </div>
        <p class="text-base font-extrabold m-0 mb-3">${esc(cur.q)}</p>
        <div class="grid gap-2">${cur.opts.map((o) => `<button type="button" class="sch-opt font-bold justify-center" data-fast="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
      root.querySelectorAll('[data-fast]').forEach((b) => {
        b.onclick = () => { if (b.dataset.fast === cur.ans) score += 1; idx += 1; render(); };
      });
    }
    render();
  }

  // 7. Lengkapi Kalimat
  function playLengkapi(root, ctx) {
    const items = [
      { s: 'Sebelum makan, sebaiknya kita mencuci … dengan sabun.', opts: ['tangan', 'sepatu', 'buku'], ans: 'tangan' },
      { s: 'Tumbuhan membutuhkan air dan cahaya matahari untuk membuat …', opts: ['suara', 'makanan', 'angin'], ans: 'makanan' },
      { s: 'Jika teman jatuh di halaman, kita segera …', opts: ['menolongnya', 'menertawakannya', 'pergi saja'], ans: 'menolongnya' },
    ];
    let idx = 0;
    let score = 0;
    function render() {
      if (idx >= items.length) {
        const f = finishBanner(root, 'lengkapi-kalimat', 'Lengkapi Kalimat', score, items.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playLengkapi(root, ctx);
        return;
      }
      const cur = items[idx];
      root.innerHTML = `
        <p class="text-xs font-bold uppercase m-0" style="color:var(--em)">Kalimat ${idx + 1}/${items.length}</p>
        <p class="text-base font-bold m-0 my-3">${esc(cur.s)}</p>
        <div class="grid sm:grid-cols-3 gap-2">${shuffle(cur.opts).map((o) => `<button type="button" class="sch-opt justify-center font-bold" data-lk="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <p id="gmLkMsg" class="text-sm font-bold mt-2"></p>`;
      root.querySelectorAll('[data-lk]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.lk === cur.ans) { score += 1; idx += 1; render(); }
          else {
            const m = root.querySelector('#gmLkMsg');
            m.style.color = '#b45309';
            m.textContent = 'Coba baca kalimatnya kembali dan pilih kata yang paling pas!';
          }
        };
      });
    }
    render();
  }

  // 8. Membaca Jam
  function playJam(root, ctx) {
    const items = [
      { h: 8, m: 0, label: '08.00', opts: ['08.00', '12.08', '09.00'] },
      { h: 4, m: 30, label: '04.30', opts: ['04.30', '05.30', '06.20'] },
      { h: 10, m: 0, label: '10.00', opts: ['10.00', '02.00', '12.10'] },
    ];
    let idx = 0;
    let score = 0;
    function render() {
      if (idx >= items.length) {
        const f = finishBanner(root, 'membaca-jam', 'Membaca Jam', score, items.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playJam(root, ctx);
        return;
      }
      const cur = items[idx];
      root.innerHTML = `
        <p class="text-sm font-semibold m-0 text-center">Pukul berapakah yang ditunjukkan jarum jam berikut?</p>
        <div class="flex justify-center my-3">${clockSvg(cur.h, cur.m)}</div>
        <div class="grid sm:grid-cols-3 gap-2">${shuffle(cur.opts).map((o) => `<button type="button" class="sch-opt justify-center font-bold" data-jm="${esc(o)}">Pukul ${esc(o)}</button>`).join('')}</div>
        <p id="gmJmMsg" class="text-sm font-bold mt-2 text-center"></p>`;
      root.querySelectorAll('[data-jm]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.jm === cur.label) { score += 1; idx += 1; render(); }
          else {
            const m = root.querySelector('#gmJmMsg');
            m.style.color = '#b45309';
            m.textContent = 'Perhatikan jarum pendek (jam) dan jarum panjang (menit), yuk coba lagi!';
          }
        };
      });
    }
    render();
  }

  // 9. Urutkan Bilangan (click-to-order — zero drag-only trap!)
  function playUrutkan(root, ctx) {
    const nums = shuffle([12, 4, 27, 9, 18]);
    const sorted = nums.slice().sort((a, b) => a - b);
    let chosen = [];
    function render() {
      root.innerHTML = `
        <p class="text-sm font-semibold m-0 mb-3">Ketuk angka mulai dari yang <strong>TERKECIL</strong> sampai <strong>TERBESAR</strong>!</p>
        <div class="flex flex-wrap gap-2 mb-3">
          ${nums.map((n) => `<button type="button" class="sch-btn min-w-[56px]" data-num="${n}" ${chosen.includes(n) ? 'disabled' : ''}>${n}</button>`).join('')}
        </div>
        <div class="p-3 rounded-xl border text-center font-extrabold mb-3" style="border-color:var(--line);background:var(--surface)">Urutanmu: ${chosen.length ? chosen.join(' → ') : '—'}</div>
        <div class="flex gap-2">
          <button type="button" class="sch-btn" id="gmOrdReset">Reset</button>
          <button type="button" class="sch-btn sch-btn-primary" id="gmOrdCheck" ${chosen.length !== nums.length ? 'disabled' : ''}>Periksa Urutan</button>
        </div>
        <p id="gmOrdMsg" class="text-sm font-bold mt-2"></p>`;
      root.querySelectorAll('[data-num]').forEach((b) => {
        b.onclick = () => { chosen.push(Number(b.dataset.num)); render(); };
      });
      root.querySelector('#gmOrdReset').onclick = () => { chosen = []; render(); };
      root.querySelector('#gmOrdCheck').onclick = () => {
        const ok = chosen.every((v, i) => v === sorted[i]);
        if (ok) {
          const f = finishBanner(root, 'urutkan-bilangan', 'Urutkan Bilangan', nums.length, nums.length, ctx.onComplete, ctx.onClose);
          f.querySelector('[data-gm-again]').onclick = () => playUrutkan(root, ctx);
        } else {
          const m = root.querySelector('#gmOrdMsg');
          m.style.color = '#b45309';
          m.textContent = `Urutannya belum tepat. Mulai dari angka terkecil (${sorted[0]}) ya!`;
          chosen = [];
        }
      };
    }
    render();
  }

  // 10. Tantangan Matematika
  function playTantangan(root, ctx) {
    const qs = Array.from({ length: 5 }, (_, i) => {
      const a = 3 + Math.floor(Math.random() * 12);
      const b = 2 + Math.floor(Math.random() * 9);
      const op = i % 3 === 0 ? '+' : i % 3 === 1 ? '−' : '×';
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      const ans = op === '+' ? a + b : op === '−' ? big - small : a * b;
      const text = op === '−' ? `${big} − ${small}` : `${a} ${op} ${b}`;
      return { text, ans, opts: shuffle([ans, ans + 1, Math.max(0, ans - 2), ans + 3]) };
    });
    let idx = 0;
    let score = 0;
    function render() {
      if (idx >= qs.length) {
        const f = finishBanner(root, 'tantangan-matematika', 'Tantangan Matematika', score, qs.length, ctx.onComplete, ctx.onClose);
        f.querySelector('[data-gm-again]').onclick = () => playTantangan(root, ctx);
        return;
      }
      const cur = qs[idx];
      root.innerHTML = `
        <p class="text-xs font-bold uppercase m-0" style="color:var(--em)">Tantangan ${idx + 1}/${qs.length}</p>
        <p class="text-2xl font-extrabold text-center my-4">${esc(cur.text)} = ?</p>
        <div class="grid grid-cols-2 gap-2">${cur.opts.map((o) => `<button type="button" class="sch-opt justify-center text-lg font-extrabold" data-mt="${o}">${o}</button>`).join('')}</div>`;
      root.querySelectorAll('[data-mt]').forEach((b) => {
        b.onclick = () => { if (Number(b.dataset.mt) === cur.ans) score += 1; idx += 1; render(); };
      });
    }
    render();
  }

  const RUNNERS = {
    'tebak-angka': playTebakAngka,
    'pasangkan-jawaban': playPasangkan,
    'susun-kata': playSusunKata,
    'pecahan-interaktif': playPecahan,
    'tebak-bangun': playBangun,
    'kuis-cepat': playKuisCepat,
    'lengkapi-kalimat': playLengkapi,
    'membaca-jam': playJam,
    'urutkan-bilangan': playUrutkan,
    'tantangan-matematika': playTantangan,
  };

  window.LulusAjaSchoolGames = {
    listIds: () => Object.keys(RUNNERS),
    mount(gameId, container, callbacks = {}) {
      const fn = RUNNERS[gameId];
      if (!fn || !container) return false;
      fn(container, callbacks);
      return true;
    },
  };
})();
