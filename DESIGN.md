# DESIGN.md: CPM

Arah visual CPM. Sumber token untuk semua UI; `AGENTS.md` §6 menjelaskan cara memakainya bersama antislop.

Dial: ENERGY 2 / RHYTHM 1 / MOTION 1

Design Read: panel utilitas macOS untuk orang yang bekerja dengan keyboard, bahasa visual native macOS,
kartu dengan header berwarna per tipe agar mudah dipindai, dial ENERGY 2 / RHYTHM 1 / MOTION 1.

Riwayat: v0.1 awal memakai ENERGY 1 (titik tipe kecil). Dinaikkan ke 2 atas permintaan pengguna (2026-12-06) karena
hasilnya terasa terlalu polos; header berwarna membuat tipe terbaca dari jauh tanpa membaca label.

---

## 1. Identitas

CPM adalah alat, bukan tujuan. Panel muncul sebentar, pengguna memilih satu item, panel hilang.
Desain harus terasa seperti bagian dari macOS: tenang, cepat dibaca, tidak berebut perhatian dengan aplikasi yang sedang dipakai.

- **Kepribadian:** rapi, sigap, mudah dipindai.
- **Fokus utama per layar:** kartu yang sedang terpilih. Semua elemen lain mengalah padanya.
- **Motif identitas:** *keycap angka*. Setiap kartu 1 sampai 9 membawa nomor kecil berbentuk tombol keyboard di pojok kanan header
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

### Warna tipe (latar header kartu)

Sama di kedua tema; teks header selalu `#FFFFFF`.

| Tipe | Warna | Alasan |
|---|---|---|
| Teks | `#A35A00` amber | Hangat dan netral, tipe paling sering. |
| Link | `#0A66D8` biru | Konvensi lama: biru berarti tautan. |
| Gambar | `#B4237A` magenta | Jelas berbeda dari dua tipe lain, juga untuk buta warna merah-hijau. |

Warna tipe hanya dipakai sebagai latar header kartu, tidak di tempat lain. Header selalu memuat label tipe tertulis,
jadi warna bukan satu-satunya penanda. Warna tidak dibuat lebih terang di mode gelap karena teks putih butuh latar yang cukup gelap.

### Aksen

- `accent`: `-apple-system-control-accent`, fallback `#0A66D8` (light) / `#5AA9FF` (dark).
- Cincin fokus: 2 px `accent` + 1 px cincin dalam `card-bg`. Cincin dalam menjamin batas tetap terlihat bila warna aksen sistem
  pengguna kebetulan mirip latar.

### Warna koleksi (pinboard)

Pengguna memilih dari 7 warna label macOS, dipakai hanya sebagai titik 8 px di tab koleksi dan di pilihan warna.
Alasan: pengguna Mac sudah mengenal warna ini dari tag Finder; ini data milik pengguna, bukan palet UI.

| Warna | Light | Dark |
|---|---|---|
| Merah | `#FF3B30` | `#FF453A` |
| Oranye | `#FF9500` | `#FF9F0A` |
| Kuning | `#FFCC00` | `#FFD60A` |
| Hijau | `#28CD41` | `#32D74B` |
| Biru | `#007AFF` | `#0A84FF` |
| Ungu | `#AF52DE` | `#BF5AF2` |
| Abu-abu | `#8E8E93` | `#98989D` |

Titik selalu berdampingan dengan nama koleksi, jadi warna bukan penanda satu-satunya. Kuning di panel terang kontrasnya rendah;
itu diterima karena nama tetap terbaca. Di pilihan warna, tiap titik punya label aksesibel dan cincin aksen saat terpilih.

### Bahaya

- `danger`: `#C4241B` di kedua tema, hanya untuk latar tombol hapus di dialog konfirmasi, teks putih (5.81, AA).
- Item menu "Delete" memakai `danger-text`: `#C4241B` (light, 5.81 di `card-bg`) / `#FF7A70` (dark, 5.49 di `card-bg`).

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
| Putih di header Teks `#A35A00` | 5.22 | AA |
| Putih di header Link `#0A66D8` | 5.38 | AA |
| Putih di header Gambar `#B4237A` | 6.07 | AA |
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
- **Radius:** panel 16, kartu 10, tab & tombol ikon 6, keycap 4. Tidak ada yang berbentuk pil, kecuali sakelar di Pengaturan (§5). Radius mengecil dari wadah ke isi.
- **Bayangan:** panel (bayangan jendela macOS), lalu menu dan dialog yang melayang di atas kartu (lihat §5). Kartu datar dengan garis tipis, karena kartu berada di bidang yang sama.
- **Kaca/blur:** hanya panel (1 elemen). Kartu, tab, menu, dan dialog solid.

## 5. Komponen

### Panel
- Jendela melayang tanpa bingkai: tinggi 300 px, lebar layar dikurangi 2 × 16 px, 16 px di atas Dock (tepi bawah area kerja) layar tempat kursor berada.
- Latar: material blur macOS (`popover`) dengan `panel-fill` di atasnya, radius 16, bayangan jendela sistem.
- Susunan: bilah atas (44 px) lalu deretan kartu yang digeser horizontal.

