"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
import {
  LogIn,
  Store,
  ShieldCheck,
  Loader2,
  User,
  Eye,
  EyeOff,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitLogin(targetEmail: string, targetPass: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal.");
        setLoading(false);
        return;
      }

      clearBookmarkCache();
      const params = new URLSearchParams(window.location.search);
      const nextUrl = params.get("next");
      if (nextUrl && nextUrl.startsWith("/")) {
        router.push(nextUrl);
      } else if (data.user.role === "ADMIN") {
        router.push("/admin");
      } else if (data.user.role === "MERCHANT") {
        router.push("/merchant");
      } else {
        router.push("/saved");
      }
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan.");
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitLogin(email, password);
  }

  return (
    <Shell>
      <section className="px-5 sm:px-10 py-12 max-w-xl mx-auto">
        <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-block rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] px-3.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em]">
              SMART SUNMOR ACCOUNT
            </span>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              MERCHANT &amp; ADMIN LOGIN
            </h1>
            <p className="text-xs text-[#171717]/75">
              Masuk untuk memperbarui status buka/tutup stand, stok produk, dan
              koordinat lokasi di peta Sunmor UGM.
            </p>
          </div>

          {error && (
            <div className="bg-[#C85C50] text-[#FFF9F0] border-[1.5px] border-[#171717] px-4 py-2.5 text-xs font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="merchant@smartsunmor.id"
                className="w-full h-11 px-4 rounded-xl border-[1.5px] border-[#171717] bg-[#F5EBDD] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E72B2B]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-4 pr-11 rounded-xl border-[1.5px] border-[#171717] bg-[#F5EBDD] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E72B2B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#171717]/75 hover:text-[#E72B2B] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] text-xs font-extrabold uppercase tracking-[0.12em] flex items-center justify-center gap-2 hover:bg-[#E72B2B] hover:text-[#FFF9F0] transition-colors cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              MASUK SEKARANG
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="pt-4 border-t-[1.5px] border-[#171717]/20 space-y-2.5">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#171717]/70 text-center">
              Quick Demo Access (1-Click)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEmail("visitor@smartsunmor.id");
                  setPassword("visitor123");
                  submitLogin("visitor@smartsunmor.id", "visitor123");
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#171717] bg-[#72966B] text-[#FFF9F0] px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:opacity-90 cursor-pointer"
              >
                <User className="w-3.5 h-3.5" />
                Demo Visitor
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("merchant@smartsunmor.id");
                  setPassword("merchant123");
                  submitLogin("merchant@smartsunmor.id", "merchant123");
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#171717] bg-[#E99A45] px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:opacity-90 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                Demo Merchant
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("admin@smartsunmor.id");
                  setPassword("admin123");
                  submitLogin("admin@smartsunmor.id", "admin123");
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#171717] bg-[#F5EBDD] px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#171717] hover:text-[#F5EBDD] transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Demo Admin
              </button>
            </div>
          </div>

          <p className="text-center text-xs font-medium text-[#171717]/75">
            Belum punya akun pedagang UMKM?{" "}
            <Link
              href="/register"
              className="font-extrabold text-[#E72B2B] hover:underline"
            >
              Daftar di sini →
            </Link>
          </p>
        </div>
      </section>
    </Shell>
  );
}
