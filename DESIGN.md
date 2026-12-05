# DESIGN.md: CPM

Arah visual CPM. Sumber token untuk semua UI; `AGENTS.md` §6 menjelaskan cara memakainya bersama antislop.
Referensi tata letak: `docs/design/popup-reference.png` (struktur saja, bukan gaya).

Dial: ENERGY 1 / RHYTHM 1 / MOTION 1

Design Read: panel utilitas macOS untuk orang yang bekerja dengan keyboard, bahasa visual native macOS yang tenang,
dial ENERGY 1 / RHYTHM 1 / MOTION 1.

---

## 1. Identitas

CPM adalah alat, bukan tujuan. Panel muncul sebentar, pengguna memilih satu item, panel hilang.
Desain harus terasa seperti bagian dari macOS: tenang, cepat dibaca, tidak berebut perhatian dengan aplikasi yang sedang dipakai.

- **Kepribadian:** tenang, rapi, sigap.
- **Fokus utama per layar:** kartu yang sedang terpilih. Semua elemen lain mengalah padanya.
- **Motif identitas:** *keycap angka*. Setiap kartu 1 sampai 9 membawa nomor kecil berbentuk tombol keyboard di pojok kanan bawah
  (`⌘1` … `⌘9`), angka tabular. Motif ini mengulang janji CPM, yaitu semua bisa dicapai dari keyboard, dan berguna, bukan hiasan.
- **Aksen tunggal:** warna aksen sistem macOS pengguna (Pengaturan Sistem > Tampilan), hanya dipakai untuk cincin fokus kartu terpilih
  dan tab aktif. Tidak dipakai untuk tombol, ikon, atau latar.

## 2. Warna

Tema mengikuti sistem (`prefers-color-scheme`); keduanya wajib berfungsi. Pengaturan tema manual menyusul di P1.

### Netral

| Token | Light | Dark | Dipakai untuk |
|---|---|---|---|
| `panel-fill` | `rgba(245,245,247,0.85)` di atas vibrancy | `rgba(28,28,30,0.85)` di atas vibrancy | Latar panel |
| `card-bg` | `#FFFFFF` | `#2C2C2E` | Latar kartu (solid) |
| `card-border` | `rgba(0,0,0,0.10)` | `rgba(255,255,255,0.10)` | Garis tipis kartu |
| `text-primary` | `#1D1D1F` | `#F5F5F7` | Isi kartu, label tab, input |
| `text-secondary` | `#6E6E73` | `#A1A1A6` | Waktu, footer kartu (**hanya di atas `card-bg`**) |
| `text-secondary-on-panel` | `#48484D` | `#BDBDC2` | Teks sekunder di atas panel blur |
| `control-hover` | `rgba(0,0,0,0.06)` | `rgba(255,255,255,0.08)` | Hover tab & tombol ikon |
| `control-active` | `rgba(0,0,0,0.10)` | `rgba(255,255,255,0.14)` | Tab aktif, tombol ditekan |

### Warna tipe (titik 8 px di header kartu)

| Tipe | Light | Dark | Alasan |
|---|---|---|---|
| Teks | `#A35A00` amber | `#FFB340` | Hangat dan netral, tipe paling sering, tidak boleh mencolok. |
| Link | `#0A66D8` biru | `#5AA9FF` | Konvensi lama: biru berarti tautan. |
| Gambar | `#B4237A` magenta | `#FF6FB5` | Jelas berbeda dari dua tipe lain, juga untuk buta warna merah-hijau. |

Warna tipe hanya dipakai di titik kecil, tidak pernah sebagai latar header atau warna teks. Label tipe ditulis dengan `text-secondary`,
jadi warna bukan satu-satunya penanda.

### Aksen

- `accent`: `-apple-system-control-accent`, fallback `#0A66D8` (light) / `#5AA9FF` (dark).
- Cincin fokus: 2 px `accent` + 1 px cincin dalam `card-bg`. Cincin dalam menjamin batas tetap terlihat bila warna aksen sistem
  pengguna kebetulan mirip latar.

### Warna koleksi (pinboard)

Pengguna memilih dari 7 warna label macOS (merah, oranye, kuning, hijau, biru, ungu, abu-abu), dipakai hanya sebagai titik di tab koleksi.
Alasan: pengguna Mac sudah mengenal warna ini dari tag Finder; ini data milik pengguna, bukan palet UI.

### Kontras (diperiksa dengan contrast checker antislop)

Nilai "panel terburuk" mensimulasikan `panel-fill` 85% di atas latar paling berlawanan (light di atas hitam ≈ `#D0D0D2`,
dark di atas putih ≈ `#3E3E40`).

| Pasangan | Rasio | Hasil |
|---|---|---|
| `text-primary` light di panel terburuk | 10.93 | AA |
| `text-primary` dark di panel terburuk | 9.80 | AA |
| `text-secondary` light di `card-bg` | 5.07 | AA |
| `text-secondary` dark di `card-bg` | 5.42 | AA |
| `text-secondary-on-panel` light di panel terburuk | 5.90 | AA |
| `text-secondary-on-panel` dark di panel terburuk | 5.70 | AA |
| Titik Teks light / dark di `card-bg` | 5.22 / 7.81 | ≥ 3:1 non-teks |
| Titik Gambar light / dark di `card-bg` | 6.07 / 5.44 | ≥ 3:1 non-teks |
| Fallback aksen light / dark di panel terburuk | 3.49 / 4.35 | ≥ 3:1 non-teks |

