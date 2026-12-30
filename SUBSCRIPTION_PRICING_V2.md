# Subscription & Pricing 2.0 (`SUBSCRIPTION_PRICING_V2.md`)

**Konfigurasi Utama:** `lib/pricing.js`, `server.js`, `lib/home-redesign.js`, `public/assets/js/home-ui.js`, `public/assets/js/qris-modal.js`, `public/assets/js/akun-app.js`, `public/assets/js/dashboard-app.js`  
**Versi Harga:** `2.0` (integer IDR, tanpa desimal/float)

## 1. Struktur Harga Resmi
Hanya terdapat **dua tingkatan**: `GRATIS` dan `PREMIUM` (independen per program).

| Program | Pack ID | Harga Bulanan | Ekuivalen Harian (30 hari) | Label CTA |
| --- | --- | --- | --- | --- |
| Gratis (lintas platform) | `free` | `Rp0` | — | `Coba Gratis Sekarang` |
| **CPNS Premium** | `nv01` | **`Rp50.000`** (`50000`) | Setara sekitar Rp1.667 per hari | `Aktifkan Premium CPNS` |
| **PPPK Premium** | `pppk_prem` | **`Rp50.000`** (`50000`) | Setara sekitar Rp1.667 per hari | `Aktifkan Premium PPPK` |
| **Sekolah Premium** | `school_prem` | **`Rp100.000`** (`100000`) | Setara sekitar Rp3.333 per hari | `Aktifkan Premium Sekolah` |

### Kebijakan Copy & Visual
- Tidak ada harga coret, diskon palsu, atau label `Max`, `Pro`, `Pro Max`.
- Referensi pemasaran lama (`Rp150.000`, `Rp180.000`, `Rp5.000/hari`, `Hemat Rp30.000`) dihapus dari UI publik, modal QRIS, dashboard, dan halaman akun.
- Seluruh nominal dihitung dan divalidasi dalam **integer IDR** di server.

## 2. Kuota Gratis Lintas Program (`FREE_QUESTION_LIMIT = 10`)
- Pengguna non-Premium mendapatkan maksimal **10 soal unik di seluruh platform** (bukan 10 per program).
- Penegakan dilakukan server-side di `workspace-service.js` melalui `allocateFreeQuestions()` (`free-allocations.json`).
- Saat kuota 10 soal unik habis dan pengguna meminta soal baru di program mana pun tanpa entitlement aktif untuk program tersebut, API mengembalikan **`403 FREE_LIMIT_REACHED`** dan antarmuka `/latihan` / `/ujian` menampilkan dialog peningkatan akses (`#latFreeLimitDlg` / `#ujFreeLimitDlg`).

## 3. Entitlement Independen per Program
- Aktivasi Premium **CPNS** tidak otomatis membuka **PPPK** atau **Sekolah**, dan sebaliknya.
- `resolveLearnerEntitlement(req, requestedProgram)` dan `hasProgramEntitlement()` memeriksa entitlement pada `programs[program]` (serta mempertahankan kompatibilitas field legacy top-level untuk CPNS).
- Endpoint publik/terautentikasi untuk memeriksa status akses: `GET /api/entitlements`.
- Pemilik terverifikasi (`LULUSAJA_OWNER_UID` + `emailVerified === true` + email cocok) memperoleh bypass akses penuh untuk ketiga program tanpa menanamkan kata sandi di kode.

## 4. Pembayaran QRIS DANA Bisnis & Integritas Pesanan
- **Merchant:** `safrizal` (DANA Bisnis)
- **NMID:** `ID1026521503486`
- **WhatsApp Konfirmasi:** `6281265028078`
- **Aset QRIS:** `/assets/aistudio/IMG-20261222-WA0019_1__7e8c4974.jpg`
- **Otoritatif Server (`POST /api/payments/orders`):** server menghitung ulang harga dari `{ program, packId }`, mengabaikan manipulasi nominal dari klien, menyimpan `priceSnapshot` dan `pricingVersion: '2.0'`, serta menjaga status awal tetap **`Menunggu`** hingga disetujui manual oleh Super Admin (`POST /api/admin/orders/:orderId/approve`).

## 5. Kompatibilitas Riwayat Transaksi Lama
- Nominal transaksi historis (`150000`, `100000`, `200000`, `15000`) tetap diterima pada fungsi `isAcceptedOrderAmount()` agar catatan transaksi lama dan langganan aktif yang sudah sah tidak rusak.
- Paket lama `max01` diblokir untuk pembelian baru.
- Lampiran pratinjau statis historis di `public/assets/aistudio/LulusAja-Premium_1249fb71.html` dibiarkan sebagai arsip dan tidak dipakai sebagai UI harga aktif.
