"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type Lang = "id" | "en";

const id = {
  // Navigasi
  navCatalog: "Katalog Booth",
  navMap: "Peta Zona",
  navMapShort: "Peta",
  navAbout: "Tentang",
  navSaved: "Tersimpan",
  navSavedBooth: "Booth Tersimpan",
  navHome: "Beranda",
  navSearch: "Cari",
  navAccount: "Akun",
  login: "Masuk",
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
  language: "Bahasa",
  // Footer
  footerDesc:
    "Peta booth UMKM Sunmor UGM — katalog menu dan harga, kode stand, pembagian zona, status buka sesuai jadwal, dan estimasi rute jalan kaki.",
  footerSunday: "Minggu 06.00–11.30 WIB",
  footerExplore: "Jelajahi",
  footerMerchants: "Pedagang UMKM",
  footerMerchantLogin: "Masuk sebagai Pedagang",
  footerVerified:
    "Data booth ditampilkan setelah diverifikasi di lokasi, dengan izin pemilik.",
  footerCopyright: "© 2026 TitikLapak · Dibuat untuk UMKM booth Sunmor UGM.",
  footerHonest:
    "Status buka mengikuti jadwal dan update terakhir pedagang — bukan klaim real-time.",
  // Beranda
  heroEyebrow: "Pasar Minggu Pagi · Sunmor UGM",
  heroTitle1: "Lagi di Sunmor?",
  heroTitle2: "Temukan booth favoritmu",
  heroTitleAccent: "tanpa muter-muter.",
  heroDesc:
    "Info booth UMKM Sunmor selama ini tersebar: lokasi persisnya di mana, menunya apa, harganya berapa, dan masih buka atau tidak. TitikLapak memusatkannya dalam katalog berkode stand, pembagian zona, dan estimasi rute jalan kaki.",
  findBooth: "Cari Booth",
  viewZoneMap: "Lihat Peta Zona",
  statBooths: "booth Sunmor terdaftar",
  statZones: "zona A–D",
  statCategories: "kategori UMKM",
  sunday: "Minggu",
  zoneMapTitle: "Peta Zona Sunmor",
  openFullMap: "Buka peta penuh →",
  mapHint:
    "Klik marker kode stand untuk melihat detail booth, atau buka peta penuh untuk estimasi rute dari posisimu.",
  cravingTitle: "Lagi pengen apa pagi ini?",
  cravingDesc:
    "Cari pakai bahasa sehari-hari: makanan, minuman, pakaian, kopi, bakso, atau kode stand seperti SM-A001.",
  searchPlaceholderHome: "Contoh: makanan, es teh, thrift, SM-B012…",
  searchAria: "Cari booth, menu, atau kode stand",
  searchInSunmor: "Cari di Sunmor",
  popular: "Populer:",
  categoriesEyebrow: "Kategori UMKM",
  categoriesTitle: "Mau cari yang mana?",
  seeAllBooths: "Lihat semua booth →",
  boothUnit: "booth",
  featuredEyebrow: "Pilihan Minggu Ini",
  featuredTitle: "Karcis lapak favorit pengunjung",
  featuredDesc:
    "Setiap booth punya kode stand dan zona, jadi gampang dicari di lokasi dan gampang disebutkan ke teman: “ketemu di SM-B012, Zona B, ya.”",
  allBooths: "Semua booth →",
  openStatusEyebrow: "Status Buka",
  openNowCount: "{n} booth buka sekarang",
  openSundayTitle: "Booth buka setiap Minggu pagi",
  openStatusDesc:
    "Status dihitung dari jadwal buka tiap booth dan update terakhir pedagang — di luar jadwal, booth tampil tutup beserta jadwal berikutnya. Bukan klaim “real-time” yang tidak terbukti.",
  noOpenBooth: "Belum ada booth yang buka saat ini",
  noOpenBoothDesc:
    "Sunmor UGM buka setiap Minggu 06.00–11.30 WIB. Katalog dan peta tetap bisa dijelajahi untuk merencanakan kunjungan berikutnya.",
  statusFromSchedule: "Status dihitung dari jadwal buka dan update terakhir pedagang.",
  distanceFrom: "Jarak dihitung dari {label}.",
  gpsActive: "GPS aktif",
  simSouthGate: "simulasi gerbang selatan",
  simDenied: "simulasi zona A/B — izin lokasi ditolak",
  sortNearest: "Urutkan dari yang terdekat",
  checkDistance: "Cek jarak dari posisiku",
  problemEyebrow: "Masalah & Bukti",
  problemTitle: "Kenapa TitikLapak dibuat",
  problemDesc:
    "Pengunjung Sunmor kesulitan menemukan booth yang dicari di tengah keramaian karena lokasi persis, menu, harga, dan status buka tersebar dan tidak terpusat; pedagang pun sulit ditemukan pelanggan baru. Bagian bukti di bawah diisi dari survei dan turun lapangan tim — bukan angka karangan.",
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
    "Data booth pilot diverifikasi langsung di lokasi pada [tanggal turun lapangan]: nama booth, menu, harga, zona/kode stand, patokan, dan kontak dicatat dengan izin pemilik.",
  readFullStory: "Baca cerita lengkapnya →",
  forMerchants: "Untuk Pedagang UMKM",
  merchantCtaTitle: "Booth-mu biar gampang ditemukan",
  merchantStep1: "1. Isi data booth — nama, kategori, zona, menu dan harga, jam buka, kontak.",
  merchantStep2:
    "2. Verifikasi di lokasi — tim mencocokkan data dan memotret tampak depan booth sebagai patokan, dengan izinmu.",
  merchantStep3:
    "3. Dapat kode stand — booth tampil di katalog dan peta, siap ditemukan pengunjung.",
  freePilot: "Gratis selama masa pilot Sunmor UGM.",
  roadmapEyebrow: "Roadmap Kawasan",
  roadmapTitle: "Pilot: Sunmor UGM",
  roadmapDesc:
    "Kami mulai dari satu kawasan supaya datanya benar-benar terverifikasi. Kawasan berikutnya menyusul setelah pilot berjalan.",
  activeBooths: "Aktif · {n} booth",
  comingSoon: "Segera hadir",
  exploreSunmorMap: "Jelajahi peta Sunmor",
  // Katalog
  catalogEyebrow: "Katalog Booth UMKM",
  catalogTitle: "Cari booth di Sunmor, tanpa muter-muter",
  catalogDesc:
    "Jelajahi booth UMKM dengan kode stand, zona, menu dan harga, serta status buka yang mengikuti jadwal. Cari pakai bahasa sehari-hari: makanan, minuman, pakaian, kopi, atau kode seperti SM-A001.",
  searchPlaceholderCatalog:
    "Cari makanan, minuman, pakaian, kopi, atau kode stand SM-A001…",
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
    "Sunday Morning (Sunmor) UGM mempertemukan ratusan pedagang UMKM dengan mahasiswa dan masyarakat di sepanjang Jl. Lembah UGM, Jl. Olahraga, hingga Jl. Notonagoro. Tapi info booth tersebar: pengunjung sering muter-muter mencari booth yang dicari, tidak tahu menu dan harganya, dan tidak yakin booth-nya masih buka. Pedagang pun sulit ditemukan pelanggan baru.",
  aboutDesc2:
    "TitikLapak memusatkan info itu dalam katalog berkode stand, pembagian zona, status buka sesuai jadwal, dan estimasi rute jalan kaki — dimulai dari satu pilot konkret: UMKM booth Sunmor UGM.",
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
    "Lihat posisi booth di peta zona Sunmor UGM dan estimasi rute jalan kaki menuju booth tujuan, lengkap dengan patokan lokasinya.",
  ctaTitle: "Siap menjelajahi Sunmor UGM?",
  ctaDesc:
    "Buka katalog booth, jelajahi peta zona, atau daftarkan booth UMKM-mu untuk pilot Sunmor. Gratis selama masa pilot.",
  // Peta
  mapLoading: "Memuat peta Sunmor...",
  mapEyebrow: "PETA DIGITAL SUNMOR UGM",
  mapTitle: "Jelajahi & Navigasi",
  mapSearchPlaceholder: "Cari booth, produk, atau kode (SM-B012)...",
  filter: "Filter",
  allLocations: "Semua Lokasi",
  useGps: "Gunakan GPS",
  simulateSunmor: "Simulasi Sunmor",
  pickManual: "Pilih Posisi Manual",
  clickMap: "Klik Peta...",
  noBoothMatch: "Tidak ada booth yang cocok. Coba kata lain, misalnya “kopi” atau kode stand.",
  categoryCount: "Kategori ({n} booth)",
  boothStatus: "Status booth",
  sunmorZone: "Zona Sunmor",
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
  startNavigation: "Mulai Navigasi",
  menuStock: "Menu & Stok",
  navigateHere: "Navigasi ke Sini",
  stop: "Hentikan",
  moveStep: "Maju →",
  minutesWalk: "{n} menit jalan kaki",
  oneMinute: "1 mnt",
  updated: "Update {ago}",
} as const;

