// LulusAja 2.0 — Phase 08.2 Personalized Participant Dashboard (Sections A–H)
// Zero fake production statistics, zero external AI calls.
(function () {
  'use strict';

  const shell = () => window.LulusAjaShell;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => (shell() ? shell().esc(v) : String(v || ''));

  let activeProgram = 'cpns';

  function renderProgramModules(prog) {
    const title = $('progModTitle');
    const shortcut = $('progModShortcut');
    const grid = $('progModGrid');
    if (prog === 'pppk') {
      title.textContent = 'Kompetensi Utama PPPK';
      shortcut.hidden = false;
      shortcut.href = '/pppk';
      shortcut.textContent = 'Buka Ruang Khusus PPPK →';
      const mods = [
        { name: 'Kompetensi Teknis', desc: 'Sesuai formasi Guru, Teknis, dan Kesehatan.', href: '/latihan?program=pppk&category=Kompetensi%20Teknis' },
        { name: 'Manajerial', desc: 'Integritas, kerja sama, dan pengambilan keputusan (skala 1–4).', href: '/latihan?program=pppk&category=Manajerial' },
        { name: 'Sosial Kultural & Wawancara', desc: 'Kepekaan keberagaman dan ketangguhan moral ASN.', href: '/latihan?program=pppk&category=Sosial%20Kultural' },
      ];
      grid.innerHTML = mods.map((m) => `<a href="${esc(m.href)}" class="la-card p-4 no-underline grid gap-1" style="color:var(--ink);box-shadow:none"><strong class="text-sm">${esc(m.name)}</strong><span class="text-xs" style="color:var(--muted)">${esc(m.desc)}</span></a>`).join('');
    } else if (prog === 'school') {
      title.textContent = 'Ruang Belajar Sekolah (SD/MI · SMP/MTs · SMA/MA · SMK)';
      shortcut.hidden = false;
      shortcut.href = '/sekolah';
      shortcut.textContent = 'Buka LulusAja Sekolah →';
      const mods = [
        { name: 'Belajar Hari Ini', desc: 'Ringkasan konsep sesuai tingkat kelas tanpa peringkat publik.', href: '/belajar?program=school' },
        { name: 'Mini-Game Edukatif', desc: '10 permainan belajar ramah anak untuk SD hingga SMA.', href: '/sekolah?tab=games' },
        { name: 'Ulangan & Persiapan TKA', desc: 'Latihan berwaktu dan rapor belajar A4 ramah cetak.', href: '/ujian?program=school' },
      ];
      grid.innerHTML = mods.map((m) => `<a href="${esc(m.href)}" class="la-card p-4 no-underline grid gap-1" style="color:var(--ink);box-shadow:none"><strong class="text-sm">${esc(m.name)}</strong><span class="text-xs" style="color:var(--muted)">${esc(m.desc)}</span></a>`).join('');
    } else {
      title.textContent = 'Fokus SKD CPNS';
      shortcut.hidden = true;
      const mods = [
        { name: 'TWK', desc: 'Nasionalisme, Integritas, Bela Negara, Pilar Negara, Bahasa Indonesia.', href: '/latihan?program=cpns&category=TWK' },
        { name: 'TIU', desc: 'Verbal, Numerik, Figural SVG, dan penalaran logis.', href: '/latihan?program=cpns&category=TIU' },
        { name: 'TKP', desc: 'Pelayanan Publik, Jejaring, Sosial Budaya, TIK, Profesionalisme, Anti-radikalisme.', href: '/latihan?program=cpns&category=TKP' },
      ];
      grid.innerHTML = mods.map((m) => `<a href="${esc(m.href)}" class="la-card p-4 no-underline grid gap-1" style="color:var(--ink);box-shadow:none"><strong class="text-sm">${esc(m.name)}</strong><span class="text-xs" style="color:var(--muted)">${esc(m.desc)}</span></a>`).join('');
    }
  }

  function renderWeeklySvg(series) {
    const wrap = $('weeklyChart');
    if (!Array.isArray(series) || !series.length) {
      wrap.innerHTML = '<div class="text-xs" style="color:var(--muted)">Belum ada aktivitas dalam 7 hari terakhir.</div>';
      return;
    }
    const maxVal = Math.max(1, ...series.map((d) => Number(d.questions) || 0));
    const bars = series
      .map((d, i) => {
        const val = Number(d.questions) || 0;
        const h = Math.round((val / maxVal) * 76);
        const x = i * 54 + 14;
        const y = 92 - h;
        return (
          `<g>` +
          `<rect x="${x}" y="${y}" width="32" height="${Math.max(4, h)}" rx="7" fill="${val > 0 ? '#047857' : '#dbe4ea'}"/>` +
          `<text x="${x + 16}" y="109" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">${esc(d.label)}</text>` +
          `<text x="${x + 16}" y="${Math.max(12, y - 4)}" text-anchor="middle" font-size="10" font-weight="700" fill="#0F2338">${val > 0 ? val : ''}</text>` +
          `</g>`
        );
      })
      .join('');
    wrap.innerHTML = `<svg viewBox="0 0 390 120" class="w-full max-w-md h-auto" role="img" aria-label="Grafik jumlah soal dikerjakan selama 7 hari terakhir">${bars}</svg>`;
  }

  function renderOnboardingFields(prog) {
    const box = $('obProgFields');
    if (!box) return;
    if (prog === 'pppk') {
      box.innerHTML =
        `<label class="grid gap-1 text-xs font-bold">Formasi / Jalur<select id="obTrack" class="la-input"><option value="teknis">PPPK Teknis</option><option value="guru">PPPK Guru</option><option value="kesehatan">PPPK Kesehatan</option></select></label>` +
        `<label class="grid gap-1 text-xs font-bold">Target Soal Harian<input id="obDaily" type="number" min="1" max="100" value="10" class="la-input"></label>`;
    } else if (prog === 'school') {
      box.innerHTML =
        `<label class="grid gap-1 text-xs font-bold">Jenjang<select id="obLevel" class="la-input"><option value="sd">SD/MI</option><option value="smp">SMP/MTs</option><option value="sma">SMA/MA</option><option value="smk">SMK</option></select></label>` +
        `<label class="grid gap-1 text-xs font-bold">Kelas<input id="obGrade" type="number" min="1" max="12" value="5" class="la-input"></label>` +
        `<label class="grid gap-1 text-xs font-bold">Target Soal Harian<input id="obDaily" type="number" min="1" max="50" value="5" class="la-input"></label>`;
    } else {
      box.innerHTML =
        `<label class="grid gap-1 text-xs font-bold">Target Skor SKD (opsional, maks 550)<input id="obTargetScore" type="number" min="100" max="550" value="400" class="la-input"></label>` +
        `<label class="grid gap-1 text-xs font-bold">Target Soal Harian<input id="obDaily" type="number" min="1" max="100" value="10" class="la-input"></label>`;
    }
  }

  function renderDashboard(data) {
    const prog = data.program || activeProgram;
    const g = data.greeting || {};
    const s = data.summary || {};
    const pr = data.progress || {};

    // A. Greeting
    $('dashProgIcon').src = (data.programMeta && data.programMeta.icon) || '/assets/logos/icon-cpns.svg';
    $('dashGreetTitle').textContent = `Halo, ${g.displayName || 'Peserta'}!`;
    const planBadge = $('dashPlanBadge');
    const isOwnerPremTop = Boolean(data.isOwnerPremium || (g.planLabel && g.planLabel.includes('Pemilik')));
    planBadge.textContent = isOwnerPremTop
      ? '★ Premium Pemilik — Aktif'
      : (g.isPremium ? `★ ${g.planLabel || 'Premium'}` : (g.planLabel || 'Gratis'));
    if (g.isPremium) {
      planBadge.style.background = 'linear-gradient(135deg,#fef3c7,#fde68a)';
      planBadge.style.color = '#78350f';
      planBadge.style.border = '1px solid #d4a028';
      planBadge.style.fontWeight = '800';
    } else {
      planBadge.style.background = 'var(--em-soft)';
      planBadge.style.color = 'var(--em)';
      planBadge.style.border = '0';
    }
    const authBanner = $('dashAuthBanner');
    if (authBanner && data.ownerVerificationNeeded && !data.isOwner) {
      authBanner.hidden = false;
      authBanner.style.borderColor = '#d4a028';
      authBanner.style.background = '#fffbeb';
      authBanner.innerHTML =
        `<div class="min-w-0">` +
        `<h2 class="text-sm md:text-base font-extrabold m-0" style="color:#78350f">Akun Pemilik Terdeteksi — Aktifkan Mode Admin &amp; Premium</h2>` +
        `<p class="text-xs md:text-sm m-0 mt-1" style="color:#92400e">Masuk sekali dengan Google (otomatis terverifikasi) atau verifikasi email agar Mode Admin &amp; status <strong>Premium Pemilik — Aktif</strong> langsung aktif di semua halaman.</p>` +
        `</div>` +
        `<div class="flex gap-2 flex-wrap">` +
        `<button type="button" id="dashGoogleOwnerBtn" class="la-btn la-btn-sm la-btn-primary">Masuk Google (Aktifkan)</button>` +
        `<a href="/admin" class="la-btn la-btn-sm">Buka /admin</a>` +
        `</div>`;
      const dgb = $('dashGoogleOwnerBtn');
      if (dgb) {
        dgb.onclick = async () => {
          dgb.disabled = true;
          dgb.textContent = 'Menghubungkan…';
          try {
            if (window.LulusAjaFirebase && window.LulusAjaFirebase.signInWithGoogle) {
              await window.LulusAjaFirebase.signInWithGoogle({ rememberMe: true });
              window.location.reload();
            } else {
              window.location.href = '/admin';
            }
          } catch (_) {
            window.location.href = '/admin';
          }
        };
      }
    }
    if (g.premiumUntil) {
      $('dashExpBadge').hidden = false;
      $('dashExpBadge').textContent = `Aktif s.d. ${new Date(g.premiumUntil).toLocaleDateString('id-ID')}`;
    } else {
      $('dashExpBadge').hidden = true;
    }
    $('dashGreetMeta').textContent = `Program aktif: ${g.programLabel || prog.toUpperCase()}`;
    $('dashGreetMotivation').textContent = g.motivation || '';
    $('dashProgSwitch').value = prog;
    $('dashQuickStart').href = `/latihan?program=${prog}`;
    $('allResultsLink').href = `/hasil?program=${prog}`;

    // A2. Beginner 3-Step Guide sync
    const g1 = $('guideStep1');
    const g2 = $('guideStep2');
    const g3 = $('guideStep3');
    if (g1 && g2 && g3) {
      g1.href = `/belajar?program=${prog}`;
      g2.href = `/latihan?program=${prog}`;
      g3.href = `/ujian?program=${prog}`;
      const doneMat = Number(pr.completedMaterials) || 0;
      const doneSess = Number(s.completedSessions) || 0;
      const doneAns = Number(s.totalQuestionsAnswered) || 0;
      const tag = $('guideProgressTag');
      const s1 = $('guideStep1Status');
      const s2 = $('guideStep2Status');
      const s3 = $('guideStep3Status');
      if (doneMat === 0 && doneAns === 0) {
        if (tag) tag.textContent = 'Langkah 1 disarankan';
        if (s1) s1.textContent = 'Mulai di sini';
        if (s2) s2.textContent = 'Berikutnya';
        if (s3) s3.textContent = 'Evaluasi';
      } else if (doneSess === 0) {
        if (tag) tag.textContent = 'Langkah 2 disarankan';
        if (s1) s1.textContent = doneMat > 0 ? `${doneMat} materi dibuka ✓` : 'Opsional';
        if (s2) s2.textContent = 'Lanjutkan di sini';
        if (s3) s3.textContent = 'Berikutnya';
      } else {
        if (tag) tag.textContent = 'Langkah 3 · Siap simulasi!';
        if (s1) s1.textContent = doneMat > 0 ? `${doneMat} materi dibuka ✓` : 'Review';
        if (s2) s2.textContent = `${doneAns} soal dikerjakan ✓`;
        if (s3) s3.textContent = `${doneSess} sesi selesai · Lanjut`;
      }
    }

    // A3. Premium showcase state (preserve Owner Premium — Aktif)
    const seeSub = $('dashSeeSubLink');
    if (seeSub) seeSub.href = `/akun?tab=langganan&program=${prog}`;
    const topUpBtn = $('dashUpgradeTopBtn');
    const premBtn = $('dashOpenQrisBtn');
    const ownerNote = $('dashPremOwnerNote');
    const premTitle = $('dashPremTitle');
    const premDesc = $('dashPremDesc');
    const ctaBox = $('dashPremCtaBox');
    if (g.isPremium) {
      const isOwnerAdmin = Boolean(data.isOwner || data.isAdmin);
      const isOwnerPrem = Boolean(data.isOwnerPremium || (g.planLabel && g.planLabel.includes('Pemilik')));
      if (topUpBtn) topUpBtn.hidden = true;
      if (ownerNote) {
        ownerNote.hidden = false;
        ownerNote.textContent = isOwnerPrem ? 'Premium Pemilik — Aktif' : (g.planLabel || 'Premium Aktif');
      }
      if (premTitle) premTitle.textContent = isOwnerPrem ? 'Premium Pemilik — Aktif' : 'Akun Premium Kamu Aktif';
      if (premDesc) premDesc.textContent = isOwnerPrem
        ? 'Kamu sedang di Mode Peserta dengan akses Premium penuh otomatis untuk CPNS, PPPK, dan Sekolah — tanpa pembayaran. Pindah ke Mode Admin kapan saja untuk mengelola seluruh pengaturan aplikasi.'
        : 'Seluruh fasilitas simulasi SKD 110 soal, pembahasan lengkap, buku kesalahan, grafik skor, dan rapor PDF A4 sudah terbuka untukmu.';
      if (ctaBox) {
        ctaBox.style.borderColor = '#d4a028';
        ctaBox.style.background = 'linear-gradient(145deg,#fffbeb 0%,#fef3c7 100%)';
        ctaBox.innerHTML =
          `<div class="text-sm font-extrabold" style="color:#78350f">★ ${esc(isOwnerPrem ? 'Premium Pemilik — Aktif' : (g.planLabel || 'Premium Aktif'))}</div>` +
          `<div class="text-xs" style="color:#92400e">${g.premiumUntil ? `Masa aktif s.d. ${new Date(g.premiumUntil).toLocaleDateString('id-ID')}` : 'Akses penuh terverifikasi tanpa batas pembayaran.'}</div>` +
          `<a href="/ujian?program=${esc(prog)}" class="la-btn la-btn-gold w-full">Mulai Simulasi Penuh</a>` +
          `<a href="/hasil?program=${esc(prog)}" class="la-btn w-full">Lihat Hasil &amp; Rapor PDF</a>` +
          (isOwnerAdmin ? `<a href="/admin" class="la-btn la-btn-navy w-full">Buka Mode Admin</a>` : '');
      }
    } else {
      const pp = data.programPricing || {
        label: prog === 'pppk' ? 'PPPK' : (prog === 'school' ? 'Sekolah' : 'CPNS'),
        priceLabel: prog === 'school' ? 'Rp100.000' : 'Rp50.000',
        dailyText: prog === 'school' ? 'Setara sekitar Rp3.333 per hari (30 hari)' : 'Setara sekitar Rp1.667 per hari (30 hari)',
        ctaLabel: prog === 'pppk' ? 'Aktifkan Premium PPPK' : (prog === 'school' ? 'Aktifkan Premium Sekolah' : 'Aktifkan Premium CPNS'),
      };
      const freeInfo = data.freeAllowance || { used: 0, limit: 10, remaining: 10 };
      if (premDesc) {
        premDesc.textContent = `Paket Gratis mencakup maksimal ${freeInfo.limit} soal unik lintas seluruh program (${freeInfo.used}/${freeInfo.limit} terpakai). Aktifkan ${pp.label} Premium (${pp.priceLabel}/bulan) untuk membuka seluruh latihan, rotasi soal otomatis, latihan adaptif, dan rapor PDF tanpa debit otomatis.`;
      }
      const pTag = $('dashPremTag');
      const pPrice = $('dashPremPrice');
      const pDaily = $('dashPremDaily');
      if (pTag) pTag.textContent = `AKSES LENGKAP · ${pp.label.toUpperCase()}`;
      if (pPrice) pPrice.textContent = pp.priceLabel;
      if (pDaily) pDaily.textContent = `${pp.dailyText} · Perpanjangan manual`;
      if (topUpBtn) {
        topUpBtn.hidden = false;
        topUpBtn.onclick = () => window.LulusAjaQRIS && window.LulusAjaQRIS.open({ program: prog });
      }
      if (premBtn) {
        premBtn.textContent = pp.ctaLabel;
        premBtn.onclick = () => window.LulusAjaQRIS && window.LulusAjaQRIS.open({ program: prog });
      }
    }

    // A1. Active Unfinished Exams (highest priority — CAT 01 & CAT 05)
    const activeExBox = $('secActiveExams');
    const activeExams = Array.isArray(data.activeExams) ? data.activeExams : [];
    if (activeExBox) {
      if (activeExams.length > 0) {
        activeExBox.hidden = false;
        const fmtSec = (sec) => {
          const s = Math.max(0, Math.round(Number(sec) || 0));
          const p = (n) => String(n).padStart(2, '0');
          return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
        };
        activeExBox.innerHTML =
          `<div style="display:grid;gap:8px;width:100%">` +
          `<div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--cat-amber)">Ujian masih berlangsung (${activeExams.length})</div>` +
          activeExams.map((ex) =>
            `<div class="flex flex-wrap items-center justify-between gap-2">` +
            `<div><strong class="text-sm">${esc(ex.title)}</strong>` +
            `<div class="text-xs" style="color:var(--cat-muted)">${ex.answeredCount}/${ex.totalQuestions} terjawab${ex.remainingSec !== null ? ` · Sisa waktu <strong style="font-variant-numeric:tabular-nums">${fmtSec(ex.remainingSec)}</strong>` : ''}</div></div>` +
            `<a href="${esc(ex.href)}" class="cat-btn cat-btn-sm cat-btn-primary">Kembali ke Ujian</a></div>`
          ).join('') +
          `</div>`;
      } else {
        activeExBox.hidden = true;
      }
    }

    // B0. Active Unfinished Practice Sessions (CAT 01 & CAT 05)
    const activePrBox = $('secActivePractices');
    const activePractices = Array.isArray(data.activePractices) ? data.activePractices : [];
    if (activePrBox) {
      if (activePractices.length > 0) {
        activePrBox.hidden = false;
        activePrBox.innerHTML =
          `<div class="text-xs font-extrabold uppercase tracking-wider" style="color:var(--cat-accent)">Lanjutkan sesi sebelumnya?</div>` +
          activePractices.slice(0, 2).map((prItem) =>
            `<div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border" style="border-color:var(--line)">` +
            `<div class="min-w-0"><div class="text-sm font-extrabold">${esc(prItem.title)}</div>` +
            `<div class="text-xs" style="color:var(--muted)">Soal ${(prItem.currentIndex || 0) + 1}/${prItem.totalQuestions} · ${prItem.answeredCount} terjawab</div></div>` +
            `<div class="flex flex-wrap gap-2">` +
            `<a href="${esc(prItem.href)}" class="cat-btn cat-btn-sm cat-btn-primary">Lanjutkan Latihan</a>` +
            `<button type="button" class="cat-btn cat-btn-sm" data-dash-abandon="${esc(prItem.id)}">Mulai Ulang</button>` +
            `</div></div>`
          ).join('');
        activePrBox.querySelectorAll('[data-dash-abandon]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const dlg = $('dashAbandonDlg');
            const targetId = btn.dataset.dashAbandon;
            if (!dlg || !targetId) return;
            const ok = $('dashAbandonConfirm');
            const cancel = $('dashAbandonCancel');
            const nOk = ok.cloneNode(true);
            const nCancel = cancel.cloneNode(true);
            ok.replaceWith(nOk);
            cancel.replaceWith(nCancel);
            nCancel.addEventListener('click', () => dlg.close());
            nOk.addEventListener('click', async () => {
              dlg.close();
              try {
                await shell().apiFetch(`/api/workspace/sessions/${encodeURIComponent(targetId)}/abandon`, { method: 'POST', body: '{}' });
                loadDashboard();
              } catch (_) {}
            });
            dlg.showModal();
          });
        });
      } else {
        activePrBox.hidden = true;
      }
    }

    // B. Continue Learning
    if (data.continueLearning) {
      const c = data.continueLearning;
      $('contTitle').textContent = c.title;
      $('contMeta').textContent = `${c.category} · ${c.progressLabel}`;
      $('contBarWrap').hidden = false;
      $('contBar').style.width = `${Math.min(100, c.progressPct || 0)}%`;
      $('contCta').href = c.href;
      $('contCta').textContent = c.ctaLabel || 'Lanjutkan';
    } else {
      $('contTitle').textContent = 'Belum ada aktivitas yang tertunda';
      $('contMeta').textContent = `Mulai pelajari materi atau kerjakan latihan ${data.programMeta.label} pertamamu.`;
      $('contBarWrap').hidden = true;
      $('contCta').href = `/belajar?program=${prog}`;
      $('contCta').textContent = 'Mulai Belajar';
    }

    renderProgramModules(prog);

    // C. Performance Summary (real numbers, never counting individual answers as sessions)
    $('kpiAnswered').textContent = String(s.totalQuestionsAnswered || 0);
    $('kpiSessions').textContent = String(s.completedSessions || 0);
    $('kpiLatest').textContent = s.latestScore ? s.latestScore.label : '—';
    $('kpiLatestSub').textContent = s.latestScore ? `${s.latestScore.pct}%` : 'Belum ada sesi';
    $('kpiBest').textContent = s.bestScore ? s.bestScore.label : '—';
    $('kpiBestSub').textContent = s.bestScore ? `${s.bestScore.pct}% tertinggi` : 'Skala sebanding';
    $('kpiAccuracy').textContent = s.avgAccuracy !== null && s.avgAccuracy !== undefined ? `${s.avgAccuracy}%` : '—';
    $('kpiStreak').textContent = `${s.streakDays || 0} hari`;
    const wg = s.weeklyGoal || { completed: 0, target: 3 };
    $('kpiWeekly').textContent = `${wg.completed} / ${wg.target}`;
    $('kpiWeeklyBar').style.width = `${Math.min(100, Math.round((wg.completed / Math.max(1, wg.target)) * 100))}%`;
    $('kpiTime').textContent = s.totalStudyLabel || '—';

    // D. Quick Access
    const icons = shell() ? shell().ICONS : {};
    $('quickAccessGrid').innerHTML = (data.quickAccess || [])
      .map(
        (qa) =>
          `<a href="${esc(qa.href)}" class="la-card p-3.5 no-underline flex flex-col items-start gap-2" style="color:var(--ink)">` +
          `<span class="w-8 h-8 rounded-lg flex items-center justify-center" style="background:var(--em-soft);color:var(--em)">${(icons[qa.icon] || '').replace('<svg ', '<svg width="17" height="17" ')}</span>` +
          `<span class="text-xs font-extrabold">${esc(qa.label)}</span></a>`
      )
      .join('');

    // E. Learning Progress
    $('matProgressBadge').textContent = `${pr.completedMaterials || 0} / ${pr.totalMaterials || 0} materi`;
    renderWeeklySvg(pr.weeklySeries || []);
    $('strengthList').innerHTML = pr.strengths && pr.strengths.length ? pr.strengths.map((x) => `• ${esc(x)}`).join('<br>') : 'Belum cukup data untuk menentukan kekuatan.';
    $('weaknessList').innerHTML = pr.weaknesses && pr.weaknesses.length ? pr.weaknesses.map((x) => `• ${esc(x)}`).join('<br>') : 'Belum ada topik lemah yang terdeteksi.';
    const cats = pr.categoryBreakdown || [];
    $('categoryBars').innerHTML = cats.length
      ? cats
          .map(
            (c) =>
              `<div class="grid gap-1"><div class="flex justify-between font-bold"><span>${esc(c.category)}</span><span>${c.accuracy}%</span></div>` +
              `<div class="h-2 rounded-full overflow-hidden" style="background:var(--line)"><div class="h-full rounded-full" style="width:${c.accuracy}%;background:${c.accuracy >= 75 ? '#047857' : c.accuracy >= 55 ? '#d97706' : '#dc2626'}"></div></div></div>`
          )
          .join('')
      : '<p class="m-0">Mulai satu sesi latihan untuk melihat penguasaan per subjek.</p>';

    // F. Deterministic Recommendations
    $('recList').innerHTML = (data.recommendations || [])
      .map(
        (r) =>
          `<div class="p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-2" style="background:rgba(255,255,255,.08)">` +
          `<div class="min-w-0 flex-1"><div class="text-sm font-bold">${esc(r.title)}</div><div class="text-xs opacity-80">${esc(r.reason)}</div></div>` +
          `<a href="${esc(r.href)}" class="la-btn la-btn-sm la-btn-lime">${esc(r.ctaLabel)}</a></div>`
      )
      .join('');

    // G. Upcoming
    $('upcomingList').innerHTML = (data.upcoming || [])
      .map(
        (u) =>
          `<a href="${esc(u.href)}" class="p-3.5 rounded-xl border flex items-center justify-between gap-2 no-underline" style="border-color:var(--line);color:var(--ink)">` +
          `<div class="min-w-0"><div class="text-sm font-bold">${esc(u.title)}</div><div class="text-xs" style="color:var(--muted)">${esc(u.when)}</div></div>` +
          `<span class="text-xs font-bold shrink-0" style="color:var(--em)">Buka →</span></a>`
      )
      .join('');

    // H. Recent Results
    const rec = data.recentResults || [];
    $('recentResultsWrap').innerHTML = rec.length
      ? rec
          .map(
            (r) =>
              `<div class="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3" style="border-color:var(--line)">` +
              `<div class="min-w-0"><div class="text-sm font-extrabold">${esc(r.title)}</div>` +
              `<div class="text-xs" style="color:var(--muted)">${esc(r.dayKey || '')} · Skor ${r.totalScore}/${r.maxPossible} (${r.percentage}%) · ${esc(r.durationLabel || '—')}</div></div>` +
              `<div class="flex gap-1.5 flex-wrap">` +
              `<a href="${esc(r.detailHref)}" class="la-btn la-btn-sm">Lihat Detail</a>` +
              `<a href="${esc(r.pdfHref)}" target="_blank" rel="noopener" class="la-btn la-btn-sm">PDF</a>` +
              `</div></div>`
          )
          .join('')
      : '<div class="text-sm py-3" style="color:var(--muted)">Belum ada riwayat sesi selesai. <a href="/latihan?program=' + esc(prog) + '" class="font-bold" style="color:var(--em)">Mulai latihan pertamamu →</a></div>';

    // Plan & Badges
    const plan = pr.studyPlan7Days || [];
    $('dashPlanGrid').innerHTML = plan.length
      ? plan
          .map(
            (p) =>
              `<div class="p-3 rounded-xl border" style="border-color:var(--line)"><div class="text-[11px] font-extrabold" style="color:var(--em)">${esc(p.day)} · ${esc(p.focus)}</div><p class="text-xs m-0 mt-1" style="color:var(--muted)">${esc(p.task)}</p></div>`
          )
          .join('')
      : '<p class="text-xs m-0" style="color:var(--muted)">Rencana 7 hari akan aktif setelah kamu menyelesaikan sesi latihan pertama.</p>';

    const badges = [];
    if (s.completedSessions >= 1) badges.push('Langkah Pertama');
    if (s.streakDays >= 3) badges.push('Konsisten 3 Hari');
    if (s.totalQuestionsAnswered >= 20) badges.push('Pejuang 20 Soal');
    if (s.avgAccuracy !== null && s.avgAccuracy >= 80) badges.push('Akurasi Tinggi');
    $('dashBadges').innerHTML = badges.length
      ? badges.map((b) => `<span class="la-tag" style="background:var(--em-soft);color:var(--em)">★ ${esc(b)}</span>`).join('')
      : 'Selesaikan latihan pertamamu untuk membuka lencana pencapaian.';

    if (shell()) shell().setNotifications(data.notifications || []);

    // Trigger onboarding only for authenticated users who haven't completed it
    const fbUser = window.LulusAjaFirebase && window.LulusAjaFirebase.getCurrentUser ? window.LulusAjaFirebase.getCurrentUser() : null;
    if (fbUser && data.onboardingNeeded) {
      const dlg = $('laOnboardDlg');
      $('obProgram').value = prog;
      renderOnboardingFields(prog);
      if (dlg && !dlg.open) dlg.showModal();
    }
  }

  const BP_CATS = {
    cpns: ['TWK', 'TIU', 'TKP'],
    pppk: ['Kompetensi Teknis', 'Manajerial', 'Sosial Kultural', 'Wawancara'],
    school: ['Matematika', 'Bahasa Indonesia', 'IPAS', 'Bahasa Inggris'],
  };

  async function loadBankProgress() {
    const progSel = $('bpFilterProg');
    const catSel = $('bpFilterCat');
    const topicIn = $('bpFilterTopic');
    const diffSel = $('bpFilterDiff');
    const grid = $('bpStatsGrid');
    const sumLine = $('bpSummaryLine');
    const hint = $('bpAdaptiveHint');
    if (!progSel || !grid) return;

    const p = progSel.value || activeProgram;
    const cat = (catSel && catSel.value) || '';
    const topic = (topicIn && topicIn.value.trim()) || '';
    const diff = (diffSel && diffSel.value) || '';
    const qs = new URLSearchParams({ program: p });
    if (cat) qs.set('category', cat);
    if (topic) qs.set('topic', topic);
    if (diff) qs.set('difficulty', diff);

    const newBtn = $('bpStartNewBtn');
    const revBtn = $('bpStartReviewBtn');
    if (newBtn) newBtn.href = `/latihan?program=${encodeURIComponent(p)}&mode=soal_baru${cat ? '&category=' + encodeURIComponent(cat) : ''}`;
    if (revBtn) revBtn.href = `/latihan?program=${encodeURIComponent(p)}&mode=ulasan_terjadwal`;

    try {
      const res = await shell().apiFetch(`/api/workspace/bank-progress?${qs.toString()}`);
      if (!res || !res.ok) return;
      const available = Number(res.totalAvailable) || 0;
      const seen = Number(res.attemptedCount != null ? res.attemptedCount : res.seenCount) || 0;
      const unseen = Number(res.unseenCount) || 0;
      const mastered = Number(res.masteredCount) || 0;
      const dueReview = Number(res.reviewDueCount) || 0;
      const pct = Number(res.progressPct) || 0;
      if (sumLine) {
        sumLine.textContent = `${seen}/${available} soal dikerjakan (${pct}%) · ${unseen} belum pernah · ${dueReview} perlu ulasan`;
      }
      const cards = [
        { label: 'Total Tersedia', val: available, color: 'var(--ink)' },
        { label: 'Belum Dikerjakan', val: unseen, color: '#2563EB' },
        { label: 'Sudah Pernah', val: seen, color: 'var(--navy)' },
        { label: 'Dikuasai', val: mastered, color: 'var(--em)' },
        { label: 'Perlu Ulasan', val: dueReview, color: '#b45309' },
      ];
      grid.innerHTML = cards
        .map(
          (c) =>
            `<div class="p-3 rounded-xl border" style="border-color:var(--line);background:var(--bg)">` +
            `<div class="text-xl font-extrabold" style="color:${c.color};font-variant-numeric:tabular-nums">${c.val}</div>` +
            `<div class="text-[11px] font-semibold mt-0.5" style="color:var(--muted)">${esc(c.label)}</div></div>`
        )
        .join('');
      if (hint) {
        if (res.adaptive && res.adaptive.label) {
          hint.textContent = `Level adaptif saat ini: ${res.adaptive.label} (${res.adaptive.sampleSize || 0} soal non-bobot). Interval ulasan: H+1, H+3, H+7, H+14, H+30.`;
        } else {
          hint.textContent = 'Interval ulasan terjadwal: H+1, H+3, H+7, H+14, dan H+30.';
        }
      }
    } catch (_) {
      if (sumLine) sumLine.textContent = 'Progres bank soal akan muncul setelah terhubung.';
    }
  }

  function syncBpCategories(prog) {
    const catSel = $('bpFilterCat');
    if (!catSel) return;
    const prev = catSel.value;
    const list = BP_CATS[prog] || [];
    catSel.innerHTML = '<option value="">Semua Kategori</option>' + list.map((c) => `<option value="${esc(c)}"${c === prev ? ' selected' : ''}>${esc(c)}</option>`).join('');
  }

  async function loadDashboard() {
    const sh = shell();
    await sh.mount({ activeRoute: 'dashboard', program: activeProgram, title: 'Dashboard' });
    const fbUser = window.LulusAjaFirebase && window.LulusAjaFirebase.getCurrentUser ? window.LulusAjaFirebase.getCurrentUser() : null;
    $('dashAuthBanner').hidden = Boolean(fbUser);
    $('dashLoginBtn').href = `/?auth=login&program=${activeProgram}`;
    $('dashRegisterBtn').href = `/?auth=register&program=${activeProgram}`;

    try {
      const data = await sh.apiFetch(`/api/workspace/dashboard?program=${encodeURIComponent(activeProgram)}`);
      renderDashboard(data);
      const bpProg = $('bpFilterProg');
      if (bpProg) {
        bpProg.value = activeProgram;
        syncBpCategories(activeProgram);
      }
      loadBankProgress();
    } catch (err) {
      $('contTitle').textContent = 'Gagal memuat ringkasan';
      $('contMeta').textContent = err.message;
    }
  }

  async function init() {
    const fb = window.LulusAjaFirebase;
    if (fb && fb.ready) { try { await fb.ready; } catch (_) {} }
    activeProgram = shell().getActiveProgram();

    $('dashProgSwitch').addEventListener('change', (ev) => {
      activeProgram = shell().setActiveProgram(ev.target.value);
      loadDashboard();
    });
    window.addEventListener('popstate', () => {
      activeProgram = shell().getActiveProgram();
      loadDashboard();
    });

    $('obProgram')?.addEventListener('change', (ev) => renderOnboardingFields(ev.target.value));
    $('obSkip')?.addEventListener('click', () => $('laOnboardDlg').close());
    $('laOnboardForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const prog = $('obProgram').value;
      const body = { activeProgram: prog, onboardingCompleted: true };
      const daily = Number($('obDaily')?.value) || 10;
      if (prog === 'pppk') body.pppk = { track: $('obTrack')?.value || 'teknis', dailyGoal: daily };
      else if (prog === 'school') body.school = { level: $('obLevel')?.value || 'sd', grade: Number($('obGrade')?.value) || 5, dailyGoal: daily };
      else body.cpns = { targetScore: Number($('obTargetScore')?.value) || 400, dailyGoal: daily };
      try {
        await shell().apiFetch('/api/workspace/onboarding', { method: 'POST', body: JSON.stringify(body) });
        $('laOnboardDlg').close();
        activeProgram = shell().setActiveProgram(prog);
        loadDashboard();
      } catch (_) {
        $('laOnboardDlg').close();
      }
    });

    $('bpFilterProg')?.addEventListener('change', (ev) => {
      syncBpCategories(ev.target.value);
      loadBankProgress();
    });
    $('bpFilterCat')?.addEventListener('change', () => loadBankProgress());
    $('bpFilterDiff')?.addEventListener('change', () => loadBankProgress());
    let bpTimer = null;
    $('bpFilterTopic')?.addEventListener('input', () => {
      clearTimeout(bpTimer);
      bpTimer = setTimeout(loadBankProgress, 240);
    });

    loadDashboard();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
