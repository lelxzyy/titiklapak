"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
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
} from "lucide-react";

interface ChatMessage {
  role: "assistant" | "user";
  text: string;
}

/**
 * Tampilan chatbot AI floating (UI dulu, model menyusul).
 * Jawaban saat ini masih contoh lokal berbasis kata kunci sederhana.
 */
export function ChatbotWidget() {
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [tucked, setTucked] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const swipedAt = useRef(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const copy = {
    id: {
      name: "Titi AI",
      badge: "Asisten Sunmor",
      subtitle: "Teman jelajah TitikLapak",
      greeting:
        "Halo! Aku Titi. Aku bisa bantu cari booth, menu, zona, dan jam buka di Sunmor UGM. Lagi pengen cari apa pagi ini?",
      placeholder: "Tanya booth atau menu…",
      disclaimer:
        "Tampilan awal — model AI-nya menyusul. Jawaban saat ini masih contoh, tetap cek detail booth-nya ya.",
      openLabel: "Tanya Titi",
      closeLabel: "Tutup chat",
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
          "Untuk kopi, buka Katalog Booth lalu cari “kopi” — hasilnya bisa difilter per zona dan status buka. Nanti kalau model AI-nya sudah nyambung, aku bisa langsung tunjukkan booth terdekat dari posisimu.",
        map: "Buka menu Peta Zona, lalu ketuk marker kode stand (misalnya SM-B012) untuk lihat detail dan estimasi rute jalan kakinya.",
        hours:
          "Sunmor UGM buka setiap Minggu pukul 06.00–11.30 WIB. Status tiap booth mengikuti jadwal dan update terakhir pedagangnya.",
        register:
          "Klik tombol Daftarkan Booth, isi data booth, lalu tim akan verifikasi di lokasi sebelum booth tampil di katalog dan peta. Gratis selama masa pilot.",
        fallback:
          "Pertanyaan bagus! Model AI-ku masih disiapkan, jadi jawaban ini masih contoh. Sementara itu, coba cari lewat Katalog Booth atau Peta Zona — atau tanya soal kopi, peta, jam buka, dan pendaftaran booth.",
      },
    },
    en: {
      name: "Titi AI",
      badge: "Sunmor Assistant",
      subtitle: "Your TitikLapak exploring buddy",
      greeting:
        "Hi! I'm Titi. I can help you find booths, menus, zones, and opening hours at Sunmor UGM. What are you looking for this morning?",
      placeholder: "Ask about booths or menus…",
      disclaimer:
        "Early UI — the AI model comes next. Replies are samples for now, please double-check booth details.",
      openLabel: "Ask Titi",
      closeLabel: "Close chat",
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
          "For coffee, open the Booth Catalog and search “coffee” — you can filter by zone and opening status. Once the AI model is connected, I'll point you to the nearest booth from your position.",
        map: "Open the Zone Map menu, then tap a stand-code marker (for example SM-B012) to see details and a walking route estimate.",
        hours:
          "Sunmor UGM opens every Sunday, 06.00–11.30 WIB. Each booth's status follows its schedule and the merchant's latest update.",
        register:
          "Tap Register Booth, fill in your booth details, and our team will verify it on site before it appears in the catalog and map. Free during the pilot.",
        fallback:
          "Good question! My AI model is still being prepared, so this reply is a sample. Meanwhile, try the Booth Catalog or Zone Map — or ask about coffee, the map, opening hours, and booth registration.",
      },
    },
  }[lang];

  useEffect(() => {
    setMessages([{ role: "assistant", text: copy.greeting }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing, open]);

  function replyFor(text: string): string {
    const q = text.toLowerCase();
    if (/(kopi|coffee|ngopi)/.test(q)) return copy.replies.coffee;
    if (/(peta|zona|map|zone|rute|route)/.test(q)) return copy.replies.map;
    if (/(jam|buka|tutup|hours|open|close|minggu|sunday)/.test(q)) return copy.replies.hours;
    if (/(daftar|register|jualan|pedagang|merchant)/.test(q)) return copy.replies.register;
    return copy.replies.fallback;
  }

  function send(raw: string) {
    const text = raw.trim();
    if (!text || typing) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setTyping(true);
    window.setTimeout(() => {
      setMessages((m) => [...m, { role: "assistant", text: replyFor(text) }]);
      setTyping(false);
    }, 750);
  }

  return (
    <>
      {open && (
        <section
          aria-label={copy.name}
          className="fixed right-4 bottom-24 flex flex-col border-2 border-ink shadow-[0_18px_50px_rgba(23,53,43,0.35)] overflow-hidden"
          style={{
            position: "fixed",
            right: 16,
            zIndex: 70,
            width: "min(360px, calc(100vw - 32px))",
            height: "min(500px, calc(100dvh - 176px))",
            borderRadius: 28,
            backgroundColor: "#fffaf0",
          }}
        >
          {/* Header */}
          <header className="flex items-center gap-3 px-4 py-3.5 bg-card border-b-2 border-dashed border-line">
            <span className="relative shrink-0">
              <span className="grid place-items-center w-11 h-11 rounded-full border-2 border-ink bg-[#f7e3b3] overflow-hidden">
                <Image
                  src="/titiklapak-logo-teal.png"
                  alt=""
                  width={176}
                  height={176}
                  style={{ width: 34, height: 34, objectFit: "contain" }}
                />
              </span>
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-leaf border-2 border-card" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-2">
                <span className="font-display font-semibold text-[17px]">{copy.name}</span>
                <span className="rounded-full bg-[#dff2e4] text-[#11603f] px-2 py-0.5 text-[10px] font-semibold">
                  {copy.badge}
                </span>
              </span>
              <span className="block text-xs font-medium text-ink-2 truncate">
                {copy.subtitle} ✨
              </span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={copy.closeLabel}
              className="grid place-items-center w-9 h-9 rounded-full border-2 border-ink bg-paper-2 hover:bg-brick hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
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
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3" style={{ minHeight: 0 }}>
            {messages.map((msg, i) =>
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
                onChange={(e) => setInput(e.target.value)}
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

      {/* HP: tab chatbot di pinggir kanan, di atas navbar bawah, bisa di-swipe */}
      {!open && (
        <button
          type="button"
          aria-label={copy.openLabel}
          title={copy.openLabel}
          onClick={() => {
            if (Date.now() - swipedAt.current < 350) return;
            if (tucked) setTucked(false);
            else setOpen(true);
          }}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchStartX.current;
            touchStartX.current = null;
            if (dx < -24) {
              swipedAt.current = Date.now();
              setTucked(false);
              setOpen(true);
            } else if (dx > 24) {
              swipedAt.current = Date.now();
              setTucked(true);
            }
          }}
          className="md:hidden flex items-center gap-1.5 rounded-l-full border-2 border-r-0 border-ink bg-[#f7e3b3] pl-2 pr-3 py-2 shadow-[0_6px_20px_rgba(23,53,43,0.35)] cursor-pointer"
          style={{
            position: "fixed",
            right: 0,
            bottom: 128,
            zIndex: 70,
            transform: tucked ? "translateX(62%)" : "translateX(10%)",
            transition: "transform 0.25s ease",
            touchAction: "pan-y",
          }}
        >
          <ChevronLeft className="w-4 h-4 text-ink shrink-0" />
          <span className="grid place-items-center w-10 h-10 rounded-full border-2 border-ink bg-card overflow-hidden shrink-0">
            <Image
              src="/titiklapak-logo-teal.png"
              alt=""
              width={176}
              height={176}
              style={{ width: 32, height: 32, objectFit: "contain" }}
            />
          </span>
          <span className="text-xs font-semibold text-ink">Titi</span>
        </button>
      )}

      {/* Desktop: floating button, tetap tampil saat panel terbuka, klik untuk menutup */}
      {(
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? copy.closeLabel : copy.openLabel}
          aria-expanded={open}
          title={open ? copy.closeLabel : copy.openLabel}
          className="group fixed right-4 bottom-6 hidden md:flex items-center cursor-pointer"
          style={{ position: "fixed", right: 16, bottom: 24, zIndex: 70 }}
        >
          <span className="mr-2 whitespace-nowrap rounded-full border-2 border-ink bg-ink text-white text-sm font-semibold px-4 py-2 opacity-0 pointer-events-none transition-opacity duration-200 group-hover:opacity-100">
            {open ? copy.closeLabel : copy.openLabel}
          </span>
          <span className="relative grid place-items-center w-[60px] h-[60px] rounded-full border-2 border-ink bg-[#f7e3b3] shadow-[0_6px_0_rgba(23,53,43,0.85),0_14px_30px_rgba(23,53,43,0.3)] hover:-translate-y-0.5 transition-transform">
            <Image
              src="/titiklapak-logo-teal.png"
              alt=""
              width={176}
              height={176}
              style={{ width: 46, height: 46, objectFit: "contain" }}
            />
            <span className="absolute -top-1 -right-1 grid place-items-center w-5 h-5 rounded-full border-2 border-ink bg-brick text-white">
              {open ? <X className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
            </span>
          </span>
        </button>
      )}
    </>
  );
}
