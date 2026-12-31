"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getLocationMeta, type LocationRecordHint } from "./locations-meta";

export type Lang = "id" | "en";

const id = {
  // Navigasi
  navCatalog: "Katalog Booth",
  navMap: "Peta Zona",
  navMapShort: "Peta",
  navQuest: "Quest",
  navAbout: "Tentang",
  navPrivacy: "Kebijakan Privasi",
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
  menuQuestDesc: "Misi jajan, stempel & poster video",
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
    "Booth katalog saat ini berisi data contoh untuk demo dan diberi label \"Data contoh\". Booth pedagang asli tampil setelah disetujui admin.",
  footerCopyright: "© 2026 TitikLapak · Dibuat untuk UMKM Sunmor Yogyakarta.",
  footerHonest:
    "Status buka mengikuti jadwal kawasan dan pembaruan terakhir pedagang.",

  // Beranda
  heroEyebrow: "Pasar Minggu Pagi · Yogyakarta",
  heroTitle1: "Lagi di Sunmor?",
  heroTitle2: "Temukan booth favoritmu",
  heroTitleAccent: "tanpa muter-muter.",
  heroDesc:
    "Temukan lokasi booth, menu, harga, status buka, dan rute jalan kaki di 6 kawasan Sunmor Jogja dalam satu tempat.",
  findBooth: "Cari Booth",
  viewZoneMap: "Lihat Peta Zona",
  statLocations: "kawasan Sunmor Jogja",
  statBooths: "booth di katalog demo",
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
    "Cari nama booth, menu favorit, kategori, atau kode stand di 6 kawasan Sunmor Jogja.",
  searchPlaceholderHome: "Cari nama booth, menu, atau kode stand...",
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
    "Setiap booth dilengkapi kode stand dan zona agar mudah dicari dan dibagikan ke teman.",
  allBooths: "Semua booth →",
  openStatusEyebrow: "Status Buka",
  openNowCount: "{n} booth buka sekarang",
  openSundayTitle: "Booth buka setiap akhir pekan pagi",
  openStatusDesc:
    "Status buka mengikuti jadwal tiap kawasan dan pembaruan terakhir pedagang.",
  noOpenBooth: "Belum ada booth yang buka saat ini",
  noOpenBoothDesc:
    "Kawasan Sunmor Jogja umumnya buka Minggu 06.00–12.00 WIB (Malioboro buka Sabtu & Minggu 05.00–09.00 WIB). Katalog dan peta tetap bisa dijelajahi kapan saja.",
  statusFromSchedule: "Status dihitung dari jadwal buka dan update terakhir pedagang.",
  distanceFrom: "Jarak dihitung dari {label}.",
  gpsActive: "lokasimu",
  simSouthGate: "gerbang Lembah UGM",
  simDenied: "area gerbang Lembah UGM",
  sortNearest: "Urutkan dari yang terdekat",
  checkDistance: "Cek jarak dari posisiku",

  // Banner & Halaman Pasar Quest
  questBannerBadge: "JELAJAH PASAR",
  questBannerTitle: "Pasar Quest: Jelajahi Sunmor Jogja!",
  questBannerDesc:
    "Dapatkan 4 stand misi acak di Sunmor terdekat, kumpulkan stempelnya di lokasi, lalu unduh poster atau video jajanmu.",
  questBannerCta: "Buka Pasar Quest →",
  questPageEyebrow: "JELAJAH PASAR",
  questPageTitle: "Pasar Quest",
  questPageDesc1:
    "Dapatkan 4 stand misi acak di Sunmor terdekat, klaim stempel saat tiba di lokasi, lalu bagikan ",
  questPageDescStrong: "Penakluk Sunmor",
  questPageDesc2: " ke IG Story & TikTok.",

  // Masalah & Bukti + Pedagang
  problemEyebrow: "Masalah & Bukti",
  problemTitle: "Kenapa TitikLapak dibuat",
  problemDesc:
    "Pengunjung Sunmor Jogja kesulitan menemukan booth yang dicari di tengah keramaian karena lokasi persis, menu, harga, dan status buka tersebar; pedagang pun sulit ditemukan pelanggan baru. Bagian bukti di bawah diisi dari survei dan turun lapangan tim — bukan angka karangan.",
  respondents: "12 responden",
  surveyTitle: "Survei pengunjung & penjual Sunmor",
  surveyBody:
    "Survei tim ke 11 pengunjung dan 1 penjual booth: 5 dari 11 pengunjung pernah kesulitan menemukan booth viral dari media sosial, 3 dari 11 pernah batal beli karena booth-nya tidak ketemu, dan minat memakai pencari booth rata-rata 3,9 dari 5.",
  fillAfterSurvey: "Survei pengunjung & penjual · Desember 2026",
  visitorVoice: "Temuan pengunjung",
  visitorQuote:
    "5 dari 11 pengunjung pernah kesulitan menemukan booth viral dari media sosial, dan 3 dari 11 pernah membatalkan pembelian karena booth tidak ketemu.",
  merchantVoice: "Sisi pedagang",
  merchantQuote:
    "Satu penjual minuman yang kami survei sudah berjualan lebih dari 3 tahun, belum punya promosi online, dan bersedia ikut halaman online booth kalau gratis. Ia juga bersedia booth-nya difoto dan datanya ditampilkan.",
  fillAfterInterview: "Diperbarui mengikuti data lapangan",
  verifiedNote:
    "Booth katalog saat ini memakai data contoh untuk demo dan diberi label \"Data contoh\". Booth yang didaftarkan pedagang asli akan tampil setelah disetujui admin.",
  readFullStory: "Baca cerita lengkapnya →",
  forMerchants: "Untuk Pedagang UMKM",
  merchantCtaTitle: "Booth-mu biar gampang ditemukan",
  merchantStep1: "Isi data booth — nama usaha, kawasan Sunmor, kategori, zona, menu, harga, dan jam buka.",
  merchantStep2:
    "Tinjauan pengajuan — admin mengecek kelengkapan profil, foto tampak booth, menu, dan titik lokasi sebelum ditayangkan.",
  merchantStep3:
    "Dapat kode stand — booth tampil di katalog dan peta, siap ditemukan pengunjung.",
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
  catalogSampleNotice:
    "Booth berlabel \"Data contoh\" adalah data demo dengan foto ilustrasi. Booth pedagang asli tampil setelah disetujui admin.",
  searchPlaceholderCatalog: "Cari nama booth, menu, atau kode stand...",
  all: "Semua",
  allAreas: "Semua Kawasan",
  allZones: "Semua Zona",
  allStatuses: "Semua Status",
  allPrices: "Semua Harga",
  startsUnder: "Di bawah Rp{price}",
  sortCode: "Urut kode stand",
  sortCheap: "Harga termurah",
  sortName: "Nama A–Z",
  foundBooths: "{n} booth ditemukan",
  foundFor: " untuk “{q}”",
  resetFilter: "Reset filter",
  notFoundTitle: "Belum ketemu booth-nya",
  notFoundDesc:
    "Coba kata kunci lain atau pilih salah satu kategori populer:",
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
  verifiedBoothBadge: "Disetujui Admin",
  unverifiedBoothBadge: "Menunggu Persetujuan",
  sampleBoothBadge: "Data contoh",
  notFoundBadge: "404 · Halaman Tidak Ditemukan",
  notFoundHeadline: "Wah, sepertinya kamu nyasar di Sunmor!",
  notFoundBody:
    "Halaman atau kode booth yang kamu cari tidak ditemukan, mungkin sudah pindah lokasi atau URL-nya kurang tepat.",
  backHome: "Ke Beranda",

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
    "Survei tim ke 11 pengunjung dan 1 penjual booth: 5 dari 11 pengunjung pernah kesulitan menemukan booth viral dari media sosial, 3 dari 11 pernah batal beli karena booth tidak ketemu, dan minat memakai pencari booth rata-rata 3,9 dari 5. Jumlah responden masih kecil, jadi angka ini kami tampilkan apa adanya sebagai temuan awal.",
  visitorQuoteAbout:
    "5 dari 11 pengunjung pernah kesulitan menemukan booth viral dari media sosial, dan 3 dari 11 pernah membatalkan pembelian karena booth tidak ketemu.",
  merchantQuoteAbout:
    "Satu penjual minuman yang kami survei sudah berjualan lebih dari 3 tahun, belum punya promosi online, dan bersedia ikut halaman online booth kalau gratis. Ia juga bersedia booth-nya difoto dan datanya ditampilkan.",
  dataMethod:
    "Tentang data booth: katalog bawaan saat ini berisi data contoh untuk demo dan diberi label \"Data contoh\". Booth yang didaftarkan pedagang asli baru tampil setelah disetujui admin. Status dan stok menampilkan waktu pembaruan terakhirnya.",
  howEyebrow: "Cara Kerja",
  howTitle: "Dari gerbang, langsung ke booth-nya",
  step1Title: "1. Temukan kode stand",
  step1Body:
    "Setiap booth memiliki kode unik dan zona koridor. Cari langsung berdasarkan nama booth, menu, kategori, atau kode stand.",
  step2Title: "2. Cek jadwal & status buka",
  step2Body:
    "Status buka dihitung dari jadwal booth dan pembaruan terakhir pedagang. Di luar jam operasional akan tampil tutup beserta jadwal buka berikutnya.",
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
  emptyProductCatalog: "Belum ada menu atau produk yang ditambahkan pada booth ini.",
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
  stampLoginRequired: "Masuk untuk klaim stempel",
  questLoginTitle: "Masuk Dulu untuk Mulai Quest",
  questLoginDesc:
    "Stempelmu disimpan di akun, jadi tetap aman walau kamu ganti HP.",

  // Halaman Tersimpan (/saved)
  savedEyebrow: "FAVORITMU",
  savedTitle: "Booth Tersimpan",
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
  loginTitle: "Masuk",
  loginSubtitle: "Kelola booth UMKM, favorit, dan stempel Sunmor Jogja.",
  emailLabel: "Email",
  emailPlaceholder: "Masukkan email Anda",
  merchantEmailPlaceholder: "Masukkan email usaha Anda",
  passwordLabel: "Password",
  passwordPlaceholder: "Masukkan password Anda",
  registerPasswordPlaceholder: "Buat password (min. 6 karakter)",
  rememberMe: "Ingat saya",
  showPassword: "Lihat password",
  hidePassword: "Sembunyikan password",
  loginFailed: "Login gagal.",
  networkError: "Terjadi kesalahan jaringan.",
  noAccountYet: "Belum punya akun?",
  registerHere: "Daftar",
  registerTitle: "Daftar Akun",
  registerSubtitle: "",
  roleMerchantHint: "Kelola status buka/tutup, menu, stok & titik booth di peta.",
  roleVisitorHint: "Simpan booth favorit & kumpulkan stempel Pasar Quest.",
  accountType: "Tipe Akun",
  roleMerchant: "Pedagang UMKM",
  roleVisitor: "Pengunjung",
  fullNameLabel: "Nama Lengkap",
  fullNamePlaceholder: "Masukkan nama lengkap Anda",
  ownerNameLabel: "Nama Pemilik / Pengelola",
  ownerNamePlaceholder: "Masukkan nama pemilik atau pengelola",
  merchantEmailLabel: "Email Usaha",
  visitorEmailPlaceholder: "Masukkan email Anda",
  whatsappLabel: "No. WhatsApp",
  whatsappPlaceholder: "Masukkan nomor WhatsApp aktif",
  registerPrivacyPrefix: "Dengan mendaftar, kamu menyetujui",
  passwordMinLabel: "Password (min. 6 karakter)",
  registerBtn: "Daftar Akun",
  registerFailed: "Registrasi gagal.",
  alreadyHaveAccount: "Sudah punya akun?",
  loginHere: "Masuk",
  pwWeak: "Terlalu pendek",
  pwFair: "Cukup",
  pwStrong: "Kuat",
  tryAgainIn: "Coba lagi dalam",
  loadingAccount: "Memuat data akun...",
  notLoggedIn: "Belum Masuk",
  notLoggedInDesc:
    "Masuk ke akun TitikLapak untuk melihat booth tersimpan, stempel misi, atau mengelola booth UMKM-mu.",
  registerAccount: "Daftar Akun",
  accountMenu: "Menu Akun",
  adminConsole: "Dashboard Admin",
  merchantDashboard: "Dashboard Pedagang",
  logoutFull: "Keluar",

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
    "Tidak ada booth yang cocok. Coba kata kunci nama menu, kategori, atau kode stand lain.",
  categoryCount: "Kategori ({n} booth)",
  boothStatus: "Status booth",
  sunmorZone: "Zona Kawasan",
  outsideZone: "Di Luar Zona Kawasan",
  gpsUnsupported: "Lokasi tidak tersedia. Menggunakan titik awal kawasan.",
  gpsDeniedSim: "Izin lokasi ditolak. Menggunakan titik awal {place}.",
  youAreHere: "Kamu di sini",
  liveGps: "Lokasi Aktif",
  simulation: "Simulasi",
  manual: "Manual",
  yourLocation: "Lokasi kamu: {zone}",
  nearestBooth: "Booth terdekat: {code} – {name}",
  boothList: "Daftar booth ({n})",
  legendOpen: "Buka",
  legendNotOpenYet: "Belum buka",
  legendClosed: "Tutup",
  legendOnBreak: "Libur",
  legendMoved: "Pindah",
  nearestShort: "terdekat {code} ({n} m)",
  useMyGps: "Gunakan lokasi saya",
  arrived: "Kamu sudah sampai di booth tujuan!",
  arrivedDesktop: "Kamu sudah sampai di stand tujuan!",
  walkingRoute: "Rute Pejalan Kaki",
  calculating: "Menghitung...",
  meters: "{n} meter",
  estimate: "Estimasi: {duration}",
  walkway: " · Jalur Pejalan Kaki",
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
  // Dashboard pedagang & admin
  dSaving: "Menyimpan...",
  dSave: "Simpan",
  dCancel: "Batal",
  dConnectionError: "Koneksi bermasalah.",
  dStandWord: "Stand",
  mLoading: "Memuat Dashboard Lapak...",
  mPanel: "DASHBOARD PEDAGANG",
  mHello: "HALO, {name}!",
  mNewStand: "Stand Baru",
  mRegisterNewStand: "Daftarkan Stand UMKM Baru",
  mStandCodePlaceholder: "Kode Stand",
  mAutoStandCodeHint: "Kode stand disiapkan sesuai zona: {preview}",
  mBusinessName: "Masukkan nama usaha / booth",
  mSaveNewStand: "Simpan Stand Baru",
  mNoStand: "Anda belum memiliki stand terdaftar",
  mCreateFirstStand: "+ Buat Stand Pertama",
  mStandCode: "Kode Stand",
  mPageVisits: "Kunjungan Halaman",
  mActiveProducts: "Produk Aktif",
  mMapStatus: "Status di Peta",
  mView: "Lihat",
  mStatusControl: "Kontrol Status Operasional Stand",
  mLastUpdate: "Diperbarui {ago}. Status di peta juga menyesuaikan jam buka stand.",
  mOperatingStatus: "Status Operasional Stand",
  mStatusOpen: "Buka Sekarang",
  mStatusClosed: "Tutup",
  mStatusNotOpenYet: "Belum Buka",
  mStatusHoliday: "Sedang Libur",
  mStatusRelocated: "Pindah Lokasi",
  mNotePlaceholder: "Tulis catatan singkat operasional untuk pengunjung",
  mUpdateNote: "Update Catatan",
  mOpenOutsideSchedule: "Status manual aktif di {status}, namun di peta saat ini tampil {shown} karena di luar jam buka ({schedule}).",
  mProductsStock: "Manajemen Produk & Stok ({n})",
  mProductsStockDesc: "Ubah nama, harga, foto, dan stok produk dengan cepat.",
  mAddProduct: "Tambah Produk",
  mEditProduct: "Edit Produk",
  mEditProductTitle: "Ubah Detail Produk",
  mProductPhoto: "Foto Produk",
  mStandPhoto: "Foto Booth",
  mUploadPhoto: "Pilih Foto",
  mChangePhoto: "Ganti Foto",
  mUploadingPhoto: "Memproses foto...",
  mPhotoHint: "Foto otomatis diperkecil agar cepat dimuat.",
  mEveryDay: "Setiap Hari",
  mProductName: "Nama Produk",
  mPriceIdr: "Harga (Rp)",
  mInitialStock: "Stok Awal",
  mShortDesc: "Deskripsi Singkat",
  mSaveProduct: "Simpan Produk",
  mSoldOutBtn: "Habis",
  mDeleteProduct: "Hapus Produk",
  mProfileHours: "Profil Stand & Jam Operasional",
  mStandName: "Nama Stand",
  mOwnerName: "Nama Pemilik",
  mBusinessDesc: "Deskripsi Usaha",
  mOpenDays: "Hari Buka",
  mOpenTime: "Jam Buka",
  mCloseTime: "Jam Tutup",
  mCategory: "Kategori",
  mAreaZone: "Zona Kawasan",
  mSaveStandChanges: "Simpan Perubahan Stand",
  mStandLocation: "Titik Lokasi Stand",
  mClickMapPin: "Klik peta untuk memindahkan titik stand",
  mToastStatusFail: "Gagal memperbarui status stand.",
  mToastStatusOk: "Status {code} diperbarui: {label}",
  mToastStatusConn: "Koneksi bermasalah. Gagal memperbarui status.",
  mToastProfileFail: "Gagal menyimpan profil stand.",
  mToastProfileOk: "Profil stand & lokasi berhasil disimpan!",
  mToastProfileConn: "Koneksi bermasalah. Gagal menyimpan profil.",
  mToastStockFail: "Gagal memperbarui stok produk.",
  mToastStockOk: "Stok / harga produk diperbarui!",
  mToastStockConn: "Koneksi bermasalah. Gagal memperbarui stok.",
  mToastProductAdded: "Produk baru ditambahkan!",
  mToastProductAddFail: "Gagal menambahkan produk.",
  mToastProductSaved: "Perubahan produk berhasil disimpan!",
  mToastProductEditFail: "Gagal menyimpan perubahan produk.",
  mToastPhotoReady: "Foto siap digunakan!",
  mToastPhotoFail: "Gagal memproses foto.",
  mToastMinOneDay: "Pilih minimal 1 hari buka.",
  mConfirmDeleteProduct: "Hapus produk \"{name}\" dari menu?",
  mToastProductDeleteFail: "Gagal menghapus produk.",
  mToastProductDeleted: "Produk dihapus.",
  mToastStandCreated: "Stand {code} terdaftar dan menunggu persetujuan admin.",
  mPendingApproval:
    "Booth ini menunggu persetujuan admin dan belum tampil ke pengunjung. Sambil menunggu, lengkapi menu dan jam bukanya.",
  mToastStandCreateFail: "Gagal membuat stand.",
  aLoading: "Memuat Dashboard Admin...",
  aConsole: "ADMIN TITIKLAPAK",
  aMonitoring: "RINGKASAN DATA",
  aOpenLiveMap: "Buka Peta",
  aTotalStands: "Total Stand UMKM",
  aOpenNow: "{n} Buka Sekarang",
  aTotalProducts: "Total Produk",
  aSoldOut: "{n} Habis",
  aRegisteredMerchants: "Pedagang Terdaftar",
  aNeedVerification: "{n} Stand Perlu Persetujuan",
  aTotalVisits: "Total Kunjungan Stand",
  aThisWeek: "Kumulatif (booth nyata)",
  aTabStands: "Stand & Status",
  aTabUsers: "Pedagang & Pengguna",
  aTabCategories: "Kategori & Stok",
  aTabMap: "Zona & Area Peta",
  aColCode: "Kode",
  aColStandName: "Nama Stand",
  aColZone: "Zona",
  aColStatus: "Status",
  aColFeatured: "Unggulan",
  aColVerified: "Persetujuan",
  aColAction: "Aksi",
  aManualStatus: "Status manual {code}",
  aOptOpen: "Buka",
  aOptClosed: "Tutup",
  aOptNotOpenYet: "Belum Buka",
  aOptHoliday: "Libur",
  aOptRelocated: "Pindah",
  aFeatured: "Unggulan",
  aRegular: "Reguler",
  aVerified: "Email Terverifikasi",
  aPending: "Menunggu",
  aApproved: "Disetujui",
  aRealData: "Data asli",
  aColName: "Nama",
  aColEmail: "Email",
  aColRole: "Peran",
  aColStand: "Stand",
  aColMerchantVerification: "Verifikasi Akun",
  aVerifyNow: "Verifikasi Email",
  aCategoryMgmt: "Manajemen Kategori ({n})",
  aNewCategoryPlaceholder: "Nama Kategori Baru",
  aAddCategory: "Tambah Kategori",
  aProductStockMonitoring: "Stok Produk ({n})",
  aAreas: "Kawasan Pasar ({n})",
  aAreaNamePlaceholder: "Masukkan nama kawasan baru",
  aCity: "Kota",
  aCenterLat: "Latitude",
  aCenterLng: "Longitude",
  aAddLocation: "Tambah Lokasi",
  aZoneStandCount: "{zones} Zona · {stands} Stand",
  aZoneMgmt: "Manajemen Zona Kawasan ({n})",
  aBoundaryTitle: "Batas Kawasan Resmi Sunmor",
  aAreaName: "Nama Kawasan",
  aPolygonCoords: "Koordinat Batas Area",
  aSaveBoundary: "Simpan Batas Area",
  aToastStandUpdateFail: "Gagal memperbarui stand {code}.",
  aToastStandUpdated: "Stand {code} diperbarui.",
  aConfirmDeleteStand: "Yakin ingin menghapus stand {code} beserta seluruh produknya?",
  aToastStandDeleted: "Stand {code} dihapus.",
  aToastStandDeleteFail: "Gagal menghapus stand {code}.",
  aToastUserUpdated: "Akun pengguna diperbarui.",
  aToastCategoryAdded: "Kategori baru ditambahkan.",
  aToastCategoryDeleted: "Kategori dihapus.",
  aToastCategoryDeleteFail: "Gagal menghapus kategori.",
  aToastZoneUpdated: "Zona Sunmor diperbarui.",
  aToastPolygonMin: "Polygon minimal harus berisi 3 koordinat [lat, lng].",
  aToastPolygonInvalid: "Format JSON koordinat polygon tidak valid.",
  aToastBoundarySaved: "Batas area Sunmor diperbarui!",
  aToastBoundaryFail: "Gagal menyimpan batas area.",
  aToastAreaAdded: "Kawasan \"{name}\" ditambahkan!",
  aToastAreaAddFail: "Gagal menambah lokasi.",
} as const;

