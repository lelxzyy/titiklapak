"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
import { useLanguage } from "@/lib/i18n";
import { Loader2, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { sanitizeSafeNextPath } from "@/lib/validators";

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function RegisterPage() {
  const router = useRouter();
  const { t, lang } = useLanguage();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [website, setWebsite] = useState(""); // honeypot anti-bot
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"MERCHANT" | "VISITOR">("MERCHANT");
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

  const pwScore =
    password.length === 0
      ? 0
      : password.length < 6
      ? 1
      : password.length >= 10 && /[0-9]/.test(password) && /[A-Za-z]/.test(password)
      ? 3
      : 2;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (cooldownSec > 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: role === "MERCHANT" ? phone : "",
          password,
          role,
          lang,
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t("registerFailed"));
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
      const next = sanitizeSafeNextPath(
        new URLSearchParams(window.location.search).get("next")
      );
      router.replace(data.user.role === "MERCHANT" ? "/merchant" : next ?? "/");
    } catch {
      setError(t("networkError"));
      setLoading(false);
    }
  }

  return (
    <Shell>
      <section className="py-6 sm:py-12 px-2 sm:px-0 max-w-[440px] mx-auto">
        <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_6px_0_rgba(23,53,43,0.88)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-leaf via-sun to-brick" />

          <div className="px-6 py-7 sm:px-8 sm:py-9 space-y-5">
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
                {t("registerTitle")}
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
              {/* Hidden honeypot field */}
              <input
                type="text"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />

              {/* Clean Role Switcher (no extra icons) */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-paper border border-line">
                  <button
                    type="button"
                    onClick={() => setRole("MERCHANT")}
                    className={`py-2 px-3 rounded-lg text-xs sm:text-[13px] font-semibold transition-all cursor-pointer truncate ${
                      role === "MERCHANT"
                        ? "bg-brick text-white shadow-[0_2px_0_#17352b] border border-ink"
                        : "text-ink-2 hover:text-ink border border-transparent"
                    }`}
                  >
                    {t("roleMerchant")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("VISITOR")}
                    className={`py-2 px-3 rounded-lg text-xs sm:text-[13px] font-semibold transition-all cursor-pointer truncate ${
                      role === "VISITOR"
                        ? "bg-ink text-paper shadow-[0_2px_0_rgba(23,53,43,0.45)] border border-ink"
                        : "text-ink-2 hover:text-ink border border-transparent"
                    }`}
                  >
                    {t("roleVisitor")}
                  </button>
                </div>
                <p className="text-[11.5px] text-ink-2 text-center px-1">
                  {role === "MERCHANT" ? t("roleMerchantHint") : t("roleVisitorHint")}
                </p>
              </div>

              {/* Clean Adaptive Name Field (no icon) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-medium text-ink"
                >
                  {role === "MERCHANT" ? t("ownerNameLabel") : t("fullNameLabel")}
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    role === "MERCHANT"
                      ? t("ownerNamePlaceholder")
                      : t("fullNamePlaceholder")
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-line bg-paper-2 text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                />
              </div>

              {/* Clean Adaptive Email Field (no icon) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-medium text-ink"
                >
                  {role === "MERCHANT" ? t("merchantEmailLabel") : t("emailLabel")}
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    role === "MERCHANT"
                      ? t("merchantEmailPlaceholder")
                      : t("visitorEmailPlaceholder")
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-line bg-paper-2 text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                />
              </div>

              {/* Clean Merchant-Only WhatsApp Field (WAJIB untuk pedagang) */}
              {role === "MERCHANT" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-medium text-ink"
                  >
                    {t("whatsappLabel")}{" "}
                    <span className="text-brick" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    minLength={9}
                    maxLength={20}
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t("whatsappPlaceholder")}
                    className="w-full h-11 px-3.5 rounded-xl border border-line bg-paper-2 text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                  />
                </div>
              )}

              {/* Clean Password Field (eye toggle only) + Subtle Strength Meter */}
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-medium text-ink"
                >
                  {t("passwordLabel")}
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("registerPasswordPlaceholder")}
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
                {pwScore > 0 && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          pwScore >= 1
                            ? pwScore === 1
                              ? "bg-brick"
                              : pwScore === 2
                              ? "bg-sun"
                              : "bg-leaf"
                            : "bg-line"
                        }`}
                      />
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          pwScore >= 2 ? (pwScore === 2 ? "bg-sun" : "bg-leaf") : "bg-line"
                        }`}
                      />
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          pwScore >= 3 ? "bg-leaf" : "bg-line"
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-ink-2 shrink-0">
                      {pwScore === 1 ? t("pwWeak") : pwScore === 2 ? t("pwFair") : t("pwStrong")}
                    </span>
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
                    {cooldownSec > 0 ? formatCountdown(cooldownSec) : t("registerBtn")}
                  </span>
                </button>
              </div>

              {/* Consent Kebijakan Privasi */}
              <p className="text-center text-[11.5px] text-ink-2 leading-relaxed pt-0.5">
                {t("registerPrivacyPrefix")}{" "}
                <Link
                  href="/privacy"
                  className="font-semibold text-leaf hover:text-ink underline underline-offset-2"
                >
                  {t("navPrivacy")}
                </Link>
                .
              </p>

              {/* Single-Line Centered Footer Link */}
              <p className="text-center text-xs sm:text-sm text-ink-2 pt-1.5 whitespace-nowrap">
                <span>{t("alreadyHaveAccount")}</span>{" "}
                <Link
                  href={`/login${nextQuery}`}
                  className="font-semibold text-brick hover:text-ink hover:underline underline-offset-2 transition-colors"
                >
                  {t("loginHere")}
                </Link>
              </p>
            </form>
          </div>
        </div>
      </section>
    </Shell>
  );
}
