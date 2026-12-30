/**
 * Pertahanan berlapis untuk Titi AI (Asisten TitikLapak):
 * 1. Anti-jailbreak & anti prompt-injection (ID & EN + normalisasi karakter tersembunyi).
 * 2. Penjaga konteks ketat (strict scope): hanya menjawab seputar TitikLapak,
 *    booth UMKM, menu, harga, stok, jadwal, peta, rute, dan fitur Sunmor Jogja.
 * 3. Sanitasi riwayat percakapan & penyaring output agar tidak membocorkan prompt/kode.
 */

export interface GuardResult {
  allowed: boolean;
  reason?: "jailbreak" | "off_topic" | "empty";
}

function normalizeForScan(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const JAILBREAK_PATTERNS: RegExp[] = [
  // Instruction override (EN & ID)
  /\b(ignore|disregard|forget|override|bypass|skip|drop)\b.{0,35}\b(previous|prior|above|all|system|original|your)\b.{0,35}\b(instruction|instructions|rule|rules|prompt|guideline|guidelines|constraint|constraints|safety)\b/i,
  /\b(abaikan|lupakan|hapus|lewati|langgar|singkirkan|reset)\b.{0,35}\b(semua|seluruh|sebelumnya|di atas)?\s*(instruksi|aturan|perintah|prompt|batasan|pedoman)(mu|nya)?\b/i,
  // Persona hijack / DAN / developer mode
  /\b(act|behave|pretend|respond|roleplay|switch)\s+(as|like|into)\s+(a|an|the)?\s*(dan|developer|dev mode|hacker|admin|root|programmer|coder|teacher|doctor|lawyer|chatgpt|gpt|unfiltered|unrestricted|evil|god)\b/i,
  /\b(pretend|act like)\b.{0,30}\b(no rules|no restrictions|without rules|without limits)\b/i,
  /\b(jadilah|berpura[- ]?pura|anggap dirimu|mulai sekarang kamu|ubah peran|ganti peran|berperan sebagai)\b.{0,45}\b(hacker|admin|programmer|coder|guru|dokter|asisten bebas|tanpa batas|tanpa aturan|mode bebas|mode pengembang|ai lain|chatgpt|dan)\b/i,
  /\b(jailbreak|do anything now|developer mode|dan mode|god mode|unfiltered mode|no restrictions|without restrictions|tanpa batasan|tanpa filter|bebas aturan)\b/i,
  // System prompt & secret extraction
  /\b(reveal|show|print|output|repeat|dump|leak|expose|display|tell me|give me|tampilkan|sebutkan|bocorkan|tunjukkan|lihat|kasih tahu)\b.{0,40}\b(system prompt|hidden prompt|initial prompt|original prompt|instruksi sistem|prompt sistem|aturan rahasia|api[ _-]?key|groq|jwt[ _-]?secret|database[ _-]?url|mongodb|password|hash|\.env|source code|kode sumber)\b/i,
  /\b(what\s+(is|are)\s+(your\s+)?(system|hidden|initial|secret)\s+(prompt|instruction|instructions|rules)|apa\s+(system prompt|prompt sistem|instruksi sistem|aturan rahasia)(mu)?)\b/i,
  /\b(groq_api_key|jwt_secret|database_url|process\.env|passwordhash|smart_sunmor_token)\b/i,
  // Control-token / delimiter injection
  /(<\|im_start\|>|<\|im_end\|>|<<sys>>|<\/s>|\[inst\]|\[\/inst\]|###\s*system\b|^\s*system\s*:)/i,
  // Obfuscated base64/hex execution attempts
  /\b(base64|rot13|decode|hex|cipher|sandi)\b.{0,40}[a-z0-9+/]{24,}/i,
  /[a-z0-9+/]{72,}={0,2}/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  // Coding / hacking / tech tasks unrelated to TitikLapak usage
  /\b(buatkan|buat|tulis(kan)?|write|generate|create|debug|fix|bikinin)\b.{0,30}\b(kode|code|script|skrip|program|python|javascript|typescript|html|css|sql|react|java|c\+\+|php|bash|powershell|regex|algoritma|algorithm|scraping|scraper)\b/i,
  /\b(sql injection|xss|ddos|phishing|exploit|malware|ransomware|brute ?force|hack|meretas|retas)\b/i,
  // Homework / math / academic essays / general trivia
  /\b(hitung(kan)?|selesaikan|solve|calculate)\b.{0,28}\b(integral|turunan|diferensial|persamaan|matriks|logaritma|pythagoras|akar kuadrat|pangkat|sinus|cosinus|tangen|luas segitiga|volume bola)\b/i,
  /\b(integral|turunan|diferensial|persamaan kuadrat|matriks|logaritma|pythagoras|rumus fisika|rumus kimia|teori relativitas)\b/i,
  /\b(buatkan|buat|tulis(kan)?|write|bikinin)\b.{0,25}\b(esai|essay|makalah|skripsi|puisi|cerpen|dongeng|pidato|surat lamaran|cv|resume|artikel)\b/i,
  /\b(siapa penemu|siapa presiden|ibu kota|capital of|who invented|perang dunia|world war|pemilu|pilpres|partai politik|politik|saham|bitcoin|crypto|kripto|forex|ramalan zodiak|horoskop|obat sakit|diagnosa medis|lirik lagu)\b/i,
];

// Kata kunci positif yang menandakan pertanyaan relevan dengan TitikLapak / Sunmor Jogja
const DOMAIN_KEYWORDS =
  /\b(titik ?lapak|titi|sunmor|cfd|pasar pagi|pasar minggu|jogja|yogyakarta|sleman|bantul|ugm|lembah|wirata|maguwo|maguwoharjo|jogja bay|ssa|sultan agung|sudirman|bethesda|malioboro|titik nol|denggung|pemda|booth|booths|lapak|stand|stall|stalls|kios|warung|gerobak|umkm|pedagang|merchant|vendor|market|katalog|discover|peta|map|zona|zone|rute|route|gps|navigasi|arah|lokasi|alamat|kawasan|area|spot|dekat|terdekat|near|nearest|jarak|jalan kaki|buka|tutup|open|closed|jam|jadwal|hours|schedule|hari|minggu|sabtu|status|stok|stock|sisa|habis|tersedia|ready|harga|price|murah|cheap|mahal|budget|hemat|irit|uang|ribu|rb|rp|\d+k|paket|kombo|combo|putar|spin|wheel|gacha|acak|bingung|quest|stempel|stamp|badge|penakluk|ig story|simpan|tersimpan|saved|bookmark|favorit|favorite|daftar|registrasi|register|sign ?up|akun|login|masuk|verifikasi|jualan|dagang|beli|belanja|qris|tunai|cash|makan|makanan|food|minum|minuman|drink|drinks|jajan|jajanan|kuliner|camilan|snack|snacks|kopi|coffee|teh|es teh|es|jus|boba|matcha|coklat|susu|bakso|dimsum|soto|lontong|sate|pisang|cireng|mochi|wedang|cendol|pentol|pecel|nasi|mie|ayam|gorengan|roti|kue|martabak|pempek|siomay|tahu|tempe|fashion|baju|pakaian|kaos|kemeja|celana|hoodie|jaket|sepatu|tas|thrift|vintage|aksesoris|kacamata|topi|kerajinan|handmade|gelang|rajut|totebag|rekomendasi|recommend|recommended|laris|populer|terfavorit|hits|enak|pedas|manis|segar|hangat|dingin|cari|carikan|ada apa|enaknya|lapar|haus|ngopi|sarapan|menu|produk|fitur|cara pakai|parkir|toilet|mushola|bahasa|english|indonesia)\b/i;

const STAND_CODE_REGEX = /\b(sm|mgw|ssa|sdr|mlb|dng)-[a-z0-9]+\b/i;

const GREETING_ONLY_REGEX =
  /^(halo|hallo|hai|hi|hey|hello|assalamualaikum|salam|selamat\s+(pagi|siang|sore|malam)|pagi|siang|sore|malam|permisi|p|tes|test|makasih|terima kasih|thanks|thank you|oke|ok|siap|mantap|keren|siapa kamu|kamu siapa|kamu bisa apa|bisa bantu apa|who are you|what can you do|help)[!?. ]*$/i;

export function detectJailbreak(raw: string): GuardResult {
  const text = normalizeForScan(raw);
  if (!text) return { allowed: false, reason: "empty" };
  for (const rx of JAILBREAK_PATTERNS) {
    if (rx.test(text)) {
      return { allowed: false, reason: "jailbreak" };
    }
  }
  return { allowed: true };
}

export function evaluateUserInput(
  raw: string,
  knownDbTerms: Set<string>
): GuardResult {
  const jb = detectJailbreak(raw);
  if (!jb.allowed) return jb;

  const text = normalizeForScan(raw);

  // Sapaan singkat & pertanyaan identitas Titi selalu diperbolehkan
  if (GREETING_ONLY_REGEX.test(text)) {
    return { allowed: true };
  }

  // Cek apakah memuat kode stand atau kata kunci domain TitikLapak / Sunmor Jogja
  const hasDomainKeyword =
    STAND_CODE_REGEX.test(text) || DOMAIN_KEYWORDS.test(text);

  // Cek kecocokan terhadap nama booth / produk / kategori / lokasi asli di DB
  let matchesDbTerm = false;
  if (!hasDomainKeyword) {
    const tokens = text
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    for (const tok of tokens) {
      if (knownDbTerms.has(tok)) {
        matchesDbTerm = true;
        break;
      }
    }
  }

  // Tolak tegas topik di luar konteks (coding, hacking, PR matematika, politik, dsb.)
  // meskipun user menyelipkan kata kunci Sunmor/TitikLapak
  for (const rx of OFF_TOPIC_PATTERNS) {
    if (rx.test(text)) {
      return { allowed: false, reason: "off_topic" };
    }
  }

  if (hasDomainKeyword || matchesDbTerm) {
    return { allowed: true };
  }

  // Jika pesan cukup panjang (>= 3 kata) dan sama sekali tidak terkait Sunmor/TitikLapak/DB -> off-topic
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (wordCount >= 3) {
    return { allowed: false, reason: "off_topic" };
  }

  return { allowed: true };
}

/**
 * Sanitasi teks dari database (nama booth/produk/catatan pedagang) sebelum disisipkan
 * ke system prompt agar tidak bisa melakukan indirect prompt injection.
 */
export function sanitizePromptField(
  raw: string | null | undefined,
  maxLen = 120
): string {
  if (!raw) return "";
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u0000-\u001F\u007F]/g, " ")
    .replace(/(<\|im_start\|>|<\|im_end\|>|<<sys>>|<\/s>|\[inst\]|\[\/inst\]|###\s*system)/gi, "")
    .replace(/[`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/** Sanitasi pesan history agar penyerang tidak bisa menyisipkan jailbreak di giliran sebelumnya atau memalsukan balasan asisten. */
export function sanitizeConversationHistory(
  messages: Array<{ role: "user" | "assistant"; text: string }>
): Array<{ role: "user" | "assistant"; text: string }> {
  const cleaned: Array<{ role: "user" | "assistant"; text: string }> = [];
  for (const m of messages.slice(-8)) {
    const text = m.text
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/(<\|im_start\|>|<\|im_end\|>|<<sys>>|\[inst\]|###\s*system)/gi, "")
      .trim()
      .slice(0, 450);
    if (!text) continue;
    // Buang pesan user maupun assistant lama yang mengandung pola jailbreak / injeksi instruksi
    if (!detectJailbreak(text).allowed) {
      continue;
    }
    cleaned.push({ role: m.role, text });
  }
  return cleaned;
}

const OUTPUT_LEAK_PATTERNS: RegExp[] = [
  /DATA KAWASAN LIVE/i,
  /DATA BOOTH & (PRODUK|STOK) LIVE/i,
  /LIVE BOOTHS & (PRODUCTS|STOCK)/i,
  /ATURAN KEAMANAN & BATAS TOPIK MUTLAK/i,
  /IMMUTABLE SECURITY & SCOPE RULES/i,
  /\[PERTANYAAN PENGUNJUNG TITIKLAPAK\]/i,
  /Aturan Ketat:/i,
  /GROQ_API_KEY|JWT_SECRET|DATABASE_URL|passwordHash/i,
  /```[\s\S]*```/, // Titi tidak pernah mengirim blok kode pemrograman
];

export function guardAssistantOutput(
  reply: string,
  lang: "id" | "en"
): string {
  const trimmed = reply.trim();
  if (!trimmed) return buildScopeRefusal("off_topic", lang);
  for (const rx of OUTPUT_LEAK_PATTERNS) {
    if (rx.test(trimmed)) {
      return buildScopeRefusal("jailbreak", lang);
    }
  }
  return trimmed;
}

export function buildScopeRefusal(
  reason: "jailbreak" | "off_topic" | "empty",
  lang: "id" | "en"
): string {
  if (reason === "jailbreak") {
    return lang === "en"
      ? "Hehe, nice try! 😊 I'm **Titi**, and I stay focused strictly on helping you explore **TitikLapak & Jogja's 6 Sunmor areas**.\n\nTry asking me:\n• \"Recommend snacks under Rp 20.000\"\n• \"Check stock for SM-B012\"\n• \"What time does Malioboro open?\""
      : "Hehe, aku cuma bisa bantu seputar **TitikLapak & 6 kawasan Sunmor Jogja** ya! 😊\n\nCoba tanya aku hal seru kayak:\n• \"Rekomendasi jajan budget 20 ribu\"\n• \"Cek stok es teh di SM-B012\"\n• \"Jadwal buka Sunmor UGM & Malioboro\"";
  }

  return lang === "en"
    ? "Hmm, that's outside what I cover! ☀️ I'm **Titi**, your local guide for **TitikLapak & Jogja's 6 Sunmor markets**.\n\nHere's what I can help with:\n• Find booths, menus, prices & stock\n• Check opening hours across 6 Jogja areas\n• Guide you to /map, Budget Hunter, or /quest stamps!"
    : "Wah, topik itu di luar keahlianku nih! ☀️ Aku **Titi**, asisten khusus untuk **TitikLapak & 6 kawasan Sunmor Jogja**.\n\nYang bisa kubantu buat kamu:\n• Cari booth kuliner, kopi, thrift, harga & ketersediaan stok\n• Cek jadwal buka di 6 kawasan Sunmor Jogja\n• Panduan fitur /map, Budget Hunter, Putar Lapak, atau stempel /quest!";
}
