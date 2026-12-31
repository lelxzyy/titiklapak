"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { clearBookmarkCache } from "./BookmarkButton";
import { useLanguage, type DictKey, type Lang } from "@/lib/i18n";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;
import {
  MapPin, Menu, X, Home, Compass, LogOut, Store, Bookmark, User, ShieldCheck,
  LayoutGrid, Map as MapIcon, CircleHelp, ChevronRight, Globe, LogIn, Award,
} from "lucide-react";

interface NavUser {
  id: string;
  name: string;
  email: string;
  role: "VISITOR" | "MERCHANT" | "ADMIN";
}


function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useLanguage();
  const option = (value: Lang, label: string) => (
    <button
      type="button"
      onClick={() => setLang(value)}
      aria-pressed={lang === value}
      className={`rounded-full font-semibold cursor-pointer transition-colors ${
        compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
      } ${lang === value ? "bg-ink text-white" : "text-ink-2 hover:text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-full border-2 border-ink bg-paper-2 p-0.5 shrink-0"
      role="group"
      aria-label={t("language")}
      title={t("language")}
    >
      {!compact && <Globe className="w-3.5 h-3.5 ml-1.5 text-ink-2" />}
      {option("id", "ID")}
      {option("en", "EN")}
    </div>
  );
}


export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<NavUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const bottomNavRef = useRef<HTMLElement | null>(null);
  const bottomItemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [indicator, setIndicator] = useState<{ centerX: number; ready: boolean }>({
    centerX: 0,
    ready: false,
  });
  const [jumpKey, setJumpKey] = useState(0);

  useEffect(() => {
    let active = true;
    // Pakai cache sesi dulu supaya tombol dashboard tidak berubah jadi
    // tombol login kuning sepersekian detik saat pindah halaman.
    try {
      const cached = window.sessionStorage.getItem("titiklapak-user");
      if (cached) {
        const cachedUser = JSON.parse(cached) as NavUser;
        queueMicrotask(() => {
          if (!active) return;
          setUser(cachedUser);
          setAuthReady(true);
        });
      }
    } catch {}
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const nextUser = (d?.user ?? null) as NavUser | null;
        setUser(nextUser);
        setAuthReady(true);
        try {
          if (nextUser) window.sessionStorage.setItem("titiklapak-user", JSON.stringify(nextUser));
          else window.sessionStorage.removeItem("titiklapak-user");
        } catch {}
      })
      .catch(() => { if (active) setAuthReady(true); });
    return () => { active = false; };
  }, [pathname]);

  const [prevPathname, setPrevPathname] = useState(pathname);
  const [pendingBottomIdx, setPendingBottomIdx] = useState<number | null>(null);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileOpen(false);
    setPendingBottomIdx(null);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearBookmarkCache();
    try { window.sessionStorage.removeItem("titiklapak-user"); } catch {}
    setUser(null);
    setMobileOpen(false);
    if (pathname === "/") {
      router.refresh();
    } else {
      router.replace("/");
    }
  }

  const dashboardHref =
    user?.role === "ADMIN" ? "/admin" : user?.role === "MERCHANT" ? "/merchant" : "/account";

  const navLinks: Array<{
    href: string;
    labelKey: DictKey;
    descKey: DictKey;
    icon: React.ComponentType<{ className?: string }>;
    iconClass: string;
  }> = [
    { href: "/discover", labelKey: "navCatalog", descKey: "menuCatalogDesc", icon: LayoutGrid, iconClass: "bg-brick text-white" },
    { href: "/map", labelKey: "navMap", descKey: "menuMapDesc", icon: MapIcon, iconClass: "bg-leaf text-white" },
    { href: "/saved", labelKey: "navSaved", descKey: "menuSavedDesc", icon: Bookmark, iconClass: "bg-[#7a4fa3] text-white" },
    { href: "/about", labelKey: "navAbout", descKey: "menuAboutDesc", icon: CircleHelp, iconClass: "bg-sun text-ink" },
  ];

  const linkClass = (href: string) =>
    `text-[13px] xl:text-sm font-semibold whitespace-nowrap transition-colors hover:text-brick ${
      pathname === href ? "text-brick underline underline-offset-4 decoration-2" : "text-ink"
    }`;

  const bottomItems = [
    {
      href: "/",
      label: t("navHome"),
      active: pathname === "/",
      icon: Home,
    },
    {
      href: "/discover",
      label: t("navSearch"),
      active: pathname.startsWith("/discover") || pathname.startsWith("/stands"),
      icon: Compass,
    },
    {
      href: "/map",
      label: t("navMapShort"),
      active: pathname.startsWith("/map"),
      icon: MapPin,
    },
    {
      href: user ? "/account" : "/login",
      label: !authReady || user ? t("navAccount") : t("loginShort"),
      active:
        pathname.startsWith("/login") ||
        pathname.startsWith("/account"),
      icon: User,
    },
  ];

  const routeBottomIdx = bottomItems.findIndex((item) => item.active);
  const activeBottomIdx = pendingBottomIdx !== null ? pendingBottomIdx : routeBottomIdx;
  const [prevBottomIdx, setPrevBottomIdx] = useState(activeBottomIdx);
  if (prevBottomIdx !== activeBottomIdx) {
    setPrevBottomIdx(activeBottomIdx);
    if (activeBottomIdx >= 0) {
      setJumpKey((k) => k + 1);
    }
  }

  useIsomorphicLayoutEffect(() => {
    const updateIndicator = () => {
      if (activeBottomIdx < 0) {
        setIndicator((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const el = bottomItemRefs.current[activeBottomIdx];
      if (!el) return;
      setIndicator({
        centerX: el.offsetLeft + el.offsetWidth / 2,
        ready: true,
      });
    };

    updateIndicator();
    const navEl = bottomNavRef.current;
    if (!navEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateIndicator);
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [activeBottomIdx, lang, authReady, user]);

  const activeBottomItem =
    activeBottomIdx >= 0 ? bottomItems[activeBottomIdx] : null;
  const ActivePinIcon = activeBottomItem?.icon ?? null;


  const authActions = !authReady ? (
    <span aria-hidden="true" className="inline-flex h-[34px] w-[150px] rounded-full border-2 border-line bg-paper-2 animate-pulse" />
  ) : user ? (
    <>
      <Link
        href={dashboardHref}
        className="inline-flex items-center gap-1.5 rounded-full bg-leaf text-white border-2 border-ink px-4 py-1.5 text-sm font-semibold shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform whitespace-nowrap"
      >
        {user.role === "ADMIN" ? <ShieldCheck className="w-4 h-4" />
          : user.role === "MERCHANT" ? <Store className="w-4 h-4" />
          : <User className="w-4 h-4" />}
        {user.role === "ADMIN" ? "Admin" : user.role === "MERCHANT" ? t("myBooth") : t("navAccount")}
      </Link>
      {(user.role === "ADMIN" || user.role === "MERCHANT") && (
        <Link
          href="/account"
          title={t("myAccount")}
          aria-label={t("myAccount")}
          className="grid place-items-center p-2 rounded-full border-2 border-ink bg-paper-2 hover:bg-sun transition-colors"
        >
          <User className="w-4 h-4" />
        </Link>
      )}
      <button
        onClick={handleLogout}
        title={t("logout")}
        aria-label={t("logout")}
        className="grid place-items-center p-2 rounded-full border-2 border-ink bg-paper-2 hover:bg-brick hover:text-white transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
      </button>
    </>
  ) : (
    <>
      <Link href="/login" className="inline-flex text-sm font-semibold hover:text-brick px-2 py-1.5 whitespace-nowrap">
        {t("login")}
      </Link>
      <Link
        href="/register"
        className="inline-flex items-center gap-1.5 rounded-full bg-sun text-ink border-2 border-ink px-4 py-1.5 text-sm font-semibold shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform whitespace-nowrap"
      >
        <Store className="w-4 h-4" /> {t("registerBooth")}
      </Link>
    </>
  );

  return (
    <>
      <header className="sticky top-0 z-50 bg-paper/92 backdrop-blur border-b-2 border-dashed border-line">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-3">
            {/* Kiri: menu desktop lebar / switch bahasa di HP & tablet */}
            <nav className="hidden lg:flex items-center gap-3.5 xl:gap-5 min-w-0" aria-label="Navigasi utama">
              <Link href="/discover" className={linkClass("/discover")}>
                {t("navCatalog")}
              </Link>
              <Link href="/map" className={linkClass("/map")}>
                {t("navMap")}
              </Link>
              <Link href="/quest" className={linkClass("/quest")}>
                Quest
              </Link>
              <Link href="/saved" className={linkClass("/saved")}>
                {t("navSaved")}
              </Link>
              <Link href="/about" className={linkClass("/about")}>
                {t("navAbout")}
              </Link>
            </nav>
            <div className="lg:hidden">
              <LanguageSwitch compact />
            </div>

            {/* Tengah: brand selalu di tengah (absolute di HP, kolom grid tengah di iPad & desktop) */}
            <Link
              href="/"
              className="flex items-center gap-2 sm:gap-2.5 shrink-0 absolute left-1/2 -translate-x-1/2 z-[1] md:static md:translate-x-0 md:justify-self-center"
              aria-label="TitikLapak — beranda"
            >
              <Image
                src="/titiklapak-logo-teal.png"
                alt=""
                width={176}
                height={176}
                priority
                className="shrink-0"
                style={{ width: "clamp(34px, 9vw, 42px)", height: "clamp(34px, 9vw, 42px)", objectFit: "contain" }}
              />
              <span className="leading-none">
                <span className="block font-display font-semibold text-[17px] sm:text-xl tracking-tight whitespace-nowrap">TitikLapak</span>
                <span className="block text-[9px] sm:text-[10px] font-semibold tracking-[0.14em] sm:tracking-[0.18em] text-brick whitespace-nowrap mt-0.5">SUNMOR JOGJA</span>
              </span>
            </Link>

            {/* Kanan: bahasa (desktop) + aksi akun + hamburger (HP saja) */}
            <div className="ml-auto md:ml-0 md:justify-self-end flex items-center gap-2">
              <div className="hidden lg:block">
                <LanguageSwitch />
              </div>
              <div className="hidden md:flex items-center gap-2">{authActions}</div>
              {/* HP: tombol login/dashboard ikon tetap terlihat di header */}
              {!authReady ? (
                <span aria-hidden="true" className="grid md:hidden place-items-center w-[38px] h-[38px] rounded-full border-2 border-line bg-paper-2 animate-pulse" />
              ) : user ? (
                <Link
                  href={dashboardHref}
                  title={user.role === "ADMIN" ? t("dashboardAdmin") : user.role === "MERCHANT" ? t("dashboardBooth") : t("myAccount")}
                  aria-label={user.role === "ADMIN" ? t("dashboardAdmin") : user.role === "MERCHANT" ? t("dashboardBooth") : t("myAccount")}
                  className="grid md:hidden place-items-center p-2 rounded-full border-2 border-ink bg-leaf text-white cursor-pointer"
                >
                  {user.role === "ADMIN" ? <ShieldCheck className="w-4 h-4" />
                    : user.role === "MERCHANT" ? <Store className="w-4 h-4" />
                    : <User className="w-4 h-4" />}
                </Link>
              ) : (
                <Link
                  href="/login"
                  title={t("login")}
                  aria-label={t("login")}
                  className="grid md:hidden place-items-center p-2 rounded-full border-2 border-ink bg-sun text-ink cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                </Link>
              )}
              <button
                onClick={() => setMobileOpen((v) => !v)}
                aria-label={mobileOpen ? t("closeMenu") : t("openMenu")}
                aria-expanded={mobileOpen}
                className="grid md:hidden place-items-center p-2 rounded-full border-2 border-ink bg-paper-2 cursor-pointer transition-transform duration-200 active:scale-90"
              >
                <span className="relative w-4 h-4 grid place-items-center">
                  <Menu
                    className={`w-4 h-4 absolute transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      mobileOpen ? "opacity-0 rotate-90 scale-50" : "opacity-100 rotate-0 scale-100"
                    }`}
                  />
                  <X
                    className={`w-4 h-4 absolute transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      mobileOpen ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-50"
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>

          {/* Tablet (768–1023px): menu inline baris kedua, bukan dropdown */}
          <nav
            className="hidden md:flex lg:hidden items-center justify-center gap-7 pb-3 -mt-1"
            aria-label="Navigasi utama"
          >
            <Link href="/discover" className={linkClass("/discover")}>
              {t("navCatalog")}
            </Link>
            <Link href="/map" className={linkClass("/map")}>
              {t("navMap")}
            </Link>
            <Link href="/quest" className={linkClass("/quest")}>
              Quest
            </Link>
            <Link href="/saved" className={linkClass("/saved")}>
              {t("navSaved")}
            </Link>
            <Link href="/about" className={linkClass("/about")}>
              {t("navAbout")}
            </Link>
          </nav>
        </div>

        {/* Dropdown animasi halus khusus HP (<768px) */}
        <div
          aria-hidden={!mobileOpen}
          inert={!mobileOpen}
          className={`md:hidden grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
          }`}
        >
          <div className="overflow-hidden">
            <div className="px-4 pb-4 pt-1">
              <nav
                className={`rounded-3xl border-2 border-ink bg-card shadow-[0_6px_0_rgba(23,53,43,0.85)] p-3 space-y-3 transition-transform duration-300 ease-[cubic-bezier(0.34,1.35,0.64,1)] ${
                  mobileOpen ? "translate-y-0 scale-100" : "-translate-y-3 scale-[0.96]"
                }`}
                aria-label="Menu seluler"
              >
                <div className="flex items-center justify-between px-1 pt-1">
                  <span className="text-xs font-semibold tracking-[0.14em] uppercase text-ink-2">
                    {t("menu")}
                  </span>
                  <LanguageSwitch compact />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {navLinks.map((link, idx) => {
                    const active = pathname === link.href;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        tabIndex={mobileOpen ? 0 : -1}
                        onClick={() => setMobileOpen(false)}
                        style={{
                          transitionDelay: mobileOpen ? `${idx * 45}ms` : "0ms",
                        }}
                        className={`rounded-2xl border-2 p-3 space-y-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                          mobileOpen ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
                        } ${
                          active
                            ? "border-ink bg-ink text-white shadow-[0_3px_0_rgba(23,53,43,0.85)]"
                            : "border-line bg-paper-2 hover:border-ink"
                        }`}
                      >
                        <span className={`w-9 h-9 rounded-full border-2 border-ink grid place-items-center ${link.iconClass}`}>
                          <link.icon className="w-[18px] h-[18px]" />
                        </span>
                        <span className="block">
                          <span className="block font-semibold text-sm leading-tight">
                            {link.href === "/saved" ? t("navSavedBooth") : t(link.labelKey)}
                          </span>
                          <span className={`block text-[11px] font-semibold leading-snug mt-0.5 ${active ? "text-white/75" : "text-ink-2"}`}>
                            {t(link.descKey)}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>

                <Link
                  href="/quest"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => setMobileOpen(false)}
                  style={{ transitionDelay: mobileOpen ? "180ms" : "0ms" }}
                  className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-3 transition-all duration-300 active:scale-[0.97] ${
                    mobileOpen ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
                  } ${
                    pathname === "/quest"
                      ? "border-ink bg-ink text-white shadow-[0_3px_0_rgba(23,53,43,0.85)]"
                      : "border-ink bg-leaf text-white shadow-[0_3px_0_#17352b]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full border-2 border-ink bg-sun text-ink grid place-items-center shrink-0">
                      <Award className="w-[18px] h-[18px]" />
                    </span>
                    <span>
                      <span className="block font-semibold text-sm leading-tight">
                        Pasar Quest &amp; Stamp
                      </span>
                      <span className="block text-[11px] font-medium text-white/85">
                        {t("menuQuestDesc")}
                      </span>
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </Link>

                {!user && (
                  <Link
                    href="/register"
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-5 py-3 font-semibold shadow-[0_3px_0_#17352b] active:translate-y-px transition-transform"
                  >
                    <Store className="w-4 h-4" /> {t("registerBoothUmkm")}
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                )}

                {user ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Link
                        href={dashboardHref}
                        tabIndex={mobileOpen ? 0 : -1}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-center gap-1.5 rounded-full bg-leaf text-white border-2 border-ink px-4 py-2.5 text-sm font-semibold"
                      >
                        {user.role === "ADMIN" ? <ShieldCheck className="w-4 h-4" /> : user.role === "MERCHANT" ? <Store className="w-4 h-4" /> : <User className="w-4 h-4" />}
                        {user.role === "ADMIN" ? t("dashboardAdmin") : user.role === "MERCHANT" ? t("dashboardBooth") : t("myAccount")}
                      </Link>
                      <button
                        onClick={handleLogout}
                        tabIndex={mobileOpen ? 0 : -1}
                        className="flex items-center justify-center gap-1.5 rounded-full bg-paper-2 text-brick border-2 border-ink px-4 py-2.5 text-sm font-semibold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" /> {t("logout")} ({user.name})
                      </button>
                    </div>
                    {(user.role === "ADMIN" || user.role === "MERCHANT") && (
                      <Link
                        href="/account"
                        tabIndex={mobileOpen ? 0 : -1}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-center gap-1.5 rounded-full bg-paper-2 text-ink border-2 border-ink px-4 py-2 text-xs font-semibold"
                      >
                        <User className="w-3.5 h-3.5" /> {t("myAccount")}
                      </Link>
                    )}
                  </div>
                ) : (
                  <Link
                    href="/login"
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-2 rounded-full bg-paper-2 border-2 border-ink px-5 py-2.5 font-semibold"
                  >
                    <User className="w-4 h-4" /> {t("login")}
                  </Link>
                )}
              </nav>
            </div>
          </div>
        </div>
      </header>

      {/* Navigasi bawah khusus HP: dock ramping ke tengah (liquid notch) + indikator pin lokasi */}
      <nav
        ref={bottomNavRef}
        className="animate-nav-bar-in md:hidden fixed bottom-2.5 inset-x-7 max-w-[300px] mx-auto z-50 h-[62px] select-none"
        style={{
          filter: "drop-shadow(0 12px 24px rgba(23, 53, 43, 0.24))",
        }}
        aria-label="Navigasi bawah"
      >
        {/* Lapisan latar bar dengan lekukan cekung transparan (liquid cutout) yang meluncur halus */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[22px] overflow-hidden"
        >
          {indicator.ready ? (
            <svg
              width="2000"
              height="62"
              viewBox="0 0 2000 62"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute top-0 left-0 max-w-none w-[2000px] h-[62px] will-change-transform transition-transform duration-[420ms] ease-[cubic-bezier(0.34,1.28,0.64,1)]"
              style={{
                transform: `translate3d(${indicator.centerX - 1000}px, 0, 0)`,
              }}
            >
              {/* Tubuh bar putih hangat dengan cekungan kurva S-Bézier simetris di pusat x=1000 */}
              <path
                d="M 0 0 L 963 0 C 976 0 977 32 1000 32 C 1023 32 1024 0 1037 0 L 2000 0 L 2000 62 L 0 62 Z"
                fill="#fffdf7"
              />
              {/* Garis tepi halus yang ikut melengkung masuk ke lekukan */}
              <path
                d="M 0 0.75 L 963 0.75 C 976 0.75 977 32.75 1000 32.75 C 1023 32.75 1024 0.75 1037 0.75 L 2000 0.75"
                stroke="#17352b"
                strokeOpacity="0.16"
                strokeWidth="1.5"
              />
            </svg>
          ) : (
            <div className="w-full h-full bg-[#fffdf7] border border-ink/15 rounded-[22px]" />
          )}
        </div>

        {/* Indikator aktif berbentuk PIN LOKASI yang meluncur & memantul di atas lekukan */}
        {indicator.ready && ActivePinIcon && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-[25px] left-0 z-20 will-change-transform transition-transform duration-[420ms] ease-[cubic-bezier(0.34,1.28,0.64,1)]"
            style={{
              transform: `translate3d(${indicator.centerX - 24}px, 0, 0)`,
            }}
          >
            <div
              key={jumpKey}
              className={`relative w-[48px] h-[54px] ${
                jumpKey > 0 ? "animate-nav-pin-drop" : ""
              }`}
              style={{
                filter: "drop-shadow(0 7px 14px rgba(199, 67, 43, 0.34))",
              }}
            >
              {/* Denyut halus di kepala pin saat berpindah halaman */}
              {jumpKey > 0 && (
                <span className="animate-nav-pin-pulse absolute top-[4px] left-[4px] w-[40px] h-[40px] rounded-full bg-brick/35" />
              )}

              {/* Bentuk Pin Lokasi (Teardrop Map Pin khas TitikLapak) */}
              <svg
                viewBox="0 0 56 64"
                className="w-full h-full overflow-visible"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <linearGradient
                    id="titiklapak-nav-pin-grad"
                    x1="10"
                    y1="4"
                    x2="46"
                    y2="58"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#e55a3b" />
                    <stop offset="55%" stopColor="#c7432b" />
                    <stop offset="100%" stopColor="#a3301c" />
                  </linearGradient>
                </defs>
                {/* Halo putih hangat agar pin kontras di atas peta maupun halaman krem */}
                <path
                  d="M 28 2 C 13.6 2 2 13.6 2 28 C 2 41.8 17.2 53.6 25.2 61.1 C 26.8 62.5 29.2 62.5 30.8 61.1 C 38.8 53.6 54 41.8 54 28 C 54 13.6 42.4 2 28 2 Z"
                  fill="url(#titiklapak-nav-pin-grad)"
                  stroke="#fffdf7"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                {/* Kilau halus 3D di sudut kiri atas kepala pin */}
                <path
                  d="M 13 21 C 14.5 14 20.5 9.5 27.5 9.5"
                  stroke="rgba(255,255,255,0.34)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>

              {/* Ikon halaman aktif tepat di tengah kepala pin */}
              <span className="absolute inset-x-0 top-[3px] h-[39px] flex items-center justify-center text-white">
                <ActivePinIcon
                  className={`w-[20px] h-[20px] stroke-[2.25] ${
                    jumpKey > 0 ? "animate-nav-pin-icon" : ""
                  }`}
                />
              </span>
            </div>
          </div>
        )}

        {/* 4 Tab menu merata (grid-cols-4) — stabil untuk ID & EN */}
        <div className="relative z-10 grid grid-cols-4 h-full">
          {bottomItems.map((item, idx) => {
            const Icon = item.icon;
            const isCurrent = activeBottomIdx === idx;
            return (
              <Link
                key={item.href}
                ref={(el) => {
                  bottomItemRefs.current[idx] = el;
                }}
                href={item.href}
                onClick={() => {
                  if (activeBottomIdx !== idx) {
                    setPendingBottomIdx(idx);
                  } else {
                    setJumpKey((k) => k + 1);
                  }
                }}
                className="relative flex flex-col items-center justify-end pb-[8px] h-full active:scale-95 transition-transform"
              >
                {/* Ikon saat tidak aktif (melayang hilang ke atas saat diambil alih oleh Pin Lokasi) */}
                <span
                  className={`absolute top-[12px] left-1/2 -translate-x-1/2 transition-all duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
                    isCurrent
                      ? "opacity-0 -translate-y-4 scale-75 pointer-events-none"
                      : "opacity-100 translate-y-0 scale-100 text-ink/70"
                  }`}
                >
                  <Icon className="w-[20px] h-[20px] stroke-[1.9]" />
                </span>

                {/* Label tab — tepat di bawah lekukan saat aktif */}
                <span
                  className={`text-[11px] leading-none whitespace-nowrap transition-all duration-300 ${
                    isCurrent
                      ? "text-ink font-extrabold tracking-tight"
                      : "text-ink/65 font-medium"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
