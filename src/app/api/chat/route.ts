import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus, formatIDR } from "@/lib/stand-status";
import {
  getClientIp,
  isRateLimited,
  recordRateLimitHit,
} from "@/lib/rate-limit";

interface IncomingMessage {
  role: "user" | "assistant";
  text: string;
}

interface StandSummary {
  code: string;
  name: string;
  categoryName: string;
  locationName: string;
  zoneCode: string;
  status: string;
  statusReason: string;
  statusNote: string | null;
  openDays: string;
  openTime: string;
  closeTime: string;
  products: Array<{
    name: string;
    price: number;
    stockQty: number;
    stockStatus: string;
  }>;
}

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

function formatStockLabel(
  stockStatus: string,
  stockQty: number,
  lang: "id" | "en"
): string {
  if (stockStatus === "SOLD_OUT" || stockQty <= 0) {
    return lang === "en" ? "SOLD OUT (0 left)" : "HABIS (stok 0)";
  }
  if (stockStatus === "LIMITED_STOCK") {
    return lang === "en"
      ? `LIMITED (${stockQty} left)`
      : `TERBATAS (sisa ${stockQty})`;
  }
  return lang === "en"
    ? `AVAILABLE (${stockQty} left)`
    : `TERSEDIA (stok ${stockQty})`;
}

