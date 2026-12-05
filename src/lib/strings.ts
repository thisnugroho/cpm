/** All user-facing text. Voice rules: DESIGN.md §8. */
export const strings = {
  appName: "CPM",
  searchLabel: "Cari riwayat",
  searchPlaceholder: "Cari",
  tabClipboard: "Clipboard",
  tabListLabel: "Riwayat dan koleksi",
  stripLabel: "Item tersalin",
  loading: "Memuat riwayat…",
  emptyHistory: "Belum ada riwayat. Salin sesuatu, lalu buka lagi dengan ⌘⇧V.",
  noResults: (query: string) => `Tidak ada yang cocok dengan “${query}”.`,
  errorTitle: "Riwayat tidak bisa dimuat.",
  retry: "Coba lagi",
  kind: { text: "Teks", link: "Link", image: "Gambar" },
  charCount: (n: number) => `${n.toLocaleString("id-ID")} karakter`,
  justNow: "baru saja",
} as const;
