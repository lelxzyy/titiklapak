"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getLocationMeta } from "./locations-meta";

export type Lang = "id" | "en";

const id = {
  // Navigasi
  navCatalog: "Katalog Booth",
  navMap: "Peta Zona",
  navMapShort: "Peta",
  navQuest: "Quest",
  navAbout: "Tentang",
  navSaved: "Tersimpan",
  navSavedBooth: "Booth Tersimpan",
  navHome: "Beranda",
  navSearch: "Cari",
  navAccount: "Akun",
  login: "Masuk",
  loginShort: "Masuk",
  logout: "Keluar",
  registerBooth: "Daftarkan Booth",
  registerBoothUmkm: "Daftarkan Booth UMKM",
  myBooth: "Booth Saya",
  dashboardBooth: "Dashboard Booth",
  dashboardAdmin: "Dashboard Admin",
  myAccount: "Akun Saya",
  menu: "Menu",
  openMenu: "Buka menu",
  closeMenu: "Tutup menu",
  menuCatalogDesc: "Menu, harga & status booth",
  menuMapDesc: "Zona, kode stand & rute",
  menuAboutDesc: "Cerita kami, panduan pakai & info pasar",
  menuSavedDesc: "Booth favoritmu",
  menuQuestDesc: "Kumpulkan stempel zona & kartu IG Story",
  language: "Bahasa",

  // Umum & Loading
  loadingTitle: "Tunggu yaaa...",
  loadingDefaultSubtitle: "Menyiapkan halaman & data lapak...",
  zoneUnit: "zona",
  areaCountLabel: "{n} Kawasan Sunmor",
  boothCountLabel: "{n} Booth UMKM",
  detailShort: "Detail",
  notePrefix: "Catatan:",

  // Footer
  footerDesc:
    "Peta booth UMKM Sunmor Yogyakarta — katalog menu dan harga, kode stand, pembagian zona jalan, status buka sesuai jadwal, dan estimasi rute jalan kaki.",
  footerAreas: "6 Kawasan Sunmor · Sleman, Kota Yogyakarta & Bantul, DIY",
  footerSunday: "Sabtu & Minggu · 05.00–12.00 WIB (sesuai kawasan)",
  footerExplore: "Jelajahi",
  footerMerchants: "Pedagang UMKM",
  footerMerchantLogin: "Masuk sebagai Pedagang",
  footerVerified:
    "Data booth ditampilkan setelah diverifikasi di lokasi, dengan izin pemilik.",
  footerCopyright: "© 2026 TitikLapak · Dibuat untuk UMKM Sunmor Yogyakarta.",
  footerHonest:
    "Status buka mengikuti jadwal dan update terakhir pedagang — bukan klaim real-time.",

  // Beranda
  heroEyebrow: "Pasar Minggu Pagi · Yogyakarta",
  heroTitle1: "Lagi di Sunmor?",
  heroTitle2: "Temukan booth favoritmu",
  heroTitleAccent: "tanpa muter-muter.",
  heroDesc:
    "Info booth UMKM Sunmor Jogja selama ini tersebar: lokasi persisnya di mana, menunya apa, harganya berapa, dan masih buka atau tidak. TitikLapak memusatkannya dalam katalog berkode stand, peta zona 6 kawasan, dan estimasi rute jalan kaki.",
  findBooth: "Cari Booth",
  viewZoneMap: "Lihat Peta Zona",
  statLocations: "kawasan Sunmor Jogja",
  statBooths: "booth UMKM terdaftar",
  statZones: "zona koridor jalan",
  statCategories: "kategori UMKM",
  sunday: "Minggu",
  zoneMapTitle: "Peta Zona Sunmor",
  openFullMap: "Buka peta penuh →",
  mapHint:
    "Pilih tab kawasan di atas untuk melihat koridor jalan dan klik marker kode stand, atau buka peta penuh untuk navigasi.",
  locationsEyebrow: "6 Kawasan Aktif di Jogja",
  locationsTitle: "Daftar Kawasan Sunmor Ramai di Jogja",
  locationsDesc:
    "Seluruh titik lokasi dan zona sudah dipetakan mengikuti koridor jalan dagang aslinya di Yogyakarta, Sleman, dan Bantul.",
  seeAllLocationsMap: "Lihat 6 kawasan di peta →",
  openLocationMap: "Peta Zona",
  boothListShort: "Booth",
  cravingTitle: "Lagi pengen apa pagi ini?",
  cravingDesc:
    "Cari lintas 6 kawasan Sunmor Jogja pakai bahasa sehari-hari: makanan, minuman, kopi, bakso, atau kode stand seperti SM-A001, MGW-A01, MLB-A01.",
  searchPlaceholderHome: "Cari makanan, es teh, kopi, SM-B012…",
  searchAria: "Cari booth, menu, atau kode stand",
  searchInSunmor: "Cari Booth",
  popular: "Populer:",
  categoriesEyebrow: "Kategori UMKM",
  categoriesTitle: "Mau cari yang mana?",
  seeAllBooths: "Lihat semua booth →",
  boothUnit: "booth",
  featuredEyebrow: "Pilihan Lintas Kawasan",
  featuredTitle: "Karcis lapak favorit dari 6 kawasan",
  featuredDesc:
    "Setiap booth punya kode stand dan zona koridor, jadi gampang dicari di lokasi dan gampang disebutkan ke teman: “ketemu di SM-B012, Zona B, ya.”",
  allBooths: "Semua booth →",
  openStatusEyebrow: "Status Buka",
  openNowCount: "{n} booth buka sekarang",
  openSundayTitle: "Booth buka setiap akhir pekan pagi",
  openStatusDesc:
    "Status dihitung dari jadwal buka tiap kawasan & booth serta update terakhir pedagang — di luar jadwal, booth tampil tutup beserta jadwal berikutnya. Bukan klaim “real-time” yang tidak terbukti.",
  noOpenBooth: "Belum ada booth yang buka saat ini",
  noOpenBoothDesc:
    "Kawasan Sunmor Jogja umumnya buka Minggu 06.00–12.00 WIB (Malioboro buka Sabtu & Minggu 05.00–09.00 WIB). Katalog dan peta tetap bisa dijelajahi kapan saja.",
  statusFromSchedule: "Status dihitung dari jadwal buka dan update terakhir pedagang.",
  distanceFrom: "Jarak dihitung dari {label}.",
  gpsActive: "GPS aktif",
  simSouthGate: "simulasi gerbang Lembah UGM",
  simDenied: "simulasi koridor — izin lokasi ditolak",
  sortNearest: "Urutkan dari yang terdekat",
  checkDistance: "Cek jarak dari posisiku",

  // Banner & Halaman Pasar Quest
  questBannerBadge: "JELAJAH PASAR & STAMP DIGITAL",
  questBannerTitle: "Pasar Quest: Jelajahi Sunmor Jogja!",
  questBannerDesc:
    "Check-in di lapak dari tiap zona berbeda di 6 kawasan Sunmor Yogyakarta untuk mengumpulkan stempel digital, lalu unduh kartu editorial untuk dibagikan ke Instagram Story!",
  questBannerCta: "Buka Pasar Quest →",
  questPageEyebrow: "JELAJAH PASAR",
  questPageTitle: "Pasar Quest & Stamp Digital.",
  questPageDesc1:
    "Jelajahi berbagai zona di kawasan pasar, check-in di lapak favorit, kumpulkan stempel digital, dan bagikan kartu ",
  questPageDescStrong: "Penakluk Sunmor",
  questPageDesc2: " ke Instagram Story!",

  // Masalah & Bukti + Pedagang
  problemEyebrow: "Masalah & Bukti",
  problemTitle: "Kenapa TitikLapak dibuat",
  problemDesc:
    "Pengunjung Sunmor Jogja kesulitan menemukan booth yang dicari di tengah keramaian karena lokasi persis, menu, harga, dan status buka tersebar; pedagang pun sulit ditemukan pelanggan baru. Bagian bukti di bawah diisi dari survei dan turun lapangan tim — bukan angka karangan.",
  respondents: "[n] responden",
  surveyTitle: "Survei pengunjung Sunmor",
  surveyBody:
    "[x]% responden pernah kesulitan menemukan booth yang dicari. Fitur yang paling diminta: [hasil teratas survei].",
  fillAfterSurvey: "Isi setelah survei terkumpul",
  visitorVoice: "Kata pengunjung",
  visitorQuote: "[Kutipan asli 1–2 kalimat dari wawancara pengunjung, dengan izinnya.]",
  merchantVoice: "Kata pedagang",
  merchantQuote:
    "[Kutipan asli pedagang: sulit ditemukan pelanggan baru / info menu dan harga belum tersebar.]",
  fillAfterInterview: "Isi setelah wawancara",
  verifiedNote:
    "Data booth diverifikasi langsung di lokasi pada [tanggal turun lapangan]: nama booth, menu, harga, zona/kode stand, patokan, dan kontak dicatat dengan izin pemilik.",
  readFullStory: "Baca cerita lengkapnya →",
  forMerchants: "Untuk Pedagang UMKM",
  merchantCtaTitle: "Booth-mu biar gampang ditemukan",
  merchantStep1: "1. Isi data booth — nama, kawasan Sunmor, kategori, zona, menu, harga, jam buka.",
  merchantStep2:
    "2. Verifikasi di lokasi — tim mencocokkan data dan memotret tampak depan booth sebagai patokan, dengan izinmu.",
  merchantStep3:
    "3. Dapat kode stand — booth tampil di katalog dan peta koridor, siap ditemukan pengunjung.",
  freePilot: "Gratis untuk pedagang UMKM di 6 kawasan Sunmor Jogja.",
  roadmapEyebrow: "Cakupan Kawasan",
  roadmapTitle: "6 Kawasan Aktif di Jogja",
  roadmapDesc:
    "Semua koridor sudah terpetakan mengikuti jalan aslinya di Sleman, Kota Yogyakarta, dan Bantul.",
  activeBooths: "Aktif · {n} booth",
  comingSoon: "Segera hadir",
  exploreSunmorMap: "Jelajahi peta semua kawasan",

  // Katalog
  catalogEyebrow: "Katalog Booth UMKM",
  catalogTitle: "Cari booth di Sunmor, tanpa muter-muter",
  catalogDesc:
    "Jelajahi booth UMKM dari 6 kawasan Sunmor Jogja lengkap dengan kode stand, zona, menu, harga, dan status buka sesuai jadwal.",
  searchPlaceholderCatalog: "Cari makanan, kopi, thrift, atau kode…",
  all: "Semua",
  allAreas: "Semua Kawasan",
  allZones: "Semua Zona",
  allStatuses: "Semua Status",
  allPrices: "Semua Harga",
  startsUnder: "Mulai ≤ Rp{price}",
  sortCode: "Urut kode stand",
  sortCheap: "Harga termurah",
  sortName: "Nama A–Z",
  foundBooths: "{n} booth ditemukan",
  foundFor: " untuk “{q}”",
  resetFilter: "Reset filter",
  notFoundTitle: "Belum ketemu booth-nya",
  notFoundDesc:
    "Coba kata lain, misalnya “makanan”, “minuman”, “pakaian”, atau pilih kategori populer:",
  showAllBooths: "Tampilkan semua booth",

  // Kartu & status
  startsFrom: "Mulai dari",
  seeMenu: "Lihat menu",
  seeDetail: "Lihat Detail",
  statusOpen: "Buka sekarang",
  statusOpenShort: "Buka",
  statusClosed: "Tutup",
  statusNotYet: "Belum buka",
  statusHoliday: "Sedang libur",
  statusHolidayShort: "Libur",
  statusRelocated: "Pindah lokasi",
  statusRelocatedShort: "Pindah",
  stockAvailable: "Tersedia",
  stockLimited: "Stok terbatas",
  stockSoldOut: "Habis",

  // Kategori
  catFood: "Makanan",
  catDrinks: "Minuman",
  catSnacks: "Camilan",
  catFashion: "Fashion",
  catAccessories: "Aksesoris",
  catHandmade: "Kerajinan",

  // Tentang
  aboutEyebrow: "Masalah & Bukti",
  aboutTitle1: "Sunmor ramai, booth-nya susah ditemukan.",
  aboutTitleAccent: " Itu masalahnya.",
  aboutDesc1:
    "Pasar Minggu pagi (Sunmor) di Yogyakarta — mulai Sunmor UGM (Jl. Lingkar Timur Lembah UGM hingga Jl. Wirata Utara), Stadion Maguwoharjo, SSA Bantul, Jl. Jenderal Sudirman (Depan RS Bethesda), Malioboro–Titik Nol, hingga Lapangan Pemda Sleman / Denggung — mempertemukan ratusan UMKM dengan warga. Namun info booth masih tersebar sehingga pengunjung sering muter-muter mencari lokasi, menu, harga, dan status buka.",
  aboutDesc2:
    "TitikLapak memusatkan info itu dalam katalog berkode stand, peta zona mengikuti koridor jalan aslinya, status buka sesuai jadwal, dan estimasi rute jalan kaki lintas 6 kawasan Sunmor Yogyakarta.",
  evidenceEyebrow: "Bukti di Lapangan",
  evidenceTitle: "Masalahnya kami verifikasi, bukan kami karang",
  surveyBodyAbout:
    "[x]% responden pernah kesulitan menemukan booth yang dicari. Kesulitan teratas: [hasil survei]. Fitur paling diminta: [hasil survei].",
  visitorQuoteAbout:
    "[Kutipan asli wawancara pengunjung, 1–2 kalimat, dengan izinnya. Sebut nama panggilan dan konteksnya.]",
  merchantQuoteAbout:
    "[Kutipan asli pedagang tentang sulitnya ditemukan pelanggan baru atau info menu/harga yang belum tersebar.]",
  dataMethod:
    "Cara data booth dikumpulkan: tim mencatat langsung di lokasi pada [tanggal turun lapangan] — nama booth, menu, harga, zona/kode stand, patokan, jam buka, dan kontak — dengan izin pemilik. Booth yang belum terverifikasi tidak diklaim sebagai data asli. Status dan stok menampilkan waktu pembaruan terakhirnya.",
  howEyebrow: "Cara Kerja",
  howTitle: "Dari gerbang, langsung ke booth-nya",
  step1Title: "1. Temukan kode stand",
  step1Body:
    "Setiap booth punya kode unik (misalnya SM-B012) dan zona A–D. Cari berdasarkan nama, menu, kategori, atau kode — pakai bahasa sehari-hari seperti “makanan” dan “pakaian”.",
  step2Title: "2. Cek jadwal & status jujur",
  step2Body:
    "Status buka dihitung dari jadwal booth dan update terakhir pedagang, lengkap dengan waktu pembaruannya. Di luar jadwal tampil tutup beserta jadwal berikutnya — bukan klaim real-time.",
  step3Title: "3. Ikuti rute jalan kaki",
  step3Body:
    "Lihat posisi booth di peta zona koridor Sunmor Yogyakarta dan estimasi rute jalan kaki menuju booth tujuan, lengkap dengan patokan lokasinya.",
  ctaTitle: "Siap menjelajahi Sunmor Jogja?",
  ctaDesc:
    "Buka katalog booth, jelajahi peta zona 6 kawasan, atau daftarkan booth UMKM-mu ke TitikLapak.",

  // Halaman Detail Stand
  backToCatalog: "Kembali ke Katalog",
  updatedPrefix: "Diperbarui",
  startsShort: "Mulai",
  merchantNote: "Catatan Pedagang:",
  standInfoTitle: "INFORMASI STAND",
  areaAndZone: "Kawasan & Zona",
  operatingHours: "Jam Operasional",
  standOwner: "Pemilik Stand",
  findOnMap: "TEMUKAN DI PETA",
  openFullMapUpper: "BUKA PETA PENUH",
  menuStockEyebrow: "MENU & STOK TERKINI",
  productCatalogTitle: "KATALOG PRODUK ({n})",
  productStockHint:
    "Stok diperbarui langsung oleh pedagang agar tidak kehabisan saat datang.",
  stockLabel: "Stok:",
  stockUnit: "{n} unit",
  savedBtn: "TERSIMPAN",
  saveBtn: "SIMPAN",
  removeSavedAria: "Hapus dari Tersimpan",
  saveStandAria: "Simpan Stand",
  stampCollected: "Stempel {code} Terkumpul",
  checkInClaim: "Check-in & Klaim Stempel {code}",
  viewPasarQuest: "Lihat Pasar Quest →",
  stampSavedAccount: "Stempel {code} tersimpan ke akun!",
  stampClaimedGuest: "Stempel {code} diklaim! Lihat di halaman Quest.",

  // Halaman Tersimpan (/saved)
  savedEyebrow: "BOOKMARK PENGUNJUNG",
  savedTitle: "BOOTH TERSIMPAN.",
  savedDesc:
    "Simpan pedagang UMKM favoritmu agar mudah dicek status bukanya dan dinavigasikan saat berkunjung ke Sunmor Jogja.",
  exploreUmkm: "Jelajahi UMKM",
  savedLoginTitle: "Masuk untuk Melihat Booth Tersimpan",
  savedLoginDesc:
    "Masuk dengan akun pengunjung atau daftar gratis untuk menyimpan daftar booth UMKM favorit Anda.",
  loginNow: "Masuk Sekarang",
  registerFree: "Daftar Gratis",
  savedEmptyTitle: "Belum Ada Booth yang Disimpan",
  savedEmptyDesc1: "Tekan ikon bookmark pada kartu booth atau tombol ",
  savedEmptySaveWord: "SIMPAN",
  savedEmptyDesc2: " di halaman detail booth untuk menambahkannya ke daftar favoritmu.",
  findUmkmNow: "Cari UMKM Sekarang",

  // Halaman Login & Register & Akun
  loginTitle: "Masuk ke TitikLapak",
  loginSubtitle:
    "Untuk pedagang: perbarui status buka/tutup booth, menu, stok, dan lokasi di peta Sunmor Jogja.",
  emailLabel: "Email",
  emailPlaceholder: "email@contoh.id",
  merchantEmailPlaceholder: "budi@umkm.id",
  passwordLabel: "Password",
  showPassword: "Lihat password",
  hidePassword: "Sembunyikan password",
  loginFailed: "Login gagal.",
  networkError: "Terjadi kesalahan jaringan.",
  noAccountYet: "Belum punya akun pedagang UMKM?",
  registerHere: "Daftarkan booth di sini →",
  registerTitle: "Daftar Akun TitikLapak",
  registerSubtitle:
    "Daftarkan akun pedagang UMKM Sunmor Jogja agar booth Anda tampil di peta interaktif dan mudah ditemukan pengunjung.",
  accountType: "Tipe Akun",
  roleMerchant: "Pedagang UMKM",
  roleVisitor: "Pengunjung",
  fullNameLabel: "Nama Lengkap / Nama Pemilik",
  fullNamePlaceholder: "Contoh: Pak Budi Santoso",
  whatsappLabel: "No. WhatsApp",
  passwordMinLabel: "Password (min. 6 karakter)",
  registerBtn: "DAFTAR AKUN",
  registerFailed: "Registrasi gagal.",
  alreadyHaveAccount: "Sudah punya akun?",
  loginHere: "Masuk di sini →",
  loadingAccount: "Memuat data akun...",
  notLoggedIn: "Belum Masuk",
  notLoggedInDesc:
    "Masuk ke akun TitikLapak untuk mengelola bookmark booth favorit, profil pedagang, atau dashboard admin.",
  registerAccount: "Daftar Akun",
  accountMenu: "Menu Akun",
  adminConsole: "Admin Console",
  merchantDashboard: "Dashboard Pedagang",
  logoutFull: "Keluar (Logout)",

  // Peta
  mapLoading: "Memuat peta kawasan...",
  mapLoadingInteractive: "Memuat peta interaktif...",
  mapEyebrow: "PETA DIGITAL SUNMOR JOGJA",
  mapTitle: "Jelajahi & Navigasi",
  mapSearchPlaceholder: "Cari booth, menu, atau kode...",
  filter: "Filter",
  allLocations: "Semua Kawasan",
  useGps: "Gunakan GPS",
  simulateSunmor: "Simulasi",
  pickManual: "Pilih Posisi Manual",
  clickMap: "Klik Peta",
  noBoothMatch:
    "Tidak ada booth yang cocok. Coba kata lain, misalnya “kopi” atau kode stand.",
  categoryCount: "Kategori ({n} booth)",
  boothStatus: "Status booth",
  sunmorZone: "Zona Kawasan",
  outsideZone: "Di Luar Zona Kawasan",
  gpsUnsupported: "Browser tidak mendukung GPS. Gunakan Simulasi Sunmor.",
  gpsDeniedSim: "Izin GPS ditolak. Mengaktifkan simulasi lokasi di {place}.",
  youAreHere: "Kamu di sini",
  liveGps: "Live GPS",
  simulation: "Simulasi",
  manual: "Manual",
  yourLocation: "Lokasi kamu: {zone}",
  nearestBooth: "Booth terdekat: {code} – {name}",
  boothList: "Daftar booth ({n})",
  legendOpen: "Buka",
  legendSoonMoved: "Segera / Pindah",
  legendClosed: "Tutup",
  nearestShort: "terdekat {code} ({n} m)",
  useMyGps: "Gunakan GPS saya",
  arrived: "Kamu sudah sampai di booth tujuan!",
  arrivedDesktop: "KAMU SUDAH DEKAT / SAMPAI DI STAND TUJUAN!",
  walkingRoute: "Rute Pejalan Kaki",
  calculating: "Menghitung...",
  meters: "{n} meter",
  estimate: "Estimasi: {duration}",
  walkway: " · Jalur Walkway Sunmor",
  simWalkCloser: "Simulasi Jalan Mendekat →",
  stopRoute: "Hentikan Rute",
  startNavigation: "Mulai Rute",
  menuStock: "Menu & Stok",
  navigateHere: "Navigasi",
  stop: "Stop",
  moveStep: "Maju →",
  minutesWalk: "{n} menit jalan kaki",
  oneMinute: "1 mnt",
  updated: "Update {ago}",
  crawlTitle: "TITIK RUTE JAJAN ({n}/4)",
  crawlSorting: "Mengurutkan Rute...",
  crawlReorder: "Urutkan Ulang Rute",
  crawlStart: "Urutkan & Mulai Rute Jajan →",
  crawlMinHint: "Pilih minimal 2 lapak (maks. 4) untuk mengurutkan rute jalan kaki.",
  crawlInRoute: "Di Rute Jajan (Klik Hapus)",
  crawlAddRoute: "Tambah ke Titik Rute Jajan",
  crawlShortAdded: "✓ Rute",
  crawlShortAdd: "+ Rute",
  crawlMobileAdd: "+ Rute",
  closeMapControls: "Tutup kontrol peta",
  openMapControls: "Buka kontrol peta",
  expandPanel: "Perbesar panel",
  collapsePanel: "Perkecil panel",
  closeBoothPanel: "Tutup panel booth",
} as const;

