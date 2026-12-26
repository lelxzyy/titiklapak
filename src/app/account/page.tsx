"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
import { useLanguage } from "@/lib/i18n";
import {
  User,
  Mail,
  Bookmark,
  Store,
  ShieldCheck,
  Compass,
  MapPin,
  LogOut,
  LogIn,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";

interface AccountUser {
  id: string;
  name: string;
  email: string;
  role: "VISITOR" | "MERCHANT" | "ADMIN";
  phone?: string | null;
  isVerified: boolean;
}

export default function AccountPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setUser(d?.user ?? null);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearBookmarkCache();
    setUser(null);
    router.push("/login");
    router.refresh();
  }

  return (
    <Shell>
      <section className="py-10 sm:py-12 max-w-2xl mx-auto">
        {loading ? (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl p-8">
            <LoadingScreen compact subtitle={t("loadingAccount")} />
          </div>
        ) : !user ? (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] flex items-center justify-center mx-auto">
              <User className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black uppercase">{t("notLoggedIn")}</h1>
            <p className="text-xs text-[#17352B]/75 max-w-sm mx-auto">
              {t("notLoggedInDesc")}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-2 border-[#17352B] px-7 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B]"
              >
                <LogIn className="w-4 h-4" /> {t("loginNow")}
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#FBF3DF] text-[#17352B] border-2 border-[#17352B] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D]"
              >
                {t("registerAccount")}
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#17352B] pb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] flex items-center justify-center shrink-0">
                  {user.role === "ADMIN" ? (
                    <ShieldCheck className="w-6 h-6" />
                  ) : user.role === "MERCHANT" ? (
                    <Store className="w-6 h-6" />
                  ) : (
                    <User className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <span className="inline-block rounded-full border border-[#17352B] bg-[#F2A81D] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                    {user.role}
                  </span>
                  <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight mt-1">
                    {user.name}
                  </h1>
                  <p className="text-xs font-medium text-[#17352B]/75 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> {user.email}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#17352B]/70">
                {t("accountMenu")}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B] transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" /> {t("adminConsole")}
                  </Link>
                )}

                {(user.role === "MERCHANT" || user.role === "ADMIN") && (
                  <Link
                    href="/merchant"
                    className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#F2A81D] text-[#17352B] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:opacity-90 transition-opacity"
                  >
                    <Store className="w-4 h-4" /> {t("merchantDashboard")}
                  </Link>
                )}

                <Link
                  href="/saved"
                  className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                >
                  <Bookmark className="w-4 h-4 text-[#C7432B]" /> {t("navSavedBooth")}
                </Link>

                <Link
                  href="/map"
                  className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                >
                  <MapPin className="w-4 h-4 text-[#C7432B]" /> {t("navMap")}
                </Link>

                <Link
                  href="/discover"
                  className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                >
                  <Compass className="w-4 h-4" /> {t("exploreUmkm")}
                </Link>
              </div>
            </div>

            <div className="pt-4 border-t-[1.5px] border-[#17352B]/20">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-11 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#17352B] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> {t("logoutFull")}
              </button>
            </div>
          </div>
        )}
      </section>
    </Shell>
  );
}
