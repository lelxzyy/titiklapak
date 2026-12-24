"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { UserPlus, Loader2, Eye, EyeOff } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"MERCHANT" | "VISITOR">("MERCHANT");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registrasi gagal.");
        setLoading(false);
        return;
      }
      router.push(data.user.role === "MERCHANT" ? "/merchant" : "/discover");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan.");
      setLoading(false);
    }
  }

  return (
    <Shell>
      <section className="px-5 sm:px-10 py-12 max-w-xl mx-auto">
        <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] editorial-shadow p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-block rounded-full border-[1.5px] border-[#17352B] bg-[#F2A81D] text-[#17352B] px-3.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em]">
              GABUNG TITIK LAPAK
            </span>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              MERCHANT REGISTRATION
            </h1>
            <p className="text-xs text-[#17352B]/75">
              Daftarkan akun pedagang UMKM Sunmor UGM agar stand Anda tampil di
              peta interaktif dan mudah ditemukan pengunjung.
            </p>
          </div>

          {error && (
            <div className="bg-[#C7432B] text-[#FFFDF7] border-[1.5px] border-[#17352B] px-4 py-2.5 text-xs font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                Tipe Akun
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole("MERCHANT")}
                  className={`py-2.5 rounded-xl border-[1.5px] border-[#17352B] text-xs font-extrabold uppercase cursor-pointer ${
                    role === "MERCHANT"
                      ? "bg-[#C7432B] text-[#FFFDF7]"
                      : "bg-[#FBF3DF]"
                  }`}
                >
                  Pedagang UMKM
                </button>
                <button
                  type="button"
                  onClick={() => setRole("VISITOR")}
                  className={`py-2.5 rounded-xl border-[1.5px] border-[#17352B] text-xs font-extrabold uppercase cursor-pointer ${
                    role === "VISITOR"
                      ? "bg-[#17352B] text-[#FBF3DF]"
                      : "bg-[#FBF3DF]"
                  }`}
                >
                  Pengunjung
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                Nama Lengkap / Nama Pemilik
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Pak Budi Santoso"
                className="w-full h-11 px-4 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="budi@umkm.id"
                  className="w-full h-11 px-4 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-sm font-medium"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                  No. WhatsApp
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08123456789"
                  className="w-full h-11 px-4 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                Password (min. 6 karakter)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-4 pr-11 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-sm font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#17352B]/75 hover:text-[#C7432B] cursor-pointer"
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
              className="w-full h-12 rounded-full bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] text-xs font-extrabold uppercase tracking-[0.12em] flex items-center justify-center gap-2 hover:bg-[#C7432B] hover:text-[#FFFDF7] transition-colors cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              DAFTAR AKUN
            </button>
          </form>

          <p className="text-center text-xs font-medium text-[#17352B]/75">
            Sudah punya akun?{" "}
            <Link
              href="/login"
              className="font-extrabold text-[#C7432B] hover:underline"
            >
              Login di sini →
            </Link>
          </p>
        </div>
      </section>
    </Shell>
  );
}
