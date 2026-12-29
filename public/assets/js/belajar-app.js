// LulusAja 2.0 — Phase 08.3 Learning Center (Pusat Belajar)
(function () {
  'use strict';
  const sh = () => window.LulusAjaShell;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => sh().esc(v);

  const TABS = [
    { id: 'all', label: 'Semua Materi' },
    { id: 'dasar', label: 'Materi Dasar' },
    { id: 'lanjutan', label: 'Materi Lanjutan' },
    { id: 'rangkuman', label: 'Rangkuman' },
    { id: 'rumus', label: 'Rumus Cepat' },
    { id: 'tips', label: 'Tips dan Strategi' },
    { id: 'flashcards', label: 'Kartu Hafalan' },
    { id: 'saved', label: 'Materi Tersimpan' },
    { id: 'history', label: 'Riwayat Belajar' },
    { id: 'notes', label: 'Catatan Saya' },
  ];

  const state = { program: 'cpns', type: 'all', category: '', search: '', items: [], activeId: null, cardIdx: 0, flipped: false };

  function showAlert(msg, isErr) {
    const el = $('belAlert');
    el.hidden = false;
    el.textContent = msg;
    el.style.borderColor = isErr ? '#dc2626' : '#047857';
    el.style.color = isErr ? '#991b1b' : '#065f46';
    setTimeout(() => { el.hidden = true; }, 3500);
  }

  function renderTabs() {
    $('belTabs').innerHTML = TABS.map(
      (t) => `<button type="button" role="tab" aria-selected="${state.type === t.id}" data-tab="${t.id}" class="la-btn la-btn-sm shrink-0 ${state.type === t.id ? 'la-btn-navy' : ''}">${esc(t.label)}</button>`
    ).join('');
    $('belTabs').querySelectorAll('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        state.type = b.dataset.tab;
        state.activeId = null;
        renderTabs();
        loadMaterials();
      })
    );
  }

  function renderReader(item) {
    const box = $('belReader');
    if (!item) { box.hidden = true; return; }
    box.hidden = false;
    const cards = Array.isArray(item.flashcards) ? item.flashcards : [];
    const curCard = cards[state.cardIdx % Math.max(1, cards.length)] || null;
    box.innerHTML =
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div class="flex items-center gap-2"><span class="la-tag" style="background:var(--em-soft);color:var(--em)">${esc(item.category)}</span><span class="text-xs font-semibold" style="color:var(--muted)">${esc(item.topic)} · ~${Number(item.estimatedMin) || 6} mnt</span></div>` +
      `<button type="button" id="rdClose" class="la-btn la-btn-sm">Tutup</button></div>` +
      `<h2 class="text-xl font-extrabold m-0">${esc(item.title)}</h2>` +
      `<p class="text-sm leading-relaxed m-0">${esc(item.body)}</p>` +
      (item.formula ? `<div class="p-4 rounded-xl text-sm font-bold" style="background:var(--em-soft);color:#065f46">Rumus / Inti: ${esc(item.formula)}</div>` : '') +
      (item.tips ? `<div class="p-4 rounded-xl text-xs md:text-sm border" style="border-color:var(--gold);background:#fffdf5;color:#7a5400"><strong>Tips Strategi:</strong> ${esc(item.tips)}</div>` : '') +
      (curCard
        ? `<div class="grid gap-2 pt-2 border-t" style="border-color:var(--line)">` +
          `<div class="flex items-center justify-between"><strong class="text-sm">Kartu Hafalan (${state.cardIdx + 1}/${cards.length})</strong><span class="text-xs" style="color:var(--muted)">Ketuk kartu untuk membalik</span></div>` +
          `<button type="button" id="rdFlipCard" class="p-5 rounded-2xl text-left border cursor-pointer" style="border-color:var(--line);background:${state.flipped ? 'var(--navy)' : 'var(--bg)'};color:${state.flipped ? '#fff' : 'var(--ink)'}">` +
          `<div class="text-[11px] font-bold uppercase opacity-75 mb-1">${state.flipped ? 'Jawaban' : 'Pertanyaan'}</div>` +
          `<div class="text-sm md:text-base font-bold">${esc(state.flipped ? curCard.back : curCard.front)}</div></button>` +
          (cards.length > 1 ? `<button type="button" id="rdNextCard" class="la-btn la-btn-sm w-fit">Kartu Berikutnya →</button>` : '') +
          `</div>`
        : '') +
      `<div class="grid gap-2 pt-2 border-t" style="border-color:var(--line)">` +
      `<label class="text-xs font-bold" for="rdNote">Catatan Pribadi</label>` +
      `<textarea id="rdNote" class="la-input min-h-[76px]" placeholder="Tulis rangkuman versimu sendiri…">${esc(item.note || '')}</textarea>` +
      `<div class="flex flex-wrap gap-2 justify-between">` +
      `<div class="flex flex-wrap gap-2">` +
      `<button type="button" id="rdSaveNote" class="la-btn la-btn-sm">Simpan Catatan</button>` +
      `<button type="button" id="rdBookmark" class="la-btn la-btn-sm">${item.bookmarked ? '★ Tersimpan' : '☆ Simpan Materi'}</button>` +
      `<button type="button" id="rdComplete" class="la-btn la-btn-sm la-btn-primary">${item.completed ? '✓ Sudah Selesai' : 'Tandai Selesai'}</button>` +
      `</div>` +
      `<a href="/latihan?program=${encodeURIComponent(state.program)}&category=${encodeURIComponent(item.category)}" class="la-btn la-btn-sm la-btn-lime">Mulai Latihan Terkait →</a>` +
      `</div></div>`;

    $('rdClose').onclick = () => { state.activeId = null; box.hidden = true; };
    $('rdFlipCard')?.addEventListener('click', () => { state.flipped = !state.flipped; renderReader(item); });
    $('rdNextCard')?.addEventListener('click', () => { state.cardIdx = (state.cardIdx + 1) % cards.length; state.flipped = false; renderReader(item); });
    $('rdSaveNote').onclick = async () => {
      try {
        await sh().apiFetch('/api/workspace/notes', {
          method: 'POST',
          body: JSON.stringify({ program: state.program, kind: 'material', itemId: item.id, title: item.title, text: $('rdNote').value }),
        });
        item.note = $('rdNote').value;
        showAlert('Catatan pribadi tersimpan.');
      } catch (e) { showAlert(e.message, true); }
    };
    $('rdBookmark').onclick = async () => {
      try {
        const res = await sh().apiFetch('/api/workspace/bookmarks', {
          method: 'POST',
          body: JSON.stringify({ program: state.program, kind: 'material', itemId: item.id, title: item.title, category: item.category }),
        });
        item.bookmarked = res.bookmarked;
        showAlert(res.bookmarked ? 'Materi ditambahkan ke tersimpan.' : 'Materi dihapus dari tersimpan.');
        renderReader(item);
        renderList();
      } catch (e) { showAlert(e.message, true); }
    };
    $('rdComplete').onclick = async () => {
      try {
        await sh().apiFetch('/api/workspace/materials/progress', {
          method: 'POST',
          body: JSON.stringify({ program: state.program, materialId: item.id, progressPct: 100, completed: true }),
        });
        item.completed = true;
        item.progressPct = 100;
        showAlert('Materi ditandai selesai!');
        renderReader(item);
        loadMaterials();
      } catch (e) { showAlert(e.message, true); }
    };
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderList() {
    const wrap = $('belList');
    if (!state.items.length) {
      wrap.innerHTML = `<div class="la-card p-6 md:col-span-2 text-center text-sm" style="color:var(--muted)">Belum ada materi pada filter ini.</div>`;
      return;
    }
    wrap.innerHTML = state.items
      .map(
        (m) =>
          `<article class="la-card p-4 flex flex-col justify-between gap-3">` +
          `<div class="grid gap-1.5">` +
          `<div class="flex items-center justify-between gap-2"><span class="la-tag" style="background:var(--em-soft);color:var(--em)">${esc(m.category)}</span>` +
          `<span class="text-[11px] font-bold" style="color:var(--muted)">${m.completed ? '✓ Selesai' : `${m.progressPct || 0}% dibaca`}</span></div>` +
          `<h3 class="text-base font-extrabold m-0 leading-snug">${esc(m.title)}</h3>` +
          `<p class="text-xs m-0 leading-relaxed" style="color:var(--muted)">${esc(m.summary)}</p></div>` +
          `<div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style="border-color:var(--line)">` +
          `<span class="text-[11px]" style="color:var(--muted)">~${Number(m.estimatedMin) || 6} mnt · ${esc(m.topic)}</span>` +
          `<button type="button" class="la-btn la-btn-sm la-btn-primary" data-open-mat="${esc(m.id)}">Baca Materi</button></div></article>`
      )
      .join('');
    wrap.querySelectorAll('[data-open-mat]').forEach((b) =>
      b.addEventListener('click', async () => {
        const item = state.items.find((x) => x.id === b.dataset.openMat);
        if (!item) return;
        state.activeId = item.id;
        state.cardIdx = 0;
        state.flipped = false;
        renderReader(item);
        try {
          await sh().apiFetch('/api/workspace/materials/progress', {
            method: 'POST',
            body: JSON.stringify({ program: state.program, materialId: item.id, progressPct: Math.max(25, item.progressPct || 0) }),
          });
        } catch (_) {}
      })
    );
  }

  async function loadMaterials() {
    const qs = new URLSearchParams({ program: state.program, type: state.type, category: state.category, search: state.search });
    try {
      const data = await sh().apiFetch(`/api/workspace/materials?${qs.toString()}`);
      state.items = data.items || [];
      const sum = data.summary || {};
      $('belStatsBadge').textContent = `${sum.completedCount || 0} / ${sum.totalMaterials || 0} selesai`;
      const sel = $('belCategory');
      const curCat = state.category;
      sel.innerHTML = '<option value="">Semua Kategori</option>' + (data.categories || []).map((c) => `<option value="${esc(c)}"${c === curCat ? ' selected' : ''}>${esc(c)}</option>`).join('');
      renderList();
      if (state.activeId) {
        const found = state.items.find((x) => x.id === state.activeId);
        if (found) renderReader(found);
      }
    } catch (e) {
      $('belList').innerHTML = `<div class="la-card p-6 text-sm" style="color:#991b1b">${esc(e.message)}</div>`;
    }
  }

  async function init() {
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) { try { await fb.ready; } catch (_) {} }
    state.program = sh().getActiveProgram();
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('material')) state.activeId = sp.get('material');
    await sh().mount({ activeRoute: 'belajar', program: state.program, title: 'Materi Belajar' });
    $('belProgSwitch').value = state.program;
    $('belProgSwitch').addEventListener('change', (e) => {
      state.program = sh().setActiveProgram(e.target.value);
      state.category = '';
      state.activeId = null;
      sh().mount({ activeRoute: 'belajar', program: state.program, title: 'Materi Belajar' });
      loadMaterials();
    });
    $('belCategory').addEventListener('change', (e) => { state.category = e.target.value; loadMaterials(); });
    let searchTimer;
    $('belSearch').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { state.search = e.target.value; loadMaterials(); }, 220);
    });
    renderTabs();
    loadMaterials();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