function buildSmartFallback(
  query: string,
  lang: "id" | "en",
  stands: StandSummary[]
): string {
  const q = query.toLowerCase();
  const asksHours = /(jam|buka|tutup|hari|jadwal|hours|open|close|schedule)/.test(q);
  const asksStock = /(stok|stock|sisa|habis|tersedia|available|ready|masih ada)/.test(q);

  if (/(peta|zona|map|zone|rute|route)/.test(q) && !asksHours && !asksStock) {
    return lang === "en"
      ? "Open Zone Map (/map), select an area from the dropdown, then tap a stand marker (like SM-A001 or SM-B012) to view details and get a walking route."
      : "Buka menu Peta Zona (/map), pilih kawasan di dropdown, lalu ketuk marker kode stand (misalnya SM-A001 atau SM-B012) untuk melihat detail dan rute jalan kakinya.";
  }

  if (/(daftar|register|jualan|pedagang|merchant)/.test(q)) {
    return lang === "en"
      ? "Tap Register Booth (/register), fill in your booth details, and our team will verify it before it appears in the catalog and map."
      : "Klik Daftarkan Booth (/register), isi data usaha & produkmu, lalu tim akan memverifikasi sebelum booth tampil di katalog dan peta.";
  }

  const stopWords = new Set([
    "jam", "berapa", "buka", "tutup", "stok", "stock", "sisa", "ada", "masih",
    "yang", "apa", "saja", "di", "ke", "dari", "dan", "atau", "hari", "ini",
    "open", "close", "hours", "what", "time", "available", "the", "for", "booth", "stand",
  ]);

  const words = q
    .replace(/[^a-z0-9\s-]/gi, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  if (words.length > 0) {
    const matches = stands
      .filter((s) => {
        const hay = `${s.code} ${s.name} ${s.categoryName} ${s.locationName} ${s.products
          .map((p) => p.name)
          .join(" ")}`.toLowerCase();
        return words.some((w) => hay.includes(w));
      })
      .slice(0, 4);

    if (matches.length > 0) {
      const list = matches
        .map((s) => {
          const matchingProds = s.products.filter((p) =>
            words.some((w) => p.name.toLowerCase().includes(w))
          );
          const prodsToShow =
            matchingProds.length > 0 ? matchingProds : s.products.slice(0, 2);
          const prodText = prodsToShow
            .map(
              (p) =>
                `${p.name} (${formatIDR(p.price)} — ${formatStockLabel(
                  p.stockStatus,
                  p.stockQty,
                  lang
                )})`
            )
            .join(", ");

          return `• ${s.code} – ${s.name} [${s.locationName}, Zona ${s.zoneCode}]\n  Status: ${s.status} | ${s.openDays} ${s.openTime}–${s.closeTime} WIB${
            prodText ? `\n  Menu/Stok: ${prodText}` : ""
          }`;
        })
        .join("\n");

      return lang === "en"
        ? `Live database info:\n${list}`
        : `Info langsung dari database:\n${list}`;
    }
  }

  if (asksHours) {
    const byLocation = new Map<string, Set<string>>();
    for (const s of stands) {
      if (!byLocation.has(s.locationName)) {
        byLocation.set(s.locationName, new Set());
      }
      byLocation.get(s.locationName)!.add(`${s.openDays} ${s.openTime}–${s.closeTime} WIB`);
    }
    const scheduleLines = Array.from(byLocation.entries())
      .map(([loc, times]) => `• ${loc}: ${Array.from(times).slice(0, 2).join(" / ")}`)
      .join("\n");

    return lang === "en"
      ? `Booth opening hours from database:\n${scheduleLines}`
      : `Jadwal buka booth dari database:\n${scheduleLines}`;
  }

  if (asksStock) {
    const openWithStock = stands
      .filter((s) => s.products.some((p) => p.stockQty > 0 && p.stockStatus !== "SOLD_OUT"))
      .slice(0, 4)
      .map((s) => {
        const p = s.products.find((item) => item.stockQty > 0) ?? s.products[0];
        return `• ${s.code} – ${s.name}: ${p.name} (${formatStockLabel(
          p.stockStatus,
          p.stockQty,
          lang
        )})`;
      })
      .join("\n");

    return lang === "en"
      ? `Sample live stock from database:\n${openWithStock}\n\nMention a specific menu or stand code to check exact stock!`
      : `Contoh stok tersedia di database:\n${openWithStock}\n\nSebutkan nama menu atau kode stand untuk cek stok tepatnya ya!`;
  }

  return lang === "en"
    ? "I can check live booth stock, prices, opening hours, and walking routes from the database across all 6 Jogja Sunmor areas. Ask me about any menu, stand code, or schedule!"
    : "Aku bisa cek stok, harga, jam buka, dan rute booth langsung dari database lintas 6 kawasan Sunmor Jogja. Coba tanya nama menu, kode stand, atau jadwal bukanya ya!";
}

export async function POST(req: Request) {
  const rateKey = `chat:${getClientIp(req)}`;
  if (isRateLimited(rateKey, 25)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Tunggu sebentar ya." },
      { status: 429 }
    );
  }
  recordRateLimitHit(rateKey, 60_000);

  let body: { messages?: unknown; lang?: unknown };
  try {
    body = (await req.json()) as { messages?: unknown; lang?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const lang: "id" | "en" = body.lang === "en" ? "en" : "id";
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages: IncomingMessage[] = rawMessages
    .filter(
      (m): m is IncomingMessage =>
        Boolean(m) &&
        typeof m === "object" &&
        ((m as IncomingMessage).role === "user" ||
          (m as IncomingMessage).role === "assistant") &&
        typeof (m as IncomingMessage).text === "string" &&
        (m as IncomingMessage).text.trim().length > 0
    )
    .slice(-10)
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 600),
    }));

  const latestUserMsg = [...messages].reverse().find((m) => m.role === "user");
  if (!latestUserMsg) {
    return NextResponse.json(
      { error: "Pesan tidak boleh kosong." },
      { status: 400 }
    );
  }

  await ensureSeeded();

  const [locations, rawStands] = await Promise.all([
    prisma.location.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.stand.findMany({
      include: {
        category: true,
        zone: true,
        location: true,
        products: { orderBy: { price: "asc" } },
      },
      orderBy: [{ isFeatured: "desc" }, { code: "asc" }],
    }),
  ]);

  const standsSummary: StandSummary[] = rawStands.map((s) => {
    const computed = computeStandStatus(s);
    return {
      code: s.code,
      name: s.name,
      categoryName: s.category.name,
      locationName: s.location?.name ?? "Sunmor UGM",
      zoneCode: s.zone.code,
      status: computed.status,
      statusReason: computed.label,
      statusNote: s.statusNote,
      openDays: s.openDays,
      openTime: s.openTime,
      closeTime: s.closeTime,
      products: s.products.map((p) => ({
        name: p.name,
        price: p.price,
        stockQty: p.stockQty,
        stockStatus: p.stockStatus,
      })),
    };
  });

  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  if (!groqApiKey) {
    return NextResponse.json({
      reply: buildSmartFallback(latestUserMsg.text, lang, standsSummary),
      mode: "fallback",
    });
  }

  const locationContext = locations
    .map((l) => `- ${l.name} (${l.slug}): ${l.description}`)
    .join("\n");

  const standContext = standsSummary
    .map((s) => {
      const prods = s.products
        .map(
          (p) =>
            `${p.name} ${formatIDR(p.price)} (${p.stockStatus}, stok=${p.stockQty})`
        )
        .join(", ");
      const note = s.statusNote ? ` | Catatan: ${s.statusNote}` : "";
      return `${s.code} | ${s.name} | ${s.categoryName} | ${s.locationName} (Zona ${s.zoneCode}) | Status: ${s.status} (${s.statusReason}) | Buka: ${s.openDays} ${s.openTime}-${s.closeTime}${note} | Produk: ${prods || "-"}`;
    })
    .join("\n");

  const systemPrompt =
    lang === "en"
      ? `You are Titi AI, the friendly assistant for TitikLapak (Jogja Sunmor UMKM Marketplace & Interactive Walking Map).
Strict Rules:
- Reply in natural, concise English (2-6 short lines or bullet points).
- Answer STRICTLY from the LIVE DATABASE DATA below. Never guess or invent stand codes, prices, stock quantities, or opening hours.
- When asked about STOCK, state the exact product name, stock status (AVAILABLE/LIMITED_STOCK/SOLD_OUT), and exact stockQty number from the database.
- When asked about OPENING HOURS or OPEN/CLOSED status, state the exact openDays, openTime-closeTime, current Status, and reason/note from the database.
- If a requested item or booth is not in the database, clearly say it was not found and suggest checking Booth Catalog (/discover) or Zone Map (/map).

LIVE LOCATIONS:
${locationContext}

LIVE BOOTHS & PRODUCTS (ALL):
${standContext}`
      : `Kamu adalah Titi AI, asisten ramah untuk TitikLapak (Platform Marketplace UMKM & Peta Rute Jalan Kaki Sunmor Jogja).
Aturan Ketat:
- Jawab dalam bahasa Indonesia yang ramah, jelas, dan ringkas (2-6 baris atau poin singkat).
- Jawab HANYA berdasarkan DATA DATABASE LIVE di bawah ini. Jangan pernah mengarang kode stand, harga, jumlah stok, atau jam buka.
- Jika pengguna tanya STOK atau ketersediaan produk, sebutkan nama produk, status stok (AVAILABLE/LIMITED_STOCK/SOLD_OUT), dan angka stok persis (` + "`stok=...`" + `) dari database.
- Jika pengguna tanya JAM BUKA, jadwal hari buka, atau status buka/tutup, sebutkan ` + "`openDays`" + `, jam ` + "`openTime-closeTime`" + `, Status saat ini, dan catatan/alasannya dari database.
- Jika produk/booth yang dicari tidak ada di data, sampaikan dengan jujur lalu sarankan cek Katalog Booth (/discover) atau Peta Zona (/map).

DATA KAWASAN LIVE:
${locationContext}

DATA BOOTH & PRODUK LIVE (LENGKAP):
${standContext}`;

  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;

  try {
    const groqRes = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${groqApiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        max_tokens: 550,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.map((m) => ({
            role: m.role,
            content: m.text,
          })),
        ],
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text().catch(() => "");
      console.error("Groq API error:", groqRes.status, errText.slice(0, 200));
      return NextResponse.json({
        reply: buildSmartFallback(latestUserMsg.text, lang, standsSummary),
        mode: "fallback",
      });
    }

    const groqData = (await groqRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = groqData.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      return NextResponse.json({
        reply: buildSmartFallback(latestUserMsg.text, lang, standsSummary),
        mode: "fallback",
      });
    }

    return NextResponse.json({
      reply,
      mode: "groq",
      model,
    });
  } catch (err) {
    console.error("Groq fetch failed:", err);
    return NextResponse.json({
      reply: buildSmartFallback(latestUserMsg.text, lang, standsSummary),
      mode: "fallback",
    });
  }
}
