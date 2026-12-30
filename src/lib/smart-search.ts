/**
 * Mesin pencarian pintar TitikLapak (ID & EN):
 * - Bebas bocor kategori (pencarian "es teh" hanya menampilkan booth yang benar-benar menjual es teh,
 *   tidak lagi bocor ke soto/aksesoris/fashion).
 * - Toleran typo & ejaan tidak baku (Damerau-Levenshtein + normalisasi huruf berulang +
 *   frasa tanpa spasi seperti "esteh" -> "es teh", "basko"/"baso" -> "bakso", "dinsum" -> "dimsum").
 * - Peringkat relevansi berbobot (kode stand > nama menu/booth > kategori > lokasi > deskripsi > fuzzy).
 * - Saran otomatis ("Maksud kamu...?" + live autocomplete menu/booth/kategori).
 */

export interface SearchableStand {
  code: string;
  name: string;
  ownerName?: string;
  description?: string;
  category: { name: string; slug: string };
  zone: { code: string; name: string };
  location?: { slug?: string; name: string } | null;
  products?: Array<{ name: string }>;
}

export interface SearchMatchResult<T extends SearchableStand> {
  items: T[];
  usedFuzzy: boolean;
  usedPartialFallback: boolean;
  suggestedQuery: string | null;
  relatedTerms: string[];
}

export interface SearchSuggestion {
  type: "product" | "stand" | "category" | "location";
  label: string;
  sublabel?: string;
  query: string;
  standCode?: string;
  categorySlug?: string;
}

/** Kata kunci kategori yang HANYA dicocokkan dengan `stand.category.slug` yang sesuai. */
const CATEGORY_TERMS_BY_SLUG: Record<string, string[]> = {
  food: [
    "makanan",
    "makan",
    "kuliner",
    "sarapan",
    "lauk",
    "berat",
    "food",
    "foods",
    "meal",
    "meals",
  ],
  drinks: [
    "minuman",
    "minum",
    "segar",
    "haus",
    "ngopi",
    "drink",
    "drinks",
    "beverage",
    "beverages",
  ],
  snacks: [
    "camilan",
    "cemilan",
    "jajan",
    "jajanan",
    "snack",
    "snacks",
    "gorengan",
  ],
  fashion: [
    "fashion",
    "pakaian",
    "baju",
    "busana",
    "outfit",
    "clothes",
    "clothing",
    "apparel",
  ],
  accessories: [
    "aksesoris",
    "aksesori",
    "accessories",
    "accessory",
    "pernak-pernik",
  ],
  handmade: [
    "kerajinan",
    "handmade",
    "craft",
    "kriya",
    "souvenir",
    "suvenir",
    "oleh",
  ],
};

/** Sinonim bahasa sehari-hari/bilingual yang valid (bukan typo, dan BUKAN memperluas ke kategori umum). */
const SYNONYM_ALIASES: Record<string, string[]> = {
  teh: ["teh", "tea"],
  tea: ["teh", "tea"],
  es: ["es", "ice", "iced"],
  ice: ["es", "ice", "iced"],
  iced: ["es", "ice", "iced"],
  kopi: ["kopi", "coffee"],
  coffee: ["kopi", "coffee"],
  cendol: ["cendol", "dawet"],
  dawet: ["dawet", "cendol"],
  jahe: ["jahe", "wedang"],
  bakso: ["bakso", "baso"],
  baso: ["bakso", "baso"],
  crispy: ["crispy", "krispi"],
  krispi: ["krispi", "crispy"],
  mie: ["mie", "mi"],
  mi: ["mi", "mie"],
  pecel: ["pecel", "lotek"],
  thrift: ["thrift", "vintage"],
  kaos: ["kaos", "kaus"],
  kaus: ["kaos", "kaus"],
  hijab: ["hijab", "jilbab", "kerudung"],
  jilbab: ["hijab", "jilbab", "kerudung"],
  kerudung: ["hijab", "jilbab", "kerudung"],
  totebag: ["totebag", "tote"],
  maguwo: ["maguwoharjo", "maguwo"],
  sudirman: ["sudirman", "bethesda"],
};

