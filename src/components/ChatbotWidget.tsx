"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n";
import {
  X,
  Send,
  ImagePlus,
  Search,
  MapPin,
  Clock,
  Store,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  GripHorizontal,
  Moon,
  Wallet,
} from "lucide-react";

interface ChatMessage {
  role: "assistant" | "user";
  text: string;
}

const LAUNCHER_IDLE_MS = 4500;
const PANEL_IDLE_MS = 20000;

const ROUTE_LABELS: Record<string, { id: string; en: string }> = {
  "/map": { id: "Peta Zona", en: "Zone Map" },
  "/discover": { id: "Katalog Booth", en: "Booth Catalog" },
  "/quest": { id: "Pasar Quest", en: "Pasar Quest" },
  "/register": { id: "Daftar Booth", en: "Register Booth" },
  "/saved": { id: "Tersimpan", en: "Saved" },
};

/**
 * Render aman (tanpa dangerouslySetInnerHTML) untuk pesan Titi:
 * - Mendukung **bold**, line-break rapi, bullet points,
 * - Otomatis mengubah kode stand (SM-B012, DNG-A01, dll.) dan rute (/map, /discover, /quest)
 *   menjadi pil/tautan yang bisa langsung diklik!
 */
function renderInlineTokens(
  segment: string,
  lang: "id" | "en",
  onNavigate: () => void,
  keyPrefix: string
): React.ReactNode[] {
  const tokenRx =
    /(\*\*[^*]+\*\*|\b(?:SM|MGW|SSA|SDR|MLB|DNG)-[A-Z0-9]+\b|\/(?:map|discover|quest|register|saved)\b)/gi;
  const parts = segment.split(tokenRx);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={key} className="font-semibold text-ink">
          {renderInlineTokens(inner, lang, onNavigate, `${key}-b`)}
        </strong>
      );
    }

    if (/^(?:SM|MGW|SSA|SDR|MLB|DNG)-[A-Z0-9]+$/i.test(part)) {
      const code = part.toUpperCase();
      return (
        <Link
          key={key}
          href={`/stands/${code}`}
          onClick={onNavigate}
          className="inline-flex items-center rounded-full border border-ink/80 bg-paper px-2 py-0.5 text-[11px] font-bold text-brick hover:bg-sun hover:text-ink transition-colors mx-0.5 align-baseline"
        >
          {code}
        </Link>
      );
    }

    const lowerRoute = part.toLowerCase();
    if (ROUTE_LABELS[lowerRoute]) {
      return (
        <Link
          key={key}
          href={lowerRoute}
          onClick={onNavigate}
          className="inline-flex items-center rounded-full bg-leaf/12 text-leaf hover:bg-leaf hover:text-white px-2 py-0.5 text-[11.5px] font-semibold transition-colors mx-0.5 align-baseline"
        >
          {ROUTE_LABELS[lowerRoute][lang]} →
        </Link>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function RichAssistantMessage({
  text,
  lang,
  onNavigate,
}: {
  text: string;
  lang: "id" | "en";
  onNavigate: () => void;
}) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-ink">
      {lines.map((rawLine, i) => {
        const line = rawLine.trim();
        if (!line) return <div key={i} className="h-0.5" />;

        if (/^[•\-*]\s+/.test(line)) {
          const content = line.replace(/^[•\-*]\s+/, "");
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-brick shrink-0" />
              <div className="min-w-0 flex-1 break-words">
                {renderInlineTokens(content, lang, onNavigate, `l${i}`)}
              </div>
            </div>
          );
        }

        const isIndentedSub = /^\s{2,}/.test(rawLine);
        return (
          <p
            key={i}
            className={`break-words ${
              isIndentedSub ? "pl-3.5 text-[12.5px] text-ink-2" : ""
            }`}
          >
            {renderInlineTokens(line, lang, onNavigate, `p${i}`)}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Tampilan chatbot AI floating yang fleksibel (draggable) & auto-sleep/tuck.
 */
export function ChatbotWidget() {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const isMapPage = pathname?.startsWith("/map") ?? false;
  const isAuthPage =
    pathname?.startsWith("/login") || pathname?.startsWith("/register") || false;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  // Default ringkas di pinggir agar tidak menutupi tombol aksi di HP (Daftar / Klaim Stempel)
  const [tucked, setTucked] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Launcher dock position: snapped side + vertical bottom offset
  const [side, setSide] = useState<"left" | "right">("right");
  const [bottomOffset, setBottomOffset] = useState<number>(136);
  const [draggingLauncher, setDraggingLauncher] = useState(false);
  const [launcherDragPos, setLauncherDragPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const launcherDragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    moved: boolean;
  } | null>(null);

  // Draggable open chat panel offset
  const [panelPos, setPanelPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const panelDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetIdleTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    if (!open) {
      idleTimerRef.current = setTimeout(() => {
        setTucked(true);
      }, LAUNCHER_IDLE_MS);
    } else {
      idleTimerRef.current = setTimeout(() => {
        setOpen(false);
        setTucked(true);
      }, PANEL_IDLE_MS);
    }
  }, [open]);

  useEffect(() => {
    resetIdleTimer();
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [open, tucked, input, messages.length, resetIdleTimer]);

  // Auto-sleep / menyamping saat pengguna mulai scrolling
  useEffect(() => {
    const onScroll = () => {
      if (!open && !draggingLauncher) {
        setTucked(true);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open, draggingLauncher]);

  const copy = {
    id: {
      name: "Titi AI",
      badge: "Asisten Jogja",
      subtitle: "Geser untuk pindah posisi",
      greeting:
        "Halo! ☀️ Aku **Titi**, teman jalanmu di **6 kawasan Sunmor Jogja**.\n\nTanya aja soal menu, harga, stok live, jadwal buka, atau rute ke booth favoritmu!",
      placeholder: "Tanya booth, menu, atau jadwal…",
      disclaimer:
        "Khusus info TitikLapak & Sunmor Jogja dengan data live — cek kembali status sebelum berkunjung.",
      openLabel: "Tanya Titi",
      closeLabel: "Tutup chat",
      sleepLabel: "Istirahatkan Titi ke pinggir",
      sendLabel: "Kirim",
      attachLabel: "Lampirkan gambar (segera)",
      quick: [
        { icon: Search, label: "Cari kopi / es teh", prompt: "Cari booth es teh atau kopi dong!" },
        { icon: Wallet, label: "Budget 20rb", prompt: "Rekomendasi jajan budget 20 ribu" },
        { icon: Clock, label: "Jam buka Sunmor", prompt: "Sunmor buka jam berapa?" },
        { icon: MapPin, label: "Peta & rute", prompt: "Gimana cara pakai peta zona & rute?" },
        { icon: Store, label: "Daftar booth", prompt: "Cara daftarkan booth UMKM gimana?" },
      ],
      offlineFallback:
        "Maaf, koneksiku lagi agak lambat nih. Coba langsung cek /discover atau /map dulu ya!",
    },
    en: {
      name: "Titi AI",
      badge: "Jogja Assistant",
      subtitle: "Drag header to move",
      greeting:
        "Hi! ☀️ I'm **Titi**, your local buddy across **Jogja's 6 Sunmor areas**.\n\nAsk me about menus, prices, live stock, opening hours, or walking routes!",
      placeholder: "Ask about booths, menus, or hours…",
      disclaimer:
        "Dedicated to TitikLapak & Jogja Sunmor live info — double-check status before visiting.",
      openLabel: "Ask Titi",
      closeLabel: "Close chat",
      sleepLabel: "Tuck Titi to the side",
      sendLabel: "Send",
      attachLabel: "Attach an image (coming soon)",
      quick: [
        { icon: Search, label: "Find drinks", prompt: "Where can I find coffee or iced tea?" },
        { icon: Wallet, label: "Rp 20k budget", prompt: "Recommend snacks under Rp 20.000" },
        { icon: Clock, label: "Sunmor hours", prompt: "What time does Sunmor open?" },
        { icon: MapPin, label: "Map & routes", prompt: "How do I use the zone map and routes?" },
        { icon: Store, label: "Register booth", prompt: "How do I register an MSME booth?" },
      ],
      offlineFallback:
        "Sorry, my connection is a bit slow right now. Feel free to browse /discover or /map directly!",
    },
  }[lang];

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, typing, open]);

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || typing) return;
    resetIdleTimer();
    const nextMessages: ChatMessage[] = [...messages, { role: "user", text }];
    setMessages(nextMessages);
    setInput("");
    setTyping(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages.slice(-8), lang }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      const replyText = data.reply || data.error || copy.offlineFallback;
      setMessages((m) => [...m, { role: "assistant", text: replyText }]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: "assistant", text: copy.offlineFallback },
      ]);
    } finally {
      setTyping(false);
    }
  }

  // Launcher pointer drag handlers
  function onLauncherPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    launcherDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
    };
    setTucked(false);
    resetIdleTimer();
  }

  function onLauncherPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const st = launcherDragRef.current;
    if (!st) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
      setDraggingLauncher(true);
    }
    if (st.moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nextX = Math.max(8, Math.min(vw - 88, st.origLeft + dx));
      const nextY = Math.max(72, Math.min(vh - 96, st.origTop + dy));
      setLauncherDragPos({ x: nextX, y: nextY });
    }
  }

  function onLauncherPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    const st = launcherDragRef.current;
    launcherDragRef.current = null;
    if (!st) return;

    if (st.moved && launcherDragPos) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const centerX = launcherDragPos.x + 36;
      const nextSide = centerX < vw / 2 ? "left" : "right";
      const nextBottom = Math.max(
        76,
        Math.min(vh - 140, vh - (launcherDragPos.y + 60))
      );
      setSide(nextSide);
      setBottomOffset(nextBottom);
      setDraggingLauncher(false);
      setLauncherDragPos(null);
      resetIdleTimer();
      return;
    }

    setDraggingLauncher(false);
    setLauncherDragPos(null);

    if (tucked) {
      setTucked(false);
      resetIdleTimer();
    } else {
      setOpen((v) => !v);
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  }

  // Open chat panel header drag handlers
  function onPanelHeaderPointerDown(e: React.PointerEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    if (!panelRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = panelRef.current.getBoundingClientRect();
    panelDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    resetIdleTimer();
  }

  function onPanelHeaderPointerMove(e: React.PointerEvent<HTMLElement>) {
    const st = panelDragRef.current;
    if (!st || !panelRef.current) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const rect = panelRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const x = Math.max(8, Math.min(vw - rect.width - 8, st.origX + dx));
    const y = Math.max(70, Math.min(vh - rect.height - 16, st.origY + dy));
    setPanelPos({ x, y });
  }

  function onPanelHeaderPointerUp(e: React.PointerEvent<HTMLElement>) {
    panelDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    resetIdleTimer();
  }

  const handleCloseOnNav = () => setOpen(false);

  if (isAuthPage) {
    return null;
  }

  return (
    <>
      {open && (
        <section
          ref={panelRef}
          aria-label={copy.name}
          onPointerDown={() => resetIdleTimer()}
          className="fixed flex flex-col border-2 border-ink shadow-[0_18px_50px_rgba(23,53,43,0.35)] overflow-hidden"
          style={{
            position: "fixed",
            zIndex: 70,
            width: "min(380px, calc(100vw - 24px))",
            height: "min(530px, calc(100dvh - 160px))",
            borderRadius: 28,
            backgroundColor: "#fffaf0",
            ...(panelPos
              ? { left: panelPos.x, top: panelPos.y }
              : {
                  bottom: 92,
                  ...(side === "left" ? { left: 12 } : { right: 12 }),
                }),
          }}
        >
          {/* Draggable Header */}
          <header
            onPointerDown={onPanelHeaderPointerDown}
            onPointerMove={onPanelHeaderPointerMove}
            onPointerUp={onPanelHeaderPointerUp}
            className="flex items-center gap-2.5 px-4 py-3 bg-card border-b-2 border-dashed border-line cursor-grab active:cursor-grabbing select-none touch-none"
          >
            <span className="relative shrink-0">
              <span className="grid place-items-center w-10 h-10 rounded-full border-2 border-ink bg-[#f7e3b3] overflow-hidden">
                <Image
                  src="/titiklapak-logo-teal.png"
                  alt=""
                  width={176}
                  height={176}
                  style={{ width: 32, height: 32, objectFit: "contain" }}
                />
              </span>
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-leaf border-2 border-card" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-1.5">
                <span className="font-display font-semibold text-[16px]">
                  {copy.name}
                </span>
                <span className="rounded-full bg-[#dff2e4] text-[#11603f] px-2 py-0.5 text-[10px] font-semibold">
                  {copy.badge}
                </span>
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-ink-2 truncate">
                <GripHorizontal className="w-3 h-3 shrink-0" />
                {copy.subtitle}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setTucked(true);
              }}
              title={copy.sleepLabel}
              aria-label={copy.sleepLabel}
              className="grid place-items-center w-8 h-8 rounded-full border-2 border-ink bg-paper-2 hover:bg-sun transition-colors cursor-pointer shrink-0"
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={copy.closeLabel}
              className="grid place-items-center w-8 h-8 rounded-full border-2 border-ink bg-paper-2 hover:bg-brick hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </header>

          {/* Quick actions */}
          <div className="px-3.5 pt-2.5 pb-1 flex flex-wrap gap-1.5">
            {copy.quick.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => send(item.prompt)}
                disabled={typing}
                className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-2.5 py-1 text-[11.5px] font-semibold hover:border-ink hover:bg-paper transition-colors cursor-pointer disabled:opacity-60"
              >
                <item.icon className="w-3 h-3 text-brick shrink-0" />
                {item.label}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3"
            style={{ minHeight: 0 }}
          >
            {[{ role: "assistant" as const, text: copy.greeting }, ...messages].map(
              (msg, i) =>
                msg.role === "assistant" ? (
                  <div key={i} className="flex items-start gap-2 max-w-[94%]">
                    <span className="grid place-items-center w-8 h-8 rounded-full border-[1.5px] border-ink bg-[#f7e3b3] overflow-hidden shrink-0 mt-0.5">
                      <Image
                        src="/titiklapak-logo-teal.png"
                        alt=""
                        width={176}
                        height={176}
                        style={{ width: 24, height: 24, objectFit: "contain" }}
                      />
                    </span>
                    <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border-[1.5px] border-line bg-card px-3.5 py-2.5 shadow-[0_2px_0_rgba(23,53,43,0.1)]">
                      <RichAssistantMessage
                        text={msg.text}
                        lang={lang}
                        onNavigate={handleCloseOnNav}
                      />
                    </div>
                  </div>
                ) : (
                  <div key={i} className="flex justify-end">
                    <p className="max-w-[85%] min-w-0 break-words whitespace-pre-line rounded-2xl rounded-tr-md border-[1.5px] border-ink bg-leaf text-white px-3.5 py-2 text-[13.5px] leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                )
            )}
            {typing && (
              <div className="flex items-center gap-2">
                <span className="grid place-items-center w-8 h-8 rounded-full border-[1.5px] border-ink bg-[#f7e3b3] overflow-hidden shrink-0">
                  <Image
                    src="/titiklapak-logo-teal.png"
                    alt=""
                    width={176}
                    height={176}
                    style={{ width: 24, height: 24, objectFit: "contain" }}
                  />
                </span>
                <span className="inline-flex gap-1 rounded-2xl rounded-tl-md border-[1.5px] border-line bg-card px-3.5 py-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-ink-2 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-ink-2 animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-ink-2 animate-bounce [animation-delay:240ms]" />
                </span>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="px-3.5 pb-3 pt-1.5 bg-[#fffaf0] border-t border-line/60">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                title={copy.attachLabel}
                aria-label={copy.attachLabel}
                className="grid place-items-center w-10 h-10 rounded-2xl border-[1.5px] border-line bg-card text-ink-2 shrink-0 cursor-not-allowed opacity-70"
              >
                <ImagePlus className="w-4.5 h-4.5" />
              </button>
              <input
                type="text"
                maxLength={500}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  resetIdleTimer();
                }}
                placeholder={copy.placeholder}
                aria-label={copy.placeholder}
                className="flex-1 min-w-0 h-10 px-3.5 rounded-full border-[1.5px] border-line bg-card text-sm font-medium focus:outline-none focus:border-leaf"
              />
              <button
                type="submit"
                aria-label={copy.sendLabel}
                disabled={!input.trim() || typing}
                className="grid place-items-center w-10 h-10 rounded-2xl border-2 border-ink bg-brick text-white shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform disabled:opacity-50 disabled:translate-y-0 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <p className="text-[10.5px] font-medium text-ink-2 text-center leading-snug mt-2 px-1">
              {copy.disclaimer}
            </p>
          </div>
        </section>
      )}

      {/* Mobile: Draggable & Auto-Sleep Side Tab */}
      {!open && (
        <button
          type="button"
          aria-label={copy.openLabel}
          title={copy.openLabel}
          onPointerDown={onLauncherPointerDown}
          onPointerMove={onLauncherPointerMove}
          onPointerUp={onLauncherPointerUp}
          className={`md:hidden flex items-center gap-1.5 border-2 border-ink bg-[#f7e3b3] shadow-[0_6px_20px_rgba(23,53,43,0.35)] select-none touch-none ${
            draggingLauncher ? "cursor-grabbing scale-105" : "cursor-grab"
          } ${
            draggingLauncher
              ? "rounded-full p-2"
              : side === "left"
              ? "rounded-r-full border-l-0 pl-3 pr-2.5 py-2"
              : "rounded-l-full border-r-0 pl-2 pr-3 py-2"
          }`}
          style={{
            position: "fixed",
            zIndex: 70,
            ...(launcherDragPos
              ? { left: launcherDragPos.x, top: launcherDragPos.y }
              : {
                  bottom: isMapPage ? Math.max(bottomOffset, 252) : bottomOffset,
                  ...(side === "left" ? { left: 0 } : { right: 0 }),
                  transform: tucked
                    ? side === "left"
                      ? "translateX(-62%)"
                      : "translateX(62%)"
                    : "translateX(8%)",
                  opacity: tucked ? 0.78 : 1,
                  transition: "transform 0.28s ease, opacity 0.28s ease",
                }),
          }}
        >
          {side === "right" && !draggingLauncher && (
            <ChevronLeft className="w-4 h-4 text-ink shrink-0" />
          )}
          <span className="relative grid place-items-center w-10 h-10 rounded-full border-2 border-ink bg-card overflow-hidden shrink-0">
            <Image
              src="/titiklapak-logo-teal.png"
              alt=""
              width={176}
              height={176}
              style={{ width: 32, height: 32, objectFit: "contain" }}
            />
            {tucked && (
              <span className="absolute -top-0.5 -right-0.5 rounded-full bg-ink text-white text-[8px] font-black px-1 leading-tight">
                zZ
              </span>
            )}
          </span>
          {!tucked && !draggingLauncher && (
            <span className="text-xs font-semibold text-ink">Titi</span>
          )}
          {side === "left" && !draggingLauncher && (
            <ChevronRight className="w-4 h-4 text-ink shrink-0" />
          )}
        </button>
      )}

      {/* Desktop: Tombol bulat (bisa digeser & auto-sleep redup) */}
      <button
        type="button"
        aria-label={open ? copy.closeLabel : copy.openLabel}
        aria-expanded={open}
        title={open ? copy.closeLabel : copy.openLabel}
        onMouseEnter={() => {
          if (tucked) setTucked(false);
          resetIdleTimer();
        }}
        onPointerDown={onLauncherPointerDown}
        onPointerMove={onLauncherPointerMove}
        onPointerUp={onLauncherPointerUp}
        className={`group hidden md:flex items-center select-none touch-none ${
          draggingLauncher ? "cursor-grabbing scale-105" : "cursor-grab"
        }`}
        style={{
          position: "fixed",
          zIndex: 70,
          ...(launcherDragPos
            ? { left: launcherDragPos.x, top: launcherDragPos.y }
            : {
                bottom: isMapPage ? 96 : 24,
                ...(side === "left" ? { left: 16 } : { right: 16 }),
                opacity: !open && tucked ? 0.65 : 1,
                transition: "opacity 0.28s ease, transform 0.28s ease",
              }),
        }}
      >
        {side === "right" && (
          <span className="mr-2 whitespace-nowrap rounded-full border-2 border-ink bg-ink text-white text-sm font-semibold px-4 py-2 opacity-0 pointer-events-none transition-opacity duration-200 group-hover:opacity-100">
            {open ? copy.closeLabel : copy.openLabel}
          </span>
        )}
        <span className="relative grid place-items-center w-[60px] h-[60px] rounded-full border-2 border-ink bg-[#f7e3b3] shadow-[0_6px_0_rgba(23,53,43,0.85),0_14px_30px_rgba(23,53,43,0.3)] hover:-translate-y-0.5 transition-transform">
          <Image
            src="/titiklapak-logo-teal.png"
            alt=""
            width={176}
            height={176}
            style={{ width: 46, height: 46, objectFit: "contain" }}
          />
          <span className="absolute -top-1 -right-1 grid place-items-center w-5 h-5 rounded-full border-2 border-ink bg-brick text-white">
            {open ? (
              <X className="w-3 h-3" />
            ) : !open && tucked ? (
              <Moon className="w-2.5 h-2.5" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
          </span>
        </span>
        {side === "left" && (
          <span className="ml-2 whitespace-nowrap rounded-full border-2 border-ink bg-ink text-white text-sm font-semibold px-4 py-2 opacity-0 pointer-events-none transition-opacity duration-200 group-hover:opacity-100">
            {open ? copy.closeLabel : copy.openLabel}
          </span>
        )}
      </button>
    </>
  );
}