### Bilah atas
- Di tengah: ikon cari, tab "Clipboard", lalu tab koleksi. Tombol `+` dan menu `…` hanya dirender setelah fungsinya ada (M2).
- Tab aktif: latar `control-active` + titik/teks `text-primary`; tab tidak aktif: `text-secondary-on-panel`.
- Saat pengguna mengetik, ikon cari berubah menjadi kolom input selebar 240 px.

### Kartu
- 236 × 224 px, `card-bg`, garis `card-border`, radius 10, isi terpotong oleh radius.
- **Header (44 px):** latar warna tipe. Kiri: label tipe (13/16, 600) di atas waktu relatif (`text-meta`), keduanya putih.
  Kartu yang diberi judul: judul di baris atas (13/16, 600, satu baris lalu `…`), baris bawah "Text · 20 minutes ago",
  jadi label tipe tetap tertulis.
  Kanan: keycap `⌘n` (putih, garis putih 70%) untuk kartu 1 sampai 9.
- **Isi:** teks maksimal 7 baris lalu dipotong; link menampilkan domain (15/20, 600) lalu URL lengkap (`text-secondary`, maksimal 4 baris);
  gambar menampilkan thumbnail `object-fit: cover` dengan rasio tetap.
- **Pratinjau gambar**: dari menu kartu ("Preview") atau Space, seperti Quick Look. Panel membesar memenuhi layar (margin tetap 16 px),
  gambar utuh `object-fit: contain` di atas `panel-fill`, judul berisi dimensi, tombol Tutup (Esc) dan Tempel (⏎). Tanpa animasi.
- **Judul item**: dari menu kartu ("Add Title…" / "Rename…"), dialog satu kolom isian, maksimal 80 karakter.
  Kosongkan lalu Simpan untuk menghapus judul. Judul ikut dicari.
- **Footer (28 px):** jumlah karakter / domain / dimensi (`text-meta`, `text-secondary`) di tengah.
- **Terpilih:** cincin fokus aksen (lihat §2). Hover: `card-border` sedikit lebih gelap, tanpa bayangan atau perubahan ukuran.

### Tab koleksi
- Setelah tab "Clipboard": satu tab per koleksi berisi titik warna + nama (maks 16 karakter terlihat, sisanya elipsis), lalu tombol `+`.
- Klik kanan tab koleksi membuka menu: "Rename and Recolor…", "Delete Collection…".
- Bilah tab bisa digeser horizontal bila koleksi banyak; kolom cari tidak ikut bergeser.

### Menu `…` dan status
- Tombol `…` di kanan bilah atas membuka menu: "Pause Recording" / "Resume Recording", lalu "Clear History…" (`danger-text`,
  dengan konfirmasi; item koleksi tetap).
- Saat dijeda: di kiri bilah atas, teks "Perekaman dijeda" (`text-meta`, `text-secondary-on-panel`) + tombol kecil "Lanjutkan" (24 px).
- Pesan singkat dan galat tinggal di kanan bilah atas, sebelum `…`. Bila ⌘⇧V gagal didaftarkan, pesannya menetap di sana:
  "⌘⇧V tidak bisa dipakai. Buka CPM dari ikon menu bar."

### Pengaturan
- Dialog (lihat Dialog) berjudul "Settings", lebar 440 px, dibuka dari menu `…`, `⌘,`, atau ikon menu bar.
  Lebih lebar dari dialog lain agar label, keterangan, dan kontrol muat sebaris dalam panel setinggi 300 px.
- Baris dikumpulkan dalam satu grup: garis `card-border`, radius 8, garis pemisah antarbaris, padding baris 12 × 8.
  Kiri: label (`text-label`) di atas keterangan (`text-meta`, `text-secondary`). Kanan: kontrolnya.
- Hasil atau galat suatu baris **menggantikan keterangan baris itu** (galat `danger-text`), jadi pesan selalu di samping kontrolnya. Keterangan dan pesan cukup pendek untuk satu baris agar dialog tidak bergeser.
- Baris "Start at login": sakelar 36 × 20 px. Jalur nyala `text-primary`, mati `text-secondary`; kenop 16 px `card-bg` di kanan saat nyala,
  di kiri saat mati. Netral, karena aksen khusus fokus dan tab aktif; posisi kenop membuat warna bukan satu-satunya penanda.
  Jalur dan kenop memakai pasangan warna yang sama: nyala 16.83 / 12.80, mati 5.07 / 5.42 (light / dark, ≥ 3:1).
  Bentuk kapsul mengikuti sakelar macOS dan hanya dipakai di sini (pengecualian dari §4).
- Baris "Open panel": tombol perekam berisi shortcut saat ini dengan simbol macOS dalam urutan menu (`⌃⌥⇧⌘`, mis. `⇧⌘V`).
  Klik untuk merekam: latar `control-active` + cincin aksen, teks "Press keys…"; `Esc` membatalkan.
  Wajib memakai ⌘, ⌃, atau ⌥.