/** Pemetaan khusus ejaan salah ketik / tidak baku -> kata baku (memicu saran "Maksud kamu..."). */
const TYPO_ALIASES: Record<string, string[]> = {
  the: ["teh"],
  coffe: ["kopi", "coffee"],
  cofee: ["kopi", "coffee"],
  cofi: ["kopi", "coffee"],
  kofi: ["kopi", "coffee"],
  kopy: ["kopi"],
  macha: ["matcha"],
  mactha: ["matcha"],
  basko: ["bakso"],
  dimsam: ["dimsum"],
  dinsum: ["dimsum"],
  dimsun: ["dimsum"],
  mentay: ["mentai"],
  moci: ["mochi"],
  mochy: ["mochi"],
  crispi: ["crispy", "krispi"],
  krispy: ["krispi", "crispy"],
  sot: ["soto"],
  sotto: ["soto"],
  crofle: ["croffle"],
  kabab: ["kebab"],
  trift: ["thrift", "vintage"],
  thrif: ["thrift", "vintage"],
  seken: ["thrift", "vintage"],
  second: ["thrift", "vintage"],
  maliboro: ["malioboro"],
  maliobor: ["malioboro"],
  dengung: ["denggung"],
};

function getTokenVariants(rawTok: string): Array<{ word: string; isTypoRewrite: boolean }> {
  const tok = collapseRepeats(rawTok, 2);
  const collapsed1 = collapseRepeats(rawTok, 1);
  const hadExcessRepeats = tok !== rawTok;
  const seen = new Set<string>();
  const out: Array<{ word: string; isTypoRewrite: boolean }> = [];

  const add = (word: string, isTypoRewrite: boolean) => {
    if (!word || seen.has(word)) return;
    seen.add(word);
    out.push({ word, isTypoRewrite });
  };

  add(tok, hadExcessRepeats);
  if (collapsed1 !== tok) {
    add(collapsed1, true);
  }
  for (const w of SYNONYM_ALIASES[tok] ?? []) {
    add(w, hadExcessRepeats);
  }
  for (const w of SYNONYM_ALIASES[collapsed1] ?? []) {
    add(w, collapsed1 !== rawTok);
  }
  for (const w of TYPO_ALIASES[tok] ?? []) {
    add(w, true);
  }
  for (const w of TYPO_ALIASES[collapsed1] ?? []) {
    add(w, true);
  }

  return out;
}

/** Cek kecocokan frasa utuh berbasis batas kata ("es" cocok dengan "es teh", TIDAK dengan "aksesoris"/"kremes"). */
function hasWholePhrase(haystackNorm: string, phraseNorm: string): boolean {
  if (!haystackNorm || !phraseNorm) return false;
  return ` ${haystackNorm} `.includes(` ${phraseNorm} `);
}

/** Cek awalan frasa di batas kata untuk autocomplete ("es t" cocok "es teh", "es" TIDAK cocok "aksesoris"). */
function hasWordPrefix(haystackNorm: string, prefixNorm: string): boolean {
  if (!haystackNorm || !prefixNorm) return false;
  return ` ${haystackNorm}`.includes(` ${prefixNorm}`);
}

/** Frasa gabungan yang sering diketik tanpa spasi oleh pengguna HP. */
const COMPOUND_SPLITS: Record<string, string> = {
  esteh: "es teh",
  esjeruk: "es jeruk",
  eskopi: "es kopi",
  escendol: "es cendol",
  esbuah: "es buah",
  esmatcha: "es matcha",
  baksobakar: "bakso bakar",
  basobakar: "bakso bakar",
  dimsummentai: "dimsum mentai",
  lontongsayur: "lontong sayur",
  sotoayam: "soto ayam",
  nasigoreng: "nasi goreng",
  mieayam: "mie ayam",
  sateayam: "sate ayam",
  pisangkrispi: "pisang krispi",
  pisangcrispy: "pisang krispi",
  kuebalok: "kue balok",
  wedangjahe: "wedang jahe",
  totebag: "tote bag",
  kopisusu: "kopi susu",
};

const STOP_WORDS = new Set([
  "di",
  "ke",
  "dari",
  "yang",
  "dan",
  "atau",
  "yg",
  "dong",
  "nih",
  "ya",
  "mau",
  "cari",
  "beli",
]);