export type DictKey = keyof typeof id;

const en: Record<DictKey, string> = {
  // Navigation
  navCatalog: "Booth Catalog",
  navMap: "Zone Map",
  navMapShort: "Map",
  navQuest: "Quest",
  navAbout: "About",
  navPrivacy: "Privacy Policy",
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
  menuQuestDesc: "Snack missions, stamps & story videos",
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
    "Catalog booths currently use demo sample data and are labeled \"Sample data\". Real merchant booths appear after admin approval.",
  footerCopyright: "© 2026 TitikLapak · Made for MSME booths across Jogja Sunmor.",
  footerHonest:
    "Opening status follows area schedules and the merchant's latest update.",

  // Home
  heroEyebrow: "Sunday Morning Market · Yogyakarta",
  heroTitle1: "At Sunmor?",
  heroTitle2: "Find your favorite booth",
  heroTitleAccent: "without wandering around.",
  heroDesc:
    "Find booth locations, menus, prices, opening hours, and walking routes across 6 Jogja Sunmor areas in one place.",
  findBooth: "Find a Booth",
  viewZoneMap: "View Zone Map",
  statLocations: "Sunmor areas in Jogja",
  statBooths: "booths in demo catalog",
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
    "Search booth names, favorite menus, categories, or stand codes across 6 Jogja Sunmor areas.",
  searchPlaceholderHome: "Search booth name, menu, or stand code...",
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
    "Every booth has a stand code and zone, making it easy to find and share with friends.",
  allBooths: "All booths →",
  openStatusEyebrow: "Opening Status",
  openNowCount: "{n} booths open now",
  openSundayTitle: "Booths open every weekend morning",
  openStatusDesc:
    "Opening status follows each area's schedule and the merchant's latest update.",
  noOpenBooth: "No booths are open right now",
  noOpenBoothDesc:
    "Jogja Sunmor areas generally open Sunday 06:00–12:00 WIB (Malioboro opens Sat & Sun 05:00–09:00 WIB). You can browse the catalog and map anytime.",
  statusFromSchedule:
    "Status is calculated from opening schedules and merchants' latest updates.",
  distanceFrom: "Distance calculated from {label}.",
  gpsActive: "your location",
  simSouthGate: "Lembah UGM gate",
  simDenied: "Lembah UGM gate area",
  sortNearest: "Sort by nearest",
  checkDistance: "Check distance from me",

  // Pasar Quest Banner & Page
  questBannerBadge: "MARKET EXPLORER",
  questBannerTitle: "Pasar Quest: Explore Jogja Sunmor!",
  questBannerDesc:
    "Get 4 random mission booths at the nearest Sunmor, collect stamps on site, then download your poster or video.",
  questBannerCta: "Open Pasar Quest →",
  questPageEyebrow: "MARKET EXPLORER",
  questPageTitle: "Pasar Quest",
  questPageDesc1:
    "Get 4 random mission booths at the nearest Sunmor, claim stamps when you arrive, and share your ",
  questPageDescStrong: "Sunmor Conqueror",
  questPageDesc2: " card on IG Stories & TikTok.",

  // Problem & Evidence + Merchants
  problemEyebrow: "Problem & Evidence",
  problemTitle: "Why TitikLapak was built",
  problemDesc:
    "Visitors at Jogja's Sunmor markets struggle to find booths in the crowd because exact locations, menus, prices, and opening status are scattered; merchants also struggle to be found by new customers. The evidence below comes from our survey and fieldwork — not made-up numbers.",
  respondents: "12 respondents",
  surveyTitle: "Sunmor visitor survey",
  surveyBody:
    "Our team survey of 11 visitors and 1 booth seller: 5 of 11 visitors have struggled to find a viral booth they saw on social media, 3 of 11 have cancelled a purchase because the booth could not be found, and interest in using a booth finder averaged 3.9 out of 5.",
  fillAfterSurvey: "Visitor survey · 27 December 2026",
  visitorVoice: "Visitor findings",
  visitorQuote:
    "5 of 11 visitors have struggled to find a viral booth they saw on social media, and 3 of 11 have cancelled a purchase because the booth could not be found.",
  merchantVoice: "The merchant side",
  merchantQuote:
    "One drinks seller we surveyed has traded for over 3 years, has no online promotion yet, and is willing to join an online booth page if it is free. They also agreed to have their booth photographed and its data shown.",
  fillAfterInterview: "Updated as field data comes in",
  verifiedNote:
    "Booths labeled \"Sample data\" are demo catalog entries for preview. Real vendor booths appear only after admin approval.",
  readFullStory: "Read the full story →",
  forMerchants: "For MSME Merchants",
  merchantCtaTitle: "Make your booth easy to find",
  merchantStep1: "Fill in booth details — business name, Sunmor area, category, zone, menu, prices, and hours.",
  merchantStep2:
    "Submission review — an admin checks your booth profile, photo, menu, and map pin before publishing it to the catalog.",
  merchantStep3:
    "Get a stand code — your booth appears in the catalog and map, ready to be found.",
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
  catalogSampleNotice:
    "Booths labeled \"Sample data\" are demo entries with illustrative photos. Real merchant booths appear after admin approval.",
  searchPlaceholderCatalog: "Search booth name, menu, or stand code...",
  all: "All",
  allAreas: "All Areas",
  allZones: "All Zones",
  allStatuses: "All Statuses",
  allPrices: "All Prices",
  startsUnder: "Under Rp{price}",
  sortCode: "Sort by stand code",
  sortCheap: "Lowest price",
  sortName: "Name A–Z",
  foundBooths: "{n} booths found",
  foundFor: " for “{q}”",
  resetFilter: "Reset filters",
  notFoundTitle: "No booth found yet",
  notFoundDesc:
    "Try another keyword or pick one of the popular categories below:",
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
  verifiedBoothBadge: "Admin Approved",
  unverifiedBoothBadge: "Pending Approval",
  sampleBoothBadge: "Sample data",
  notFoundBadge: "404 · Page Not Found",
  notFoundHeadline: "Looks like you wandered off the Sunmor path!",
  notFoundBody:
    "The page or booth code you are looking for does not exist, may have relocated, or the URL might be incorrect.",
  backHome: "Back to Home",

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
    "Our team survey of 11 visitors and 1 booth seller: 5 of 11 visitors have struggled to find a viral booth they saw on social media, 3 of 11 have cancelled a purchase because the booth could not be found, and interest in using a booth finder averaged 3.9 out of 5. The sample is still small, so we show these numbers as early findings.",
  visitorQuoteAbout:
    "5 of 11 visitors have struggled to find a viral booth they saw on social media, and 3 of 11 have cancelled a purchase because the booth could not be found.",
  merchantQuoteAbout:
    "One drinks seller we surveyed has traded for over 3 years, has no online promotion yet, and is willing to join an online booth page if it is free. They also agreed to have their booth photographed and its data shown.",
  dataMethod:
    "About booth data: the default catalog uses demo sample data labeled \"Sample data\". Real merchant-registered booths appear only after admin approval. Status and stock show when they were last updated.",
  howEyebrow: "How It Works",
  howTitle: "From the gate, straight to the booth",
  step1Title: "1. Find the stand code",
  step1Body:
    "Every booth has a unique stand code and corridor zone. Search directly by booth name, menu, category, or stand code.",
  step2Title: "2. Check schedule & status",
  step2Body:
    "Opening status is based on the booth's schedule and the merchant's latest update. Outside opening hours, it shows closed along with the next schedule.",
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
  emptyProductCatalog: "No menu items or products have been listed for this booth yet.",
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
  stampLoginRequired: "Log in to claim stamps",
  questLoginTitle: "Log In to Start Your Quest",
  questLoginDesc:
    "Your stamps are saved to your account, so you keep them even on a new phone.",

  // Saved Page (/saved)
  savedEyebrow: "YOUR FAVORITES",
  savedTitle: "Saved Booths",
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
  loginTitle: "Login",
  loginSubtitle: "Manage your MSME booth, saved favorites, and Sunmor stamps.",
  emailLabel: "Email",
  emailPlaceholder: "Enter your email",
  merchantEmailPlaceholder: "Enter your business email",
  passwordLabel: "Password",
  passwordPlaceholder: "Enter your password",
  registerPasswordPlaceholder: "Create a password (min. 6 characters)",
  rememberMe: "Remember me",
  showPassword: "Show password",
  hidePassword: "Hide password",
  loginFailed: "Login failed.",
  networkError: "A network error occurred.",
  noAccountYet: "Don't have an account?",
  registerHere: "Register",
  registerTitle: "Create Account",
  registerSubtitle: "",
  roleMerchantHint: "Manage open/closed status, menus, stock & map pin.",
  roleVisitorHint: "Save favorite booths & collect Pasar Quest stamps.",
  accountType: "Account Type",
  roleMerchant: "MSME Merchant",
  roleVisitor: "Visitor",
  fullNameLabel: "Full Name",
  fullNamePlaceholder: "Enter your full name",
  ownerNameLabel: "Owner / Manager Name",
  ownerNamePlaceholder: "Enter owner or manager name",
  merchantEmailLabel: "Business Email",
  visitorEmailPlaceholder: "Enter your email",
  whatsappLabel: "WhatsApp Number",
  whatsappPlaceholder: "Enter your active WhatsApp number",
  registerPrivacyPrefix: "By signing up, you agree to our",
  passwordMinLabel: "Password (min. 6 characters)",
  registerBtn: "Create Account",
  registerFailed: "Registration failed.",
  alreadyHaveAccount: "Already have an account?",
  loginHere: "Login",
  pwWeak: "Too short",
  pwFair: "Fair",
  pwStrong: "Strong",
  tryAgainIn: "Try again in",
  loadingAccount: "Loading account details...",
  notLoggedIn: "Not Logged In",
  notLoggedInDesc:
    "Log in to your TitikLapak account to view saved booths, mission stamps, or manage your MSME booth.",
  registerAccount: "Create Account",
  accountMenu: "Account Menu",
  adminConsole: "Admin Dashboard",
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
  noBoothMatch: "No matching booth found. Try another menu name, category, or stand code.",
  categoryCount: "Category ({n} booths)",
  boothStatus: "Booth status",
  sunmorZone: "Area Zone",
  outsideZone: "Outside Area Zones",
  gpsUnsupported: "Location unavailable. Using the area starting point.",
  gpsDeniedSim: "Location permission denied. Starting from {place}.",
  youAreHere: "You are here",
  liveGps: "Location Active",
  simulation: "Simulation",
  manual: "Manual",
  yourLocation: "Your location: {zone}",
  nearestBooth: "Nearest booth: {code} – {name}",
  boothList: "Booth list ({n})",
  legendOpen: "Open",
  legendNotOpenYet: "Not open yet",
  legendClosed: "Closed",
  legendOnBreak: "On break",
  legendMoved: "Moved",
  nearestShort: "nearest {code} ({n} m)",
  useMyGps: "Use my location",
  arrived: "You've arrived at the booth!",
  arrivedDesktop: "You've arrived at the booth!",
  walkingRoute: "Walking Route",
  calculating: "Calculating...",
  meters: "{n} meters",
  estimate: "Estimate: {duration}",
  walkway: " · Walking Path",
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
  // Merchant & admin dashboards
  dSaving: "Saving...",
  dSave: "Save",
  dCancel: "Cancel",
  dConnectionError: "Connection problem.",
  dStandWord: "Booths",
  mLoading: "Loading Merchant Dashboard...",
  mPanel: "MERCHANT DASHBOARD",
  mHello: "HELLO, {name}!",
  mNewStand: "New Booth",
  mRegisterNewStand: "Register a New MSME Booth",
  mStandCodePlaceholder: "Booth Code",
  mAutoStandCodeHint: "Booth code assigned by zone: {preview}",
  mBusinessName: "Enter booth / business name",
  mSaveNewStand: "Save New Booth",
  mNoStand: "You don't have a registered booth yet",
  mCreateFirstStand: "+ Create Your First Booth",
  mStandCode: "Booth Code",
  mPageVisits: "Page Visits",
  mActiveProducts: "Active Products",
  mMapStatus: "Status on Map",
  mView: "View",
  mStatusControl: "Booth Operating Status Control",
  mLastUpdate: "Updated {ago}. Map visibility also follows your opening hours.",
  mOperatingStatus: "Booth Operating Status",
  mStatusOpen: "Open Now",
  mStatusClosed: "Closed",
  mStatusNotOpenYet: "Not Open Yet",
  mStatusHoliday: "On Break",
  mStatusRelocated: "Relocated",
  mNotePlaceholder: "Write a short operating note for visitors",
  mUpdateNote: "Update Note",
  mOpenOutsideSchedule: "Manual status is set to {status}, but the map currently shows {shown} because it is outside opening hours ({schedule}).",
  mProductsStock: "Product & Stock Management ({n})",
  mProductsStockDesc: "Update product names, prices, photos, and stock quickly.",
  mAddProduct: "Add Product",
  mEditProduct: "Edit Product",
  mEditProductTitle: "Edit Product Details",
  mProductPhoto: "Product Photo",
  mStandPhoto: "Booth Photo",
  mUploadPhoto: "Choose Photo",
  mChangePhoto: "Change Photo",
  mUploadingPhoto: "Processing photo...",
  mPhotoHint: "Photos are compressed automatically for fast loading.",
  mEveryDay: "Every Day",
  mProductName: "Product Name",
  mPriceIdr: "Price (Rp)",
  mInitialStock: "Initial Stock",
  mShortDesc: "Short Description",
  mSaveProduct: "Save Product",
  mSoldOutBtn: "Sold Out",
  mDeleteProduct: "Delete Product",
  mProfileHours: "Booth Profile & Operating Hours",
  mStandName: "Booth Name",
  mOwnerName: "Owner Name",
  mBusinessDesc: "Business Description",
  mOpenDays: "Open Days",
  mOpenTime: "Opening Time",
  mCloseTime: "Closing Time",
  mCategory: "Category",
  mAreaZone: "Area Zone",
  mSaveStandChanges: "Save Booth Changes",
  mStandLocation: "Booth Location Point",
  mClickMapPin: "Tap the map to move your booth pin",
  mToastStatusFail: "Failed to update booth status.",
  mToastStatusOk: "Status {code} updated: {label}",
  mToastStatusConn: "Connection problem. Failed to update status.",
  mToastProfileFail: "Failed to save booth profile.",
  mToastProfileOk: "Booth profile & location saved!",
  mToastProfileConn: "Connection problem. Failed to save profile.",
  mToastStockFail: "Failed to update product stock.",
  mToastStockOk: "Product stock / price updated!",
  mToastStockConn: "Connection problem. Failed to update stock.",
  mToastProductAdded: "New product added!",
  mToastProductAddFail: "Failed to add product.",
  mToastProductSaved: "Product changes saved!",
  mToastProductEditFail: "Failed to save product changes.",
  mToastPhotoReady: "Photo ready to use!",
  mToastPhotoFail: "Failed to process photo.",
  mToastMinOneDay: "Select at least 1 opening day.",
  mConfirmDeleteProduct: "Delete product \"{name}\" from the menu?",
  mToastProductDeleteFail: "Failed to delete product.",
  mToastProductDeleted: "Product deleted.",
  mToastStandCreated: "Booth {code} is registered and waiting for admin approval.",
  mPendingApproval:
    "This booth is waiting for admin approval and is not visible to visitors yet. Meanwhile, complete its menu and opening hours.",
  mToastStandCreateFail: "Failed to create booth.",
  aLoading: "Loading Admin Dashboard...",
  aConsole: "TITIKLAPAK ADMIN",
  aMonitoring: "OVERVIEW",
  aOpenLiveMap: "Open Map",
  aTotalStands: "Total MSME Booths",
  aOpenNow: "{n} Open Now",
  aTotalProducts: "Total Products",
  aSoldOut: "{n} Sold Out",
  aRegisteredMerchants: "Registered Merchants",
  aNeedVerification: "{n} Booths Need Approval",
  aTotalVisits: "Total Booth Visits",
  aThisWeek: "All-time (real booths)",
  aTabStands: "Booths & Status",
  aTabUsers: "Merchants & Users",
  aTabCategories: "Categories & Stock",
  aTabMap: "Zones & Map Area",
  aColCode: "Code",
  aColStandName: "Booth Name",
  aColZone: "Zone",
  aColStatus: "Status",
  aColFeatured: "Featured",
  aColVerified: "Approval",
  aColAction: "Action",
  aManualStatus: "Manual status {code}",
  aOptOpen: "Open",
  aOptClosed: "Closed",
  aOptNotOpenYet: "Not Open Yet",
  aOptHoliday: "On Break",
  aOptRelocated: "Relocated",
  aFeatured: "Featured",
  aRegular: "Regular",
  aVerified: "Email Verified",
  aPending: "Pending",
  aApproved: "Approved",
  aRealData: "Real data",
  aColName: "Name",
  aColEmail: "Email",
  aColRole: "Role",
  aColStand: "Booths",
  aColMerchantVerification: "Account Verification",
  aVerifyNow: "Verify Email",
  aCategoryMgmt: "Category Management ({n})",
  aNewCategoryPlaceholder: "New Category Name",
  aAddCategory: "Add Category",
  aProductStockMonitoring: "Product Stock ({n})",
  aAreas: "Market Areas ({n})",
  aAreaNamePlaceholder: "Enter new area name",
  aCity: "City",
  aCenterLat: "Latitude",
  aCenterLng: "Longitude",
  aAddLocation: "Add Location",
  aZoneStandCount: "{zones} Zones · {stands} Booths",
  aZoneMgmt: "Area Zone Management ({n})",
  aBoundaryTitle: "Official Sunmor Area Boundary",
  aAreaName: "Area Name",
  aPolygonCoords: "Area Boundary Coordinates",
  aSaveBoundary: "Save Area Boundary",
  aToastStandUpdateFail: "Failed to update booth {code}.",
  aToastStandUpdated: "Booth {code} updated.",
  aConfirmDeleteStand: "Delete booth {code} and all its products?",
  aToastStandDeleted: "Booth {code} deleted.",
  aToastStandDeleteFail: "Failed to delete booth {code}.",
  aToastUserUpdated: "User account updated.",
  aToastCategoryAdded: "New category added.",
  aToastCategoryDeleted: "Category deleted.",
  aToastCategoryDeleteFail: "Failed to delete category.",
  aToastZoneUpdated: "Sunmor zone updated.",
  aToastPolygonMin: "Polygon must contain at least 3 [lat, lng] coordinates.",
  aToastPolygonInvalid: "Invalid polygon coordinate JSON format.",
  aToastBoundarySaved: "Sunmor area boundary updated!",
  aToastBoundaryFail: "Failed to save area boundary.",
  aToastAreaAdded: "Area \"{name}\" added!",
  aToastAreaAddFail: "Failed to add location.",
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
    .replace(/Jadwal belum valid/g, "Schedule not set")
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
export function LocationSchedule({
  slug,
  location,
}: {
  slug: string;
  location?: LocationRecordHint | null;
}) {
  const { lang } = useLanguage();
  const meta = getLocationMeta(slug, location);
  return <>{lang === "en" ? meta.scheduleEn : meta.scheduleId}</>;
}

/** Menampilkan catatan kawasan (jika ada) + deskripsi dalam bahasa aktif. */
export function LocationSummary({
  slug,
  fallbackDescription,
  location,
}: {
  slug: string;
  fallbackDescription: string;
  location?: LocationRecordHint | null;
}) {
  const { lang } = useLanguage();
  const meta = getLocationMeta(slug, location);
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
