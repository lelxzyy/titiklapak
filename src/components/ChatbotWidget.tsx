"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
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
} from "lucide-react";

interface ChatMessage {
  role: "assistant" | "user";
  text: string;
}

const LAUNCHER_IDLE_MS = 4500;
const PANEL_IDLE_MS = 20000;

/**
 * Tampilan chatbot AI floating yang fleksibel (draggable) & auto-sleep/tuck.
 */
export function ChatbotWidget() {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const isMapPage = pathname?.startsWith("/map") ?? false;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [tucked, setTucked] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Launcher dock position: snapped side + vertical bottom offset
  const [side, setSide] = useState<"left" | "right">("right");
  const [bottomOffset, setBottomOffset] = useState<number>(110);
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
        "Halo! Aku Titi. Aku bisa bantu cari booth, menu, zona, dan jam buka di 6 kawasan Sunmor Jogja. Lagi pengen cari apa pagi ini?",
      placeholder: "Tanya booth atau menu…",
      disclaimer:
        "Didukung Groq AI dengan data booth live — tetap cek status & harga terbaru sebelum berkunjung.",
      openLabel: "Tanya Titi",
      closeLabel: "Tutup chat",
      sleepLabel: "Istirahatkan Titi ke pinggir",
      sendLabel: "Kirim",
      attachLabel: "Lampirkan gambar (segera)",
      quick: [
        { icon: Search, label: "Cari booth kopi", prompt: "Booth kopi di mana?" },
        { icon: MapPin, label: "Lihat peta zona", prompt: "Gimana cara lihat peta zona?" },
        { icon: Clock, label: "Jam buka Sunmor", prompt: "Sunmor buka jam berapa?" },
        { icon: Store, label: "Daftarkan booth", prompt: "Cara daftarkan booth gimana?" },
      ],
      replies: {
        coffee:
          "Untuk kopi, buka Katalog Booth lalu cari “kopi” — hasilnya bisa difilter per kawasan, zona, dan status buka.",
        map: "Buka menu Peta Zona, pilih kawasan di dropdown atas, lalu ketuk marker kode stand (misalnya SM-B012 atau MGW-C01) untuk lihat detail dan estimasi rute jalan kakinya.",
        hours:
          "Sunmor Jogja umumnya buka setiap Minggu pukul 06.00–12.00 WIB (Jl. Sudirman 06.00–09.00, Maguwoharjo & Denggung 06.00–10.00, sedangkan Malioboro buka Sabtu & Minggu 05.00–09.00 WIB).",
        register:
          "Klik tombol Daftarkan Booth, isi data booth, lalu tim akan verifikasi di lokasi sebelum booth tampil di katalog dan peta.",
        fallback:
          "Pertanyaan bagus! Model AI-ku masih disiapkan, jadi jawaban ini masih contoh. Sementara itu, coba cari lewat Katalog Booth atau Peta Zona lintas 6 kawasan Sunmor Jogja.",
      },
    },
    en: {
      name: "Titi AI",
      badge: "Jogja Assistant",
      subtitle: "Drag header to move",
      greeting:
        "Hi! I'm Titi. I can help you find booths, menus, zones, and opening hours across all 6 Jogja Sunmor areas. What are you looking for?",
      placeholder: "Ask about booths or menus…",
      disclaimer:
        "Powered by Groq AI with live booth data — please double-check status & prices before visiting.",
      openLabel: "Ask Titi",
      closeLabel: "Close chat",
      sleepLabel: "Tuck Titi to the side",
      sendLabel: "Send",
      attachLabel: "Attach an image (coming soon)",
      quick: [
        { icon: Search, label: "Find coffee booths", prompt: "Where are the coffee booths?" },
        { icon: MapPin, label: "View zone map", prompt: "How do I view the zone map?" },
        { icon: Clock, label: "Sunmor hours", prompt: "What time does Sunmor open?" },
        { icon: Store, label: "Register a booth", prompt: "How do I register a booth?" },
      ],
      replies: {
        coffee:
          "For coffee, open the Booth Catalog and search “coffee” — you can filter by area, zone, and opening status.",
        map: "Open the Zone Map menu, pick an area in the top dropdown, then tap a stand-code marker (like SM-B012 or MGW-C01) to see details and a walking route estimate.",
        hours:
          "Jogja Sunmor markets generally open Sundays 06:00–12:00 WIB (Sudirman 06:00–09:00, Maguwoharjo & Denggung 06:00–10:00, and Malioboro Sat & Sun 05:00–09:00 WIB).",
        register:
          "Tap Register Booth, fill in your booth details, and our team will verify it on site before it appears in the catalog and map.",
        fallback:
          "Good question! My AI model is still being prepared, so this reply is a sample. Meanwhile, explore the Booth Catalog or Zone Map across all 6 Jogja Sunmor areas.",
      },
    },
  }[lang];

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, typing, open]);

  function replyFor(text: string): string {
    const q = text.toLowerCase();
    if (/(kopi|coffee|ngopi)/.test(q)) return copy.replies.coffee;
    if (/(peta|zona|map|zone|rute|route)/.test(q)) return copy.replies.map;
    if (/(jam|buka|tutup|hours|open|close|minggu|sunday)/.test(q))
      return copy.replies.hours;
    if (/(daftar|register|jualan|pedagang|merchant)/.test(q))
      return copy.replies.register;
    return copy.replies.fallback;
  }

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
        body: JSON.stringify({ messages: nextMessages.slice(-10), lang }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      const replyText =
        data.reply || data.error || replyFor(text);
      setMessages((m) => [...m, { role: "assistant", text: replyText }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", text: replyFor(text) }]);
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

    // Tap/click behavior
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
            width: "min(360px, calc(100vw - 24px))",
            height: "min(500px, calc(100dvh - 168px))",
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
          <div className="px-4 pt-3 flex flex-wrap gap-1.5">
            {copy.quick.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => send(item.prompt)}
                className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-3 py-1.5 text-xs font-semibold hover:border-ink transition-colors cursor-pointer"
              >
                <item.icon className="w-3.5 h-3.5 text-brick" />
                {item.label}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
            style={{ minHeight: 0 }}
          >
            {[{ role: "assistant" as const, text: copy.greeting }, ...messages].map(
              (msg, i) =>
                msg.role === "assistant" ? (
                  <div key={i} className="flex items-start gap-2.5 max-w-[92%]">
                    <span className="grid place-items-center w-8 h-8 rounded-full border-[1.5px] border-ink bg-[#f7e3b3] overflow-hidden shrink-0 mt-0.5">
                      <Image
                        src="/titiklapak-logo-teal.png"
                        alt=""
                        width={176}
                        height={176}
                        style={{ width: 24, height: 24, objectFit: "contain" }}
                      />
                    </span>
                    <p className="min-w-0 break-words rounded-2xl rounded-tl-md border-[1.5px] border-line bg-card px-3.5 py-2.5 text-sm leading-relaxed shadow-[0_2px_0_rgba(23,53,43,0.12)]">
                      {msg.text}
                    </p>
                  </div>
                ) : (
                  <div key={i} className="flex justify-end">
                    <p className="max-w-[85%] min-w-0 break-words rounded-2xl rounded-tr-md border-[1.5px] border-ink bg-leaf text-white px-3.5 py-2.5 text-sm leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                )
            )}
            {typing && (
              <div className="flex items-center gap-2.5">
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
          <div className="px-4 pb-3 pt-1 bg-[#fffaf0]">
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
                className="grid place-items-center w-11 h-11 rounded-2xl border-[1.5px] border-line bg-card text-ink-2 shrink-0 cursor-not-allowed opacity-70"
              >
                <ImagePlus className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  resetIdleTimer();
                }}
                placeholder={copy.placeholder}
                aria-label={copy.placeholder}
                className="flex-1 min-w-0 h-11 px-4 rounded-full border-[1.5px] border-line bg-card text-sm font-medium focus:outline-none focus:border-leaf"
              />
              <button
                type="submit"
                aria-label={copy.sendLabel}
                disabled={!input.trim() || typing}
                className="grid place-items-center w-11 h-11 rounded-2xl border-2 border-ink bg-brick text-white shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform disabled:opacity-50 disabled:translate-y-0 cursor-pointer shrink-0"
              >
                <Send className="w-4.5 h-4.5" />
              </button>
            </form>
            <p className="text-[11px] font-medium text-ink-2 text-center leading-snug mt-2.5 px-2">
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

      {/* Desktop: Tombol bulat seperti awal (bisa digeser & auto-sleep redup) */}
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