/** Normalisasi dasar teks pencarian (huruf kecil, buang tanda baca, rapikan spasi). */
export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Runtuhkan huruf berulang berlebihan ("teeeh" -> "teh", "kopiii" -> "kopi"). */
function collapseRepeats(word: string, maxRepeat = 1): string {
  if (maxRepeat === 1) {
    return word.replace(/([a-z])\1+/g, "$1");
  }
  return word.replace(/([a-z])\1{2,}/g, "$1");
}

function tokenize(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  const rawTokens = norm.split(/[\s-]+/).filter(Boolean);
  return rawTokens;
}

/**
 * Damerau-Levenshtein distance (mendukung substitusi, hapus, tambah, dan tukar 2 huruf bersebelahan
 * seperti "basko" -> "bakso", "teh" <-> "the", "mactha" -> "matcha").
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

/** Batas jarak edit aman berdasarkan panjang kata (mencegah false positive seperti "kopi" vs "topi"). */
function fuzzyDistanceIfMatch(queryTok: string, targetTok: string): number | null {
  const q = collapseRepeats(queryTok, 1);
  const t = collapseRepeats(targetTok, 1);
  if (q === t) return 0;

  const minLen = Math.min(q.length, t.length);
  if (minLen < 4) return null;

  // Untuk kata 4 huruf, wajib huruf pertama sama agar "kopi" tidak cocok dengan "topi" atau "soto" dengan "foto"
  if (q.length === 4 || t.length === 4) {
    if (q[0] !== t[0]) return null;
    const dist = damerauLevenshtein(q, t);
    return dist <= 1 ? dist : null;
  }

  // Untuk kata 5 huruf, toleransi edit 1 (atau 2 bila huruf awal sama dan panjang >= 6)
  const dist = damerauLevenshtein(q, t);
  if (minLen === 5) {
    return dist <= 1 ? dist : null;
  }

  // Panjang >= 6 (mis. "dimsum", "martabak", "malioboro", "maguwoharjo")
  const maxAllowed = q[0] === t[0] ? 2 : 1;
  return dist <= maxAllowed ? dist : null;
}

interface IndexedStand<T extends SearchableStand> {
  stand: T;
  codeNorm: string;
  codeCompact: string;
  nameNorm: string;
  nameCompact: string;
  nameTokens: string[];
  productNorms: string[];
  productCompacts: string[];
  productTokens: string[];
  categorySlug: string;
  categoryTokens: string[];
  areaNorm: string;
  areaTokens: string[];
  descTokens: string[];
}

function buildIndex<T extends SearchableStand>(stands: T[]): IndexedStand<T>[] {
  return stands.map((stand) => {
    const codeNorm = normalizeText(stand.code);
    const nameNorm = normalizeText(stand.name);
    const productNorms = (stand.products ?? []).map((p) => normalizeText(p.name));
    const categorySlug = stand.category.slug.toLowerCase();
    const catAliases = CATEGORY_TERMS_BY_SLUG[categorySlug] ?? [];
    const categoryTokens = Array.from(
      new Set([
        ...tokenize(stand.category.name),
        ...tokenize(categorySlug),
        ...catAliases,
      ])
    );
    const areaNorm = normalizeText(
      `${stand.location?.name ?? ""} ${stand.location?.slug ?? ""} ${stand.zone.code} ${stand.zone.name}`
    );
    const descNorm = normalizeText(
      `${stand.description ?? ""} ${stand.ownerName ?? ""}`
    );

    return {
      stand,
      codeNorm,
      codeCompact: codeNorm.replace(/[\s-]+/g, ""),
      nameNorm,
      nameCompact: nameNorm.replace(/[\s-]+/g, ""),
      nameTokens: tokenize(stand.name),
      productNorms,
      productCompacts: productNorms.map((p) => p.replace(/[\s-]+/g, "")),
      productTokens: productNorms.flatMap((p) => tokenize(p)),
      categorySlug,
      categoryTokens,
      areaNorm,
      areaTokens: tokenize(areaNorm),
      descTokens: tokenize(descNorm),
    };
  });
}

interface TokenMatchDetail {
  score: number;
  fuzzy: boolean;
  correctedTo: string | null;
}

