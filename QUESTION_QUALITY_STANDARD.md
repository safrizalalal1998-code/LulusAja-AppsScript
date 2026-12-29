# Standar Kualitas & Arsitektur Bank Soal LulusAja (`QUESTION_QUALITY_STANDARD.md`)

**Versi:** 1.0 (Phase 09.2)  
**Modul Implementasi:** `lib/question-architecture.js`, `lib/question-selection.js`, `scripts/validate-questions.js`

## 1. Alur Status Tinjauan Akademik

```text
DRAFT -> TECHNICALLY_VALIDATED -> NEEDS_ACADEMIC_REVIEW -> APPROVED -> PUBLISHED -> ARCHIVED
```

- **Aturan Wajib:** Tidak ada soal baru atau hasil impor massal yang boleh otomatis berubah menjadi `APPROVED` atau `PUBLISHED` tanpa peninjau akademik berwenang (`canTransitionAcademicStatus` menolak transisi otomatis).
- **Pemetaan Status Warisan:**
  - `draft` -> `DRAFT`
  - `in_review` / `awaiting_review` / `awaiting_clinical_review` -> `NEEDS_ACADEMIC_REVIEW`
  - `published` -> `PUBLISHED`
  - `archived` -> `ARCHIVED`
- **Gerbang Peserta:** `isApprovedAndPublished(q)` mewajibkan status warisan `published` **dan** status akademik `PUBLISHED`.

## 2. Tipe Soal yang Didukung (`SUPPORTED_QUESTION_TYPES`)

1. `single_choice`
2. `multiple_response`
3. `true_false`
4. `numeric_input`
5. `reading_comprehension`
6. `logical_reasoning`
7. `mathematical_reasoning`
8. `situational_judgment`
9. `figure_sequence`
10. `pattern_recognition`
11. `table_chart`
12. `matching`

## 3. Validasi Wajib & Standar Penulisan Pembahasan (A–H)

| Pemeriksaan | Ketentuan Teknis |
|---|---|
| ID Soal | Unik, pola `^[A-Za-z0-9_-]{2,64}$` |
| Opsi Jawaban | 4–5 opsi, **tanpa duplikat** (mempertahankan simbol `<, >, =, ≤, ≥`, desimal, dan tanda hubung) |
| Bobot TWK / TIU | Tepat satu opsi bernilai `5`, seluruh opsi lain `0` |
| Bobot TKP | Permutasi unik `[1, 2, 3, 4, 5]` (tepat 5 opsi) |
| Soal Numerik | Disarankan menyertakan `mathCheck: { expr, expected }` yang diverifikasi otomatis |
| Aset Figural SVG | Harus ada di `public/assets/figural/`, memiliki `role="img"`, `aria-label` deskriptif **tanpa membocorkan kunci jawaban** (`sanitizeSvgAltText`) |
| Pembahasan Bertingkat | `explanationFull`, `explanationBeginner` (B), `whyCorrect` (C), `wrongChoiceExplanations` per opsi (D), `shortcutMethod`/`alternativeSolution` (E), `commonMistakes` (F), `keyConcept` (G), `referenceMeta` (H) |
| Waktu Pengerjaan | `estimatedSeconds >= 15` |

## 4. Aturan Seleksi & Pengacakan Soal (`lib/question-selection.js`)

- **Isolasi Program:** CPNS, PPPK, dan Sekolah tidak pernah tercampur.
- **Keamanan Kunci Jawaban:** `stripKeysForLearner` & `stripKeySafe` selalu menghapus `weights`, `correctAnswerIndex`, `explanation*`, dan `wrongChoiceExplanations`; hanya `svgAlt` yang telah disanitasi yang dikirim ke klien.
- **Batas Paket:** Paket CPNS Free dibatasi ketat **10 soal unik**; paket Premium Rp150.000/bln (tidak ada tier Max).
- **Pengacakan Deterministik:** PRNG `mulberry32` berbasis `seed` memastikan urutan soal dan permutasi opsi (`shuffleQuestionOptions`) dapat direproduksi, sekaligus memetakan ulang indeks jawaban ke urutan asli (`remapSelectedIndexToOriginal`) tanpa merusak bobot TKP atau kunci benar.
- **Kejujuran Inventaris:** Tidak ada duplikasi diam-diam ketika stok soal kurang — layanan mengembalikan `insufficientInventory: true`, `shortfall`, dan `missingByCategory`.

## 5. Impor Idempoten & Dry-Run CLI

```bash
# Audit seluruh bank soal (keluaran ringkas / JSON)
node scripts/validate-questions.js
node scripts/validate-questions.js --json

# Simulasi impor massal tanpa mengubah data (idempoten berdasarkan ID & teks)
node scripts/validate-questions.js --import path/to/file.json --dry-run
```

Endpoint Super Admin terkait:
- `GET /api/admin/questions/audit`
- `POST /api/admin/questions/validate` (dry-run idempoten)
- `POST /api/admin/questions/:id/review` (gerbang persetujuan akademik)
- `GET /api/admin/questions/analytics` (analitik agregat teranonimkan, sampel min. ≥ 5)
- `GET /api/admin/cpns/packages` (manifest 10 paket & audit tumpang tindih)

## 6. Standar Paket SKD, Adaptif & Analitik Mutu (Phase 09.4 — `lib/cpns-packages.js`)

- **Nol Tumpang Tindih Antar Paket:** Paket independen dalam seri `SKD-2026-SERIES` dilarang berbagi ID soal yang sama (`findCrossPackageOverlap` wajib `0`). Slot yang belum memiliki 110 soal unik wajib berstatus `draft_incomplete` dan tidak boleh diiklankan sebagai ujian siap dimulai.
- **Rotasi Bobot TKP:** Permutasi bobot `[1,2,3,4,5]` wajib dirotasi lintas opsi dan diberi pernyataan bahwa rubrik bersifat independen LulusAja, bukan kunci resmi pemerintah.
- **Indikator Kesiapan Belajar:** Hanya aktif bila terdapat minimal **2 simulasi sebanding** (bobot transparan 40/20/15/15/10), wajib menampilkan disclaimer bukan probabilitas kelulusan.
- **Analitik Mutu Soal Admin:** Teranonimkan tanpa identitas peserta individu, memisahkan metrik TKP berbobot (`avgWeight`, `maxWeightPct`) dari metrik biner TWK/TIU (`correctPct`), hanya memunculkan penanda tinjauan pada sampel `>= 5`, dan **tidak pernah** menghapus soal otomatis.