export type DictKey = keyof typeof id;

const en: Record<DictKey, string> = {
  // Navigation
  navCatalog: "Booth Catalog",
  navMap: "Zone Map",
  navMapShort: "Map",
  navQuest: "Quest",
  navAbout: "About",
  navSaved: "Saved",
  navSavedBooth: "Saved Booths",
  navHome: "Home",
  navSearch: "Search",
  navAccount: "Account",
  login: "Log in",
  loginShort: "Login",
  logout: "Log out",
  registerBooth: "Register Booth",
  registerBoothUmkm: "Register MSME Booth",
  myBooth: "My Booth",
  dashboardBooth: "Booth Dashboard",
  dashboardAdmin: "Admin Dashboard",
  myAccount: "My Account",
  menu: "Menu",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  menuCatalogDesc: "Menus, prices & booth status",
  menuMapDesc: "Zones, stand codes & routes",
  menuAboutDesc: "Our story, guide & market info",
  menuSavedDesc: "Your favorite booths",
  menuQuestDesc: "Collect zone stamps & IG Story card",
  language: "Language",

  // Common & Loading
  loadingTitle: "Hold on...",
  loadingDefaultSubtitle: "Preparing page & booth data...",
  zoneUnit: "zones",
  areaCountLabel: "{n} Sunmor Areas",
  boothCountLabel: "{n} MSME Booths",
  detailShort: "Details",
  notePrefix: "Note:",

  // Footer
  footerDesc:
    "A map of MSME booths across Jogja's Sunmor areas — menus and prices, stand codes, road-aligned zones, schedule-based opening status, and walking route estimates.",
  footerAreas: "6 Sunmor Areas · Sleman, Yogyakarta City & Bantul, DIY",
  footerSunday: "Sat & Sun · 05:00–12:00 WIB (varies by area)",
  footerExplore: "Explore",
  footerMerchants: "MSME Merchants",
  footerMerchantLogin: "Log in as a Merchant",
  footerVerified:
    "Booth data is shown after on-site verification, with the owner's permission.",
  footerCopyright: "© 2026 TitikLapak · Made for MSME booths across Jogja Sunmor.",
  footerHonest:
    "Opening status follows the schedule and the merchant's latest update — not a real-time claim.",

  // Home
  heroEyebrow: "Sunday Morning Market · Yogyakarta",
  heroTitle1: "At Sunmor?",
  heroTitle2: "Find your favorite booth",
  heroTitleAccent: "without wandering around.",
  heroDesc:
    "MSME booth information across Jogja's Sunday Morning markets used to be scattered: exact spot, menu, prices, and opening status. TitikLapak brings 6 active areas together with stand codes, corridor zone maps, and walking route estimates.",
  findBooth: "Find a Booth",
  viewZoneMap: "View Zone Map",
  statLocations: "Sunmor areas in Jogja",
  statBooths: "MSME booths listed",
  statZones: "corridor zones",
  statCategories: "MSME categories",
  sunday: "Sunday",
  zoneMapTitle: "Sunmor Zone Map",
  openFullMap: "Open full map →",
  mapHint:
    "Switch area tabs above to preview each street corridor and tap stand markers, or open the full map for walking directions.",
  locationsEyebrow: "6 Active Areas in Jogja",
  locationsTitle: "Popular Sunmor Spots in Jogja",
  locationsDesc:
    "Every boundary and zone is mapped tightly along real vending corridors across Yogyakarta, Sleman, and Bantul.",
  seeAllLocationsMap: "See all 6 areas on map →",
  openLocationMap: "Zone Map",
  boothListShort: "Booths",
  cravingTitle: "What are you craving this morning?",
  cravingDesc:
    "Search across all 6 Jogja Sunmor areas in everyday words: food, drinks, coffee, bakso, or stand codes like SM-A001, MGW-A01, MLB-A01.",
  searchPlaceholderHome: "Try: food, iced tea, coffee, SM-B012…",
  searchAria: "Search booths, menus, or stand codes",
  searchInSunmor: "Search Booths",
  popular: "Popular:",
  categoriesEyebrow: "MSME Categories",
  categoriesTitle: "What are you looking for?",
  seeAllBooths: "See all booths →",
  boothUnit: "booths",
  featuredEyebrow: "Picks Across All Areas",
  featuredTitle: "Visitors' favorite stalls from 6 areas",
  featuredDesc:
    "Every booth has a stand code and corridor zone, so it's easy to find on site and easy to tell a friend: “meet me at SM-B012, Zone B.”",
  allBooths: "All booths →",
  openStatusEyebrow: "Opening Status",
  openNowCount: "{n} booths open now",
  openSundayTitle: "Booths open every weekend morning",
  openStatusDesc:
    "Status is calculated from each area & booth's schedule and the merchant's latest update — outside opening hours, booths show as closed with their next schedule. No unproven “real-time” claims.",
  noOpenBooth: "No booths are open right now",
  noOpenBoothDesc:
    "Jogja Sunmor areas generally open Sunday 06:00–12:00 WIB (Malioboro opens Sat & Sun 05:00–09:00 WIB). You can browse the catalog and map anytime.",
  statusFromSchedule:
    "Status is calculated from opening schedules and merchants' latest updates.",
  distanceFrom: "Distance calculated from {label}.",
  gpsActive: "active GPS",
  simSouthGate: "simulated Lembah UGM gate",
  simDenied: "simulated corridor — location permission denied",
  sortNearest: "Sort by nearest",
  checkDistance: "Check distance from me",

  // Pasar Quest Banner & Page
  questBannerBadge: "MARKET EXPLORER & DIGITAL STAMPS",
  questBannerTitle: "Pasar Quest: Explore Jogja Sunmor!",
  questBannerDesc:
    "Check in at booths across different zones in 6 Jogja Sunmor areas to collect digital stamps, then download your editorial card to share on Instagram Stories!",
  questBannerCta: "Open Pasar Quest →",
  questPageEyebrow: "MARKET EXPLORER",
  questPageTitle: "Pasar Quest & Digital Stamps.",
  questPageDesc1:
    "Explore zones across Jogja's Sunmor areas, check in at your favorite booths, collect digital stamps, and share your ",
  questPageDescStrong: "Sunmor Conqueror",
  questPageDesc2: " card on Instagram Stories!",

  // Problem & Evidence + Merchants
  problemEyebrow: "Problem & Evidence",
  problemTitle: "Why TitikLapak was built",
  problemDesc:
    "Visitors at Jogja's Sunmor markets struggle to find booths in the crowd because exact locations, menus, prices, and opening status are scattered; merchants also struggle to be found by new customers. The evidence below comes from our survey and fieldwork — not made-up numbers.",
  respondents: "[n] respondents",
  surveyTitle: "Sunmor visitor survey",
  surveyBody:
    "[x]% of respondents have struggled to find the booth they were looking for. Most requested feature: [top survey result].",
  fillAfterSurvey: "Filled in after the survey",
  visitorVoice: "What visitors say",
  visitorQuote: "[A real 1–2 sentence quote from a visitor interview, with permission.]",
  merchantVoice: "What merchants say",
  merchantQuote:
    "[A real merchant quote: hard to be found by new customers / menu and price info not spreading.]",
  fillAfterInterview: "Filled in after interviews",
  verifiedNote:
    "Booth data is verified on site on [fieldwork date]: booth name, menu, prices, zone/stand code, landmarks, and contact recorded with the owner's permission.",
  readFullStory: "Read the full story →",
  forMerchants: "For MSME Merchants",
  merchantCtaTitle: "Make your booth easy to find",
  merchantStep1: "1. Fill in booth details — name, Sunmor area, category, zone, menu, prices, hours.",
  merchantStep2:
    "2. On-site verification — our team checks the data and photographs your booth front as a landmark, with your permission.",
  merchantStep3:
    "3. Get a stand code — your booth appears in the catalog and corridor map, ready to be found.",
  freePilot: "Free for MSME merchants across all 6 Jogja Sunmor areas.",
  roadmapEyebrow: "Active Coverage",
  roadmapTitle: "6 Active Areas in Jogja",
  roadmapDesc:
    "All corridors are mapped tightly along their real streets across Sleman, Yogyakarta City, and Bantul.",
  activeBooths: "Active · {n} booths",
  comingSoon: "Coming soon",
  exploreSunmorMap: "Explore all area maps",

  // Catalog
  catalogEyebrow: "MSME Booth Catalog",
  catalogTitle: "Find booths at Sunmor, without wandering",
  catalogDesc:
    "Browse MSME booths across 6 Jogja Sunmor areas with stand codes, zones, menus and prices, and schedule-based opening status.",
  searchPlaceholderCatalog: "Search food, coffee, thrift, or code…",
  all: "All",
  allAreas: "All Areas",
  allZones: "All Zones",
  allStatuses: "All Statuses",
  allPrices: "All Prices",
  startsUnder: "From ≤ Rp{price}",
  sortCode: "Sort by stand code",
  sortCheap: "Lowest price",
  sortName: "Name A–Z",
  foundBooths: "{n} booths found",
  foundFor: " for “{q}”",
  resetFilter: "Reset filters",
  notFoundTitle: "No booth found yet",
  notFoundDesc:
    "Try another word, like “food”, “drinks”, “clothes”, or pick a popular category:",
  showAllBooths: "Show all booths",

  // Card & Status
  startsFrom: "Starting from",
  seeMenu: "See menu",
  seeDetail: "View Details",
  statusOpen: "Open now",
  statusOpenShort: "Open",
  statusClosed: "Closed",
  statusNotYet: "Not open yet",
  statusHoliday: "On break",
  statusHolidayShort: "On break",
  statusRelocated: "Relocated",
  statusRelocatedShort: "Moved",
  stockAvailable: "Available",
  stockLimited: "Limited stock",
  stockSoldOut: "Sold out",

  // Categories
  catFood: "Food",
  catDrinks: "Drinks",
  catSnacks: "Snacks",
  catFashion: "Fashion",
  catAccessories: "Accessories",
  catHandmade: "Handmade",

  // About
  aboutEyebrow: "Problem & Evidence",
  aboutTitle1: "Sunmor is crowded, booths are hard to find.",
  aboutTitleAccent: " That's the problem.",
  aboutDesc1:
    "Yogyakarta's weekend Sunmor corridors — Sunmor UGM (Jl. Lingkar Timur Lembah UGM to North Jl. Wirata), Stadion Maguwoharjo, SSA Bantul, Jl. Jenderal Sudirman (RS Bethesda), Malioboro–Titik Nol, and Lapangan Pemda Sleman / Denggung — bring hundreds of MSME merchants together. Because booth info is scattered, visitors wander around looking for locations, menus, prices, and hours.",
  aboutDesc2:
    "TitikLapak brings that information together in a catalog with stand codes, real road-aligned zone maps, schedule-based opening status, and walking route estimates across 6 Jogja Sunmor areas.",
  evidenceEyebrow: "Field Evidence",
  evidenceTitle: "We verify the problem, we don't make it up",
  surveyBodyAbout:
    "[x]% of respondents have struggled to find the booth they were looking for. Biggest difficulty: [survey result]. Most requested feature: [survey result].",
  visitorQuoteAbout:
    "[A real visitor interview quote, 1–2 sentences, with permission. Include their nickname and context.]",
  merchantQuoteAbout:
    "[A real merchant quote about being hard for new customers to find, or menu/price info not spreading.]",
  dataMethod:
    "How booth data is collected: our team records it on site on [fieldwork date] — booth name, menu, prices, zone/stand code, landmarks, opening hours, and contact — with the owner's permission. Unverified booths are never claimed as real data. Status and stock show when they were last updated.",
  howEyebrow: "How It Works",
  howTitle: "From the gate, straight to the booth",
  step1Title: "1. Find the stand code",
  step1Body:
    "Every booth has a unique code (for example SM-B012) and a zone A–D. Search by name, menu, category, or code — in everyday words like “food” and “clothes”.",
  step2Title: "2. Check honest schedule & status",
  step2Body:
    "Opening status is calculated from the booth's schedule and the merchant's latest update, with its update time. Outside opening hours it shows closed with the next schedule — not a real-time claim.",
  step3Title: "3. Follow the walking route",
  step3Body:
    "See the booth's position on the corridor zone map across all 6 Jogja Sunmor areas with a walking route estimate and landmarks.",
  ctaTitle: "Ready to explore Jogja Sunmor?",
  ctaDesc:
    "Open the booth catalog, explore all 6 area maps, or register your MSME booth on TitikLapak.",

  // Stand Detail Page
  backToCatalog: "Back to Catalog",
  updatedPrefix: "Updated",
  startsShort: "From",
  merchantNote: "Merchant Note:",
  standInfoTitle: "BOOTH INFORMATION",
  areaAndZone: "Area & Zone",
  operatingHours: "Operating Hours",
  standOwner: "Booth Owner",
  findOnMap: "FIND ON MAP",
  openFullMapUpper: "OPEN FULL MAP",
  menuStockEyebrow: "LATEST MENU & STOCK",
  productCatalogTitle: "PRODUCT CATALOG ({n})",
  productStockHint:
    "Stock is updated directly by merchants so items don't run out before you arrive.",
  stockLabel: "Stock:",
  stockUnit: "{n} left",
  savedBtn: "SAVED",
  saveBtn: "SAVE",
  removeSavedAria: "Remove from Saved",
  saveStandAria: "Save Booth",
  stampCollected: "{code} Stamp Collected",
  checkInClaim: "Check-in & Claim {code} Stamp",
  viewPasarQuest: "View Pasar Quest →",
  stampSavedAccount: "{code} stamp saved to your account!",
  stampClaimedGuest: "{code} stamp claimed! View it on the Quest page.",

  // Saved Page (/saved)
  savedEyebrow: "VISITOR BOOKMARKS",
  savedTitle: "SAVED BOOTHS.",
  savedDesc:
    "Save your favorite MSME booths so you can easily check their opening status and navigate straight to them at Jogja Sunmor.",
  exploreUmkm: "Explore Booths",
  savedLoginTitle: "Log in to View Saved Booths",
  savedLoginDesc:
    "Log in with a visitor account or sign up for free to save your favorite MSME booths.",
  loginNow: "Log in Now",
  registerFree: "Sign Up Free",
  savedEmptyTitle: "No Saved Booths Yet",
  savedEmptyDesc1: "Tap the bookmark icon on any booth card or press ",
  savedEmptySaveWord: "SAVE",
  savedEmptyDesc2: " on a booth detail page to add it to your favorites.",
  findUmkmNow: "Browse Booths Now",

  // Login, Register & Account Pages
  loginTitle: "Log in to TitikLapak",
  loginSubtitle:
    "For merchants: update booth open/closed status, menus, stock, and position on the Jogja Sunmor map.",
  emailLabel: "Email",
  emailPlaceholder: "email@example.com",
  merchantEmailPlaceholder: "owner@booth.id",
  passwordLabel: "Password",
  showPassword: "Show password",
  hidePassword: "Hide password",
  loginFailed: "Login failed.",
  networkError: "A network error occurred.",
  noAccountYet: "Don't have an MSME merchant account yet?",
  registerHere: "Register your booth here →",
  registerTitle: "Create a TitikLapak Account",
  registerSubtitle:
    "Register your Jogja Sunmor MSME booth so visitors can find you easily on the interactive map.",
  accountType: "Account Type",
  roleMerchant: "MSME Merchant",
  roleVisitor: "Visitor",
  fullNameLabel: "Full Name / Owner Name",
  fullNamePlaceholder: "Example: Budi Santoso",
  whatsappLabel: "WhatsApp Number",
  passwordMinLabel: "Password (min. 6 characters)",
  registerBtn: "CREATE ACCOUNT",
  registerFailed: "Registration failed.",
  alreadyHaveAccount: "Already have an account?",
  loginHere: "Log in here →",
  loadingAccount: "Loading account details...",
  notLoggedIn: "Not Logged In",
  notLoggedInDesc:
    "Log in to your TitikLapak account to manage saved booths, merchant profiles, or the admin console.",
  registerAccount: "Create Account",
  accountMenu: "Account Menu",
  adminConsole: "Admin Console",
  merchantDashboard: "Merchant Dashboard",
  logoutFull: "Log out",

  // Map
  mapLoading: "Loading area map...",
  mapLoadingInteractive: "Loading interactive map...",
  mapEyebrow: "JOGJA SUNMOR DIGITAL MAP",
  mapTitle: "Explore & Navigate",
  mapSearchPlaceholder: "Search booth, menu, or code...",
  filter: "Filter",
  allLocations: "All Areas",
  useGps: "Use GPS",
  simulateSunmor: "Simulate",
  pickManual: "Pick Position Manually",
  clickMap: "Tap Map",
  noBoothMatch: "No matching booth. Try another word, like “coffee”, or a stand code.",
  categoryCount: "Category ({n} booths)",
  boothStatus: "Booth status",
  sunmorZone: "Area Zone",
  outsideZone: "Outside Area Zones",
  gpsUnsupported: "Browser does not support GPS. Use Simulate instead.",
  gpsDeniedSim: "GPS permission denied. Using simulated position at {place}.",
  youAreHere: "You are here",
  liveGps: "Live GPS",
  simulation: "Simulation",
  manual: "Manual",
  yourLocation: "Your location: {zone}",
  nearestBooth: "Nearest booth: {code} – {name}",
  boothList: "Booth list ({n})",
  legendOpen: "Open",
  legendSoonMoved: "Soon / Moved",
  legendClosed: "Closed",
  nearestShort: "nearest {code} ({n} m)",
  useMyGps: "Use my GPS",
  arrived: "You've arrived at the booth!",
  arrivedDesktop: "YOU'RE CLOSE / YOU'VE ARRIVED AT THE BOOTH!",
  walkingRoute: "Walking Route",
  calculating: "Calculating...",
  meters: "{n} meters",
  estimate: "Estimate: {duration}",
  walkway: " · Sunmor Walkway",
  simWalkCloser: "Simulate Walking Closer →",
  stopRoute: "Stop Route",
  startNavigation: "Start Route",
  menuStock: "Menu & Stock",
  navigateHere: "Navigate",
  stop: "Stop",
  moveStep: "Move →",
  minutesWalk: "{n} min walk",
  oneMinute: "1 min",
  updated: "Updated {ago}",
  crawlTitle: "FOOD CRAWL STOPS ({n}/4)",
  crawlSorting: "Optimizing Route...",
  crawlReorder: "Re-optimize Route",
  crawlStart: "Optimize & Start Food Crawl →",
  crawlMinHint: "Pick at least 2 booths (max 4) to optimize a walking route.",
  crawlInRoute: "In Food Crawl (Tap to Remove)",
  crawlAddRoute: "Add to Food Crawl Route",
  crawlShortAdded: "✓ Route",
  crawlShortAdd: "+ Route",
  crawlMobileAdd: "+ Route",
  closeMapControls: "Close map controls",
  openMapControls: "Open map controls",
  expandPanel: "Expand panel",
  collapsePanel: "Collapse panel",
  closeBoothPanel: "Close booth panel",
};