function matchSingleToken<T extends SearchableStand>(
  rawTok: string,
  idx: IndexedStand<T>
): TokenMatchDetail | null {
  const tok = collapseRepeats(rawTok, 2);
  const variants = getTokenVariants(rawTok);

  let bestScore = 0;
  let usedFuzzy = false;
  let correctedTo: string | null = null;

  // 1. Kode stand (eksak atau awalan)
  const tokCompact = tok.replace(/-/g, "");
  if (
    idx.codeNorm === tok ||
    idx.codeCompact === tokCompact ||
    (tokCompact.length >= 3 && idx.codeCompact.includes(tokCompact))
  ) {
    bestScore = Math.max(bestScore, 120);
  }

  // 2. Kecocokan eksak atau awalan kata pada NAMA PRODUK, NAMA BOOTH, KATEGORI, LOKASI, DESKRIPSI
  for (const { word: variant, isTypoRewrite } of variants) {
    // Produk: exact token
    if (idx.productTokens.includes(variant)) {
      const sc = isTypoRewrite ? 56 : 64;
      if (sc > bestScore) {
        bestScore = sc;
        usedFuzzy = isTypoRewrite;
        correctedTo = isTypoRewrite ? variant : null;
      }
    }

    // Booth name: exact token
    if (idx.nameTokens.includes(variant)) {
      const sc = isTypoRewrite ? 52 : 58;
      if (sc > bestScore) {
        bestScore = sc;
        usedFuzzy = isTypoRewrite;
        correctedTo = isTypoRewrite ? variant : null;
      }
    }

    // Kategori (HANYA kategori milik stand ini!)
    if (idx.categoryTokens.includes(variant)) {
      const sc = 48;
      if (sc > bestScore) {
        bestScore = sc;
        usedFuzzy = isTypoRewrite;
        correctedTo = isTypoRewrite ? variant : null;
      }
    }

    // Prefix match (minimal 3 karakter, mis. "dim" -> "dimsum", "bak" -> "bakso")
    if (variant.length >= 3) {
      const prodPrefix = idx.productTokens.find((t) => t.startsWith(variant));
      if (prodPrefix) {
        const sc = 42;
        if (sc > bestScore) {
          bestScore = sc;
          usedFuzzy = isTypoRewrite;
          correctedTo = isTypoRewrite ? prodPrefix : null;
        }
      }
      const namePrefix = idx.nameTokens.find((t) => t.startsWith(variant));
      if (namePrefix) {
        const sc = 38;
        if (sc > bestScore) {
          bestScore = sc;
          usedFuzzy = isTypoRewrite;
          correctedTo = isTypoRewrite ? namePrefix : null;
        }
      }
    }

    // Area / Zona
    if (
      idx.areaTokens.includes(variant) ||
      (variant.length >= 4 && idx.areaTokens.some((t) => t.startsWith(variant)))
    ) {
      const sc = 32;
      if (sc > bestScore) {
        bestScore = sc;
        usedFuzzy = isTypoRewrite;
        correctedTo = isTypoRewrite ? variant : null;
      }
    }

    // Deskripsi & pemilik (hanya kata utuh agar tidak bocor substring acak)
    if (variant.length >= 3 && idx.descTokens.includes(variant)) {
      const sc = 20;
      if (sc > bestScore) {
        bestScore = sc;
        usedFuzzy = isTypoRewrite;
        correctedTo = isTypoRewrite ? variant : null;
      }
    }
  }

  if (bestScore > 0) {
    return { score: bestScore, fuzzy: usedFuzzy, correctedTo };
  }

  // 3. Fuzzy Damerau-Levenshtein (toleransi typo pada produk, nama booth, kategori, & kawasan)
  const fuzzyPools: Array<{ tokens: string[]; baseScore: number }> = [
    { tokens: idx.productTokens, baseScore: 26 },
    { tokens: idx.nameTokens, baseScore: 24 },
    { tokens: idx.categoryTokens, baseScore: 22 },
    { tokens: idx.areaTokens, baseScore: 18 },
  ];

  let bestDist = Infinity;
  for (const pool of fuzzyPools) {
    for (const targetTok of pool.tokens) {
      const dist = fuzzyDistanceIfMatch(rawTok, targetTok);
      if (dist !== null) {
        const sc = pool.baseScore - dist * 5;
        if (sc > bestScore || (sc === bestScore && dist < bestDist)) {
          bestScore = sc;
          bestDist = dist;
          usedFuzzy = true;
          correctedTo = targetTok;
        }
      }
    }
  }

  if (bestScore > 0) {
    return { score: bestScore, fuzzy: usedFuzzy, correctedTo };
  }

  return null;
}

