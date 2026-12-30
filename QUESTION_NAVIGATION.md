# LulusAja CAT 3.0 — Answer Controls & Question Navigation Standard

## Option Selection Semantics
- Clicking an option **only selects** that answer (`role="radio"`, `aria-checked="true"`).
- **No instant key reveal**, **no locking**, and **no auto-advance** on click in either Practice or Exam mode.
- Minimum option target height is 48px+ with subtle 150ms transition (`#EFF6FF` + `#1D4ED8` selected highlight, respecting `prefers-reduced-motion`).

## Action Controls
- **`Hapus Jawaban` (Clear Answer):** Clears the selected answer, records the question in `clearedIds`, keeps the `Ragu-ragu` flag untouched, updates answered counts immediately, and shows an accessible undo toast (`Jawaban dihapus.` + `Batalkan`, ~5.5s).
- **`Ragu-ragu` (Flag for Review):** Independent toggle with amber flag SVG indicator. Flagging does not count as answered and can overlap with answered or unanswered states.
- **`Sebelumnya` / `Berikutnya` / `Lewati`:** Predictable single-question navigation with server-synced `currentIndex`.
- **`Periksa Jawaban` (Practice Only):** Explicit reveal triggering `Hebat! Jawabanmu benar.` or `Jawabanmu belum tepat. Yuk, pelajari caranya.`, weighted TKP scoring awareness, and expandable explanation accordions (rendered only when content exists).
- **`Tinjau Jawaban` (Exam Only):** Opens `"Tinjau Jawabanmu"` review screen showing overlapping flag counts, clickable unanswered/flagged numbers, unsynced warning (if applicable), and final submit confirmation (`"Yakin ingin mengumpulkan ujian?"` / `"Setelah dikumpulkan, jawaban tidak dapat diubah kembali."`).

## Numbered Question Palette & Filter Pills
- **Visual States:**
  - Answered: Emerald background with check icon.
  - Current question: Blue outline ring (preserves underlying answered/flagged indicators).
  - Flagged (`Ragu-ragu`): Amber flag corner badge (can coexist with answered or unanswered).
  - Unanswered: Clean neutral surface.
  - Post-evaluation (practice checked/result): Emerald (correct) / Red (incorrect) / Amber (partial weighted).
- **Filter Pills (live counts):** `Semua`, `Belum Dijawab`, `Ragu-ragu`, `Sudah Dijawab`.
- **Grouping:** CPNS sessions automatically group questions into `TWK`, `TIU`, and `TKP` sections inside the palette.

## Responsive Layout
- **Desktop (`>= 1024px`):** Exam mode uses a **72% / 28%** layout with a collapsible sticky right palette panel. Guest practice uses a compact header + sticky right palette panel.
- **Mobile (`< 1024px`):** Sticky bottom bar (`Sebelumnya | Nomor Soal | Lanjut`) respecting `env(safe-area-inset-bottom)` plus an accessible bottom sheet drawer for the numbered question palette.

## Dual Progress Bar
- Separates current **reading position** (`Posisi: Soal X/Y`) from true **completion percentage** (`Terjawab: A/Y (%)`), preventing confusion when jumping around or skipping questions.
