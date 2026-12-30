"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
import { sanitizeSafeNextPath } from "@/lib/validators";
import { useLanguage } from "@/lib/i18n";
import { Loader2, Eye, EyeOff, ShieldAlert, KeyRound } from "lucide-react";

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function LoginPage() {
  const router = useRouter();
  const { t, lang } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [nextQuery, setNextQuery] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const safeNext = sanitizeSafeNextPath(
        new URLSearchParams(window.location.search).get("next")
      );
      if (safeNext) {
        setNextQuery(`?next=${encodeURIComponent(safeNext)}`);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSec]);

  async function submitLogin(targetEmail: string, targetPass: string) {
    if (cooldownSec > 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail,
          password: targetPass,
          rememberMe,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t("loginFailed"));
        if (res.status === 429 && typeof data.retryAfterSeconds === "number") {
          setCooldownSec(data.retryAfterSeconds);
        }
        setLoading(false);
        return;
      }

      clearBookmarkCache();
      try {
        window.sessionStorage.removeItem("titiklapak-user");
      } catch {}
      const params = new URLSearchParams(window.location.search);
      const safeNext = sanitizeSafeNextPath(params.get("next"));
      const destination =
        safeNext ??
        (data.user.role === "ADMIN"
          ? "/admin"
          : data.user.role === "MERCHANT"
          ? "/merchant"
          : "/");
      router.replace(destination);
    } catch {
      setError(t("networkError"));
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitLogin(email, password);
  }

  return (
    <Shell>
      <section className="py-8 sm:py-16 px-2 sm:px-0 max-w-[420px] mx-auto">
        <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_6px_0_rgba(23,53,43,0.88)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-leaf via-sun to-brick" />

          <div className="px-6 py-8 sm:px-8 sm:py-9 space-y-6">
            {/* Centered Header */}
            <div className="flex flex-col items-center text-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl border-2 border-ink bg-paper flex items-center justify-center shadow-[0_2px_0_#17352b]">
                <Image
                  src="/titiklapak-logo-teal.png"
                  alt="TitikLapak"
                  width={40}
                  height={40}
                  className="w-7 h-7 object-contain"
                />
              </div>
              <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-ink">
                {t("loginTitle")}
              </h1>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 bg-[#f8e2dc] text-[#8d2c19] border border-brick/60 rounded-xl px-3.5 py-3 text-xs sm:text-sm leading-relaxed"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-brick" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{error}</p>
                  {cooldownSec > 0 && (
                    <p className="text-xs text-[#8d2c19]/80 mt-0.5 tabular-nums">
                      {t("tryAgainIn")} {formatCountdown(cooldownSec)}
                    </p>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Clean Email Field (no icon) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-ink"
                >
                  {t("emailLabel")}
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("emailPlaceholder")}
                  className="w-full h-11 px-3.5 rounded-xl border border-line bg-paper-2 text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                />
              </div>

              {/* Clean Password Field (eye toggle only) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-ink"
                >
                  {t("passwordLabel")}
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    maxLength={128}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("passwordPlaceholder")}
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-line bg-paper-2 text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-ink-2/70 hover:text-ink transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Me + Forgot Password */}
              <div className="space-y-2.5 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-ink-2 hover:text-ink cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded accent-leaf border-line cursor-pointer"
                    />
                    <span>{t("rememberMe")}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((v) => !v)}
                    className="text-xs sm:text-sm font-medium text-brick hover:text-ink hover:underline underline-offset-2 cursor-pointer"
                  >
                    {lang === "en" ? "Forgot password?" : "Lupa password?"}
                  </button>
                </div>

                {showForgotHelp && (
                  <div className="rounded-xl border border-line bg-paper-2 p-3 text-xs text-ink-2 leading-relaxed flex items-start gap-2">
                    <KeyRound className="w-4 h-4 text-brick shrink-0 mt-0.5" />
                    <p>
                      {lang === "en"
                        ? "For account security, password resets are verified by the TitikLapak admin team. Already signed in on another device? Change your password directly on the Account page."
                        : "Demi keamanan akun, reset password diverifikasi langsung oleh tim Admin TitikLapak di lokasi atau kontak resmi. Jika masih masuk di perangkat lain, kamu bisa langsung ganti password di halaman Akun."}
                    </p>
                  </div>
                )}
              </div>

              {/* Full-Width Primary Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={loading || cooldownSec > 0}
                  className="w-full h-11 rounded-xl bg-leaf text-white border-2 border-ink text-sm font-semibold shadow-[0_3px_0_#17352b] flex items-center justify-center gap-2 hover:-translate-y-px active:translate-y-0 transition-all disabled:opacity-55 disabled:translate-y-0 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {cooldownSec > 0 ? formatCountdown(cooldownSec) : t("login")}
                  </span>
                </button>
              </div>

              {/* Single-Line Centered Footer Link */}
              <p className="text-center text-xs sm:text-sm text-ink-2 pt-2 whitespace-nowrap">
                <span>{t("noAccountYet")}</span>{" "}
                <Link
                  href={`/register${nextQuery}`}
                  className="font-semibold text-brick hover:text-ink hover:underline underline-offset-2 transition-colors"
                >
                  {t("registerHere")}
                </Link>
              </p>
            </form>
          </div>
        </div>
      </section>
    </Shell>
  );
}