/** Memperluas frasa gabungan tanpa spasi ("esteh" -> "es teh", "baksobakar" -> "bakso bakar"). */
function preprocessQuery(rawQuery: string): {
  normQuery: string;
  compactQuery: string;
  tokens: string[];
  expandedFromCompound: string | null;
} {
  const norm = normalizeText(rawQuery);
  const compact = norm.replace(/[\s-]+/g, "");
  let expandedFromCompound: string | null = null;

  let working = norm;
  if (COMPOUND_SPLITS[compact]) {
    working = COMPOUND_SPLITS[compact];
    if (working !== norm) {
      expandedFromCompound = working;
    }
  } else {
    // Pecah juga jika ada kata gabungan di dalam kalimat (mis. "esteh manis")
    const parts = norm.split(" ").map((p) => {
      if (COMPOUND_SPLITS[p]) {
        expandedFromCompound = COMPOUND_SPLITS[p];
        return COMPOUND_SPLITS[p];
      }
      return p;
    });
    working = parts.join(" ");
  }

  const allTokens = tokenize(working);
  const meaningful = allTokens.filter((w) => !STOP_WORDS.has(w));
  const tokens = meaningful.length > 0 ? meaningful : allTokens;

  return {
    normQuery: working,
    compactQuery: working.replace(/[\s-]+/g, ""),
    tokens,
    expandedFromCompound,
  };
}

/**
 * Jalankan pencarian pintar dengan peringkat relevansi + toleransi typo + saran koreksi.
 */
