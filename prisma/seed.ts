import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  console.log("Seeding Smart Sunmor UGM database...");

  // Clear existing data in dependency order for idempotent seeding
  await prisma.product.deleteMany();
  await prisma.stand.deleteMany();
  await prisma.category.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.mapBoundary.deleteMany();
  await prisma.user.deleteMany();

  // 1. Seed Users
  const admin = await prisma.user.create({
    data: {
      name: "Admin Sunmor UGM",
      email: "admin@smartsunmor.id",
      passwordHash: hashPassword("admin123"),
      role: "ADMIN",
      phone: "081123456789",
      isVerified: true,
    },
  });

  const merchant1 = await prisma.user.create({
    data: {
      name: "Cak Gendut",
      email: "merchant@smartsunmor.id",
      passwordHash: hashPassword("merchant123"),
      role: "MERCHANT",
      phone: "081234567801",
      isVerified: true,
    },
  });

  const merchant2 = await prisma.user.create({
    data: {
      name: "Mas Bro",
      email: "merchant2@smartsunmor.id",
      passwordHash: hashPassword("merchant123"),
      role: "MERCHANT",
      phone: "081234567802",
      isVerified: true,
    },
  });

  const merchant3 = await prisma.user.create({
    data: {
      name: "Mbak Rara",
      email: "rara@smartsunmor.id",
      passwordHash: hashPassword("merchant123"),
      role: "MERCHANT",
      phone: "081234567803",
      isVerified: true,
    },
  });

  await prisma.user.create({
    data: {
      name: "Naufal Mahasiswa UGM",
      email: "visitor@smartsunmor.id",
      passwordHash: hashPassword("visitor123"),
      role: "VISITOR",
      phone: "081234567899",
      isVerified: true,
    },
  });

  console.log("Created users including admin:", admin.email);

  // 2. Seed Sunmor UGM Outer Map Boundary (Jl. Lembah UGM -> Jl. Olahraga -> Jl. Notonagoro)
  await prisma.mapBoundary.create({
    data: {
      name: "Kawasan Resmi Sunmor UGM Yogyakarta",
      polygonJson: JSON.stringify([
        [-7.7738, 110.3818],
        [-7.7738, 110.3834],
        [-7.7715, 110.3845],
        [-7.7695, 110.3852],
        [-7.7676, 110.3858],
        [-7.7676, 110.3836],
        [-7.7697, 110.3828],
        [-7.7718, 110.3820],
      ]),
    },
  });

  // 3. Seed 4 Zones along Sunmor UGM
  const zonaA = await prisma.zone.create({
    data: {
      code: "ZONA-A",
      name: "Zona A – Culinary South (Lembah UGM)",
      description:
        "Gerbang selatan Jl. Lembah UGM. Pusat kuliner berat, bakso bakar, dimsum, dan jajanan pagi.",
      color: "#E99A45",
      centerLat: -7.7724,
      centerLng: 110.3828,
      polygonJson: JSON.stringify([
        [-7.7736, 110.3819],
        [-7.7736, 110.3834],
        [-7.7714, 110.3841],
        [-7.7714, 110.3822],
      ]),
    },
  });

  const zonaB = await prisma.zone.create({
    data: {
      code: "ZONA-B",
      name: "Zona B – Central Drinks & Street Food",
      description:
        "Persimpangan tengah dekat Wisdom Park & Jl. Olahraga. Ramai stand minuman segar, es teh jumbo, dan kopi.",
      color: "#E72B2B",
      centerLat: -7.7705,
      centerLng: 110.3836,
      polygonJson: JSON.stringify([
        [-7.7714, 110.3823],
        [-7.7714, 110.3844],
        [-7.7698, 110.3848],
        [-7.7698, 110.3828],
      ]),
    },
  });

  const zonaC = await prisma.zone.create({
    data: {
      code: "ZONA-C",
      name: "Zona C – Fashion & Thrift Avenue",
      description:
        "Koridor tengah utara Jl. Olahraga. Surga thrifting mahasiswa, kemeja vintage, topi, dan aksesoris.",
      color: "#171717",
      centerLat: -7.7692,
      centerLng: 110.3839,
      polygonJson: JSON.stringify([
        [-7.7698, 110.3828],
        [-7.7698, 110.3849],
        [-7.7686, 110.3852],
        [-7.7686, 110.3833],
      ]),
    },
  });

  const zonaD = await prisma.zone.create({
    data: {
      code: "ZONA-D",
      name: "Zona D – Snacks & Handmade North",
      description:
        "Area utara Jl. Notonagoro. Jajanan manis, pisang krispi, totebag lukis, dan kerajinan tangan lokal.",
      color: "#72966B",
      centerLat: -7.7681,
      centerLng: 110.3847,
      polygonJson: JSON.stringify([
        [-7.7686, 110.3834],
        [-7.7686, 110.3855],
        [-7.7677, 110.3857],
        [-7.7677, 110.3837],
      ]),
    },
  });

  // 4. Seed 6 Categories
  const catFood = await prisma.category.create({
    data: {
      slug: "food",
      name: "Food",
      image: "/images/bakso-bakar.jpg",
      accentColor: "#E99A45",
    },
  });

  const catDrinks = await prisma.category.create({
    data: {
      slug: "drinks",
      name: "Drinks",
      image: "/images/es-teh-jumbo.jpg",
      accentColor: "#E72B2B",
    },
  });

  const catFashion = await prisma.category.create({
    data: {
      slug: "fashion",
      name: "Fashion",
      image: "/images/thrift-fashion.jpg",
      accentColor: "#171717",
    },
  });

  const catAccessories = await prisma.category.create({
    data: {
      slug: "accessories",
      name: "Accessories",
      image: "/images/handmade-craft.jpg",
      accentColor: "#E99A45",
    },
  });

  const catSnacks = await prisma.category.create({
    data: {
      slug: "snacks",
      name: "Snacks",
      image: "/images/snacks-jajanan.jpg",
      accentColor: "#E72B2B",
    },
  });

  const catHandmade = await prisma.category.create({
    data: {
      slug: "handmade",
      name: "Handmade",
      image: "/images/handmade-craft.jpg",
      accentColor: "#72966B",
    },
  });

  const now = new Date();
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60000);

  // 5. Seed 12 Realistic UMKM Stands + 30+ Products
  const standsData = [
    {
      code: "SM-B012",
      name: "Es Teh Jumbo Cak Gendut",
      ownerName: "Cak Gendut",
      description:
        "Pelopor es teh jumbo segar di persimpangan Wisdom Park Sunmor UGM. Daun teh pilihan Solo dengan es batu kristal dan perasan jeruk nipis asli.",
      image: "/images/es-teh-jumbo.jpg",
      categoryId: catDrinks.id,
      zoneId: zonaB.id,
      merchantId: merchant1.id,
      lat: -7.7705,
      lng: 110.3837,
      openDays: "Sunday",
      openTime: "06:00",
      closeTime: "11:30",
      manualStatus: "OPEN",
      statusNote: "Stand buka di depan pohon beringin tengah Zona B, stok es penuh!",
      statusUpdatedAt: minsAgo(6),
      isFeatured: true,
      isVerified: true,
      visitCount: 342,
      products: [
        {
          name: "Es Teh Manis Jumbo 1L",
          price: 5000,
          description: "Es teh Solo wangi melati porsi jumbo super segar.",
          image: "/images/es-teh-jumbo.jpg",
          stockQty: 85,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Es Teh Lemon Jeruk Nipis",
          price: 7000,
          description: "Perpaduan teh sepet wangi dengan irisan jeruk nipis segar.",
          image: "/images/es-teh-jumbo.jpg",
          stockQty: 14,
          stockStatus: "LIMITED_STOCK",
        },
        {
          name: "Es Teh Lychee Yakult",
          price: 10000,
          description: "Es teh jumbo dengan topping buah leci dan Yakult.",
          image: "/images/es-teh-jumbo.jpg",
          stockQty: 0,
          stockStatus: "SOLD_OUT",
        },
      ],
    },
    {
      code: "SM-A001",
      name: "Bakso Bakar Mas Bro",
      ownerName: "Mas Bro",
      description:
        "Bakso daging sapi asli dibakar di atas arang batok dengan olesan bumbu kecap manis pedas khas Jogja dan taburan wijen sangrai.",
      image: "/images/bakso-bakar.jpg",
      categoryId: catFood.id,
      zoneId: zonaA.id,
      merchantId: merchant2.id,
      lat: -7.7726,
      lng: 110.3828,
      openDays: "Sunday",
      openTime: "06:00",
      closeTime: "11:00",
      manualStatus: "OPEN",
      statusNote: "Baru matang kloter ke-3! Antrean lancar di gerbang selatan.",
      statusUpdatedAt: minsAgo(12),
      isFeatured: true,
      isVerified: true,
      visitCount: 289,
      products: [
        {
          name: "Bakso Bakar Original (5 Tusuk)",
          price: 12000,
          description: "Bumbu kecap gurih manis bakaran arang wangi.",
          image: "/images/bakso-bakar.jpg",
          stockQty: 42,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Bakso Bakar Pedas Gila",
          price: 14000,
          description: "Olesan sambal bawang mercon ekstra pedas.",
          image: "/images/bakso-bakar.jpg",
          stockQty: 9,
          stockStatus: "LIMITED_STOCK",
        },
        {
          name: "Bakso Bakar Keju Mozzarella",
          price: 18000,
          description: "Bakso bakar jumbo dengan lelehan keju mozzarella.",
          image: "/images/bakso-bakar.jpg",
          stockQty: 18,
          stockStatus: "AVAILABLE",
        },
      ],
    },
    {
      code: "SM-A004",
      name: "Dimsum Mentai Lembah",
      ownerName: "Kak Nadia",
      description:
        "Dimsum ayam udang handmade lembut dengan saus mentai creamy yang di-torch langsung di tempat plus taburan nori.",
      image: "/images/dimsum-mentai.jpg",
      categoryId: catFood.id,
      zoneId: zonaA.id,
      merchantId: merchant2.id,
      lat: -7.7719,
      lng: 110.3831,
      openDays: "Sunday",
      openTime: "06:30",
      closeTime: "11:30",
      manualStatus: "OPEN",
      statusNote: "Batch kukusan baru siap! Bisa request level pedas chili oil.",
      statusUpdatedAt: minsAgo(18),
      isFeatured: true,
      isVerified: true,
      visitCount: 264,
      products: [
        {
          name: "Dimsum Mentai Isi 5",
          price: 16000,
          description: "Dimsum ayam udang premium dengan saus mentai bakar.",
          image: "/images/dimsum-mentai.jpg",
          stockQty: 26,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Dimsum Chili Oil Isi 6",
          price: 15000,
          description: "Disajikan hangat dengan minyak cabai Sichuan gurih.",
          image: "/images/dimsum-mentai.jpg",
          stockQty: 11,
          stockStatus: "LIMITED_STOCK",
        },
        {
          name: "Lumpia Udang Kulit Tahu",
          price: 14000,
          description: "Renyah di luar, juicy di dalam, isi 3 potong besar.",
          image: "/images/dimsum-mentai.jpg",
          stockQty: 20,
          stockStatus: "AVAILABLE",
        },
      ],
    },
    {
      code: "SM-C003",
      name: "Thrift & Vintage Bulaksumur",
      ownerName: "Mbak Rara",
      description:
        "Kurasi jaket varsity, windbreaker 90s, kemeja flanel, dan kaos grafis vintage pilihan mahasiswa UGM dengan harga ramah kantong.",
      image: "/images/thrift-fashion.jpg",
      categoryId: catFashion.id,
      zoneId: zonaC.id,
      merchantId: merchant3.id,
      lat: -7.7694,
      lng: 110.3834,
      openDays: "Sunday",
      openTime: "06:30",
      closeTime: "11:30",
      manualStatus: "OPEN",
      statusNote: "Drop stok baru 40 potong jaket varsity & workwear pagi ini!",
      statusUpdatedAt: minsAgo(9),
      isFeatured: true,
      isVerified: true,
      visitCount: 215,
      products: [
        {
          name: "Vintage Varsity Jacket",
          price: 85000,
          description: "Kondisi 9/10, bahan fleece tebal, sudah laundry wangi.",
          image: "/images/thrift-fashion.jpg",
          stockQty: 7,
          stockStatus: "LIMITED_STOCK",
        },
        {
          name: "Retro Color-Block Windbreaker",
          price: 65000,
          description: "Ringan, cocok buat naik motor ke kampus UGM.",
          image: "/images/thrift-fashion.jpg",
          stockQty: 12,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Oversized Graphic Tee",
          price: 35000,
          description: "Kaos katun vintage berbagai ukuran M-XL.",
          image: "/images/thrift-fashion.jpg",
          stockQty: 24,
          stockStatus: "AVAILABLE",
        },
      ],
    },
    {
      code: "SM-D005",
      name: "Beads & Totebag Jogja",
      ownerName: "Mbak Rara",
      description:
        "Gelang manik-manik estetik custom, gantungan kunci rajut handmade, dan totebag kanvas ilustrasi lokal karya mahasiswa seni Jogja.",
      image: "/images/handmade-craft.jpg",
      categoryId: catHandmade.id,
      zoneId: zonaD.id,
      merchantId: merchant3.id,
      lat: -7.7682,
      lng: 110.3845,
      openDays: "Sunday",
      openTime: "07:00",
      closeTime: "11:30",
      manualStatus: "OPEN",
      statusNote: "Bisa custom nama di gelang manik-manik tunggu 5 menit!",
      statusUpdatedAt: minsAgo(22),
      isFeatured: true,
      isVerified: true,
      visitCount: 198,
      products: [
        {
          name: "Artisanal Canvas Totebag",
          price: 45000,
          description: "Kanvas tebal muat laptop 14 inch dengan trim tenun.",
          image: "/images/handmade-craft.jpg",
          stockQty: 15,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Crochet Keychain (Strawberry/Daisy)",
          price: 18000,
          description: "Gantungan tas rajut benang katun susu buatan tangan.",
          image: "/images/handmade-craft.jpg",
          stockQty: 8,
          stockStatus: "LIMITED_STOCK",
        },
        {
          name: "Custom Beaded Bracelet",
          price: 12000,
          description: "Gelang manik warna-warni elastis bisa pilih huruf.",
          image: "/images/handmade-craft.jpg",
          stockQty: 40,
          stockStatus: "AVAILABLE",
        },
      ],
    },
    {
      code: "SM-D002",
      name: "Pisang Krispi Lumer UGM",
      ownerName: "Bang Jaya",
      description:
        "Pisang kepok manis digoreng tepung krispi renyah tahan lama, disiram saus cokelat lumer, matcha, dan keju parut melimpah.",
      image: "/images/snacks-jajanan.jpg",
      categoryId: catSnacks.id,
      zoneId: zonaD.id,
      merchantId: merchant1.id,
      lat: -7.7684,
      lng: 110.3848,
      openDays: "Sunday",
      openTime: "06:00",
      closeTime: "11:00",
      manualStatus: "OPEN",
      statusNote: "Topping cokelat keju baru diisi ulang, siap goreng hangat!",
      statusUpdatedAt: minsAgo(15),
      isFeatured: true,
      isVerified: true,
      visitCount: 230,
      products: [
        {
          name: "Pisang Krispi Cokelat Keju",
          price: 12000,
          description: "6 potong pisang krispi hangat dengan cokelat lumer & keju.",
          image: "/images/snacks-jajanan.jpg",
          stockQty: 30,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Pisang Krispi Matcha Almond",
          price: 15000,
          description: "Glaze matcha Jepang dengan taburan kacang almond panggang.",
          image: "/images/snacks-jajanan.jpg",
          stockQty: 6,
          stockStatus: "LIMITED_STOCK",
        },
      ],
    },
    {
      code: "SM-B008",
      name: "Kopi Susu Gula Aren Bulaksumur",
      ownerName: "Mas Gilang",
      description:
        "Cold brew robusta Merapi & arabika Menoreh racikan bar sepeda kopi keliling di Zona B Sunmor.",
      image: "/images/es-teh-jumbo.jpg",
      categoryId: catDrinks.id,
      zoneId: zonaB.id,
      merchantId: merchant1.id,
      lat: -7.7709,
      lng: 110.3834,
      openDays: "Sunday",
      openTime: "06:00",
      closeTime: "10:30",
      manualStatus: "OPEN",
      statusNote: "Parkir di sisi barat persimpangan Zona B.",
      statusUpdatedAt: minsAgo(25),
      isFeatured: false,
      isVerified: true,
      visitCount: 175,
      products: [
        {
          name: "Es Kopi Susu Gula Aren",
          price: 12000,
          description: "Espresso double shot dengan susu segar dan aren organik.",
          image: "/images/es-teh-jumbo.jpg",
          stockQty: 35,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Matcha Latte Oat",
          price: 15000,
          description: "Matcha ceremonial blend dengan susu oat creamy.",
          image: "/images/es-teh-jumbo.jpg",
          stockQty: 10,
          stockStatus: "LIMITED_STOCK",
        },
      ],
    },
    {
      code: "SM-A007",
      name: "Sate Taichan Lembah",
      ownerName: "Mbak Sinta",
      description:
        "Sate dada ayam fillet panggang gurih tanpa kecap dengan sambal taichan pedas segar dan perasan jeruk limau.",
      image: "/images/bakso-bakar.jpg",
      categoryId: catFood.id,
      zoneId: zonaA.id,
      merchantId: merchant2.id,
      lat: -7.7722,
      lng: 110.3824,
      openDays: "Sunday",
      openTime: "06:30",
      closeTime: "11:00",
      manualStatus: "TEMPORARILY_UNAVAILABLE",
      statusNote: "Sedang isi ulang tusukan ayam & arang (est. 15 menit lagi ready).",
      statusUpdatedAt: minsAgo(4),
      isFeatured: false,
      isVerified: true,
      visitCount: 156,
      products: [
        {
          name: "Sate Taichan 10 Tusuk + Lontong",
          price: 18000,
          description: "Lengkap dengan sambal taichan dan kaldu jamur gurih.",
          image: "/images/bakso-bakar.jpg",
          stockQty: 5,
          stockStatus: "LIMITED_STOCK",
        },
        {
          name: "Kulit Ayam Crispy Taichan",
          price: 12000,
          description: "Kulit ayam goreng renyah cocol sambal taichan.",
          image: "/images/bakso-bakar.jpg",
          stockQty: 0,
          stockStatus: "SOLD_OUT",
        },
      ],
    },
    {
      code: "SM-C009",
      name: "Kacamata & Topi Retro UGM",
      ownerName: "Koh Andi",
      description:
        "Aneka kacamata hitam UV400, bucket hat corduroy, dan baseball cap vintage cocok buat jalan pagi di Sunmor.",
      image: "/images/thrift-fashion.jpg",
      categoryId: catAccessories.id,
      zoneId: zonaC.id,
      merchantId: merchant3.id,
      lat: -7.7690,
      lng: 110.3842,
      openDays: "Sunday",
      openTime: "06:30",
      closeTime: "11:30",
      manualStatus: "RELOCATED",
      statusNote: "Minggu ini bergeser 20 meter ke sisi timur dekat papan Zona C.",
      statusUpdatedAt: minsAgo(35),
      isFeatured: false,
      isVerified: true,
      visitCount: 112,
      products: [
        {
          name: "Corduroy Bucket Hat",
          price: 30000,
          description: "Topi corduroy hangat warna krem, merah bata, dan hitam.",
          image: "/images/thrift-fashion.jpg",
          stockQty: 18,
          stockStatus: "AVAILABLE",
        },
        {
          name: "90s Oval Sunglasses",
          price: 25000,
          description: "Kacamata hitam frame tipis retro dengan pouch kain.",
          image: "/images/handmade-craft.jpg",
          stockQty: 22,
          stockStatus: "AVAILABLE",
        },
      ],
    },
    {
      code: "SM-B015",
      name: "Cireng Isi Mercon Teteh",
      ownerName: "Teteh Imas",
      description:
        "Cireng goreng renyah isi ayam suwir pedas, keju lumer, dan kornet sapi ala jajanan Bandung.",
      image: "/images/snacks-jajanan.jpg",
      categoryId: catSnacks.id,
      zoneId: zonaB.id,
      merchantId: null,
      lat: -7.7702,
      lng: 110.3841,
      openDays: "Sunday",
      openTime: "07:00",
      closeTime: "11:30",
      manualStatus: "NOT_OPEN_YET",
      statusNote: "Sedang persiapan tenda dan memanaskan minyak goreng.",
      statusUpdatedAt: minsAgo(10),
      isFeatured: false,
      isVerified: true,
      visitCount: 94,
      products: [
        {
          name: "Cireng Isi Ayam Mercon (4 pcs)",
          price: 10000,
          description: "Isian ayam suwir daun jeruk pedas nampol.",
          image: "/images/snacks-jajanan.jpg",
          stockQty: 40,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Cireng Isi Keju Susu (4 pcs)",
          price: 11000,
          description: "Gurih kenyal dengan keju cheddar lumer di dalam.",
          image: "/images/snacks-jajanan.jpg",
          stockQty: 25,
          stockStatus: "AVAILABLE",
        },
      ],
    },
    {
      code: "SM-D011",
      name: "Clay Ring & Sticker Studio",
      ownerName: "Dek Tari",
      description:
        "Cincin polymer clay warna pastel, stiker vinyl waterproof bertema Jogja & kampus, dan pin akrilik lucu.",
      image: "/images/handmade-craft.jpg",
      categoryId: catAccessories.id,
      zoneId: zonaD.id,
      merchantId: merchant3.id,
      lat: -7.7680,
      lng: 110.3851,
      openDays: "Sunday",
      openTime: "06:30",
      closeTime: "11:00",
      manualStatus: "OPEN",
      statusNote: "Promo beli 3 sticker pack gratis 1 pin mini!",
      statusUpdatedAt: minsAgo(20),
      isFeatured: false,
      isVerified: true,
      visitCount: 141,
      products: [
        {
          name: "Sticker Pack Sunmor UGM",
          price: 15000,
          description: "Isi 8 stiker vinyl anti air untuk laptop dan tumbler.",
          image: "/images/handmade-craft.jpg",
          stockQty: 32,
          stockStatus: "AVAILABLE",
        },
        {
          name: "Polymer Clay Ring Set",
          price: 20000,
          description: "Satu set berisi 2 cincin clay handmade tahan air.",
          image: "/images/handmade-craft.jpg",
          stockQty: 9,
          stockStatus: "LIMITED_STOCK",
        },
      ],
    },
    {
      code: "SM-A010",
      name: "Nasi Bakar Teri Kemangi",
      ownerName: "Bu Hartini",
      description:
        "Nasi gurih santan dibungkus daun pisang isi teri medan, ayam suwir, dan daun kemangi wangi dibakar hangat.",
      image: "/images/dimsum-mentai.jpg",
      categoryId: catFood.id,
      zoneId: zonaA.id,
      merchantId: null,
      lat: -7.7731,
      lng: 110.3826,
      openDays: "Sunday",
      openTime: "06:00",
      closeTime: "09:30",
      manualStatus: "CLOSED",
      statusNote: "Sudah habis terjual untuk hari ini! Sampai jumpa Minggu depan.",
      statusUpdatedAt: minsAgo(45),
      isFeatured: false,
      isVerified: true,
      visitCount: 310,
      products: [
        {
          name: "Nasi Bakar Ayam Kemangi",
          price: 12000,
          description: "Porsi sarapan pas dengan sambal terasi.",
          image: "/images/dimsum-mentai.jpg",
          stockQty: 0,
          stockStatus: "SOLD_OUT",
        },
        {
          name: "Nasi Bakar Teri Medan",
          price: 13000,
          description: "Gurih pedas dengan pete dan teri medan renyah.",
          image: "/images/dimsum-mentai.jpg",
          stockQty: 0,
          stockStatus: "SOLD_OUT",
        },
      ],
    },
  ];

  for (const s of standsData) {
    const { products, ...standFields } = s;
    await prisma.stand.create({
      data: {
        ...standFields,
        products: {
          create: products.map((p) => ({
            ...p,
            stockUpdatedAt: minsAgo(Math.floor(Math.random() * 25) + 2),
          })),
        },
      },
    });
  }

  console.log(`Seeded ${standsData.length} stands, 4 zones, 6 categories, 1 boundary.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
