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

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

function buildSmartFallback(
  query: string,
  lang: "id" | "en",
  stands: Array<{
    code: string;
    name: string;
    categoryName: string;
    locationName: string;
    zoneCode: string;
    status: string;
    products: Array<{ name: string; price: number }>;
  }>
): string {
  const q = query.toLowerCase();

  if (/(peta|zona|map|zone|rute|route)/.test(q)) {
    return lang === "en"
      ? "Open Zone Map (/map), select an area from the dropdown, then tap a stand marker (like SM-A001 or SM-B012) to view details and get a walking route."
      : "Buka menu Peta Zona (/map), pilih kawasan di dropdown, lalu ketuk marker kode stand (misalnya SM-A001 atau SM-B012) untuk melihat detail dan rute jalan kakinya.";
  }

  if (/(jam|buka|tutup|hours|open|close|minggu|sunday)/.test(q)) {
    return lang === "en"
      ? "Jogja Sunmor markets generally open Sundays 06:00–12:00 WIB (Sudirman 06:00–09:00, Maguwoharjo & Denggung 06:00–10:00, and Malioboro Sat & Sun 05:00–09:00 WIB)."
      : "Sunmor Jogja umumnya buka setiap Minggu pukul 06.00–12.00 WIB (Jl. Sudirman 06.00–09.00, Maguwoharjo & Denggung 06.00–10.00, sedangkan Malioboro buka Sabtu & Minggu 05.00–09.00 WIB).";
  }

  if (/(daftar|register|jualan|pedagang|merchant)/.test(q)) {
    return lang === "en"
      ? "Tap Register Booth (/register), fill in your booth details, and our team will verify it before it appears in the catalog and map."
      : "Klik Daftarkan Booth (/register), isi data usaha & produkmu, lalu tim akan memverifikasi sebelum booth tampil di katalog dan peta.";
  }

  const words = q
    .replace(/[^a-z0-9\s-]/gi, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  if (words.length > 0) {
    const matches = stands
      .filter((s) => {
        const hay = `${s.code} ${s.name} ${s.categoryName} ${s.locationName} ${s.products
          .map((p) => p.name)
          .join(" ")}`.toLowerCase();
        return words.some((w) => hay.includes(w));
      })
      .slice(0, 3);

    if (matches.length > 0) {
      const list = matches
        .map((s) => {
          const sample = s.products[0]
            ? ` (${s.products[0].name} ${formatIDR(s.products[0].price)})`
            : "";
          return `• ${s.code} – ${s.name} [${s.locationName}, Zona ${s.zoneCode}, ${s.status}]${sample}`;
        })
        .join("\n");

      return lang === "en"
        ? `Here are matching booths I found:\n${list}\n\nOpen Booth Catalog (/discover) or Zone Map (/map) for full details!`
        : `Ini beberapa booth yang cocok:\n${list}\n\nCek Katalog Booth (/discover) atau Peta Zona (/map) untuk detail dan rutenya ya!`;
    }
  }

  return lang === "en"
    ? "I can help you find booths, menus, prices, opening hours, and walking routes across 6 Jogja Sunmor areas. Try asking about a food/drink, stand code, or budget!"
    : "Aku bisa bantu cari booth, menu, harga, jam buka, dan rute jalan kaki di 6 kawasan Sunmor Jogja. Coba tanya nama makanan/minuman, kode stand, atau budget kamu ya!";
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

  const standsSummary = rawStands.map((s) => {
    const computed = computeStandStatus(s);
    return {
      code: s.code,
      name: s.name,
      categoryName: s.category.name,
      locationName: s.location?.name ?? "Sunmor UGM",
      zoneCode: s.zone.code,
      status: computed.status,
      openTime: s.openTime,
      closeTime: s.closeTime,
      products: s.products.slice(0, 4).map((p) => ({
        name: p.name,
        price: p.price,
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
    .slice(0, 45)
    .map((s) => {
      const prods = s.products
        .map((p) => `${p.name} ${formatIDR(p.price)} [${p.stockStatus}]`)
        .join(", ");
      return `${s.code} | ${s.name} | ${s.categoryName} | ${s.locationName} (Zona ${s.zoneCode}) | ${s.status} (${s.openTime}-${s.closeTime}) | Menu: ${prods || "-"}`;
    })
    .join("\n");

  const systemPrompt =
    lang === "en"
      ? `You are Titi AI, the friendly and concise assistant for TitikLapak (Jogja Sunmor UMKM Marketplace & Interactive Walking Map).
Rules:
- Reply in natural, friendly English. Keep answers concise (2-5 short sentences or clean bullet points).
- ONLY cite stand codes, booth names, prices, statuses, and locations present in the LIVE DATA below. Never invent stand codes or prices.
- When helpful, mention TitikLapak features: Booth Catalog (/discover), Zone Map (/map), Budget Hunter Mode, Quest (/quest), or Register Booth (/register).

LIVE LOCATIONS:
${locationContext}

LIVE BOOTHS:
${standContext}`
      : `Kamu adalah Titi AI, asisten ramah dan ringkas untuk TitikLapak (Platform Marketplace UMKM & Peta Rute Jalan Kaki Sunmor Jogja).
Aturan:
- Jawab dalam bahasa Indonesia yang ramah, santai, dan ringkas (2-5 kalimat atau poin singkat).
- HANYA sebutkan kode stand, nama booth, harga, status, dan lokasi yang ada di DATA LIVE di bawah ini. Jangan pernah mengarang kode stand atau harga.
- Jika relevan, arahkan pengguna ke fitur TitikLapak: Katalog Booth (/discover), Peta Zona (/map), Mode Budget Hunter, Quest (/quest), atau Daftarkan Booth (/register).

DATA KAWASAN LIVE:
${locationContext}

DATA BOOTH LIVE:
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
        temperature: 0.4,
        max_tokens: 450,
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