export function smartSearchStands<T extends SearchableStand>(
  stands: T[],
  rawQuery: string
): SearchMatchResult<T> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return {
      items: stands,
      usedFuzzy: false,
      usedPartialFallback: false,
      suggestedQuery: null,
      relatedTerms: [],
    };
  }

  const indexed = buildIndex(stands);
  const { normQuery, compactQuery, tokens, expandedFromCompound } =
    preprocessQuery(trimmed);

  if (tokens.length === 0) {
    return {
      items: stands,
      usedFuzzy: false,
      usedPartialFallback: false,
      suggestedQuery: null,
      relatedTerms: [],
    };
  }

  // Kumpulkan skor kecocokan untuk tiap stand
  const exactAllMatches: Array<{
    stand: T;
    score: number;
    fuzzy: boolean;
    corrections: Map<number, string>;
  }> = [];

  const partialMatches: Array<{
    stand: T;
    score: number;
    matchedCount: number;
    corrections: Map<number, string>;
  }> = [];

  for (const idx of indexed) {
    // Bonus frasa eksak berbasis batas kata (mencegah "es" bocor ke "aksesoris"/"kremes" dan "teh" ke "teteh")
    let phraseBonus = 0;
    const allowCompactPhrase =
      (tokens.length >= 2 && compactQuery.length >= 4) ||
      compactQuery.length >= 5;
    const exactProdPhrase =
      idx.productNorms.some((p) => hasWholePhrase(p, normQuery)) ||
      (allowCompactPhrase &&
        idx.productCompacts.some((p) => p.includes(compactQuery)));
    const exactNamePhrase =
      hasWholePhrase(idx.nameNorm, normQuery) ||
      (allowCompactPhrase && idx.nameCompact.includes(compactQuery));

    if (exactProdPhrase) phraseBonus += 105;
    if (exactNamePhrase) phraseBonus += 90;
    if (
      idx.codeNorm === normQuery ||
      (compactQuery.length >= 3 && idx.codeCompact === compactQuery)
    ) {
      phraseBonus += 140;
    }

    let totalScore = phraseBonus;
    let matchedCount = 0;
    let anyFuzzy = Boolean(expandedFromCompound);
    const corrections = new Map<number, string>();

    tokens.forEach((tok, i) => {
      const m = matchSingleToken(tok, idx);
      if (m) {
        matchedCount += 1;
        totalScore += m.score;
        if (m.fuzzy) anyFuzzy = true;
        if (m.correctedTo) corrections.set(i, m.correctedTo);
      }
    });

    if (matchedCount === tokens.length || phraseBonus >= 90) {
      exactAllMatches.push({
        stand: idx.stand,
        score: totalScore,
        fuzzy: anyFuzzy && phraseBonus < 90,
        corrections,
      });
    } else if (matchedCount > 0 && tokens.length >= 2) {
      partialMatches.push({
        stand: idx.stand,
        score: totalScore,
        matchedCount,
        corrections,
      });
    }
  }

  // Pilih hasil utama (all-tokens match); jika 0 hasil pada query multi-kata, fallback ke partial terbaik
  if (exactAllMatches.length > 0) {
    exactAllMatches.sort((a, b) => b.score - a.score);
    const top = exactAllMatches[0];

    let suggestedQuery: string | null = null;
    if (expandedFromCompound) {
      suggestedQuery = expandedFromCompound;
    } else if (top.corrections.size > 0) {
      const rebuilt = tokens.map((t, i) => top.corrections.get(i) ?? t).join(" ");
      if (rebuilt !== normalizeText(trimmed)) {
        suggestedQuery = rebuilt;
      }
    }

    const usedFuzzy = exactAllMatches.every((m) => m.fuzzy) || Boolean(suggestedQuery);

    return {
      items: exactAllMatches.map((m) => m.stand),
      usedFuzzy,
      usedPartialFallback: false,
      suggestedQuery,
      relatedTerms: extractRelatedTerms(exactAllMatches.slice(0, 5).map((m) => m.stand)),
    };
  }

  if (partialMatches.length > 0) {
    partialMatches.sort(
      (a, b) => b.matchedCount - a.matchedCount || b.score - a.score
    );
    const bestMatchedCount = partialMatches[0].matchedCount;
    const filteredPartial = partialMatches.filter(
      (m) => m.matchedCount === bestMatchedCount && m.score >= 22
    );

    if (filteredPartial.length > 0) {
      const top = filteredPartial[0];
      const matchedWords = tokens
        .map((t, i) => (top.corrections.get(i) ? top.corrections.get(i)! : t))
        .filter((_, i) =>
          matchSingleToken(tokens[i], buildIndex([top.stand])[0]) !== null
        );
      const suggestedQuery =
        matchedWords.length > 0 ? matchedWords.join(" ") : null;

      return {
        items: filteredPartial.map((m) => m.stand),
        usedFuzzy: true,
        usedPartialFallback: true,
        suggestedQuery,
        relatedTerms: extractRelatedTerms(
          filteredPartial.slice(0, 5).map((m) => m.stand)
        ),
      };
    }
  }

  // Tidak ada kecocokan langsung — cari saran kata terdekat dari katalog untuk "Mungkin maksud kamu..."
  const suggestions = getSearchSuggestions(stands, trimmed, 5);
  return {
    items: [],
    usedFuzzy: false,
    usedPartialFallback: false,
    suggestedQuery: suggestions[0]?.query ?? null,
    relatedTerms: suggestions.map((s) => s.label),
  };
}

function extractRelatedTerms(stands: SearchableStand[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of stands) {
    for (const p of s.products ?? []) {
      const shortName = p.name.split("(")[0].trim();
      const key = shortName.toLowerCase();
      if (shortName.length >= 3 && !seen.has(key)) {
        seen.add(key);
        out.push(shortName);
      }
      if (out.length >= 4) return out;
    }
  }
  return out;
}

/**
 * Menghasilkan saran autocomplete instan saat pengguna mengetik di kotak pencarian
 * (bahkan saat ada typo seperti "bask", "dins", "est", "kopy").
 */