Ditolak: `text-secondary` di atas panel (4.32 dan 4.15, gagal AA). Karena itu ada token `text-secondary-on-panel`.

## 3. Tipografi

- **Keluarga:** font sistem (`-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`).
  Alasan: CPM harus terasa native dan tidak menambah ukuran bundle dengan font sendiri.
- **Monospace:** `ui-monospace, "SF Mono", Menlo, monospace`, hanya untuk isi kartu yang terdeteksi sebagai kode (P2). Bukan gaya dekoratif.
- **Angka:** `font-variant-numeric: tabular-nums` untuk waktu, jumlah karakter, dimensi, dan keycap.

| Token | Ukuran / tinggi baris | Berat | Dipakai untuk |
|---|---|---|---|
| `text-body` | 13 / 18 px | 400 | Isi kartu, input cari |
| `text-label` | 13 / 16 px | 500 | Label tab, label tipe |
| `text-meta` | 11 / 14 px | 400 | Waktu relatif, footer, keycap |

Tidak ada huruf kapital semua dengan tracking lebar. Ukuran 13 px mengikuti ukuran teks kontrol standar macOS.

## 4. Ruang & bentuk

- **Skala spasi (px):** 4, 8, 12, 16, 24. Celah antarkartu 12; padding panel 16; padding dalam kartu 12.
- **Radius:** panel 16, kartu 10, tab & tombol ikon 6, keycap 4. Tidak ada yang berbentuk pil. Radius mengecil dari wadah ke isi.
- **Bayangan:** hanya panel (elevasi sistem dari jendela macOS). Kartu datar dengan garis tipis, karena kartu berada di bidang yang sama.
- **Kaca/blur:** hanya panel (1 elemen). Kartu, tab, dan menu solid.

## 5. Komponen

### Panel
- Tinggi 300 px, lebar layar dikurangi 2 × 16 px, menempel 16 px dari bawah layar.
- Susunan: bilah atas (44 px) lalu deretan kartu yang digeser horizontal.

### Bilah atas
- Di tengah: ikon cari, tab "Clipboard", lalu tab koleksi. Tombol `+` dan menu `…` hanya dirender setelah fungsinya ada (M2).
- Tab aktif: latar `control-active` + titik/teks `text-primary`; tab tidak aktif: `text-secondary-on-panel`.
- Saat pengguna mengetik, ikon cari berubah menjadi kolom input selebar 240 px.

### Kartu
- 220 × 212 px, `card-bg`, garis `card-border`, radius 10.
- **Header (32 px):** titik tipe + label tipe (`text-label`, `text-secondary`) di kiri, waktu relatif (`text-meta`) di kanan.
- **Isi:** teks maksimal 6 baris lalu dipotong; link menampilkan domain (`text-label`) dan URL lengkap terpotong; gambar menampilkan thumbnail
  `object-fit: cover` dengan rasio tetap.
- **Footer (24 px):** jumlah karakter / domain / dimensi (`text-meta`, `text-secondary`) di kiri, keycap `⌘n` di kanan untuk kartu 1 sampai 9.
- **Terpilih:** cincin fokus aksen (lihat §2). Hover: `card-border` sedikit lebih gelap, tanpa bayangan atau perubahan ukuran.

### Ikon
- Ikon garis 16 px buatan sendiri (SVG inline, stroke 1.5 px) untuk: cari, tambah, lainnya (`…`). Hanya ikon yang punya fungsi.
- Alasan: SF Symbols tidak bisa dipakai di webview; set kecil buatan sendiri mengikuti bobot SF tanpa mengimpor library ikon.

## 6. Gerak

MOTION 1: hanya perubahan state.
- Panel tampil dan hilang seketika (tanpa slide). Alasan: target buka < 150 ms, dan animasi masuk menunda saat pengguna bisa mulai mengetik.
- Hover, tab aktif, dan cincin fokus berubah dengan transisi warna 100 ms.
- Scroll ke kartu terpilih memakai `scroll-behavior: smooth`, dimatikan di bawah `prefers-reduced-motion: reduce`.
- Tidak ada animasi berulang atau skeleton yang berdenyut.

## 7. State

| State | Tampilan |
|---|---|
| Memuat | Teks "Memuat riwayat…" di tengah area kartu (muncul hanya jika lebih dari 150 ms). |
| Kosong (riwayat) | "Belum ada riwayat. Salin sesuatu, lalu buka lagi dengan ⌘⇧V." |
| Kosong (koleksi) | "Koleksi ini masih kosong. Tekan ⌘S pada kartu untuk menyimpannya di sini." |
| Cari tanpa hasil | "Tidak ada yang cocok dengan “{kata}”." |
| Galat | "Riwayat tidak bisa dimuat." + alasan singkat + tombol "Coba lagi". |
| Perekaman dijeda | Teks kecil di bilah atas: "Perekaman dijeda" + tombol "Lanjutkan". |

## 8. Suara teks

- Bahasa Indonesia sehari-hari, kalimat pendek, tanpa tanda pisah panjang, tanpa emoji, tanpa kata promosi.
- Menyebut tombol dengan simbol macOS (`⌘`, `⇧`, `⌥`, `⏎`), sama seperti menu macOS.
- Semua teks tinggal di `src/lib/strings.ts`.
