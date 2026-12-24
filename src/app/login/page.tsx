"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
import { LogIn, Loader2, Eye, EyeOff } from "lucide-react";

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
      <section className="py-12 max-w-xl mx-auto">
        <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-block rounded-full bg-[#dff2e4] text-[#11603f] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em]">
              Akun TitikLapak
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight">
              Masuk ke TitikLapak
            </h1>
            <p className="text-sm text-ink-2">
              Untuk pedagang: perbarui status buka/tutup booth, menu, stok, dan lokasi di peta Sunmor UGM.
            </p>
          </div>

          {error && (
            <div className="bg-[#f6ddd6] text-[#93331f] border-2 border-brick rounded-2xl px-4 py-2.5 text-sm font-bold">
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
                placeholder="email@contoh.id"
                className="w-full h-11 px-4 rounded-2xl border-2 border-line bg-paper-2 text-sm font-medium focus:outline-none focus:border-leaf"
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
                  className="w-full h-11 pl-4 pr-11 rounded-2xl border-2 border-line bg-paper-2 text-sm font-medium focus:outline-none focus:border-leaf"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-ink-2 hover:text-brick cursor-pointer"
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
              className="w-full h-12 rounded-full bg-leaf text-white border-2 border-ink font-extrabold shadow-[0_3px_0_#17352b] flex items-center justify-center gap-2 hover:-translate-y-px transition-colors cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              Masuk
            </button>
          </form>

          <p className="text-center text-sm font-medium text-ink-2">
            Belum punya akun pedagang UMKM?{" "}
            <Link
              href="/register"
              className="font-extrabold text-brick hover:underline"
            >
              Daftarkan booth di sini →
            </Link>
          </p>
        </div>
      </section>
    </Shell>
  );
}