export function getSearchSuggestions(
  stands: SearchableStand[],
  rawQuery: string,
  limit = 6
): SearchSuggestion[] {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return [];

  const { normQuery, compactQuery, tokens } = preprocessQuery(trimmed);
  if (tokens.length === 0) return [];

  const scored: Array<{ suggestion: SearchSuggestion; score: number }> = [];
  const seenKeys = new Set<string>();

  const pushUnique = (key: string, suggestion: SearchSuggestion, score: number) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    scored.push({ suggestion, score });
  };

  // 1. Kategori yang cocok
  const seenCat = new Set<string>();
  for (const s of stands) {
    const slug = s.category.slug.toLowerCase();
    if (seenCat.has(slug)) continue;
    seenCat.add(slug);
    const catWords = [
      ...tokenize(s.category.name),
      ...(CATEGORY_TERMS_BY_SLUG[slug] ?? []),
    ];
    for (const t of tokens) {
      if (
        catWords.some(
          (cw) =>
            cw === t ||
            (t.length >= 3 && cw.startsWith(t)) ||
            fuzzyDistanceIfMatch(t, cw) !== null
        )
      ) {
        pushUnique(
          `cat:${slug}`,
          {
            type: "category",
            label: s.category.name,
            query: s.category.name,
            categorySlug: slug,
          },
          75
        );
        break;
      }
    }
  }

  // 2. Produk & Booth yang cocok (termasuk typo)
  const indexed = buildIndex(stands);
  for (const idx of indexed) {
    const s = idx.stand;

    // Kode stand exact/prefix
    if (
      compactQuery.length >= 2 &&
      idx.codeCompact.startsWith(compactQuery)
    ) {
      pushUnique(
        `stand:${s.code}`,
        {
          type: "stand",
          label: `${s.code} · ${s.name}`,
          sublabel: s.location?.name ?? s.zone.code,
          query: s.code,
          standCode: s.code,
        },
        130
      );
    }

    // Produk milik stand
    for (const prod of s.products ?? []) {
      const pNorm = normalizeText(prod.name);
      const pCompact = pNorm.replace(/[\s-]+/g, "");
      const pTokens = tokenize(prod.name);

      let pScore = 0;
      const allowCompactSuggest =
        (tokens.length >= 2 && compactQuery.length >= 4) ||
        compactQuery.length >= 5;
      if (
        hasWordPrefix(pNorm, normQuery) ||
        (allowCompactSuggest && pCompact.includes(compactQuery))
      ) {
        pScore = 110;
      } else {
        let hit = 0;
        for (const qTok of tokens) {
          const expanded = getTokenVariants(qTok).map((v) => v.word);
          const direct = expanded.some(
            (v) =>
              pTokens.includes(v) ||
              (v.length >= 3 && pTokens.some((pt) => pt.startsWith(v)))
          );
          if (direct) {
            hit += 1;
            pScore += 45;
          } else if (
            pTokens.some((pt) => fuzzyDistanceIfMatch(qTok, pt) !== null)
          ) {
            hit += 1;
            pScore += 24;
          }
        }
        if (hit < tokens.length) pScore = 0;
      }

      if (pScore > 0) {
        const cleanLabel = prod.name.split("(")[0].trim();
        pushUnique(
          `prod:${cleanLabel.toLowerCase()}`,
          {
            type: "product",
            label: cleanLabel,
            sublabel: `${s.code} · ${s.name}`,
            query: cleanLabel,
            standCode: s.code,
          },
          pScore
        );
      }
    }

    // Nama booth
    let bScore = 0;
    const allowCompactBoothSuggest =
      (tokens.length >= 2 && compactQuery.length >= 4) ||
      compactQuery.length >= 5;
    if (
      hasWordPrefix(idx.nameNorm, normQuery) ||
      (allowCompactBoothSuggest && idx.nameCompact.includes(compactQuery))
    ) {
      bScore = 95;
    } else {
      let hit = 0;
      for (const qTok of tokens) {
        const expanded = getTokenVariants(qTok).map((v) => v.word);
        if (
          expanded.some(
            (v) =>
              idx.nameTokens.includes(v) ||
              (v.length >= 3 && idx.nameTokens.some((nt) => nt.startsWith(v)))
          )
        ) {
          hit += 1;
          bScore += 40;
        } else if (
          idx.nameTokens.some((nt) => fuzzyDistanceIfMatch(qTok, nt) !== null)
        ) {
          hit += 1;
          bScore += 20;
        }
      }
      if (hit < tokens.length) bScore = 0;
    }

    if (bScore > 0) {
      pushUnique(
        `stand:${s.code}`,
        {
          type: "stand",
          label: s.name,
          sublabel: `${s.code} · ${s.location?.name ?? s.zone.code}`,
          query: s.name,
          standCode: s.code,
        },
        bScore
      );
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.suggestion);
}
