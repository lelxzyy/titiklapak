"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Shell } from "@/components/Shell";
import { OtpInput } from "@/components/OtpInput";
import { useLanguage } from "@/lib/i18n";
import {
  Loader2,
  Eye,
  EyeOff,
  ShieldAlert,
  CheckCircle2,
  ArrowLeft,
  Mail,
} from "lucide-react";

export default function ForgotPasswordPage() {
  const { lang } = useLanguage();
  const isEn = lang === "en";

  const [step, setStep] = useState<"request" | "verify" | "password" | "done">(
    "request"
  );
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  async function requestOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (loading || resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isEn ? "Failed to send OTP." : "Gagal mengirim kode OTP.")
        );
        if (typeof data.retryAfterSeconds === "number") {
          setResendCooldown(data.retryAfterSeconds);
        }
        setLoading(false);
        return;
      }

      setInfo(data.message);
      setDevOtp(typeof data.devOtp === "string" ? data.devOtp : null);
      setResendCooldown(60);
      setStep("verify");
    } catch {
      setError(isEn ? "Network error." : "Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isEn ? "Invalid OTP code." : "Kode OTP tidak valid.")
        );
        setLoading(false);
        return;
      }

      setResetToken(data.resetToken);
      setInfo(data.message);
      setStep("password");
    } catch {
      setError(isEn ? "Network error." : "Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (newPassword !== confirmPassword) {
      setError(
        isEn
          ? "Password confirmation does not match."
          : "Konfirmasi password tidak cocok."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToken, newPassword, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isEn ? "Failed to reset password." : "Gagal mereset password.")
        );
        setLoading(false);
        return;
      }

      setInfo(data.message);
      setStep("done");
    } catch {
      setError(isEn ? "Network error." : "Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell>
      <section className="py-8 sm:py-16 px-2 sm:px-0 max-w-[430px] mx-auto">
        <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_6px_0_rgba(23,53,43,0.88)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-leaf via-sun to-brick" />

          <div className="px-6 py-8 sm:px-8 sm:py-9 space-y-5">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-11 h-11 rounded-2xl border-2 border-ink bg-paper flex items-center justify-center shadow-[0_2px_0_#17352b]">
                <Image
                  src="/titiklapak-logo-teal.png"
                  alt="TitikLapak"
                  width={40}
                  height={40}
                  className="w-7 h-7 object-contain"
                />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                {step === "password"
                  ? isEn
                    ? "Create New Password"
                    : "Buat Password Baru"
                  : isEn
                  ? "Reset Password"
                  : "Lupa Password"}
              </h1>
              <p className="text-xs sm:text-sm text-ink-2">
                {step === "request"
                  ? isEn
                    ? "Enter your account email and we will send a 6-digit OTP code."
                    : "Masukkan email akunmu, kami akan kirim kode OTP 6 digit."
                  : step === "verify"
                  ? isEn
                    ? `Enter the 6-digit OTP sent to ${email}.`
                    : `Masukkan kode OTP 6 digit yang dikirim ke ${email}.`
                  : step === "password"
                  ? isEn
                    ? "OTP verified. Enter your new password below."
                    : "OTP terverifikasi! Silakan masukkan password barumu."
                  : isEn
                  ? "Your password has been updated."
                  : "Password kamu berhasil diperbarui."}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 bg-[#f8e2dc] text-[#8d2c19] border border-brick/60 rounded-xl px-3.5 py-3 text-xs sm:text-sm"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-brick" />
                <p className="font-medium">{error}</p>
              </div>
            )}

            {info && (step === "verify" || step === "password") && (
              <div className="flex items-start gap-2.5 bg-[#e6f3ec] text-[#17624a] border border-leaf/40 rounded-xl px-3.5 py-3 text-xs sm:text-sm">
                <Mail className="w-4 h-4 shrink-0 mt-0.5 text-leaf" />
                <p className="font-medium">{info}</p>
              </div>
            )}

            {devOtp && step === "verify" && (
              <div className="rounded-xl border border-dashed border-ink bg-sun/20 px-3.5 py-2.5 text-xs text-ink">
                <strong>[Mode Lokal]</strong> Kode OTP dev:{" "}
                <span className="font-black tracking-widest">{devOtp}</span>
              </div>
            )}

            {step === "request" && (
              <form onSubmit={requestOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-medium text-ink"
                  >
                    Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    maxLength={120}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full h-11 px-3.5 rounded-xl border border-line bg-paper-2 text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-leaf text-white border-2 border-ink text-sm font-semibold shadow-[0_3px_0_#17352b] flex items-center justify-center gap-2 hover:-translate-y-px transition-all disabled:opacity-55 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isEn ? "Send OTP Code" : "Kirim Kode OTP"}</span>
                </button>
              </form>
            )}

            {step === "verify" && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="forgot-otp"
                      className="block text-xs font-medium text-ink"
                    >
                      {isEn ? "6-Digit OTP Code" : "Kode OTP (6 Digit)"}
                    </label>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={() => requestOtp()}
                      className="text-xs font-semibold text-brick hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {resendCooldown > 0
                        ? isEn
                          ? `Resend (${resendCooldown}s)`
                          : `Kirim ulang (${resendCooldown}d)`
                        : isEn
                        ? "Resend OTP"
                        : "Kirim ulang OTP"}
                    </button>
                  </div>
                  <OtpInput
                    id="forgot-otp"
                    value={otp}
                    onChange={setOtp}
                    disabled={loading}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="w-full h-11 rounded-xl bg-leaf text-white border-2 border-ink text-sm font-semibold shadow-[0_3px_0_#17352b] flex items-center justify-center gap-2 hover:-translate-y-px transition-all disabled:opacity-55 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isEn ? "Verify OTP Code" : "Verifikasi Kode OTP"}</span>
                </button>
              </form>
            )}

            {step === "password" && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="forgot-new-password"
                    className="block text-xs font-medium text-ink"
                  >
                    {isEn ? "New Password" : "Password Baru"}
                  </label>
                  <div className="relative">
                    <input
                      id="forgot-new-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={
                        isEn ? "Minimum 8 characters" : "Minimal 8 karakter"
                      }
                      className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-line bg-paper-2 text-sm text-ink focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide" : "Show"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-ink-2/70 hover:text-ink cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="forgot-confirm-password"
                    className="block text-xs font-medium text-ink"
                  >
                    {isEn ? "Confirm Password" : "Ulangi Password Baru"}
                  </label>
                  <input
                    id="forgot-confirm-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={
                      isEn ? "Re-type new password" : "Ketik ulang password baru"
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-line bg-paper-2 text-sm text-ink focus:outline-none focus:border-leaf focus:bg-white transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-leaf text-white border-2 border-ink text-sm font-semibold shadow-[0_3px_0_#17352b] flex items-center justify-center gap-2 hover:-translate-y-px transition-all disabled:opacity-55 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isEn ? "Save New Password" : "Simpan Password Baru"}</span>
                </button>
              </form>
            )}

            {step === "done" && (
              <div className="space-y-4 text-center">
                <div className="rounded-2xl border border-leaf/40 bg-[#e6f3ec] p-4 flex flex-col items-center gap-2 text-[#17624a]">
                  <CheckCircle2 className="w-8 h-8" />
                  <p className="text-sm font-semibold">{info}</p>
                </div>

                <Link
                  href="/login"
                  className="w-full h-11 rounded-xl bg-leaf text-white border-2 border-ink text-sm font-semibold shadow-[0_3px_0_#17352b] flex items-center justify-center hover:-translate-y-px transition-all"
                >
                  {isEn ? "Sign In Now" : "Masuk Sekarang"}
                </Link>
              </div>
            )}

            <div className="pt-1 text-center">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-ink-2 hover:text-ink"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isEn ? "Back to Sign In" : "Kembali ke Masuk"}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </Shell>
  );
}