export type DictKey = keyof typeof id;

const en: Record<DictKey, string> = {
  navCatalog: "Booth Catalog",
  navMap: "Zone Map",
  navMapShort: "Map",
  navAbout: "About",
  navSaved: "Saved",
  navSavedBooth: "Saved Booths",
  navHome: "Home",
  navSearch: "Search",
  navAccount: "Account",
  login: "Log in",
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
  language: "Language",
  footerDesc:
    "A map of MSME booths at Sunmor UGM — menus and prices, stand codes, zones, schedule-based opening status, and walking route estimates.",
  footerSunday: "Sundays 06.00–11.30 WIB",
  footerExplore: "Explore",
  footerMerchants: "MSME Merchants",
  footerMerchantLogin: "Log in as a Merchant",
  footerVerified:
    "Booth data is shown after on-site verification, with the owner's permission.",
  footerCopyright: "© 2026 TitikLapak · Made for MSME booths at Sunmor UGM.",
  footerHonest:
    "Opening status follows the schedule and the merchant's latest update — not a real-time claim.",
  heroEyebrow: "Sunday Morning Market · Sunmor UGM",
  heroTitle1: "At Sunmor?",
  heroTitle2: "Find your favorite booth",
  heroTitleAccent: "without wandering around.",
  heroDesc:
    "Booth information at Sunmor used to be scattered: where exactly it is, what's on the menu, how much it costs, and whether it's still open. TitikLapak brings it together in a catalog with stand codes, zones, and walking route estimates.",
  findBooth: "Find a Booth",
  viewZoneMap: "View Zone Map",
  statBooths: "Sunmor booths listed",
  statZones: "zones A–D",
  statCategories: "MSME categories",
  sunday: "Sunday",
  zoneMapTitle: "Sunmor Zone Map",
  openFullMap: "Open full map →",
  mapHint:
    "Tap a stand-code marker to see booth details, or open the full map for a route estimate from your position.",
  cravingTitle: "What are you craving this morning?",
  cravingDesc:
    "Search in everyday words: food, drinks, clothes, coffee, bakso, or a stand code like SM-A001.",
  searchPlaceholderHome: "Try: food, iced tea, thrift, SM-B012…",
  searchAria: "Search booths, menus, or stand codes",
  searchInSunmor: "Search Sunmor",
  popular: "Popular:",
  categoriesEyebrow: "MSME Categories",
  categoriesTitle: "What are you looking for?",
  seeAllBooths: "See all booths →",
  boothUnit: "booths",
  featuredEyebrow: "This Week's Picks",
  featuredTitle: "Visitors' favorite stall tickets",
  featuredDesc:
    "Every booth has a stand code and zone, so it's easy to find on site and easy to tell a friend: “meet me at SM-B012, Zone B.”",
  allBooths: "All booths →",
  openStatusEyebrow: "Opening Status",
  openNowCount: "{n} booths open now",
  openSundayTitle: "Booths open every Sunday morning",
  openStatusDesc:
    "Status is calculated from each booth's schedule and the merchant's latest update — outside opening hours, booths show as closed with their next schedule. No unproven “real-time” claims.",
  noOpenBooth: "No booths are open right now",
  noOpenBoothDesc:
    "Sunmor UGM opens every Sunday 06.00–11.30 WIB. You can still browse the catalog and map to plan your next visit.",
  statusFromSchedule:
    "Status is calculated from opening schedules and merchants' latest updates.",
  distanceFrom: "Distance calculated from {label}.",
  gpsActive: "active GPS",
  simSouthGate: "simulated south gate",
  simDenied: "simulated Zone A/B — location permission denied",
  sortNearest: "Sort by nearest",
  checkDistance: "Check distance from me",
  problemEyebrow: "Problem & Evidence",
  problemTitle: "Why TitikLapak was built",
  problemDesc:
    "Sunmor visitors struggle to find the booth they want in the crowd because exact locations, menus, prices, and opening status are scattered; merchants also struggle to be found by new customers. The evidence below comes from our survey and fieldwork — not made-up numbers.",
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
    "Pilot booth data is verified on site on [fieldwork date]: booth name, menu, prices, zone/stand code, landmarks, and contact recorded with the owner's permission.",
  readFullStory: "Read the full story →",
  forMerchants: "For MSME Merchants",
  merchantCtaTitle: "Make your booth easy to find",
  merchantStep1: "1. Fill in booth details — name, category, zone, menu and prices, opening hours, contact.",
  merchantStep2:
    "2. On-site verification — our team checks the data and photographs your booth front as a landmark, with your permission.",
  merchantStep3:
    "3. Get a stand code — your booth appears in the catalog and map, ready to be found.",
  freePilot: "Free during the Sunmor UGM pilot.",
  roadmapEyebrow: "Area Roadmap",
  roadmapTitle: "Pilot: Sunmor UGM",
  roadmapDesc:
    "We start with one area so the data is genuinely verified. More areas follow once the pilot is running.",
  activeBooths: "Active · {n} booths",
  comingSoon: "Coming soon",
  exploreSunmorMap: "Explore the Sunmor map",
  catalogEyebrow: "MSME Booth Catalog",
  catalogTitle: "Find booths at Sunmor, without wandering",
  catalogDesc:
    "Browse MSME booths with stand codes, zones, menus and prices, and schedule-based opening status. Search in everyday words: food, drinks, clothes, coffee, or a code like SM-A001.",
  searchPlaceholderCatalog: "Search food, drinks, clothes, coffee, or stand code SM-A001…",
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
  catFood: "Food",
  catDrinks: "Drinks",
  catSnacks: "Snacks",
  catFashion: "Fashion",
  catAccessories: "Accessories",
  catHandmade: "Handmade",
  aboutEyebrow: "Problem & Evidence",
  aboutTitle1: "Sunmor is crowded, booths are hard to find.",
  aboutTitleAccent: " That's the problem.",
  aboutDesc1:
    "Sunday Morning (Sunmor) UGM brings together hundreds of MSME merchants with students and the public along Jl. Lembah UGM, Jl. Olahraga, and Jl. Notonagoro. But booth information is scattered: visitors wander around looking for the booth they want, don't know its menu or prices, and aren't sure it's still open. Merchants also struggle to be found by new customers.",
  aboutDesc2:
    "TitikLapak brings that information together in a catalog with stand codes, zones, schedule-based opening status, and walking route estimates — starting with one concrete pilot: MSME booths at Sunmor UGM.",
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
    "See the booth's position on the Sunmor UGM zone map with a walking route estimate and location landmarks.",
  ctaTitle: "Ready to explore Sunmor UGM?",
  ctaDesc:
    "Open the booth catalog, explore the zone map, or register your MSME booth for the Sunmor pilot. Free during the pilot.",
  mapLoading: "Loading the Sunmor map...",
  mapEyebrow: "SUNMOR UGM DIGITAL MAP",
  mapTitle: "Explore & Navigate",
  mapSearchPlaceholder: "Search booths, products, or codes (SM-B012)...",
  filter: "Filter",
  allLocations: "All Locations",
  useGps: "Use GPS",
  simulateSunmor: "Simulate Sunmor",
  pickManual: "Pick Position Manually",
  clickMap: "Click the Map...",
  noBoothMatch: "No matching booth. Try another word, like “coffee”, or a stand code.",
  categoryCount: "Category ({n} booths)",
  boothStatus: "Booth status",
  sunmorZone: "Sunmor Zone",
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
  startNavigation: "Start Navigation",
  menuStock: "Menu & Stock",
  navigateHere: "Navigate Here",
  stop: "Stop",
  moveStep: "Move →",
  minutesWalk: "{n} min walk",
  oneMinute: "1 min",
  updated: "Updated {ago}",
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
