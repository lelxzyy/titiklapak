"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearBookmarkCache } from "./BookmarkButton";
import {
  MapPin,
  Menu,
  Search,
  Store,
  User,
  X,
  Home,
  Compass,
  LogOut,
  ShieldCheck,
  Bookmark,
} from "lucide-react";

interface NavUser {
  id: string;
  name: string;
  email: string;
  role: "VISITOR" | "MERCHANT" | "ADMIN";
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<NavUser | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (active) setUser(d?.user ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearBookmarkCache();
    setUser(null);
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  }

  const dashboardHref =
    user?.role === "ADMIN"
      ? "/admin"
      : user?.role === "MERCHANT"
      ? "/merchant"
      : "/account";

  const linkClass = (href: string) =>
    `text-[11px] font-semibold uppercase tracking-[0.09em] transition-colors hover:text-[#E72B2B] ${
      pathname === href ? "text-[#E72B2B] underline underline-offset-4 decoration-2" : "text-[#171717]"
    }`;

  return (
    <>
      <header className="sticky top-0 z-50 bg-[#F5EBDD] border-b-[1.5px] border-[#171717]">
        <div className="px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* Desktop Left Links */}
          <nav className="hidden md:flex items-center gap-6">
            <Link href="/map" className={linkClass("/map")}>
              Explore Map
            </Link>
            <Link href="/discover" className={linkClass("/discover")}>
              Discover UMKM
            </Link>
            <Link href="/#categories" className={linkClass("/#categories")}>
              Categories
            </Link>
          </nav>

          {/* Mobile Left Search/Map shortcut */}
          <div className="flex md:hidden items-center gap-2">
            <Link
              href="/discover"
              aria-label="Search UMKM"
              className="p-2 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-[#171717]"
            >
              <Search className="w-4 h-4" />
            </Link>
          </div>

          {/* Center Typographic Logo */}
          <Link
            href="/"
            className="flex flex-col items-center leading-none group select-none"
          >
            <span className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#171717] group-hover:text-[#E72B2B] transition-colors">
              SMART
            </span>
            <span className="text-[20px] sm:text-[22px] font-black uppercase tracking-[-0.04em] text-[#171717] -mt-0.5">
              SUNMOR
            </span>
          </Link>

          {/* Desktop Right Links */}
          <nav className="hidden md:flex items-center gap-5">
            <Link href="/saved" className={linkClass("/saved")}>
              Saved
            </Link>
            <Link href="/about" className={linkClass("/about")}>
              About Us
            </Link>
            {user ? (
              <div className="flex items-center gap-2.5">
                <Link
                  href={dashboardHref}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#171717] text-[#F5EBDD] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider hover:bg-[#E72B2B] transition-colors"
                >
                  {user.role === "ADMIN" ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : user.role === "MERCHANT" ? (
                    <Store className="w-3.5 h-3.5" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                  {user.role === "ADMIN"
                    ? "Admin"
                    : user.role === "MERCHANT"
                    ? "Merchant"
                    : "Akun"}
                </Link>
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="p-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] hover:bg-[#E72B2B] hover:text-[#FFF9F0] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] hover:bg-[#171717] hover:text-[#F5EBDD] transition-colors"
              >
                Merchant Login
              </Link>
            )}
          </nav>

          {/* Mobile Right Hamburger */}
          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="flex md:hidden p-2 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-[#171717]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t-[1.5px] border-[#171717] bg-[#F5EBDD] px-5 py-5 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/map"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] py-3 text-xs font-bold uppercase tracking-wider"
              >
                <MapPin className="w-4 h-4" /> Explore Map
              </Link>
              <Link
                href="/discover"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#171717] bg-[#FFF9F0] text-[#171717] py-3 text-xs font-bold uppercase tracking-wider"
              >
                <Compass className="w-4 h-4" /> Discover UMKM
              </Link>
            </div>
            <div className="flex flex-col divide-y divide-[#171717]/20 border-[1.5px] border-[#171717] rounded-xl bg-[#FFF9F0] px-4">
              <Link
                href="/#categories"
                onClick={() => setMobileOpen(false)}
                className="py-3 text-xs font-bold uppercase tracking-wider"
              >
                Categories
              </Link>
              <Link
                href="/saved"
                onClick={() => setMobileOpen(false)}
                className="py-3 text-xs font-bold uppercase tracking-wider"
              >
                Stand Tersimpan (Bookmark)
              </Link>
              <Link
                href="/about"
                onClick={() => setMobileOpen(false)}
                className="py-3 text-xs font-bold uppercase tracking-wider"
              >
                About Smart Sunmor
              </Link>
              {user ? (
                <>
                  <Link
                    href={dashboardHref}
                    onClick={() => setMobileOpen(false)}
                    className="py-3 text-xs font-bold uppercase tracking-wider text-[#E72B2B]"
                  >
                    {user.role === "ADMIN" ? "Admin Dashboard" : "Merchant Dashboard"}
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="py-3 text-left text-xs font-bold uppercase tracking-wider text-[#C85C50]"
                  >
                    Logout ({user.name})
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="py-3 text-xs font-bold uppercase tracking-wider text-[#E72B2B]"
                >
                  Merchant & Admin Login
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#F5EBDD] border-t-[1.5px] border-[#171717] px-2 py-1.5 flex items-center justify-around">
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
            pathname === "/" ? "text-[#E72B2B]" : "text-[#171717]"
          }`}
        >
          <Home className="w-4 h-4" />
          Home
        </Link>
        <Link
          href="/map"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
            pathname.startsWith("/map") ? "text-[#E72B2B]" : "text-[#171717]"
          }`}
        >
          <MapPin className="w-4 h-4" />
          Map
        </Link>
        <Link
          href="/discover"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
            pathname.startsWith("/discover") || pathname.startsWith("/stands")
              ? "text-[#E72B2B]"
              : "text-[#171717]"
          }`}
        >
          <Compass className="w-4 h-4" />
          UMKM
        </Link>
        <Link
          href="/saved"
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
            pathname.startsWith("/saved") ? "text-[#E72B2B]" : "text-[#171717]"
          }`}
        >
          <Bookmark className="w-4 h-4" />
          Saved
        </Link>
        <Link
          href={user ? "/account" : "/login"}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
            pathname.startsWith("/merchant") ||
            pathname.startsWith("/admin") ||
            pathname.startsWith("/account") ||
            pathname.startsWith("/login")
              ? "text-[#E72B2B]"
              : "text-[#171717]"
          }`}
        >
          <User className="w-4 h-4" />
          {user ? "Akun" : "Login"}
        </Link>
      </nav>
    </>
  );
}