const dictionaries: Record<Lang, Record<DictKey, string>> = { id, en };

const CATEGORY_KEYS: Record<string, DictKey> = {
  food: "catFood",
  drinks: "catDrinks",
  snacks: "catSnacks",
  fashion: "catFashion",
  accessories: "catAccessories",
  handmade: "catHandmade",
};

export function localizeSchedule(summary: string, lang: Lang): string {
  if (lang === "id") return summary;
  return summary
    .replace(/\bSetiap hari\b/g, "Every day")
    .replace(/\bMinggu\b/g, "Sun")
    .replace(/\bSabtu\b/g, "Sat")
    .replace(/\bSenin\b/g, "Mon")
    .replace(/\bSelasa\b/g, "Tue")
    .replace(/\bRabu\b/g, "Wed")
    .replace(/\bKamis\b/g, "Thu")
    .replace(/\bJumat\b/g, "Fri");
}

export function localizeRelativeTime(ago: string, lang: Lang): string {
  if (lang === "id") return ago;
  if (ago === "baru saja") return "just now";
  const minMatch = ago.match(/^(\d+)\s+menit lalu$/);
  if (minMatch) return `${minMatch[1]} min ago`;
  const hrMatch = ago.match(/^(\d+)\s+jam lalu$/);
  if (hrMatch) return `${hrMatch[1]} hr ago`;
  const dayMatch = ago.match(/^(\d+)\s+hari lalu$/);
  if (dayMatch) return `${dayMatch[1]}d ago`;
  return ago;
}

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
  categoryName: (slug: string, fallback: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "id",
  setLang: () => {},
  t: (key) => id[key],
  categoryName: (_slug, fallback) => fallback,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("id");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const saved = window.localStorage.getItem("titiklapak-lang");
      if (saved === "en" || saved === "id") setLangState(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    window.localStorage.setItem("titiklapak-lang", next);
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const t = (key: DictKey, vars?: Record<string, string | number>) => {
      let text = dictionaries[lang][key] ?? id[key];
      if (vars) {
        for (const [name, val] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(val));
        }
      }
      return text;
    };
    return {
      lang,
      setLang,
      t,
      categoryName: (slug, fallback) => {
        const key = CATEGORY_KEYS[slug];
        return key ? t(key) : fallback;
      },
    };
  }, [lang, setLang]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

