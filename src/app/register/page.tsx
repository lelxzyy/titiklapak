"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { useLanguage } from "@/lib/i18n";
import { UserPlus, Loader2, Eye, EyeOff } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useLanguage();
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
        setError(data.error || t("registerFailed"));
        setLoading(false);
        return;
      }
      router.push(data.user.role === "MERCHANT" ? "/merchant" : "/discover");
      router.refresh();
    } catch {
      setError(t("networkError"));
      setLoading(false);
    }
  }

  return (
    <Shell>
      <section className="py-10 sm:py-12 max-w-xl mx-auto">
        <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight">
              {t("registerTitle")}
            </h1>
            <p className="text-sm text-ink-2">
              {t("registerSubtitle")}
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
                {t("accountType")}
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
                  {t("roleMerchant")}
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
                  {t("roleVisitor")}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                {t("fullNameLabel")}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("fullNamePlaceholder")}
                className="w-full h-11 px-4 rounded-2xl border-2 border-line bg-paper-2 text-sm font-medium focus:outline-none focus:border-leaf"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                  {t("emailLabel")}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("merchantEmailPlaceholder")}
                  className="w-full h-11 px-4 rounded-2xl border-2 border-line bg-paper-2 text-sm font-medium focus:outline-none focus:border-leaf"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                  {t("whatsappLabel")}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08123456789"
                  className="w-full h-11 px-4 rounded-2xl border-2 border-line bg-paper-2 text-sm font-medium focus:outline-none focus:border-leaf"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                {t("passwordMinLabel")}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-4 pr-11 rounded-2xl border-2 border-line bg-paper-2 text-sm font-medium focus:outline-none focus:border-leaf"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t("hidePassword") : t("showPassword")}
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
              className="w-full h-12 rounded-full bg-leaf text-white border-2 border-ink text-xs font-extrabold uppercase tracking-[0.12em] shadow-[0_3px_0_#17352b] flex items-center justify-center gap-2 hover:-translate-y-px transition-all cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {t("registerBtn")}
            </button>
          </form>

          <div className="flex flex-col items-center gap-1 text-center text-sm font-medium text-ink-2 pt-1">
            <span>{t("alreadyHaveAccount")}</span>
            <Link
              href="/login"
              className="font-extrabold text-brick hover:underline whitespace-nowrap"
            >
              {t("loginHere")}
            </Link>
          </div>
        </div>
      </section>
    </Shell>
  );
}
