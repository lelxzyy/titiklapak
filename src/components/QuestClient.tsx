"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Download, Stamp, MapPin } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import type { GuestStamp } from "./QuestCheckInButton";

interface ZoneItem {
  id: string;
  code: string;
  name: string;
  description: string;
  color: string;
  location?: { name: string; slug: string } | null;
}

interface ServerStamp {
  id: string;
  zoneId: string;
  standCode: string;
  standName: string;
  createdAt: string;
  zone: ZoneItem;
}

export function QuestClient({
  zones,
  serverStamps,
  userName,
}: {
  zones: ZoneItem[];
  serverStamps: ServerStamp[];
  userName: string | null;
}) {
  const { lang } = useLanguage();
  const isEn = lang === "en";
  const [guestStamps, setGuestStamps] = useState<GuestStamp[]>([]);
  const [downloadStatus, setDownloadStatus] = useState<"idle" | "done">("idle");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem("titik_lapak_guest_stamps");
        if (raw) setGuestStamps(JSON.parse(raw));
      } catch {
        // ignore
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const collectedByZone = useMemo(() => {
    const map = new Map<
      string,
      { standCode: string; standName: string; createdAt: string }
    >();
    for (const g of guestStamps) {
      map.set(g.zoneId, {
        standCode: g.standCode,
        standName: g.standName,
        createdAt: g.createdAt,
      });
    }
    for (const s of serverStamps) {
      map.set(s.zoneId, {
        standCode: s.standCode,
        standName: s.standName,
        createdAt: s.createdAt,
      });
    }
    return map;
  }, [guestStamps, serverStamps]);

  const totalZones = zones.length;
  const collectedCount = zones.filter((z) => collectedByZone.has(z.id)).length;
  const sunmorZones = zones.filter((z) => z.code.startsWith("ZONA-"));
  const sunmorCollected = sunmorZones.filter((z) =>
    collectedByZone.has(z.id)
  ).length;

  const badgeTitle =
    sunmorCollected >= 4 || collectedCount >= totalZones
      ? isEn
        ? "SUNMOR CONQUEROR"
        : "PENAKLUK SUNMOR"
      : collectedCount >= 2
      ? isEn
        ? "SNACK HUNTER"
        : "PEMBURU JAJANAN"
      : isEn
      ? "ROOKIE EXPLORER"
      : "PENJELAJAH PEMULA";

  const isMaster = sunmorCollected >= 4 || collectedCount >= totalZones;

  function downloadStoryCard() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // TitikLapak v2 Wayfinding Palette (Leaf Green + Warm Cream + Ink)
    ctx.fillStyle = "#17624A";
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = "#FBF3DF";
    ctx.fillRect(72, 120, 936, 1680);
    ctx.strokeStyle = "#17352B";
    ctx.lineWidth = 8;
    ctx.strokeRect(72, 120, 936, 1680);

    ctx.fillStyle = "#17352B";
    ctx.font = "900 32px Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TITIK LAPAK · PASAR QUEST", 540, 220);

    ctx.beginPath();
    ctx.moveTo(140, 260);
    ctx.lineTo(940, 260);
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = "#C7432B";
    ctx.font = "900 76px Poppins, sans-serif";
    ctx.fillText(badgeTitle, 540, 410);

    ctx.fillStyle = "#17352B";
    ctx.font = "700 34px Poppins, sans-serif";
    ctx.fillText(
      userName ? `Explorer: ${userName.toUpperCase()}` : "PASAR RAKYAT EXPLORER",
      540,
      485
    );

    ctx.fillStyle = "#FFFDF7";
    ctx.fillRect(190, 560, 700, 180);
    ctx.strokeStyle = "#17352B";
    ctx.lineWidth = 6;
    ctx.strokeRect(190, 560, 700, 180);

    ctx.fillStyle = "#17352B";
    ctx.font = "900 68px Poppins, sans-serif";
    ctx.fillText(
      `${collectedCount} / ${totalZones} ${isEn ? "ZONES" : "ZONA"}`,
      540,
      655
    );
    ctx.font = "700 26px Poppins, sans-serif";
    ctx.fillText(
      isEn ? "DIGITAL STAMPS COLLECTED" : "STEMPEL DIGITAL TERKUMPUL",
      540,
      705
    );

    // Prioritaskan zona yang sudah di-check-in tampil paling atas di kartu IG Story
    const sortedStoryZones = [...zones].sort((a, b) => {
      const aGot = collectedByZone.has(a.id) ? 0 : 1;
      const bGot = collectedByZone.has(b.id) ? 0 : 1;
      if (aGot !== bGot) return aGot - bGot;
      return a.code.localeCompare(b.code);
    });

    let y = 840;
    sortedStoryZones.slice(0, 6).forEach((z) => {
      const got = collectedByZone.get(z.id);
      ctx.fillStyle = got ? "#17624A" : "#FFFDF7";
      ctx.fillRect(140, y, 800, 115);
      ctx.strokeStyle = "#17352B";
      ctx.lineWidth = 4;
      ctx.strokeRect(140, y, 800, 115);

      ctx.textAlign = "left";
      ctx.fillStyle = got ? "#FFFDF7" : "#17352B";
      ctx.font = "900 30px Poppins, sans-serif";
      ctx.fillText(`${z.code} · ${z.name.slice(0, 28)}`, 175, y + 50);

      ctx.font = "600 24px Poppins, sans-serif";
      ctx.fillText(
        got
          ? `Check-in: ${got.standCode} (${got.standName.slice(0, 24)})`
          : isEn
          ? "Not visited yet"
          : "Belum dikunjungi",
        175,
        y + 88
      );
      y += 140;
    });

    ctx.textAlign = "center";
    ctx.fillStyle = "#17352B";
    ctx.font = "800 28px Poppins, sans-serif";
    ctx.fillText("EXPLORE. DISCOVER. ENJOY PASAR RAKYAT.", 540, 1735);

    const fileName = `titik-lapak-${badgeTitle.toLowerCase().replace(/\s+/g, "-")}.png`;

    const triggerLink = (href: string, revokeAfter = false) => {
      const link = document.createElement("a");
      link.href = href;
      link.download = fileName;
      link.rel = "noopener";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (revokeAfter) {
        setTimeout(() => URL.revokeObjectURL(href), 1500);
      }
      setDownloadStatus("done");
      setTimeout(() => setDownloadStatus("idle"), 2400);
    };

    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => {
        if (!blob) {
          triggerLink(canvas.toDataURL("image/png"));
          return;
        }
        const blobUrl = URL.createObjectURL(blob);
        triggerLink(blobUrl, true);
      }, "image/png");
    } else {
      triggerLink(canvas.toDataURL("image/png"));
    }
  }

  return (
    <div className="space-y-8">
      {/* Progress & Badge Banner */}
      <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="min-w-0 lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3.5 py-1 text-[11px] font-black uppercase tracking-wider whitespace-nowrap ${
                isMaster ? "bg-leaf text-white" : "bg-sun text-ink"
              }`}
            >
              <Award className="w-4 h-4 shrink-0" /> BADGE: {badgeTitle}
            </span>
            <span className="text-xs font-extrabold uppercase text-ink-2">
              {collectedCount} / {totalZones}{" "}
              {isEn ? "Zones Collected" : "Zona Terkumpul"}
            </span>
          </div>

          <h2 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-ink">
            {isMaster
              ? isEn
                ? "Congrats! You Are a Sunmor Conqueror!"
                : "Selamat! Kamu Penakluk Sunmor!"
              : isEn
              ? "Collect Stamps From Every Zone!"
              : "Kumpulkan Stempel Tiap Zona!"}
          </h2>

          <p className="text-xs sm:text-sm text-ink-2 leading-relaxed">
            {isEn
              ? "Visit any booth detail page and tap Check-in & Claim Stamp. Collect all zones to unlock the PENAKLUK SUNMOR badge and download your IG Story card!"
              : "Kunjungi halaman detail lapak di berbagai zona lalu klik tombol Check-in & Klaim Stempel. Kumpulkan semua zona untuk membuka gelar PENAKLUK SUNMOR dan unduh kartu Instagram Story!"}
          </p>

          <div className="w-full h-4 rounded-full border-2 border-ink bg-paper overflow-hidden">
            <div
              className="h-full bg-leaf transition-all duration-500"
              style={{
                width: `${
                  totalZones > 0
                    ? Math.round((collectedCount / totalZones) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        {/* Shareable Card Preview + Download Button */}
        <div className="min-w-0 lg:col-span-5 bg-leaf border-2 border-ink rounded-2xl p-4 shadow-[0_3px_0_#17352b] space-y-3">
          <div className="bg-paper border-2 border-ink rounded-xl p-4 text-center space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-ink-2">
              TITIK LAPAK · IG STORY CARD
            </p>
            <p className="text-xl font-black uppercase text-brick">
              {badgeTitle}
            </p>
            <p className="text-xs font-bold text-ink">
              {collectedCount} / {totalZones} {isEn ? "Zones" : "Zona"} ·{" "}
              {userName ?? (isEn ? "Market Explorer" : "Penjelajah Pasar")}
            </p>
          </div>
          <button
            type="button"
            onClick={downloadStoryCard}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-5 py-3 text-xs font-extrabold uppercase tracking-wider shadow-[0_2px_0_#17352b] hover:bg-card active:translate-y-px transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">
              {downloadStatus === "done"
                ? isEn
                  ? "Card Downloaded!"
                  : "Kartu Terunduh!"
                : isEn
                ? "Download Card (PNG)"
                : "Unduh Kartu (PNG)"}
            </span>
          </button>
        </div>
      </div>

      {/* Zone Stamp Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {zones.map((zone) => {
          const stamp = collectedByZone.get(zone.id);
          return (
            <div
              key={zone.id}
              className={`min-w-0 border-2 border-ink rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all ${
                stamp
                  ? "bg-card shadow-[0_3px_0_#17352b]"
                  : "bg-paper-2 opacity-90"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border-2 border-ink bg-paper px-2.5 py-0.5 text-[10px] font-black uppercase text-ink">
                    {zone.code}
                  </span>
                  {stamp ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-ink bg-leaf text-white px-2.5 py-0.5 text-[10px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" />{" "}
                      {isEn ? "STAMPED" : "TERKLAIM"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[10px] font-bold uppercase text-ink-2">
                      <Stamp className="w-3 h-3" />{" "}
                      {isEn ? "PENDING" : "BELUM"}
                    </span>
                  )}
                </div>

                <h3 className="text-base font-black text-ink">{zone.name}</h3>
                <p className="text-xs text-ink-2">{zone.description}</p>
              </div>

              {stamp ? (
                <div className="pt-3 border-t border-line flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-ink truncate">
                    Check-in: {stamp.standCode}
                  </span>
                  <Link
                    href={`/stands/${stamp.standCode}`}
                    className="font-extrabold text-brick hover:underline shrink-0 whitespace-nowrap"
                  >
                    {isEn ? "View →" : "Lihat →"}
                  </Link>
                </div>
              ) : (
                <Link
                  href={`/map${
                    zone.location ? `?location=${zone.location.slug}` : ""
                  }`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-ink text-white py-2 text-[11px] font-extrabold uppercase tracking-wider hover:bg-leaf"
                >
                  <MapPin className="w-3.5 h-3.5" />{" "}
                  {isEn ? `Find Booth in ${zone.code}` : `Cari Lapak di ${zone.code}`}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