- Baris versi: label "CPM 0.2.0" (versi berjalan), tombol "Check for Updates" yang membuka dialog Pembaruan.
- Fitur yang belum ada (mis. back up) tidak ditampilkan. Fokus awal ada di kontrol pertama.
- Tombol "Done" (tombol utama) menutup dialog.

### Pembaruan
- Dialog dibuka dari Pengaturan atau ikon menu bar, dan langsung memeriksa. Satu dialog, satu judul per langkah:
  memeriksa, sudah terbaru, tersedia (440 px, catatan rilis, "Later" dan "Install and Restart"), mengunduh, gagal ("Try Again").
- Bilah kemajuan: tinggi 6 px, jalur `control-active`, isi `text-primary` (netral, bukan aksen), persen di kanan. Tanpa animasi berulang.
  Menutup dialog tidak menghentikan unduhan; membuka panel lagi menampilkannya kembali.
- Catatan rilis: kotak bergaris `card-border`, radius 8, tinggi maksimal 124 px, digulir di dalam dan bisa difokus dengan Tab.
  Tepi bawahnya memudar 24 px sebagai tanda masih ada isi di bawah.
- "What's new in CPM x.y.z": tampil sekali setelah versi berubah, berisi semua versi sejak yang terakhir dilihat.
  Dianggap sudah dilihat saat ditutup, bukan saat panel kehilangan fokus. Tidak tampil pada pemasangan pertama.

### Seret ke koleksi
- Kartu bisa diseret ke tab koleksi atau ke tombol `+`. Dari riwayat, kartu disalin ke koleksi (riwayat tetap); dari koleksi lain, kartu dipindah.
  Lepas di `+` membuka dialog koleksi baru lalu menyimpan kartu ke sana.
- Kartu asal memudar ke opasitas 50% selama diseret; bayangan seret memakai gambar bawaan sistem.
- Tab yang bisa menerima: saat kartu melayang di atasnya, latar `control-active` + cincin aksen 2 px (bahasa visual yang sama dengan fokus).
  Tab koleksi asal dan tab "Clipboard" tidak menerima.
- Setelah lepas: pesan singkat "Saved to …" atau "Moved to …" di kanan bilah atas. Pintasan keyboard yang setara tetap `⌘S`.

### Menu konteks
- Latar `card-bg`, garis `card-border`, radius 8, padding 4, bayangan kecil `0 8px 24px rgba(0,0,0,0.18)`.
  Alasan bayangan: menu melayang di atas kartu dan harus terbaca sebagai lapisan di atasnya.
- Item 28 px, `text-body`, hover/pilihan keyboard `control-active`. Pintasan ditulis di kanan dengan `text-secondary`.
- Klik kanan kartu atau `⌘K`: "Paste" (`⏎`), "Copy Only" (`⌥⏎`), "Save to {koleksi}" untuk tiap koleksi, "Delete", lalu di tab koleksi juga
  "Rename and Recolor…" dan "Delete Collection…". `⌘S` membuka bagian simpan saja.

### Dialog
- Kartu 320 px di tengah panel, gaya sama dengan menu, radius 10, padding 16. Panel di belakangnya diredupkan `rgba(0,0,0,0.25)`.
- Buat/ubah koleksi: kolom nama (maks 40 karakter), 7 pilihan warna, tombol "Cancel" dan "Save".
- Tombol utama memakai warna netral terbalik (latar `text-primary`, teks `card-bg`), bukan aksen: aksen tetap khusus fokus dan tab aktif.
- Konfirmasi hapus: judul + satu kalimat akibat, tombol "Cancel" dan tombol `danger` "Delete".
- `Esc` menutup dialog atau menu tanpa menutup panel. Di form, `Enter` menyimpan. Di konfirmasi hapus, fokus awal ada di "Cancel"
  agar `Enter` tidak langsung menghapus.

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
| Kosong (riwayat) | "Belum ada riwayat. Salin sesuatu, lalu buka lagi dengan {shortcut}." (shortcut saat ini, mis. `⇧⌘V`) |
| Kosong (koleksi) | "Koleksi ini masih kosong. Tekan ⌘S pada kartu untuk menyimpannya di sini." |
| Cari tanpa hasil | "Tidak ada yang cocok dengan “{kata}”." |
| Galat | "Riwayat tidak bisa dimuat." + alasan singkat + tombol "Coba lagi". |
| Perekaman dijeda | Teks kecil di bilah atas: "Perekaman dijeda" + tombol "Lanjutkan". |

## 8. Suara teks

- Bahasa Inggris sederhana (diubah 2026-12-06 atas permintaan pengguna), kalimat pendek, tanpa tanda pisah panjang, tanpa emoji, tanpa kata promosi.
- Huruf besar mengikuti macOS: item menu dan tombol Title Case ("Copy Only", "Save to New Collection…"); judul dialog, pesan, dan label kalimat biasa.
- Menyebut tombol dengan simbol macOS (`⌘`, `⇧`, `⌥`, `⏎`), sama seperti menu macOS.
- Semua teks tinggal di `src/lib/strings.ts`.
