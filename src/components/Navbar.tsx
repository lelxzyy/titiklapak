"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { clearBookmarkCache } from "./BookmarkButton";
import { useLanguage, type DictKey, type Lang } from "@/lib/i18n";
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
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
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
    router.push("/");
    router.refresh();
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
      href: user ? dashboardHref : "/login",
      label: !authReady || user ? t("navAccount") : t("login"),
      active:
        pathname.startsWith("/login") ||
        pathname.startsWith("/merchant") ||
        pathname.startsWith("/account") ||
        pathname.startsWith("/admin"),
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

  useLayoutEffect(() => {
    const updateIndicator = () => {
      if (activeBottomIdx < 0) {
        setIndicator((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const el = bottomItemRefs.current[activeBottomIdx];
      if (!el) return;
      setIndicator({
        left: el.offsetLeft,
        width: el.offsetWidth,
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

  const bottomClass = (active: boolean) =>
    `relative z-10 flex flex-col items-center gap-0.5 px-3.5 py-1 pb-2 rounded-full text-[11px] font-semibold transition-colors duration-200 active:scale-90 ${
      active ? "text-sun" : "text-white/85 hover:text-white"
    }`;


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
          : <Bookmark className="w-4 h-4" />}
        {user.role === "ADMIN" ? "Admin" : user.role === "MERCHANT" ? t("myBooth") : t("navAccount")}
      </Link>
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
          <div className="h-16 flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-3">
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

            {/* Tengah: brand (center-absolute di mobile/tablet, grid column tengah di desktop agar tidak menutupi menu) */}
            <Link
              href="/"
              className="flex items-center gap-2.5 shrink-0 absolute left-1/2 -translate-x-1/2 z-[1] lg:static lg:translate-x-0 lg:justify-self-center"
              aria-label="TitikLapak — beranda"
            >
              <Image
                src="/titiklapak-logo-teal.png"
                alt=""
                width={176}
                height={176}
                priority
                className="shrink-0"
                style={{ width: "clamp(36px, 11vw, 44px)", height: "clamp(36px, 11vw, 44px)", objectFit: "contain" }}
              />
              <span className="leading-none">
                <span className="block font-display font-semibold text-lg min-[400px]:text-xl tracking-tight">TitikLapak</span>
                <span className="block text-[10px] font-semibold tracking-[0.18em] text-brick">SUNMOR UGM</span>
              </span>
            </Link>

            {/* Kanan: bahasa (desktop) + aksi akun + hamburger (HP saja) */}
            <div className="ml-auto lg:ml-0 lg:justify-self-end flex items-center gap-2">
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
                className="grid md:hidden place-items-center p-2 rounded-full border-2 border-ink bg-paper-2 cursor-pointer"
              >
                {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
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

        {/* Dropdown hanya untuk HP (<768px) */}
        {mobileOpen && (
          <div className="md:hidden px-4 pb-4">
            <nav
              className="rounded-3xl border-2 border-ink bg-card shadow-[0_6px_0_rgba(23,53,43,0.85)] p-3 space-y-3"
              aria-label="Menu seluler"
            >
              <div className="flex items-center justify-between px-1 pt-1">
                <span className="text-xs font-semibold tracking-[0.14em] uppercase text-ink-2">
                  {t("menu")}
                </span>
                <LanguageSwitch compact />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {navLinks.map((link) => {
                  const active = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className={`rounded-2xl border-2 p-3 space-y-2 transition-transform active:scale-[0.98] ${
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
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-3 transition-transform active:scale-[0.98] ${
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
                      Kumpulkan stempel zona &amp; kartu IG Story
                    </span>
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </Link>

              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-5 py-3 font-semibold shadow-[0_3px_0_#17352b] active:translate-y-px"
              >
                <Store className="w-4 h-4" /> {t("registerBoothUmkm")}
                <ChevronRight className="w-4 h-4" />
              </Link>

              {user ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href={dashboardHref}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-1.5 rounded-full bg-leaf text-white border-2 border-ink px-4 py-2.5 text-sm font-semibold"
                  >
                    {user.role === "ADMIN" ? <ShieldCheck className="w-4 h-4" /> : <Store className="w-4 h-4" />}
                    {user.role === "ADMIN" ? t("dashboardAdmin") : user.role === "MERCHANT" ? t("dashboardBooth") : t("myAccount")}
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="flex items-center justify-center gap-1.5 rounded-full bg-paper-2 text-brick border-2 border-ink px-4 py-2.5 text-sm font-semibold cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" /> {t("logout")} ({user.name})
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-full bg-paper-2 border-2 border-ink px-5 py-2.5 font-semibold"
                >
                  <User className="w-4 h-4" /> {t("login")}
                </Link>
              )}
            </nav>
          </div>
        )}
      </header>

      {/* Navigasi bawah khusus HP: hanya menu utama (Beranda, Cari, Peta, Akun); lainnya di shortcut garis 3 */}
      <nav
        ref={bottomNavRef}
        className="md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-50 bg-ink text-white rounded-full px-2.5 py-1.5 flex items-center gap-1 shadow-[0_12px_30px_rgba(0,0,0,0.28)] border border-white/10"
        aria-label="Navigasi bawah"
      >
        {/* Pill latar aktif yang meluncur halus antar menu */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 bottom-1.5 rounded-full bg-white/12 border border-sun/45 shadow-[0_0_12px_rgba(247,201,72,0.18)] transition-[left,width,opacity] duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          style={{
            left: indicator.left,
            width: indicator.width,
            opacity: indicator.ready ? 1 : 0,
          }}
        />

        {/* Titik aktif yang meluncur + melompat dengan efek burst saat berpindah tab */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[5px] -translate-x-1/2 transition-[left,opacity] duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          style={{
            left: indicator.left + indicator.width / 2,
            opacity: indicator.ready ? 1 : 0,
          }}
        >
          <span key={jumpKey} className="relative grid place-items-center w-2 h-2">
            {jumpKey > 0 && (
              <span className="animate-nav-dot-burst absolute inset-0 rounded-full bg-sun/70" />
            )}
            <span
              className="absolute inset-0 rounded-full bg-sun/55 animate-ping"
              style={{ animationDuration: "1.4s" }}
            />
            <span className="animate-nav-dot-jump relative inline-flex h-1.5 w-1.5 rounded-full bg-sun shadow-[0_0_8px_rgba(247,201,72,0.95)]" />
          </span>
        </span>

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
                }
              }}
              className={bottomClass(isCurrent)}
            >
              <Icon
                key={isCurrent ? `active-${jumpKey}` : "idle"}
                className={`w-4 h-4 ${isCurrent && jumpKey > 0 ? "animate-nav-icon-hop" : ""}`}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