/** Teks terjemahan untuk dipakai di server component. */
export function T({
  k,
  vars,
}: {
  k: DictKey;
  vars?: Record<string, string | number>;
}) {
  const { t } = useLanguage();
  return <>{t(k, vars)}</>;
}

export function CategoryName({
  slug,
  fallback,
}: {
  slug: string;
  fallback: string;
}) {
  const { categoryName } = useLanguage();
  return <>{categoryName(slug, fallback)}</>;
}

/** Menampilkan jadwal kawasan sesuai bahasa aktif (ID/EN). */
export function LocationSchedule({ slug }: { slug: string }) {
  const { lang } = useLanguage();
  const meta = getLocationMeta(slug);
  return <>{lang === "en" ? meta.scheduleEn : meta.scheduleId}</>;
}

/** Menampilkan catatan kawasan (jika ada) + deskripsi dalam bahasa aktif. */
export function LocationSummary({
  slug,
  fallbackDescription,
}: {
  slug: string;
  fallbackDescription: string;
}) {
  const { lang } = useLanguage();
  const meta = getLocationMeta(slug);
  if (lang === "en") {
    return (
      <>
        {meta.noteEn ? `${meta.noteEn}. ` : ""}
        {meta.descEn}
      </>
    );
  }
  return (
    <>
      {meta.noteId ? `${meta.noteId}. ` : ""}
      {fallbackDescription}
    </>
  );
}

/** Menampilkan ringkasan jadwal booth sesuai bahasa aktif. */
export function ScheduleText({ text }: { text: string }) {
  const { lang } = useLanguage();
  return <>{localizeSchedule(text, lang)}</>;
}

/** Menampilkan waktu relatif pembaruan sesuai bahasa aktif. */
export function RelativeTimeText({ ago }: { ago: string }) {
  const { lang } = useLanguage();
  return <>{localizeRelativeTime(ago, lang)}</>;
}
