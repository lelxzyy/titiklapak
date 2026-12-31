"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Wallet,
  Sparkles,
  Loader2,
  Store,
  LocateFixed,
  Route,
  Navigation,
} from "lucide-react";
import { formatIDR } from "@/lib/stand-status";
import { getLocationMeta } from "@/lib/locations-meta";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";
import { useLanguage } from "@/lib/i18n";

interface BudgetItem {
  id: string;
  standCode: string;
  standName: string;
  zoneCode: string;
  locationName: string;
  locationSlug: string;
  categorySlug: string;
  categoryName: string;
  productName: string;
  price: number;
  remaining: number;
  distanceMeters?: number | null;
  image: string;
  isSample?: boolean;
}

interface BudgetCombo {
  id: string;
  food: BudgetItem;
  drink: BudgetItem;
  totalPrice: number;
  remaining: number;
  sameZone: boolean;
}

const PRESETS = [10000, 15000, 20000, 25000, 30000, 50000];

export function BudgetHunterWidget({
  locations = [],
}: {
  locations?: Array<{
    id: string;
    slug: string;
    name: string;
    city?: string;
    centerLat?: number;
    centerLng?: number;
  }>;
}) {
  const router = useRouter();
  const { lang, categoryName } = useLanguage();
  const isEn = lang === "en";

  const MODE_FILTERS = [
    { id: "combo", label: isEn ? "Food + Drink Combo" : "Paket Makan + Minum" },
    { id: "food", label: isEn ? "Food & Snacks" : "Makanan & Camilan" },
    { id: "drinks", label: isEn ? "Drinks Only" : "Minuman Saja" },
    { id: "fashion", label: "Fashion" },
    { id: "accessories", label: isEn ? "Accessories" : "Aksesoris" },
    { id: "handmade", label: isEn ? "Handmade" : "Kerajinan" },
    { id: "all", label: isEn ? "All Categories" : "Semua Kategori" },
  ];

  const [budget, setBudget] = useState(20000);
  const [locationSlug, setLocationSlug] = useState("all");
  const [mode, setMode] = useState("combo");
  const [combos, setCombos] = useState<BudgetCombo[]>([]);
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [openBoothCount, setOpenBoothCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [userLoc, setUserLoc] = useState<[number, number] | null>(null);
  const [locStatus, setLocStatus] = useState<string | null>(null);
  const [routingComboId, setRoutingComboId] = useState<string | null>(null);

  const selectedArea =
    locationSlug !== "all"
      ? locations.find((l) => l.slug === locationSlug) ?? null
      : null;
  const fallbackMeta = getLocationMeta(
    locationSlug !== "all" ? locationSlug : "sunmor-ugm",
    selectedArea
  );

  const detectLocation = () => {
    setLocStatus(isEn ? "Locating..." : "Mencari lokasi...");
    const applyFallback = () => {
      setUserLoc(fallbackMeta.simStart);
      setLocStatus(
        isEn ? `${fallbackMeta.shortName} Area` : `Area ${fallbackMeta.shortName}`
      );
    };
    if (!navigator.geolocation) {
      applyFallback();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLoc([pos.coords.latitude, pos.coords.longitude]);
        setLocStatus(isEn ? "Location Active" : "Lokasi Aktif");
      },
      () => {
        applyFallback();
      },
      { enableHighAccuracy: true, timeout: 4000 }
    );
  };

  const handleTrackAndRouteCombo = (combo: BudgetCombo) => {
    setRoutingComboId(combo.id);
    const areaRecord = locations.find(
      (l) => l.slug === combo.food.locationSlug
    );
    const areaStart = getLocationMeta(combo.food.locationSlug, areaRecord ?? {
      slug: combo.food.locationSlug,
      name: combo.food.locationName,
    }).simStart;
    const go = (lat: number, lng: number) => {
      router.push(
        `/map?stops=${encodeURIComponent(
          `${combo.food.standCode},${combo.drink.standCode}`
        )}&location=${encodeURIComponent(
          combo.food.locationSlug
        )}&lat=${lat}&lng=${lng}`
      );
    };

    if (userLoc) {
      go(userLoc[0], userLoc[1]);
      return;
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: [number, number] = [
            pos.coords.latitude,
            pos.coords.longitude,
          ];
          setUserLoc(coords);
          setLocStatus(isEn ? "Location Active" : "Lokasi Aktif");
          go(coords[0], coords[1]);
        },
        () => {
          go(areaStart[0], areaStart[1]);
        },
        { enableHighAccuracy: true, timeout: 3000 }
      );
    } else {
      go(areaStart[0], areaStart[1]);
    }
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const timer = setTimeout(() => {
      setLoading(true);
      const locParams = userLoc
        ? `&lat=${userLoc[0]}&lng=${userLoc[1]}`
        : "";
      fetch(
        `/api/budget-hunter?budget=${encodeURIComponent(
          budget
        )}&location=${encodeURIComponent(
          locationSlug
        )}&mode=${encodeURIComponent(mode)}${locParams}`,
        { signal: controller.signal }
      )
        .then(async (r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((d) => {
          if (!active) return;
          setCombos(Array.isArray(d?.combos) ? d.combos : []);
          setItems(Array.isArray(d?.items) ? d.items : []);
          setOpenBoothCount(
            typeof d?.openBoothCount === "number" ? d.openBoothCount : 0
          );
        })
        .catch(() => {
          if (!active) return;
          setCombos([]);
          setItems([]);
          setOpenBoothCount(0);
        })
        .finally(() => {
          clearTimeout(timeoutId);
          if (active) setLoading(false);
        });
    }, 120);

    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [budget, locationSlug, mode, userLoc]);

  const isEmpty = mode === "combo" ? combos.length === 0 : items.length === 0;

  return (
    <div className="min-w-0 bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-5 sm:p-8 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-leaf text-white px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
            <Wallet className="w-3.5 h-3.5" />{" "}
            {isEn ? "BUDGET HUNTER MODE" : "MODE BUDGET HUNTER"}
          </span>
          <h3 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-ink leading-tight">
            {isEn
              ? "Find Deals Within Your Pocket Money"
              : "Cari Jajanan Sesuai Sisa Uang"}
          </h3>
          <p className="text-xs sm:text-sm text-ink-2">
            {isEn
              ? "Match your pocket money — pick a Food + Drink combo or filter open booths by category."
              : "Sesuaikan dengan sisa uangmu — pilih paket Makan + Minum atau kategori lain yang sedang buka."}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full xl:w-auto xl:shrink-0">
          <button
            type="button"
            onClick={detectLocation}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-full border-2 border-ink text-xs font-extrabold uppercase cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
              userLoc
                ? "bg-leaf text-white"
                : "bg-paper-2 text-ink hover:bg-sun"
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5 shrink-0" />
            {locStatus ?? (isEn ? "My Location" : "Lokasi Saya")}
          </button>

          {locations.length > 0 && (
            <select
              id="budget-location-select"
              name="budgetLocation"
              aria-label={isEn ? "Filter area" : "Filter kawasan"}
              value={locationSlug}
              onChange={(e) => setLocationSlug(e.target.value)}
              className="w-full sm:w-auto sm:min-w-[190px] sm:max-w-[250px] h-10 pl-3.5 pr-9 rounded-full border-2 border-ink bg-paper text-xs font-extrabold uppercase cursor-pointer"
            >
              <option value="all">
                {isEn ? "All Areas" : "Semua Kawasan"}
              </option>
              {locations.map((l) => (
                <option key={l.id} value={l.slug}>
                  {getLocationMeta(l).shortName}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Kontrol Budget: HP bertumpuk rapi · iPad 2 kolom penuh + 6 preset rata · Desktop 1 baris utuh sejajar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:items-end xl:justify-between gap-3">
        {/* 1. Budget Sendiri */}
        <div className="order-1 space-y-1 xl:shrink-0">
          <label
            htmlFor="budget-custom-input"
            className="block text-[10px] font-black uppercase tracking-wider text-ink-2"
          >
            {isEn ? "Custom Budget" : "Budget Sendiri"}
          </label>
          <div className="flex items-center gap-1.5 rounded-full border-2 border-ink bg-paper px-3.5 h-10 w-full xl:w-36">
            <span className="text-xs font-black text-brick">Rp</span>
            <input
              id="budget-custom-input"
              name="budgetAmount"
              type="number"
              min={5000}
              step={1000}
              value={budget}
              placeholder={isEn ? "Custom" : "Nominal"}
              onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))}
              className="w-full bg-transparent text-sm font-black text-ink focus:outline-none"
            />
          </div>
        </div>

        {/* 2. Preset Nominal */}
        <div className="order-2 sm:order-3 sm:col-span-2 xl:order-2 xl:flex-1 grid grid-cols-3 sm:grid-cols-6 xl:flex xl:items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setBudget(p)}
              className={`whitespace-nowrap rounded-full border-2 border-ink px-2 sm:px-3 h-9 sm:h-10 text-[11px] sm:text-xs font-extrabold cursor-pointer transition-colors ${
                budget === p
                  ? "bg-ink text-white"
                  : "bg-paper text-ink hover:bg-sun"
              }`}
            >
              {formatIDR(p)}
            </button>
          ))}
        </div>

        {/* 3. Kategori */}
        <div className="order-3 sm:order-2 xl:order-3 space-y-1 xl:shrink-0">
          <label
            htmlFor="budget-category-select"
            className="block text-[10px] font-black uppercase tracking-wider text-ink-2"
          >
            {isEn ? "Category" : "Kategori"}
          </label>
          <select
            id="budget-category-select"
            name="budgetCategory"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            aria-label={isEn ? "Filter Budget Category" : "Filter Kategori Budget"}
            className="w-full xl:w-[215px] h-10 pl-3.5 pr-9 rounded-full border-2 border-ink bg-paper text-xs font-extrabold uppercase cursor-pointer"
          >
            {MODE_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="border-2 border-line rounded-2xl bg-paper p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-4 w-24 rounded-full bg-line/70" />
                <div className="h-4 w-20 rounded-full bg-line/60" />
              </div>
              <div className="h-14 rounded-xl bg-line/50" />
              <div className="h-14 rounded-xl bg-line/50" />
              <div className="h-9 rounded-full bg-line/70" />
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <div className="border-2 border-line rounded-2xl bg-paper p-6 text-center space-y-3">
          {openBoothCount === 0 ? (
            <>
              <p className="text-sm font-black text-ink">
                {isEn
                  ? "No booths are open right now, try again Sunday morning"
                  : "Belum ada lapak yang buka, coba lagi Minggu pagi"}
              </p>
              <p className="text-xs text-ink-2 max-w-md mx-auto">
                {isEn
                  ? "Budget Hunter filters booths that are open right now (generally Sunday 06:00–12:00 WIB; Malioboro Sat & Sun 05:00–09:00 WIB)."
                  : "Budget Hunter menampilkan paket dari lapak yang sedang buka (umumnya Minggu 06.00–12.00 WIB; Malioboro Sabtu & Minggu 05.00–09.00 WIB)."}
              </p>
              <Link
                href="/discover"
                className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white border-2 border-ink px-5 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-brick transition-colors"
              >
                {isEn ? "View Booth Catalog →" : "Lihat Katalog Booth →"}
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm font-black text-ink">
                {isEn
                  ? `No options found under ${formatIDR(budget)}`
                  : `Belum ada pilihan di kategori ini di bawah ${formatIDR(budget)}`}
              </p>
              <p className="text-xs text-ink-2">
                {isEn
                  ? "Try raising your budget or choosing another category."
                  : "Coba naikkan nominal budget atau pilih kategori lain."}
              </p>
            </>
          )}
        </div>
      ) : mode === "combo" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {combos.slice(0, 3).map((combo) => (
            <div
              key={combo.id}
              className="min-w-0 border-2 border-ink rounded-2xl bg-paper p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-black text-brick">
                    Total {formatIDR(combo.totalPrice)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(combo.food.isSample || combo.drink.isSample) && (
                      <span className="rounded-full border border-ink/30 bg-paper-2 text-ink-2 px-2 py-0.5 text-[10px] font-bold">
                        {isEn ? "Sample" : "Contoh"}
                      </span>
                    )}
                    <span className="rounded-full border border-ink bg-leaf text-white px-2.5 py-0.5 text-[10px] font-bold">
                      {combo.sameZone
                        ? `${isEn ? "Same Zone" : "1 Zona"} (${combo.food.zoneCode})`
                        : `${isEn ? "Change" : "Sisa"} ${formatIDR(combo.remaining)}`}
                    </span>
                  </div>
                </div>

                {/* Food Item */}
                <div className="bg-card border border-ink rounded-xl p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-extrabold text-sun uppercase">
                    <span className="text-brick">
                      {isEn ? "Food" : "Makanan"} · {combo.food.standCode}
                    </span>
                    <span className="text-ink">
                      {formatIDR(combo.food.price)}
                    </span>
                  </div>
                  <p className="text-xs font-black text-ink truncate">
                    {combo.food.productName}
                  </p>
                  <p className="text-[11px] text-ink-2 truncate">
                    {combo.food.standName}
                    {typeof combo.food.distanceMeters === "number"
                      ? ` · ${combo.food.distanceMeters} m`
                      : ""}
                  </p>
                </div>

                {/* Drink Item */}
                <div className="bg-card border border-ink rounded-xl p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase">
                    <span className="text-leaf">
                      {isEn ? "Drink" : "Minuman"} · {combo.drink.standCode}
                    </span>
                    <span className="text-ink">
                      {formatIDR(combo.drink.price)}
                    </span>
                  </div>
                  <p className="text-xs font-black text-ink truncate">
                    {combo.drink.productName}
                  </p>
                  <p className="text-[11px] text-ink-2 truncate">
                    {combo.drink.standName}
                    {typeof combo.drink.distanceMeters === "number"
                      ? ` · ${combo.drink.distanceMeters} m`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleTrackAndRouteCombo(combo)}
                  disabled={routingComboId === combo.id}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-brick text-white px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap hover:bg-ink transition-colors cursor-pointer disabled:opacity-70"
                >
                  {routingComboId === combo.id ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />{" "}
                      {isEn ? "Preparing Route..." : "Menyiapkan Rute..."}
                    </>
                  ) : (
                    <>
                      <Route className="w-3.5 h-3.5 shrink-0" />{" "}
                      {isEn ? "2-Stop Route →" : "Rute 2 Stand →"}
                    </>
                  )}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`/stands/${combo.food.standCode}`}
                    className="inline-flex items-center justify-center rounded-full border-2 border-ink bg-card py-1.5 text-[10px] font-extrabold uppercase hover:bg-sun"
                  >
                    <Sparkles className="w-3 h-3 mr-1" />{" "}
                    {isEn ? "Food" : "Makanan"}
                  </Link>
                  <Link
                    href={`/stands/${combo.drink.standCode}`}
                    className="inline-flex items-center justify-center rounded-full border-2 border-ink bg-card py-1.5 text-[10px] font-extrabold uppercase hover:bg-sun"
                  >
                    <Store className="w-3 h-3 mr-1" />{" "}
                    {isEn ? "Drink" : "Minuman"}
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="min-w-0 border-2 border-ink rounded-2xl bg-paper p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-black text-brick">
                    {formatIDR(item.price)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.isSample && (
                      <span className="rounded-full border border-ink/30 bg-paper-2 text-ink-2 px-2 py-0.5 text-[10px] font-bold">
                        {isEn ? "Sample" : "Contoh"}
                      </span>
                    )}
                    <span className="rounded-full border border-ink bg-leaf text-white px-2.5 py-0.5 text-[10px] font-bold">
                      {isEn ? "Change" : "Sisa"} {formatIDR(item.remaining)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 bg-card border border-ink rounded-xl p-2.5">
                  <Image
                    src={safeImageSrc(item.image)}
                    alt={item.productName}
                    width={56}
                    height={56}
                    unoptimized={isDataImageUrl(safeImageSrc(item.image))}
                    className="w-14 h-14 object-cover rounded-lg border border-ink shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase text-brick truncate">
                      {categoryName(item.categorySlug, item.categoryName)} · {item.standCode} ({item.zoneCode})
                    </p>
                    <p className="text-xs font-black text-ink truncate">
                      {item.productName}
                    </p>
                    <p className="text-[11px] text-ink-2 truncate">
                      {item.standName}
                      {typeof item.distanceMeters === "number"
                        ? ` · ${item.distanceMeters} m`
                        : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  href={`/stands/${item.standCode}`}
                  className="inline-flex items-center justify-center rounded-full border-2 border-ink bg-card py-2 text-[10px] font-extrabold uppercase hover:bg-sun"
                >
                  <Store className="w-3 h-3 mr-1" /> {isEn ? "Details" : "Detail"}
                </Link>
                <Link
                  href={`/map?stand=${item.standCode}&location=${item.locationSlug}`}
                  className="inline-flex items-center justify-center rounded-full border-2 border-ink bg-ink text-white py-2 text-[10px] font-extrabold uppercase hover:bg-brick"
                >
                  <Navigation className="w-3 h-3 mr-1" />{" "}
                  {isEn ? "Route" : "Rute"}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
