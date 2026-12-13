"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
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
  Loader2,
} from "lucide-react";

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
      <section className="px-5 sm:px-10 py-10 sm:py-12 max-w-2xl mx-auto">
        {loading ? (
          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-12 flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-widest">
            <Loader2 className="w-4 h-4 animate-spin" /> Memuat Akun...
          </div>
        ) : !user ? (
          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] flex items-center justify-center mx-auto">
              <User className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black uppercase">Belum Login</h1>
            <p className="text-xs text-[#171717]/75 max-w-sm mx-auto">
              Masuk ke akun Smart Sunmor untuk mengelola bookmark stand favorit,
              profil pedagang, atau dashboard admin.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] px-7 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E72B2B]"
              >
                <LogIn className="w-4 h-4" /> Login Sekarang
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5EBDD] text-[#171717] border-[1.5px] border-[#171717] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E99A45]"
              >
                Daftar Akun
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#171717] pb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] flex items-center justify-center shrink-0">
                  {user.role === "ADMIN" ? (
                    <ShieldCheck className="w-6 h-6" />
                  ) : user.role === "MERCHANT" ? (
                    <Store className="w-6 h-6" />
                  ) : (
                    <User className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <span className="inline-block rounded-full border border-[#171717] bg-[#E99A45] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                    {user.role}
                  </span>
                  <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight mt-1">
                    {user.name}
                  </h1>
                  <p className="text-xs font-medium text-[#171717]/75 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> {user.email}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#171717]/70">
                Menu Akun
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E72B2B] transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" /> Admin Console
                  </Link>
                )}

                {(user.role === "MERCHANT" || user.role === "ADMIN") && (
                  <Link
                    href="/merchant"
                    className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#171717] bg-[#E99A45] text-[#171717] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:opacity-90 transition-opacity"
                  >
                    <Store className="w-4 h-4" /> Merchant Dashboard
                  </Link>
                )}

                <Link
                  href="/saved"
                  className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#171717] bg-[#F5EBDD] text-[#171717] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E99A45] transition-colors"
                >
                  <Bookmark className="w-4 h-4 text-[#E72B2B]" /> Stand Tersimpan
                </Link>

                <Link
                  href="/map"
                  className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#171717] bg-[#F5EBDD] text-[#171717] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E99A45] transition-colors"
                >
                  <MapPin className="w-4 h-4 text-[#E72B2B]" /> Peta Sunmor UGM
                </Link>

                <Link
                  href="/discover"
                  className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#171717] bg-[#F5EBDD] text-[#171717] p-3.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E99A45] transition-colors"
                >
                  <Compass className="w-4 h-4" /> Jelajahi UMKM
                </Link>
              </div>
            </div>

            <div className="pt-4 border-t-[1.5px] border-[#171717]/20">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-11 rounded-full border-[1.5px] border-[#171717] bg-[#C85C50] text-[#FFF9F0] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#171717] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Keluar (Logout)
              </button>
            </div>
          </div>
        )}
      </section>
    </Shell>
  );
}
